// Runs the real worker code on this computer, with Node's SQLite in place of Cloudflare's.
const fs=require('fs'),path=require('path'),http=require('http'),{DatabaseSync}=require('node:sqlite'),{pathToFileURL}=require('url');
const dist=path.join(__dirname,'../dist'),TYPES={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
function headers(){const t=fs.readFileSync(path.join(__dirname,'../app/_headers'),'utf8').split('\n'),o={};for(const l of t){if(/^\S/.test(l)&&l!=='/budgetto/*')break;const m=/^\s+([\w-]+): (.+)$/.exec(l);if(m)o[m[1]]=m[2]}return o}
async function makeEnv(vars={}){
  const{default:worker,Space}=await import(pathToFileURL(path.join(__dirname,'../worker/index.mjs')));
  const live=new Map(),space=name=>{if(!live.has(name)){const d=new DatabaseSync(':memory:');live.set(name,new Space({storage:{sql:{exec:(q,...a)=>{const s=d.prepare(q),rows=/^\s*SELECT/i.test(q)?s.all(...a):(s.run(...a),[]);return{toArray:()=>rows}}},transactionSync:f=>f()}}))}return live.get(name)};
  const env={...vars,SPACES:{idFromName:n=>n,get:n=>({fetch:(u,i)=>space(n).fetch(new Request(u,i))})},ASSETS:{fetch:async r=>{
    let p=new URL(r.url).pathname;if(p==='/budgetto')return new Response(null,{status:307,headers:{location:'/budgetto/'}});
    if(!p.startsWith('/budgetto/'))return new Response('not found',{status:404});
    p=path.join(dist,p.slice(10)||'index.html');if(!p.startsWith(dist)||!fs.existsSync(p)||fs.statSync(p).isDirectory())return new Response('not found',{status:404});
    return new Response(fs.readFileSync(p),{headers:{'content-type':TYPES[p.split('.').pop()]||'application/octet-stream',...headers()}})}}};
  return{fetch:r=>worker.fetch(r,env),live};
}
async function serve(port,vars){
  const app=await makeEnv(vars);
  const srv=http.createServer(async(q,s)=>{const b=[];for await(const c of q)b.push(c);
    const r=await app.fetch(new Request(`http://${q.headers.host}${q.url}`,{method:q.method,headers:q.headers,body:b.length?Buffer.concat(b):undefined}));
    s.writeHead(r.status,Object.fromEntries(r.headers));s.end(Buffer.from(await r.arrayBuffer()))});
  await new Promise(ok=>srv.listen(port,ok));return{srv,app};
}
module.exports={makeEnv,serve};
