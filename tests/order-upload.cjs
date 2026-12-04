const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('orders-upload.js','utf8');
const ctx={console,Blob,crypto:require('node:crypto').webcrypto,navigator:{},DDTConfig:{sheetId:'sheet'},driveURL:'drive/',sheetURL:'sheets/',literal:s=>s,jsonOptions:(method,body)=>({method,body}),orderValues:o=>[o.id,o.number,o.company,o.site,o.cdc,o.date,o.due,o.manual,o.fileId,o.url,o.filename,o.emailId,o.hash,o.imported,o.warnings,o.notes,o.updated,o.address]};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('orders-core-v12.js','utf8'),ctx);ctx.OrdersState={orders:[],sites:[]};
vm.runInContext(source.slice(0,source.lastIndexOf('(()=>{')),ctx);
let uploads=0,appends=0,files=[],stored=null,fail=false;
ctx.withOrdersLock=fn=>fn();ctx.fetchOrders=async()=>{};ctx.orderDestination=async()=> 'folder';ctx.listFiles=async()=>[];
ctx.googleRequest=async(url,options)=>options?{}:url.includes('?q=')?{files}:{parents:['folder']};
ctx.uploadDrive=async(blob,metadata)=>{uploads++;files=[{id:'pdf',name:metadata.name,appProperties:metadata.appProperties}];return files[0];};
ctx.ordersAppend=async(tab,rows)=>{assert.equal(tab,'Ordini');appends++;if(fail)throw Error('network');stored=rows[0];};
const values={number:'A/2026/123456',company:'Clintex',site:'Tribunale',cdc:'n153',date:'04/12/2026',address:'Via Roma 1',notes:'Manuale'};
const draft={blob:new Blob(['pdf']),hash:'abcd',sourceHash:'source',filename:'ordine.pdf'};
(async()=>{
 let result=await ctx.saveManualOrder(draft,values);assert.equal(result.order.number,'A2026123456');assert.equal(stored.length,18);assert.equal(stored[4],'N153');assert.equal(stored[12],'abcd');assert.equal(stored[8],'pdf');assert.equal(stored[17],'Via Roma 1');assert.equal(uploads,1);
 ctx.OrdersState.orders=[result.order];result=await ctx.saveManualOrder(draft,values);assert.equal(result.duplicate,true);assert.equal(uploads,1);assert.equal(appends,1);
 // Same order with a different PDF must not create another registry entry.
 result=await ctx.saveManualOrder({...draft,hash:'other',sourceHash:'other'},values);assert.equal(result.duplicate,true);assert.equal(appends,1);
 ctx.OrdersState.orders=[];files=[];fail=true;await assert.rejects(ctx.saveManualOrder(draft,values),/conservato su Drive/);assert.equal(uploads,2);
 fail=false;await ctx.saveManualOrder(draft,values);assert.equal(uploads,2);assert.equal(appends,3);
 await assert.rejects(ctx.saveManualOrder(draft,{...values,date:'31/02/2026'}),/data valida/);
 await assert.rejects(ctx.saveManualOrder(draft,{...values,number:'123456'}),/completo/);
 for(const file of [{size:1,type:'text/plain'},{size:8388609,type:'application/pdf'},{size:0,type:'application/pdf'}])assert.throws(()=>ctx.validateOrderUploadFile(file));
 ctx.PDFLib={PDFDocument:{load:async()=>({getPageCount:()=>1})}};ctx.ocrDDT=async()=>{throw Error('OCR offline');};
 const pdf=new Blob(['%PDF'],{type:'application/pdf'});pdf.name='ordine.pdf';const prepared=await ctx.prepareOrderUpload(pdf);assert(prepared.warning.includes('Compila'));assert.equal(prepared.hash.length,64);assert.equal(prepared.blob,pdf);
 console.log('PASS manual order upload: validation, OCR failure fallback, Drive and 18-column registry, duplicates, preserved PDF and safe retry.');
})().catch(error=>{console.error(error);process.exitCode=1;});
