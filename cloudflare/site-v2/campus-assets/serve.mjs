// Serve only the two immutable owner-approved public image files.
export function createCampusAssetWorker(images){
 return {async fetch(request){
  const path=new URL(request.url).pathname;
  if(!Object.hasOwn(images,path))return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
  if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405,headers:{"Allow":"GET, HEAD","Cache-Control":"no-store"}});
  const bytes=images[path];
  return new Response(request.method==="HEAD"?null:bytes,{headers:{
   "Content-Type":"image/webp","Content-Length":String(bytes.byteLength),
   "Cache-Control":"public,max-age=31536000,immutable","X-Content-Type-Options":"nosniff",
   "Cross-Origin-Resource-Policy":"same-origin"
  }});
 }};
}
