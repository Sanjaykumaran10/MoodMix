/* Produce store-listing graphics and screenshots from the original MoodMix browser UI.
   All sample records are fictional; no native-only authentication or camera UI is mocked for display. */
const {chromium}=require('playwright');
const zlib=require('node:zlib');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const assets=path.resolve(__dirname,'../app/src/main/assets');
const output=path.resolve(process.env.STORE_ASSET_DIR||'build/store-assets');
fs.mkdirSync(output,{recursive:true});
const server=http.createServer((req,res)=>{
 const filename=req.url==='/'?'index.html':req.url.slice(1);
 if(!['index.html','style.css','app.js','activities.js','remedies.js','memories.js','widgets.js','privacy.js','security.js','backup.js'].includes(filename)){res.writeHead(404).end();return}
 const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8'};
 res.setHeader('Content-Type',types[path.extname(filename)]);res.end(fs.readFileSync(path.join(assets,filename)));
});
const files=[
 ['01-home.jpg','MoodMix home with the activity mix and mood choices.'],
 ['02-spin.jpg','Colorful category wheel with options to spin or choose an activity.'],
 ['03-activity.jpg','An activity suggestion with its category, duration and completion controls.'],
 ['04-remedies.jpg','Life remedies showing browsable everyday lifestyle reminders.'],
 ['05-memories.jpg','A life memories overview with a fictional count and progress stamps.'],
 ['06-reflection.jpg','A fictional saved memory with an activity, written reflection and before-and-after mood.'],
 ['07-dark-mode.jpg','The same MoodMix home screen in the optional dark theme.']
];
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const phone=await browser.newPage({viewport:{width:432,height:768},deviceScaleFactor:2.5,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const errors=[];phone.on('pageerror',e=>errors.push(e.message));
  await phone.addInitScript(()=>localStorage.setItem('moodmix.v1',JSON.stringify({onboard:true,theme:'light'})));
  await phone.goto('http://127.0.0.1:'+server.address().port);
  await phone.waitForFunction(()=>typeof booting!=='undefined'&&!booting&&!storageBlocked);
  if(await phone.getByRole('button',{name:'Save my mix'}).isVisible())await phone.getByRole('button',{name:'Save my mix'}).click();
  await phone.evaluate(()=>{
   const items=['Take a comfortable walk around your neighborhood','Sketch an object you can see nearby','Write three things you appreciate today'];
   const notes=['A quiet walk helped me slow down and notice the little things.','I made something just for the fun of it.','A small reminder of the good things in my day.'];
   state.onboard=true;state.mood='relaxed';
   state.history=items.map((title,i)=>{const a=BUILTIN.find(x=>x.title===title);if(!a)throw Error('Missing demo activity');return {key:'store_demo_'+i,id:a.id,title:a.title,cat:a.cat,m:a.m,at:Date.now()-i*86400000,memory:{note:notes[i],before:2,after:i===0?4:3,photo:false,updated:Date.now()}}});
   save();go('home');
  });
  const shot=async(name)=>{await phone.evaluate(()=>document.fonts.ready);await phone.waitForTimeout(160);await phone.screenshot({path:path.join(output,name),type:'jpeg',quality:96,animations:'disabled'})};
  await shot(files[0][0]);
  await phone.locator('nav [data-page=spin]').click();
  await phone.locator('#wheel').waitFor();await shot(files[1][0]);
  await phone.evaluate(()=>showSpecific(BUILTIN.find(a=>a.title==='Take a comfortable walk around your neighborhood').id));
  await phone.locator('.activity-card').waitFor();await shot(files[2][0]);
  await phone.locator('nav [data-page=remedies]').click();
  await phone.locator('.remedy-card').first().waitFor();await shot(files[3][0]);
  await phone.locator('nav [data-page=history]').click();
  await phone.getByRole('button',{name:'Memories',exact:true}).click();
  await phone.locator('.memory-hero').waitFor();await shot(files[4][0]);
  await phone.evaluate(()=>{const e=document.querySelector('.memory-card');window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-90)});
  await shot(files[5][0]);
  await phone.locator('nav [data-page=home]').click();
  await phone.evaluate(()=>{if(state.theme!=='dark')toggleTheme();go('home')});
  await shot(files[6][0]);
  assert.deepEqual(errors,[]);
  await phone.close();

  // Preserve the shipped mark; extend its violet field to square because Play applies its own mask.
  const art=await browser.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1});
  const icon=await art.evaluate(()=>{
   const c=document.createElement('canvas');c.width=c.height=512;
   const ctx=c.getContext('2d');ctx.scale(512/108,512/108);
   ctx.fillStyle='#5553BF';ctx.fillRect(0,0,108,108);
   ctx.fillStyle='#DAFA98';ctx.beginPath();ctx.arc(72,23,12,0,Math.PI*2);ctx.fill();
   ctx.lineWidth=10;ctx.lineCap='round';ctx.strokeStyle='#FFFFFF';
   ctx.stroke(new Path2D('M54,29 L54,79 M29,54 L79,54 M36,36 L72,72 M36,72 L72,36'));
   const bytes=ctx.getImageData(0,0,512,512).data;let binary='';
   for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return btoa(binary);
  });
  const rgba=Buffer.from(icon,'base64');assert.equal(rgba.length,512*512*4);
  // PNG encoding with explicit RGBA color type even when every pixel is opaque.
  const crc=(bytes)=>{let value=0xffffffff;for(const byte of bytes){value^=byte;for(let k=0;k<8;k++)value=(value>>>1)^((value&1)?0xedb88320:0)}return (value^0xffffffff)>>>0};
  const chunk=(name,bytes)=>{const type=Buffer.from(name),len=Buffer.alloc(4),sum=Buffer.alloc(4);len.writeUInt32BE(bytes.length);sum.writeUInt32BE(crc(Buffer.concat([type,bytes])));return Buffer.concat([len,type,bytes,sum])};
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(512,0);hdr.writeUInt32BE(512,4);hdr[8]=8;hdr[9]=6;
  const raw=Buffer.alloc(512*(512*4+1));for(let y=0;y<512;y++)rgba.copy(raw,y*(512*4+1)+1,y*512*4,(y+1)*512*4);
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
  assert.equal(png.readUInt32BE(16),512);assert.equal(png.readUInt32BE(20),512);
  assert.equal(png[24],8);assert.equal(png[25],6,'Store icon must have an RGBA channel');
  assert(png.length<=1024*1024);fs.writeFileSync(path.join(output,'app-icon.png'),png);
  // A branded feature graphic derived from the same color palette and activity wheel.
  await art.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>
  *{box-sizing:border-box}html,body{margin:0;width:1024px;height:500px;overflow:hidden}
  body{font-family:system-ui,-apple-system,sans-serif;background:#232039;color:#faf8f2}
  .graphic{position:relative;width:1024px;height:500px;background:radial-gradient(ellipse at 86% 48%,#4d477b 0,#302b53 40%,#232039 76%);overflow:hidden}
  .copy{position:absolute;left:66px;top:66px;width:455px;z-index:2}
  .wordmark{font-size:29px;font-weight:800;letter-spacing:-1.7px;color:#e9e6fa;line-height:1}
  .wordmark span{color:#daf498}
  h1{font-size:58px;line-height:1.02;letter-spacing:-2.8px;font-weight:780;margin:44px 0 18px}
  h1 span{color:#ddf6a4}
  p{font-size:22px;line-height:1.38;max-width:420px;color:#d1cdeb;margin:0}
  .orbit{position:absolute;left:568px;top:48px;width:402px;height:402px;border:1px solid #8d84da66;border-radius:50%;display:grid;place-items:center}
  .orbit:before{content:"";position:absolute;inset:15px;border-radius:50%;border:1px solid #b4abe755}
  .wheel{position:relative;width:335px;height:335px;border-radius:50%;background:conic-gradient(from -15deg,#5850bd 0 10%,#137c92 10% 20%,#478048 20% 30%,#ad4777 30% 40%,#bc643a 40% 50%,#2b7e6f 50% 60%,#7457ae 60% 70%,#3674b2 70% 80%,#ba7b24 80% 90%,#9c4a4b 90% 100%);border:5px solid #e5dffb;box-shadow:0 18px 45px #130e2b55;display:grid;place-items:center;transform:rotate(-18deg)}
  .wheel:after{content:"";position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(from -15deg,#fff6 0deg .7deg,transparent .7deg 36deg);pointer-events:none}
  .hub{width:108px;height:108px;background:#f7f5ef;color:#5553bf;border-radius:50%;display:grid;place-items:center;font-size:75px;line-height:1;font-weight:700;box-shadow:0 6px 18px #19173155;z-index:1;transform:rotate(18deg)}
  .pointer{position:absolute;top:9px;width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;border-top:30px solid #ddf6a4;filter:drop-shadow(0 3px 4px #19173166);z-index:3}
  .dot{position:absolute;right:68px;top:54px;background:#ddf6a4;width:13px;height:13px;border-radius:50%}
  </style></head><body><main class="graphic"><div class="copy"><div class="wordmark">moodmix<span>.</span></div><h1>A little more<br><span>living.</span></h1><p>Discover activities that fit your mood. Keep the moments that matter.</p></div><div class="orbit"><div class="pointer"></div><div class="wheel"><div class="hub">✳</div></div></div><div class="dot"></div></main></body></html>`);
  await art.evaluate(()=>document.fonts.ready);
  await art.screenshot({path:path.join(output,'feature-graphic.jpg'),type:'jpeg',quality:96});
  const data=(filename,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(output,filename)).toString('base64');
  // An inspection contact sheet is a separate review aid, not a Play Store screenshot.
  await art.setViewportSize({width:1360,height:1110});
  await art.setContent(`<!doctype html><html><style>*{box-sizing:border-box}body{margin:0;background:#f2f0e9;color:#232039;font-family:system-ui,sans-serif;padding:24px}header{display:flex;align-items:center;gap:22px}header img:first-child{width:118px;height:118px;border-radius:24px}header img+img{width:512px;height:250px;border-radius:12px}h2{margin:16px 0 10px;font-size:20px}.strip{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.tile{background:white;padding:10px;border-radius:12px}.tile img{width:100%;height:300px;object-fit:contain;background:#f7f5ef}.tile p{font-size:13px;margin:6px 0 0;font-weight:600}</style><body><header><img src="${data('app-icon.png','image/png')}"><img src="${data('feature-graphic.jpg','image/jpeg')}"><div><h1>MoodMix</h1><p>Store asset review • Version 1.0.4</p><p>Captured from the bundled WebView interface using fictional records.</p></div></header><h2>Phone screenshots</h2><div class="strip">${files.map(([name,alt])=>'<div class="tile"><img src="'+data(name,'image/jpeg')+'"><p>'+name.replace('.jpg','').replaceAll('-',' ')+'</p></div>').join('')}</div></body></html>`);
  await art.screenshot({path:path.join(output,'review-sheet.jpg'),type:'jpeg',quality:90});
  const guide='# MoodMix — Google Play store graphics (review draft)\n\n'+
    'App icon: 512 × 512 RGBA PNG; the original MoodMix mark with an opaque square field for Play masking.\n\n'+
    'Feature graphic: 1024 × 500 JPEG; branded activity wheel and lifestyle message.\n\n'+
    'Phone screenshots: seven 1080 × 1920 JPEG screen captures from the actual bundled WebView interface running in headless Chromium with fictional local records. These accurately display the web UI but are not native Android-device screenshots. Verify the appearance on an Android device before store submission, and replace any preview captures that differ. Native authentication screens are intentionally omitted. No screenshots of private user data were used.\n\n'+
    'Upload order and suggested accessibility descriptions:\n\n'+
    '| File | Alt text |\n|---|---|\n'+
    '| app-icon.png | White MoodMix star and lime circle on violet. |\n'+
    '| feature-graphic.jpg | MoodMix colorful activity wheel next to the words A little more living. |\n'+
    files.map(([name,alt])=>'| '+name+' | '+alt+' |').join('\n')+
    '\n\nReview the separate review-sheet.jpg only as an overview; do not upload it as a store screenshot.\n\nGoogle Play asset guidance: https://support.google.com/googleplay/android-developer/answer/9866151\n';
  fs.writeFileSync(path.join(output,'asset-guide.md'),guide);
  console.log('Created 512×512 icon, 1024×500 feature graphic, seven actual UI preview screenshots and review sheet.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
