const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const elements=[];const document={body:{append:()=>{}},createElement:tag=>{const el={tag,value:0,hidden:false,textContent:'',attributes:{},classList:{add(){},remove(){},toggle(){}},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];if(k==='value')this.value=0;},append(){}};elements.push(el);return el;}};
const ctx={document,requestAnimationFrame:cb=>queueMicrotask(cb),setTimeout:(cb,delay)=>{if(!delay)queueMicrotask(cb);return 1;},clearTimeout:()=>{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('operation-progress.js','utf8'),ctx);
(async()=>{const p=ctx.DDTProgress,panel=elements[0],bar=elements.find(e=>e.tag==='progress'),text=elements.find(e=>e.tag==='span');
const id=p.begin('Test');assert.equal(panel.hidden,false);p.update(id,30,'Verifica');assert.equal(bar.value,30);p.update(id,10,'Fase');assert.equal(bar.value,30);p.finish(id,'Errore',true);assert.equal(bar.value,30);assert.equal(text.textContent,'Errore');
const next=p.begin('Nuovo');p.update(id,100,'Vecchio');assert.equal(bar.value,0);p.update(next,70,'PDF');p.finish(next,'Completato');assert.equal(bar.value,100);
let done=false;await p.transition('Ordini',async()=>{await Promise.resolve();done=true;});assert(done);assert.equal(text.textContent,'Schermata pronta');
await assert.rejects(p.transition('Errore',()=>{throw Error('offline');}),/offline/);assert.equal(text.textContent,'offline');
console.log('PASS progress UI: milestones, stale operations ignored, errors retain incomplete state, async navigation awaited.');})().catch(e=>{console.error(e);process.exitCode=1;});
