'use strict';
const CATS=[
 {id:'Career',name:'Career',short:'Career',emoji:'💻',color:'#5850bd',desc:'Code & interviews'},
 {id:'Learning',name:'Learning',short:'Learn',emoji:'📚',color:'#137c92',desc:'Discover & study'},
 {id:'Move',name:'Movement',short:'Move',emoji:'⚡',color:'#478048',desc:'Exercise & walks'},
 {id:'Creative',name:'Creativity',short:'Create',emoji:'🎨',color:'#ad4777',desc:'Make something'},
 {id:'Social',name:'Social',short:'Social',emoji:'💬',color:'#bc643a',desc:'Connect & care'},
 {id:'Reset',name:'Relaxation',short:'Reset',emoji:'🌿',color:'#2b7e6f',desc:'Pause & recharge'},
 {id:'Explore',name:'Adventure',short:'Explore',emoji:'🧭',color:'#7457ae',desc:'Try new things'},
 {id:'Organize',name:'Productivity',short:'Tidy',emoji:'✓',color:'#3674b2',desc:'Small useful tasks'},
 {id:'Play',name:'Fun',short:'Play',emoji:'🎮',color:'#ba7b24',desc:'Games & entertainment'},
 {id:'Build',name:'Side projects',short:'Build',emoji:'💡',color:'#9c4a4b',desc:'Ideas & entrepreneurship'}
];
const MOODS=[
 {id:'bored',name:'Bored',emoji:'😐',cats:['Explore','Play','Creative','Learning','Move']},
 {id:'energized',name:'Energetic',emoji:'⚡',cats:['Move','Career','Build','Explore','Social']},
 {id:'tired',name:'Low energy',emoji:'😴',cats:['Reset','Learning','Play','Creative']},
 {id:'confused',name:'Confused',emoji:'🌀',cats:['Reset','Organize','Creative','Move']},
 {id:'focused',name:'Focused',emoji:'🎯',cats:['Career','Learning','Build','Organize']},
 {id:'relaxed',name:'Relaxed',emoji:'😌',cats:['Reset','Creative','Social','Play','Explore']}
];
function remedyPrompt(r){return r[5]||'If you’re '+r[1].toLowerCase()}
const LOC={any:'Anywhere',H:'At home',O:'At work',C:'Commuting',X:'Outdoors'};
const ENERGY={any:'Any energy',low:'Low',mid:'Medium',high:'High'};
const TIME=[0,5,10,15,20,30,60];
const defaults={theme:'light',mood:'',time:0,loc:'any',energy:'any',interests:CATS.map(c=>c.id),custom:[],fav:[],history:[],recent:[],hidden:[],onboard:false,timer:null};
let state,storageBlocked=false,booting=true;const bootCallbacks=[];try{state={...defaults,...loadSecureState()}}catch(_){storageBlocked=true;state={...defaults}}
state.hidden=Array.isArray(state.hidden)?state.hidden.filter(id=>BUILTIN.some(a=>a.id===id)):[];
state.interests=Array.isArray(state.interests)?state.interests.filter(id=>CATS.some(c=>c.id===id)):defaults.interests;
let page='home', result=null, source='random', currentCat='', spinBusy=false, rotation=0, sessionTimer=null, libraryCategory='all', historyTab='done', toastTimer, mysteryBusy=false, filterDraft={};
const screen=document.getElementById('screen'), overlay=document.getElementById('overlay');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function save(){if(storageBlocked)return false;try{saveSecureState(state);syncWidgets();return true}catch(e){toast('Secure storage unavailable; changes were not saved');return false}}
function cat(id){return CATS.find(c=>c.id===id)||CATS[0]}
function all(){return [...BUILTIN.filter(a=>!state.hidden.includes(a.id)),...state.custom]}
function lookup(id){return all().find(a=>a.id===id)}
function pulse(){try{if(window.Android)Android.haptic();else if(navigator.vibrate)navigator.vibrate(24)}catch(_){}}
function toast(s){const t=document.getElementById('toast');t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2300)}
function applyTheme(){document.documentElement.dataset.theme=state.theme;document.getElementById('theme').textContent=state.theme==='dark'?'☀':'☾';try{window.Android?.theme(state.theme==='dark')}catch(_){}}
function toggleTheme(){if(storageBlocked||booting||backupBusy)return;state.theme=state.theme==='dark'?'light':'dark';save();applyTheme()}
function go(p){if(storageBlocked||booting)return;if(spinBusy||mysteryBusy||photoBusy||savingMemory||backupBusy){toast('Wait for your current action to finish');return}if(page==='capture'&&p!=='capture'&&captureDraft){persistCapture();captureDraft=null;state.pendingCapture=null;save()}page=p;closeSheet();render();window.scrollTo(0,0)}
function render(){
 if(storageBlocked)return;
 releasePhotos();
 document.querySelectorAll('.nav button').forEach(b=>{b.classList.toggle('active',b.dataset.page===page||(page==='library'&&b.dataset.page==='home')||(['result','mystery'].includes(page)&&b.dataset.page==='spin')||(page==='capture'&&b.dataset.page==='history')||(page==='privacy'&&b.dataset.page==='profile'));b.setAttribute('aria-current',b.classList.contains('active')?'page':'false')});
 ({home:home,spin:spin,remedies:remedies,history:history,profile:profile,library:library,mystery:mystery,result:resultPage,capture:capturePage,privacy:privacyPolicyPage}[page]||home)();
 updateTimer();
}
function summary(){return [state.time?state.time+' min or less':'Any time',LOC[state.loc],ENERGY[state.energy]].join(' · ')}
function filtersBar(){return '<div class="context-bar"><span>⌚ '+esc(summary())+'</span><button onclick="openFilters()">Change</button></div>'}
function eligible(a){const ranks={low:0,mid:1,high:2};return (!state.time||a.m<=state.time)&&(state.loc==='any'||a.loc.includes(state.loc))&&(state.energy==='any'||ranks[a.e]<=ranks[state.energy])}
function pool(category='',mode='random'){
 let a=all().filter(eligible);
 if(category)return a.filter(x=>x.cat===category);
 let ids=state.interests.length?state.interests:CATS.map(c=>c.id);
 if(mode==='mood'&&state.mood){const mood=MOODS.find(m=>m.id===state.mood);if(mood)ids=mood.cats;}
 if(mode==='mystery')ids=CATS.map(c=>c.id);
 a=a.filter(x=>ids.includes(x.cat));
 if(mode==='mood'&&state.mood==='tired')a=a.filter(x=>x.e==='low');
 return a;
}
function random(a){return a[Math.floor(Math.random()*a.length)]}
function choose(a){
 if(!a.length)return null;
 const fresh=a.filter(x=>!state.recent.includes(x.id));const notLast=a.filter(x=>x.id!==state.recent[0]);
 return random(fresh.length?fresh:notLast.length?notLast:a)
}
function remember(a){result=a;state.recent=[a.id,...state.recent.filter(x=>x!==a.id)].slice(0,35);save();pulse()}
function home(){
 const now=new Date(),dayOfYear=Math.floor((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-Date.UTC(now.getFullYear(),0,0))/86400000);let reminder=REMEDIES[(now.getFullYear()*366+dayOfYear)%REMEDIES.length];
 screen.innerHTML='<div class="eyebrow">Your free time, remixed</div><h1>What feels good<br>right now?</h1><p class="sub">A little more living. A little less scrolling.</p>'+
 '<div class="hero"><div class="eyebrow">✳ THE MOOD MIX</div><h2>Let the wheel<br>decide.</h2><p>A surprise category and something real to do.</p><button class="primary lime" onclick="go(\'spin\')">✳ &nbsp; Spin your mix →</button></div>'+
 '<div class="section-head"><h2>How are you feeling?</h2></div><div class="mood-row">'+MOODS.map(m=>'<button class="mood '+(state.mood===m.id?'active':'')+'" onclick="setMood(\''+m.id+'\')"><span class="emoji">'+m.emoji+'</span>'+m.name+'</button>').join('')+'</div>'+
 '<button class="primary spaced" onclick="suggestMood()">Find my activity →</button>'+filtersBar()+
 '<div class="section-head"><h2>More ways to mix</h2></div><div class="quick-grid"><button class="quick tile-purple" onclick="go(\'library\')"><span class="emoji">▦</span>Browse categories<small>Choose your own</small></button><button class="quick tile-green" onclick="go(\'mystery\')"><span class="emoji">🎁</span>Mystery box<small>Try the unexpected</small></button></div>'+
 '<div class="section-head"><h2>Life remedies</h2><button onclick="go(\'remedies\')">View all →</button></div><button class="reminder" onclick="go(\'remedies\')"><span>'+reminder[0]+'</span><div style="text-align:left"><small>'+esc(remedyPrompt(reminder))+'</small><p>'+reminder[2]+'</p></div></button>'+ '<button class="memory-home" onclick="showMemories()"><span>📸</span><div><strong>Life memories</strong><small>Save the moments that made your day.</small></div><b>→</b></button>';
}
function setMood(id){state.mood=state.mood===id?'':id;save();pulse();if(page==='home')home()}
function suggestMood(){source='mood';currentCat='';result=choose(pool('','mood'));if(result)remember(result);go('result')}
function showCategory(id){source='category';currentCat=id;result=choose(pool(id));if(result)remember(result);go('result')}
function showSpecific(id){const a=lookup(id);if(!a)return;source='category';currentCat=a.cat;remember(a);go('result')}
function wheelCats(){const a=pool('','random');return CATS.filter(c=>a.some(x=>x.cat===c.id))}
function spin(){
 const cats=wheelCats();
 screen.innerHTML='<div class="eyebrow">The category roulette</div><h1>Mix it up.</h1><p class="sub">Spin the wheel and discover your next activity.</p>'+filtersBar()+
 '<div class="wheel-frame"><canvas id="wheel" width="680" height="680" aria-label="Rotating category wheel"></canvas><div class="pointer"></div><div class="hub">✳</div></div><p class="small spin-status" id="spinStatus">'+(cats.length?cats.length+' eligible categories':'No matching categories')+'</p>'+
 '<button id="spinBtn" class="primary" onclick="startSpin()" '+(!cats.length?'disabled':'')+'>✳ &nbsp; Spin the wheel</button><button class="outline spaced" style="width:100%" onclick="go(\'library\')">Choose a category instead</button>'+
 '<div id="spinResult" class="result-area"></div>';
 drawWheel(cats);rotation=0;
}
function drawWheel(cats){
 const cv=document.getElementById('wheel');if(!cv)return;const c=cv.getContext('2d'),r=338,center=340,n=cats.length;
 c.clearRect(0,0,680,680);if(!n){c.fillStyle='#aaa8b4';c.beginPath();c.arc(center,center,r,0,2*Math.PI);c.fill();return}
 const step=2*Math.PI/n;
 cats.forEach((cat,i)=>{
 const mid=-Math.PI/2+i*step, start=mid-step/2;
 c.beginPath();c.moveTo(center,center);c.arc(center,center,r,start,start+step);c.closePath();c.fillStyle=cat.color;c.fill();c.lineWidth=3;c.strokeStyle='#fff9';c.stroke();
 c.save();c.translate(center,center);c.rotate(mid);c.fillStyle='#fff';c.font='bold 31px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(cat.short,225,0);c.restore();
 });
 c.beginPath();c.arc(center,center,r-3,0,2*Math.PI);c.strokeStyle='#ffffffaa';c.lineWidth=4;c.stroke();
}
function startSpin(){
 if(spinBusy||page!=='spin')return;
 const cats=wheelCats();if(!cats.length){toast('Adjust your filters to find activities.');return}
 if(state.timer){toast('Finish or cancel the active timer first.');return}
 const cv=document.getElementById('wheel'),btn=document.getElementById('spinBtn');if(!cv)return;
 source='wheel';spinBusy=true;btn.disabled=true;btn.textContent='Mixing…';document.getElementById('spinResult').innerHTML='';document.getElementById('spinStatus').textContent='Finding your next experience…';window.scrollTo({top:0,behavior:'instant'});pulse();
 const idx=Math.floor(Math.random()*cats.length), step=360/cats.length;
 const jitter=(Math.random()-.5)*step*.55;
 const target=((360-idx*step+jitter)%360+360)%360;
 const now=((rotation%360)+360)%360;
 const delta=((target-now)%360+360)%360;
 rotation+=360*5+delta;
 const reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 let duration=reduced?250:3400;
 cv.style.transition='transform '+duration+'ms cubic-bezier(.12,.76,.12,1)';cv.style.transform='rotate('+rotation+'deg)';
 setTimeout(()=>{
  currentCat=cats[idx].id;result=choose(pool(currentCat));
  if(result){remember(result);pulse()}
  document.getElementById('spinStatus').textContent=cats[idx].emoji+' '+cats[idx].name+' selected!';
  btn.textContent='✓  '+cats[idx].name;
  setTimeout(()=>{spinBusy=false;go('result')},reduced?80:700);
 },duration+70);
}
function activityCard(a){
 const c=cat(a.cat),fav=state.fav.includes(a.id),timer=state.timer&&state.timer.id===a.id?state.timer:null;
 return '<article class="card activity-card"><div class="emoji">'+c.emoji+'</div><div class="meta"><span class="tag">'+esc(c.name)+'</span><span class="tag">⌚ '+a.m+' min</span><span class="tag">'+ENERGY[a.e]+' energy</span></div><h2>'+esc(a.title)+'</h2><p class="sub">Take it at your own pace. A small step is enough.</p>'+
 (timer?'<div class="timer"><div class="small">Your activity timer</div><div class="clock" id="clock">--:--</div><button class="outline" onclick="cancelTimer()">Cancel timer</button></div>':
 '<div class="action-row"><button class="primary" onclick="startTimer(\''+a.id+'\')">▶ Start '+a.m+' min</button><button class="outline" onclick="skip()">↻ Skip</button></div>')+
 '<div class="small-actions"><button class="'+(fav?'saved':'')+'" onclick="favorite(\''+a.id+'\')">'+(fav?'♥ Saved':'♡ Save')+'</button><button onclick="complete(\''+a.id+'\')">✓ Mark done</button></div><button class="idea-remove" onclick="confirmIdeaRemoval(\''+a.id+'\')">'+(a.id.startsWith('c')?'Delete custom idea':'Hide this idea')+'</button></article>';
}
function resultPage(){
 const label=source==='mood'?'Based on your mood':source==='mystery'?'A little surprise':source==='wheel'?'Roulette · '+cat(currentCat).name:source==='widget'?'From your home screen':currentCat?cat(currentCat).name:'Your next activity';
 screen.innerHTML='<div class="eyebrow">'+esc(label)+'</div><h1>Here’s your mix.</h1>'+filtersBar()+'<div class="result-area">'+(result?activityCard(result):'<div class="card empty"><span class="emoji">🌿</span>No activities match these filters. Try a different time, setting, or energy level.</div>')+'</div><button class="outline spaced" style="width:100%" onclick="go(\'home\')">← Back home</button>';
}
function skip(){
 if(state.timer){toast('Finish or cancel the active timer first.');return}
 pulse();
 if(source==='wheel'){go('spin');setTimeout(()=>{if(page==='spin')startSpin()},70);return}
 if(source==='mystery'){go('mystery');return}
 result=choose(pool(source==='category'?currentCat:'',source));if(result)remember(result);render();
}
function mystery(){
 screen.innerHTML='<div class="eyebrow">A little unexpected</div><h1>Mystery box.</h1><p class="sub">Something from any category, even one you rarely choose.</p>'+filtersBar()+'<div class="mystery" id="mysteryBox"><div class="gift">🎁</div><h2>What’s inside?</h2><p>Tap to unwrap a surprise activity that fits your filters.</p><button class="primary lime" id="revealBtn" onclick="revealMystery()">Open mystery box</button></div>';
}
function revealMystery(){
 if(mysteryBusy)return;let a=choose(pool('','mystery'));if(!a){toast('No ideas match. Change your filters.');return}
 mysteryBusy=true;document.getElementById('revealBtn').disabled=true;document.getElementById('mysteryBox').classList.add('opening');pulse();
 setTimeout(()=>{mysteryBusy=false;source='mystery';currentCat='';remember(a);go('result')},500)
}
function remedies(){
 screen.innerHTML='<div class="eyebrow">Little reminders for real life</div><h1>Life remedies.</h1><p class="sub">Gentle ideas for how you feel. Choose a card, take a small step.</p><p class="small wellness-note">General lifestyle suggestions, not medical or mental health advice. If you need professional care or support, contact a qualified professional.</p><input id="remedySearch" class="search" placeholder="How are you feeling?" aria-label="Search remedies" oninput="renderRemedyCards()"><div id="remedyCards" class="remedy-grid"></div>';renderRemedyCards();
}
function renderRemedyCards(){const q=(document.getElementById('remedySearch')?.value||'').trim().toLowerCase();const items=REMEDIES.map((r,i)=>({r,i})).filter(({r})=>!q||(remedyPrompt(r)+' '+r[2]).toLowerCase().includes(q));document.getElementById('remedyCards').innerHTML=items.length?items.map(({r,i})=>'<button class="remedy-card" onclick="remedy('+i+')"><span class="emoji">'+r[0]+'</span><small>'+esc(remedyPrompt(r))+'</small><p>'+esc(r[2])+'</p><em>Find an activity →</em></button>').join(''):'<div class="empty" style="grid-column:1/-1">No matching reminders.</div>'}
function remedy(i){const r=REMEDIES[i];state.mood=r[4];save();showCategory(r[3])}
function categoryTiles(onclick,selected=[]){return CATS.map(c=>'<button class="cat-tile '+(selected.includes(c.id)?'active':'')+'" onclick="'+onclick+'(\''+c.id+'\')"><span class="emoji">'+c.emoji+'</span><div>'+c.name+'<small>'+c.desc+'</small></div></button>').join('')}
function library(){
 screen.innerHTML='<div class="eyebrow">'+BUILTIN.length+' curated activities + your own</div><h1>Find your thing.</h1><p class="sub">Pick a category for an activity, or browse the library.</p>'+filtersBar()+'<div class="section-head"><h2>Categories</h2></div><div class="category-grid">'+categoryTiles('showCategory')+'</div><div class="section-head"><h2>Activity library</h2><button onclick="addCustom()">+ Add yours</button></div><div class="chips"><button class="chip active" onclick="browse(\'all\',this)">All</button><button class="chip" onclick="browse(\'personal\',this)">For you</button>'+CATS.map(c=>'<button class="chip" onclick="browse(\''+c.id+'\',this)">'+c.short+'</button>').join('')+'</div><input class="search" id="search" placeholder="Search activities" oninput="browseList()" aria-label="Search activities"><div id="browseList" class="list"></div>';
 libraryCategory='all';browseList();
}
function browse(id,b){libraryCategory=id;document.querySelectorAll('.chips .chip').forEach(x=>x.classList.remove('active'));b.classList.add('active');browseList()}
function browseList(){let q=document.getElementById('search').value.trim().toLowerCase(),items=all().filter(a=>(libraryCategory==='all'||(libraryCategory==='personal'&&a.personal===true)||a.cat===libraryCategory)&&(!q||a.title.toLowerCase().includes(q)));document.getElementById('browseList').innerHTML=items.length?items.map(a=>'<div class="list-item"><div><p>'+esc(a.title)+'</p><small class="small">'+cat(a.cat).name+' · '+a.m+' min</small></div><button aria-label="Open activity" onclick="showSpecific(\''+a.id+'\')">→</button><button class="idea-list-remove" aria-label="Remove idea" onclick="confirmIdeaRemoval(\''+a.id+'\')">'+(a.id.startsWith('c')?'Delete':'Hide')+'</button></div>').join(''):'<div class="empty">No matching activities.</div>'}
function refreshActivity(){if(page==='spin'){const e=document.getElementById('spinResult');if(e&&result)e.innerHTML=activityCard(result)}else render();updateTimer()}
function favorite(id){if(!lookup(id))return;const was=state.fav.includes(id);state.fav=was?state.fav.filter(x=>x!==id):[id,...state.fav];save();pulse();toast(was?'Removed from favorites':'Saved to favorites');refreshActivity()}
function startTimer(id){const a=lookup(id);if(!a)return;if(state.timer&&state.timer.id!==id){toast('You already have an active timer.');return}if(!state.timer)state.timer={id,end:Date.now()+a.m*60000};save();pulse();refreshActivity()}
function formatTime(ms){let s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function updateTimer(){let e=document.getElementById('clock');if(e&&state.timer){const ms=state.timer.end-Date.now();e.textContent=ms>0?formatTime(ms):'Time’s up!'}}
setInterval(updateTimer,500);
function cancelTimer(){if(!state.timer)return;state.timer=null;save();refreshActivity();toast('Timer cancelled')}
function complete(id){const a=lookup(id);if(!a)return;const oldTimer=state.timer;if(state.timer&&state.timer.id===id)state.timer=null;const entry={key:completionKey(),id:a.id,title:a.title,cat:a.cat,m:a.m,at:Date.now()};state.history.unshift(entry);if(save()===false){state.history.shift();state.timer=oldTimer;toast('Storage is full. Your activity was not saved.');return}pulse();beginCapture(entry.key)}
function history(){
 const total=state.history.length;
 screen.innerHTML='<div class="eyebrow">Your small wins</div><h1>Activity.</h1><p class="sub">The moments you choose to spend intentionally.</p><div class="stat-row"><div class="stat"><strong>'+total+'</strong><span>Activities completed</span></div><div class="stat"><strong>'+memoryEntries().length+'</strong><span>Life memories</span></div></div>'+
 (state.timer?'<div class="card"><div class="small">Active timer · '+esc(lookup(state.timer.id)?.title||'Activity')+'</div><div class="clock" id="clock">--:--</div><div class="action-row"><button class="primary" onclick="complete(\''+esc(state.timer.id)+'\')">Mark done</button><button class="outline" onclick="cancelTimer()">Cancel</button></div></div>':'')+
 '<div class="pill-group"><button class="chip '+(historyTab==='done'?'active':'')+'" onclick="setHistory(\'done\')">Completed</button><button class="chip '+(historyTab==='memories'?'active':'')+'" onclick="setHistory(\'memories\')">Memories</button><button class="chip '+(historyTab==='fav'?'active':'')+'" onclick="setHistory(\'fav\')">Favorites</button></div>'+
 (historyTab==='memories'?memoriesContent():'<div class="list">'+(historyTab==='done'?(total?state.history.map(a=>'<div class="list-item completion-item"><span>'+cat(a.cat).emoji+'</span><div><p>'+esc(a.title)+'</p><small class="small">'+new Date(a.at).toLocaleDateString()+' · '+a.m+' min suggested</small></div><div class="completion-controls"><button class="moment-link" onclick="beginCapture(\''+a.key+'\')">'+(a.memory?'Edit moment':'Capture')+'</button><button class="delete-entry" aria-label="Delete completed activity" onclick="confirmCompletionDelete(\''+a.key+'\')">Delete</button></div></div>').join(''):'<div class="empty"><span class="emoji">🌱</span>Your first small win is waiting.</div>'):(state.fav.length?state.fav.map(id=>lookup(id)).filter(Boolean).map(a=>'<div class="list-item"><div><p>'+esc(a.title)+'</p><small class="small">'+cat(a.cat).name+' · '+a.m+' min</small></div><button onclick="showSpecific(\''+a.id+'\')">→</button><button aria-label="Remove favorite" onclick="favorite(\''+a.id+'\')">♥</button></div>').join(''):'<div class="empty"><span class="emoji">♡</span>Save activities you want to try.</div>'))+'</div>');
 if(historyTab==='memories')hydratePhotos();updateTimer();
}
function setHistory(t){historyTab=t;render()}
function profile(){screen.innerHTML='<div class="eyebrow">Make it your own</div><h1>Your MoodMix.</h1><p class="sub">Your data is stored on this device.</p><div class="section-head"><h2>Preferences</h2></div><div class="card"><div class="settings-row"><div><strong>My categories</strong><p>'+state.interests.length+' selected for the wheel</p></div><button onclick="openInterests()">Edit →</button></div><div class="settings-row"><div><strong>Activity filters</strong><p>'+esc(summary())+'</p></div><button onclick="openFilters()">Edit →</button></div><div class="settings-row"><div><strong>Appearance</strong><p>'+state.theme+' mode</p></div><button onclick="toggleTheme();profile()">Switch</button></div><div class="settings-row"><div><strong>Android widgets</strong><p>Daily Mix & Life Remedy</p></div><button onclick="openWidgetSetup()">Set up →</button></div><div class="settings-row"><div><strong>Hidden activities</strong><p>'+state.hidden.length+' ideas hidden</p></div><button onclick="hiddenActivities()">Manage →</button></div><div class="settings-row"><div><strong>Custom activities</strong><p>'+state.custom.length+' personal ideas</p></div><button onclick="addCustom()">Add +</button></div></div><div class="section-head"><h2>My activities</h2></div><div class="list">'+(state.custom.map(a=>'<div class="list-item"><div><p>'+esc(a.title)+'</p><small class="small">'+cat(a.cat).name+' · '+a.m+' min</small></div><button class="danger" aria-label="Delete activity" onclick="deleteCustom(\''+a.id+'\')">×</button></div>').join('')||'<div class="empty">Create your own activity to make the mix personal.</div>')+'</div>'+securityCard()+'<div class="card spaced"><h3>About MoodMix</h3><p class="sub spaced">Version 1.0.5 · Offline<br>No account, internet or ads required. Activity suggestions are not medical or professional advice.</p><button class="outline spaced" style="width:100%" onclick="go(\'privacy\')">Privacy Policy →</button></div>'}
function securityCard(){
 return '<div class="section-head"><h2>Privacy &amp; security</h2></div><div class="card"><div class="settings-row"><div><strong>Local encryption</strong><p>Memories, photos and activity history are protected by Android Keystore.</p></div></div><div class="settings-row"><div><strong>App lock</strong><p>'+ (lockSetting()?'On · Device authentication required':'Off · Optional device authentication')+'</p></div><button aria-label="'+ (lockSetting()?'Disable app lock':'Enable app lock')+'" onclick="changeLock()">'+(lockSetting()?'Turn off':'Turn on')+'</button></div><div class="settings-row"><div><strong>Encrypted backup</strong><p>Keep a password-protected copy of memories and settings.</p></div><button aria-label="Create encrypted backup" onclick="startBackup()">Create</button></div><div class="settings-row"><div><strong>Restore backup</strong><p>Import a previously saved MoodMix backup.</p></div><button aria-label="Restore encrypted backup" onclick="startRestore()">Restore</button></div><div class="settings-row"><div><strong>Delete all data</strong><p>Reset this MoodMix installation. This cannot be undone.</p></div><button class="danger" onclick="eraseAll()">Reset</button></div></div>';
}
function storageFailure(){
 storageBlocked=true;booting=false;bootCallbacks.length=0;
 document.querySelector('.top').hidden=true;document.querySelector('.nav').hidden=true;
 screen.innerHTML='<div class="card"><h1>Secure storage unavailable</h1><p class="sub">Your existing records have not been reset. Close and reopen MoodMix to retry. If the issue continues, contact support before clearing any data.</p><button class="outline spaced" onclick="location.reload()">Retry</button><button class="outline spaced danger" onclick="eraseAll()">Reset all data…</button></div>';
}
function privacyPolicyPage(){
 const policy=PRIVACY_POLICY;
 screen.innerHTML='<button class="outline privacy-back" onclick="go(\'profile\')">← Back to You</button><h1>Privacy Policy</h1><p class="sub">Last updated: '+esc(policy.updated)+' · '+esc(policy.developer)+'</p>'+
 '<div class="card privacy-card"><p class="small">This full policy is available without an internet connection.</p><button class="outline spaced" style="width:100%" onclick="openOnlinePrivacyPolicy()">Open online privacy policy ↗</button></div>'+
 policy.sections.map(section=>'<div class="card spaced privacy-card"><h2>'+esc(section.heading)+'</h2>'+section.paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')+'</div>').join('')+
 '<div class="card spaced privacy-card"><h2>Contact</h2><p>'+esc(policy.contact)+'</p></div>';
}
function openOnlinePrivacyPolicy(){
 try{
  if(window.Android?.openPrivacyPolicy){Android.openPrivacyPolicy();return}
  window.open(PRIVACY_POLICY.url,'_blank','noopener,noreferrer');
 }catch(e){toast('The full privacy policy is available here offline.')}
}
function openSheet(title,sub,body){overlay.hidden=false;overlay.innerHTML='<section class="sheet" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="grab"></div><div class="sheet-head"><div><h2>'+esc(title)+'</h2><p class="sub">'+esc(sub)+'</p></div><button class="sheet-close" aria-label="Close" onclick="closeSheet()">×</button></div>'+body+'</section>';document.body.style.overflow='hidden'}
function closeSheet(){if(backupBusy)return;selectedBackup=null;overlay.hidden=true;overlay.innerHTML='';document.body.style.overflow=''}
function openFilters(){if(spinBusy||mysteryBusy)return;filterDraft={time:state.time,loc:state.loc,energy:state.energy};drawFilters()}
function drawFilters(){
 openSheet('Make it fit','Pick the time and setting you have right now.',
 '<label>How much time?</label><div class="chips">'+TIME.map(t=>'<button class="chip '+(filterDraft.time===t?'active':'')+'" onclick="selectFilter(\'time\','+t+',this)">'+(t?t+' min':'Any')+'</button>').join('')+'</div>'+
 '<label>Where are you?</label><div class="chips">'+Object.entries(LOC).map(([id,n])=>'<button class="chip '+(filterDraft.loc===id?'active':'')+'" onclick="selectFilter(\'loc\',\''+id+'\',this)">'+n+'</button>').join('')+'</div>'+
 '<label>Available energy</label><div class="chips">'+Object.entries(ENERGY).map(([id,n])=>'<button class="chip '+(filterDraft.energy===id?'active':'')+'" onclick="selectFilter(\'energy\',\''+id+'\',this)">'+n+'</button>').join('')+'</div><p class="small spaced">Energy is a maximum; lower-energy activities remain eligible. Commute ideas are for passengers, not drivers.</p><button class="primary" onclick="applyFilters()">Apply filters</button>');
}
function selectFilter(k,v,btn){filterDraft[k]=v;Array.from(btn.parentElement.children).forEach(b=>b.classList.toggle('active',b===btn))}
function applyFilters(){Object.assign(state,filterDraft);save();closeSheet();if(page==='result'&&result&&!eligible(result)&&!state.timer){result=choose(pool(source==='category'?currentCat:'',source));if(result)remember(result)}if(page==='spin'&&result&&!eligible(result)&&!state.timer)result=null;render()}
let selectedInterests=[];
function openInterests(first=false){selectedInterests=[...state.interests];openSheet(first?'Make MoodMix yours':'Your wheel categories',first?'Choose what you want more of. You can change these anytime.':'Pick what can appear on your roulette wheel.','<div class="category-grid">'+categoryTiles('toggleInterest',selectedInterests)+'</div><button class="primary" onclick="saveInterests()">Save my mix</button>');}
function toggleInterest(id){selectedInterests=selectedInterests.includes(id)?selectedInterests.filter(x=>x!==id):[...selectedInterests,id];const btn=Array.from(overlay.querySelectorAll('.cat-tile')).find(b=>b.getAttribute('onclick').includes("'"+id+"'"));if(btn)btn.classList.toggle('active',selectedInterests.includes(id))}
function saveInterests(){if(!selectedInterests.length){toast('Choose at least one category.');return}state.interests=selectedInterests;state.onboard=true;save();closeSheet();render();toast('Your mix is ready')}
function addCustom(){
 openSheet('Add an activity','Make your own idea part of MoodMix.','<form id="customForm"><label for="customTitle">Activity</label><input id="customTitle" required maxlength="160" placeholder="e.g. Solve a Java kata"><label>Category</label><select id="customCat">'+CATS.map(c=>'<option value="'+c.id+'">'+c.name+'</option>').join('')+'</select><div class="formgrid"><div><label>Minutes</label><input type="number" min="1" max="180" id="customM" value="10" required></div><div><label>Energy</label><select id="customE"><option value="low">Low</option><option value="mid" selected>Medium</option><option value="high">High</option></select></div></div><label>Where can you do it?</label><div class="chips" id="customLoc">'+Object.entries(LOC).filter(([id])=>id!=='any').map(([id,n])=>'<button type="button" class="chip active" data-loc="'+id+'" onclick="this.classList.toggle(\'active\')">'+n+'</button>').join('')+'</div><button class="primary" type="submit">Add activity</button></form>');
 document.getElementById('customForm').addEventListener('submit',e=>{e.preventDefault();let title=document.getElementById('customTitle').value.trim(),m=Number(document.getElementById('customM').value),loc=Array.from(document.querySelectorAll('#customLoc .active')).map(x=>x.dataset.loc).join('');if(!title||!loc||!Number.isInteger(m)||m<1||m>180){toast('Enter an activity, valid duration and at least one location.');return}state.custom.push({id:'c'+Date.now()+'_'+Math.random().toString(36).slice(2,8),title,cat:document.getElementById('customCat').value,m,e:document.getElementById('customE').value,loc});save();closeSheet();render();toast('Added to your mix')})
}
function deleteCustom(id){if(state.timer?.id===id){toast('Cancel or complete this timer first.');return}openSheet('Remove activity?','Completed history will remain.','<button class="primary" onclick="confirmDelete(\''+id+'\')">Remove custom activity</button><button class="outline spaced" style="width:100%" onclick="closeSheet()">Keep it</button>')}
function confirmDelete(id){state.custom=state.custom.filter(a=>a.id!==id);state.fav=state.fav.filter(x=>x!==id);state.recent=state.recent.filter(x=>x!==id);if(result?.id===id)result=null;save();closeSheet();render();toast('Activity removed')}
window.nativeBack=function(){if(storageBlocked||booting)return false;if(backupBusy)return true;if(!overlay.hidden){closeSheet();return true}if(spinBusy||mysteryBusy||photoBusy||savingMemory)return true;if(page==='capture'){exitCapture();return true}if(page==='privacy'){go('profile');return true}if(page!=='home'){go('home');return true}return false}
async function startApp(){
 screen.innerHTML='<p role="status" class="sub">Opening secure storage…</p>';
 if(storageBlocked){storageFailure();return}
 try{await migratePhotos()}catch(_){storageFailure();return}
 booting=false;initMemories();resumeCapture();syncWidgets();applyTheme();render();bootCallbacks.splice(0).forEach(fn=>fn());if(!state.onboard){state.onboard=true;save();setTimeout(()=>openInterests(true),200)}
}
startApp();
