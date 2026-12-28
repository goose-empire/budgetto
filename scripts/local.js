const fs=require('fs'),path=require('path'),http=require('http');
const dist=path.join(__dirname,'../dist'),TYPES={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
// The app as GitHub Pages serves it.
function file(url){
  let p=new URL(url,'http://x').pathname;if(p==='/budgetto')return[301,{location:'/budgetto/'}];
  p=path.join(dist,p.endsWith('/')?p+'index.html':p);if(!p.startsWith(dist)||!fs.existsSync(p)||fs.statSync(p).isDirectory())return[404,{}];
  return[200,{'content-type':TYPES[p.split('.').pop()]||'application/octet-stream'},fs.readFileSync(p)];
}
async function serve(port){
  const pages=http.createServer((q,s)=>{const[c,h,b]=file(q.url);s.writeHead(c,h);s.end(b)});await new Promise(ok=>pages.listen(port,ok));
  return pages;
}
module.exports={serve};
