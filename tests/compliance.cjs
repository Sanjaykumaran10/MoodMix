// Dependency-free checks for Phase 1 source invariants and privacy rendering.
// The browser smoke suite and Android-device tests remain separate.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const manifest = read('app/src/main/AndroidManifest.xml');
const app = read('app/src/main/assets/app.js');
const bridge = read('app/src/main/java/com/sanjay/moodmix/MainActivity.java');
const policy = JSON.parse(read('docs/privacy-policy.json'));
const html = read('docs/privacy.html');
assert.match(manifest, /package="com\.sanjay\.moodmix"/);
assert.match(manifest, /android:versionCode="6"/);
assert.match(manifest, /android:versionName="1\.0\.1"/);
assert.match(manifest, /android:minSdkVersion="23"/);
assert.match(manifest, /android:targetSdkVersion="36"/);
assert.match(manifest, /android:allowBackup="false"/);
assert.doesNotMatch(manifest, /<uses-permission/);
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
const data = JSON.stringify({onboard:true,theme:'dark',mood:'relaxed',history:[{id:'a1',title:'Original activity'}]});
const screen = {innerHTML:''};
const overlay = {hidden:true,innerHTML:''};
const nav = ['home','spin','remedies','history','profile'].map(name=>({dataset:{page:name},classList:{toggle(k,v){this.active=v}}}));
const ctx = vm.createContext({
  document: {
    getElementById(id){return id==='screen'?screen:id==='overlay'?overlay:{textContent:''}},
    querySelectorAll(){return nav},
    body:{style:{}},
    documentElement:{dataset:{}}
  },
  localStorage:{getItem(k){return k==='moodmix.v1'?data:null},setItem(){written++}},
  BUILTIN:[{id:'a1',title:'Original activity'}],
  photoBusy:false,savingMemory:false,captureDraft:null,
  releasePhotos(){},capturePage(){},syncWidgets(){},window:{scrollTo(){},Android:{openPrivacyPolicy(){nativeCalls++}}},
  Android:{openPrivacyPolicy(){nativeCalls++}},
  setTimeout,clearTimeout,setInterval(){return 0},clearInterval(){},
  navigator:{}, console
});
vm.runInContext(read('app/src/main/assets/privacy.js'),ctx);
assert.match(app,/initMemories\(\);resumeCapture\(\);syncWidgets\(\);applyTheme\(\);render\(\);/);
vm.runInContext(app.slice(0,app.lastIndexOf('initMemories();resumeCapture();')),ctx);
vm.runInContext('updateTimer=()=>{}; go("privacy")',ctx);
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
assert.equal(written,0);
console.log('PASS: privacy policy, offline security, native link dispatch, back navigation and existing local state preserved.');
