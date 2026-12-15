import { readdirSync, writeFileSync } from "node:fs";
const files = [
  "./",
  "./index.html",
  ...readdirSync("dist/assets").map((f) => "./assets/" + f),
];
writeFileSync(
  "dist/sw.js",
  `const key='geoschema-${Date.now()}'
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(${JSON.stringify(files)})).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('geoschema-')&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET')e.respondWith(caches.match(e.request,{ignoreVary:true,cacheName:key}).then(r=>r||fetch(e.request)))}`,
);
