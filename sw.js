// Generated from the public field calendar shell.
const assets={"annual-files.js": "sha256-avSSyGHigoifm7Nx1pqNxHbR3aoh4MT/Fv6znWBTPdE=", "annual.js": "sha256-NF7k382G0qU3JSmuXSuQU8karBrGYFqqTPbjRMxxcnk=", "backup.js": "sha256-UbBCZDowZlLoyfI8kDK+hJSqQzwdyP1FxvQqKs/y7mM=", "bank-session.js": "sha256-zyYJ27dys1jultKDwaAe0MEA47bdOkKpxIWFbEdc/7g=", "calendar-192.png": "sha256-60smUK0Q4Fy+AXzIP4hcx77S9ERhyaYnHkwkiTddTSs=", "calendar-512.png": "sha256-gZs4ETgGGZ1ko1LcGfrRMtrSodovs3jQz+z1X+ttgJE=", "calendar-maskable-512.png": "sha256-DBZEgbfDXZKNKWxFDSZsAB+ptoAYb04gNFfbeZKOl40=", "calendar.css": "sha256-zR1lthZ31tN+52Qc90jrZXEPgsM/BidEhOksgTHkVJc=", "calendar.js": "sha256-33r/8e2yC8ZJzF3+pcdRaADGBICwHgnI9jzGB/1yzeQ=", "device-settings.js": "sha256-a1kU5sNSt3+Mo5yBoWMB+m9NgWXOzIquG3W8fBOyXSA=", "drafts.js": "sha256-5jbIzgyMLlVeQqSt6i2P6nIe3ytItvVAm5mDxGSRxTc=", "entry.js": "sha256-ROzBd4CwSH7j8Y9zRDn29fkt9UiMt1MhVkWIrj4uoMQ=", "expenses.js": "sha256-naGIpyULd4uIbDduTi5MfjJ4Y99S8qVkqrK0bfI6UNs=", "experience.css": "sha256-2b9KLXBbuAjqdn/ExtHxeMV9y2Gyk7AwvYgMgayGL5E=", "experience.js": "sha256-/VSsKbTVG1NUSR6Vq35cNiWMgwr7YgH8kjoBrsmlZqQ=", "guide.js": "sha256-0aDp6G/GfNcZAHXHKG2ry0cPQ5IOO0jP0v8fOsuA9wc=", "manifest.webmanifest": "sha256-Anpob+SOB5Mq7L3gKfihDOAV+8G9c1+Ajhh/PzF41qM=", "month-board.js": "sha256-022eoi3qmOzzww+2cfnkC5Do86/Bj22YDmxU3/Amyfw=", "rates.csv": "sha256-wVPBNYnK32ogm2WFh9toGpPK5QJi38njwdU00m75B4o=", "receipt-archive.js": "sha256-FPmmp2ifQRrbgZKMmK8srUiMkeQf38+VfbeOrWNtT8c=", "receipt-store.js": "sha256-d0RzJ8cFWrGCIXy9LJ4iw9yOE0KzPmU87bQTH2pf4kQ=", "receipts.js": "sha256-W334M3M4GuXESKP4SE2BQ6VYb6bI6hp+10Srm+oCxbI=", "record-store.js": "sha256-31BVN9W9f4IzPjSzyd2Wolz/NmKT8qXzVuJ7bZ09+6U=", "record-values.js": "sha256-DEc2xMagjNz7LA1BZES1Ts55YfgMu89o7WtycLYdz6E=", "rules.json": "sha256-gAUqqG8SYudciHny2dVjGmNIWeJnf+J38ehCOIQ+g1M="};
const prefix="fieldcal-shell:"+encodeURIComponent(self.registration.scope)+":";
const cacheName=prefix+"a5e2ed655f30";
const urls=new Map(Object.entries(assets).map(([file,integrity])=>[
  new URL(file,self.registration.scope).href,integrity
]));
const entry=new URL("index.html",self.registration.scope).href;
const marker='<meta name="fieldcal-release" content="a5e2ed655f30">';
let preparing;
async function checkShell(){
  const cache=await caches.open(cacheName);
  // Save each verified file once. A reset while reading one response should
  // not discard the rest of this release or mark an incomplete install ready.
  for(const [url,integrity] of [[entry,""],...urls]){
    if((await cache.match(url))?.ok)continue;
    for(let attempt=1;attempt<=3;attempt++){
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),5000);
      try{
        const response=await fetch(url,{cache:"reload",integrity,signal:controller.signal});
        if(!response.ok)throw new Error("HTTP "+response.status);
        if(url===entry&&!(await response.clone().text()).includes(marker))throw new Error("shell version mismatch");
        await cache.put(url,response);
        break;
      }catch(error){
        if(attempt===3)throw error;
      }finally{clearTimeout(timeout)}
    }
  }
}
function prepare(){
  if(!preparing)preparing=checkShell().finally(()=>{preparing=null});
  return preparing;
}
self.addEventListener("install",event=>{event.waitUntil(prepare())});
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()){
    if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener("message",event=>{
  if(event.data?.type==="fieldcal-skip-waiting"){
    event.waitUntil(prepare().then(()=>self.skipWaiting()));
    return;
  }
  if(event.data?.type!=="fieldcal-check-offline"||!event.ports.length)return;
  event.waitUntil(prepare().then(()=>event.ports[0].postMessage({ready:true}),
    ()=>event.ports[0].postMessage({ready:false})));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  let key=url.href;
  if(request.mode==="navigate"){
    url.search="";url.hash="";
    if(url.href!==self.registration.scope&&url.href!==entry)return;
    key=entry;
  }
  if(key!==entry&&!urls.has(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const hit=await cache.match(key);
    if(hit)return hit;
    await prepare();
    return await cache.match(key)||Response.error();
  })());
});
