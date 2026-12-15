// Generated from the public field calendar shell.
const assets={"annual-files.js": "sha256-avSSyGHigoifm7Nx1pqNxHbR3aoh4MT/Fv6znWBTPdE=", "annual.js": "sha256-HxTrWN3Y+4NVHD63YqtqFtcJMN5Fy1osfxBSs6alwTE=", "backup.js": "sha256-DrshlelWeaAZmxXzxQ8LlXMwTwWEn2Mft0fEBTOVxUQ=", "bank-session.js": "sha256-WNY6W+BlQhashmamx9mvyWtBZ3SyMdU506NjfF76Ogk=", "calendar.css": "sha256-lAS7h9yDeTJaxnZ0V1vxcbcHIirKB5cLQEv/GlBPo+s=", "calendar.js": "sha256-aOnp3Se6tb17M9H5GELMwMCnJTHdEGT5PnoF9wjWzGg=", "device-settings.js": "sha256-Zf2HbYQ6D5LivpKtChgk2NAt/A/QADVPfapj11Y8K4c=", "drafts.js": "sha256-JnZgKK2ghj03FnCW9jU7D4oz9c1tPC6w/BjPZClbCMs=", "entry.js": "sha256-X4MyhrXpm/AxikILTvivotqetpiu7YZe/P7g2LYz7Wg=", "expenses.js": "sha256-/SzYcGyZO4xlQKpc62BelgrLLPerjWkTpaFgc872rEs=", "experience.css": "sha256-Bqi/U38NluDCDpOGZGNPzLbT2ramX91lFOciOwo50yQ=", "experience.js": "sha256-cRpmQt+0KE3I1j2rdHr/el/hBLbiBO2g++p/8w2ctW0=", "guide.js": "sha256-ts+yeox1HsL9nU76bSSSXiMPMpr7ZgUJk5Lzx1WT4GM=", "manifest.webmanifest": "sha256-A7p2zPiUqmIe4F2VcsM7gdals0Max1PwK0SxccAh1gc=", "month-board.js": "sha256-ytohVc1bHgX761/M35i/lszbc1nxS4tACSm2m0ny2z4=", "rates.csv": "sha256-wVPBNYnK32ogm2WFh9toGpPK5QJi38njwdU00m75B4o=", "receipt-archive.js": "sha256-FPmmp2ifQRrbgZKMmK8srUiMkeQf38+VfbeOrWNtT8c=", "receipt-store.js": "sha256-d0RzJ8cFWrGCIXy9LJ4iw9yOE0KzPmU87bQTH2pf4kQ=", "receipts.js": "sha256-K2D6uhdRTh+J/Jk+lcyujug7fcMZBn1egTDqogMKFe8=", "record-store.js": "sha256-oSEggMpGcmlYGtFv4WYzOE/z2nXkeN75ZDxq/9J7Rro=", "record-values.js": "sha256-lBZtdcLUikCH1aDSATARDAp6u96FKkYz81DkBvtiyOE=", "rules.json": "sha256-r/RcaJHYHhLsOydv79XwSiHjKZqw4JCLyuKWTJ2b0S0=", "teal-192.png": "sha256-60smUK0Q4Fy+AXzIP4hcx77S9ERhyaYnHkwkiTddTSs=", "teal-512.png": "sha256-gZs4ETgGGZ1ko1LcGfrRMtrSodovs3jQz+z1X+ttgJE=", "teal-maskable-512.png": "sha256-DBZEgbfDXZKNKWxFDSZsAB+ptoAYb04gNFfbeZKOl40="};
const prefix="fieldcal-shell:"+encodeURIComponent(self.registration.scope)+":";
const cacheName=prefix+"0603b438c76b";
const urls=new Map(Object.entries(assets).map(([file,integrity])=>[
  new URL(file,self.registration.scope).href,integrity
]));
const entry=new URL("index.html",self.registration.scope).href;
const marker='<meta name="fieldcal-release" content="0603b438c76b">';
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
