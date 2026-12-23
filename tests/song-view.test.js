// Version 18: the sequencer shows the same thing as the Song view, section by section.
// Run: cd tests && node song-view.test.js  (needs Playwright and Chromium; build docs/ first)
const {chromium}=require('playwright'),path=require('path');
const url='file://'+path.join(__dirname,'..','docs','index.html');let fail=0;const ok=(c,m)=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+m)};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const errs=[];
const open=async o=>{const c=await b.newContext(o),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);await p.waitForTimeout(400);return p};
const song=p=>p.evaluate(()=>{document.querySelector('#demo').click();const d=new Float32Array(44100*6);for(let i=0;i<d.length;i++)d[i]=Math.sin(i*.05)*.5;const t=__edm.addTake(d,44100,'My <b>vocal</b>',{});__edm.addClip(t.id,2);__edm.setPane('beats')});
const pick=(p,n)=>p.click(`#sec-pick button:nth-child(${n+1})`); // 1 = first section
const off=p=>p.evaluate(()=>[...document.querySelectorAll('.rack .grid.off')].map(r=>r.dataset.track).join());
const lanes=p=>p.evaluate(()=>[...document.querySelectorAll('#sec-lanes [data-clip],#sec-lanes .fxb')].map(e=>e.textContent).join());
let p=await open({viewport:{width:1440,height:900}});
ok(await p.evaluate(()=>['#sec-pick','#sec-lanes','#sec-parts'].every(q=>document.querySelector(q).hidden)),'with no song, the sequencer has nothing extra');
await song(p);
// --- the reported case
ok(await lanes(p)==='My <b>vocal</b>,Filter sweep','the intro shows its recording and its effect in the sequencer: '+await lanes(p));
let r=await p.evaluate(()=>{const t=document.querySelector('#sec-lanes [data-clip]').getBoundingClientRect(),l=document.querySelector('#sec-lanes [data-clip]').parentNode.getBoundingClientRect();return[(t.left-l.left)/l.width,t.width/l.width]});
ok(Math.abs(r[0]-.25)<.01&&Math.abs(r[1]-.5)<.01,'it sits at bars 3 to 6 of 8, as in the song ('+r.map(x=>x.toFixed(2))+')');
ok(await off(p)==='bass,stab,lead,vocal','parts the intro leaves out are marked off: '+await off(p));
// --- every section agrees with the arrangement
for(let k=0;k<7;k++){await pick(p,k+1);r=await p.evaluate(k=>{const x=__edm.state.song.sections[k],m={kick:['kick'],drums:['clap','chat','ohat','perc'],bass:['bass'],stab:['stab'],lead:['lead'],vocal:['vocal']};
  const want=Object.keys(m).filter(l=>!x.layers[l]).flatMap(l=>m[l]).sort().join(),got=[...document.querySelectorAll('.rack .grid.off')].map(e=>e.dataset.track).sort().join();
  return{same:want===got,fx:Object.values(x.fx).filter(Boolean).length===document.querySelectorAll('#sec-lanes .fxb').length,pat:__edm.state.cur===x.pat,clips:document.querySelectorAll('#sec-lanes [data-clip]').length===(k?0:1),type:x.type}},k);
  ok(r.same&&r.fx&&r.pat&&r.clips,`${r.type} ${k+1}: parts, effects, pattern and recordings match the song`)}
