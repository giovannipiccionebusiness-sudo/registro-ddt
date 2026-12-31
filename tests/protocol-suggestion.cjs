const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const api=fs.readFileSync('api-v10.js','utf8'),app=fs.readFileSync('app-v10.js','utf8');
const elements=new Map();const $=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',disabled:false,innerHTML:'',onclick:null,classList:{remove(){}},focus(){}});return elements.get(id);};
const c={console,navigator:{},localStorage:{getItem:()=>null},sessionStorage:{getItem:()=>null,removeItem(){}},document:{activeElement:null,getElementById:$},$,esc:String,isDone:r=>r.status==='PROTOCOLLATO',safeDrive:()=>null,renderDetailEditor(){},data:[],selected:null,live:true,canProtocol:true};vm.createContext(c);vm.runInContext(api,c);vm.runInContext(app.slice(app.indexOf('function protocolSuggestion('),app.indexOf('function closeDetail(')),c);
for(const [order,ddt,first,protocol,cdc] of [['A2026396178','266200444','266201328','121403497','N153'],['A2026395482','266201326','266199516','121002473','N153'],['A2026395598','266199494','266201325','121403496','N148']]){
 const pending={row:2,order,ddt,cdc,company:'MONDOFFICE',protocol:'',status:'DA PROTOCOLLARE',name:ddt+'.PDF'};
 const source={...pending,row:3,ddt:first,protocol,status:'PROTOCOLLATO',date:'14/12/2026'};
 c.data=[pending,source];c.openDetail(2);assert.equal($('protocolInput').value,protocol);assert($('protocolHint').textContent.includes(first));assert($('protocolHint').textContent.includes(order));assert.equal(pending.protocol,'');assert.equal($('saveProtocol').disabled,false);
 c.data=[{...pending,protocol:'009999999'},source];c.openDetail(2);assert.equal($('protocolInput').value,'009999999');
 c.data=[pending,{...source,cdc:cdc==='N148'?'N153':'N148'}];c.openDetail(2);assert.equal($('protocolInput').value,'');
 c.data=[pending,source,{...source,row:4,protocol:'009999999'}];c.openDetail(2);assert.equal($('protocolInput').value,'');assert($('protocolHint').textContent.includes('protocolli diversi'));
 c.data=[pending,source,{...source,row:4,order:'A2026000000'}];c.openDetail(2);assert.equal($('protocolInput').value,'');assert($('protocolHint').textContent.includes('altro ordine'));
 c.data=[source];c.openDetail(3);assert.equal($('protocolInput').value,protocol);assert.equal($('protocolInput').disabled,true);
}
const r={row:2,order:'A2026396178',ddt:'1',company:'MONDOFFICE',cdc:'N153',protocol:'',status:'DA PROTOCOLLARE'};
assert.equal(c.protocolSuggestion(r,[r,{...r,row:3,status:'PROTOCOLLATO',protocol:'001234567'}]).protocol,'001234567');
assert.equal(c.protocolSuggestion(r,[r,{...r,row:3,status:'DA PROTOCOLLARE',protocol:'001234567'}]),null);
console.log('PASS automatic suggestion: three live order pairs, source DDT hint, no automatic writes, saved protocol preserved, conflicts and cross-order collisions, completed documents, leading zeros.');
