'use strict';
const MEMORY_MOODS=[['😞','Very low'],['😕','Low'],['😐','Okay'],['🙂','Good'],['😄','Great']];
let captureDraft=null, photoBusy=false, savingMemory=false, memoryMonth='all', recapOpen=false, photoDbPromise=null;
const photoURLs=new Set();
function completionKey(){return 'm'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10)}
function initMemories(){
 let changed=false;state.history.forEach((h,i)=>{if(!h.key){h.key='legacy_'+h.at+'_'+i;changed=true}});if(changed)save();
}
function findCompletion(key){return state.history.find(h=>h.key===key)}
function memoryEntries(){return state.history.filter(h=>h.memory)}
function photoDB(){
 if(!photoDbPromise)photoDbPromise=new Promise((ok,no)=>{
  const req=indexedDB.open('moodmix-photos',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('photos'))req.result.createObjectStore('photos')};
  req.onsuccess=()=>ok(req.result);req.onerror=()=>{photoDbPromise=null;no(req.error)};req.onblocked=()=>{photoDbPromise=null;no(new Error('Photo storage is unavailable'))};
 });
 return photoDbPromise;
}
async function rawPhoto(mode,key,value){
 const db=await photoDB();return new Promise((ok,no)=>{
  let result;const tx=db.transaction('photos',mode==='get'||mode==='keys'?'readonly':'readwrite'),store=tx.objectStore('photos');
  const req=mode==='get'?store.get(key):mode==='keys'?store.getAllKeys():mode==='put'?store.put(value,key):store.delete(key);
  req.onsuccess=()=>result=req.result;tx.oncomplete=()=>ok(result);tx.onerror=()=>no(tx.error||req.error);tx.onabort=()=>no(tx.error||new Error('Photo storage interrupted'));
 });
}
function photoData(blob){return new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>no(reader.error);reader.readAsDataURL(blob)})}
function photoBlob(data){
 if(typeof data!=='string'||!data.startsWith('data:image/')||!data.includes(';base64,'))throw new Error('Invalid photo');
 const [header,raw]=data.split(','),decoded=atob(raw),bytes=new Uint8Array(decoded.length);
 for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);
 return new Blob([bytes],{type:header.slice(5,-7)});
}
async function encryptedPhoto(blob,key){return {secure:sealRecord(await photoData(blob),'photo:'+key)}}
async function migratePhotos(){
 if(!nativeSecurity())return;
 for(const key of await rawPhoto('keys')){
  const record=await rawPhoto('get',key);
  if(record instanceof Blob)await rawPhoto('put',key,await encryptedPhoto(record,key));
  else if(!record||typeof record.secure!=='string'||!record.secure.startsWith(SECURE_PREFIX))throw new Error('Unrecognized stored photo');
 }
}
async function photoOperation(mode,key,blob){
 if(mode==='put')return rawPhoto('put',key,nativeSecurity()?await encryptedPhoto(blob,key):blob);
 if(mode==='delete')return rawPhoto('delete',key);
 const record=await rawPhoto('get',key);
 if(record===undefined)return undefined;
 if(record instanceof Blob){
  if(nativeSecurity())await rawPhoto('put',key,await encryptedPhoto(record,key));
  return record;
 }
 return photoBlob(openRecord(record.secure,'photo:'+key));
}
function releasePhotos(){for(const u of photoURLs)URL.revokeObjectURL(u);photoURLs.clear()}
function setPhotoImage(img,blob){if(!img||!img.isConnected||!blob)return;const old=img.getAttribute('src');if(old&&photoURLs.has(old)){URL.revokeObjectURL(old);photoURLs.delete(old)}const url=URL.createObjectURL(blob);photoURLs.add(url);img.src=url;img.hidden=false;img.parentElement.classList.add('has-photo')}
function loadSavedPhoto(img,key){photoOperation('get',key).then(blob=>{if(blob)setPhotoImage(img,blob);else if(img.isConnected)img.parentElement.classList.add('missing-photo')}).catch(()=>{if(img.isConnected)img.parentElement.classList.add('missing-photo')})}
function photoMarkup(key,alt,extra=''){return '<div class="memory-image '+extra+'"><span class="photo-placeholder">✳</span><img hidden data-photo="'+esc(key)+'" alt="'+esc(alt)+'"></div>'}
function hydratePhotos(){document.querySelectorAll('img[data-photo]').forEach(img=>loadSavedPhoto(img,img.dataset.photo))}
function beginCapture(key){
 if(savingMemory||photoBusy)return;
 const h=findCompletion(key);if(!h)return;
 captureDraft={key, note:h.memory?.note||'', before:h.memory?.before??null, after:h.memory?.after??null, photo:null, removePhoto:false, hadPhoto:!!h.memory?.photo};
 state.pendingCapture={key,note:captureDraft.note,before:captureDraft.before,after:captureDraft.after};save();go('capture');
}
function persistCapture(){if(!captureDraft)return;state.pendingCapture={key:captureDraft.key,note:captureDraft.note,before:captureDraft.before,after:captureDraft.after};save()}
function resumeCapture(){
 if(!state.pendingCapture||!findCompletion(state.pendingCapture.key))return false;
 const p=state.pendingCapture,h=findCompletion(p.key);captureDraft={key:p.key,note:p.note||'',before:p.before??null,after:p.after??null,photo:null,removePhoto:false,hadPhoto:!!h.memory?.photo};
 page='capture';return true;
}
function exitCapture(){
 if(savingMemory||photoBusy){toast('Wait for the photo to finish.');return}
 captureDraft=null;state.pendingCapture=null;save();historyTab='done';go('history');
}
function moodButtons(which){
 return '<div class="memory-mood-row" role="group" aria-label="'+which+' activity">'+MEMORY_MOODS.map((m,i)=>'<button class="memory-mood '+(captureDraft[which]===i?'active':'')+'" aria-label="'+which+' '+m[1]+'" aria-pressed="'+(captureDraft[which]===i)+'" onclick="captureMood(\''+which+'\','+i+',this)"><span>'+m[0]+'</span><small>'+m[1]+'</small></button>').join('')+'</div>'
}
function captureMood(which,i,b){captureDraft[which]=captureDraft[which]===i?null:i;Array.from(b.parentElement.children).forEach((x,j)=>{x.classList.toggle('active',captureDraft[which]===j);x.setAttribute('aria-pressed',String(captureDraft[which]===j))});persistCapture();pulse()}
function capturePage(){
 releasePhotos();if(!captureDraft)return exitCapture();const h=findCompletion(captureDraft.key);if(!h)return exitCapture();
 const editing=!!h.memory, hasPhoto=!!captureDraft.photo||(captureDraft.hadPhoto&&!captureDraft.removePhoto);
 screen.innerHTML='<div class="celebrate">'+
 '<span class="celebrate-mark">✓</span><div class="eyebrow">'+(editing?'A moment worth keeping':'Activity completed')+'</div><h1>'+(editing?'Edit your moment.':'You made today count.')+'</h1><p>'+esc(h.title)+'</p><span class="tag">'+cat(h.cat).emoji+' '+esc(cat(h.cat).name)+' · '+new Date(h.at).toLocaleDateString()+'</span></div>'+
 '<div class="section-head"><h2>Capture the moment</h2><span class="small">Optional</span></div>'+
 '<div class="capture-photo"><div class="memory-image preview-photo"><span class="photo-placeholder"><span class="camera-glyph">◎</span><b>Add a photo</b><small>A little snapshot of your day.</small></span><img id="capturePreview" hidden alt="Your selected memory photo"></div>'+
 '<div class="capture-actions"><button class="secondary" onclick="pickMemoryPhoto(true)">📷 Camera</button><button class="outline" onclick="pickMemoryPhoto(false)">▧ Gallery</button>'+(hasPhoto?'<button class="outline danger" onclick="removeMemoryPhoto()">Remove</button>':'')+'</div><input type="file" accept="image/*" id="memoryFile" hidden><div id="captureStatus" class="small" role="status">'+(photoBusy?'Opening photo…':'Photos stay on this device.')+'</div></div>'+
 '<label class="memory-label" for="memoryNote">What made it worth it?</label><textarea id="memoryNote" class="memory-note" rows="4" maxlength="1200" placeholder="A thought, an achievement, or something you enjoyed…">'+esc(captureDraft.note)+'</textarea><div class="note-count" id="noteCount">'+captureDraft.note.length+'/1200</div>'+
 '<label class="memory-label">Before the activity</label>'+moodButtons('before')+
 '<label class="memory-label">After the activity</label>'+moodButtons('after')+
 '<button class="primary spaced" id="saveMemoryButton" onclick="saveMemory()">♡ Save memory</button>'+
 '<button class="outline spaced" style="width:100%" onclick="exitCapture()">'+(editing?'Cancel changes':'Skip for now')+'</button><p class="small center spaced">Your completed activity is already recorded.</p>';
 const file=document.getElementById('memoryFile');file.addEventListener('change',async()=>{if(!file.files?.length){photoBusy=false;return}photoBusy=true;const status=document.getElementById('captureStatus');if(status)status.textContent='Preparing your photo…';try{const blob=await compressBrowserPhoto(file.files[0]);if(page==='capture'&&captureDraft){captureDraft.photo=blob;captureDraft.removePhoto=false;photoBusy=false;capturePage()}}catch(e){photoBusy=false;toast('Could not read this image. Try another photo.');capturePage()}finally{photoBusy=false}});
 document.getElementById('memoryNote').addEventListener('input',e=>{captureDraft.note=e.target.value;document.getElementById('noteCount').textContent=captureDraft.note.length+'/1200'});
 document.getElementById('memoryNote').addEventListener('blur',persistCapture);
 const img=document.getElementById('capturePreview');if(captureDraft.photo)setPhotoImage(img,captureDraft.photo);else if(hasPhoto)loadSavedPhoto(img,captureDraft.key);
}
function pickMemoryPhoto(camera){
 if(photoBusy||savingMemory||!captureDraft)return;persistCapture();
 if(window.Android?.pickPhoto){
  photoBusy=true;document.getElementById('captureStatus').textContent=camera?'Opening camera…':'Opening gallery…';try{Android.pickPhoto(camera)}catch(e){photoBusy=false;toast('Unable to open photo picker.')}
 }else{
  const input=document.getElementById('memoryFile');
  if(camera)input.setAttribute('capture','environment');else input.removeAttribute('capture');
  input.value='';input.click();
 }
}
window.receiveNativePhoto=function(data,error){
 if(typeof booting!=='undefined'&&booting){bootCallbacks.push(()=>window.receiveNativePhoto(data,error));return}
 if(storageBlocked)return;
 photoBusy=false;if(!captureDraft||page!=='capture')return;
 if(error){toast(error);capturePage();return}
 if(data){try{const raw=atob(data.split(',')[1]),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);captureDraft.photo=new Blob([bytes],{type:'image/jpeg'});captureDraft.removePhoto=false}catch(e){toast('Could not prepare this photo.')}}capturePage();
};
async function compressBrowserPhoto(file){
 if(file.size>60*1024*1024)throw new Error('Image too large');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;if(img.complete)img.naturalWidth?ok():no()});
  const ratio=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(new Error('Cannot encode photo')),'image/jpeg',.82));
 }finally{URL.revokeObjectURL(url)}
}
function removeMemoryPhoto(){if(photoBusy||savingMemory)return;captureDraft.photo=null;captureDraft.removePhoto=true;capturePage()}
async function saveMemory(){
 if(savingMemory||photoBusy||!captureDraft)return;
 const d=captureDraft,h=findCompletion(d.key);if(!h)return;
 let hasPhoto=!!d.photo||(d.hadPhoto&&!d.removePhoto);const note=d.note.trim(), before=d.before, after=d.after;
 // A memory can be saved without a photo, including just an activity stamp or mood.
 savingMemory=true;const button=document.getElementById('saveMemoryButton');button.disabled=true;button.textContent='Saving…';
 const old=h.memory, oldPending=state.pendingCapture;let oldBlob=null;
 try{
  if(d.photo||d.removePhoto){if(d.hadPhoto)oldBlob=await photoOperation('get',d.key);if(d.photo)await photoOperation('put',d.key,d.photo);else if(d.hadPhoto)await photoOperation('delete',d.key)}
  h.memory={note,before,after,photo:hasPhoto,updated:Date.now()};state.pendingCapture=null;
  if(save()===false){h.memory=old;state.pendingCapture=oldPending;if(d.photo||d.removePhoto){if(oldBlob)await photoOperation('put',d.key,oldBlob);else await photoOperation('delete',d.key)}throw new Error('Could not save memory metadata')}
  savingMemory=false;captureDraft=null;historyTab='memories';memoryMonth='all';recapOpen=false;pulse();go('history');toast('Moment saved on this device.');
 }catch(e){savingMemory=false;toast('Could not save this memory. Free some storage or remove the photo and retry.');capturePage()}
}
function monthKey(date){const d=new Date(date);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
function monthLabel(key){let [y,m]=key.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString(undefined,{month:'long',year:'numeric'})}
function dateLabel(at){return new Date(at).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'})}
function moodSummary(m){return m.before!==null&&m.after!==null&&m.before!==undefined&&m.after!==undefined?MEMORY_MOODS[m.before][0]+' → '+MEMORY_MOODS[m.after][0]:m.after!==null&&m.after!==undefined?MEMORY_MOODS[m.after][0]+' after':m.before!==null&&m.before!==undefined?MEMORY_MOODS[m.before][0]+' before':''}
function showMemories(){historyTab='memories';recapOpen=false;memoryMonth='all';go('history')}
function changeMemoryMonth(k){memoryMonth=k;recapOpen=false;render()}
function toggleRecap(){recapOpen=!recapOpen;if(recapOpen&&memoryMonth==='all'){memoryMonth=monthKey(Date.now());if(!memoryEntries().some(h=>monthKey(h.at)===memoryMonth))memoryMonth=monthKey(memoryEntries()[0]?.at||Date.now())}render()}
function passport(){
 const n=state.history.length, distinct=new Set(state.history.map(h=>h.cat)).size, memories=memoryEntries().length;
 const stamps=[['🌱','First step',n>=1],['📸','First moment',memories>=1],['🧭','Explorer',distinct>=3],['🌈','Life sampler',distinct>=6],['✨','10 experiences',n>=10],['📖','Memory keeper',memories>=10]];
 return '<div class="section-head"><h2>Life passport</h2><span class="small">'+stamps.filter(x=>x[2]).length+'/'+stamps.length+' stamps</span></div><div class="passport-grid">'+stamps.map(s=>'<div class="stamp '+(s[2]?'earned':'')+'"><span>'+s[0]+'</span><b>'+s[1]+'</b><small>'+(s[2]?'Earned':'Locked')+'</small></div>').join('')+'</div>';
}
function memoryCard(h){
 const m=h.memory, ms=moodSummary(m), c=cat(h.cat);
 return '<article class="card memory-card">'+(m.photo?photoMarkup(h.key,'Photo from '+h.title):'<div class="memory-art" style="background:'+c.color+'"><span>'+c.emoji+'</span><span class="memory-flower">✳</span></div>')+
 '<div class="memory-content"><div class="meta"><span class="tag">'+c.name+'</span><span class="small">'+dateLabel(h.at)+'</span></div><h3>'+esc(h.title)+'</h3>'+(m.note?'<p class="memory-reflection">'+esc(m.note)+'</p>':'')+(ms?'<span class="memory-mood-tag">'+ms+'</span>':'')+'<div class="memory-card-actions"><button onclick="beginCapture(\''+h.key+'\')">Edit moment</button><button class="danger" onclick="confirmMemoryDelete(\''+h.key+'\')">Remove memory</button><button class="danger" onclick="confirmCompletionDelete(\''+h.key+'\')">Delete activity</button></div></div></article>';
}
function memoriesContent(){
 let entries=memoryEntries();let months=[...new Set(entries.map(h=>monthKey(h.at)))].sort().reverse();
 if(memoryMonth!=='all'&&!months.includes(memoryMonth)){memoryMonth='all';recapOpen=false}
 let showing=entries.filter(h=>memoryMonth==='all'||monthKey(h.at)===memoryMonth);
 let today=new Date(),onThisDay=entries.filter(h=>{const d=new Date(h.at);return d.getFullYear()<today.getFullYear()&&d.getMonth()===today.getMonth()&&d.getDate()===today.getDate()});
 let html='<div class="memory-hero"><div class="eyebrow">YOUR LIFE IN LITTLE MOMENTS</div><h2>Life memories.</h2><p>Every little experience is a story worth keeping.</p><strong>'+entries.length+'</strong><span> moments captured</span></div>'+passport();
 if(onThisDay.length)html+='<div class="section-head"><h2>On this day</h2></div>'+onThisDay.map(memoryCard).join('');
 html+='<div class="section-head"><h2>Your timeline</h2><button onclick="toggleRecap()" '+(!entries.length?'disabled':'')+'>'+(recapOpen?'Timeline':'Monthly recap')+' →</button></div><div class="select-line"><span class="sub">Filter by month</span><select class="month-select" aria-label="Memory month" onchange="changeMemoryMonth(this.value)"><option value="all" '+(memoryMonth==='all'?'selected':'')+'>All time</option>'+months.map(m=>'<option value="'+m+'" '+(m===memoryMonth?'selected':'')+'>'+monthLabel(m)+'</option>').join('')+'</select></div>';
 if(!entries.length)return html+'<div class="card empty spaced"><span class="emoji">📸</span><h3>Make your first memory.</h3><p class="sub spaced">Finish any activity, or open a completed task to add a note or photo.</p><button class="primary spaced" onclick="setHistory(\'done\')">Completed activities</button></div>';
 if(recapOpen){let photoEntries=showing.filter(h=>h.memory.photo), categories=new Set(showing.map(h=>h.cat)).size;return html+'<div class="card recap spaced"><div class="eyebrow">MONTHLY RECAP</div><h2>'+monthLabel(memoryMonth)+'</h2><p class="sub">'+showing.length+' memories · '+categories+' categories explored</p>'+(photoEntries.length?'<div class="recap-grid">'+photoEntries.map(h=>photoMarkup(h.key,h.title)).join('')+'</div>':'<div class="empty">No photos this month. Your written memories still count.</div>')+'<div class="recap-notes">'+showing.filter(h=>h.memory.note).map(h=>'<p>“'+esc(h.memory.note)+'”</p>').join('')+'</div></div>'}
 return html+'<div class="memory-timeline">'+showing.map(memoryCard).join('')+'</div>';
}
function confirmMemoryDelete(key){openSheet('Remove this memory?','Your completed activity stays in history, but its photo, note and mood reflections will be deleted.','<button class="primary" onclick="deleteMemory(\''+key+'\')">Remove memory</button><button class="outline spaced" style="width:100%" onclick="closeSheet()">Keep it</button>')}
async function deleteMemory(key){
 if(savingMemory)return;const h=findCompletion(key);if(!h?.memory)return;const old=h.memory;let oldBlob; savingMemory=true;
 try{if(old.photo){oldBlob=await photoOperation('get',key);await photoOperation('delete',key)}delete h.memory;
 if(save()===false){h.memory=old;if(oldBlob)await photoOperation('put',key,oldBlob);throw new Error('Storage failed')}
 closeSheet();render();toast('Memory removed. Your activity is still recorded.');
 }catch(e){toast('Unable to remove this memory. Please try again.')}finally{savingMemory=false}
}
