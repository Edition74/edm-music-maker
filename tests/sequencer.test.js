const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
// Version 15: the sequencer as the centre of the app, the tutor off by default, painting, velocity, repeat, chance,
// fills, shifts, mute and solo per row, shortcuts, and old projects.
// Run: cd tests && node sequencer.test.js  (needs Playwright and Chromium)
const src=fs.readFileSync(path.join(__dirname,'..','src','app.html'),'utf8');
fs.writeFileSync(__dirname+'/sequencer-page.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style></head><body>'+src+'</body></html>');
const url='file://'+__dirname+'/sequencer-page.html';let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++;};
(async()=>{
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const errs=[];
const open=async o=>{const c=await b.newContext(o);const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);await p.waitForTimeout(400);return p;};
const cell=(t,i)=>`.rack [data-track=${t}] .cell[data-i="${i}"]`;const vis=(p,q)=>p.evaluate(q=>{const e=document.querySelector(q);return !!e&&e.offsetHeight>0;},q);
let r;const p=await open({viewport:{width:1440,height:900}});
// --- layout
ok(!await vis(p,'#rail')&&!await vis(p,'#dock')&&!await p.$('.target,.focus-pulse'),'the tutor is off on first launch: no panel, no pop-up, no highlights');
r=await p.evaluate(()=>{const x=document.querySelector('#rack').getBoundingClientRect();return{rows:document.querySelectorAll('.rack [data-track]').length,top:x.top,bottom:x.bottom};});
ok(r.rows===9&&r.bottom<=900&&r.top<300,`all 9 tracks fit on a 1440x900 screen (${Math.round(r.top)} to ${Math.round(r.bottom)})`);
for(const v of ['song','sound','mix']){await p.click(`[data-go=${v}]`);ok(await vis(p,'#rack')&&await p.evaluate(()=>document.querySelector('#rack').getBoundingClientRect().top<300),`the sequencer stays on top in ${v}`);}
await p.click('#seq-fold');ok(!await vis(p,'#rack'),'it can be folded away');await p.click('#seq-fold');
await p.click('[data-go=release]');ok(!await vis(p,'#rack'),'Release has the page to itself');await p.click('[data-go=beats]');
// --- steps, painting
await p.click(cell('kick',0));ok(await p.evaluate(()=>__edm.P().drums.kick[0]),'a click sets a step');ok(!await vis(p,'#seq-empty'),'the starter row goes once there is a beat');
const drag=async(a,z,o={})=>{const A=await (await p.$(a)).boundingBox(),Z=await (await p.$(z)).boundingBox();await p.mouse.move(A.x+A.width/2,A.y+A.height/2);await p.mouse.down();await p.mouse.move(Z.x+Z.width/2,Z.y+Z.height/2,{steps:o.steps||3});await p.mouse.up();await p.waitForTimeout(30);};
await drag(cell('chat',0),cell('chat',7));r=await p.evaluate(()=>__edm.P().drums.chat.map(Number).join(''));ok(r==='1111111100000000','dragging paints a run of steps, even a fast drag ('+r+')');
await p.waitForTimeout(500);await p.click('#undo');ok(await p.evaluate(()=>!__edm.P().drums.chat.some(Boolean)),'one undo takes back the whole stroke');await p.click('#redo');
await drag(cell('chat',7),cell('chat',4));r=await p.evaluate(()=>__edm.P().drums.chat.map(Number).join(''));ok(r==='1111000000000000','dragging from a lit step rubs out ('+r+')');
// --- velocity, repeat, chance
await p.click('[data-tool=rep]');await p.click(cell('chat',3));await p.click(cell('chat',3));await p.click('[data-tool=odds]');await p.click(cell('chat',2));await p.click(cell('chat',2));
r=await p.evaluate(()=>[__edm.P().rep.chat[3],__edm.P().odds.chat[2],document.querySelector('.rack [data-track=chat] .cell[data-i="3"]').getAttribute('aria-label')]);ok(r[0]===2&&r[1]===2&&/3 hits/.test(r[2]),'Repeat and Chance set the step and say so: '+r.join(', '));
await p.click('[data-tool=acc]');await drag(cell('chat',0),cell('chat',3));ok(await p.evaluate(()=>__edm.P().acc.chat.slice(0,4).join()==='1,1,1,1'),'velocity can be painted along a row');await p.click('[data-tool=acc]');
await p.click(cell('chat',3));await p.click(cell('chat',3));ok(await p.evaluate(()=>__edm.P().rep.chat[3]===0&&__edm.P().acc.chat[3]===0),'clearing a step clears its extras');
// --- melodic rows
await p.click(cell('bass',2));ok(await p.evaluate(()=>__edm.P().bass[2]===7)&&await vis(p,'#bass-grid')&&!await vis(p,'#stab-grid'),'a bass step starts on the key note and opens only the bass roll');
await p.evaluate(()=>{__edm.P().bass[2]=3;});await p.click(cell('bass',6));ok(await p.evaluate(()=>__edm.P().bass[6]===3),'the next step repeats the last note');
await p.click(cell('stab',2));ok(await p.evaluate(()=>[7,5,3].every(r=>__edm.P().stab[r][2])),'a chords step starts with the home chord');await p.click(cell('stab',2));ok(await p.evaluate(()=>!__edm.P().stab.some(q=>q[2])),'and a second click takes it away');
// --- fills, shift
await p.click('.rack [data-track=perc] .rn');await p.click('#trackbar [data-f="4"]');await p.click('#trackbar [data-a=right]');r=await p.evaluate(()=>__edm.P().drums.perc.map(Number).join(''));ok(r==='0100010001000100','fill every 4, then shift one later ('+r+')');
await p.click('#trackbar [data-a=clear]');ok(await p.evaluate(()=>!__edm.P().drums.perc.some(Boolean)),'Clear row empties it');
// --- mute and solo agree with the mixer
const ms=()=>p.evaluate(()=>({m:__edm.state.mix.hats.mute,s:__edm.state.mix.hats.solo,l:JSON.stringify(__edm.state.lanes)}));
const mb=(t,k)=>p.click(`.rack [data-track=${t}] .${k}`);
await mb('chat','m');r=await ms();ok(!r.m&&r.l.includes('chat'),'muting closed hat leaves the other hats on');await mb('ohat','m');await mb('perc','m');r=await ms();ok(r.m&&r.l==='{"mute":[],"solo":[]}','muting all three is the same as muting Hats in the mixer');
await mb('chat','m');r=await ms();ok(!r.m&&JSON.parse(r.l).mute.join()==='ohat,perc','unmuting one brings back only that one');await mb('ohat','m');await mb('perc','m');
await mb('ohat','s');r=await ms();ok(r.s&&JSON.parse(r.l).solo.join()==='ohat','solo works on one hat row');ok(await p.evaluate(()=>document.querySelector('.rack [data-track=kick]').classList.contains('quiet')),'silent rows are dimmed');await mb('ohat','s');r=await ms();ok(!r.s,'and turns off cleanly');
// --- keys
await p.keyboard.press('6');ok(await p.evaluate(()=>__edm.rt.track==='bass'&&__edm.rt.kbTarget==='bass'),'6 picks the bass track, and the keyboard follows');await p.keyboard.press('m');ok(await p.evaluate(()=>__edm.state.mix.bass.mute),'M mutes it');await p.keyboard.press('m');
await p.focus(cell('kick',0));await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');ok(await p.evaluate(()=>__edm.P().drums.kick[1]),'arrow keys and Enter work the grid');
// --- sound: repeats and chance are audible, and exports match
r=await p.evaluate(async()=>{
  const s=__edm.state,fresh=()=>{const P=__edm.P();for(const k in P.drums)P.drums[k].fill(false);P.bass.fill(-1);P.lead.fill(-1);P.stab.forEach(q=>q.fill(false));for(const x of ['acc','rep','odds'])for(const l in P[x])P[x][l].fill(0);return P;};
  const hits=async(bars)=>{const buf=await __edm.renderOffline('pattern',bars),d=buf.getChannelData(0),w=Math.round(buf.sampleRate*.004);let n=0,prev=0,hold=0;for(let i=0;i+w<d.length;i+=w){let e=0;for(let j=0;j<w;j++)e+=d[i+j]*d[i+j];e=Math.sqrt(e/w);if(hold>0)hold--;else if(e>.004&&e>prev*2.2){n++;hold=4;}prev=e;}return n;};
  for(const c in s.mix){s.mix[c].rev=0;s.mix[c].dly=0;s.mix[c].mute=s.mix[c].solo=false;}
  s.drumset.perc='Woodblock';const bpm=s.bpm;s.bpm=60; // a short sound and a slow tempo, so each hit can be told apart
  let P=fresh();P.drums.perc[0]=true;const one=await hits(1);P.rep.perc[0]=3;const four=await hits(1);
  P=fresh();P.drums.perc[0]=true;P.odds.perc[0]=2;const exp=Array.from({length:16},(_,b)=>__edm.stepPlays(P,'perc',0,b*16)).filter(Boolean).length,got=await hits(16);s.bpm=bpm;
  const midi=[...__edm.buildMidi()].length;const rate=[1,2,3].map(v=>{P.odds.perc[0]=v;let n=0;for(let i=0;i<4000;i++)n+=__edm.stepPlays(P,'perc',0,i);return n/4000;});
  return{one,four,exp,got,midi,rate};});
ok(r.one===1&&r.four===4,`Repeat x4 sounds as 4 hits (${r.one}, ${r.four})`);ok(r.exp===r.got&&r.exp>3&&r.exp<13,`50% chance over 16 bars: ${r.got} hits in the export, ${r.exp} expected`);
ok(r.rate.every((x,i)=>Math.abs(x-[.75,.5,.25][i])<.03),'chance settings average out right: '+r.rate.map(x=>x.toFixed(3)).join(' '));
r=await p.evaluate(()=>{const P=__edm.P(),n=()=>{const u=[...__edm.buildMidi()];let c=0;for(let i=0;i<u.length-2;i++)if(u[i]===0x99&&u[i+1]===63)c++;return c;};P.odds.perc[0]=0;P.rep.perc[0]=0;const a=n();P.rep.perc[0]=2;return[a,n()];});ok(r[0]===1&&r[1]===3,'MIDI export carries repeats ('+r.join()+')');
// --- saving
await p.evaluate(()=>{__edm.P().odds.perc[0]=1;__edm.state.lanes.mute=['ohat'];document.querySelector('#bpm-up').click();});await p.waitForTimeout(500);await p.reload();await p.waitForTimeout(400);
ok(await p.evaluate(()=>__edm.P().rep.perc[0]===2&&__edm.P().odds.perc[0]===1&&__edm.state.lanes.mute[0]==='ohat'),'repeat, chance and row mutes survive a reload');
r=await p.evaluate(async()=>{const u=await __edm.shareUrl(),q=await __edm.readShare(u.split('#t=')[1]);return[q.patterns[0].rep.perc[0],q.patterns[0].odds.perc[0]];});ok(r.join()==='2,1','and travel in a share link');
// --- tutor
await p.evaluate(()=>{const P=__edm.P();[0,4,8,12].forEach(i=>P.drums.kick[i]=true);});await p.click('#tutor');ok(await vis(p,'#lesson-card')&&await vis(p,'#rack'),'the Tutor button brings the lessons in beside the sequencer');
await p.click('#play');await p.waitForTimeout(300);await p.click('#stop');ok(await p.evaluate(()=>__edm.state.lesson.idx>=2),'work done before counts');
await p.reload();await p.waitForTimeout(300);ok(await vis(p,'#lesson-card'),'the choice is remembered');await p.click('#tutor-close');ok(!await vis(p,'#rail')&&!await p.$('.focus-pulse'),'Close puts it away again');
// --- the vocal row follows the take and the tempo
r=await p.evaluate(()=>{const n=()=>document.querySelectorAll('.rack [data-track=vocal] .cell.on').length,d=new Float32Array(44100);for(let i=0;i<d.length;i++)d[i]=Math.sin(i*.05)*.5;__edm.setSample(d,44100,'Take one');if(!__edm.state.vox.clipOn)document.querySelector('#clip-toggle').click();const i=document.querySelector('#bpm'),set=v=>{i.value=v;i.dispatchEvent(new Event('change'));return n();};return[set(120),set(60)];});ok(r.join()==='8,4','a one second take covers 8 steps at 120 BPM and 4 at 60 ('+r+')');
// --- song sections open their pattern
await p.evaluate(()=>document.querySelector('#demo').click());await p.click('#tl-secs .tsec:nth-child(3)');ok(await p.evaluate(()=>__edm.state.cur===1),'clicking a drop shows its pattern in the sequencer');
// --- hostile or old data
r=await p.evaluate(()=>{const s=JSON.parse(JSON.stringify(__edm.state));delete s.lanes;for(const q of s.patterns){delete q.rep;q.odds={kick:['<b>',9,-1,2]};}localStorage.setItem('edm-maker-poc-v1',JSON.stringify(s));return 1;});
const q=await p.context().newPage();q.on('pageerror',e=>errs.push(e.message));await q.goto(url);await q.waitForTimeout(400);r=await q.evaluate(()=>[__edm.P().rep.kick.length,__edm.P().odds.kick.slice(0,4).join(),JSON.stringify(__edm.state.lanes)]);ok(r[0]>=16&&r[1]==='0,0,0,2'&&r[2]==='{"mute":[],"solo":[]}','a version 14 project opens, and bad values are dropped');
// --- phone
const m=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
r=await m.evaluate(()=>{const x=document.querySelector('#rack').getBoundingClientRect();return[x.top,x.bottom,document.documentElement.scrollWidth-innerWidth,document.querySelector('.rack .cell').getBoundingClientRect().width];});ok(r[0]<400&&r[1]<=844&&r[2]<=0,`phone opens on the sequencer with every track on screen (${r.map(Math.round).join(', ')})`);
ok(await m.evaluate(()=>[...document.querySelectorAll('.panes button')].filter(x=>x.offsetWidth).length)===5,'no Learn tab until the tutor is on');await m.tap(cell('kick',0));ok(await m.evaluate(()=>__edm.P().drums.kick[0]),'tapping a step works');
{const c=await m.context().newCDPSession(m),A=await (await m.$(cell('chat',0))).boundingBox(),Z=await (await m.$(cell('chat',5))).boundingBox(),y=A.y+A.height/2;await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:A.x+9,y}]});for(let i=1;i<=8;i++){await m.waitForTimeout(30);await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:A.x+9+(Z.x-A.x)*i/8,y}]});}await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await m.waitForTimeout(800);r=await m.evaluate(()=>__edm.P().drums.chat.map(Number).join(''));ok(r==='1111110000000000','painting works with a finger ('+r+')');}
await m.tap('#tutor');await m.waitForTimeout(400);ok(await vis(m,'#dock')&&await m.evaluate(()=>!!document.querySelector('[data-go=learn]').offsetWidth),'tutor on a phone: Learn tab and step card appear');
ok(!errs.length,'no page errors '+errs.join(' | '));
console.log(fail?`RESULT: ${fail} FAILED`:'RESULT: ALL PASS');await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
