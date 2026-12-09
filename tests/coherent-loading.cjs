const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('app-v10.js','utf8'),orders=fs.readFileSync('orders-v12.js','utf8');
const elements=new Map(),events=new Map(),snapshots=[];
const $=id=>{if(!elements.has(id))elements.set(id,{textContent:'',innerHTML:'',disabled:false,classList:{add(){},remove(){}},setAttribute(){}});return elements.get(id);};
let nextDDT,nextOrders;
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
const ctx={console,$,hasSession:()=>true,toast:()=>{},Event:class{constructor(type){this.type=type;}},window:{dispatchEvent:e=>{for(const fn of events.get(e.type)||[])fn();},addEventListener:(name,fn)=>{if(!events.has(name))events.set(name,[]);events.get(name).push(fn);}},OrdersState:{orders:[],links:[],loaded:false,error:''},selected:null,syncFilters:()=>{},E:s=>String(s),related:()=>[],needsRequest:()=>false,state:()=> 'Da consegnare / DDT mancante',rpc:()=>nextDDT.promise,fetchOrders:async()=>{const result=await nextOrders.promise;Object.assign(ctx.OrdersState,{orders:result,loaded:true,error:''});}};
vm.createContext(ctx);vm.runInContext('let live=false,canProtocol=false;',ctx);
vm.runInContext(app.slice(app.indexOf('const DDTLoadState='),app.indexOf("document.querySelectorAll('[data-nav]')",app.indexOf('const DDTLoadState='))),ctx);
vm.runInContext(orders.slice(orders.indexOf(' const orderDataReady='),orders.indexOf(' const eligibleForRequest=')),ctx);
vm.runInContext(orders.slice(orders.indexOf(' function renderOverview(){'),orders.indexOf(' function renderOrders(){')),ctx);
ctx.renderOrders=()=>{ctx.renderOverview();snapshots.push({ready:vm.runInContext('orderDataReady()',ctx),html:$('overviewMetrics').innerHTML,hint:$('overviewHint').textContent});};ctx.apply=()=>ctx.renderOrders();
vm.runInContext(orders.slice(orders.indexOf(' let ordersLoadPending='),orders.indexOf(' window.orderFormDirty')),ctx);
vm.runInContext(orders.slice(orders.indexOf(' const baseRefresh=refresh;'),orders.indexOf(' const baseEditor=')),ctx);
const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
(async()=>{
 // Orders arrive before DDT: not one provisional metric can be displayed.
 nextDDT=defer();nextOrders=defer();const initial=ctx.refresh();const same=ctx.refresh();assert.equal(initial,same);
 nextOrders.resolve([{id:'one'}]);await tick();assert(snapshots.every(s=>!s.ready&&!s.html.includes('<strong>1</strong>')));
 nextDDT.resolve({rows:[],canProtocol:true});await initial;assert.equal(snapshots.at(-1).ready,true);assert(snapshots.at(-1).html.includes('<strong>1</strong>'));
 // DDT first, with an old complete dataset still in memory.
 snapshots.length=0;nextDDT=defer();nextOrders=defer();const reload=ctx.refresh();nextDDT.resolve({rows:[],canProtocol:true});await tick();assert(snapshots.every(s=>!s.ready));nextOrders.resolve([{id:'one'},{id:'two'}]);await reload;assert.equal(snapshots.at(-1).ready,true);assert(snapshots.at(-1).html.includes('<strong>2</strong>'));
 // DDT failure cannot combine old documents with freshly loaded orders.
 snapshots.length=0;nextDDT=defer();nextOrders=defer();const failure=ctx.refresh();nextOrders.resolve([{id:'three'}]);nextDDT.reject(Error('offline'));await failure;assert(snapshots.every(s=>!s.ready));assert(snapshots.at(-1).hint.includes('offline'));
 // Orders failure also keeps every aggregate unavailable.
 snapshots.length=0;nextDDT=defer();nextOrders=defer();const orderFailure=ctx.refresh();nextDDT.resolve({rows:[]});nextOrders.reject(Error('ordini offline'));await orderFailure;assert(snapshots.every(s=>!s.ready));assert(snapshots.at(-1).hint.includes('ordini offline'));
 // Independent startup loads, rather than a coordinated refresh, obey the same readiness gate.
 snapshots.length=0;ctx.OrdersState.loaded=false;vm.runInContext('DDTLoadState.loaded=false;DDTLoadState.error="";',ctx);nextDDT=defer();nextOrders=defer();const ddt=vm.runInContext('refreshDDTView()',ctx),order=ctx.load();nextOrders.resolve([{id:'four'}]);await tick();assert(snapshots.every(s=>!s.ready));nextDDT.resolve({rows:[]});await Promise.all([ddt,order]);assert.equal(snapshots.at(-1).ready,true);
 console.log('PASS coherent counters: orders-first, DDT-first, refresh deduplication, failed source, and independent startup loads never show intermediate metrics.');
})().catch(error=>{console.error(error);process.exitCode=1;});
