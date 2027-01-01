// Dependency-free checks for Phase 1 source invariants and privacy rendering.
// The browser smoke suite and Android-device tests remain separate.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const manifest = read('app/src/main/AndroidManifest.xml');
const app = read('app/src/main/assets/app.js');
const bridge = read('app/src/main/java/com/sanjay/moodmix/MainActivity.java');
const policy = JSON.parse(read('docs/privacy-policy.json'));
const html = read('docs/privacy.html');
assert.match(manifest, /package="com\.sanjay\.moodmix\.app"/);
assert.match(manifest, /android:authorities="com\.sanjay\.moodmix\.app\.capture"/);
assert.match(manifest, /android:versionCode="10"/);
assert.match(manifest, /android:versionName="1\.0\.5"/);
assert.match(manifest, /android:minSdkVersion="23"/);
assert.match(manifest, /android:targetSdkVersion="36"/);
assert.match(manifest, /android:allowBackup="false"/);
assert.deepEqual([...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map(m=>m[1]),["android.permission.USE_BIOMETRIC"]);
assert.match(bridge, /s\.setBlockNetworkLoads\(true\)/);
assert.match(bridge, /private static final String ORIGIN = "https:\/\/moodmix\.local"/);
assert.ok(bridge.includes('PRIVACY_POLICY_URL = "' + policy.url + '"'));
assert.ok(bridge.includes('Intent.ACTION_VIEW, Uri.parse(PRIVACY_POLICY_URL)'));
assert.ok(bridge.includes('"/privacy.js".equals(path)'));
assert.ok(read('app/src/main/assets/index.html').includes('src="privacy.js"'));
assert.ok(html.includes('MoodMix-managed encryption'));
assert.ok(html.includes('mailto:' + policy.contact));

let nativeCalls = 0;
let written = 0;
const secret=crypto.randomBytes(32);
const mockBridge={
  openPrivacyPolicy(){nativeCalls++},
  secureSeal(plain,purpose){const iv=crypto.randomBytes(12);const c=crypto.createCipheriv('aes-256-gcm',secret,iv);c.setAAD(Buffer.from(purpose));const bytes=Buffer.concat([c.update(plain,'utf8'),c.final(),c.getAuthTag()]);return 'mm2:'+iv.toString('base64')+':'+bytes.toString('base64')},
  secureOpen(value,purpose){try{const [,iv,body]=value.split(':');const data=Buffer.from(body,'base64'),c=crypto.createDecipheriv('aes-256-gcm',secret,Buffer.from(iv,'base64'));c.setAAD(Buffer.from(purpose));c.setAuthTag(data.subarray(-16));return Buffer.concat([c.update(data.subarray(0,-16)),c.final()]).toString('utf8')}catch(_){return null}},
  lockEnabled(){return false}
};
const data = JSON.stringify({onboard:true,theme:'dark',mood:'relaxed',history:[{id:'a1',title:'Original activity'}]});
let stored=data;
const screen = {innerHTML:''};
const overlay = {hidden:true,innerHTML:''};
const nav = ['home','spin','remedies','history','profile'].map(name=>({dataset:{page:name},classList:{toggle(k,v){this.active=v},contains(){return this.active}},setAttribute(){}}));
const ctx = vm.createContext({
  document: {
    getElementById(id){return id==='screen'?screen:id==='overlay'?overlay:{textContent:''}},
    querySelectorAll(){return nav},
    body:{style:{}},
    documentElement:{dataset:{}}
  },
  localStorage:{getItem(k){return k==='moodmix.v1'?stored:null},setItem(k,v){stored=v;written++}},
  BUILTIN:[{id:'a1',title:'Original activity'}],
  photoBusy:false,savingMemory:false,captureDraft:null,backupBusy:false,selectedBackup:null,
  releasePhotos(){},capturePage(){},syncWidgets(){},window:{scrollTo(){},Android:mockBridge},
  Android:mockBridge,
  setTimeout,clearTimeout,setInterval(){return 0},clearInterval(){},
  navigator:{}, console
});
vm.runInContext(read('app/src/main/assets/privacy.js'),ctx);
vm.runInContext(read('app/src/main/assets/security.js'),ctx);
assert.match(app,/initMemories\(\);resumeCapture\(\);syncWidgets\(\);applyTheme\(\);render\(\);/);
vm.runInContext(app.slice(0,app.lastIndexOf('async function startApp()')),ctx);
vm.runInContext('booting=false; updateTimer=()=>{}; go("privacy")',ctx);
assert.match(screen.innerHTML,/Privacy Policy/);
assert.match(screen.innerHTML,/without an internet connection/);
assert.match(screen.innerHTML,/MoodMix-managed encryption/);
assert.equal(nav.find(x=>x.dataset.page==='profile').classList.active,true);
vm.runInContext('openOnlinePrivacyPolicy()',ctx);
assert.equal(nativeCalls,1);
assert.equal(vm.runInContext('window.nativeBack()',ctx),true);
assert.match(screen.innerHTML,/Your MoodMix/);
assert.equal(vm.runInContext('state.history[0].title',ctx),'Original activity');
assert.equal(vm.runInContext('state.mood',ctx),'relaxed');
assert.equal(written,1);
assert.ok(stored.startsWith('mm2:'));
assert.ok(!stored.includes('Original activity'));
assert.equal(mockBridge.secureOpen(stored,'state'),data);
assert.equal(mockBridge.secureOpen(stored,'photo:x'),null);
assert.equal(vm.runInContext('loadSecureState().mood',ctx),'relaxed');
assert.equal(written,1);
const encrypted=stored;stored='mm2:invalid';assert.throws(()=>vm.runInContext('loadSecureState()',ctx));assert.equal(stored,'mm2:invalid');assert.equal(written,1);
stored=data;const seal=mockBridge.secureSeal;mockBridge.secureSeal=()=>null;assert.throws(()=>vm.runInContext('loadSecureState()',ctx));assert.equal(stored,data);assert.equal(written,1);mockBridge.secureSeal=seal;stored=encrypted;
assert.match(read('app/src/main/java/com/sanjay/moodmix/SecureStore.java'),/AES\/GCM\/NoPadding/);
assert.match(bridge,/clearApplicationUserData\(\)/);
assert.match(bridge,/FLAG_SECURE/);
console.log('PASS: privacy policy, offline security, native link dispatch, back navigation and existing local state preserved.');

const lockView=read('app/src/main/java/com/sanjay/moodmix/LockScreenView.java');
assert.match(lockView,/extends ScrollView/);
assert.match(lockView,/setFillViewport\(true\)/);
assert.match(lockView,/setOnClickListener\(listener\)/);
assert.match(lockView,/Unlock with biometrics/);
assert.match(lockView,/Use PIN, pattern or password/);
assert.match(lockView,/biometricButton.setVisibility\(available\?VISIBLE:GONE\)/);
assert.match(bridge,/authenticate\(1,true\)/);
assert.match(bridge,/authenticate\(1,false\)/);
assert.match(bridge,/setAllowedAuthenticators\(BiometricManager.Authenticators.DEVICE_CREDENTIAL\)/);
assert.match(bridge,/setAllowedAuthenticators\(BiometricManager.Authenticators.BIOMETRIC_STRONG\)/);
assert.match(bridge,/canAuthenticate\(BiometricManager.Authenticators.BIOMETRIC_STRONG\)/);
assert.match(bridge,/authCancellation==session&&authAction==action/);
assert.match(bridge,/new LockScreenView\(this,new View.OnClickListener/);
assert.match(bridge,/web.setVisibility\(View.INVISIBLE\)/);
assert.match(bridge,/boolean darkBars=covered\|\|dark/);
assert.match(bridge,/BiometricPrompt.AuthenticationCallback/);
console.log('PASS: native lock cover, adaptive layout, authentication delegation, and protected background state.');
