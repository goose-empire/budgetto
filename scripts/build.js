// Copies app/ to dist/ and stamps the service worker with a version made from the files themselves.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.join(__dirname,'..'),app=path.join(root,'app'),dist=path.join(root,'dist');
fs.rmSync(dist,{recursive:true,force:true});fs.cpSync(app,dist,{recursive:true});
const list=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(path.join(d,e.name)):[path.join(d,e.name)]);
const files=list(dist).map(f=>path.relative(dist,f).split(path.sep).join('/')).filter(f=>!/^(sw\.js|_headers|fonts\/OFL\.txt|icons\/(full|maskable|mono|logo)\.svg)$/.test(f)).sort();
const h=crypto.createHash('sha256');for(const f of files)h.update(f).update(fs.readFileSync(path.join(dist,f)));
const sw=path.join(dist,'sw.js'),src=fs.readFileSync(sw,'utf8');h.update(src);
const version=h.digest('hex').slice(0,12);
fs.writeFileSync(sw,src.replace('__VERSION__',version).replace('__FILES__',JSON.stringify(['./',...files.filter(f=>f!=='index.html')])));
console.log(`dist ready, version ${version}, ${files.length} files`);
