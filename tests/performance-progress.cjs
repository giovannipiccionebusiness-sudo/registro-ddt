const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const ctx={console,navigator:{},localStorage:{getItem:()=>null},sessionStorage:{getItem:()=>null,removeItem:()=>{}},setTimeout,clearTimeout};vm.createContext(ctx);
vm.runInContext(fs.readFileSync('api-v10.js','utf8'),ctx);
const r={row:2,name:'file.pdf',company:'Clintex',ddt:'1/2',date:'09/12/2026',cdc:'N153',order:'A2026123456',protocol:'00123456',status:'DA PROTOCOLLARE',url:''};
// Compare the indexed duplicate lookup to the existing authoritative matcher.
const variants=[r,{...r,row:3,name:'✅ file.pdf'}, {...r,row:4,name:'other',company:'CLINTEX SRL',ddt:'1 / 2',date:'9-12-2026'},{...r,row:5,ddt:'99',name:'different'}, {...r,row:6,name:'x',date:'09.12.2026'}];
const lookup=ctx.createDDTDuplicateLookup(variants);for(const d of variants)assert.equal(JSON.stringify(lookup(d)),JSON.stringify(ctx.duplicateDDTRows(d,variants)));
// Repeated order counts share one match calculation per DDT, then invalidate on refresh.
vm.runInContext(fs.readFileSync('orders-core-v12.js','utf8'),ctx);
ctx.data=Array.from({length:200},(_,i)=>({...r,row:i+2,name:'f'+i,order:'A2026'+String(i%70).padStart(6,'0')}));
ctx.OrdersState={orders:Array.from({length:70},(_,i)=>({id:String(i),number:'A2026'+String(i).padStart(6,'0'),company:'Clintex',cdc:'N153'})),links:[]};let matches=0;
ctx.C={match:(...args)=>{matches++;return ctx.OrdersCore.match(...args);}};
const ui=fs.readFileSync('orders-v12.js','utf8');vm.runInContext(ui.slice(ui.indexOf(' let relationCache=null;'),ui.indexOf(' const state=')),ctx);
for(let repeat=0;repeat<6;repeat++)for(const order of ctx.OrdersState.orders)assert(ctx.related(order).every(d=>ctx.OrdersCore.match(d,ctx.OrdersState.orders,[]).order.id===order.id));
assert.equal(matches,200);ctx.OrdersState.links=[{key:ctx.OrdersCore.ddtKey(ctx.data[0]),orderId:'1'}];assert(ctx.related(ctx.OrdersState.orders[1]).includes(ctx.data[0]));assert.equal(matches,400);
// Protocol writes: no repeated full-register reads; collisions and stale records still block.
vm.runInContext("accessToken='test';expiresAt=Date.now()+60000;",ctx);ctx.checkSnapshot=async()=>{};ctx.listFiles=async folder=>folder==='originals'?[{id:'original',name:r.name,mimeType:'application/pdf'}]:[];
ctx.downloadDrive=async()=>new Uint8Array([1]);ctx.stampBytes=async()=>({});let uploads=0,writes=0,reads=0,duplicate=false,changed=false;
ctx.uploadDrive=async()=>{uploads++;return{id:'out',webViewLink:'https://drive.google.com/file/d/out/view'};};
vm.runInContext("DDTConfig.sheetId='sheet';DDTConfig.originals='originals';DDTConfig.stamped='stamped';",ctx);
ctx.googleRequest=async(url,options)=>{
 if(url.includes('values:batchGet')){reads++;return{valueRanges:[{values:[ctx.recordValues(changed?{...r,name:'changed'}:r)]},{values:duplicate?[[r.protocol],[r.protocol]]:[[r.protocol]]}]};}
 if(options?.method==='PUT'){writes++;return{};}return{};
};
(async()=>{
 const progress=[];await ctx.protocolDDT(r,r.protocol,p=>progress.push(p));assert.equal(reads,2);assert.equal(writes,1);assert.equal(uploads,1);assert.equal(progress.at(-1).fraction,1);assert(progress.every((p,i)=>!i||p.fraction>=progress[i-1].fraction));
 duplicate=true;await assert.rejects(ctx.protocolDDT(r,r.protocol),/già utilizzato/);assert.equal(writes,1);
 duplicate=false;changed=true;await assert.rejects(ctx.protocolDDT(r,r.protocol),/cambiato/);assert.equal(uploads,1);
 // A protocol claimed while creating the PDF is caught before committing its registry entry.
 changed=false;ctx.uploadDrive=async()=>{duplicate=true;return{id:'saved'};};await assert.rejects(ctx.protocolDDT(r,r.protocol),/già utilizzato/);assert.equal(writes,1);
 // Batch reports failures and advances completed count only after each document finishes.
 ctx.listDDT=async()=>({rows:[r,{...r,row:3,name:'second.pdf'}]});let batchCalls=0;ctx.protocolDDT=async(record,p,cb)=>{batchCalls++;cb({fraction:.5,stage:'PDF'});if(record.row===3)throw Error('test failure');return{};};
 const events=[];const report=await ctx.protocolAllDDT(p=>events.push(p));assert.equal(report.done,1);assert.equal(report.errors.length,1);assert.equal(report.processed,2);assert.equal(events.at(-1).completed,2);
 const stopped=await ctx.protocolAllDDT(()=>{},()=>true);assert.equal(stopped.stopped,true);assert.equal(stopped.done,0);assert.equal(batchCalls,2);
 console.log('PASS performance: 200 matches for 420 order lookups, duplicate lookup parity, two bounded protocol checks, collision/stale safety, stage progress, batch errors and cancellation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
