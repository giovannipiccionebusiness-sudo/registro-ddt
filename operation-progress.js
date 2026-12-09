/* Session-only progress. Percentages advance at completed workflow milestones. */
'use strict';
var DDTProgress=(()=>{
 const panel=document.createElement('section');panel.id='operationProgress';panel.hidden=true;panel.setAttribute('aria-label','Avanzamento operazione');
 const title=document.createElement('strong'),text=document.createElement('span'),bar=document.createElement('progress');bar.max=100;bar.setAttribute('aria-label','Completamento');
 text.setAttribute('role','status');text.setAttribute('aria-live','polite');panel.append(title,bar,text);document.body.append(panel);
 let sequence=0,active=null,timer,navSequence=0;
 function begin(label){clearTimeout(timer);const id=++sequence;active=id;panel.hidden=false;panel.classList.remove('progress-error');title.textContent=label;bar.removeAttribute('value');text.textContent='Preparazione…';return id;}
 function update(id,value,message){if(id!==active)return;if(value===null)bar.removeAttribute('value');else bar.value=Math.max(bar.value||0,Math.min(100,value));text.textContent=message+(value===null?'':' · '+Math.round(bar.value)+'%');}
 function finish(id,message,error=false){if(id!==active)return;if(!error)bar.value=100;panel.classList.toggle('progress-error',error);text.textContent=message;active=null;timer=setTimeout(()=>{if(active===null)panel.hidden=true;},error?10000:3500);}
 async function transition(label,work){const request=++navSequence;const id=active===null?begin(label):null;
  await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
  if(request!==navSequence)return;
  try{await work();if(id!==null)finish(id,'Schermata pronta');}catch(error){if(id!==null)finish(id,error.message,true);throw error;}
 }
 return {begin,update,finish,transition};
})();
