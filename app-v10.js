
'use strict';let activeProtocolProgress=null;let data=[],filter='all',selected=null,live=false,canProtocol=false,lastFocus=null;const $=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const isDone=r=>String(r.status||'').trim().toUpperCase()==='PROTOCOLLATO';const canDelete=r=>!isDone(r)&&!r.url;function matchesStatus(r,mode){if(mode==='done')return isDone(r);if(mode==='pending')return !isDone(r);return true;}const fieldIssues=r=>!r.company||!r.ddt||!r.date||!r.cdc||!r.order||(r.order===r.ddt)||!(/^(?:A\s*)?(?:\d{6}|\d{10})$/.test(r.order));let duplicateCache=null;const duplicates=r=>{if(!duplicateCache||duplicateCache.rows!==data)duplicateCache={rows:data,lookup:createDDTDuplicateLookup(data)};return duplicateCache.lookup(r);};const issues=r=>!isDone(r)&&(fieldIssues(r)||duplicates(r).length>0);function toast(s){$('toast').textContent=s;$('toast').classList.remove('hidden');setTimeout(()=>$('toast').classList.add('hidden'),5000)}async function rpc(name,...args){if(name==='ddtWebList')return listDDT();if(name==='ddtWebProtocol'){const r=data.find(r=>r.row===args[0]);if(!r||r.name!==args[2])throw Error('Aggiorna il registro.');return protocolDDT(r,args[1],p=>{if(activeProtocolProgress!==null)DDTProgress.update(activeProtocolProgress,p.fraction*95,p.stage);});}throw Error('Operazione sconosciuta.');}function safeDrive(url){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='drive.google.com'?u:null}catch{return null}}function record(r,index){return{row:index+2,name:String(r[0]||''),company:String(r[1]||''),ddt:String(r[2]||''),date:String(r[3]||''),cdc:String(r[4]||''),order:String(r[5]||''),protocol:String(r[6]||''),status:String(r[7]||''),url:String(r[8]||'')}}function apply(rows){data=rows;duplicateCache=null;$('total').textContent=data.length;$('pending').textContent=data.filter(r=>!isDone(r)).length;$('done').textContent=data.filter(r=>isDone(r)&&r.url).length;$('issues').textContent=data.filter(issues).length;$('period').textContent='Documenti caricati';for(const [id,key,label] of [['cdc','cdc','Tutti i CDC'],['supplier','company','Tutti i fornitori']]){const old=$(id).value;$(id).innerHTML='<option value="">'+label+'</option>'+[...new Set(data.map(r=>r[key]).filter(Boolean))].sort().map(v=>'<option>'+esc(v)+'</option>').join('');$(id).value=old}render()}function render(){const q=$('search').value.toLocaleLowerCase('it');const list=data.filter(r=>matchesStatus(r,filter)&&(filter!=='issues'||issues(r))&&(!$('cdc').value||r.cdc===$('cdc').value)&&(!$('supplier').value||r.company===$('supplier').value)&&Object.values(r).join(' ').toLocaleLowerCase('it').includes(q)).slice().reverse();$('rows').innerHTML=list.map(r=>`<tr tabindex="0" role="row" data-row="${r.row}" aria-label="Apri DDT ${esc(r.ddt)}"><td><div class="supplier">${esc(r.company||'Fornitore da verificare')}</div><div class="muted" style="margin-top:5px">DDT ${esc(r.ddt||'—')}</div></td><td>${esc(r.date||'—')}</td><td><span class="badge">${esc(r.cdc||'—')}</span></td><td>${esc(r.order||'—')}</td><td>${esc(r.protocol||'—')}</td><td><span class="badge ${isDone(r)?'green':'orange'}">${isDone(r)?'Protocollato':'Da protocollare'}</span>${issues(r)?' <span title="Dati da verificare" class="muted">⚑</span>':''}</td><td>${duplicates(r).length?'<span class="badge orange">Possibile duplicato · righe '+duplicates(r).map(x=>x.row).join(', ')+'</span> ':''}${live&&canDelete(r)?'<button class="btn delete-row" data-delete-row="'+r.row+'" aria-label="Elimina riga '+r.row+' e originale da Drive" title="Elimina riga e originale">🗑</button>':'↗'}</td></tr>`).join('');$('empty').classList.toggle('hidden',list.length>0);$('emptyTitle').textContent=data.length?'Nessun documento trovato':'Pronto per i tuoi documenti';$('emptyText').textContent=data.length?'Prova a cambiare la ricerca o i filtri.':'Importa il CSV del registro oppure apri l’interfaccia nello script collegato al foglio.';$('emptyImport').classList.toggle('hidden',data.length>0);$('count').textContent=data.length?`${list.length} di ${data.length} documenti`:'Nessun registro caricato';document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter===filter));document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===filter))}function nav(mode){const help=mode==='help';$('help').classList.toggle('hidden',!help);$('registry').classList.toggle('hidden',help);document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===mode));if(!help){filter=mode;render()}if(window.matchMedia('(max-width:720px)').matches)requestAnimationFrame(()=>$(help?'help':'registry').scrollIntoView({block:'start'}));}function protocolSuggestion(record,rows){
 if(isDone(record)||String(record.protocol||'').trim())return null;
 const related=rows.filter(other=>other.row!==record.row&&sameProtocolOrder(record,other));
 const assigned=[...new Set(related.map(other=>String(other.protocol||'').trim()).filter(Boolean))];
 const stamped=related.filter(other=>isDone(other)&&/^\d{6,20}$/.test(String(other.protocol||'').trim()));
 if(!stamped.length)return null;
 if(assigned.length!==1)return{message:'Per questo ordine risultano protocolli diversi. Verifica prima di scegliere il numero.'};
 const protocol=assigned[0];
 try{assertProtocolOrder(record,protocol,rows);}catch{return{message:'Il protocollo dello stesso ordine risulta usato anche per un altro ordine, fornitore o CDC. Verifica il registro.'};}
 const source=stamped[0];
 return{protocol,message:'Protocollo '+protocol+' già usato per l’ordine '+record.order+' sul DDT '+source.ddt+(source.date?' del '+source.date:'')+'. Numero proposto automaticamente: premi “Protocolla e genera PDF” per questa spedizione.'};
}
function openDetail(row){selected=data.find(r=>r.row===row);if(!selected)return;lastFocus=document.activeElement;const r=selected;$('detailTitle').textContent=(r.company||'Documento')+' · '+(r.ddt||'DDT');$('details').innerHTML=[['Data documento',r.date],['Centro di costo',r.cdc],['Ordine Dussmann',r.order],['Protocollo',r.protocol],['Nome originale',r.name],['Stato',r.status]].map(([k,v])=>`<div class="field"><small>${k}</small><b>${esc(v||'—')}</b></div>`).join('');renderDetailEditor(r);const u=safeDrive(r.url),id=u?.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1];$('preview').innerHTML='<div class="actions"><button class="btn" id="originalView">Visualizza originale</button>'+(id?'<button class="btn" id="stampedView">Visualizza PDF protocollato</button>':'')+'</div><div id="bytePreview" class="note"></div>';document.getElementById('originalView').onclick=()=>showOriginal(r);let mobileOriginal=document.getElementById('mobileOriginal');if(!mobileOriginal){mobileOriginal=document.createElement('button');mobileOriginal.id='mobileOriginal';mobileOriginal.className='btn mobile-original';mobileOriginal.textContent='Originale ↗';mobileOriginal.setAttribute('aria-label','Apri originale con zoom');$('close').before(mobileOriginal);}mobileOriginal.onclick=()=>showOriginal(selected);if(id)document.getElementById('stampedView').onclick=()=>showBytes(id,'application/pdf');const suggestion=protocolSuggestion(r,data);$('protocolInput').value=r.protocol||suggestion?.protocol||'';$('protocolInput').disabled=isDone(r)||!canProtocol;$('saveProtocol').disabled=isDone(r)||!live||!canProtocol;$('saveProtocolOnly').disabled=isDone(r)||!live||!canProtocol;$('protocolHint').textContent=isDone(r)?'Documento già protocollato. Il protocollo esistente è conservato.':suggestion?.message||'Inserisci il numero e premi “Protocolla e genera PDF”. Puoi anche usare “Salva solo protocollo” per generare i PDF in seguito.';$('overlay').classList.remove('hidden');$('close').focus()}function closeDetail(){if(document.getElementById('saveProtocol').dataset.busy)return;releasePreview();$('overlay').classList.add('hidden');$('preview').innerHTML='';lastFocus?.focus()}function parseCSV(text){text=text.replace(/^\uFEFF/,'');const line=text.split(/\r?\n/,1)[0];const sep=(line.match(/;/g)||[]).length>(line.match(/,/g)||[]).length?';':',';let rows=[],row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}else if(c===sep&&!quoted){row.push(cell);cell=''}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v!==''))rows.push(row);row=[];cell=''}else cell+=c}if(quoted)throw Error('CSV non valido: virgolette non chiuse.');row.push(cell);if(row.some(v=>v!==''))rows.push(row);const expected=['Nome file','Azienda','Numero DDT','Data DDT','CDC','Ordine Dussmann','Protocollo','Stato','Link file protocollato'];if(!rows.length||!expected.every((v,i)=>(rows[0][i]||'').trim().toLowerCase()===v.toLowerCase()))throw Error('Importa il CSV del registro con le nove colonne originali, da Nome file a Link file protocollato.');return rows.slice(1).map(record)}const DDTLoadState={loading:false,loaded:false,error:''};
let ddtRefreshPending=null;
function refresh(){
 if(ddtRefreshPending)return ddtRefreshPending;
 ddtRefreshPending=refreshDDTView().finally(()=>{ddtRefreshPending=null;});return ddtRefreshPending;
}
async function refreshDDTView(){
 if(!hasSession()){toast('Premi Accedi con Google per caricare il registro aggiornato.');return false;}
 const b=$('refresh');DDTLoadState.loading=true;DDTLoadState.error='';
 window.dispatchEvent(new Event('ddt-load-state'));b.disabled=true;b.textContent='Caricamento…';
 try{
  const r=await rpc('ddtWebList');live=true;canProtocol=!!r.canProtocol;DDTLoadState.loaded=true;apply(r.rows);
  $('connection').textContent='Registro collegato';$('source').textContent='Letto da Google Sheets';$('notice').classList.add('hidden');$('import').classList.add('hidden');$('uploadDDT').disabled=false;$('scanFolder').disabled=false;$('protocolAll').disabled=false;return true;
 }catch(e){DDTLoadState.error='Lettura DDT non riuscita: '+e.message;toast(DDTLoadState.error);$('connection').textContent='Aggiornamento non riuscito · dati precedenti conservati';return false;}
 finally{DDTLoadState.loading=false;b.disabled=false;b.textContent='↻ Aggiorna';window.dispatchEvent(new Event('ddt-load-state'));}
}
document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>nav(b.dataset.nav));document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;render()});['search','cdc','supplier'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',render));['import','emptyImport'].forEach(id=>$(id).onclick=()=>$('file').click());$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>10*1024*1024)throw Error('Il file supera 10 MB.');apply(parseCSV(await f.text()));live=false;canProtocol=false;$('connection').textContent='Consultazione CSV · nessuna sincronizzazione';$('source').textContent='CSV importato in questa sessione';toast('Registro importato. Google Sheets non è stato modificato.');nav('all')}catch(e){toast(e.message)}finally{e.target.value=''}};$('refresh').onclick=refresh;$('setup').onclick=()=>nav('help');$('back').onclick=()=>nav('all');$('rows').onclick=async e=>{
 const remove=e.target.closest('[data-delete-row]');
 if(remove){
 const row=Number(remove.dataset.deleteRow),record=data.find(r=>r.row===row);
 if(!record||folderBatchBusy)return;if(!canDelete(record))return toast('I documenti già protocollati non possono essere eliminati.');
 const matches=duplicates(record);

 if(!window.confirm('Eliminare dal foglio Google la riga '+row+'?\n\n'+record.company+' · DDT '+record.ddt+'\nNome: '+record.name+'\nProtocollo: '+(record.protocol||'assente')+(matches.length?'\nPossibili duplicati alle righe: '+matches.map(x=>x.row).join(', '):'')+'\n\nControlla quale copia conservare. La foto originale sarà spostata nel Cestino Drive, salvo che sia usata da un’altra riga. Gli eventuali PDF protocollati saranno conservati.'))return;
 remove.disabled=true;toggleBatchBusy(true);
 try{const result=await deletePendingDDTRow(record);closeDetail();await refresh();toast(result.shared?'Riga eliminata. Originale conservato perché usato da un’altra riga.':'Riga eliminata e originale spostato nel Cestino Drive.');}
 catch(error){toast(error.message+' Aggiorna il registro prima di riprovare.');await refresh();}
 finally{toggleBatchBusy(false);remove.disabled=false;}
 return;
 }
 const tr=e.target.closest('tr');if(tr)openDetail(Number(tr.dataset.row))};$('rows').onkeydown=e=>{if(e.key==='Enter'&&!e.target.closest('[data-delete-row]')){const tr=e.target.closest('tr');if(tr)openDetail(Number(tr.dataset.row))}};$('close').onclick=closeDetail;$('overlay').onclick=e=>{if(e.target===$('overlay'))closeDetail()};document.addEventListener('keydown',e=>{if($('overlay').classList.contains('hidden'))return;if(e.key==='Escape')closeDetail();if(e.key==='Tab'){const nodes=[...$('overlay').querySelectorAll('button:not(:disabled),a[href],input:not(:disabled):not([hidden]),select:not(:disabled),iframe')];const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});$('saveProtocol').onclick=async()=>{if(!selected||!live||!canProtocol)return;const p=$('protocolInput').value.trim();if(!/^\d{6,20}$/.test(p))return toast('Inserisci un protocollo numerico da 6 a 20 cifre, mantenendo eventuali zeri iniziali.');activeProtocolProgress=DDTProgress.begin('Protocollazione DDT');$('saveProtocol').disabled=true;$('saveProtocol').dataset.busy='1';$('close').disabled=true;try{const out=await rpc('ddtWebProtocol',selected.row,p,selected.name);delete $('saveProtocol').dataset.busy;closeDetail();DDTProgress.update(activeProtocolProgress,97,'Aggiornamento elenco documenti');await refresh();DDTProgress.finish(activeProtocolProgress,out.warning||'Protocollazione completata');toast(out.warning||'Protocollazione completata.')}catch(e){DDTProgress.finish(activeProtocolProgress,e.message,true);toast(e.message+' Verifica il registro prima di riprovare.');$('saveProtocol').disabled=false}finally{activeProtocolProgress=null;delete $('saveProtocol').dataset.busy;$('close').disabled=false}};if(hasSession())refresh();


let previewURL='';function releasePreview(){document.body.classList.remove('image-docked');document.getElementById('imageModal')?.remove();if(previewURL)URL.revokeObjectURL(previewURL);previewURL='';}
async function showBytes(id,mime,filename){
 const area=document.getElementById('bytePreview');if(!area)return;
 if(mime==='application/pdf'){
  releasePreview();area.textContent='';
  return DDTPDFViewer.open({load:()=>downloadDrive(id),filename:filename||'DDT.pdf',title:filename||'Documento DDT'});
 }
 area.textContent='Caricamento documento…';
 try{
  const bytes=await downloadDrive(id);if(document.getElementById('bytePreview')!==area)return;
  releasePreview();previewURL=URL.createObjectURL(new Blob([bytes],{type:mime}));area.replaceChildren();
  const download=document.createElement('a');download.className='btn';download.href=previewURL;download.download=filename||'DDT'+(mime==='image/png'?'.png':'.jpg');download.textContent='Scarica documento';area.append(download);
  mountImagePreview(area,previewURL);
 }catch(e){if(document.getElementById('bytePreview')===area)area.textContent=e.message;}
}
async function showOriginal(r){
 try{
  if(!hasSession())throw Error('Accedi con Google per aprire il documento originale.');
  toast('Caricamento originale…');
  const f=await originalDDT(r);
  if(selected!==r||$('overlay').classList.contains('hidden'))return;
  await showBytes(f.id,f.mimeType,f.name);
 }catch(e){toast(e.message);}
}
function syncGoogleLogin(){
 $('login').textContent=hasSession()?'Esci da Google':'Accedi con Google';
 $('login').onclick=async()=>{
  if(hasSession()){forgetGoogle();releasePreview();location.reload();return;}
  try{await signInGoogle();syncGoogleLogin();await refresh();}
  catch(e){toast(e.message);if(!oauthClientId())nav('help');}
 };
}
syncGoogleLogin();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncGoogleLogin();});
$('sheetId').value=DDTConfig.sheetId;$('originalFolder').value=DDTConfig.originals;$('stampedFolder').value=DDTConfig.stamped;$('openSheet').onclick=()=>{if(!DDTConfig.sheetId)return nav('help');window.open('https://docs.google.com/spreadsheets/d/'+encodeURIComponent(DDTConfig.sheetId)+'/edit','_blank','noopener')};$('clientId').value=oauthClientId();$('saveConfig').onclick=()=>{const v=$('clientId').value.trim();if(!/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(v))return toast('Inserisci il Client ID OAuth Google completo.');const values={clientId:v,sheetId:$('sheetId').value.trim(),originals:$('originalFolder').value.trim(),stamped:$('stampedFolder').value.trim(),tab:'Foglio1'};if(![values.sheetId,values.originals,values.stamped].every(x=>/^[a-zA-Z0-9_-]{10,}$/.test(x)))return toast('Inserisci gli ID del foglio e delle due cartelle.');Object.assign(DDTConfig,values);localStorage.setItem('ddt-google-config',JSON.stringify(values));localStorage.setItem('ddt-oauth-client-id',v);toast('Configurazione salvata in questo browser. Premi Accedi con Google.');nav('all')};
async function previewDuplicateDDT(file){
 try{
  await DDTPDFViewer.open({
   filename:file.name.replace(/\.[^.]+$/,'')+'.pdf',
   title:'Copia da verificare · '+file.name,
   load:async()=>{
    const bytes=await downloadDrive(file.id);
    if(file.mimeType==='application/pdf')return bytes;
    if(!window.PDFLib)throw Error('Aggiorna l’app per visualizzare l’immagine.');
    const pdf=await PDFLib.PDFDocument.create();
    const image=file.mimeType==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);
    const page=pdf.addPage([image.width,image.height]);
    page.drawImage(image,{x:0,y:0,width:image.width,height:image.height});
    return pdf.save();
   }
  });
 }catch(error){toast(error.message);}
}
function showDuplicateDDTs(items){
 const list=$('duplicateDDTs');
 list.replaceChildren();
 const entries=[...new Map(items.map(item=>[item.file?.id||'row-'+item.row,item])).values()];
 list.hidden=!entries.length;
 if(!entries.length)return;
 $('batchPanel').classList.remove('hidden');
 const title=document.createElement('strong');
 title.textContent='Possibili copie di DDT già registrati';
 list.append(title);
 for(const entry of entries){
  const records=entry.records||[entry];
  const card=document.createElement('div');card.className='duplicate-card';
  if(entry.file){
   const name=document.createElement('p');
   name.textContent='File trovato nella cartella · '+entry.file.name;
   card.append(name);
  }
  for(const record of records){
   const button=document.createElement('button');button.type='button';button.className='btn';
   button.textContent='Apri DDT registrato · '+[record.company,record.ddt,record.date,record.cdc,record.protocol?'Prot. '+record.protocol:''].filter(Boolean).join(' · ');
   button.onclick=()=>{
    const existing=data.find(row=>row.name===record.name&&row.ddt===record.ddt&&row.company===record.company);
    if(existing)openDetail(existing.row);else toast('Documento non più presente nel registro. Aggiorna e riprova.');
   };
   card.append(button);
  }
  if(entry.file){
   const preview=document.createElement('button');preview.type='button';preview.className='btn';
   preview.textContent='Vedi copia in più';preview.onclick=()=>previewDuplicateDDT(entry.file);
   const remove=document.createElement('button');remove.type='button';remove.className='btn';
   remove.textContent='Elimina copia in più';
   const status=document.createElement('p');status.setAttribute('role','status');
   remove.onclick=async()=>{
    if(folderBatchBusy)return toast('Attendi il completamento dell’operazione in corso.');
    if(!window.confirm('Spostare nel Cestino Drive questa copia?\n\n'+entry.file.name+'\n\nIl DDT registrato resta disponibile.'))return;
    remove.disabled=true;preview.disabled=true;
    status.textContent='Controllo della copia…';
    try{
     await trashDuplicateDDT(entry);
     card.remove();
     list.hidden=!list.querySelector('.duplicate-card');
     toast('Copia spostata nel Cestino Drive.');
    }catch(error){status.textContent=error.message;}
    finally{remove.disabled=false;preview.disabled=false;}
   };
   card.append(preview,remove,status);
  }
  list.append(card);
 }
}

