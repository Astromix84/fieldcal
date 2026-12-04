// Generated from the public field calendar shell.
const assets={"annual-files.js": "sha256-BmOdBThmVVTKkUFV2hb5gBOzWmSs501KEtUbIOcS/n8=", "annual.js": "sha256-uZFHjPImoQ0K268okPNd4dNmVp8KybSfCLs0z55EC90=", "calendar.css": "sha256-SEyeJIGjeDNqeAsGl5KrRxBrhsb+3YvRg9EX0WxD/6U=", "calendar.js": "sha256-pmj8YL4AvquWCSO7DRN0cAOxMUHX2YfPbW4xSzif1tw=", "icon-192.png": "sha256-hHCA+VAM5xMnzlsoQRjRwj+ePpvEuXhfmTdjmx6mZ6c=", "icon-512.png": "sha256-WZvbH/6yUC5fFwr0MUUCA+t+YoQAPzh3cpCEAKVntPI=", "icon-maskable-512.png": "sha256-jNOcfD7SlQrkpGyOGBJR/K2pFherJ7LMhOP1HoYI0X0=", "manifest.webmanifest": "sha256-ivOBTmdQdLiVQlSTxD33atGDN/odpgPrkRlV9YCP+bQ=", "rates.csv": "sha256-+SY7aLwuLkII0qRrtxy9WwKE2oiyO5fmscKd70xt6Wo=", "rules.json": "sha256-CksBMsCE4571RyxAtnqEdvubjK8zR7/yMBG6oFOA2uo="};
const prefix="fieldcal-shell:"+encodeURIComponent(self.registration.scope)+":";
const cacheName=prefix+"6aeacfac0f07";
const urls=new Map(Object.entries(assets).map(([file,integrity])=>[
  new URL(file,self.registration.scope).href,integrity
]));
const entry=new URL("index.html",self.registration.scope).href;
const marker='<meta name="fieldcal-release" content="6aeacfac0f07">';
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
