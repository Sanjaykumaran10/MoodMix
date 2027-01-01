'use strict';
let lastWidgetSnapshot='';
let deletingCompletion=false;
function syncWidgets(){
 if(!window.Android?.syncWidget||storageBlocked)return;
 try{
  const ideas=pool('','random').filter(a=>a.id.startsWith('a')).map(a=>({id:a.id,title:a.title,m:a.m,category:cat(a.cat).name}));
  const snapshot=JSON.stringify(ideas);
  if(snapshot!==lastWidgetSnapshot){Android.syncWidget(snapshot);lastWidgetSnapshot=snapshot}
 }catch(e){}
}
function openWidgetSetup(){
 openSheet('Put a little life on your home screen','Two offline widgets, styled to match MoodMix.','<div class="widget-preview widget-preview-mix"><span>✳ MOODMIX</span><b>Your next mix</b><strong>Take a walk and notice three small things.</strong><small>Movement · 10 min</small><div><span>↻ Shuffle</span><span>Open →</span></div></div><button class="primary" onclick="pinMoodWidget(false)">Add Daily Mix widget</button><div class="widget-preview widget-preview-remedy"><span>♡ LIFE REMEDY</span><strong>If you’re confused, write down your thoughts.</strong><small>Today’s little reminder</small></div><button class="primary" onclick="pinMoodWidget(true)">Add Life Remedy widget</button><p class="sub spaced">If your launcher doesn’t support the add button, long-press your home screen → Widgets → MoodMix. The widget follows your selected categories and time, location and energy filters. Only built-in activity titles are shown, never your custom activities, private memory photos or notes.</p>')
}
function pinMoodWidget(remedy){syncWidgets();if(window.Android?.pinWidget){try{Android.pinWidget(remedy)}catch(_){toast('Long-press the home screen and choose Widgets.')}}else toast('On Android, long-press the home screen and choose Widgets.')}
window.openWidgetDestination=function(kind,id){
 if(storageBlocked)return;if(booting){bootCallbacks.push(()=>window.openWidgetDestination(kind,id));return;}
 if(spinBusy||mysteryBusy||photoBusy||savingMemory||deletingCompletion||page==='capture'){toast('Finish your current activity or memory before opening another.');return;}
 if(kind==='remedy'){go('remedies');return}
 if(kind==='mix'){
  const a=lookup(id);if(!a||!pool('','random').some(x=>x.id===id)){go('spin');toast('Select a new mix with your current filters.');return}
  source='widget';currentCat='';remember(a);go('result')
 }
};
function confirmIdeaRemoval(id){
 const a=lookup(id);if(!a)return;
 if(state.timer?.id===id){toast('Cancel or complete this timer first.');return}
 if(id.startsWith('c')){deleteCustom(id);return}
 openSheet('Hide this activity?','This idea will no longer appear in the wheel, recommendations, library or widget. You can restore it any time from You → Hidden activities. Existing completions remain.','<p class="sub">'+esc(a.title)+'</p><button class="primary" onclick="hideIdea(\''+id+'\')">Hide activity</button><button class="outline spaced" style="width:100%" onclick="closeSheet()">Keep it</button>')
}
function hideIdea(id){
 if(state.timer?.id===id)return toast('Cancel or complete this timer first.');
 if(!BUILTIN.some(a=>a.id===id)||state.hidden.includes(id))return;
 const before={hidden:[...state.hidden],fav:[...state.fav],recent:[...state.recent]};
 state.hidden.push(id);state.fav=state.fav.filter(x=>x!==id);state.recent=state.recent.filter(x=>x!==id);
 if(!save()){Object.assign(state,before);return toast('Could not hide this idea.')}
 if(result?.id===id)result=null;closeSheet();if(page==='result')go('library');else render();toast('Activity hidden.');
}
function hiddenActivities(){
 const hidden=BUILTIN.filter(a=>state.hidden.includes(a.id));
 openSheet('Hidden activities','Restore an activity to make it eligible for suggestions again.',hidden.length?'<div class="list">'+hidden.map(a=>'<div class="list-item"><div><p>'+esc(a.title)+'</p><small class="small">'+esc(cat(a.cat).name)+' · '+a.m+' min</small></div><button class="restore-link" onclick="restoreIdea(\''+a.id+'\')">Restore</button></div>').join('')+'</div>':'<div class="empty">No activities hidden.</div>')
}
function restoreIdea(id){const before=[...state.hidden];state.hidden=state.hidden.filter(x=>x!==id);if(!save()){state.hidden=before;return toast('Could not restore this idea.')}closeSheet();render();hiddenActivities();toast('Activity restored.')}
function confirmCompletionDelete(key){
 const h=findCompletion(key);if(!h||deletingCompletion)return;
 openSheet('Delete completed activity?',h.memory?'This removes the completion and its saved photo, note and mood reflection. The original activity idea stays in your library.':'This removes the completed entry from your history and stamps are recalculated. The original activity idea stays in your library.','<p class="sub">'+esc(h.title)+'</p><button class="primary" onclick="deleteCompletion(\''+key+'\')">Delete completed activity</button><button class="outline spaced" style="width:100%" onclick="closeSheet()">Keep it</button>')
}
async function deleteCompletion(key){
 if(deletingCompletion||savingMemory)return;const i=state.history.findIndex(h=>h.key===key);if(i<0)return;
 const h=state.history[i],pending=state.pendingCapture;let oldBlob=null,removed=false;
 deletingCompletion=true;savingMemory=true;
 const btn=overlay.querySelector('.primary');if(btn){btn.disabled=true;btn.textContent='Deleting…'}
 try{
  if(h.memory?.photo){oldBlob=await photoOperation('get',key);await photoOperation('delete',key);removed=true}
  state.history.splice(i,1);if(state.pendingCapture?.key===key)state.pendingCapture=null;
  if(!save()){state.history.splice(i,0,h);state.pendingCapture=pending;if(removed&&oldBlob)await photoOperation('put',key,oldBlob);throw new Error('Storage failed')}
  closeSheet();render();toast('Completed activity deleted.')
 }catch(e){toast('Could not delete the activity. Please try again.');closeSheet();render()}
 finally{deletingCompletion=false;savingMemory=false}
}
