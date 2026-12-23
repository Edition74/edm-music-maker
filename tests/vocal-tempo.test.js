// Vocal must never follow the tempo: same speed, same pitch, same length at any BPM.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{
const src=fs.readFileSync(require('path').join(__dirname,'..','src','app.html'),'utf8');
fs.writeFileSync('vocal-page.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>'+src+'</body></html>');
const url='file://'+process.cwd()+'/vocal-page.html';const errs=[];let fail=0;
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const p=await b.newPage({viewport:{width:1440,height:900}});for(const k of ['goto','reload']){const f=p[k].bind(p);p[k]=async(...a)=>{const x=await f(...a);await p.evaluate(()=>window.__edm&&__edm.setPane('all'));return x;};}
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
await p.goto(url);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
console.log('build',await p.evaluate(()=>__edm.BUILD),'| default mode',await p.evaluate(()=>__edm.state.vox.mode));
// 3.0 s test take: 440 Hz tone with silence gaps so we can measure length
await p.evaluate(()=>{const sr=32000,n=sr*3,d=new Float32Array(n);for(let i=0;i<n;i++)d[i]=Math.sin(2*Math.PI*440*i/sr)*.7;__edm.setSample(d,sr,'Tone take');});
await p.click('#vox-add');
const res=await p.evaluate(async()=>{
  const out={};
  for(const bpm of [70,100,124,150,174]){
    const s=JSON.parse(JSON.stringify(__edm.state));s.bpm=bpm;for(const k of Object.keys(s.mix))s.mix[k].rev=0,s.mix[k].dly=0;s.master.sidechain=false;
    const sr=44100,secs=9,oc=new OfflineAudioContext(1,sr*secs,sr),e=new Engine(oc);e.applyMix(s,false);
    const calls=[];const orig=e.vox.bind(e);e.vox=(...a)=>{const r=orig(...a);if(r)calls.push({t:+r.t.toFixed(3),real:+r.real.toFixed(3),rate:r.rate,buf:+r.bufDur.toFixed(3)});return r;};
    const sp=60/bpm/4;for(let bar=0;;bar++){let done=false;for(let i=0;i<16;i++){const t=.05+(bar*16+i)*sp;if(t>secs-.2){done=true;break;}e.playStep(s,i,t,sp,bar);}if(done)break;}
    const buf=await oc.startRendering(),x=buf.getChannelData(0);
    // measure first note: start, end (envelope), and pitch by zero crossings
    let st=-1,en=-1;for(let i=0;i<x.length;i++){if(Math.abs(x[i])>.02){if(st<0)st=i;en=i;}else if(st>=0&&i-en>sr*.05)break;}
    let zc=0;const a=st+Math.floor(sr*.2),z=en-Math.floor(sr*.2);for(let i=a+1;i<z;i++)if(x[i-1]<0&&x[i]>=0)zc++;
    out[bpm]={bars:__edm.clipBars(s),hits:calls.length,first:calls[0],heardSec:+((en-st)/sr).toFixed(2),heardHz:+(zc/((z-a)/sr)).toFixed(1)};
  }
  return out;});
for(const [bpm,r] of Object.entries(res)){
  const ok=r.first.rate===1&&Math.abs(r.first.real-3)<.01&&Math.abs(r.heardSec-3)<.05&&Math.abs(r.heardHz-440)<2;
  if(!ok)fail++;
  console.log(`${bpm} BPM: spans ${r.bars} bars, ${r.hits} hits in 9 s, rate ${r.first.rate}, plays ${r.first.real}s, heard ${r.heardSec}s at ${r.heardHz} Hz`, ok?'PASS':'FAIL');
}
// Live engine: change BPM mid-play and confirm the scheduled take is unchanged
const live=await p.evaluate(async()=>{const calls=[];const e=__edm.rt.engine||(ensureAudio(),__edm.rt.engine);const o=e.vox.bind(e);e.vox=(...a)=>{const r=o(...a);if(r)calls.push({rate:r.rate,real:+r.real.toFixed(3)});return r;};
  setBpm(70);start();await new Promise(r=>setTimeout(r,3600));setBpm(174);await new Promise(r=>setTimeout(r,2600));stop();e.vox=o;return calls;});
