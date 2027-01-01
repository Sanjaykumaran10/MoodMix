'use strict';
const STATE_KEY='moodmix.v1', SECURE_PREFIX='mm2:';
const nativeSecurity=()=>Boolean(window.Android);
function sealRecord(plain,purpose){
 if(!nativeSecurity())return plain; // Desktop preview only; Android never falls back.
 const encrypted=window.Android.secureSeal(plain,purpose);
 if(typeof encrypted!=='string'||!encrypted.startsWith(SECURE_PREFIX)||window.Android.secureOpen(encrypted,purpose)!==plain)
  throw new Error('Could not encrypt record');
 return encrypted;
}
function openRecord(value,purpose){
 if(typeof value!=='string')throw new Error('Invalid record');
 if(!value.startsWith(SECURE_PREFIX))throw new Error('Expected encrypted record');
 const plain=window.Android?.secureOpen(value,purpose);
 if(typeof plain!=='string')throw new Error('Could not decrypt record');
 return plain;
}
function loadSecureState(){
 const raw=localStorage.getItem(STATE_KEY);
 if(raw===null)return {};
 const encrypted=raw.startsWith(SECURE_PREFIX);
 const plain=encrypted?openRecord(raw,'state'):raw;
 const parsed=JSON.parse(plain);
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Invalid saved state');
 if(nativeSecurity()&&!encrypted)localStorage.setItem(STATE_KEY,sealRecord(plain,'state'));
 return parsed;
}
function saveSecureState(value){localStorage.setItem(STATE_KEY,sealRecord(JSON.stringify(value),'state'))}
function lockSetting(){try{return Boolean(window.Android?.lockEnabled())}catch(e){return false}}
function securityChanged(){if(typeof page!=='undefined'&&page==='profile'&&!storageBlocked)profile()}
function changeLock(){try{if(window.Android?.changeLock)window.Android.changeLock(!lockSetting());else toast('App lock is available on Android.')}catch(e){toast('Device authentication unavailable.')}}
function eraseAll(){try{if(window.Android?.eraseAll)window.Android.eraseAll();else toast('Reset is available on Android.')}catch(e){toast('Unable to open reset confirmation.')}}
