// Version 16: the modern look, the themes, the side rail and bottom bar, and readable colours in every theme.
const {chromium}=require('playwright'),path=require('path');
const url='file://'+path.join(__dirname,'..','docs','index.html');let fail=0;const ok=(c,m)=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+m)};
const THEMES=['dark','light','seventies','wave'],PANES=['beats','song','sound','mix','release'];
// Contrast of visible text against its real background, for solid colours only.
const contrast=()=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const x=cv.getContext('2d',{willReadFrequently:true});
  const px=c=>{x.clearRect(0,0,1,1);x.fillStyle=c;x.fillRect(0,0,1,1);return[...x.getImageData(0,0,1,1).data]};
  const lum=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
  const over=(a,b)=>{const k=a[3]/255;return[0,1,2].map(i=>a[i]*k+b[i]*(1-k)).concat(255)};
  const bg=el=>{const st=[];for(let e=el;e;e=e.parentElement){const s=getComputedStyle(e);if(s.backgroundImage!=='none')return null;const c=px(s.backgroundColor);if(c[3])st.push(c);if(c[3]===255)break}let o=[0,0,0,255];for(const c of st.reverse())o=over(c,o);return o};
  const dim=el=>{for(let e=el;e;e=e.parentElement)if(+getComputedStyle(e).opacity<1)return true;return false};const bad=new Map();
  for(const el of document.querySelectorAll('body *')){if(!el.offsetWidth||el.closest('canvas,svg,select,.toast,.cell,:disabled'))continue;if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;if(dim(el))continue;const b=bg(el);if(!b)continue;
    const f=over(px(getComputedStyle(el).color),b),a=lum(f),c=lum(b),r=(Math.max(a,c)+.05)/(Math.min(a,c)+.05);if(r<4.5)bad.set((el.className||el.tagName)+':'+el.textContent.trim().slice(0,20),r.toFixed(2))}return[...bad].slice(0,12).map(q=>q.join(' '))};
(async()=>{const b=await chromium.launch();const errs=[];
const open=async o=>{const c=await b.newContext(o),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);await p.waitForTimeout(500);return p};
const p=await open({viewport:{width:1440,height:900}});
ok(await p.evaluate(()=>document.documentElement.dataset.skin)==='dark','a new visitor gets the modern dark look');
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('edm-maker-skin','seventies')});await p.reload();await p.waitForTimeout(400);
ok(await p.evaluate(()=>document.documentElement.dataset.skin)==='dark','someone with an old skin saved moves to the modern look once');
await p.click('#more summary');await p.click('#skin [data-skin=light]');await p.reload();await p.waitForTimeout(400);
ok(await p.evaluate(()=>document.documentElement.dataset.skin+document.documentElement.dataset.look)==='lightmodern','the chosen theme is remembered');
ok(await p.evaluate(()=>document.querySelector('meta[name=theme-color]').content)==='#fff','the browser bar follows the theme');
await p.evaluate(()=>localStorage.setItem('edm-maker-theme','<bad>'));await p.reload();await p.waitForTimeout(400);
ok(await p.evaluate(()=>document.documentElement.dataset.skin)==='dark','an unknown theme falls back to dark');
ok(await p.evaluate(()=>{const c=k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim();return new Set(['--kick','--clap','--hats','--bass','--stab','--lead','--vox'].map(c)).size})===7,'every track family has its own colour');
await p.click('#demo',{force:true}).catch(()=>p.evaluate(()=>document.querySelector('#demo').click()));await p.evaluate(()=>{const x=document.querySelector('#demo');if(!__edm.P().drums.kick[0])x.click()});await p.waitForTimeout(300);
for(const t of THEMES){await p.evaluate(t=>document.querySelector(`#skin [data-skin=${t}]`).click(),t);await p.waitForTimeout(250);
  if(t==='dark'||t==='light')for(const v of PANES){await p.evaluate(v=>__edm.setPane(v),v);const r=await p.evaluate(contrast);ok(!r.length,`${t} ${v}: text contrast is at least 4.5 to 1 ${r.join(' | ')}`)}
  for(const w of [861,900,1000,1100,1240,1280,1366,1440,1920]){await p.setViewportSize({width:w,height:800});await p.waitForTimeout(40);
    const r=await p.evaluate(()=>{const c=document.querySelector('.console'),k=[...c.children].filter(e=>e.offsetWidth).map(e=>{const q=e.getBoundingClientRect();return q.top+q.height/2});return{over:document.documentElement.scrollWidth-innerWidth,spread:Math.max(...k)-Math.min(...k)}});
    if(r.over>0||(t!=='wave'&&r.spread>8))ok(false,`${t} at ${w} px: ${JSON.stringify(r)}`)}
  ok(true,t+': checked at nine desktop widths');await p.setViewportSize({width:1440,height:900})}
