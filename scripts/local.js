// Runs the real worker code on this computer, with Node's SQLite in place of Cloudflare's.
const fs=require('fs'),path=require('path'),http=require('http'),{DatabaseSync}=require('node:sqlite'),{pathToFileURL}=require('url');
const dist=path.join(__dirname,'../dist'),TYPES={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
async function makeEnv(vars={}){
  const{default:worker,Space}=await import(pathToFileURL(path.join(__dirname,'../worker/index.mjs')));
  const live=new Map(),space=name=>{if(!live.has(name)){const d=new DatabaseSync(':memory:');live.set(name,new Space({storage:{sql:{exec:(q,...a)=>{const s=d.prepare(q),rows=/^\s*SELECT/i.test(q)?s.all(...a):(s.run(...a),[]);return{toArray:()=>rows}}},transactionSync:f=>f()}}))}return live.get(name)};
  const env={...vars,SPACES:{idFromName:n=>n,get:n=>({fetch:(u,i)=>space(n).fetch(new Request(u,i))})}};
  return{fetch:r=>worker.fetch(r,env),live};
}
// The app as GitHub Pages serves it.
function file(url){
  let p=new URL(url,'http://x').pathname;if(p==='/budgetto')return[301,{location:'/budgetto/'}];
  p=path.join(dist,p.endsWith('/')?p+'index.html':p);if(!p.startsWith(dist)||!fs.existsSync(p)||fs.statSync(p).isDirectory())return[404,{}];
  return[200,{'content-type':TYPES[p.split('.').pop()]||'application/octet-stream'},fs.readFileSync(p)];
}
async function serve(port){
  const pages=http.createServer((q,s)=>{const[c,h,b]=file(q.url);s.writeHead(c,h);s.end(b)});await new Promise(ok=>pages.listen(port,ok));
  const app=await makeEnv({ORIGINS:'http://localhost:'+port});
  const srv=http.createServer(async(q,s)=>{const b=[];for await(const c of q)b.push(c);
    const r=await app.fetch(new Request(`http://${q.headers.host}${q.url}`,{method:q.method,headers:q.headers,body:b.length?Buffer.concat(b):undefined}));
    s.writeHead(r.status,Object.fromEntries(r.headers));s.end(Buffer.from(await r.arrayBuffer()))});
  await new Promise(ok=>srv.listen(port+1,ok));return{srv,pages,app};
}
module.exports={makeEnv,serve};
