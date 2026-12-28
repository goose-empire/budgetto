// The whole app in a real browser: first start, offline, backup, and two devices in sync. All data here is made up.
const{chromium}=require(process.env.PLAYWRIGHT||'playwright'),fs=require('fs'),path=require('path'),{serve}=require('../scripts/local');
const A=(x,m)=>{console.log(x?'ok  ':'FAIL',m);if(!x)process.exitCode=1},U='http://localhost:8788/budgetto/',shots=path.join(__dirname,'shots');fs.mkdirSync(shots,{recursive:true});
const demo={app:'budgetto',version:1,docs:{'history/2026-11':{rows:[{id:'h1',n:'Salary',a:2500,c:'Work',s:'fixed',t:'',k:''},{id:'h2',n:'Rent',a:-900,c:'Household',s:'fixed',t:'',k:''},{id:'h3',n:'Supermarket',a:-320,c:'Food',s:'daily',t:'',k:''}]},'history/2026-12':{rows:[{id:'d1',n:'Salary',a:2500,c:'Work',s:'fixed',t:'',k:''},{id:'d2',n:'Rent',a:-900,c:'Household',s:'fixed',t:'',k:''}]},'fixed/rent':{n:'Rent',a:-900,c:'Household'}}};
(async()=>{
  const{srv,pages,app}=await serve(8788),b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME,args:['--no-sandbox']}:{});
  const device=async(w,h)=>{const x=await b.newContext({viewport:{width:w,height:h},reducedMotion:'reduce',timezoneId:'Europe/Berlin',permissions:['clipboard-read','clipboard-write']}),p=await x.newPage();p.setDefaultTimeout(6000);
    p.on('pageerror',e=>A(false,'page error '+e.message));p.on('console',m=>{if(/Content Security|Refused/.test(m.text()))A(false,m.text())});await p.clock.setFixedTime(new Date('2026-12-28T10:00:00Z'));return{x,p,sum:()=>p.textContent('#sum'),add:async t=>{await p.click('nav [data-tab=list]');await p.fill('#qi',t);await p.press('#qi','Enter');await p.waitForFunction(()=>!document.querySelector('#qi').value)},shot:n=>p.screenshot({path:`${shots}/${n}.png`,animations:'disabled'})}};
  const pc=await device(1280,860),ph=await device(390,844);
  await pc.p.goto(U);await pc.p.waitForSelector('#app:not([hidden])');A((await pc.p.textContent('#due')).includes('Welcome'),'first start');await pc.shot('welcome');
  await pc.p.click('nav [data-tab=settings]');A(await pc.p.isHidden('#shotbox'),'screenshot reading only inside Claude');
  await pc.p.setInputFiles('#restore',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(demo))});await pc.p.waitForSelector('#v-list:not([hidden])');A((await pc.sum()).includes('1,600.00'),'backup loaded');
  await pc.add('lidl 10');A((await pc.sum()).includes('1,590.00'),'expense saved');
  await pc.p.reload();await pc.p.waitForSelector('#app:not([hidden])');A((await pc.sum()).includes('1,590.00'),'kept after reload');
  A(await pc.p.evaluate(async()=>(await fetch('manifest.webmanifest')).ok&&!!(await navigator.serviceWorker.ready).active),'manifest and offline worker');
  // sync
  await pc.p.click('nav [data-tab=settings]');await pc.shot('settings');await pc.p.click('[data-act=syncon]');await pc.p.waitForSelector('.qr');await pc.shot('pair');
  const code=(await pc.p.textContent('.code')).replace(/\s/g,'');A(code.length===26,'code made');await pc.p.click('#f .act [data-act=close]');
  await ph.p.goto(U+'#sync='+code);await ph.p.waitForSelector('#dlg[open] #fl');A(!ph.p.url().includes(code),'code leaves the address bar');await ph.p.click('#f .act .btn:last-child');await ph.p.waitForSelector('#dlg:not([open])',{state:'attached'});
  A((await ph.sum()).includes('1,590.00'),'phone has the budget');await ph.shot('phone');
  await ph.add('dm 5');await ph.p.waitForTimeout(1300);await pc.p.evaluate(()=>Store.sync());await pc.p.click('nav [data-tab=list]');A((await pc.sum()).includes('1,585.00'),'phone to PC');
  // offline on both sides, then together again
  await ph.x.setOffline(true);await ph.p.reload();await ph.p.waitForSelector('#app:not([hidden])');A((await ph.sum()).includes('1,585.00'),'opens offline');await ph.add('kiosk 3');await pc.add('bakery 2');await pc.p.waitForTimeout(1200);
  await ph.x.setOffline(false);await ph.p.evaluate(()=>Store.sync());await ph.p.evaluate(()=>Store.sync());await pc.p.evaluate(()=>Store.sync());A((await ph.sum()).includes('1,580.00')&&(await pc.sum()).includes('1,580.00'),'both catch up');
  // delete travels too
  await pc.p.click('#toast button');await pc.p.waitForTimeout(1300);await ph.p.evaluate(()=>Store.sync());A((await ph.sum()).includes('1,582.00'),'undo reaches the phone '+await ph.sum());
  const blobs=[...app.live.values()].flatMap(s=>s.all('SELECT data FROM docs')).map(r=>Buffer.from(r.data,'base64').toString('latin1')).join('');A(blobs.length>0&&!/Rent|lidl|Salary|"a"/i.test(blobs),'server holds nothing readable');
  await b.close();srv.close();pages.close();
})().catch(e=>{console.log(e);process.exit(1)});