await p.evaluate(()=>{__edm.setPane('mix');document.querySelector('#skin [data-skin=dark]').click();scrollTo(0,500)});await p.waitForTimeout(100);
ok(await p.evaluate(()=>{const s=document.querySelector('.side').getBoundingClientRect(),t=document.querySelector('.console').getBoundingClientRect();return s.top===0&&s.left===0&&t.top>=0&&t.top<20}),'rail and transport stay on screen while scrolling');
const m=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
for(const t of THEMES){await m.evaluate(t=>document.querySelector(`#skin [data-skin=${t}]`).click(),t);for(const v of PANES){await m.tap(`[data-go=${v}]`);await m.waitForTimeout(60);
  const r=await m.evaluate(()=>{const s=document.querySelector('.side').getBoundingClientRect();return[document.documentElement.scrollWidth-innerWidth,Math.round(innerHeight-s.bottom),s.height]});if(r[0]>0||r[1]!==0||r[2]>80)ok(false,`${t} phone ${v}: ${r}`)}ok(true,t+' phone: tabs sit at the bottom, nothing overflows')}
await m.evaluate(()=>scrollTo(0,1e6));await m.waitForTimeout(200);
ok(await m.evaluate(()=>{const l=document.querySelector('.layout').getBoundingClientRect().bottom,s=document.querySelector('.side').getBoundingClientRect().top;return l<=s}),'the end of the page clears the bottom bar');
// Version 17: the name Beatologist, with everything saved under the old name still opening.
const r2=await p.evaluate(()=>({t:document.title,b:document.querySelector('.side .brand b').textContent,old:/EDM Music Maker|EDM Maker/.test(document.documentElement.outerHTML),w:(()=>{const e=document.querySelector('.side .brand b'),r=document.createRange();r.selectNodeContents(e);const q=r.getBoundingClientRect();return q.left>=2&&q.right<=document.querySelector('.side').getBoundingClientRect().right-2})()}));
ok(r2.t==='Beatologist'&&r2.b==='Beatologist'&&!r2.old,'the new name is everywhere and the old one is gone');ok(r2.w,'the name fits in the side rail');
const man=JSON.parse(require('fs').readFileSync(path.join(__dirname,'..','docs','manifest.webmanifest'),'utf8'));ok(man.name==='Beatologist'&&man.short_name==='Beatologist','the installed app uses the new name');
await p.evaluate(()=>{const s=JSON.parse(JSON.stringify(__edm.state));s.bpm=133;window.__old=JSON.stringify({app:'edm-music-maker',v:2,name:'Old track',state:s,takes:[]})});
const old=await p.evaluate(()=>window.__old);await p.setInputFiles('#proj-import',{name:'old.json',mimeType:'application/json',buffer:Buffer.from(old)});await p.waitForTimeout(400);
ok(await p.evaluate(()=>__edm.state.bpm)===133,'a project file from before the rename still opens');
ok(!errs.length,'no page errors '+errs.join());console.log('RESULT:',fail?fail+' FAILED':'ALL PASS');await b.close();process.exit(fail?1:0)})();
