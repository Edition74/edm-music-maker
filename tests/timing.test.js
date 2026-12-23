const {chromium}=require('playwright');const fs=require('fs');
// Version 13: steady timing across bars, linked bars, Follow, and gap-free loop export.
// Run: cd tests && node timing.test.js  (needs Playwright and Chromium)
const SRC=require('path').join(__dirname,'..','src','app.html');
(async()=>{
const src=fs.readFileSync(SRC,'utf8');
fs.writeFileSync(__dirname+'/timing-page.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>'+src+'</body></html>');
const url='file://'+__dirname+'/timing-page.html';let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++;};
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();for(const k of ['goto','reload']){const f=p[k].bind(p);p[k]=async(...a)=>{const x=await f(...a);await p.evaluate(()=>window.__edm&&__edm.setPane('all'));return x;};}const errs=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
await p.goto(url);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(600);
ok((await p.textContent('#build-foot')).includes('19'),'version label shows 19');
// A fresh empty pattern made 4 bars long, then a beat drawn in bar 1 only (what a beginner does)
await p.evaluate(()=>{document.querySelector('#pat-chips [data-k=new]').click();});
await p.click('#pat-len [data-b="4"]');await p.waitForTimeout(100);
const kickRow=await p.$$('#drum-grid .grid:nth-child(1) .cell'),hatRow=await p.$$('#drum-grid .grid:nth-child(3) .cell');
for(const i of [0,4,8,12])await kickRow[i].click();for(const i of [2,6,10,14])await hatRow[i].click();
let r=await p.evaluate(()=>{const q=__edm.P();return{bars:q.bars,kicks:q.drums.kick.map((v,i)=>v?i:-1).filter(i=>i>=0),link:q.link}});
ok(r.bars===4&&r.kicks.join()==='0,4,8,12,16,20,24,28,32,36,40,44,48,52,56,60','beat drawn in bar 1 plays in all 4 bars: '+r.kicks.join());
ok(await p.$$eval('#pat-page button.linked',e=>e.length)===3,'bars 2-4 show as repeating bar 1');
// Playback timing: log every kick the scheduler books
await p.evaluate(()=>{window.__log=[];const k=Engine.prototype.kick;Engine.prototype.kick=function(t){if(this.ctx===__edm.rt.ctx)__log.push([t,this.ctx.currentTime]);return k.call(this,t);};__edm.state.bpm=124;__edm.state.swing=0;});
const beat=60/124;
const run=async(ms,during)=>{await p.evaluate(()=>{__log.length=0;});await p.click('#play');const t0=Date.now();while(Date.now()-t0<ms){if(during)await during();else await p.waitForTimeout(200);}
  const s=await p.evaluate(()=>({log:__log.slice(),clock:__edm.rt.clock&&__edm.rt.clock.kind,stalls:__edm.rt.stalls,pageSeen:__edm.rt.page}));await p.click('#stop');await p.waitForTimeout(150);
  const L=s.log,d=[];for(let i=1;i<L.length;i++)d.push(L[i][0]-L[i-1][0]);const off=L.map(x=>((x[0]-L[0][0])/beat)%1).map(f=>Math.min(f,1-f)*beat);
  return {n:L.length,dmin:Math.min(...d),dmax:Math.max(...d),late:L.filter(x=>x[0]<x[1]).length,offGrid:Math.max(...off),clock:s.clock,stalls:s.stalls,d};};
r=await run(9000);
ok(r.clock==='worker','scheduler wakes from a Web Worker clock');
ok(r.n>=16&&Math.abs(r.dmin-beat)<.001&&Math.abs(r.dmax-beat)<.001,`kicks evenly spaced across bar lines (${r.n} kicks, ${r.dmin.toFixed(4)}-${r.dmax.toFixed(4)} s, beat ${beat.toFixed(4)})`);
ok(r.late===0,'no kick booked late');
// Slow machine: CPU 6x slower and the user editing while it plays
const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});
r=await run(8000,async()=>{await p.evaluate(()=>document.querySelector('#drum-grid .grid:nth-child(5) .cell').click());await p.waitForTimeout(120);});
await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
ok(r.dmin>beat-.001&&r.offGrid<.001,`6x slower CPU while editing: every kick on the grid, none bunched up (late ${r.late}, min gap ${r.dmin.toFixed(4)})`);
// A frozen page (400 ms busy) mid-playback: missed hits are skipped, the beat comes back in time, no burst
r=await run(5000,async()=>{await p.waitForTimeout(1800);await p.evaluate(()=>{const t=performance.now();while(performance.now()-t<700){}});await p.waitForTimeout(2500);});
ok(r.dmin>beat-.001&&r.offGrid<.001,`after a 700 ms freeze the beat comes back on the grid with no burst (stalls ${r.stalls}, min gap ${r.dmin.toFixed(4)}, max ${r.dmax.toFixed(4)})`);
// Follow: the grid shows each bar as it plays
await p.evaluate(()=>{__edm.rt.follow=true;__edm.state.bpm=180;});const seen=new Set();await p.click('#play');
for(let k=0;k<16;k++){await p.waitForTimeout(350);seen.add(await p.evaluate(()=>__edm.rt.page));}
await p.click('#stop');ok(seen.size>=3,'Follow pages through the bars while playing: '+[...seen].join(','));
await p.evaluate(()=>{__edm.state.bpm=124;});
// Taps made while it played went into bar 1 and every linked bar, so the bars are still linked
r=await p.evaluate(()=>{const q=__edm.P();return{l:linkedBars(q).join(),perc:[0,1,2,3].map(b=>q.drums.perc.slice(b*16,b*16+16).join()).every((x,_,a)=>x===a[0])}});
ok(r.l==='1,2,3'&&r.perc,'edits made while Follow paged through the bars kept every bar in step');
await p.click('#pat-page [data-p="2"]');await p.waitForTimeout(80);
ok((await p.textContent('#bar-link')).includes('repeats bar 1'),'bar 3 says it repeats bar 1');
await (await p.$$('#drum-grid .grid:nth-child(2) .cell'))[12].click();
r=await p.evaluate(()=>{const q=__edm.P();return{c:[0,1,2,3].map(b=>q.drums.clap[b*16+12]),linked:linkedBars(q).join()}});
ok(r.c.every(Boolean)&&r.linked==='1,2,3','a tap in linked bar 3 lands in every bar');
await p.click('#bar-link');
ok((await p.textContent('#bar-link'))==='Repeat bar 1'&&await p.evaluate(()=>linkedBars(__edm.P()).join())==='1,3','unlinking bar 3 makes it its own bar');
await (await p.$$('#drum-grid .grid:nth-child(2) .cell'))[12].click();
ok(await p.evaluate(()=>{const q=__edm.P();return !q.drums.clap[44]&&q.drums.clap[12]}),'after unlinking, a tap changes only bar 3');
await p.click('#pat-page [data-p="0"]');await (await p.$$('#drum-grid .grid:nth-child(1) .cell'))[15].click();
r=await p.evaluate(()=>{const q=__edm.P();return{b2:q.drums.kick[31],b3:q.drums.kick[47],b4:q.drums.kick[63]}});
ok(r.b2&&!r.b3&&r.b4,'a change to bar 1 reaches linked bars 2 and 4, not bar 3');
await p.waitForTimeout(600);await p.click('#pat-page [data-p="2"]');await p.click('#bar-link');await p.waitForTimeout(600);
r=await p.evaluate(()=>{const q=__edm.P();return{l:linkedBars(q).join(),same:barSame(q,2,0)}});
ok(r.l==='1,2,3'&&r.same,'"Repeat bar 1" links bar 3 again');
await p.keyboard.press('Control+z');await p.waitForTimeout(100);
ok(await p.evaluate(()=>!__edm.P().drums.clap[44]&&linkedBars(__edm.P()).join()==='1,3'),'undo brings bar 3 back as its own bar');
// Live recording into a linked bar lands in bar 1 (so every repeat gets it)
r=await p.evaluate(()=>{const q=__edm.P();q.link=[false,true,true,true];copyBar(q,0,1);copyBar(q,0,2);copyBar(q,0,3);writeHit(q,16*2+7,{tg:'drum',id:'perc'});return [0,1,2,3].map(b=>q.drums.perc[b*16+7]);});
ok(r.every(Boolean),'a hit recorded in linked bar 3 reaches every bar: '+r.join());
// Older saves: a 4-bar pattern with only bar 1 filled gets its empty bars filled and linked
r=await p.evaluate(()=>{const q=newPattern(1);[0,4,8,12].forEach(i=>q.drums.kick[i]=true);q.drums.kick.push(...Array(48).fill(false));q.bars=4;delete q.link;
  for(const k of ['clap','chat','ohat','perc'])q.drums[k]=Array(64).fill(false);q.bass=Array(64).fill(-1);q.lead=Array(64).fill(-1);q.vocal=Array(64).fill(-1);q.stab=q.stab.map(()=>Array(64).fill(false));
  const n=normPattern(q,0);return{k:n.drums.kick.filter(Boolean).length,l:linkedBars(n).join()}});
