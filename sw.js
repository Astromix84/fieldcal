// Generated from the public field calendar shell.
const assets={"annual-files.js": "sha256-olXaDF5WXwdRrleFdD5kxWh3RNYc2g3n/r8Qikng9pE=", "annual.js": "sha256-DVYjyI6hrJVyB8umPIeCErQnvjueAB6mkuRX92/uB5s=", "backup.js": "sha256-1EPidZSqOKYQkCLgeL2gFpti+mE32zcjIHG3zJndg8E=", "bank-session.js": "sha256-qyTNTGJB/x+9iOxbaPvSGlXNkWT1x8uyeL2Eun2qQMI=", "calendar.css": "sha256-XlPkR5BoMZO4rTgM/vGh7gwPQA72sPjorj65MhiFjfc=", "calendar.js": "sha256-5dcoRgkT5ulvBTK8lnq8sKV22A9j9ExvLusJnNT67Cc=", "device-settings.js": "sha256-C1ra/bBYLvMXY6PGY9k+0YKqzhZ9nIL/ET2ZzFdzd0U=", "drafts.js": "sha256-k7E4D6mqAW/JCQOt1eDEoLIh1cP9ojeIjcVtRHVVT/k=", "entry.js": "sha256-FYHOBrpDa6cesMbYYkDXAuTAkOdvanoaLaBsCUW9jy8=", "expenses.js": "sha256-daROU7QaXQ4Q6UKsjavNT6Mwh3ThacXG/rleiq5P9G0=", "experience.css": "sha256-vRPfZ9aXY5v7nIDI3TqhYFB/e2vdazYYrdaeYs9/a34=", "experience.js": "sha256-avtPPuZEOeiCV3NEArF0pNU/CQ/da3Cpt3LV9HsUul8=", "guide.js": "sha256-jO51EBHf9JRGwVh6JUb/PHXxbYaRp+f7F70KaIe0apU=", "manifest.webmanifest": "sha256-A7p2zPiUqmIe4F2VcsM7gdals0Max1PwK0SxccAh1gc=", "month-board.js": "sha256-IdLaMu649mwWSJPb6r0bKa8qGe97vbEwUcu8dRDUkwU=", "rates.csv": "sha256-wVPBNYnK32ogm2WFh9toGpPK5QJi38njwdU00m75B4o=", "receipt-archive.js": "sha256-cgekqVOf2G6cZ++jaUEK0HzUtGPNexTghKHyCZYoJG0=", "receipt-store.js": "sha256-iPYLR/tsqebxUIiyMlDa9qKCU8cgSdy10Q1QIbCIAUA=", "receipts.js": "sha256-IeNQz7kldyRA3ImPCziCJskP0XE9GFRIDQ8wJRuA0t4=", "record-store.js": "sha256-tI29RCf8Zd8xPQlc4xkBkkLcYe1ETmMRI+r0dPrNKvQ=", "record-values.js": "sha256-uQfN+Tg14V6mZAp9TCzHca434g+kRnIdx2Qhnsrhg+A=", "rules.json": "sha256-r/RcaJHYHhLsOydv79XwSiHjKZqw4JCLyuKWTJ2b0S0=", "teal-192.png": "sha256-60smUK0Q4Fy+AXzIP4hcx77S9ERhyaYnHkwkiTddTSs=", "teal-512.png": "sha256-gZs4ETgGGZ1ko1LcGfrRMtrSodovs3jQz+z1X+ttgJE=", "teal-maskable-512.png": "sha256-DBZEgbfDXZKNKWxFDSZsAB+ptoAYb04gNFfbeZKOl40="};
const prefix="fieldcal-shell:"+encodeURIComponent(self.registration.scope)+":";
const cacheName=prefix+"d39f4d22dafa";
const urls=new Map(Object.entries(assets).map(([file,integrity])=>[
  new URL(file,self.registration.scope).href,integrity
]));
const entry=new URL("index.html",self.registration.scope).href;
const marker='<meta name="fieldcal-release" content="d39f4d22dafa">';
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
