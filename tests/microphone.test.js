const {chromium}=require('playwright');const fs=require('fs');
// Serves docs/ itself, so build first: python3 tools/build.py
const http=require('http'),path=require('path'),DOCS=path.join(__dirname,'..','docs'),TYPE={'.html':'text/html','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((q,s)=>{const f=path.join(DOCS,path.normalize(q.url.split('?')[0]).replace(/\/$/,'/index.html'));if(!f.startsWith(DOCS)||!fs.existsSync(f)){s.writeHead(404);return s.end();}s.writeHead(200,{'content-type':TYPE[path.extname(f)]||'application/octet-stream'});s.end(fs.readFileSync(f));});
(async()=>{
await new Promise(r=>server.listen(8767,r));
const errs=[];let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++;};
const url='http://localhost:8767/';
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const ctx=await b.newContext({viewport:{width:1440,height:900},permissions:['microphone']});
const p=await ctx.newPage();for(const k of ['goto','reload']){const f=p[k].bind(p);p[k]=async(...a)=>{const x=await f(...a);await p.evaluate(()=>window.__edm&&__edm.setPane('all'));return x;};}p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
await p.goto(url);await p.evaluate(()=>{localStorage.clear();localStorage.setItem('edm-maker-rec',JSON.stringify({len:'free',beat:false}));});await p.reload();await p.waitForTimeout(600);
ok((await p.textContent('#build-foot')).includes('17'),'version label shows 17');
// devices listed with labels after permission
let opts=await p.$$eval('#mic-sel option',o=>o.map(x=>x.value+'='+x.textContent));console.log('options',JSON.stringify(opts));
ok(opts.length>=2,'microphones listed');
// test mic -> level moves
await p.click('#mic-test');await p.waitForTimeout(1500);
const lvl=await p.evaluate(()=>+document.querySelector('#mic-level').getAttribute('aria-valuenow'));console.log('level',lvl);ok(lvl>5,'level meter moves during test');
await p.click('#mic-test');console.log('msg',await p.textContent('#vox-msg'));ok((await p.textContent('#vox-msg')).includes('working'),'test reports working');
// choose a specific device, remembered after reload
const dev=opts.find(o=>!o.startsWith('=')&&!o.startsWith('__'));const id=dev.split('=')[0];
await p.selectOption('#mic-sel',id);await p.reload();await p.waitForTimeout(800);
ok(await p.evaluate(()=>{const s=document.querySelector('#mic-sel');return s.selectedOptions[0].textContent})===dev.split('=')[1],'chosen mic remembered (by name, ids rotate)');
await p.click('#rec');await p.waitForTimeout(1600);await p.click('#rec');await p.waitForTimeout(1200);
ok(await p.evaluate(()=>!!__edm.SAMPLE.data),'records with chosen mic');console.log('msg',await p.textContent('#vox-msg'));
// stale saved device falls back to default
await p.evaluate(()=>localStorage.setItem('edm-maker-mic','not-a-real-device'));await p.reload();await p.waitForTimeout(800);
await p.click('#rec');await p.waitForTimeout(1500);await p.click('#rec');await p.waitForTimeout(1200);
ok(await p.evaluate(()=>localStorage.getItem('edm-maker-mic'))===null,'stale mic cleared');ok((await p.textContent('#vox-msg')).includes('loaded'),'recorded with default after fallback');
// error messages
for(const [name,expect] of [['NotAllowedError','blocked'],['NotFoundError','No microphone'],['NotReadableError','busy']]){
  await p.evaluate(n=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('x',n));},name);
  await p.click('#rec');await p.waitForTimeout(200);const m=await p.textContent('#vox-msg');ok(m.includes(expect),name+' -> '+m.slice(0,70));
}
await p.reload();await p.waitForTimeout(600);
// silent mic -> not kept
await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();const d=c.createMediaStreamDestination();return d.stream;};});
const before=await p.evaluate(()=>__edm.SAMPLE.ver);
await p.click('#rec');await p.waitForTimeout(1500);await p.click('#rec');await p.waitForTimeout(1000);
ok((await p.textContent('#vox-msg')).includes('silent'),'silent take rejected: '+(await p.textContent('#vox-msg')).slice(0,50));
ok(await p.evaluate(()=>__edm.SAMPLE.ver)===before,'silent take not stored');
await p.reload();await p.waitForTimeout(500);await p.evaluate(()=>document.querySelector('#voice').scrollIntoView());await p.click('#mic-test');await p.waitForTimeout(800);await p.screenshot({path:'n-desk.png'});await p.click('#mic-test');
for(const skin of ['dark','light','seventies','wave']){
 const ph=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 ph.on('pageerror',e=>errs.push('ph '+e.message));
 await ph.goto(url);await ph.evaluate(s=>{localStorage.clear();localStorage.setItem('edm-maker-theme',s)},skin);await ph.reload();await ph.waitForTimeout(500);
 await ph.evaluate(()=>setPane('sound'));await ph.evaluate(()=>document.querySelector('#voice').scrollIntoView());
 await ph.tap('#mic-test');await ph.waitForTimeout(800);
 ok(await ph.evaluate(()=>document.documentElement.scrollWidth-innerWidth)===0,skin+' phone no overflow');
 await ph.screenshot({path:`n-ph-${skin}.png`});await ph.tap('#mic-test');await ph.close();}
console.log('errors',JSON.stringify(errs));if(errs.length)fail++;console.log(fail?`RESULT: ${fail} FAILED`:'RESULT: ALL PASS');await b.close();server.close();process.exit(fail?1:0);})();
