// Generated from the public field calendar shell.
const assets={"annual-files.js": "sha256-WsP7Law/INFyan/xL1Y1s2nAn4QJoAqFrijaxTVqe3k=", "annual.js": "sha256-MQQRPVpU/ELGOYPF0H2hoABgHIUNYTWQWKXQry8FWKI=", "backup.js": "sha256-YyDdm1cheXYP/ODQWlymWbKfM13wmFJs+gAoWlAwJfw=", "bank-session.js": "sha256-qyTNTGJB/x+9iOxbaPvSGlXNkWT1x8uyeL2Eun2qQMI=", "calendar.css": "sha256-5YrcByJreUg9o6wyRtUDav3m63Zh79qvrkZdgunsbhU=", "calendar.js": "sha256-DCIpa52R/KtRcL5WlI92aMrSflPSSdXzSMwRQRkOraM=", "device-settings.js": "sha256-C1ra/bBYLvMXY6PGY9k+0YKqzhZ9nIL/ET2ZzFdzd0U=", "drafts.js": "sha256-oEfFzklSmsGs4QJK9+S3mB/lddh1gFYbXHG51Ut+zuc=", "entry.js": "sha256-gyt0eAdq6x4TbsanXxgfOKl30vNFO7Xy4trdxrB6sDs=", "expenses.js": "sha256-JIr3fl0QTUKRYLK5h5Q/rE1A62gfnM3uSoI/HmF7bG8=", "experience.css": "sha256-vRPfZ9aXY5v7nIDI3TqhYFB/e2vdazYYrdaeYs9/a34=", "experience.js": "sha256-V+69yxbylbLvBdigFMZ5E12D3GXEn783t3W4QBE2idI=", "guide.js": "sha256-XJz+funuZiEEWefH0Yd/dPNdEDx8tg88JbKZ/XhIHrI=", "manifest.webmanifest": "sha256-A7p2zPiUqmIe4F2VcsM7gdals0Max1PwK0SxccAh1gc=", "month-board.js": "sha256-IdLaMu649mwWSJPb6r0bKa8qGe97vbEwUcu8dRDUkwU=", "rates.csv": "sha256-wVPBNYnK32ogm2WFh9toGpPK5QJi38njwdU00m75B4o=", "record-store.js": "sha256-eGQHG29ZhGaC8BrLT9LeqgaT+jskgQPqGv20OCLnoqk=", "record-values.js": "sha256-uQfN+Tg14V6mZAp9TCzHca434g+kRnIdx2Qhnsrhg+A=", "rules.json": "sha256-r/RcaJHYHhLsOydv79XwSiHjKZqw4JCLyuKWTJ2b0S0=", "teal-192.png": "sha256-60smUK0Q4Fy+AXzIP4hcx77S9ERhyaYnHkwkiTddTSs=", "teal-512.png": "sha256-gZs4ETgGGZ1ko1LcGfrRMtrSodovs3jQz+z1X+ttgJE=", "teal-maskable-512.png": "sha256-DBZEgbfDXZKNKWxFDSZsAB+ptoAYb04gNFfbeZKOl40="};
const prefix="fieldcal-shell:"+encodeURIComponent(self.registration.scope)+":";
const cacheName=prefix+"6eddd7198059";
const urls=new Map(Object.entries(assets).map(([file,integrity])=>[
  new URL(file,self.registration.scope).href,integrity
]));
const entry=new URL("index.html",self.registration.scope).href;
const marker='<meta name="fieldcal-release" content="6eddd7198059">';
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
