/* N157 material ledger: source Google session stays in memory; no document data in Git. */
'use strict';
var N157MaterialParser=(()=>{
 const codes=new Set(['M0003589','M0003595','M0002320','M0052141','M0020635']);
 function parse(text,isOrder,record){
  const lines=String(text).split(/\r?\n/).map(s=>s.trim()).filter(Boolean),rows=[];
  const n='(?:\\d{1,3}(?:\\.\\d{3})+,\\d{1,6}|\\d{1,9}(?:[.,]\\d{1,6})?)';
  const re=new RegExp(isOrder?'^\\d+\\s+(M\\d{7})\\s+(?:.+?\\s+)?(CT|CF|CONF|PZ|NR|LT|L)\\s+('+n+')$':'^(M\\d{7})\\s+(.+?)\\s+(CT|CF|CONF|PZ|NR|LT|L)\\s+('+n+')(?:\\s+('+n+'))?$','i');
  let recognized=0,ambiguous=false;const found=new Set();
  for(const line of lines){const m=line.match(re);if(m){recognized++;const c=m[1].toUpperCase();if(codes.has(c)){if(found.has(c))ambiguous=true;found.add(c);rows.push({code:c,unit:(isOrder?m[2]:m[3]).toUpperCase(),qty:isOrder?m[3]:m[4]});}}
   else if([...codes].some(c=>new RegExp('\\b'+c+'\\b').test(line)))ambiguous=true;
  }
  const compact=text.replace(/\s+/g,'').toUpperCase();const number=String(isOrder?record.number:record.ddt).replace(/\s+/g,'').toUpperCase();
  const refs=[...new Set([...text.matchAll(/\bAA?\s*(20\d{8})\b/gi)].map(m=>m[1]))];
  return {rows,complete:recognized>0&&!ambiguous&&!!number&&compact.includes(number),multipleOrders:!isOrder&&refs.length>1};
 }
 return {parse};
})();
if(typeof module!=='undefined')module.exports=N157MaterialParser;
if(typeof document!=='undefined')(()=>{
 const endpoint='https://dpbiyrhkpgvqwbneorll.supabase.co/functions/v1/appalti-access?action=material_sync';
 let busy=false,timer,again=false,lastSignature='',lastTime=0;
 function status(message,error=false){const el=document.getElementById('n157-material-status');if(el){el.textContent=message;el.style.color=error?'#a72445':'';}}
 async function read(record,isOrder){
  const file=isOrder?{id:record.fileId,mimeType:'application/pdf'}:await originalDDT(record);
  if(!file.id)throw Error('Documento originale assente.');const bytes=await downloadDrive(file.id);let text='';
  if(file.mimeType==='application/pdf')text=await DDTPDFViewer.extractText(bytes.slice(0));
  // Image-only documents need the existing Google OCR flow, never a guessed quantity.
  let parsed=N157MaterialParser.parse(text,isOrder,record);
  if(!parsed.complete){
   try{const scanned=await ocrDDT(new Blob([bytes],{type:file.mimeType}));const alternative=N157MaterialParser.parse(scanned,isOrder,record);if(alternative.complete||(!parsed.rows.length&&alternative.rows.length))parsed=alternative;}catch{}
  }
  return parsed;
 }
 async function sync(force=false){
  if(busy){again=true;return;}if(!hasSession()||!OrdersState.loaded)return;
  busy=true;
  try{
  const orders=OrdersState.orders.filter(o=>o.cdc==='N157'&&OrdersCore.company(o.company)==='MAGRIS'&&o.manual!=='ANNULLATO');
  const registry=await listDDT();
  const deliveries=registry.rows.filter(d=>d.cdc==='N157'&&OrdersCore.company(d.company)==='MAGRIS').map(d=>({d,o:OrdersCore.match(d,OrdersState.orders,OrdersState.links).order})).filter(x=>x.o&&orders.some(o=>o.id===x.o.id));
  const signature=JSON.stringify([orders,deliveries,OrdersState.links]);if(!force&&signature===lastSignature&&Date.now()-lastTime<300000)return;
  status('Unisalento: lettura ordini e DDT associati…');
   const payload={orders:[],deliveries:[]};
   for(const o of orders){let parsed;try{parsed=await read(o,true);}catch{parsed={complete:false,rows:[]};}payload.orders.push({id:o.id,fileId:o.fileId,hash:o.hash,...parsed});}
   for(const {d,o} of deliveries){let parsed;try{parsed=await read(d,false);}catch{parsed={complete:false,rows:[]};}payload.deliveries.push({key:OrdersCore.ddtKey(d),orderId:o.id,...parsed});}
   if(!hasSession())throw Error('Sessione Google scaduta: accedi nuovamente e ripeti il controllo.');
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify(payload),cache:'no-store'});const result=await response.json();if(!response.ok)throw Error(result.error||'Sincronizzazione non riuscita.');
   lastSignature=signature;lastTime=Date.now();status('Unisalento aggiornato · '+new Date(result.updatedAt).toLocaleString('it-IT')+(result.warnings.length?' · '+result.warnings.join('; '):' · ordinato e consegnato separati'));
  }catch(e){status('Unisalento: '+e.message,true);}finally{busy=false;if(again){again=false;schedule();}}
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>sync().catch(e=>status(e.message,true)),1000);}
 const previous=fetchOrders;fetchOrders=async function(...args){const result=await previous(...args);schedule();return result;};
 const refresh=async()=>{await fetchOrders();await sync(true)};
 const host=document.getElementById('ordersPanel');if(host){const box=document.createElement('section');box.className='order-note';const button=document.createElement('button');button.className='btn';button.textContent='Aggiorna materiale Unisalento';button.onclick=()=>refresh().catch(e=>status(e.message,true));const message=document.createElement('p');message.id='n157-material-status';message.setAttribute('role','status');message.textContent='Materiale Unisalento: aggiornamento automatico dopo la lettura degli ordini e l’associazione dei DDT, con sessione Google attiva.';box.append(button,message);host.prepend(box);}
 setInterval(()=>{if(!document.hidden)schedule()},300000);
 schedule();
})();
