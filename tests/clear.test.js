// Version 20: the Clear menu empties one song section, or part of it, and nothing else.
// Run: cd tests && node clear.test.js  (needs Playwright and Chromium; build docs/ first)
const {chromium}=require('playwright'),path=require('path');
const url='file://'+path.join(__dirname,'..','docs','index.html');let fail=0;const ok=(c,m)=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+m)};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const errs=[];
const open=async o=>{const c=await b.newContext(o),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);await p.waitForTimeout(400);return p};
const song=p=>p.evaluate(()=>{document.querySelector('#demo').click();const d=new Float32Array(44100*6);for(let i=0;i<d.length;i++)d[i]=Math.sin(i*.05)*.5;const t=__edm.addTake(d,44100,'My vocal',{});__edm.addClip(t.id,2);__edm.state.vox.clipOn=false;__edm.setPane('beats');__edm.history().commit()});
const pick=(p,n)=>p.click(`#sec-pick button:nth-child(${n+1})`),snap=async p=>JSON.stringify([await heard(p),await p.evaluate(()=>[__edm.state.song,__edm.state.vox.clipOn,__edm.state.patterns.length])]);
const clear=async(p,v)=>{await p.click('#clear-more summary');await p.click(`#clear-menu [data-v=${v}]`)};
// What each section plays: its steps, parts, effects and pattern length.
const heard=p=>p.evaluate(()=>__edm.state.song.sections.map(x=>{const q=JSON.parse(JSON.stringify(__edm.state.patterns[x.pat]));delete q.name;delete q.link;return JSON.stringify([q,x.layers,x.fx,x.bars])}));
const lit=p=>p.evaluate(()=>document.querySelectorAll('.rack .cell.on').length),toast=p=>p.textContent('#toast');
const peak=(p,k)=>p.evaluate(async k=>{const s=__edm.state.song.sections,st=s.slice(0,k).reduce((a,x)=>a+x.bars,0),bar=240/__edm.state.bpm,b=await __edm.renderOffline('song',0,{}),d=b.getChannelData(0);let q=0;for(let i=Math.floor((st+.5)*bar*b.sampleRate);i<(st+s[k].bars-.1)*bar*b.sampleRate;i+=5)q=Math.max(q,Math.abs(d[i]));return q},k);
let p=await open({viewport:{width:1440,height:900}});await song(p);
// --- the whole section
await pick(p,1);let was=await heard(p),full=await snap(p);const loud=await peak(p,0);await clear(p,'all');let now=await heard(p);
ok(await lit(p)===0&&await p.evaluate(()=>!document.querySelector('#sec-lanes [data-clip],#sec-lanes .fxb')&&!__edm.state.song.clips.length),'clearing the Intro empties its steps, recording and effects');
ok(was.slice(1).join()===now.slice(1).join()&&now[0]!==was[0],'every other section still plays exactly what it did');
ok(await p.evaluate(()=>document.querySelector('#sec-pick button:nth-child(2)').getAttribute('aria-pressed')==='true'&&!document.querySelector('#clear-more').open),'the Intro stays on screen and the menu closes');
ok(/own pattern C/.test(await toast(p)),'it says the section got its own pattern: '+await toast(p));
const quiet=await peak(p,0);ok(loud>.05&&quiet<.001,`the Intro is silent (${loud.toFixed(2)} before, ${quiet.toFixed(4)} after)`);
await p.click('#undo');ok(await snap(p)===full,'one undo brings all of it back');
// --- one part
await pick(p,2);was=await heard(p);await clear(p,'drums');now=await heard(p);
ok(await p.evaluate(()=>{const s=__edm.state,q=s.patterns[s.song.sections[1].pat];return !Object.values(q.drums).flat().some(Boolean)&&q.stab.flat().some(Boolean)})&&was.filter((x,k)=>x!==now[k]).length===1,'clearing Drums takes out kick and drums in one section and leaves its chords');
ok(await p.evaluate(()=>__edm.state.song.clips.length===1),'the recording in another section is untouched');
let u=await p.evaluate(()=>__edm.state.patterns.length);await clear(p,'stab');ok(await p.evaluate(()=>__edm.state.patterns.length)===u,'clearing more in that section makes no second copy');
await p.click('#undo');await p.click('#undo');ok(await snap(p)===full,'undo steps back through both');
// --- effects and recordings on their own
await pick(p,1);was=await p.evaluate(()=>JSON.stringify(__edm.state.patterns));await clear(p,'fx');await clear(p,'clips');ok(await p.evaluate(()=>!Object.values(__edm.state.song.sections[0].fx).some(Boolean)&&!__edm.state.song.clips.length)&&await p.evaluate(()=>JSON.stringify(__edm.state.patterns))===was,'effects and recordings can be cleared without touching steps');
await p.click('#clear-more summary');ok(await p.evaluate(()=>['fx','clips'].every(v=>document.querySelector(`#clear-menu [data-v=${v}]`).disabled)),'what is already empty cannot be picked');
await p.keyboard.press('Escape');ok(await p.evaluate(()=>!document.querySelector('#clear-more').open),'Escape closes the menu');await p.click('#undo');await p.click('#undo');
// --- a recording that starts earlier
await p.evaluate(()=>{const s=__edm.state.song;s.clips[0].bar=s.sections[0].bars-1;__edm.history().commit()});await pick(p,2);await clear(p,'all');ok(await p.evaluate(()=>__edm.state.song.clips.length===1)&&/earlier section still plays/.test(await toast(p)),'a recording from the section before is kept, and it says so');await p.click('.toast-undo');
// --- the Vocal track take
await p.evaluate(()=>{__edm.state.vox.clipOn=true;__edm.state.vox.mode='clip';__edm.state.song.sections[2].layers.vocal=true;__edm.state.song.sections[3].layers.vocal=true;__edm.setPane('beats')});await pick(p,3);await clear(p,'all');ok(await p.evaluate(()=>{const s=__edm.state;return s.vox.clipOn&&!s.song.sections[2].layers.vocal&&s.song.sections[3].layers.vocal}),'a vocal take goes quiet in this section only');await p.click('.toast-undo');
// --- all 8 patterns in use
await p.evaluate(()=>{const s=__edm.state;while(s.patterns.length<8){const q=JSON.parse(JSON.stringify(s.patterns[0]));q.name='ABCDEFGH'[s.patterns.length];s.patterns.push(q)}});await pick(p,1);was=await p.evaluate(()=>JSON.stringify(__edm.state.patterns));await clear(p,'all');
ok(await p.evaluate(()=>JSON.stringify(__edm.state.patterns))===was&&await peak(p,0)<.001&&/All 8 patterns/.test(await toast(p)),'with all 8 patterns in use it switches the parts off, loses nothing and says so');await p.click('#undo');
// --- Loop
await pick(p,0);await p.click('#clear-more summary');ok(/sections? plays? pattern A/.test(await p.textContent('#clear-menu')),'in Loop it warns that song sections play this pattern');u=await p.evaluate(()=>__edm.state.patterns.length);await p.click('#clear-menu [data-v=bass]');ok(await p.evaluate(()=>__edm.P().bass.every(v=>v<0)&&__edm.P().drums.kick.some(Boolean)&&__edm.state.patterns.length)===u,'in Loop, Bass clears in the pattern itself');await clear(p,'all');ok(await lit(p)===0,'the whole pattern can be cleared');
// --- while the song plays: the menu acts on the section it named
{const q=await open({viewport:{width:1440,height:900}});await song(q);await q.evaluate(()=>{for(const x of __edm.state.song.sections)x.bars=1;__edm.state.bpm=180;__edm.rt.songStart=0;__edm.state.song.clips=[];__edm.setPane('beats');__edm.history().commit()});await pick(q,1);await q.click('#play');await q.waitForTimeout(300);
await q.click('#clear-more summary');const name=await q.textContent('#clear-menu .lbl'),w=await heard(q);await q.waitForTimeout(3000);const same=await q.textContent('#clear-menu .lbl')===name;await q.click('#clear-menu [data-v=all]');const n=await heard(q),d=w.flatMap((x,k)=>x===n[k]?[]:[k]);
ok(same&&d.length===1&&await q.evaluate(k=>'Clear in this '+__edm.state.song.sections[k].type,d[0]).then(t=>t.toLowerCase()===name.toLowerCase()),'while playing, it clears the section the menu named ('+name+')');await q.click('#stop')}
// --- phone, by touch
const m=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await song(m);await m.tap('#sec-pick button:nth-child(2)');await m.tap('#clear-more summary');await m.waitForTimeout(100);
let r=await m.evaluate(()=>{const e=document.querySelector('#clear-menu').getBoundingClientRect(),q=[...document.querySelectorAll('#clear-menu button')],t=document.querySelector('.side').getBoundingClientRect().top;return{in:e.left>=0&&e.right<=innerWidth&&e.bottom<=t,over:document.documentElement.scrollWidth-innerWidth,h:Math.min(...q.map(x=>x.getBoundingClientRect().height)),top:q.every(x=>{const c=x.getBoundingClientRect();return document.elementFromPoint(c.x+c.width/2,c.y+c.height/2).closest('button')===x||x.disabled}),tools:[...document.querySelectorAll('#step-tool button')].every(x=>x.scrollWidth<=x.clientWidth)}});
ok(r.in&&r.over<=0&&r.h>=40&&r.top&&r.tools,'on a phone the menu fits, nothing covers it and the step tools still fit '+JSON.stringify(r));
if(process.env.SHOT)await m.screenshot({path:process.env.SHOT+'-phone.png'});
await m.tap('#clear-menu [data-v=all]');ok(await lit(m)===0,'tapping Whole Intro clears it');if(process.env.SHOT){await m.waitForTimeout(400);await m.screenshot({path:process.env.SHOT+'-after.png'});const q=await open({viewport:{width:1440,height:900}});await song(q);await pick(q,1);await q.click('#clear-more summary');await q.waitForTimeout(300);await q.screenshot({path:process.env.SHOT+'-desk.png'})}
ok(!errs.length,'no page errors '+errs.join('; '));await b.close();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})();
