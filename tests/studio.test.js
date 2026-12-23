const {chromium}=require('playwright');const fs=require('fs');
// Version 12 studio features: track-first Sound browser, playable Keyboard (record, Capture, MIDI, chords),
// Sound designer (sampler, Surprise me, My sounds, Save as sample), samples on drum pads, lesson 3.
// Run: cd tests && node studio.test.js  (needs Playwright and Chromium)
const SRC=require('path').join(__dirname,'..','src','app.html');
(async()=>{
const src=fs.readFileSync(SRC,'utf8');
fs.writeFileSync(__dirname+'/studio-page.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>'+src+'</body></html>');
const url='file://'+__dirname+'/studio-page.html';let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++;};
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const p=await ctx.newPage();for(const k of ['goto','reload']){const f=p[k].bind(p);p[k]=async(...a)=>{const x=await f(...a);await p.evaluate(()=>window.__edm&&(__edm.setPane('all'),__edm.setTutor(true)));return x;};}const errs=[];
p.on('pageerror',e=>{errs.push(e.message);console.log('  !! '+e.message+' '+(e.stack||'').split('\n').slice(0,3).join(' < '))});p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
await p.goto(url);await p.evaluate(()=>{localStorage.clear();indexedDB.deleteDatabase('edm-maker');});await p.reload();await p.waitForTimeout(700);
ok((await p.textContent('#build-foot')).includes('19'),'version label shows 19');
// spy on held notes
await p.evaluate(()=>{window.__live=[];document.querySelector('#play');});
const spy=()=>p.evaluate(()=>{__edm.rt.engine||document.querySelector('#keys .wk').dispatchEvent(new PointerEvent('pointerdown'));});
const hook=()=>p.evaluate(()=>{const e=__edm.rt.engine;if(e._spied)return;e._spied=1;const L=e.live.bind(e);e.live=(t,m,v)=>{window.__live.push([t,m]);return L(t,m,v);};const K=e.kick.bind(e);e.kick=t=>{window.__live.push(['kick']);K(t);};});

// ---------- Sound browser
let r=await p.evaluate(()=>({tabs:[...document.querySelectorAll('#lib-tabs button')].map(b=>b.querySelector('b').textContent),sel:document.querySelector('#lib-tabs [aria-selected=true]').dataset.lib,purpose:document.querySelector('#lib-purpose').textContent}));
ok(r.tabs.join()==='Whole style,Drums,Bass,Chords,Melody,My sounds','browser is organised by track: '+r.tabs.join(', '));
ok(r.sel==='bass'&&r.purpose.includes('Bass roll'),'each track explains its purpose: "'+r.purpose.slice(0,60)+'"');
ok(await p.$eval('#lib-tabs [data-lib=bass] span',e=>e.textContent)==='Deep sub','track button shows the sound loaded now');
const row=n=>p.locator('#lib-list .lib-row',{hasText:n}).first();
await row('Acid squelch').locator('.lib-use',{hasText:'Load on Bass'}).click();
r=await p.evaluate(()=>({pre:__edm.state.synth.bass.preset,flag:__edm.state.lesson.flags.browserLoaded,lab:document.querySelector('#lib-tabs [data-lib=bass] span').textContent,kb:document.querySelector('#kb-sound').textContent}));
ok(r.pre==='Acid squelch'&&r.flag&&r.lab==='Acid squelch'&&r.kb==='Acid squelch','Load on Bass loads it and the keyboard shows it: '+JSON.stringify(r));
await p.fill('#lib-search','303');
r=await p.$$eval('#lib-list .lib-row b',e=>e.map(x=>x.textContent));ok(r.length===0,'search "303" finds no bass (it is a melody sound)');
await p.click('#lib-tabs [data-lib=lead]');await p.fill('#lib-search','acid');
r=await p.$$eval('#lib-list .lib-row b',e=>e.map(x=>x.textContent));ok(r.join()==='Acid 303','search "acid" on Melody finds Acid 303');
await p.fill('#lib-search','');await p.click('#lib-tabs [data-lib=bass]');
await p.click('#lib-tags .chip[data-tag="Warm"]');
r=await p.evaluate(()=>{const n=[...document.querySelectorAll('#lib-list .lib-row b')].map(x=>x.textContent);return {n,all:n.every(x=>__edm.libItems('bass').find(i=>i.n===x).tags.includes('Warm'))};});
ok(r.n.length>=2&&r.all,'tag chip filters to warm sounds: '+r.n.join(', '));
await p.click('#lib-tags .chip[data-tag="Warm"]');
await row('Deep sub').locator('.lib-use',{hasText:'Similar'}).click();
r=await p.evaluate(()=>({names:[...document.querySelectorAll('#lib-list .lib-row b')].map(x=>x.textContent),head:document.querySelector('#lib-tags .simil').textContent}));
ok(r.head.includes('Deep sub')&&r.names.length>0&&r.names.length<=6&&!r.names.includes('Deep sub'),'Similar lists sounds like Deep sub: '+r.names.join(', '));
await p.click('#lib-tags [data-clear]');
let before=await p.evaluate(()=>__edm.state.synth.bass.preset);await p.click('#lib-next');
let after=await p.evaluate(()=>__edm.state.synth.bass.preset);ok(before!==after&&!!after,'Next hot-swaps the bass sound: '+before+' -> '+after);
await p.click('#lib-prev');ok(await p.evaluate(()=>__edm.state.synth.bass.preset)===before,'Prev goes back');
await p.click('#lib-tabs [data-lib=genres]');ok(await row('Techno').locator('.lib-use',{hasText:'Load style'}).count()===1,'styles say "Load style" and "Starter beat"');
await p.click('#lib-tabs [data-lib=drums]');await row('808 Boom').locator('.lib-use',{hasText:'Load on Drums'}).click();
ok(await p.evaluate(()=>__edm.state.drumset.kick==='Sub 808'&&__edm.state.kit==='808 Boom'),'loading a kit sets all drums');
await p.click('#lib-tabs [data-lib=mine]');ok((await p.textContent('#lib-list')).includes('Nothing here yet'),'My sounds explains how to fill it when empty');

// ---------- Keyboard
r=await p.evaluate(()=>({w:document.querySelectorAll('#keys .wk').length,bk:document.querySelectorAll('#keys .bk').length,off:document.querySelectorAll('#keys .bk.off').length}));
ok(r.w===15&&r.bk===10&&r.off===10,'two-octave keyboard, black keys greyed out in A minor: '+JSON.stringify(r));
await p.click('#keys .wk >> nth=0');await p.waitForTimeout(50);await hook();
await p.evaluate(()=>window.__live=[]);
await p.click('#kb-target [data-t=lead]');
await p.keyboard.down('a');await p.waitForTimeout(80);await p.keyboard.up('a');
await p.keyboard.down('w');await p.keyboard.up('w');
await p.keyboard.down(']');await p.keyboard.up(']');await p.keyboard.down('a');await p.keyboard.up('a');await p.keyboard.down('[');await p.keyboard.up('[');
r=await p.evaluate(()=>window.__live);ok(JSON.stringify(r)==='[["lead",[69]],["lead",[69]],["lead",[81]]]','computer keys play Melody: A, black key snaps to A, octave up plays A5: '+JSON.stringify(r));
ok(await p.evaluate(()=>__edm.rt.held.size)===0,'releasing keys stops held notes');
await p.evaluate(()=>window.__live=[]);await p.click('#kb-target [data-t=stab]');await p.click('#kb-chord');
await p.keyboard.down('a');await p.keyboard.up('a');await p.keyboard.down('d');await p.keyboard.up('d');
r=await p.evaluate(()=>window.__live);ok(JSON.stringify(r)==='[["stab",[57,60,64]],["stab",[60,64,67]]]','Chord per key plays A minor and C major triads: '+JSON.stringify(r));
await p.click('#kb-chord');
await p.click('#kb-scale');ok(await p.evaluate(()=>document.querySelectorAll('#keys .bk.off').length)===0,'switching scale lock off enables black keys');
await p.evaluate(()=>window.__live=[]);await p.click('#keys .bk >> nth=0');r=await p.evaluate(()=>window.__live);ok(JSON.stringify(r)==='[["stab",[58]]]','black key plays A sharp when unlocked');await p.click('#kb-scale');
await p.evaluate(()=>window.__live=[]);await p.click('#kb-target [data-t=drums]');
r=await p.evaluate(()=>[...document.querySelectorAll('#keys .wk span')].slice(0,5).map(x=>x.textContent));ok(r[0]==='Kick'&&r[4]==='Perc','Drums mode labels keys with drums: '+r.join(', '));
await p.click('#keys .wk >> nth=0');ok((await p.evaluate(()=>window.__live)).some(x=>x[0]==='kick'),'Drums mode key plays the kick');
// MIDI
await p.click('#kb-target [data-t=bass]');await p.evaluate(()=>{window.__live=[];__edm.onMidi([0x90,57,100]);__edm.onMidi([0x80,57,0]);__edm.onMidi([0x90,61,90]);__edm.onMidi([0x90,61,0]);});
r=await p.evaluate(()=>({l:window.__live,h:__edm.rt.held.size}));ok(JSON.stringify(r.l)==='[["bass",33],["bass",36]]'&&r.h===0,'MIDI A3 plays the low bass A; C#4 snaps into the scale; note-off releases: '+JSON.stringify(r));

// ---------- Capture (free timing) and in time
await p.click('#kb-target [data-t=lead]');await p.evaluate(()=>{__edm.P().lead.fill(-1);__edm.rt.cap=[];});
const sp=await p.evaluate(()=>60/__edm.state.bpm/4*1000);
for(const k of ['a','d','g']){await p.keyboard.down(k);await p.keyboard.up(k);await p.waitForTimeout(sp*2-5);}
ok((await p.textContent('#kb-capture')).includes('(3)'),'Capture button counts the notes waiting');
await p.click('#kb-capture');
r=await p.evaluate(()=>__edm.P().lead.map((x,i)=>x>=0?i+':'+x:null).filter(Boolean));
ok(r.length===3&&r[0]==='0:7'&&['2:5','3:5'].includes(r[1]),'Capture writes the melody from step 1 (A, C, E): '+r.join(' '));
ok(await p.evaluate(()=>__edm.state.lesson.flags.captured&&__edm.rt.cap.length===0),'capture empties the buffer');
await p.evaluate(()=>{__edm.P().lead.fill(-1);__edm.start();});await p.waitForTimeout(600);
for(let n=0;n<4;n++){await p.keyboard.down('k');await p.keyboard.up('k');await p.waitForTimeout(sp*4);}
await p.click('#kb-capture');await p.evaluate(()=>__edm.stop());
r=await p.evaluate(()=>__edm.P().lead.filter(x=>x===0).length);ok(r>=3,'Capture while the loop plays writes notes in time ('+r+' top As)');
// Record into pattern (with count-in)
await p.evaluate(()=>{__edm.P().lead.fill(-1);__edm.state.bpm=160;});await p.click('#kb-rec');
ok(await p.evaluate(()=>__edm.rt.recNotes)&&await p.$eval('#kb-rec',e=>e.getAttribute('aria-pressed'))==='true','Record into pattern arms recording');
await p.waitForTimeout(1800);for(let n=0;n<3;n++){await p.keyboard.down('h');await p.keyboard.up('h');await p.waitForTimeout(200);}
await p.click('#kb-rec');await p.evaluate(()=>__edm.stop());
r=await p.evaluate(()=>__edm.P().lead.filter(x=>x===2).length);ok(r>=2,'recorded F notes land on the Melody roll ('+r+')');
await p.evaluate(()=>{__edm.state.bpm=124;});

// ---------- Sound designer
await p.click('#sound [data-synth=lead]');
before=await p.evaluate(()=>JSON.stringify(__edm.state.synth.lead));await p.click('#sd-random');
r=await p.evaluate(()=>__edm.state.synth.lead);ok(JSON.stringify(r)!==before&&!r.preset,'Surprise me makes a new custom sound');
await p.fill('#sd-name','Night lead');await p.click('#sd-save');
r=await p.evaluate(()=>({mys:JSON.parse(localStorage.getItem('edm-maker-mysounds')).map(m=>m.name+'/'+m.target),name:__edm.state.synth.lead.name,flag:__edm.state.lesson.flags.savedSound}));
ok(r.mys.join()==='Night lead/lead'&&r.name==='Night lead'&&r.flag,'Save to My sounds stores it in this browser: '+JSON.stringify(r));
await p.click('#lib-tabs [data-lib=mine]');ok((await p.textContent('#lib-list')).includes('Night lead'),'it appears under My sounds');
await p.click('#lib-tabs [data-lib=lead]');ok(await row('Night lead').count()===1,'and under Melody');
// resample
await p.click('#sd-random');await p.evaluate(()=>{const l=__edm.state.synth.lead;Object.assign(l,{wave:'sawtooth',cutoff:3000,res:1,decay:.5,attack:0,drive:0});});
const n0=await p.evaluate(()=>__edm.TAKES.size);await p.click('#sd-resample');await p.waitForTimeout(800);
r=await p.evaluate(()=>{const t=[...__edm.TAKES.values()].sort((a,b)=>b.created-a.created)[0];return {n:__edm.TAKES.size,name:t.name,len:t.data.length/t.rate,pitch:__edm.detectPitch(t.data,t.rate),flag:__edm.state.lesson.flags.resampled};});
ok(r.n===n0+1&&r.name.endsWith('A4')&&r.len>.3&&r.flag,'Save as sample makes a new sample: '+r.name+' '+r.len.toFixed(2)+'s');
ok(Math.abs(r.pitch-69)<.6,'pitch detection hears the sample as A4 ('+(r.pitch||0).toFixed(2)+')');
r=await p.evaluate(()=>{const sr=32000,d=new Float32Array(sr);for(let i=0;i<sr;i++)d[i]=Math.sin(2*Math.PI*220*i/sr)*.5+.2*Math.sin(2*Math.PI*440*i/sr);return __edm.detectPitch(d,sr);});
ok(Math.abs(r-57)<.3,'pitch detection: 220 Hz tone = A3 ('+r.toFixed(2)+')');
// sampler source
await p.click('#src-seg [data-src=sample]');
r=await p.evaluate(()=>({k:__edm.state.synth.lead.kind,root:__edm.state.synth.lead.root,take:!!__edm.TAKES.get(__edm.state.synth.lead.take),det:document.querySelector('#samp-det').textContent,flag:__edm.COURSES[2].steps[5].check(__edm.state)}));
ok(r.k==='sample'&&r.take&&r.root===69&&r.det.includes('A4'),'Sampler source plays a recording, root found automatically: '+JSON.stringify(r));
r=await p.evaluate(async()=>{const s=__edm.state,P=__edm.P();for(const d of Object.values(P.drums))d.fill(false);P.bass.fill(-1);P.stab.forEach(x=>x.fill(false));P.lead.fill(-1);P.lead[0]=7;P.lead[4]=3;P.lead[8]=0;return await __edm.renderBar();});
ok(r.rms>.005,'sampler melody is audible in a render (rms '+r.rms.toFixed(4)+')');
await p.selectOption('#samp-root','57');ok(await p.evaluate(()=>__edm.state.synth.lead.root)===57,'its note can be set by hand');
await p.click('#src-seg [data-src=synth]');ok(await p.evaluate(()=>__edm.state.synth.lead.kind!=='sample'),'switching back to Synth restores a synth');
// sample on a drum pad
await p.click('#lib-tabs [data-lib=drums]');
const tid=await p.evaluate(()=>[...__edm.TAKES.values()][0].id);
await p.locator('#lib-list .lib-row',{hasText:'A4'}).first().locator('select').selectOption('d:perc');
r=await p.evaluate(()=>({perc:__edm.state.drumset.perc,used:__edm.usedTakes()}));
ok(r.perc==='take:'+tid&&r.used.includes(tid),'a sample can go on the Perc pad, and is saved with the project: '+r.perc);
r=await p.evaluate(async()=>{const P=__edm.P();P.lead.fill(-1);P.drums.perc.fill(false);P.drums.perc[0]=true;return await __edm.renderBar();});
ok(r.rms>.003,'drum pad sample is audible (rms '+r.rms.toFixed(4)+')');
r=await p.evaluate(()=>__edm.snapshot().takes.map(t=>t.id));ok(r.includes(tid),'project export includes the pad sample');
// offline export with a sampler instrument
await p.evaluate(()=>{const t=[...__edm.TAKES.values()][0];__edm.state.synth.bass=Object.assign({},__edm.state.synth.bass,{kind:'sample',take:t.id,root:69,decay:.4});__edm.P().bass[0]=7;});
r=await p.evaluate(async()=>{const b=await __edm.renderOffline('pattern',1);let s=0;const d=b.getChannelData(0);for(const v of d)s+=v*v;return Math.sqrt(s/d.length);});
ok(r>.003,'WAV export renders sampler instruments (rms '+r.toFixed(4)+')');
// lesson 3
r=await p.evaluate(()=>__edm.COURSES.map(c=>c.title));ok(r[2]==='Make your own sounds','lesson 3 "Make your own sounds" exists');
await p.evaluate(()=>{__edm.P().lead[0]=7;});await p.selectOption('#lesson-pick','2');await p.waitForTimeout(200);
r=await p.evaluate(()=>__edm.state.lesson.idx);ok(r===6,'lesson 3 steps tick off from what you did ('+r+' of 6)');
// persistence of My sounds across reload
await p.reload();await p.waitForTimeout(700);await p.click('#lib-tabs [data-lib=mine]');ok((await p.textContent('#lib-list')).includes('Night lead'),'My sounds survive a reload');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
// ---------- phone
const ph=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});const q=await ph.newPage();const e2=[];q.on('pageerror',e=>e2.push(e.message));
await q.goto(url);await q.waitForTimeout(600);await q.click('.panes [data-go=sound]');await q.waitForTimeout(200);
r=await q.evaluate(()=>({w:document.querySelectorAll('#keys .wk').length,ov:document.documentElement.scrollWidth-innerWidth,vis:!!document.querySelector('#keycard').offsetParent}));
ok(r.w===8&&r.ov<=0&&r.vis,'phone: Sound pane shows a one-octave keyboard, no sideways scroll: '+JSON.stringify(r));

ok(e2.length===0,'phone: no errors '+e2.join('|'));
await b.close();fs.unlinkSync(__dirname+'/studio-page.html');
console.log(fail?`RESULT: ${fail} FAILED`:'RESULT: ALL PASS');process.exit(fail?1:0);
})();
