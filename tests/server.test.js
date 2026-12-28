const test=require('node:test'),A=require('node:assert/strict'),{makeEnv}=require('../scripts/local');
const S='a'.repeat(64),id=n=>String(n).padStart(64,'0');
const post=async(app,body,space=S,h={})=>{const r=await app.fetch(new Request('http://x/budgetto/api/sync',{method:'POST',headers:{authorization:'Bearer '+space,...h},body:JSON.stringify(body)}));return[r.status,await r.json()]};
test('newest change wins and is handed out once',async()=>{
  const app=await makeEnv();
  let[,r]=await post(app,{since:0,changes:[{id:id(1),ts:5,data:'a'}]});A.equal(r.upto,1);
  [,r]=await post(app,{since:0,changes:[{id:id(1),ts:4,data:'old'}]});A.equal(r.changes[0].data,'a');
  [,r]=await post(app,{since:0,changes:[{id:id(1),ts:6,data:'b'}]});A.deepEqual(r.changes,[{id:id(1),ts:6,data:'b'}]);
  [,r]=await post(app,{since:r.upto,changes:[]});A.deepEqual(r.changes,[]);
});
test('long lists come in pages',async()=>{
  const app=await makeEnv();for(let k=0;k<3;k++)await post(app,{since:0,changes:Array.from({length:100},(_,i)=>({id:id(k*100+i),ts:1,data:'x'}))});
  const[,a]=await post(app,{since:0,changes:[]});A.equal(a.more,true);const[,b]=await post(app,{since:a.upto,changes:[]});A.equal(a.changes.length+b.changes.length,300);A.equal(b.more,false);
});
test('strangers and bad requests are refused',async()=>{
  const app=await makeEnv();await post(app,{since:0,changes:[]});
  A.equal((await post(app,{since:0,changes:[]},'b'.repeat(64)))[0],403);
  A.equal((await post(app,{since:0,changes:[]},'short'))[0],401);
  A.equal((await post(app,{since:0,changes:[]},S,{origin:'https://evil.example'}))[0],403);
  A.equal((await post(app,{since:-1,changes:[]}))[0],400);
  A.equal((await post(app,{since:0,changes:[{id:'x',ts:1,data:''}]}))[0],400);
});
