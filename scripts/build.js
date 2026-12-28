// Copies app/ to dist/<base>/, adds what only the hosted version needs, and stamps the service worker with a version made from the files.
// budgetto.config.json: base is the folder on the domain, firebase is the web app's config from the Firebase console (null means no sign-in, no sync).
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.join(__dirname,'..'),conf=JSON.parse(fs.readFileSync(path.join(root,'budgetto.config.json'),'utf8')),TEST={apiKey:'demo',projectId:'demo-budgetto',authDomain:'demo-budgetto.firebaseapp.com',emulator:{sub:'one',email:'one@example.com',email_verified:true}};
const fb=process.env.BUDGETTO_TEST?TEST:conf.firebase;
const out=path.join(root,'dist'),dist=path.join(out,conf.base);
fs.rmSync(out,{recursive:true,force:true});fs.cpSync(path.join(root,'app'),dist,{recursive:true});
if(fb&&!(/^[\w-]+$/.test(fb.apiKey)&&/^[\w.-]+$/.test(fb.authDomain)&&fb.projectId))throw Error('firebase needs apiKey, authDomain and projectId');
if(fb)require('esbuild').buildSync({entryPoints:[path.join(root,'cloud/cloud.mjs')],bundle:true,minify:true,format:'iife',globalName:'Cloud',target:'es2021',legalComments:'eof',outfile:path.join(dist,'cloud.js')});
const google=!fb?['','']:[` https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com${fb.emulator?' http://127.0.0.1:9099 http://127.0.0.1:8085':''}`,` script-src 'self' https://apis.google.com; frame-src https://${fb.authDomain}${fb.emulator?' http://127.0.0.1:9099':''};`];
const csp=`default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'${google[0]};${google[1]} object-src 'none'; base-uri 'none'; form-action 'self'`;
const page=path.join(dist,'index.html'),html=fs.readFileSync(page,'utf8'),mark='<meta charset="utf-8">';if(!html.includes(mark))throw Error('index.html has no charset line');
fs.writeFileSync(page,html.replace(mark,`${mark}\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="robots" content="noindex, nofollow">${fb?`\n<meta name="budgetto-firebase" content="${JSON.stringify(fb).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}">`:''}`));
const man=path.join(dist,'manifest.webmanifest');fs.writeFileSync(man,fs.readFileSync(man,'utf8').replace('"id": "/budgetto/"',`"id": "/${conf.base}/"`));
const list=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(path.join(d,e.name)):[path.join(d,e.name)]);
const files=list(dist).map(f=>path.relative(dist,f).split(path.sep).join('/')).filter(f=>!/^(sw\.js|fonts\/OFL\.txt|icons\/(full|maskable|mono|logo)\.svg)$/.test(f)).sort();
const h=crypto.createHash('sha256');for(const f of files)h.update(f).update(fs.readFileSync(path.join(dist,f)));
const sw=path.join(dist,'sw.js'),src=fs.readFileSync(sw,'utf8');h.update(src);
const version=h.digest('hex').slice(0,12);
fs.writeFileSync(sw,src.replace('__VERSION__',version).replace('__FILES__',JSON.stringify(['./',...files.filter(f=>f!=='index.html')])));
console.log(`dist ready, version ${version}, ${files.length} files, sync ${fb?fb.projectId:'off'}`);
