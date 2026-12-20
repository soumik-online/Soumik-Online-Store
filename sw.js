// Soumik Billing V37: cache the public application shell only.
// Auth, invoice APIs, and customer data are never cached via Cache Storage.
const CACHE='soumik-billing-shell-v37';
const SCOPE=new URL(self.registration.scope);
const INDEX=new URL('index.html',SCOPE).href;
async function validShell(response){
 if(!response.ok||response.type==='opaque'||!response.headers.get('content-type')?.includes('text/html'))return false;
 return (await response.clone().text()).includes('name="billing-version" content="37"');
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const response=await fetch(INDEX,{cache:'reload'});
  if(!await validShell(response))throw Error('Upload V37 index.html before sw.js.');
  const cache=await caches.open(CACHE);await cache.put(INDEX,response);
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  // Remove only old caches belonging to this application's shell prefix.
  for(const name of await caches.keys())if(name.startsWith('soumik-billing-shell-')&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==SCOPE.origin||request.mode!=='navigate')return;
 // Only handle the site entry point (root or index.html); never capture arbitrary URLs or API responses.
 if(url.pathname!==SCOPE.pathname&&url.pathname!==new URL(INDEX).pathname)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
  try{
   const response=await fetch(request,{signal:controller.signal,cache:'no-store'});
   if(await validShell(response)){await cache.put(INDEX,response.clone());return response;}
   // Don't overwrite the verified offline shell with a login/error/old deployment.
   const saved=await cache.match(INDEX);return saved||response;
  }catch(e){return await cache.match(INDEX)||new Response('Connect to the internet to load Soumik Billing once.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}
  finally{clearTimeout(timer);}
 })());
});

self.addEventListener('message',event=>{
 if(event.data?.kind!=='BILLING_SHELL_STATUS'||!event.ports?.[0])return;
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE),response=await cache.match(INDEX);
  event.ports[0].postMessage({billingVersion:37,ready:!!response&&await validShell(response)});
 })());
});
