// Storage for the installed app: everything lives on the device (IndexedDB) and works offline.
// Sync is optional: after signing in with Google, the records are also kept in that person's own part of Firestore.
const Store=(()=>{
  const CONF=JSON.parse(document.querySelector('meta[name=budgetto-firebase]')?.content||'null');
  const docs=new Map(),subs=[],listeners=new Set();
  let idb,meta={},cloud=null,state='off',timer,running=null,again=false,bc;

  const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const tx=(names,mode,f)=>new Promise((ok,no)=>{const t=idb.transaction(names,mode);f(t);t.oncomplete=()=>ok();t.onabort=t.onerror=()=>no(t.error||Error($t('The device storage is full or blocked.')))});
  const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');

  /* ---- database with the same small interface the Claude version uses ---- */
  const snap=c=>({docs:[...docs].filter(([p,d])=>p.startsWith(c+'/')&&d.v!==null).map(([p,d])=>({id:p.slice(c.length+1),data:()=>structuredClone(d.v)})),metadata:{fromCache:false}});
  const emit=cs=>{for(const s of subs)if(cs.has(s[0]))s[1](snap(s[0]))};
  async function write(entries,dirty){
    await tx(['docs'],'readwrite',t=>{for(const[p,d]of entries)t.objectStore('docs').put({...d,dirty},p)});
    for(const[p,d]of entries)docs.set(p,{...d,dirty});
    emit(new Set(entries.map(([p])=>p.split('/')[0])));bc?.postMessage(entries.map(e=>e[0]));
    if(dirty)soon();
  }
  const local=(p,v)=>write([[p,{v:v===null?null:structuredClone(v),ts:Math.max(Date.now(),(docs.get(p)?.ts||0)+1)}]],1);
  const newId=()=>hex(crypto.getRandomValues(new Uint8Array(10)));
  const doc=p=>({id:p.split('/')[1],set:v=>local(p,v),delete:()=>local(p,null)});
  const db={doc,collection:c=>({limit(){return this},doc:()=>doc(c+'/'+newId()),onSnapshot(f){subs.push([c,f]);queueMicrotask(()=>f(snap(c)))}})};

  async function open(){
    const r=indexedDB.open('budgetto',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('meta')};idb=await req(r);
    const s=idb.transaction('docs').objectStore('docs'),[ks,vs]=await Promise.all([req(s.getAllKeys()),req(s.getAll())]);ks.forEach((k,i)=>docs.set(k,vs[i]));
    meta=await req(idb.transaction('meta').objectStore('meta').get('sync'))||meta;
    if(!meta.uid||!CONF)meta={};
    if('BroadcastChannel'in self){bc=new BroadcastChannel('budgetto');bc.onmessage=async e=>{if(e.data==='reload')return location.reload();for(const p of e.data){const d=await req(idb.transaction('docs').objectStore('docs').get(p));if(d)docs.set(p,d)}emit(new Set(e.data.map(p=>p.split('/')[0])))}}
    if(meta.uid)sync()
    addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
    setInterval(()=>{if(!document.hidden)sync()},60000);
    navigator.storage?.persist?.().catch(()=>{});
    return db;
  }

  /* ---- sync ---- */
  const set=(s,err)=>{state=s;for(const f of listeners)f(s,err)};
  const saveMeta=()=>tx(['meta'],'readwrite',t=>t.objectStore('meta').put(meta,'sync'));
  const soon=()=>{if(meta.uid){clearTimeout(timer);timer=setTimeout(sync,800)}};
  let loading;
  // Loads Google's part once. A failed load is tried again next time.
  const load=()=>loading||=new Promise((ok,no)=>{const s=document.createElement('script');s.src='cloud.js';s.onload=()=>{try{ok(cloud=Cloud.connect(CONF))}catch(e){no(e)}};s.onerror=()=>no(Error($t('Google sign-in could not be loaded.')));document.head.append(s)}).catch(e=>{loading=null;throw e});
  const say=e=>({'auth/network-request-failed':$t('You are offline. Try again later.'),'auth/configuration-not-found':$t('Google sign-in is not switched on in Firebase yet.'),'auth/operation-not-allowed':$t('Google sign-in is not switched on in Firebase yet.'),'not-found':$t('The Firestore database does not exist yet.'),'auth/admin-restricted-operation':$t('New accounts are switched off for this app.'),'permission-denied':$t('Firebase refused access. Check the Firestore rules.'),'resource-exhausted':$t('The free daily limit is used up. Syncs again tomorrow.'),unavailable:$t('Sync is not reachable.')})[e.code]||(e.code?$t('Sync failed ({0}).',e.code):e.message);
  const mark=async list=>{await tx(['docs'],'readwrite',t=>{for(const[p,d]of list)if(docs.get(p)===d){d.dirty=0;t.objectStore('docs').put(d,p)}})};
  async function round(){
    for(let tries=0;;){
      const begun=Date.now(),[s,n]=meta.since||[0,0];
      // Writes made at the same moment can show up slightly late, so the last seconds are read once more.
      const got=await cloud.pull(meta.settled||!s?[s,n]:[Math.max(0,s-10),n]);
      const inc=got.filter(c=>{const mine=docs.get(c.p);return!mine||c.ts>mine.ts}).map(({p,v,ts})=>[p,{v,ts}]);
      if(inc.length)await write(inc,0);
      const end=got.length?got[got.length-1].at:null;
      if(end&&(end[0]>s||end[0]===s&&end[1]>n))Object.assign(meta,{since:end,moved:Date.now(),settled:false});
      else if(begun-(meta.moved||0)>15000)meta.settled=true;
      meta.at=Date.now();await saveMeta();
      const todo=[...docs].filter(([,d])=>d.dirty).slice(0,200);if(!todo.length)return;
      // Another device can be quicker with the same record: then read again and retry.
      try{await cloud.push(todo.map(([p,d])=>({p,v:d.v,ts:d.ts})))}catch(e){if(e.code==='permission-denied'&&tries++<2)continue;throw e}
      await mark(todo);
      if(![...docs.values()].some(d=>d.dirty))return;
    }
  }
  async function begin(){await load();const u=await cloud.user();if(u?.uid!==meta.uid)throw Object.assign(Error($t('Sign in again to sync.')),{out:true});await round()}
  function sync(){
    if(!meta.uid)return Promise.resolve();if(running){again=true;return running}
    set('busy');
    return running=begin().then(()=>set('idle'),e=>set(navigator.onLine===false?'offline':e.out?'out':'error',say(e))).finally(()=>{running=null;if(again){again=false;sync()}});
  }
  // Signing in leaves for Google's page and comes back to this address with a token after the #. No pop-up, so nothing can block it.
  async function signIn(){
    if(navigator.onLine===false)throw Error($t('You are offline. Try again later.'));
    const nonce=newId()+newId(),state=newId();localStorage.setItem('budgetto-signin',JSON.stringify({nonce,state,at:Date.now()}));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:CONF.googleClientId,redirect_uri:location.origin+location.pathname,response_type:'id_token',scope:'openid email',nonce:await sha(nonce),state,...(meta.email?{login_hint:meta.email}:{prompt:'select_account'})}));
  }
  const sha=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
  // Back from Google: joins this device's budget with the one in the account. The first sync has to work.
  async function finish(hash){
    const q=new URLSearchParams(hash.slice(1)),t=q.get('id_token'),was=JSON.parse(localStorage.getItem('budgetto-signin')||'null');localStorage.removeItem('budgetto-signin');
    if(q.get('error')==='access_denied')return false;
    if(!t||!was||q.get('state')!==was.state||Date.now()-was.at>9e5)throw Error($t('Sign-in was not finished. Try again.'));
    if(JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).nonce!==await sha(was.nonce))throw Error($t('Sign-in was not finished. Try again.'));
    let u;try{await load();u=await cloud.signIn(t,was.nonce)}catch(e){throw Error(say(e))}
    if(meta.uid){if(u.uid!==meta.uid){await cloud.signOut();throw Error($t('This device holds the budget of {0}. Use that account.',meta.email))}await sync();return true}
    meta={uid:u.uid,email:u.email};for(const d of docs.values())d.dirty=1;
    try{set('busy');await round();set('idle')}catch(e){meta={};await saveMeta();await cloud.signOut();set('off');throw Error(say(e))}
    bc?.postMessage('reload');return true;
  }
  // Leaves nothing on this device. Refuses while something here is not in the account yet.
  async function leave(){
    await sync();if(state!=='idle'||[...docs.values()].some(d=>d.dirty))throw Error($t('Not everything is synced yet, so nothing was removed.'));
    meta={};await tx(['docs','meta'],'readwrite',t=>{t.objectStore('docs').clear();t.objectStore('meta').clear()});await cloud.signOut();bc?.postMessage('reload');location.reload();
  }
  return{canSync:!!CONF,open,sync,signIn,finish,leave,on:f=>listeners.add(f),get email(){return meta.uid?meta.email||$t('Google account'):''},get state(){return state}};
})();
