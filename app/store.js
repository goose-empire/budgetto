// Storage for the installed app: everything lives on the device (IndexedDB) and works offline.
// Sync is optional. Records are encrypted here, so the server only ever holds unreadable blobs.
const Store=(()=>{
  const B32='0123456789ABCDEFGHJKMNPQRSTVWXYZ',API=document.querySelector('meta[name=budgetto-sync]')?.content||'',td=new TextDecoder,te=new TextEncoder;
  const docs=new Map(),subs=[],listeners=new Set();
  let idb,meta={since:0},keys=null,state='off',timer,running=null,again=false,bc;

  const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const tx=(names,mode,f)=>new Promise((ok,no)=>{const t=idb.transaction(names,mode);f(t);t.oncomplete=()=>ok();t.onabort=t.onerror=()=>no(t.error||Error('The device storage is full or blocked.'))});
  const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
  const b64=b=>{let s='';for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s)};
  const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));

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
    if(meta.code&&API)keys=await derive(meta.code);
    if('BroadcastChannel'in self){bc=new BroadcastChannel('budgetto');bc.onmessage=async e=>{for(const p of e.data){const d=await req(idb.transaction('docs').objectStore('docs').get(p));if(d)docs.set(p,d)}emit(new Set(e.data.map(p=>p.split('/')[0])))}}
    if(keys){set('idle');sync()}
    addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
    setInterval(()=>{if(!document.hidden)sync()},60000);
    navigator.storage?.persist?.().catch(()=>{});
    return db;
  }

  /* ---- sync ---- */
  const newCode=()=>{const b=crypto.getRandomValues(new Uint8Array(16));let n=0n;for(const x of b)n=n<<8n|BigInt(x);let s='';for(let i=0;i<26;i++){s=B32[Number(n&31n)]+s;n>>=5n}return s};
  const cleanCode=s=>{s=String(s).toUpperCase().replace(/[^0-9A-Z]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');return s.length===26&&[...s].every(c=>B32.includes(c))?s:null};
  async function derive(code){
    const base=await crypto.subtle.importKey('raw',te.encode(code),'HKDF',false,['deriveBits','deriveKey']),h=i=>({name:'HKDF',hash:'SHA-256',salt:te.encode('budgetto'),info:te.encode(i)});
    return{space:hex(await crypto.subtle.deriveBits(h('space'),base,256)),data:await crypto.subtle.deriveKey(h('data'),base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']),id:await crypto.subtle.deriveKey(h('id'),base,{name:'HMAC',hash:'SHA-256',length:256},false,['sign'])};
  }
  const idOf=async p=>hex(await crypto.subtle.sign('HMAC',keys.id,te.encode(p)));
  async function seal(p,d){const iv=crypto.getRandomValues(new Uint8Array(12)),id=await idOf(p),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode(id+d.ts)},keys.data,te.encode(JSON.stringify({p,v:d.v})))),o=new Uint8Array(12+ct.length);o.set(iv);o.set(ct,12);return{id,ts:d.ts,data:b64(o)}}
  async function unseal(c){const b=unb64(c.data);return JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:te.encode(c.id+c.ts)},keys.data,b.slice(12))))}
  const set=(s,err)=>{state=s;for(const f of listeners)f(s,err)};
  const saveMeta=()=>tx(['meta'],'readwrite',t=>t.objectStore('meta').put(meta,'sync'));
  const soon=()=>{if(keys){clearTimeout(timer);timer=setTimeout(sync,800)}};
  async function call(changes){
    const r=await fetch(API,{method:'POST',headers:{authorization:'Bearer '+keys.space,'content-type':'application/json'},body:JSON.stringify({since:meta.since,changes})});
    if(!r.ok||!/json/.test(r.headers.get('content-type')||''))throw Object.assign(Error(r.status===403?'This server already belongs to another budget.':'Sync is not reachable.'),{status:r.status});
    return r.json();
  }
  async function round(){
    for(;;){
      const batch=[...docs].filter(([,d])=>d.dirty).slice(0,100),r=await call(await Promise.all(batch.map(([p,d])=>seal(p,d))));
      if(r.seq<meta.since){meta.since=0;for(const d of docs.values())d.dirty=1;continue} // the server was emptied: send everything again
      const inc=[];for(const c of r.changes){const{p,v}=await unseal(c),mine=docs.get(p);if(!mine||c.ts>mine.ts)inc.push([p,{v,ts:c.ts}])}
      const sent=batch.filter(([p,d])=>docs.get(p)?.ts===d.ts&&!inc.some(i=>i[0]===p));
      if(inc.length)await write(inc,0);
      if(sent.length){await tx(['docs'],'readwrite',t=>{for(const[p,d]of sent)t.objectStore('docs').put({v:d.v,ts:d.ts,dirty:0},p)});for(const[p,d]of sent)if(docs.get(p).ts===d.ts)docs.get(p).dirty=0}
      meta.since=r.upto;meta.at=Date.now();await saveMeta();
      if(!r.more&&![...docs.values()].some(d=>d.dirty))return;
    }
  }
  function sync(){
    if(!keys)return Promise.resolve();if(running){again=true;return running}
    set('busy');
    return running=round().then(()=>set('idle'),e=>set(navigator.onLine===false?'offline':'error',e.message)).finally(()=>{running=null;if(again){again=false;sync()}});
  }
  // Joins a code. The first sync has to work, otherwise nothing is kept.
  async function join(code){
    code=cleanCode(code);if(!code)throw Error('That code is not complete.');
    const old=[meta,keys];meta={since:0,code};keys=await derive(code);
    const was=[...docs].map(([p,d])=>[p,d.dirty]);for(const d of docs.values())d.dirty=1;
    try{await round();set('idle')}catch(e){[meta,keys]=old;await saveMeta();for(const[p,x]of was)if(docs.has(p))docs.get(p).dirty=x;set(keys?'idle':'off');throw e}
  }
  async function leave(){keys=null;meta={since:0};await saveMeta();set('off')}
  return{canSync:!!API,open,sync,join,leave,newCode,cleanCode,on:f=>listeners.add(f),get code(){return meta.code},get state(){return state},get at(){return meta.at}};
})();
