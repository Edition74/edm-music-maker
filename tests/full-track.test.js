const {chromium}=require('playwright');const fs=require('fs');
// Full-track features: patterns, song arranger, FX, audio lane, recording in time, undo, export.
// Run: cd tests && node full-track.test.js  (needs Playwright and Chromium)
const SRC=require('path').join(__dirname,'..','src','app.html');
(async()=>{
const src=fs.readFileSync(SRC,'utf8');
fs.writeFileSync(__dirname+'/full-track-page.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>'+src+'</body></html>');
const url='file://'+__dirname+'/full-track-page.html';let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++;};
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const ctx=await b.newContext({viewport:{width:1440,height:900},permissions:['microphone']});
const p=await ctx.newPage();for(const k of ['goto','reload']){const f=p[k].bind(p);p[k]=async(...a)=>{const x=await f(...a);await p.evaluate(()=>window.__edm&&__edm.setPane('all'));return x;};}const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
// --- migration from a v10 project in localStorage
const v1={v:1,bpm:126,swing:0,drums:{kick:[1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0].map(Boolean),clap:Array(16).fill(false),chat:Array(16).fill(false),ohat:Array(16).fill(false),perc:Array(16).fill(false),vox:Array(16).fill(false)},vocal:Array(16).fill(-1),bass:[7,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1],stab:Array.from({length:8},()=>Array(16).fill(false)),lead:Array(16).fill(-1),kit:'Classic House',vox:{mode:'clip'},mix:{},synth:{},master:{},lesson:{idx:3,done:[0,1,2],level:'guided',flags:{}}};
await p.goto(url);await p.evaluate(v=>{localStorage.clear();localStorage.setItem('edm-maker-poc-v1',JSON.stringify(v));},v1);await p.reload();await p.waitForTimeout(700);
let r=await p.evaluate(()=>({v:__edm.state.v,n:__edm.state.patterns.length,kick:__edm.P().drums.kick.filter(Boolean).length,bass:__edm.P().bass[0],bpm:__edm.state.bpm,idx:__edm.state.lesson.idx,mix:Object.keys(__edm.state.mix).length}));
ok(r.v===2&&r.n===1&&r.kick===4&&r.bass===7&&r.bpm===126&&r.idx===3&&r.mix===9,'v10 save migrates to patterns: '+JSON.stringify(r));
await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(600);
ok((await p.textContent('#build-foot')).includes('16'),'version label shows 16');
// --- example: 2 patterns + radio edit
await p.evaluate(()=>document.querySelector('#demo').click());await p.waitForTimeout(300);
r=await p.evaluate(()=>({n:__edm.state.patterns.length,bars:__edm.state.patterns.map(x=>x.bars),secs:__edm.state.song.sections.map(x=>x.type+x.bars+':'+x.pat),total:__edm.songBars(),mode:__edm.state.mode}));
ok(r.n===2&&r.bars.join()==='1,2'&&r.total===72&&r.mode==='song','example builds a 72-bar song: '+r.secs.join(' '));
ok(r.secs.filter(x=>x.startsWith('drop')).every(x=>x.endsWith(':1')),'drops use pattern B automatically');
ok(await p.$$eval('#tl-secs .tsec',e=>e.length)===7,'timeline shows 7 section blocks');
// --- engine walk with a mock engine: layers and FX per section
r=await p.evaluate(()=>{
  const s=__edm.state,log=[];const e=new Proxy({},{get:(o,k)=>{if(k==='only')return '';if(k==='songFilter')return{frequency:{setValueAtTime(){}}};if(k==='songGain')return{gain:{setValueAtTime(){}}};return (...a)=>{log.push([k,k==='songAuto'?a[1]:a[0],a[3]]);}}});
  const sp=60/s.bpm/4;let calls={};
  // capture playStep layers per section start bar
  const per=[];for(let pos=0;pos<__edm.songBars()*16;pos++){const before=log.length;__edm.songStep(e,s,pos,pos*sp,sp,'song',pos===0);
    for(const [k,t] of log.slice(before)){ if(k==='playStep'){} }
  }
  const fx=log.filter(x=>['riser','roll','impact','songAuto'].includes(x[0])).map(x=>x[0]+'@'+Math.round(x[1]/sp/16));
  const ps=log.filter(x=>x[0]==='playStep');
  return {fx,ps:ps.length};
});
ok(r.ps===72*16,'every step of the song is scheduled ('+r.ps+')');
ok(JSON.stringify(r.fx)===JSON.stringify(['songAuto@0','riser@8','roll@8','impact@16','riser@40','roll@40','impact@48','songAuto@64']),'section FX land on section starts: '+r.fx.join(' '));
// layers: real engine render of a breakdown bar vs drop bar via counting kicks with spy
r=await p.evaluate(()=>{
  const s=__edm.state,oc=new OfflineAudioContext(1,44100,44100),e=new Engine(oc);e.applyMix(s,false);let kicks={};const sp=60/s.bpm/4;
  e.kick=function(){const sec=__edm.sectionAt(this._bar).sec.type;kicks[sec]=(kicks[sec]||0)+1;};
  for(let pos=0;pos<__edm.songBars()*16;pos++){e._bar=Math.floor(pos/16);__edm.songStep(e,s,pos,pos*sp,sp,'song',pos===0);}
  return kicks;});
ok(!r.breakdown&&!r.build&&r.drop===128&&r.intro===32,'kick only plays where its layer is on: '+JSON.stringify(r));
// --- live song playback from a section, then loop a section
await p.click('#tl-secs .tsec:nth-child(3)');await p.waitForTimeout(100);
ok(await p.evaluate(()=>__edm.rt.songStart)===16,'clicking the 3rd section sets play-from to bar 17');
ok(await p.isVisible('#insp .insp-head'),'inspector shows the section');
await p.click('#insp [data-a=play]');await p.waitForTimeout(1500);
r=await p.evaluate(()=>({bar:__edm.rt.cur&&__edm.rt.cur.bar,mode:__edm.rt.playMode,pos:document.querySelector('#pos-top').textContent}));
ok(r.mode==='song'&&r.bar>=16&&r.bar<=17,'plays from bar 17: '+JSON.stringify(r));
await p.click('#stop');
// loop the build (section 2: bars 9-16) - speed up tempo so it wraps quickly
await p.evaluate(()=>{__edm.state.bpm=180;});
await p.click('#tl-secs .tsec:nth-child(2)');await p.click('#insp [data-a=loop]');
let bars=new Set();for(let k=0;k<30;k++){await p.waitForTimeout(400);const c=await p.evaluate(()=>__edm.rt.cur&&__edm.rt.cur.bar);bars.add(c);}
await p.click('#stop');
ok([...bars].every(x=>x>=8&&x<16)&&bars.has(8)&&bars.has(15),'Loop this section stays inside bars 9-16: '+[...bars].sort((a,b)=>a-b).join(','));
await p.evaluate(()=>{__edm.rt.loopSec='';__edm.state.bpm=124;});
// --- inspector edits
await p.click('#tl-secs .tsec:nth-child(4)');// breakdown
await p.click('#insp [data-g=layers] [data-v=kick]');
ok(await p.evaluate(()=>__edm.state.song.sections[3].layers.kick)===true,'layer chip toggles kick in the breakdown');
await p.click('#insp [data-a=longer]');ok(await p.evaluate(()=>__edm.state.song.sections[3].bars)===12,'Length + goes 8 -> 12');
await p.click('#insp [data-g=type] [data-v=drop]');ok(await p.evaluate(()=>{const x=__edm.state.song.sections[3];return x.type==='drop'&&x.fx.impact&&x.layers.bass})===true,'changing type applies its layers and FX');
await p.click('#insp [data-a=dup]');ok(await p.evaluate(()=>__edm.state.song.sections.length)===8,'duplicate adds a section');
await p.click('#insp [data-a=del]');ok(await p.evaluate(()=>__edm.state.song.sections.length)===7,'delete removes it');
await p.selectOption('#song-add','breakdown');ok(await p.evaluate(()=>__edm.state.song.sections.length)===8,'Add section inserts a breakdown');
// --- undo/redo
await p.waitForTimeout(500);
const before=await p.evaluate(()=>__edm.state.song.sections.length);
await p.click('#undo');await p.waitForTimeout(100);
const afterUndo=await p.evaluate(()=>__edm.state.song.sections.length);
await p.click('#redo');await p.waitForTimeout(100);
ok(before===8&&afterUndo===7&&await p.evaluate(()=>__edm.state.song.sections.length)===8,'undo and redo the last section add');
await p.keyboard.press('Control+z');await p.waitForTimeout(100);ok(await p.evaluate(()=>__edm.state.song.sections.length)===7,'Ctrl+Z undoes');
// --- patterns: length, pages, grid edit on bar 2, copy bar
await p.click('#pat-chips [data-k="0"]');
await p.click('#pat-len [data-b="4"]');
r=await p.evaluate(()=>{const p=__edm.P();return {bars:p.bars,len:p.drums.kick.length,copy:p.drums.kick[48]===p.drums.kick[0]&&p.bass.length===64}});
ok(r.bars===4&&r.len===64&&r.copy,'pattern A grows to 4 bars with copies: '+JSON.stringify(r));
await p.click('#pat-page [data-p="2"]');
await p.click('#bar-link'); // v13: new bars repeat bar 1 until unlinked
await p.click('[aria-label="Kick step 2"]');
ok(await p.evaluate(()=>__edm.P().drums.kick[33]&&!__edm.P().drums.kick[1])===true,'grid edits land in the shown (unlinked) bar (bar 3, step 2)');
await p.click('#bar-copy');ok(await p.evaluate(()=>__edm.P().drums.kick[49]&&__edm.rt.page===3)===true,'Copy bar 3 to 4');
await p.click('#pat-len [data-b="1"]');ok(await p.evaluate(()=>__edm.P().drums.kick.length)===16,'shorten back to 1 bar');
await p.click('#pat-dup');ok(await p.evaluate(()=>__edm.state.patterns.length===3&&__edm.state.cur===2&&__edm.P().name==='C')===true,'Copy makes pattern C');
await p.click('#pat-del');await p.click('#pat-del');ok(await p.evaluate(()=>__edm.state.patterns.length)===2,'Delete (with confirm) removes it');
// pattern loop plays multi-bar pattern B bars in order
await p.click('#pat-chips [data-k="1"]');await p.click('#mode [data-mode=pattern]');
await p.evaluate(()=>__edm.state.bpm=180);await p.click('#play');const seen=[];for(let k=0;k<14;k++){await p.waitForTimeout(200);const c=await p.evaluate(()=>__edm.rt.cur&&__edm.rt.cur.barInPat);seen.push(c);}await p.click('#stop');
ok(seen.includes(0)&&seen.includes(1)&&await p.evaluate(()=>__edm.rt.cur.pat)===1,'Loop mode plays both bars of pattern B: '+seen.join(''));
await p.evaluate(()=>__edm.state.bpm=124);
// --- live note recording into the pattern
await p.click('#pat-chips [data-k="0"]');await p.click('[data-clear="drums"]');
await p.click('#rec-notes');await p.waitForTimeout(2600);// count-in 1 bar
let landed=0;for(let k=0;k<6;k++){await p.keyboard.press('z');await p.waitForTimeout(240);}
await p.waitForTimeout(200);landed=await p.evaluate(()=>__edm.P().drums.kick.filter(Boolean).length);
await p.click('#stop');
ok(landed>=4,'pressing Z while recording writes kicks into the pattern ('+landed+')');
ok(await p.evaluate(()=>__edm.rt.recNotes)===false,'Stop disarms recording');
// --- takes, audio lane, tempo follow
r=await p.evaluate(()=>{const sr=32000,bs=60/124*4,n=Math.round(sr*bs*2),d=new Float32Array(n);for(let i=0;i<n;i++)d[i]=Math.sin(i/10)*.5;
  const t=__edm.addTake(d,sr,'Test loop',{bars:2,bpm:124});__edm.state.mode='song';const c=__edm.addClip(t.id,8);c.times=3;
  const s=__edm.state,log=[];const oc=new OfflineAudioContext(1,44100,44100),e=new Engine(oc);e.applyMix(s,false);
  e.playTake=(tt,take,ss,off,g,max)=>log.push([Math.round(tt/(60/s.bpm/4)/16),+off.toFixed(2)]);const sp=60/s.bpm/4;
  for(let pos=0;pos<__edm.songBars()*16;pos++)__edm.songStep(e,s,pos,pos*sp,sp,'song',pos===0);
  const log2=[];e.playTake=(tt,take,ss,off)=>log2.push([Math.round(tt/sp/16),+off.toFixed(2)]);for(let pos=11*16;pos<16*16;pos++)__edm.songStep(e,s,pos,pos*sp,sp,'song',pos===11*16);
  s.bpm=140;const b1=e.takeBuffer(t,124/124),b2=e.takeBuffer(t,140/124);s.bpm=124;
  return {log,log2,ratio:b2.duration/b1.duration,id:t.id};});
ok(JSON.stringify(r.log)==='[[8,0],[10,0],[12,0]]','2-bar loop clip repeats 3 times from bar 9: '+JSON.stringify(r.log));
ok(r.log2[0]&&r.log2[0][0]===11&&Math.abs(r.log2[0][1]-60/124*4)<.01,'starting mid-clip plays from the right offset: '+JSON.stringify(r.log2));
ok(Math.abs(r.ratio-124/140)<.01,'loop takes follow tempo (shorter at 140 BPM): '+r.ratio.toFixed(3));
await p.evaluate(()=>{__edm.rt.sel={kind:'',id:''};});await p.evaluate(()=>document.querySelector('#demo')&&0);
await p.evaluate(()=>{const s=__edm.state;});await p.waitForTimeout(100);
await p.evaluate(()=>{window.dispatchEvent(new Event('resize'));});
await p.evaluate(()=>{__edm.rt.sel={kind:'clip',id:__edm.state.song.clips[0].id};});await p.click('#tl-secs .tsec:nth-child(1)');
ok(await p.$$eval('#tl-audio .tclip',e=>e.length)===1,'clip appears on the audio lane');
// drag clip 4 bars right
const box=await p.$('#tl-audio .tclip').then(e=>e.boundingBox());const ppb=await p.evaluate(()=>__edm.rt.ppb);
await p.mouse.move(box.x+10,box.y+10);await p.mouse.down();await p.mouse.move(box.x+10+ppb*4,box.y+12,{steps:5});await p.mouse.up();
ok(await p.evaluate(()=>__edm.state.song.clips[0].bar)===12,'dragging the clip moves it by whole bars');
ok(await p.isVisible('#insp [data-a=cmore]'),'clip inspector shows Repeat');
// --- takes persist in IndexedDB across reload
await p.waitForTimeout(800);await p.reload();await p.waitForTimeout(1200);
ok(await p.evaluate(id=>__edm.TAKES.has(id),r.id),'takes survive a reload (IndexedDB)');
ok(await p.$$eval('#takes li',e=>e.length)>=1,'Your takes list shows them');
// --- export
await p.click('#song-export');await p.waitForTimeout(200);
let t0=Date.now();await p.click('[data-x="loop-wav"]');await p.waitForFunction(()=>/Ready/.test(document.querySelector('#exp-msg').textContent),null,{timeout:60000});
ok(true,'loop WAV export ('+(Date.now()-t0)+' ms): '+await p.textContent('#exp-msg'));
t0=Date.now();await p.click('[data-x="song-wav"]');await p.waitForFunction(()=>/Ready|did not/.test(document.querySelector('#exp-msg').textContent),null,{timeout:180000});
const em=await p.textContent('#exp-msg');const exp=await p.evaluate(()=>{const s=__edm.songBars()*60/124*4;return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')});ok(em.includes('Ready: '+exp)&&(Date.now()-t0)<30000,'whole song WAV export ('+(Date.now()-t0)+' ms): '+em);
r=await p.evaluate(async()=>{const buf=await __edm.renderOffline('song');const w=new Uint8Array(__edm.wav(buf));const d=buf.getChannelData(0),sr=buf.sampleRate,bar=60/124*4;
  const rms=(a,b)=>{let s=0,n=0;for(let i=Math.floor(a*sr);i<b*sr;i+=7){s+=d[i]*d[i];n++;}return Math.sqrt(s/n)};
  const xs=__edm.state.song.sections;let st=0;const pos={};for(const x of xs){pos[x.type]=pos[x.type]||[];pos[x.type].push([st,x.bars]);st+=x.bars;}const [os,ob]=pos.outro[0],[ds]=pos.drop[0];
  return {hdr:String.fromCharCode(...w.slice(0,4))+String.fromCharCode(...w.slice(8,12)),outroStart:rms(.05+bar*os,.05+bar*(os+1)),drop:rms(.05+bar*(ds+1),.05+bar*(ds+3)),outroEnd:rms(.05+bar*(os+ob-.5),.05+bar*(os+ob)),dur:buf.duration};});
ok(r.hdr==='RIFFWAVE','WAV header is valid');
ok(r.outroEnd<r.outroStart*.15&&r.drop>r.outroEnd*5,'the outro fades out to near silence: '+JSON.stringify(r));
const mid=await p.evaluate(()=>Array.from(__edm.midi().slice(0,14)));
const mnotes=await p.evaluate(()=>{const m=__edm.midi();let n=0;for(let i=0;i<m.length-2;i++)if((m[i]&0xF0)===0x90&&m[i+2]>0&&m[i+1]<128)n++;return n;});
ok(String.fromCharCode(...mid.slice(0,4))==='MThd'&&mid[9]===1&&mid[11]===5&&mnotes>300,'MIDI file has 5 tracks and '+mnotes+' notes');
await p.click('#exp-close');
// --- in-time loop recording with the fake mic (pattern mode)
await p.click('#mode [data-mode=pattern]');
await p.evaluate(()=>{document.querySelector('#voice').scrollIntoView()});
await p.selectOption('#rec-len','1');
const nT=await p.evaluate(()=>__edm.TAKES.size);
await p.click('#rec');await p.waitForTimeout(800);const lbl=await p.textContent('#rec span');
await p.waitForTimeout(4200);
r=await p.evaluate(()=>({n:__edm.TAKES.size,bars:__edm.SAMPLE.bars,sec:__edm.SAMPLE.data&&__edm.SAMPLE.data.length/__edm.SAMPLE.rate,clip:__edm.state.vox.clipOn,msg:document.querySelector('#vox-msg').textContent,rec:document.querySelector('#rec span').textContent}));
ok(/Get ready/.test(lbl),'count-in shows Get ready ('+lbl+')');
ok(r.n===nT+1&&r.bars===1&&Math.abs(r.sec-60/124*4)<.02&&r.clip,'1-bar loop recorded exactly one bar long and put on the Vocal track: '+JSON.stringify(r));
// --- in song mode a free take with play-along lands on the audio lane at play-from
await p.selectOption('#rec-len','free');await p.click('#mode [data-mode=song]');
await p.evaluate(()=>{__edm.rt.songStart=16;});const nc=await p.evaluate(()=>__edm.state.song.clips.length);
await p.click('#rec');await p.waitForTimeout(4500);await p.click('#rec');await p.waitForTimeout(1200);
r=await p.evaluate(()=>({clips:__edm.state.song.clips.length,last:__edm.state.song.clips.slice(-1)[0],msg:document.querySelector('#vox-msg').textContent}));
ok(r.clips===nc+1&&r.last.bar===16,'song-mode take lands at bar 17: '+r.msg);
// phone
console.log('errors',JSON.stringify(errs));if(errs.length)fail++;
await p.screenshot({path:__dirname+'/desk.png'});
for(const skin of ['dark','light','seventies','wave']){
 const ph=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});ph.on('pageerror',e=>errs.push('ph '+e.message));
 await ph.goto(url);await ph.evaluate(s=>{localStorage.clear();localStorage.setItem('edm-maker-theme',s)},skin);await ph.reload();await ph.waitForTimeout(500);
 await ph.evaluate(()=>document.querySelector('#demo').click());await ph.tap('[data-go=song]');await ph.waitForTimeout(300);await ph.tap('#tl-secs .tsec:nth-child(3)');await ph.waitForTimeout(200);
 ok(await ph.evaluate(()=>document.documentElement.scrollWidth-innerWidth)===0,skin+' phone: Song pane has no page overflow');
 await ph.screenshot({path:__dirname+`/ph-song-${skin}.png`,fullPage:true});
 await ph.tap('[data-go=beats]');await ph.waitForTimeout(200);ok(await ph.evaluate(()=>document.documentElement.scrollWidth-innerWidth)===0,skin+' phone: Beats pane no overflow');
 await ph.screenshot({path:__dirname+`/ph-beats-${skin}.png`});
 await ph.tap('[data-go=sound]');await ph.waitForTimeout(200);ok(await ph.evaluate(()=>document.documentElement.scrollWidth-innerWidth)===0,skin+' phone: Sound pane no overflow');
 await ph.close();}
console.log('errors',JSON.stringify(errs));console.log(fail?`RESULT: ${fail} FAILED`:'RESULT: ALL PASS');await b.close();})();
