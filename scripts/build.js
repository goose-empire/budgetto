// Copies app/ to dist/<base>/, adds what only the hosted version needs, and stamps the service worker with a version made from the files.
// budgetto.config.json: base is the folder on the domain, sync is the address of the sync server (empty means no sync).
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.join(__dirname,'..'),conf=JSON.parse(fs.readFileSync(path.join(root,'budgetto.config.json'),'utf8')),sync=process.env.BUDGETTO_SYNC??conf.sync;
const out=path.join(root,'dist'),dist=path.join(out,conf.base);
fs.rmSync(out,{recursive:true,force:true});fs.cpSync(path.join(root,'app'),dist,{recursive:true});
if(sync&&!/^https?:\/\/[^\s"'<>]+\/sync$/.test(sync))throw Error('sync must be an address that ends in /sync');
const csp=`default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'${sync?' '+new URL(sync).origin:''}; object-src 'none'; base-uri 'none'; form-action 'self'`;
const page=path.join(dist,'index.html'),html=fs.readFileSync(page,'utf8'),mark='<meta charset="utf-8">';if(!html.includes(mark))throw Error('index.html has no charset line');
fs.writeFileSync(page,html.replace(mark,`${mark}\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="robots" content="noindex, nofollow">\n<meta name="referrer" content="no-referrer">${sync?`\n<meta name="budgetto-sync" content="${sync}">`:''}`));
const man=path.join(dist,'manifest.webmanifest');fs.writeFileSync(man,fs.readFileSync(man,'utf8').replace('"id": "/budgetto/"',`"id": "/${conf.base}/"`));
const list=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(path.join(d,e.name)):[path.join(d,e.name)]);
const files=list(dist).map(f=>path.relative(dist,f).split(path.sep).join('/')).filter(f=>!/^(sw\.js|fonts\/OFL\.txt|icons\/(full|maskable|mono|logo)\.svg)$/.test(f)).sort();
const h=crypto.createHash('sha256');for(const f of files)h.update(f).update(fs.readFileSync(path.join(dist,f)));
const sw=path.join(dist,'sw.js'),src=fs.readFileSync(sw,'utf8');h.update(src);
const version=h.digest('hex').slice(0,12);
fs.writeFileSync(sw,src.replace('__VERSION__',version).replace('__FILES__',JSON.stringify(['./',...files.filter(f=>f!=='index.html')])));
console.log(`dist ready, version ${version}, ${files.length} files, sync ${sync||'off'}`);
