const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
async function test(file){
 const c={console,navigator:{},localStorage:{getItem:()=>null},sessionStorage:{getItem:()=>null,removeItem:()=>{}},setTimeout,clearTimeout};vm.createContext(c);vm.runInContext(fs.readFileSync(file,'utf8'),c);
 const r={row:2,name:'MONDOFFICE_DDT_266200444.PDF',company:'MONDOFFICE',ddt:'266200444',date:'11/12/2026',cdc:'N153',order:'A2026396178',protocol:'',status:'DA PROTOCOLLARE',url:''};
 const p='121403497',other={...r,row:3,name:'MONDOFFICE_DDT_266201328.PDF',ddt:'266201328',date:'14/12/2026',protocol:p,status:'PROTOCOLLATO',url:'existing.pdf'};
 assert(c.sameProtocolOrder(r,other));assert(c.sameProtocolOrder(r,{...other,order:' 2026396178 ',company:'mondoffice',cdc:' n153 '}));
 for(const diff of [{order:'A2026395482'},{company:'CLINTEX'},{cdc:'N148'},{order:''},{order:'396178'},{company:''}])assert(!c.sameProtocolOrder(r,{...other,...diff}));
 assert.throws(()=>c.assertProtocolOrder(r,p,[other,{...other,row:4,order:'A2026395482'}]),/altro ordine/);
 let rows=[r,other],drift=false,uploads=0,writes=0,stale=false;
 c.listDDT=async()=>({rows});c.checkSnapshot=async()=>{};c.originalDDT=async()=>({id:'original',name:r.name,mimeType:'application/pdf'});
 c.listFiles=async folder=>folder==='originals'?[{id:'original',name:r.name,mimeType:'application/pdf'}]:[];c.downloadDrive=async()=>new Uint8Array([1]);c.stampBytes=async()=>({});
 c.uploadDrive=async()=>{uploads++;if(drift)rows.push({...other,row:4,order:'A2026395482'});return{id:'output',webViewLink:'output.pdf'};};
 vm.runInContext("DDTConfig.sheetId='sheet';DDTConfig.originals='originals';DDTConfig.stamped='stamped';",c);
 c.googleRequest=async(url,opt)=>{
  if(url.includes('values:batchGet'))return{valueRanges:[{values:[c.recordValues(stale?{...r,name:'changed'}:r)]},{values:rows.map(c.recordValues)}]};
  if(opt?.method==='PUT'){writes++;assert.deepEqual(JSON.parse(opt.body).values[0].slice(0,1),[p]);}return{};
 };
 await c.saveDDTProtocolOnly(r,p);assert.equal(writes,1);
 await c.protocolDDT(r,p);assert.equal(writes,2);assert.equal(uploads,1);assert.equal(other.url,'existing.pdf');
 rows=[r,{...other,cdc:'N148'}];await assert.rejects(c.saveDDTProtocolOnly(r,p),/altro ordine/);await assert.rejects(c.protocolDDT(r,p),/altro ordine/);assert.equal(writes,2);assert.equal(uploads,1);
 rows=[r,other];drift=true;await assert.rejects(c.protocolDDT(r,p),/altro ordine/);assert.equal(writes,2);
 if(file.includes('v10')){rows=[r,other];drift=false;stale=true;await assert.rejects(c.protocolDDT(r,p),/cambiato/);assert.equal(writes,2);}
 console.log('PASS '+file+': same-order deliveries, normalization, missing/short order, cross-order/supplier/CDC rejection, save-only, separate PDF, late collision'+(file.includes('v10')?', stale record':''));
}
(async()=>{for(const f of ['api.js','api-v10.js'])await test(f)})().catch(e=>{console.error(e);process.exitCode=1;});