console.log('live calls',JSON.stringify(live));
if(!live.length||live.some(c=>c.rate!==1||Math.abs(c.real-3)>.01))fail++;
// Steps mode still works; speed knob changes length, not rate of pitch
await p.click('#vocal-mode [data-mode="steps"]');console.log('steps mode grid visible',await p.evaluate(()=>!document.querySelector('#vocal-grid').hidden),'clip hidden',await p.evaluate(()=>document.querySelector('#vocal-clip').hidden));
await p.click('#vocal-mode [data-mode="clip"]');
await p.evaluate(()=>{__edm.state.vox.speed=1.5;});console.log('speed 1.5 length',await p.evaluate(()=>__edm.voxSeconds().toFixed(2)));
await p.evaluate(()=>{__edm.state.vox.speed=1;});
await p.selectOption('#clip-rep','once');console.log('once hits',await p.evaluate(async()=>{const s=JSON.parse(JSON.stringify(__edm.state));s.bpm=174;const oc=new OfflineAudioContext(1,44100*9,44100),e=new Engine(oc);e.applyMix(s,false);let n=0;const o=e.vox.bind(e);e.vox=(...a)=>{const r=o(...a);if(r)n++;return r};const sp=60/174/4;for(let bar=0;bar<6;bar++)for(let i=0;i<16;i++)e.playStep(s,i,.05+(bar*16+i)*sp,sp,bar);return n}));await p.selectOption('#clip-rep','loop');
// stop silences the clip
console.log('stop clears live voices',await p.evaluate(()=>{start();return new Promise(r=>setTimeout(()=>{stop();r(__edm.rt.engine.voxLive.length)},400))}));
// clear + undo
await p.click('.clr[data-clear="vocal"]');const c=await p.evaluate(()=>__edm.state.vox.clipOn);await p.click('.toast-undo');console.log('clear',c,'undo',await p.evaluate(()=>__edm.state.vox.clipOn));
// migrated old save keeps a clip on
await p.evaluate(()=>{const s={v:1,bpm:124,swing:0,drums:{kick:Array(16).fill(false)},vocal:Array(16).fill(-1),vox:{}};s.vocal[0]=5;/* a version 10 save */localStorage.setItem('edm-maker-poc-v1',JSON.stringify(s));});await p.reload();await p.waitForTimeout(400);
console.log('migrated',await p.evaluate(()=>JSON.stringify({m:__edm.state.vox.mode,on:__edm.state.vox.clipOn})));
await p.evaluate(()=>{setBpm(124);document.querySelector('#vocal-head').scrollIntoView()});await p.screenshot({path:'m-desk-clip.png'});
await p.evaluate(()=>setBpm(70));await p.screenshot({path:'m-desk-clip70.png'});
for(const skin of ['dark','light','seventies','wave']){
 const ph=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 ph.on('pageerror',e=>errs.push('ph '+e.message));
 await ph.goto(url);await ph.evaluate(s=>{localStorage.clear();localStorage.setItem('edm-maker-theme',s)},skin);await ph.reload();await ph.waitForTimeout(400);
 await ph.evaluate(()=>setPane('sound'));await ph.tap('#rec');await ph.waitForTimeout(2500);await ph.tap('#rec');await ph.waitForTimeout(1000);
 await ph.tap('#vox-add');await ph.waitForTimeout(900);
 console.log(skin,'pane',await ph.evaluate(()=>document.body.dataset.show),'clipOn',await ph.evaluate(()=>__edm.state.vox.clipOn),'overflow',await ph.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
 await ph.evaluate(()=>document.querySelector('#vocal-head').scrollIntoView());await ph.screenshot({path:`m-ph-${skin}.png`});await ph.close();}
console.log('errors',JSON.stringify(errs));console.log(fail?`RESULT: ${fail} FAILED`:'RESULT: ALL PASS');await b.close();})();
