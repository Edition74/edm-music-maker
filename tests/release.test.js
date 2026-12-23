const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
// Version 14: keys and scales, accents, ideas, part links, mastering, stems, share links, safe loading, workspaces.
// Run: cd tests && node release.test.js  (needs Playwright and Chromium)
const src=fs.readFileSync(path.join(__dirname,'..','src','app.html'),'utf8');
fs.writeFileSync(__dirname+'/release-page.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>'+src+'</body></html>');
const url='file://'+__dirname+'/release-page.html';let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++;};
(async()=>{
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const errs=[];const open=async o=>{const p=await b.newPage(o||{viewport:{width:1440,height:950}});p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});return p;};
const only=process.argv[2]||'';let r;
if(only!=='b'){
const p=await open();await p.goto(url);await p.waitForTimeout(400);
// --- meters: ITU-R BS.1770 reference points
r=await p.evaluate(()=>{const out=[];for(const sr of [44100,48000]){const n=sr*5,s=new Float32Array(n);for(let i=0;i<n;i++)s[i]=Math.sin(2*Math.PI*997*i/sr);out.push(__edm.loudness([s],sr).lufs);
  const q=new Float32Array(n);for(let i=0;i<n;i++)q[i]=Math.sin(2*Math.PI*997*i/sr)*Math.pow(10,-23/20);out.push(__edm.loudness([q,q],sr).lufs);
  // gating: 5 s of tone then 5 s of near silence must read the same as the tone alone
  const g=new Float32Array(n*2);g.set(q);out.push(__edm.loudness([g,g],sr).lufs);}
  // A quarter-rate sine sampled 45 degrees off reads 3 dB low on a sample meter; true peak must see 0 dB.
  const t=new Float32Array(4410);for(let i=0;i<4410;i++)t[i]=Math.sin(Math.PI/2*i+Math.PI/4);out.push(20*Math.log10(__edm.peaksOf([t],1,.3).max));return out;});
ok(Math.abs(r[0]+3.01)<.05&&Math.abs(r[3]+3.01)<.05,`full-scale 997 Hz tone reads -3.01 LUFS (${r[0].toFixed(2)}, ${r[3].toFixed(2)})`);
ok(Math.abs(r[1]+23)<.05&&Math.abs(r[4]+23)<.05,`stereo tone at -23 dBFS reads -23 LUFS (${r[1].toFixed(2)}, ${r[4].toFixed(2)})`);
ok(Math.abs(r[2]+23)<.2&&Math.abs(r[5]+23)<.2,`silence is gated out (${r[2].toFixed(2)}, ${r[5].toFixed(2)})`);
ok(Math.abs(r[6])<.35,`true peak finds the peak between samples (${r[6].toFixed(2)} dB)`);
// --- limiter: never over the ceiling, quiet parts left alone
r=await p.evaluate(()=>{const sr=44100,x=new Float32Array(sr*2);for(let i=0;i<x.length;i++)x[i]=.2*Math.sin(i*.05);for(let k=0;k<8;k++)for(let i=0;i<200;i++)x[10000+k*9000+i]+=.95*Math.exp(-i/60)*(i%2?1:-1)*.7+.3*Math.exp(-i/60);
  const o=__edm.limit([x],sr,1.5,.8).chs[0];return{max:__edm.peaksOf([o],1,.3).max,quiet:Math.abs(o[3000]/x[3000])};});
ok(r.max<=.8*1.012,`limiter holds the ceiling (${r.max.toFixed(3)} of 0.8)`);ok(Math.abs(r.quiet-1.5)<.01,'limiter leaves quiet parts alone');
// --- mastering a short song to every target
r=await p.evaluate(async()=>{document.querySelector('#demo').click();const s=__edm.state;s.song.sections=[s.song.sections[1],s.song.sections[2]];s.song.sections.forEach(x=>x.bars=4);const buf=await __edm.renderOffline('song',0),o={};for(const t of ['stream','club','raw']){const m=await __edm.masterBuffer(buf,t);o[t]=[m.lufs,m.tp,m.short];}return o;});
ok(Math.abs(r.stream[0]+14)<.3&&r.stream[1]<=-.95,`Streaming master: ${r.stream[0].toFixed(1)} LUFS, ${r.stream[1].toFixed(2)} dBTP`);
ok(r.club[1]<=-.95&&(Math.abs(r.club[0]+9)<.3||(r.club[2]&&r.club[0]>r.stream[0]+1.5)),`Club master: ${r.club[0].toFixed(1)} LUFS, ${r.club[1].toFixed(2)} dBTP${r.club[2]?' (stopped at the limit)':''}`);
ok(Math.abs(r.raw[1]+6)<.1,`Unmastered peaks at ${r.raw[1].toFixed(2)} dB`);
// --- stems add up to the mix
r=await p.evaluate(async()=>{const s=__edm.state;s.song.sections=[Object.assign(s.song.sections[1],{bars:2})];s.master.sidechain=true;const mix=(await __edm.renderOffline('song',0)).getChannelData(0),f=await __edm.buildStems();
  const sum=new Float64Array(mix.length);for(const x of f){const v=new Int16Array(x.data.buffer.slice(44));for(let i=0;i*2<v.length;i++)sum[i]+=v[i*2]/32768;}
  // line up (the song has 50 ms of lead-in) and compare energy; noise hits are random, so compare per 100 ms
  const off=Math.round(.05*44100);let a=0,d=0;const H=4410;for(let h=0;h<30;h++){let x=0,y=0;for(let i=h*H;i<(h+1)*H;i++){x+=mix[i+off]**2;y+=sum[i]**2;}a+=x;d+=Math.abs(Math.sqrt(x)-Math.sqrt(y))**2;}
  const z=new Uint8Array(await __edm.zipStore(f).arrayBuffer());let bin='';for(let i=0;i<z.length;i+=8192)bin+=String.fromCharCode(...z.subarray(i,i+8192));return{names:f.map(x=>x.name),err:Math.sqrt(d/a),zip:btoa(bin)};});
ok(r.names.length>=5&&r.names.every(n=>/^\d\d .+ 124bpm/.test(n)),'stems: '+r.names.join(', '));
fs.writeFileSync(__dirname+'/stems.zip',Buffer.from(r.zip,'base64'));
let z='';try{z=require('child_process').execSync('python3 -c "import zipfile;z=zipfile.ZipFile(\'stems.zip\');print(z.testzip(),len(z.namelist()))"',{cwd:__dirname}).toString().trim();}catch(e){z='broken '+e.message;}fs.unlinkSync(__dirname+'/stems.zip');
ok(z==='None '+r.names.length,'stems ZIP opens and every checksum matches ('+z+')');ok(r.err<.25,`stems add up to the mix (difference ${(r.err*100).toFixed(0)}%)`);
// --- pre-drop gap
r=await p.evaluate(()=>{const s=__edm.state,x=s.song.sections[0];x.bars=2;x.layers={kick:true,drums:true,bass:true,stab:true,lead:true,vocal:true};x.fx.gap=true;const seen=[];const e=new Proxy({},{get:(o,k)=>k==='only'?'':k==='songFilter'?{frequency:{setValueAtTime(){}}}:k==='songGain'?{gain:{setValueAtTime(){}}}:(...a)=>{if(k==='playStep')seen.push(a[5].layers.kick);}});for(let i=0;i<32;i++)__edm.songStep(e,s,i,i*.1,.1,'song',i===0);return seen.map(v=>v?1:0).join('');});
ok(r==='1'.repeat(24)+'0'.repeat(8),'Pre-drop gap cuts the kick for the last two beats only');
// --- WAV tags
r=await p.evaluate(()=>{const u=new Uint8Array(encodeWav(new AudioBuffer({length:100,numberOfChannels:2,sampleRate:44100}),{title:'Caf\u00e9',artist:'Me',dither:true})),d=new DataView(u.buffer);return{t:new TextDecoder().decode(u),size:d.getUint32(4,true)+8===u.length};});
ok(r.size&&/INAM/.test(r.t)&&r.t.includes('Caf\u00e9')&&/IART/.test(r.t),'master WAV carries title and artist');
await p.close();
}
if(only!=='a'){
const p=await open();await p.goto(url);await p.waitForTimeout(400);
// --- workspaces
ok(await p.evaluate(()=>document.body.dataset.show==='beats'&&document.querySelector('#rack').offsetHeight>0&&!document.querySelector('#lesson-card').offsetHeight),'desktop opens on the Sequencer with the tutor put away');
const seen=[];for(const v of ['song','beats','sound','mix','release','all']){await p.click(`[data-go=${v}]`);seen.push(await p.evaluate(()=>[...document.querySelectorAll('.main [data-pane]')].filter(e=>e.offsetHeight).length+':'+(document.documentElement.scrollWidth<=innerWidth)));}
ok(seen.every(x=>!x.startsWith('0')&&x.endsWith('true')),'every workspace shows and fits: '+seen.join(' '));
await p.click('[data-go=mix]');ok(await p.$$eval('.strip .knob',e=>e.every(x=>x.offsetHeight>=28)),'mixer knobs are full size');
await p.reload();await p.waitForTimeout(400);ok(await p.evaluate(()=>document.body.dataset.show==='mix'),'the last workspace is remembered');
// --- keys, ideas, accents
r=await p.evaluate(()=>{const s=__edm.state,q=__edm.P();q.lead[0]=7;const a=noteOf('lead',7);setKey(5,'major');return{d:noteOf('lead',7)-a,k:keyName(s),names:[7,6,5,4,3,2,1].map(i=>rowName(i,s)).join(' ')};});
ok(/F/.test(r.k)&&/major/i.test(r.k)&&r.names.replace(/\d/g,'')==='F G A B\u266d C D E','F major is spelled properly: '+r.names);
await p.evaluate(()=>document.querySelector('#demo').click());await p.waitForTimeout(200);const before=await p.evaluate(()=>__edm.state.patterns.length);await p.click('.toast-undo');await p.waitForTimeout(200);
ok(before===2&&await p.evaluate(()=>__edm.state.patterns.length===1&&__edm.P().lead[0]===7),'Load example can be undone');
await p.click('[data-go=beats]');await p.click('#accent');const cell=(await p.$$('#drum-grid .grid:nth-child(1) .cell'))[0];
await p.evaluate(()=>{__edm.P().drums.kick[0]=true;renderAll();});await (await p.$$('#drum-grid .grid:nth-child(1) .cell'))[0].click();
ok(await p.evaluate(()=>__edm.P().drums.kick[0]&&__edm.P().acc.kick[0]===1),'Accent makes a hit louder without removing it');
// --- share link round trip
r=await p.evaluate(async()=>{document.querySelector('#demo').click();const s=__edm.state;s.meta={title:'<b>Sun</b>',artist:'A "B"'};s.key=7;s.scale='dorian';s.patterns[0].acc.kick[4]=2;const u=await __edm.shareUrl(),t=await __edm.readShare(u.split('#t=')[1]);
  const c=x=>JSON.stringify({p:x.patterns.map(q=>[q.bars,q.drums,q.bass,q.stab,q.lead,q.acc,q.link]),s:x.song.sections,k:x.key,sc:x.scale,m:x.meta,b:x.bpm,mix:x.mix});return{u,len:u.length,same:c(__edm.migrate(JSON.parse(JSON.stringify(s))))===c(t)};});
ok(r.same,'a share link brings back the same track ('+r.len+' characters)');ok(r.len<4000,'share link is short enough to send');
const q=await open();await q.goto(url+'#t='+r.u.split('#t=')[1]);await q.waitForSelector('#shared:not([hidden])');const info=await q.textContent('#shared-info');
ok(info.includes('<b>Sun</b>')&&info.includes('2:19'),'opening a link asks first: '+info);
await q.click('#shared-open');await q.waitForTimeout(300);ok(await q.evaluate(()=>__edm.state.song.sections.length===7&&!location.hash&&document.querySelector('#shared').hidden),'the shared track opens and the address is tidied');
await q.evaluate(()=>{location.hash='#t=1AAAAbroken';});await q.waitForTimeout(400);ok(/damaged/.test(await q.textContent('#toast')),'a damaged link says so and changes nothing');
// --- hostile project data
r=await q.evaluate(()=>{const bad={v:2,bpm:'<img src=x onerror=boom()>',key:99,scale:'__proto__',genre:'constructor',meta:{title:{},artist:5},kit:'<i>',drumset:{kick:'"><img>',hats:1},patterns:[{bars:999,drums:{kick:'x'},bass:[99,'<b>']}],song:{sections:[{type:'drop',id:'"><img src=x onerror=boom()>',bars:1e9,pat:'<b>'},{type:'toString'}],clips:[{take:'"><script>',bar:'x'}]},mix:{kick:{vol:'loud',pan:1e9}},synth:{bass:{wave:'<x>',cutoff:NaN,preset:'"><img src=x onerror=boom()>'}},master:{vol:-5,target:'constructor'},lesson:{course:'x',done:{}}};
  window.boom=()=>{window.__boom=1;};const m=__edm.migrate(bad);__edm.applyProject({state:bad,name:'<img src=x onerror=boom()>'});return{bpm:m.bpm,scale:m.scale,secs:m.song.sections.map(x=>[x.id,x.bars,x.pat]),clips:m.song.clips.length,vol:m.mix.kick.vol,pan:m.mix.kick.pan,cut:m.synth.bass.cutoff,t:m.master.target,bars:m.patterns[0].bars};});await q.waitForTimeout(300);
ok(r.bpm===124&&r.scale==='minor'&&r.secs.length===1&&/^[\w-]+$/.test(r.secs[0][0])&&r.secs[0][1]===64&&r.clips===0&&r.t==='stream'&&r.vol>=0&&r.pan===1&&r.bars<=8&&!await q.evaluate(()=>window.__boom),'a hostile project file is cleaned: '+JSON.stringify(r));
// --- lessons
r=await p.evaluate(()=>__edm.COURSES.map(c=>c.steps.length+':'+c.steps.filter(s=>s.el&&!document.querySelector(s.el)).map(s=>s.el)));ok(r.length===5&&r.every(x=>/^\d+:$/.test(x)),'5 lessons, and every step points at something real: '+r.join(' '));
// --- release desk end to end, on a short song
await p.evaluate(()=>{const s=__edm.state;s.song.sections=[s.song.sections[1],s.song.sections[2]];s.song.sections.forEach(x=>x.bars=2);s.meta={title:'',artist:''};renderAll();});
await p.click('[data-go=release]');await p.click('#rel-go');await p.waitForSelector('#rel-out:not([hidden])',{timeout:60000});
ok(await p.$$eval('#rel-list li',e=>e.length)>=6&&/advice|ready/.test(await p.textContent('#rel-msg')),'the check lists its findings: '+(await p.textContent('#rel-msg')));
await p.fill('#rel-title','Night Bus');await p.fill('#rel-artist','Edda');ok(await p.isEnabled('#rel-wav'),'adding a name does not make the check out of date');
await p.click('#bpm-up');await p.waitForTimeout(600);ok(await p.isDisabled('#rel-wav')&&/changed/.test(await p.textContent('#rel-msg')),'changing the music asks for a new check');
await p.click('#bpm-down');await p.waitForTimeout(600);ok(await p.isEnabled('#rel-wav'),'changing it back makes the check good again');
// --- phone
for(const skin of ['dark','light','seventies','wave']){const m=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await m.goto(url);await m.click('#more summary');await m.click(`#skin [data-skin=${skin}]`);await m.click('#more summary');await m.waitForTimeout(300);await m.evaluate(()=>document.querySelector('#demo').click());const o=[];for(const v of ['song','beats','sound','mix','release']){await m.tap(`[data-go=${v}]`);await m.waitForTimeout(80);o.push(await m.evaluate(()=>document.documentElement.scrollWidth-innerWidth));await m.screenshot({path:`${__dirname}/ph-${skin}-${v}.png`});}
  ok(o.every(x=>x<=0),skin+' phone: nothing overflows '+o.join());ok(await m.evaluate(()=>document.querySelector('.masthead').offsetHeight)<=125,skin+' phone: header is two rows');}
}
ok(!errs.length,'no page errors '+errs.join(' | '));
console.log(fail?`RESULT: ${fail} FAILED`:'RESULT: ALL PASS');await b.close();process.exit(fail?1:0);
})().catch(e=>{console.log('CRASH',e.stack);process.exit(1)});
