// Generated from the public field calendar shell.
const assets={"annual-files.js": "sha256-WsP7Law/INFyan/xL1Y1s2nAn4QJoAqFrijaxTVqe3k=", "annual.js": "sha256-XZTEHjBOqBRTbwMgBhFK8c4Pjjl3NUMGNMKuLBc8EEM=", "calendar.css": "sha256-5YrcByJreUg9o6wyRtUDav3m63Zh79qvrkZdgunsbhU=", "calendar.js": "sha256-alwSXfKVmnN99DZwNejbsVSAuSF/HtoL5IUe5XxAlTg=", "entry.js": "sha256-9xqEcNb6QsbGOnIx2wnxCyQGrQRZBD1CAeYw8s3O4w4=", "experience.css": "sha256-ldg9f0rSKMABLj3aKJyJJQdtWkybkC8jkbsaqhqc7sk=", "experience.js": "sha256-iXdNUT0kHBEmb6h5LL2gjMFVVL6BP1qMGtxc8SNee0k=", "guide.js": "sha256-XJz+funuZiEEWefH0Yd/dPNdEDx8tg88JbKZ/XhIHrI=", "manifest.webmanifest": "sha256-A7p2zPiUqmIe4F2VcsM7gdals0Max1PwK0SxccAh1gc=", "month-board.js": "sha256-IdLaMu649mwWSJPb6r0bKa8qGe97vbEwUcu8dRDUkwU=", "rates.csv": "sha256-wVPBNYnK32ogm2WFh9toGpPK5QJi38njwdU00m75B4o=", "rules.json": "sha256-r/RcaJHYHhLsOydv79XwSiHjKZqw4JCLyuKWTJ2b0S0=", "teal-192.png": "sha256-60smUK0Q4Fy+AXzIP4hcx77S9ERhyaYnHkwkiTddTSs=", "teal-512.png": "sha256-gZs4ETgGGZ1ko1LcGfrRMtrSodovs3jQz+z1X+ttgJE=", "teal-maskable-512.png": "sha256-DBZEgbfDXZKNKWxFDSZsAB+ptoAYb04gNFfbeZKOl40="};
const prefix="fieldcal-shell:"+encodeURIComponent(self.registration.scope)+":";
const cacheName=prefix+"6d55829e1e19";
const urls=new Map(Object.entries(assets).map(([file,integrity])=>[
  new URL(file,self.registration.scope).href,integrity
]));
const entry=new URL("index.html",self.registration.scope).href;
const marker='<meta name="fieldcal-release" content="6d55829e1e19">';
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
