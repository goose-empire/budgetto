// budgetto sync server: keeps an encrypted copy of the records so devices can sync.
// It never sees amounts, names or categories: those are encrypted on the device.
const HEX=/^[0-9a-f]{64}$/,PAGE=200,MAX_BODY=4e6;
const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});

export default{
  async fetch(request,env){
    const origin=request.headers.get('origin'),known=(env.ORIGINS||'').split(' ').includes(origin);
    const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'POST','access-control-max-age':'86400',vary:'origin'};
    if(origin&&!known)return json({error:'origin'},403);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:known?cors:{}});
    const r=await this.sync(request,env);if(!known)return r;
    const out=new Response(r.body,r);for(const k in cors)out.headers.set(k,cors[k]);return out;
  },
  async sync(request,env){
    if(new URL(request.url).pathname!=='/sync')return json({error:'path'},404);
    if(request.method!=='POST')return json({error:'method'},405);
    const space=/^Bearer (\S+)$/.exec(request.headers.get('authorization')||'')?.[1];
    if(!space||!HEX.test(space))return json({error:'code'},401);
    const text=await request.text();if(text.length>MAX_BODY)return json({error:'size'},413);
    // One budget per server by default, so strangers cannot use it as storage.
    const reg=env.SPACES.get(env.SPACES.idFromName('registry'));
    const ok=await reg.fetch('https://do/claim',{method:'POST',body:JSON.stringify({space,max:Number(env.MAX_SPACES||1)})});
    if(!ok.ok)return json({error:'full'},403);
    return env.SPACES.get(env.SPACES.idFromName('space:'+space)).fetch('https://do/sync',{method:'POST',body:text});
  }
};

export class Space{
  constructor(ctx){
    this.ctx=ctx;this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY,ts INTEGER NOT NULL,data TEXT NOT NULL,seq INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS docs_seq ON docs(seq)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS spaces(id TEXT PRIMARY KEY)');
  }
  all(q,...a){return this.sql.exec(q,...a).toArray()}
  async fetch(request){
    let b;try{b=await request.json()}catch{return json({error:'json'},400)}
    if(new URL(request.url).pathname==='/claim'){
      if(this.all('SELECT 1 FROM spaces WHERE id=?',b.space).length)return json({ok:1});
      if(this.all('SELECT COUNT(*) AS n FROM spaces')[0].n>=b.max)return json({error:'full'},403);
      this.all('INSERT INTO spaces(id) VALUES(?)',b.space);return json({ok:1});
    }
    const since=b?.since,changes=b?.changes;
    if(!Number.isInteger(since)||since<0||!Array.isArray(changes)||changes.length>PAGE)return json({error:'shape'},400);
    const soon=Date.now()+864e5;
    for(const c of changes)if(!c||!HEX.test(c.id)||!Number.isInteger(c.ts)||c.ts<0||c.ts>soon||typeof c.data!=='string'||c.data.length>4e5)return json({error:'record'},400);
    let seq=this.all('SELECT COALESCE(MAX(seq),0) AS n FROM docs')[0].n;
    this.ctx.storage.transactionSync(()=>{for(const c of changes){
      const had=this.all('SELECT ts FROM docs WHERE id=?',c.id)[0];
      if(!had||c.ts>had.ts)this.all('INSERT INTO docs(id,ts,data,seq) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET ts=excluded.ts,data=excluded.data,seq=excluded.seq',c.id,c.ts,c.data,++seq);
    }});
    const rows=this.all('SELECT id,ts,data,seq FROM docs WHERE seq>? ORDER BY seq LIMIT ?',since,PAGE),upto=rows.length?rows[rows.length-1].seq:since;
    return json({seq,upto,more:upto<seq,changes:rows.map(({id,ts,data})=>({id,ts,data}))});
  }
}
