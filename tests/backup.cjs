const {chromium}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const assets=path.resolve(__dirname,'../app/src/main/assets');
const server=http.createServer((req,res)=>{
 const name=req.url==='/'?'index.html':req.url.slice(1);
 if(!/^(?:[a-z]+\.js|index\.html|style\.css)$/.test(name)||!fs.existsSync(path.join(assets,name))){res.writeHead(404).end();return}
 res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.html')?'text/html':'text/css');
 res.end(fs.readFileSync(path.join(assets,name)));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),headless:true,args:['--no-sandbox']});
 try{
  const p=await b.newPage({viewport:{width:390,height:844}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   localStorage.setItem('moodmix.v1',JSON.stringify({onboard:true}));
   window.writtenBackup='';window.readBackup='';
   window.Android={
    secureSeal(plain,purpose){return 'mm2:'+btoa(unescape(encodeURIComponent(JSON.stringify([purpose,plain]))))},
    secureOpen(value,purpose){try{const [p,plain]=JSON.parse(decodeURIComponent(escape(atob(value.slice(4)))));return p===purpose?plain:null}catch(_){return null}},
    lockEnabled(){return false},syncWidget(){},theme(){},haptic(){},
    beginBackupWrite(){window.writtenBackup='';return true},
    appendBackupChunk(chunk){window.writtenBackup+=chunk;return true},
    chooseBackupDestination(){setTimeout(()=>receiveBackupEvent('saved','Encrypted backup saved.'),0)},
    chooseBackupFile(){setTimeout(()=>receiveBackupEvent('read',''),0)},
    backupReadLength(){return window.readBackup.length},
    readBackupChunk(offset){return window.readBackup.slice(offset,offset+65536)},
    clearBackupTransfer(){window.readBackup=''}
   };
  });
  await p.goto('http://127.0.0.1:'+server.address().port);
  await p.waitForFunction(()=>!booting&&!storageBlocked);
  await p.evaluate(async()=>{
   const canvas=document.createElement('canvas');canvas.width=80;canvas.height=60;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#52a48d';ctx.fillRect(0,0,80,60);
   const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.8));
   await photoOperation('put','backup_test_photo',blob);
   state.history=[{key:'backup_test_photo',id:'a1',title:'Private activity',cat:'Career',m:5,at:Date.now(),memory:{note:'Private reflection',before:1,after:4,photo:true,updated:Date.now()}}];
   state.custom=[{id:'c123_ab',title:'My private idea',cat:'Build',m:15,e:'low',loc:'HO'}];state.fav=['c123_ab'];state.theme='dark';state.timer={id:'a1',end:Date.now()+10000};save();go('profile');
  });
  const password='example-unique-secret-1';
  await p.getByRole('button',{name:'Create encrypted backup',exact:true}).click();
  await p.locator('#backupPassword').fill(password);
  await p.locator('#backupConfirm').fill(password);
  await p.getByRole('button',{name:'Choose save location'}).click();
  await p.waitForFunction(()=>window.writtenBackup.length>100&&!backupBusy);
  const text=await p.evaluate(()=>window.writtenBackup);
  assert(!text.includes('Private reflection')&&!text.includes(password)&&!text.includes('My private idea'));
  const evidence=await p.evaluate(async({text,password})=>{
   const snapshot=await decryptBackup(text,password),v=validateBackup(snapshot);
   const again=await encryptBackup(snapshot,password);
   const tampered=JSON.parse(text);tampered.data=(tampered.data[0]==='A'?'B':'A')+tampered.data.slice(1);
   let wrong=false,damaged=false,invalid=false,broken=false;
   try{await decryptBackup(text,'wrong-passphrase-12')}catch(_){wrong=true}
   try{await decryptBackup(JSON.stringify(tampered),password)}catch(_){damaged=true}
   const bad=JSON.parse(JSON.stringify(snapshot));bad.state.history[0].key="evil');alert(1)//";
   try{validateBackup(bad)}catch(_){invalid=true}
   bad.state.history[0].key=snapshot.state.history[0].key;bad.photos=[];
   try{validateBackup(bad)}catch(_){broken=true}
   return {different:again!==text,wrong,damaged,invalid,broken,note:v.state.history[0].memory.note,count:v.photos.size,timer:v.state.timer};
  },{text,password});
  assert.deepEqual(evidence,{different:true,wrong:true,damaged:true,invalid:true,broken:true,note:'Private reflection',count:1,timer:null});
  await p.evaluate(async({text,password})=>{
   const decoded=validateBackup(await decryptBackup(text,password)), old=localStorage.getItem('moodmix.v1'), oldKeys=await rawPhoto('keys');
   const original=saveSecureState;saveSecureState=()=>{throw Error('simulated quota')};
   try{await applyBackup(decoded);throw Error('unexpected success')}catch(e){if(!e.message.includes('Existing records'))throw e}finally{saveSecureState=original}
   if(localStorage.getItem('moodmix.v1')!==old||JSON.stringify(await rawPhoto('keys'))!==JSON.stringify(oldKeys))throw Error('failed restore changed data');
   // Confirm retry can use the same validated snapshot.
   await applyBackup(decoded);
   if(!(await photoOperation('get',state.history[0].key)))throw Error('photo missing after retry');
   state.history[0].title='Current distinct record';save();go('profile');
   window.readBackup=text;
  },{text,password});
  await p.getByRole('button',{name:'Restore encrypted backup',exact:true}).click();
  await p.locator('#backupPassword').fill('wrong-passphrase-12');
  await p.getByRole('button',{name:'Unlock backup'}).click();
  await p.getByText(/Incorrect password or damaged backup/).waitFor();
  assert.equal(await p.evaluate(()=>state.history[0].title),'Current distinct record');
  await p.locator('#backupPassword').fill(password);
  await p.getByRole('button',{name:'Unlock backup'}).click();
  await p.getByRole('button',{name:'Replace and restore'}).waitFor();
  assert.equal(await p.evaluate(()=>state.history[0].title),'Current distinct record');
  await p.getByRole('button',{name:'Replace and restore'}).click();
  await p.waitForFunction(()=>!backupBusy&&state.history[0].title==='Private activity');
  assert(await p.evaluate(async()=>state.custom[0].title==='My private idea'&&state.fav[0]==='c123_ab'&&state.history[0].memory.note==='Private reflection'&&!!await photoOperation('get',state.history[0].key)&&(await rawPhoto('keys')).length===1));
  assert.deepEqual(errors,[]);
  console.log('PASS: real Web Crypto backup, photo round-trip, salt/IV diversity, wrong password, tampering, invalid schema, photo coverage, failed-save rollback, explicit restore confirmation and retry.');
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