// --- off parts really are silent, and switching one on works from here
await pick(p,1);const bass=()=>p.evaluate(async()=>{const b=await __edm.renderOffline('song',0,{only:'bass'}),d=b.getChannelData(0),n=Math.floor(b.sampleRate*60/__edm.state.bpm*4*7);let q=0;for(let i=0;i<n;i+=7)q=Math.max(q,Math.abs(d[i]));return q});
const quiet=await bass();await p.click('#sec-parts [data-v=bass]');const loud=await bass();ok(quiet<.001&&loud>.01&&await off(p)==='stab,lead,vocal',`bass in the intro: silent when marked off (${quiet.toFixed(4)}), heard when switched on (${loud.toFixed(2)})`);
await p.waitForTimeout(500);await p.click('#undo');ok(await off(p)==='bass,stab,lead,vocal','undo switches it off again');
// --- looking around is not an edit
r=await p.evaluate(()=>{__edm.history().commit();return __edm.history().undo.length});await pick(p,3);await p.waitForTimeout(500);await pick(p,0);await p.waitForTimeout(500);await pick(p,1);await p.waitForTimeout(500);ok(await p.evaluate(()=>__edm.history().undo.length)===r,'moving between sections adds no undo steps');
// --- loop
await pick(p,0);ok(await p.evaluate(()=>__edm.state.mode==='pattern'&&document.querySelector('#sec-lanes').hidden&&/1 recording:/.test(document.querySelector('#sec-parts').textContent))&&await off(p)==='','Loop shows the bare pattern, and says the song has a recording');
// --- dots in the Song view mean something is heard
r=await p.evaluate(()=>[...document.querySelectorAll('.tsec')].map(t=>[...t.querySelectorAll('.lyr em')].map(e=>+e.classList.contains('on')).join('')));ok(r[2]==='111110'&&r[3]==='000100','the Song view only lights parts that have notes ('+r.join(' ')+')');
await p.click('[data-go=song]');await p.click('#tl-secs .tsec:nth-child(4)');ok(await p.evaluate(()=>__edm.state.mode==='song')&&await off(p)==='kick,clap,chat,ohat,perc,bass','clicking a section in Song shows it in the sequencer');
ok(await p.evaluate(()=>/Melody\s*empty/.test(document.querySelector('#insp [data-g=layers]').textContent)),'a part that is on but has no notes says so');
await p.click('#insp [data-g=pat] [data-v="1"]');ok(await p.evaluate(()=>__edm.state.cur===1),'giving the section another pattern shows that pattern');await p.waitForTimeout(500);await p.click('#undo');
// --- mute, opening a recording, a pattern that is not in the song
await p.click('[data-go=beats]');await pick(p,1);await p.click('#sec-lanes [data-ch=audio].m');ok(await p.evaluate(()=>__edm.state.mix.audio.mute&&document.querySelector('#sec-lanes [data-ch=audio].m').getAttribute('aria-pressed')==='true'),'Recordings can be muted here, in step with the mixer');await p.click('#sec-lanes [data-ch=audio].m');
await p.click('#sec-lanes [data-clip]');ok(await p.evaluate(()=>document.body.dataset.show==='song'&&/Starts at/.test(document.querySelector('#insp').textContent)),'clicking the recording opens its settings');
await p.click('[data-go=beats]');await p.click('#pat-chips .add');ok(await p.evaluate(()=>/not used in the song yet/.test(document.querySelector('#sec-parts').textContent)),'a pattern that is not in the song says so');
// --- playback: the view follows, and can be held
await pick(p,1);await p.evaluate(()=>{for(const x of __edm.state.song.sections)x.bars=1;__edm.state.bpm=180;__edm.rt.songStart=0;__edm.history().commit()});const u=await p.evaluate(()=>__edm.history().undo.length);
await p.click('#play');await p.waitForFunction(()=>__edm.state.cur===1,null,{timeout:9000}).then(()=>ok(true,'playback moves the sequencer to the drop and its pattern'),()=>ok(false,'playback moves the sequencer to the drop'));
await p.waitForTimeout(500);ok(await p.evaluate(()=>__edm.history().undo.length)===u,'following playback adds no undo steps');
await pick(p,1);await p.waitForTimeout(1700);ok(await p.evaluate(()=>!__edm.rt.follow&&document.querySelector('#sec-pick button:nth-child(2)').getAttribute('aria-pressed')==='true'),'picking a section while playing holds it on screen');await p.click('#stop');
await p.click('#sec-parts [data-follow]');ok(await p.evaluate(()=>__edm.rt.follow),'Follow can be switched back on');
// --- version 19: what you pick stays picked, and what you write is heard (real touch taps on a phone)
{const t=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await song(t);const row='.rack [data-track=bass]',crossed=()=>t.evaluate(()=>document.querySelector('.rack [data-track=bass]').classList.contains('off'));
await t.tap(row+' .rn');ok(await t.evaluate(()=>{const e=document.querySelector('.rack [data-track=bass] .rn'),o=document.querySelector('.rack [data-track=kick] .rn');return __edm.rt.track==='bass'&&getComputedStyle(e).backgroundColor!==getComputedStyle(o).backgroundColor})&&await crossed(),'tapping Bass selects it plainly, without changing the arrangement');
await t.tap('.toast-undo');ok(!await crossed(),'Switch on turns it on in this section');await t.evaluate(()=>{__edm.state.song.sections[0].layers.bass=false;__edm.setPane('beats')});await t.tap('#sec-pick button:nth-child(2)');
let q=await t.evaluate(()=>__edm.P().bass[2]);await t.tap(row+' [data-i="2"]');ok(!await crossed()&&await t.evaluate(()=>__edm.P().bass[2])===q,'tapping a silent step switches the part on and keeps the note');await t.waitForTimeout(500);await t.tap('#undo');ok(await crossed(),'undo puts it back');
await t.tap(row+' [data-i="0"]');ok(!await crossed()&&await t.evaluate(()=>__edm.P().bass[0]>=0),'adding a step to a part that is off makes it play');await t.waitForTimeout(500);await t.tap('#undo');ok(await crossed()&&await t.evaluate(()=>__edm.P().bass[0]<0),'one undo takes back the step and the switch');
await t.evaluate(()=>{for(const x of __edm.state.song.sections)x.bars=1;__edm.state.bpm=180});await t.tap('#play');await t.waitForTimeout(300);const sec=()=>t.evaluate(()=>[...document.querySelectorAll('#sec-pick button')].findIndex(e=>e.getAttribute('aria-pressed')==='true'));
await t.tap(row+' .rn');const s0=await sec();await t.waitForTimeout(3000);ok(await sec()===s0&&await t.evaluate(()=>__edm.rt.track==='bass'&&__edm.rt.follow),'while playing, tapping Bass holds that section on screen');
await t.evaluate(()=>document.querySelector('#sec-parts [data-follow]').click());await t.waitForTimeout(200);ok(await sec()!==s0,'Follow catches up with the song');await t.tap('#stop');
await t.reload();await t.waitForTimeout(400);ok(await t.evaluate(()=>__edm.rt.track==='bass'&&document.querySelector('.rack .picked').dataset.track==='bass'),'Bass is still selected after reopening the app');}
// --- phone
const m=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await song(m);await m.waitForTimeout(200);
r=await m.evaluate(()=>{const c=document.querySelector('#sec-lanes [data-clip]').getBoundingClientRect();return[document.documentElement.scrollWidth-innerWidth,c.bottom,document.querySelector('.side').getBoundingClientRect().top,c.width].map(Math.round)});
ok(r[0]<=0&&r[1]<=r[2]&&r[3]>60,'on a phone the recording is on screen without scrolling ('+r.join(', ')+')');
ok(await m.evaluate(()=>[...document.querySelectorAll('#sec-lanes .rn span')].map(e=>e.offsetWidth>30&&e.scrollWidth<=e.offsetWidth+1).join())==='true,true','the Recordings and Effects rows are labelled on a phone');
await m.tap('#sec-pick button:nth-child(4)');ok(await off(m)===''&&await lanes(m)==='Drop hit','tapping Drop shows the drop');
ok(!errs.length,'no page errors '+errs.join(' | '));console.log('RESULT:',fail?fail+' FAILED':'ALL PASS');await b.close();process.exit(fail?1:0)})().catch(e=>{console.error(e);process.exit(1)});