$('uploadDDT').onclick=()=>$('uploadFile').click();$('uploadFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;const b=$('uploadDDT');b.disabled=true;b.textContent='Lettura OCR…';try{showDuplicateDDTs([]);const out=await saveUploadedDDT(f);await refresh();if(out.duplicates){$('batchTitle').textContent='Caricamento fermato';$('batchText').textContent='Apri la scheda del DDT già registrato.';showDuplicateDDTs(out.duplicates);return;}toast(out.warning||'Documento caricato. Controlla i dati OCR prima di protocollare.')}catch(e){toast(e.message)}finally{b.disabled=!hasSession();b.textContent='＋ Carica DDT';e.target.value=''}};

document.getElementById('importConfig').onclick=()=>document.getElementById('configFile').click();
document.getElementById('configFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>16384)throw Error('File di configurazione troppo grande.');const c=JSON.parse(await f.text());if(!/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(c.clientId||'')||![c.sheetId,c.originals,c.stamped].every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{10,}$/.test(x)))throw Error('Configurazione non valida.');forgetGoogle();live=false;canProtocol=false;releasePreview();apply([]);const clean={clientId:c.clientId,sheetId:c.sheetId,originals:c.originals,stamped:c.stamped,tab:'Foglio1'};Object.assign(DDTConfig,clean);localStorage.setItem('ddt-google-config',JSON.stringify(clean));localStorage.setItem('ddt-oauth-client-id',clean.clientId);document.getElementById('clientId').value=clean.clientId;document.getElementById('sheetId').value=clean.sheetId;document.getElementById('originalFolder').value=clean.originals;document.getElementById('stampedFolder').value=clean.stamped;toast('Configurazione importata. Premi Accedi con Google.');location.reload();}catch(err){toast('Importazione non riuscita: '+err.message);}finally{e.target.value='';}};

let folderBatchBusy=false,folderBatchStop=false;
const batchControls=['scanFolder','protocolAll','uploadDDT','login','refresh','importConfig','saveConfig','saveProtocol','saveProtocolOnly'];
function toggleBatchBusy(value){folderBatchBusy=value;for(const id of batchControls){const e=document.getElementById(id);if(e)e.disabled=value||!hasSession();}$('stopBatch').classList.toggle('hidden',!value);}
$('stopBatch').onclick=()=>{folderBatchStop=true;$('batchTitle').textContent='Interruzione richiesta: completo il documento corrente…';};
async function runFolderBatch(type){
 if(folderBatchBusy)return;if(!hasSession())return toast('Accedi con Google prima di iniziare.');
 folderBatchStop=false;showDuplicateDDTs([]);toggleBatchBusy(true);$('batchPanel').classList.remove('hidden');
 const label=type==='scan'?'Lettura cartella DDT':'Protocollazione DDT',id=type==='scan'?null:DDTProgress.begin(label);
 $('batchTitle').textContent=label+' in corso…';$('batchText').textContent='Preparazione…';
 const progress=p=>{
  $('batchTitle').textContent=label+' · '+p.current+' / '+p.total;$('batchText').textContent=[p.name,p.stage].filter(Boolean).join(' · ');
  const completed=p.completed??Math.max(0,p.current-1),fraction=p.fraction||0;
  if(id!==null)DDTProgress.update(id,p.total?Math.min(95,95*(completed+fraction)/p.total):null,[p.total?p.current+' / '+p.total:'',p.stage||p.name].filter(Boolean).join(' · '));
 };
 try{
  const out=type==='scan'?await scanDDTFolder(progress,()=>folderBatchStop):await protocolAllDDT(progress,()=>folderBatchStop);
  $('batchTitle').textContent=out.stopped?'Operazione interrotta':'Operazione completata';
  const main=type==='scan'?out.registered+' DDT aggiunti al registro · '+out.skipped+' file già registrati, protocollati o non supportati.':out.done+' PDF protocollati su '+out.total+' documenti con protocollo.';
  $('batchText').textContent=main+(out.errors.length?'\n\nDa verificare:\n'+out.errors.map(e=>e.name+': '+e.error).join('\n'):'');
  if(id!==null)DDTProgress.update(id,null,'Aggiornamento elenchi…');
  if(type==='scan')nav('pending');await refresh();showDuplicateDDTs(out.duplicates||[]);
  if(id!==null)DDTProgress.finish(id,(out.stopped?'Interrotta · ':out.errors.length?'Terminata con segnalazioni · ':'Completata · ')+main,out.stopped);
 }catch(e){$('batchTitle').textContent='Operazione non completata';$('batchText').textContent=e.message+'\nControlla il registro e la cartella prima di riprovare.';if(id!==null)DDTProgress.finish(id,e.message,true);}
 finally{toggleBatchBusy(false);}
}
$('scanFolder').onclick=()=>runFolderBatch('scan');$('protocolAll').onclick=()=>runFolderBatch('protocol');
$('saveProtocolOnly').onclick=async()=>{if(!selected||!live||folderBatchBusy)return;const r=selected,p=$('protocolInput').value.trim();$('saveProtocolOnly').disabled=true;$('saveProtocol').disabled=true;$('saveProtocol').dataset.busy='1';$('close').disabled=true;try{await saveDDTProtocolOnly(r,p);delete $('saveProtocol').dataset.busy;closeDetail();await refresh();toast('Protocollo salvato. Premi “2. Protocolla DDT” per generare i PDF.');}catch(e){toast(e.message);$('saveProtocolOnly').disabled=false;$('saveProtocol').disabled=false;}finally{delete $('saveProtocol').dataset.busy;$('close').disabled=false;}};
window.addEventListener('beforeunload',e=>{if(folderBatchBusy){e.preventDefault();e.returnValue='';}});


function detailChoiceValues(key,r){
 const defaults=key==='company'?['CLINTEX','MONDOFFICE','ECOSI','ALL SERVICE SRL','TOP STORE','LA CASALINDA','MAGRIS','PAREDES','PANZERI','ERREBIAN']:['N102','N110','N153','N148','N154','N157'];
 return [...new Set([...defaults,...data.map(x=>x[key]),r[key]].map(x=>String(x||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'it'));
}
function ddtOriginalName(company,number,original){
 const clean=value=>String(value||'').trim().replace(/[\\/\\\\]/g,'-').replace(/[<>:"|?*\x00-\x1f]/g,'-');
 const supplier=clean(company),ddt=clean(number),extension=String(original||'').match(/\.[a-zA-Z0-9]{1,8}$/)?.[0]||'';
 return supplier&&ddt?supplier+'_DDT_'+ddt+extension:'';
}
function renderDetailEditor(r){
 const editable=live&&canProtocol&&!isDone(r)&&!r.url,disabled=editable?'':'disabled';
 $('rereadDDT').hidden=!editable;
 $('rereadResult').replaceChildren();
 $('details').innerHTML=[['company','Fornitore'],['ddt','Numero DDT'],['date','Data documento'],['cdc','Centro di costo'],['order','Ordine Dussmann'],['name','Nome originale']].map(([key,label])=>{
 const choice=key==='company'||key==='cdc';
 const input=`<input id="edit_${key}" data-detail-key="${key}" value="${esc(r[key])}" ${disabled} ${choice&&r[key]?'hidden':''} ${key==='date'?'placeholder="gg/mm/aaaa"':''} ${choice?`aria-label="${key==='company'?'Nuovo fornitore':'Nuovo centro di costo'}" placeholder="${key==='company'?'Scrivi il nuovo fornitore':'Es. N154'}"`:''}>`;
 const select=choice?`<select id="choice_${key}" aria-label="${label}" ${disabled}><option value="">Seleziona…</option>${detailChoiceValues(key,r).map(v=>`<option value="${esc(v)}" ${v===r[key]?'selected':''}>${esc(v)}</option>`).join('')}<option value="__new__">＋ ${key==='company'?'Nuovo fornitore':'Nuovo centro di costo'}</option></select>`:'';
 return `<div class="field"><label for="${choice?'choice_':'edit_'}${key}">${label}</label>${select}${input}</div>`;
 }).join('')+`<div class="field"><small>Stato</small><b>${esc(r.status)}</b></div>`;
 for(const key of ['company','cdc']){const select=$('choice_'+key),input=$('edit_'+key);input.hidden=select.value!=='__new__';select.onchange=()=>{const fresh=select.value==='__new__';input.hidden=!fresh;input.value=fresh?'':select.value;if(fresh)input.focus();};}
 if(editable){
 const syncName=()=>{const value=ddtOriginalName($('edit_company').value,$('edit_ddt').value,r.name);if(value)$('edit_name').value=value;};
 $('edit_company').addEventListener('input',syncName);$('edit_ddt').addEventListener('input',syncName);
 const previousChoice=$('choice_company').onchange;$('choice_company').onchange=()=>{previousChoice();syncName();};
 syncName();
 }
 $('saveDetails').disabled=!editable;$('editHint').textContent=editable?'Scegli i valori esistenti oppure aggiungine uno nuovo. Salva dati aggiorna il registro. Se cambi il nome originale, devi confermare la rinomina su Drive prima di protocollare.':'Per modificare i dati occorre un registro collegato; i documenti già protocollati sono bloccati.';
}
$('rereadDDT').onclick=async()=>{
 const record=selected,button=$('rereadDDT'),result=$('rereadResult');
 if(!record||!hasSession()||folderBatchBusy||button.hidden)return;
 button.disabled=true;
 result.textContent='Lettura del documento originale…';
 const current=()=>selected===record&&!$('overlay').classList.contains('hidden');
 try{
  const file=await originalDDT(record);
  const fields=await readDDTFields(new Blob([await downloadDrive(file.id)],{type:file.mimeType}),record);
  if(!current())return;
  const labels={company:'Fornitore',ddt:'Numero DDT',date:'Data documento',cdc:'Centro di costo',order:'Ordine Dussmann'};
  const correction=key=>['date','order'].includes(key)&&record[key]&&fields[key]!==record[key]&&
   ddtFutureYear(record[key],key)&&!ddtFutureYear(fields[key],key);
  const eligible=key=>fields[key]&&(
   (!record[key]&&!$('edit_'+key).value.trim())||
   (correction(key)&&$('edit_'+key).value.trim()===record[key])
  );
  const keys=Object.keys(labels).filter(eligible);
  if(!keys.length){result.textContent='La rilettura non ha trovato nuovi valori affidabili da proporre.';return;}
  const list=document.createElement('ul');
  for(const key of keys){
   const item=document.createElement('li');item.textContent=labels[key]+' · '+(correction(key)?record[key]+' → ':'')+fields[key];list.append(item);
  }
  const apply=document.createElement('button');
  apply.type='button';apply.className='btn';apply.textContent='Usa i valori rilevati';
  apply.onclick=()=>{
   if(!current())return;
   let applied=0;
   for(const key of keys.filter(eligible)){
    const input=$('edit_'+key);
    if(key==='company'||key==='cdc'){
     const select=$('choice_'+key);
     if(!Array.from(select.options).some(option=>option.value===fields[key]))select.add(new Option(fields[key],fields[key]),select.options.length-1);
     select.value=fields[key];select.dispatchEvent(new Event('change'));
    }else{
     input.value=fields[key];input.dispatchEvent(new Event('input'));
    }
    applied++;
   }
   result.textContent=applied?'Valori rilevati applicati. Premi “Salva dati” per confermare.':'I campi sono già stati compilati.';
  };
  result.replaceChildren(list,apply);
 }catch(error){if(current())result.textContent=error.message;}
 finally{button.disabled=false;}
};

function detailDirty(){return selected&&[...document.querySelectorAll('[data-detail-key]')].some(e=>e.value.trim()!==selected[e.dataset.detailKey]);}
for(const id of ['saveProtocol','saveProtocolOnly']){const previous=$(id).onclick;$(id).onclick=e=>{if(detailDirty())return toast('Salva prima le correzioni con “Salva dati”.');return previous(e);};}
$('saveDetails').onclick=async()=>{if(!selected||!live||folderBatchBusy)return;const r=selected,changes=Object.fromEntries([...document.querySelectorAll('[data-detail-key]')].map(e=>[e.dataset.detailKey,e.value]));if(changes.name.trim()!==r.name&&!window.confirm('Confermi la rinomina del file originale su Google Drive?\n\nNome attuale:\n'+r.name+'\n\nNuovo nome:\n'+changes.name.trim()+'\n\nLa rinomina verrà salvata anche nel registro prima della protocollazione.'))return;const controls=['saveDetails','saveProtocol','saveProtocolOnly','close'];controls.forEach(id=>$(id).disabled=true);$('saveProtocol').dataset.busy='1';try{await saveDDTDetails(r,changes);delete $('saveProtocol').dataset.busy;closeDetail();await refresh();openDetail(r.row);toast('Dati salvati nel registro. Nome del file originale sincronizzato su Drive.');}catch(e){toast(e.message);}finally{delete $('saveProtocol').dataset.busy;$('close').disabled=false;if(!$('overlay').classList.contains('hidden')){$('saveDetails').disabled=!live||isDone(selected);$('saveProtocol').disabled=!live||isDone(selected);$('saveProtocolOnly').disabled=!live||isDone(selected);}}};

function mountImagePreview(area,url){
 document.getElementById('imageModal')?.remove();
 const previousFocus=document.activeElement;
 const modal=document.createElement('div');modal.id='imageModal';modal.className='image-modal';
 const viewer=document.createElement('section');viewer.className='image-viewer';viewer.setAttribute('role','region');
 const close=()=>{modal.remove();document.body.classList.remove('image-docked');previousFocus?.focus();};
 modal.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close();}});
 viewer.setAttribute('aria-label','Originale DDT ingrandibile');
 const tools=document.createElement('div');tools.className='image-tools';
 const viewport=document.createElement('div');viewport.className='image-viewport';viewport.tabIndex=0;viewport.setAttribute('aria-label','Documento: usa lo scorrimento per leggere le parti ingrandite');
 const img=document.createElement('img');img.src=url;img.alt='Originale DDT';img.draggable=false;
 let zoom=100;const label=document.createElement('output');label.setAttribute('aria-live','polite');
 const range=document.createElement('input');range.type='range';range.min='50';range.max='600';range.step='25';range.value='100';range.setAttribute('aria-label','Zoom originale');
 const button=(text,title,action)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=text;b.setAttribute('aria-label',title);b.onclick=action;tools.append(b);return b;};
 const update=value=>{zoom=Math.max(50,Math.min(600,value));img.style.width=zoom+'%';range.value=String(zoom);label.textContent=zoom+'%';};
 button('−','Riduci zoom',()=>update(zoom-25));tools.append(range,label);button('+','Aumenta zoom',()=>update(zoom+25));
 button('Adatta','Adatta il documento alla larghezza',()=>{update(100);viewport.scrollTop=0;viewport.scrollLeft=0;});
 button('Schermo intero','Apri anteprima a schermo intero',async()=>{try{if(document.fullscreenElement===viewer)await document.exitFullscreen();else await viewer.requestFullscreen();}catch{toast('Schermo intero non disponibile. Usa lo zoom oppure Apri documento.');}});
 const closeButton=button('Chiudi ×','Chiudi immagine e torna ai dati',close);
 const handle=document.createElement('div');handle.className='image-drag-handle';handle.textContent='Originale DDT · anteprima affiancata ai dati';
 let windowDrag=null;
 handle.onpointerdown=e=>{if(document.body.classList.contains('image-docked')||e.button!==0||document.fullscreenElement===viewer)return;e.preventDefault();const rect=viewer.getBoundingClientRect();windowDrag={x:e.clientX,y:e.clientY,left:rect.left,top:rect.top};handle.setPointerCapture(e.pointerId);};
 handle.onpointermove=e=>{if(!windowDrag)return;const rect=viewer.getBoundingClientRect();const left=Math.max(0,Math.min(window.innerWidth-rect.width,windowDrag.left+e.clientX-windowDrag.x));const top=Math.max(0,Math.min(window.innerHeight-rect.height,windowDrag.top+e.clientY-windowDrag.y));viewer.style.left=left+'px';viewer.style.top=top+'px';};
 const stopWindowDrag=()=>{windowDrag=null;};handle.onpointerup=stopWindowDrag;handle.onpointercancel=stopWindowDrag;handle.onlostpointercapture=stopWindowDrag;
 viewport.append(img);viewer.append(handle,tools,viewport);modal.append(viewer);document.body.append(modal);document.body.classList.add('image-docked');
 const reopen=document.createElement('button');reopen.type='button';reopen.className='btn';reopen.textContent='Apri immagine con zoom';reopen.onclick=()=>mountImagePreview(area,url);area.querySelector('[data-reopen-image]')?.remove();reopen.dataset.reopenImage='1';area.append(reopen);closeButton.focus();
 range.oninput=()=>update(Number(range.value));
 viewport.onkeydown=e=>{if(e.key==='+'||e.key==='='){e.preventDefault();update(zoom+25);}else if(e.key==='-'){e.preventDefault();update(zoom-25);}};
 viewport.addEventListener('wheel',e=>{
  if(!e.deltaY)return;e.preventDefault();
  const rect=viewport.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const old=zoom,left=viewport.scrollLeft,top=viewport.scrollTop;
  update(zoom+(e.deltaY<0?25:-25));
  const scale=zoom/old;viewport.scrollLeft=(left+x)*scale-x;viewport.scrollTop=(top+y)*scale-y;
 },{passive:false});
 const touches=new Map();let gesture=null;
 const touchGeometry=()=>{const points=[...touches.values()];if(points.length<2)return null;return {distance:Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y),x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2};};
 viewport.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});viewport.setPointerCapture(e.pointerId);const g=touchGeometry();gesture=g?{...g,zoom,left:viewport.scrollLeft,top:viewport.scrollTop}:{x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};});
 viewport.addEventListener('pointermove',e=>{if(!touches.has(e.pointerId))return;e.preventDefault();touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=touchGeometry();if(g&&gesture?.distance){const rect=viewport.getBoundingClientRect(),x=gesture.x-rect.left,y=gesture.y-rect.top;update(Math.round(gesture.zoom*g.distance/Math.max(1,gesture.distance)));const scale=zoom/gesture.zoom;viewport.scrollLeft=(gesture.left+x)*scale-(g.x-rect.left);viewport.scrollTop=(gesture.top+y)*scale-(g.y-rect.top);}else if(!g&&gesture){viewport.scrollLeft=gesture.left+gesture.x-e.clientX;viewport.scrollTop=gesture.top+gesture.y-e.clientY;}});
 const finishTouch=e=>{touches.delete(e.pointerId);const point=[...touches.values()][0];gesture=point?{x:point.x,y:point.y,left:viewport.scrollLeft,top:viewport.scrollTop}:null;};
 viewport.addEventListener('pointerup',finishTouch);viewport.addEventListener('pointercancel',finishTouch);viewport.addEventListener('lostpointercapture',finishTouch);
 let drag=null;
 viewport.onpointerdown=e=>{if(e.pointerType!=='mouse'||e.button!==0)return;drag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);viewport.classList.add('dragging');};
 viewport.onpointermove=e=>{if(!drag)return;viewport.scrollLeft=drag.left+drag.x-e.clientX;viewport.scrollTop=drag.top+drag.y-e.clientY;};
 const end=()=>{drag=null;viewport.classList.remove('dragging');};viewport.onpointerup=end;viewport.onpointercancel=end;viewport.onlostpointercapture=end;update(100);
}
