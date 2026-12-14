// Generated from the public field calendar shell.
const assets={"annual-files.js": "sha256-WsP7Law/INFyan/xL1Y1s2nAn4QJoAqFrijaxTVqe3k=", "annual.js": "sha256-FP3CU1oopU45zmbATrds1HcLcWdN7A1zsoduSGkX3nw=", "calendar.css": "sha256-iJeKkXEcqkCJmtKSMCd5FrNxep9mtmCJMj4rBlrebvU=", "calendar.js": "sha256-k4VPS0glmfYDe4lZY4hgijkadvmcu+g2mVRNQaKB6W8=", "entry.js": "sha256-/JDLSh41rpwB7ssKordpd3PuFQ4V2llhmVn6iCKdrdI=", "experience.css": "sha256-7r42rJgUSwxAmIL4Q6PKrHwsqPPpcXe42z5lhEF0P2g=", "experience.js": "sha256-8EDhdnP6ynxkONV5owXmeuXnZGzsT18zF7FCrgny0gI=", "guide.js": "sha256-+c7z4/a4xKthWv8/K8tpVBYfLtdIAuoX/R3f11UHSws=", "manifest.webmanifest": "sha256-lolLCw1qk0TScJpSRipkIOtSy3UebSAXNyXmaxuhnzA=", "month-board.js": "sha256-uf5qZRCkBIu/WZaRklCZ1aq7c110d9x8vDURQR96+Dc=", "rates.csv": "sha256-wVPBNYnK32ogm2WFh9toGpPK5QJi38njwdU00m75B4o=", "rules.json": "sha256-r/RcaJHYHhLsOydv79XwSiHjKZqw4JCLyuKWTJ2b0S0=", "teal-192.png": "sha256-eP2VOl/sq4GphGClnEGzs1cu0VL3ujZch+b/DAyzM/U=", "teal-512.png": "sha256-AIpR6RnjKQFY9dv2zjas1yPc29nTAfz7Ule+Vd3OSxY=", "teal-maskable-512.png": "sha256-67tnD49NrxkbDbKTyk4jAMqJF537tL08HcxGPkODcoo="};
const prefix="fieldcal-shell:"+encodeURIComponent(self.registration.scope)+":";
const cacheName=prefix+"e9d116552d5e";
const urls=new Map(Object.entries(assets).map(([file,integrity])=>[
  new URL(file,self.registration.scope).href,integrity
]));
const entry=new URL("index.html",self.registration.scope).href;
const marker='<meta name="fieldcal-release" content="e9d116552d5e">';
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
