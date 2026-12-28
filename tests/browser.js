// The whole app in a real browser: first start, offline, backup, and two devices in sync. All data here is made up.
const{chromium}=require(process.env.PLAYWRIGHT||'playwright'),fs=require('fs'),path=require('path'),{serve}=require('../scripts/local');
const A=(x,m)=>{console.log(x?'ok  ':'FAIL',m);if(!x)process.exitCode=1},U='http://localhost:8788/budgetto/',shots=path.join(__dirname,'shots');fs.mkdirSync(shots,{recursive:true});
const demo={app:'budgetto',version:1,docs:{'history/2026-11':{rows:[{id:'h1',n:'Salary',a:2500,c:'Work',s:'fixed',t:'',k:''},{id:'h2',n:'Rent',a:-900,c:'Household',s:'fixed',t:'',k:''},{id:'h3',n:'Supermarket',a:-320,c:'Food',s:'daily',t:'',k:''}]},'history/2026-12':{rows:[{id:'d1',n:'Salary',a:2500,c:'Work',s:'fixed',t:'',k:''},{id:'d2',n:'Rent',a:-900,c:'Household',s:'fixed',t:'',k:''}]},'fixed/rent':{n:'Rent',a:-900,c:'Household'}}};
(async()=>{
  const pages=await serve(8788),b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME,args:['--no-sandbox']}:{});
  const device=async(w,h)=>{const x=await b.newContext({viewport:{width:w,height:h},reducedMotion:'reduce',serviceWorkers:'allow',timezoneId:'Europe/Berlin',permissions:['clipboard-read','clipboard-write']}),p=await x.newPage();await x.route('https://accounts.google.com/**',google);p.setDefaultTimeout(6000);
    p.on('pageerror',e=>A(false,'page error '+e.message));p.on('console',m=>{if(/Content Security|Refused/.test(m.text()))A(false,m.text())});await p.clock.setFixedTime(new Date('2026-12-28T10:00:00Z'));return{x,p,sum:()=>p.textContent('#sum'),add:async t=>{await p.click('nav [data-tab=list]');await p.fill('#qi',t);await p.press('#qi','Enter');await p.waitForFunction(()=>!document.querySelector('#qi').value)},shot:n=>p.screenshot({path:`${shots}/${n}.png`,animations:'disabled'})}};
  // Stands in for Google's page: signs in at once and sends the browser back.
  const google=(r,q)=>{const u=new URL(q.url()).searchParams,j=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),t=[j({alg:'none'}),j({iss:'https://accounts.google.com',sub:'one',email:'one@example.com',email_verified:true,nonce:u.get('nonce')}),''].join('.');return r.fulfill({contentType:'text/html',body:`<script>location.replace(${JSON.stringify(u.get('redirect_uri')+(deny?'#error=access_denied':'#state='+u.get('state')+'&id_token='+t))})</script>`})};let deny=false;
  const pc=await device(1280,860),ph=await device(390,844);
  await pc.p.goto(U);await pc.p.waitForSelector('#app:not([hidden])');A((await pc.p.textContent('#due')).includes('Welcome'),'first start');await pc.shot('welcome');
  await pc.p.click('nav [data-tab=settings]');A(await pc.p.isHidden('#shotbox'),'screenshot reading only inside Claude');
  await pc.p.setInputFiles('#file',{name:'budget.csv',mimeType:'text/csv',buffer:Buffer.from('\uFEFF"Month","Date","Type","Position","Amount"\n"2026-12","","Expense","Rent","-900.00"')});await pc.p.waitForFunction(()=>document.querySelector('#review').textContent.includes('Save a backup'));A(true,'own CSV export is explained');
  await pc.p.setInputFiles('#file',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(demo))});await pc.p.waitForSelector('#v-list:not([hidden])');A((await pc.sum()).includes('1,600.00'),'backup loaded');
  await pc.add('lidl 10');A((await pc.sum()).includes('1,590.00'),'expense saved');
  await pc.p.reload();await pc.p.waitForSelector('#app:not([hidden])');A((await pc.sum()).includes('1,590.00'),'kept after reload');
  A(await pc.p.evaluate(async()=>(await fetch('manifest.webmanifest')).ok&&!!(await navigator.serviceWorker.ready).active),'manifest and offline worker');
  await pc.p.click('nav [data-tab=list]');await pc.p.setViewportSize({width:390,height:844});await pc.p.fill('#qi','sofa 300');await pc.p.click('[data-act=qmore]');await pc.p.waitForSelector('#dlg[open] #fsw');await pc.shot('add');A(await pc.p.evaluate(()=>document.querySelector('#fn').getBoundingClientRect().bottom<document.querySelector('#fa').getBoundingClientRect().top),'What comes before Amount');await pc.p.locator('#fsw').setChecked(true);await pc.p.waitForTimeout(300);await pc.shot('add-instalments');
  A(await pc.p.evaluate(()=>{const r=document.querySelector('#fi').getBoundingClientRect(),n=document.querySelector('#fk').getBoundingClientRect();return n.bottom<=r.top&&r.top>=0&&r.bottom<=document.querySelector('#f .act').getBoundingClientRect().top}),'instalments are last and fully visible');await pc.p.click('#f [data-act=close]');await pc.p.fill('#qi','');await pc.p.setViewportSize({width:1280,height:860});
  await pc.p.click('nav [data-tab=budget]');await pc.p.locator('#v-budget .cat').first().click();await pc.p.waitForSelector('#dlg[open] .eu');await pc.shot('limit');await pc.p.click('#f [data-act=close]');
  // fixed costs are checked off once charged
  await pc.p.click('nav [data-tab=list]');await pc.p.click('[data-chap=fixed]');const fixedSub=()=>pc.p.textContent('[data-chap=fixed] small');A(await fixedSub()==='0 of 1 charged','fixed cost waits for a check');
  await pc.p.click('[data-tick]');await pc.p.waitForSelector('[data-tick][aria-pressed=true]');A(await fixedSub()==='All charged'&&(await pc.sum()).includes('1,590.00'),'checked, money left stays the same');await pc.shot('ticked');
  await pc.p.click('[data-chap=fixed] ~ .cb .prow .row');await pc.p.fill('#fk','x');await pc.p.click('#f .act .btn:last-child');await pc.p.waitForSelector('#dlg:not([open])',{state:'attached'});A(await fixedSub()==='All charged','editing keeps the check');
  await pc.p.click('[data-tick]');await pc.p.waitForSelector('[data-tick][aria-pressed=false]');await pc.p.click('[data-tick]');await pc.p.waitForSelector('[data-tick][aria-pressed=true]');A(true,'check can be taken back');await pc.p.reload();await pc.p.waitForSelector('#app:not([hidden])');A(await fixedSub()==='All charged','check is kept');
  // sync
  const synced=d=>d.p.waitForFunction(()=>typeof Store==='object'&&Store.state==='idle'),login=async d=>{await d.p.click('[data-act=signin]');await synced(d);await d.p.waitForSelector('#v-list:not([hidden])')};
  await pc.p.click('nav [data-tab=settings]');await pc.shot('settings');
  deny=true;await pc.p.click('[data-act=signin]');await pc.p.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('cancelled'));A(!pc.p.url().includes('#'),'cancelled sign-in changes nothing');deny=false;await pc.p.click('nav [data-tab=settings]');
  await login(pc);await pc.p.click('nav [data-tab=settings]');A((await pc.p.textContent('#devrows')).includes('one@example.com')&&!pc.p.url().includes('#'),'signed in, token gone from the address');await pc.p.goto(U+'?x=1#state=x&id_token=a.b.c');await pc.p.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('not finished'));A(true,'a foreign sign-in link is refused');await pc.p.click('nav [data-tab=settings]');await pc.shot('signed-in');
  await ph.p.goto(U);await ph.p.waitForSelector('#due [data-act=signin]');await ph.shot('welcome-phone');await login(ph);
  A((await ph.sum()).includes('1,590.00'),'phone has the budget');await ph.shot('phone');await ph.add('dm 5');await ph.p.waitForTimeout(1300);await synced(ph);await pc.p.evaluate(()=>Store.sync());await pc.p.click('nav [data-tab=list]');A((await pc.sum()).includes('1,585.00'),'phone to PC');
  // offline on both sides, then together again
  await ph.x.setOffline(true);await ph.p.reload();await ph.p.waitForSelector('#app:not([hidden])');A((await ph.sum()).includes('1,585.00'),'opens offline');await ph.add('kiosk 3');await pc.add('bakery 2');await pc.p.waitForTimeout(1200);
  await ph.x.setOffline(false);await ph.p.evaluate(()=>Store.sync());await ph.p.evaluate(()=>Store.sync());await pc.p.evaluate(()=>Store.sync());A((await ph.sum()).includes('1,580.00')&&(await pc.sum()).includes('1,580.00'),'both catch up');
  // delete travels too
  await pc.p.click('#toast button');await pc.p.waitForTimeout(1300);await ph.p.evaluate(()=>Store.sync());A((await ph.sum()).includes('1,582.00'),'undo reaches the phone '+await ph.sum());
  // the rules: strangers get nothing, owners cannot overwrite newer changes with older ones
  const J={'content-type':'application/json'},DB='http://127.0.0.1:8085/v1/projects/demo-budgetto/databases/(default)/documents';
  const who=async sub=>{const r=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo',{method:'POST',headers:J,body:JSON.stringify({postBody:'providerId=google.com&id_token='+encodeURIComponent(JSON.stringify({sub,email:sub+'@example.com',email_verified:true})),requestUri:'http://localhost',returnSecureToken:true})})).json();return{uid:r.localId,h:{...J,authorization:'Bearer '+r.idToken}}};
  const one=await who('one'),two=await who('two'),list=h=>fetch(`${DB}/users/${one.uid}/docs`,{headers:h}).then(r=>r.status);
  A(await list(one.h)===200&&await list(two.h)===403&&await list(J)===403,'only the owner can read');
  const put=(h,ts,id='fixed%252Frent')=>fetch(`${DB}:commit`,{method:'POST',headers:h,body:JSON.stringify({writes:[{update:{name:`projects/demo-budgetto/databases/(default)/documents/users/${one.uid}/docs/${decodeURIComponent(id)}`,fields:{p:{stringValue:'fixed/rent'},v:{stringValue:'{}'},ts:{integerValue:String(ts)}}},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]}]})}).then(r=>r.status);
  A(await put(two.h,9e14)===403&&await put(one.h,1)===403&&await put(one.h,9e14)===200,'only the owner can write, and nothing older');
  // signing out leaves nothing behind
  await ph.p.click('nav [data-tab=settings]');await ph.p.click('[data-act=account]');await ph.shot('account');await ph.p.click('[data-act=signout]');await ph.p.waitForSelector('#due [data-act=signin]');
  A(await ph.p.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('budgetto');r.onsuccess=()=>{const q=r.result.transaction('docs').objectStore('docs').count();q.onsuccess=()=>ok(q.result)}}))===0,'signing out empties the device');
  await login(ph);A((await ph.sum()).includes('1,582.00'),'signing in brings it back');
  await b.close();pages.close();
})().catch(e=>{console.log(e);process.exit(1)});