ok(r.k===16&&r.l==='1,2,3','old project: empty bars 2-4 now repeat bar 1 ('+r.k+' kicks)');
const demo=await p.evaluate(()=>{document.querySelector('#demo').click();const B=__edm.state.patterns[1];return{l:linkedBars(B).length,lead2:B.lead.slice(16).filter(v=>v>=0).length}});
ok(demo.l===0&&demo.lead2===6,'example pattern B keeps its own second bar');
// Gap-free loop export: exactly N bars long, kicks evenly spaced, the first hit at sample 0
await p.evaluate(()=>{const s=__edm.state;s.cur=0;const q=__edm.P();q.bars=1;for(const k in q.drums)q.drums[k]=q.drums[k].slice(0,16).map(()=>false);q.bass=q.bass.slice(0,16).fill(-1);q.lead=q.lead.slice(0,16).fill(-1);q.vocal=q.vocal.slice(0,16).fill(-1);q.stab=q.stab.map(x=>x.slice(0,16).fill(false));[0,4,8,12].forEach(i=>q.drums.kick[i]=true);normPattern(q,0);q.bars=2;normPattern(q,0);s.mix.kick.rev=.6;s.swing=0;});
r=await p.evaluate(async()=>{const s=__edm.state,buf=await __edm.renderOffline('pattern',8),d=buf.getChannelData(0),sr=buf.sampleRate,sec=8*60/s.bpm*4,bt=60/s.bpm;
  // For each beat, find where the kick starts: the first sample above half the loudest sample near that beat.
  const errs=[];for(let k=0;k<32;k++){const c=Math.round(k*bt*sr),a=Math.max(0,c-Math.round(.03*sr)),z=Math.min(d.length,c+Math.round(.03*sr));let pk=0;for(let i=a;i<z;i++)pk=Math.max(pk,Math.abs(d[i]));let at=a;for(let i=a;i<z;i++)if(Math.abs(d[i])>pk*.5){at=i;break;}errs.push((at-c)/sr);}
  const rms=(a,b)=>{let e=0;for(let i=a;i<b;i++)e+=d[i]*d[i];return Math.sqrt(e/(b-a));};
  return{len:buf.length,want:Math.round(sec*sr),worst:Math.max(...errs)-Math.min(...errs),first:errs[0],end:rms(d.length-2205,d.length)};});
ok(r.len===r.want,`loop WAV is exactly 8 bars long (${r.len} samples)`);
ok(r.worst<.0005&&r.first>=0&&r.first<.01,`loop WAV: all 32 kicks evenly spaced, the first right at the start (spread ${(r.worst*1000).toFixed(2)} ms, first at ${(r.first*1000).toFixed(1)} ms)`);
ok(r.end>.001,'loop WAV tail is folded in, so the reverb carries over the loop point (rms '+r.end.toFixed(4)+')');
ok(errs.length===0,'no page errors '+JSON.stringify(errs));
console.log(fail?`RESULT: ${fail} FAILED`:'RESULT: ALL PASS');await b.close();process.exit(fail?1:0);
})();
