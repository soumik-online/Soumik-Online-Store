// Soumik Billing V38+: public application shell only. No customer data is removed or cached here.
const VERSION=38,CACHE='soumik-billing-shell-v38';
const SCOPE=new URL(self.registration.scope);
const INDEX=new URL('index.html',SCOPE).href;
async function shellVersion(response){
 if(!response?.ok||response.type==='opaque'||!response.headers.get('content-type')?.includes('text/html'))return 0;
 const match=(await response.clone().text()).match(/<meta\s+name="billing-version"\s+content="(\d+)"/i);
 return match?Number(match[1]):0;
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const response=await fetch(INDEX,{cache:'reload'});
  if(await shellVersion(response)<VERSION)throw Error('Deploy V38 index.html before updating sw.js.');
  const cache=await caches.open(CACHE);await cache.put(INDEX,response);
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  // Only public billing-shell caches; IndexedDB, localStorage, auth and drafts remain untouched.
  for(const name of await caches.keys())if(name.startsWith('soumik-billing-shell-')&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==SCOPE.origin||request.mode!=='navigate')return;
 // Never intercept update.html, APIs or arbitrary pages.
 if(url.pathname!==SCOPE.pathname&&url.pathname!==new URL(INDEX).pathname)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{
   const response=await fetch(request,{signal:controller.signal,cache:'no-store'});
   const version=await shellVersion(response),saved=await cache.match(INDEX);
   const cachedVersion=await shellVersion(saved);
   // Forward-compatible: a newer deployed HTML revision may load even before the worker changes.
   if(version>=VERSION&&version>=cachedVersion){await cache.put(INDEX,response.clone());return response;}
   return saved||response;
  }catch(e){return await cache.match(INDEX)||new Response('Connect to the internet to load Soumik Billing once.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}
  finally{clearTimeout(timer)}
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.kind!=='BILLING_SHELL_STATUS'||!event.ports?.[0])return;
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE),response=await cache.match(INDEX),version=await shellVersion(response);
  event.ports[0].postMessage({billingVersion:version,workerVersion:VERSION,ready:version>=VERSION});
 })());
});
