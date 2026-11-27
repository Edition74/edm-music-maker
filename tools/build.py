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
  '<meta name="theme-color" content="#2a1a12"><meta name="description" content="Learn to make electronic music, one step at a time.">'
  '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png">'
  '<link rel="apple-touch-icon" href="apple-touch-icon.png">'
  '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="EDM Maker">'
  '<style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>')
sw_reg = ("<script>if('serviceWorker' in navigator&&location.protocol==='https:'){"
  "let r=!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(r)return;r=true;location.reload()});"
  "addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(g=>g.update()).catch(()=>{}))}</script>")
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(head + src + sw_reg + '</body></html>')
json.dump({"name": "EDM Music Maker", "short_name": "EDM Maker", "start_url": "./", "scope": "./", "display": "standalone",
  "orientation": "any", "background_color": "#2a1a12", "theme_color": "#2a1a12",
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
    im = Image.new('RGB', (size, size), (42, 26, 18)); d = ImageDraw.Draw(im)
    cols = [(201, 74, 42), (226, 122, 43), (227, 168, 52), (138, 154, 74)]
    inner = size * (1 - 2 * pad); x0 = size * pad; bw = inner / 4 * .62; gap = inner / 4
    for i, c in enumerate(cols):
        x = x0 + i * gap + (gap - bw) / 2; h = inner * (.55 + .15 * ((i + 1) % 2)); y = size / 2 - h / 2
        d.rounded_rectangle([x, y, x + bw, y + h], radius=bw / 2, fill=c)
    return im
icon(192, .16).save(os.path.join(out, 'icon-192.png')); icon(512, .16).save(os.path.join(out, 'icon-512.png'))
icon(512, .26).save(os.path.join(out, 'icon-maskable-512.png')); icon(180, .14).save(os.path.join(out, 'apple-touch-icon.png'))
open(os.path.join(out, '.nojekyll'), 'w').close()
print('built', ver)
