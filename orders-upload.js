'use strict';
function validateOrderUploadFile(file){
 if(!file||!file.size||file.size>8388608||!['application/pdf','image/jpeg','image/png'].includes(file.type))throw Error('Scegli un PDF, JPG o PNG fino a 8 MB.');
}
async function orderUploadHash(blob){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function prepareOrderUpload(file){
 validateOrderUploadFile(file);
 const sourceHash=await orderUploadHash(file);let blob=file;
 if(file.type!=='application/pdf'){
  const pdf=await PDFLib.PDFDocument.create(),bytes=await file.arrayBuffer();
  const image=file.type==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);
  const page=pdf.addPage([image.width,image.height]);page.drawImage(image,{x:0,y:0,width:image.width,height:image.height});
  blob=new Blob([await pdf.save()],{type:'application/pdf'});
 }else{const pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer());if(!pdf.getPageCount())throw Error('Il PDF non contiene pagine.');}
 let fields={},warning='';
 try{fields=OrdersCore.parsePDF(await ocrDDT(file),'',OrdersState.sites);warning=fields.warnings||'';}
 catch(error){warning='Lettura automatica non riuscita. Compila i dati dell’ordine prima di salvare.';}
 return {blob,hash:await orderUploadHash(blob),sourceHash,fields,warning,filename:file.name};
}
function manualOrderFields(values){
 const order={};for(const key of ['number','company','site','address','cdc','date','notes'])order[key]=String(values[key]||'').trim();
 const ref=OrdersCore.orderRef(order.number);if(!ref?.full)throw Error('Inserisci il numero ordine completo di anno, per esempio A2026123456.');
 order.number=ref.full;order.cdc=order.cdc.toUpperCase();
 if(!order.company||!order.site||!/^N\d{3}$/.test(order.cdc)||!OrdersCore.dateISO(order.date))throw Error('Completa fornitore, sede, CDC e data valida (gg/mm/aaaa).');
 return order;
}
async function saveManualOrder(draft,values){
 const fields=manualOrderFields(values);
 if(!draft?.blob||!draft.hash||!draft.sourceHash)throw Error('Scegli prima il file dell’ordine.');
 return withOrdersLock(async()=>{
  await fetchOrders();
  const duplicate=OrdersState.orders.find(o=>o.hash===draft.hash||o.id==='MANUAL_'+draft.sourceHash||
   (OrdersCore.orderRef(o.number)?.full===fields.number&&OrdersCore.company(o.company)===OrdersCore.company(fields.company)&&OrdersCore.norm(o.cdc)===fields.cdc));
  if(duplicate)return {order:duplicate,duplicate:true};
  const now=new Date().toISOString(),order={...fields,id:'MANUAL_'+draft.sourceHash,hash:draft.hash,manual:'APERTO',imported:now,updated:now,warnings:'',due:'',emailId:''};
  const parent=await orderDestination(order);
  const query="trashed=false and appProperties has { key='manualOrderSource' and value='"+literal(draft.sourceHash)+"' } and appProperties has { key='manualOrderSheet' and value='"+literal(DDTConfig.sheetId)+"' }";
  const recovered=await googleRequest(driveURL+'?q='+encodeURIComponent(query)+'&fields=files(id,name,webViewLink,appProperties)&pageSize=100');
  if(recovered.files.length>1)throw Error('Più copie del caricamento trovate su Drive: verifica prima di salvare.');
  let file=recovered.files[0];
  order.filename=OrdersCore.filename(order,order.hash);
  const collisions=await listFiles(parent,order.filename);
  if(collisions.some(f=>f.id!==file?.id))order.filename=order.filename.replace(/\.pdf$/,'_REV_'+order.hash.slice(0,10)+'.pdf');
  if((await listFiles(parent,order.filename)).some(f=>f.id!==file?.id))throw Error('Esiste già un PDF con questo nome. Verifica gli ordini.');
  if(!file)file=await uploadDrive(draft.blob,{name:order.filename,parents:[parent],description:'Registro Ordini - SHA256: '+order.hash,appProperties:{manualOrderSource:draft.sourceHash,manualOrderSheet:DDTConfig.sheetId,manualOrderHash:order.hash}});
  else{
   const current=await googleRequest(driveURL+'/'+encodeURIComponent(file.id)+'?fields=parents');
   const remove=(current.parents||[]).filter(p=>p!==parent);
   await googleRequest(driveURL+'/'+encodeURIComponent(file.id)+'?fields=id'+(!(current.parents||[]).includes(parent)?'&addParents='+encodeURIComponent(parent):'')+(remove.length?'&removeParents='+encodeURIComponent(remove.join(',')):''),jsonOptions('PATCH',{name:order.filename}));
  }
  if(file.appProperties?.manualOrderHash)order.hash=file.appProperties.manualOrderHash;
  order.fileId=file.id;order.url=file.webViewLink||'https://drive.google.com/file/d/'+file.id+'/view';
  try{await ordersAppend('Ordini',[orderValues(order)]);}
  catch(error){throw Error('Salvataggio nel registro non confermato. Il PDF è conservato su Drive. Premi di nuovo “Salva ordine”: il caricamento verrà verificato prima di riprovare.');}
  return {order,duplicate:false};
 });
}
(()=>{
 const dialog=$('orderUploadDialog'),form=$('orderUploadForm'),status=$('orderUploadStatus');let draft=null,busy=false;
 const controls=()=>[...dialog.querySelectorAll('input,button')];
 function setBusy(value){busy=value;controls().forEach(el=>el.disabled=value);$('saveUploadedOrder').disabled=value||!draft;}
 function clear(){draft=null;form.reset();status.textContent='Scegli il file dell’ordine. I dati letti automaticamente saranno modificabili.';$('orderUploadFields').hidden=true;$('previewUploadedOrder').hidden=true;$('saveUploadedOrder').disabled=true;}
 $('uploadOrder').onclick=()=>{if(!hasSession())return toast('Accedi con Google per caricare un ordine.');clear();dialog.showModal();};
 $('closeOrderUpload').onclick=()=>{if(!busy){dialog.close();clear();}};
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else clear();});
 $('orderUploadFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;draft=null;$('orderUploadFields').hidden=true;setBusy(true);status.textContent='Lettura dell’ordine…';
  try{validateOrderUploadFile(file);await fetchOrders();draft=await prepareOrderUpload(file);
   for(const input of dialog.querySelectorAll('[data-upload-field]'))input.value=draft.fields[input.dataset.uploadField]||'';
   $('orderUploadVerified').checked=false;$('orderUploadFields').hidden=false;$('previewUploadedOrder').hidden=false;
   status.textContent=draft.warning||'Dati letti. Controllali con il documento e conferma prima di salvare.';
  }catch(error){status.textContent=error.message;}finally{setBusy(false);}
 };
 $('previewUploadedOrder').onclick=()=>{if(draft)DDTPDFViewer.open({title:'Ordine da caricare',filename:draft.filename.replace(/\.[^.]+$/,'.pdf'),load:()=>draft.blob.arrayBuffer()});};
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||!draft||!form.reportValidity())return;
  if(!$('orderUploadVerified').checked){status.textContent='Conferma di aver verificato i dati con il documento.';return;}
  const values=Object.fromEntries([...dialog.querySelectorAll('[data-upload-field]')].map(el=>[el.dataset.uploadField,el.value]));
  setBusy(true);status.textContent='Salvataggio su Drive e nel registro…';
  try{const result=await saveManualOrder(draft,values);dialog.close();clear();toast(result.duplicate?'Ordine già presente: apro la scheda esistente.':'Ordine caricato e salvato su Drive.');window.dispatchEvent(new CustomEvent('order-uploaded',{detail:{id:result.order.id}}));}
  catch(error){status.textContent=error.message;}finally{setBusy(false);}
 };
})();
