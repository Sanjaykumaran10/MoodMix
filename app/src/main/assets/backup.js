'use strict';
// Versioned portable backup. Password-derived key never leaves Web Crypto.
const BACKUP_FORMAT='moodmix-backup-v1', BACKUP_ROUNDS=600000;
const BACKUP_MAX_PLAIN=12*1024*1024, BACKUP_MAX_FILE=17*1024*1024, BACKUP_CHUNK=65536;
let backupBusy=false, selectedBackup=null;
const backupEncoder=new TextEncoder(), backupDecoder=new TextDecoder('utf-8',{fatal:true});
function backupRequire(ok){if(!ok)throw new Error('Invalid or unsupported backup.')}
function backupB64(bytes){let parts=[];for(let i=0;i<bytes.length;i+=8192)parts.push(String.fromCharCode.apply(null,bytes.subarray(i,i+8192)));return btoa(parts.join(''))}
function backupUnB64(value,max){
 backupRequire(typeof value==='string'&&value.length<=Math.ceil(max/3)*4&&value.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(value));
 const raw=atob(value);backupRequire(raw.length<=max);const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes
}
async function backupKey(password,salt){
 backupRequire(typeof password==='string'&&password.length>=12&&password.length<=256);
 if(!window.crypto?.subtle)throw new Error('Secure encryption is unavailable. Update Android System WebView.');
 const material=await crypto.subtle.importKey('raw',backupEncoder.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:BACKUP_ROUNDS,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function encryptBackup(snapshot,password){
 const bytes=backupEncoder.encode(JSON.stringify(snapshot));if(bytes.byteLength>BACKUP_MAX_PLAIN)throw new Error('Backup is larger than 12 MB. No file was created.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await backupKey(password,salt);
 const body=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:backupEncoder.encode(BACKUP_FORMAT)},key,bytes));
 return JSON.stringify({format:BACKUP_FORMAT,rounds:BACKUP_ROUNDS,salt:backupB64(salt),iv:backupB64(iv),data:backupB64(body)});
}
async function decryptBackup(text,password){
 backupRequire(typeof text==='string'&&text.length<=BACKUP_MAX_FILE);const envelope=JSON.parse(text);
 backupRequire(envelope&&envelope.format===BACKUP_FORMAT&&envelope.rounds===BACKUP_ROUNDS);
 const salt=backupUnB64(envelope.salt,16),iv=backupUnB64(envelope.iv,12),ciphertext=backupUnB64(envelope.data,BACKUP_MAX_PLAIN+16);
 backupRequire(salt.length===16&&iv.length===12&&ciphertext.length>=16);
 const key=await backupKey(password,salt);
 let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:backupEncoder.encode(BACKUP_FORMAT)},key,ciphertext)}catch(_){throw new Error('Incorrect password or damaged backup. Nothing was restored.')}
 return JSON.parse(backupDecoder.decode(plain));
}
const backupObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const backupId=v=>typeof v==='string'&&/^[ac][A-Za-z0-9_]{1,100}$/.test(v);
const backupCompletion=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
const backupText=(v,max)=>typeof v==='string'&&v.length<=max;
const backupDate=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const backupMood=v=>v===null||(Number.isInteger(v)&&v>=0&&v<=4);
const backupDuration=v=>Number.isInteger(v)&&v>=1&&v<=180;
function validateBackup(data){
 backupRequire(backupObj(data)&&data.version===1&&backupObj(data.state)&&Array.isArray(data.photos));
 const s=data.state,validCat=v=>CATS.some(c=>c.id===v),array=(v,max,test)=>Array.isArray(v)&&v.length<=max&&v.every(test);
 backupRequire(['light','dark'].includes(s.theme)&&['',...MOODS.map(m=>m.id)].includes(s.mood)&&TIME.includes(s.time)&&Object.prototype.hasOwnProperty.call(LOC,s.loc)&&Object.prototype.hasOwnProperty.call(ENERGY,s.energy)&&typeof s.onboard==='boolean');
 backupRequire(array(s.interests,CATS.length,validCat)&&new Set(s.interests).size===s.interests.length);
 backupRequire(array(s.custom,2000,c=>backupObj(c)&&backupId(c.id)&&c.id.startsWith('c')&&backupText(c.title,160)&&!!c.title&&validCat(c.cat)&&backupDuration(c.m)&&['low','mid','high'].includes(c.e)&&typeof c.loc==='string'&&/^[HOCX]{1,4}$/.test(c.loc)));
 backupRequire(new Set(s.custom.map(c=>c.id)).size===s.custom.length);
 for(const name of ['fav','hidden','recent'])backupRequire(array(s[name],6000,backupId));
 const history=[],keys=new Set(),photoKeys=new Set();
 backupRequire(array(s.history,10000,h=>backupObj(h)&&backupCompletion(h.key)&&backupId(h.id)&&backupText(h.title,500)&&validCat(h.cat)&&backupDuration(h.m)&&backupDate(h.at)));
 for(const h of s.history){
  backupRequire(!keys.has(h.key));keys.add(h.key);
  const item={key:h.key,id:h.id,title:h.title,cat:h.cat,m:h.m,at:h.at};
  if(h.memory!==undefined&&h.memory!==null){
   const m=h.memory;backupRequire(backupObj(m)&&backupText(m.note,1200)&&backupMood(m.before)&&backupMood(m.after)&&typeof m.photo==='boolean'&&backupDate(m.updated));
   item.memory={note:m.note,before:m.before,after:m.after,photo:m.photo,updated:m.updated};
   if(m.photo)photoKeys.add(h.key);
  }history.push(item)
 }
 const photos=new Map();
 backupRequire(data.photos.length===photoKeys.size);
 for(const p of data.photos){
  backupRequire(backupObj(p)&&photoKeys.has(p.key)&&!photos.has(p.key)&&typeof p.data==='string'&&p.data.startsWith('data:image/jpeg;base64,'));
  const bytes=backupUnB64(p.data.slice('data:image/jpeg;base64,'.length),2*1024*1024);
  backupRequire(bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217);
  photos.set(p.key,p.data);
 }
 const sanitized={theme:s.theme,mood:s.mood,time:s.time,loc:s.loc,energy:s.energy,onboard:true,interests:[...s.interests],custom:s.custom.map(c=>({id:c.id,title:c.title,cat:c.cat,m:c.m,e:c.e,loc:c.loc})),fav:[...s.fav],hidden:[...s.hidden],recent:[...s.recent],history,timer:null,pendingCapture:null};
 return {state:sanitized,photos};
}
async function makeBackupSnapshot(){
 const s=JSON.parse(JSON.stringify(state));s.timer=null;s.pendingCapture=null;
 const photos=[];let bytes=backupEncoder.encode(JSON.stringify(s)).length;
 for(const h of s.history)if(h.memory?.photo){
  const blob=await photoOperation('get',h.key);if(!blob)throw new Error('A saved photo could not be read. No incomplete backup was created.');
  const data=await photoData(blob);bytes+=data.length+200;
  if(bytes>BACKUP_MAX_PLAIN)throw new Error('Backup is larger than 12 MB. No file was created.');
  photos.push({key:h.key,data});
 }
 const snapshot={version:1,state:s,photos};validateBackup(snapshot);return snapshot;
}
function newBackupKey(){return 'restore_'+Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')}
async function applyBackup(validated){
 // Stage photos under NEW random keys. Commit metadata last, then remove old photos.
 // Interrupted/failed writes cannot replace the original state's references.
 const next=JSON.parse(JSON.stringify(validated.state)),oldKeys=await rawPhoto('keys'),staged=[];
 try{
  for(const h of next.history){
   const old=h.key;h.key=newBackupKey();
   if(h.memory?.photo){staged.push(h.key);await photoOperation('put',h.key,photoBlob(validated.photos.get(old)))}
  }
  saveSecureState(next);
 }catch(e){for(const k of staged)try{await rawPhoto('delete',k)}catch(_){}throw new Error('Restore could not be saved. Existing records were kept.')}
 state=next;captureDraft=null;result=null;historyTab='done';memoryMonth='all';recapOpen=false;
 let cleanupFailed=false;for(const k of oldKeys)try{await rawPhoto('delete',k)}catch(_){cleanupFailed=true}
 try{syncWidgets()}catch(_){}applyTheme();return cleanupFailed;
}
function backupAvailable(){return !!window.Android?.beginBackupWrite&&!!window.Android?.chooseBackupFile}
function backupStatus(message){const node=document.getElementById('backupStatus');if(node)node.textContent=message;else toast(message)}
function backupForm(mode){
 if(backupBusy)return;
 const restoring=mode==='restore';
 openSheet(restoring?'Restore backup':'Create encrypted backup',restoring?'Unlock the selected backup. Restoring will replace your current saved records.':'Save your completed activities, moods, memories, photos and preferences in a password-protected file.',
  '<form id="backupForm"><label for="backupPassword">Backup password</label><input id="backupPassword" type="password" minlength="12" maxlength="256" required autocomplete="off" placeholder="At least 12 characters">'+
  (restoring?'':'<label for="backupConfirm">Confirm password</label><input id="backupConfirm" type="password" minlength="12" maxlength="256" required autocomplete="off">')+
  '<p class="small spaced">'+(restoring?'Your current app lock remains unchanged. No changes are made before you confirm.':'Use a strong, unique password. MoodMix cannot recover it. Maximum backup content: 12 MB. Active timers and unsaved drafts are not included.')+'</p>'+
  '<p id="backupStatus" class="small spaced" role="status"></p><button class="primary" id="backupSubmit" type="submit">'+(restoring?'Unlock backup':'Choose save location')+'</button></form>');
 document.getElementById('backupForm').addEventListener('submit',async e=>{
  e.preventDefault();if(backupBusy)return;
  const p=document.getElementById('backupPassword'),c=document.getElementById('backupConfirm');let password=p.value;
  if(password.length<12||(!restoring&&password!==c.value)){backupStatus('Use at least 12 characters and matching passwords.');return}
  p.value='';if(c)c.value='';backupBusy=true;document.getElementById('backupSubmit').disabled=true;backupStatus(restoring?'Decrypting and validating…':'Encrypting backup…');
  try{
   if(restoring){
    const decoded=validateBackup(await decryptBackup(selectedBackup,password));password='';selectedBackup=null;backupBusy=false;
    openSheet('Replace current records?','This replaces your saved activity history, memories, photos and settings with '+decoded.state.history.length+' completed activities and '+decoded.photos.size+' saved photos from the backup. Your device app lock is not imported.',
      '<button class="primary danger" id="confirmBackupRestore">Replace and restore</button><button class="outline spaced" style="width:100%" onclick="closeSheet()">Cancel</button><p id="backupStatus" class="small spaced" role="status"></p>');
    document.getElementById('confirmBackupRestore').addEventListener('click',async e=>{
     if(backupBusy)return;backupBusy=true;e.target.disabled=true;backupStatus('Restoring encrypted records…');
     try{const cleanup=await applyBackup(decoded);backupBusy=false;closeSheet();page='profile';render();toast(cleanup?'Restored. Some old encrypted photo files could not be cleaned up.':'Backup restored successfully.')}
     catch(e){backupBusy=false;backupStatus(e.message);document.getElementById('confirmBackupRestore').disabled=false}
    });
   }else{
    const encrypted=await encryptBackup(await makeBackupSnapshot(),password);password='';
    if(!Android.beginBackupWrite())throw new Error('Unable to start file export.');
    for(let i=0;i<encrypted.length;i+=BACKUP_CHUNK)if(!Android.appendBackupChunk(encrypted.slice(i,i+BACKUP_CHUNK)))throw new Error('Unable to prepare file.');
    Android.chooseBackupDestination();backupStatus('Choose where to save the encrypted file.');
   }
  }catch(e){password='';backupBusy=false;try{Android.clearBackupTransfer()}catch(_){}backupStatus(e.message||'Backup operation failed.');const btn=document.getElementById('backupSubmit');if(btn)btn.disabled=false}
 });
}
function startBackup(){if(backupBusy)return;if(!backupAvailable()){toast('Encrypted files are available in the Android app.');return}selectedBackup=null;backupForm('create')}
function startRestore(){if(backupBusy)return;if(!backupAvailable()){toast('Encrypted files are available in the Android app.');return}selectedBackup=null;backupBusy=true;try{Android.chooseBackupFile()}catch(_){backupBusy=false;toast('File picker unavailable.')}}
window.receiveBackupEvent=function(kind,message){
 if(booting){bootCallbacks.push(()=>window.receiveBackupEvent(kind,message));return}
 backupBusy=false;
 if(storageBlocked){try{Android.clearBackupTransfer()}catch(_){}return}
 if(kind==='read'){
  try{let length=Android.backupReadLength();backupRequire(length>0&&length<=BACKUP_MAX_FILE);let chunks=[];for(let i=0;i<length;i+=BACKUP_CHUNK){const c=Android.readBackupChunk(i);backupRequire(typeof c==='string'&&c.length===Math.min(BACKUP_CHUNK,length-i));chunks.push(c)}selectedBackup=chunks.join('');Android.clearBackupTransfer();backupForm('restore')}
  catch(e){Android.clearBackupTransfer();toast('Could not read backup file.')}
 }else{selectedBackup=null;closeSheet();toast(message||'Backup operation cancelled.')}
}
