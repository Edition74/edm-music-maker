"""Build the hosted app (docs/) from the single-file POC (src/app.html).
Usage: python3 tools/build.py  -- writes docs/index.html, manifest, service worker, icons."""
import os, json, hashlib
from PIL import Image, ImageDraw
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(R, 'src', 'app.html'), encoding='utf-8').read()
out = os.path.join(R, 'docs'); os.makedirs(out, exist_ok=True)
ver = hashlib.sha1(src.encode()).hexdigest()[:10]
head = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
  '<meta name="theme-color" content="#1b1e23"><meta name="description" content="Learn to make electronic music, one step at a time.">'
  '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png">'
  '<link rel="apple-touch-icon" href="apple-touch-icon.png">'
  '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Beatologist">'
  '<style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>')
sw_reg = ("<script>if('serviceWorker' in navigator&&location.protocol==='https:'){"
  "let r=!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(r)return;r=true;location.reload()});"
  "addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(g=>g.update()).catch(()=>{}))}</script>")
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(head + src + sw_reg + '</body></html>')
json.dump({"name": "Beatologist", "short_name": "Beatologist", "start_url": "./", "scope": "./", "display": "standalone",
  "orientation": "any", "background_color": "#121417", "theme_color": "#1b1e23",
  "description": "Learn to make electronic music, one step at a time.",
  "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": "icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]},
  open(os.path.join(out, 'manifest.webmanifest'), 'w'), indent=1)
open(os.path.join(out, 'sw.js'), 'w').write(f"""// Network first, so updates show at once; falls back to the cache when offline.
const C = 'edm-{ver}';
self.addEventListener('install', e => {{ self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'manifest.webmanifest', 'icon-192.png']))); }});
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{
  if (e.request.method !== 'GET') return;
  const fresh = e.request.mode === 'navigate' || new URL(e.request.url).origin === location.origin;
  e.respondWith(fetch(e.request, fresh ? {{cache: 'no-cache'}} : undefined).then(r => {{ if (r.ok && (r.type === 'basic' || r.type === 'cors')) {{ const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }} return r; }})
    .catch(() => caches.match(e.request).then(m => m || caches.match('./'))));
}});
""")
def icon(size, pad):
    """The mark: sequencer steps. Drawn at 4x, then reduced, for clean edges. Same shapes as .mark in src/app.html."""
    S = size * 4; im = Image.new('RGB', (S, S), (18, 20, 23)); d = ImageDraw.Draw(im); k = S * (1 - 2 * pad) / 34; o = S * pad
    for x, y, w, h, c in [(2, -1, 23, 6, (255, 106, 61)), (2, 6.5, 8.5, 6, (255, 106, 61)), (23.5, 6.5, 8.5, 6, (255, 193, 69)), (2, 14, 8.5, 6, (255, 193, 69)), (12, 14, 13, 6, (243, 245, 247)), (2, 21.5, 8.5, 6, (37, 205, 184)), (23.5, 21.5, 8.5, 6, (255, 193, 69)), (2, 29, 23, 6, (37, 205, 184))]:
        d.rounded_rectangle([o + x * k, o + y * k, o + (x + w) * k, o + (y + h) * k], radius=min(2.6, w / 3.2) * k, fill=c)
    return im.resize((size, size), Image.LANCZOS)
icon(192, .2).save(os.path.join(out, 'icon-192.png')); icon(512, .2).save(os.path.join(out, 'icon-512.png'))
icon(512, .28).save(os.path.join(out, 'icon-maskable-512.png')); icon(180, .2).save(os.path.join(out, 'apple-touch-icon.png'))
open(os.path.join(out, '.nojekyll'), 'w').close()
print('built', ver)
