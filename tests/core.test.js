const test=require('node:test'),A=require('node:assert/strict'),c=require('../app/core.js');
const T='2026-12-28',q=s=>c.parseQuick(s,T).map(x=>[x.n,x.a,x.d.slice(5)]);
test('one line becomes one or more expenses',()=>{
  A.deepEqual(q('kaufland 23,40'),[['kaufland',-23.4,'12-28']]);
  A.deepEqual(q('dm 5, lidl 12.30'),[['dm',-5,'12-28'],['lidl',-12.3,'12-28']]);
  A.deepEqual(q('kebab 24.12. 9'),[['kebab',-9,'12-24']]);
  A.deepEqual(q('phone 87,46 gestern'),[['phone',-87.46,'12-27']]);
  A.deepEqual(q('gift +100'),[['gift',100,'12-28']]);
  A.deepEqual(q('rent 1.075,00'),[['rent',-1075,'12-28']]);
  A.equal(c.parseQuick('car inspection 500 march',T)[0].m,'2027-03');
  A.equal(c.parseQuick('mai tai 9',T)[0].m,'');
});
test('months start with the salary',()=>{
  const ids=['2026-11','2026-12'],s={'2026-12':'2026-11-25'};
  A.equal(c.periodOf('2026-11-24',ids,s),'2026-11');A.equal(c.periodOf('2026-11-25',ids,s),'2026-12');
  A.equal(c.monthOf('2026-12-30',ids,{},T),'2026-12');A.equal(c.monthOf('2027-03-10',ids,{},T),'2027-03');
});
test('instalments add up to the cent',()=>A.deepEqual([1,2,3].map(i=>c.partOf(-100,3,i)),[-33.33,-33.33,-33.34]));
test('fixed costs respect their first and last month',()=>{
  const f=[{id:'x',n:'TV',a:-10,c:'Shopping',from:'2026-12',to:'2027-12'}],has=m=>c.plannedRows(m,f,[]).length;
  A.deepEqual(['2026-11','2026-12','2027-12','2028-01'].map(has),[0,1,1,0]);
});
test('bank rows are matched once',()=>{
  const{rows,bad}=c.readN26('"Booking Date","Partner Name","Payment Reference","Amount (EUR)"\n2026-12-28,"LIDL",,-21.00\nx,,,\n');
  A.equal(bad,1);const m=c.matchBank(rows,[{id:'a',n:'Lidl',a:-21,d:'2026-12-27',p:'2026-12'}],()=>'2026-12');A.equal(m[0].match.id,'a');
});
test('a fixed day falls inside the salary month',()=>{
  const s={'2027-01':'2026-12-23'};A.deepEqual([22,23,28,1,5].map(n=>c.dayIn('2027-01',n,s)),['2027-01-22','2026-12-23','2026-12-28','2027-01-01','2027-01-05']);
  A.equal(c.dayIn('2027-03',31,{'2027-03':'2027-02-24'}),'2027-02-28');
});
test('a charge once later is no instalment',()=>A.equal(c.instOf({s:'inst',lt:true,k:'1/2 x'}),null));
test('Ukrainian words set the day and the month',()=>{
  A.deepEqual(q('кава 4,50 вчора'),[['кава',-4.5,'12-27']]);
  A.deepEqual(['техогляд 500 у березні','техогляд 500 березень','квитки 90 в лютому 2028'].map(s=>c.parseQuick(s,T)[0].m),['2027-03','2027-03','2028-02']);
});
test('every text has a Ukrainian version',()=>{
  const read=f=>require('fs').readFileSync(__dirname+'/../app/'+f,'utf8'),{UK}=require('../app/i18n.js'),src=read('app.js')+read('store.js');
  const all=(s,re)=>[...s.matchAll(re)].map(m=>m[1].trim()),page=read('index.html').split('<body>')[1].split('<script')[0];
  const used=all(src,/\$t\('([^']*)'/g),thrown=all(src+read('core.js'),/Error\('([^']+)'/g),shown=[...all(page,/>([^<>]*[A-Za-z][^<>]*)</g),...all(page,/(?:aria-label|placeholder)="([^"]+)"/g)];
  A.ok(used.length>200);
  const has=k=>Object.keys(UK).some(x=>x.trim()===k)||['budgetto','English','Українська','EN','UA','kaufland 23,40'].includes(k);
  A.deepEqual([...used,...thrown,...shown].filter(k=>!has(k)),[]);
  for(const[k,v]of Object.entries(UK))if(typeof v==='string')A.deepEqual((v.match(/\{\d\}/g)||[]).sort(),(k.match(/\{\d\}/g)||[]).sort(),k);
});
test('the Excel file holds a sheet per month',()=>{
  const{xlsx}=require('../app/xlsx.js'),b=Buffer.from(xlsx([{name:'January 2027',widths:[9,9],rows:[['Date','A & B'],[{date:'2026-12-28'},-4.5],['',{sum:'B2:B2',v:-4.5}]]},{name:'January 2027',widths:[9],rows:[['x']]}])),t=b.toString();
  A.equal(b.readUInt32LE(0),0x04034b50);A.equal(b.readUInt16LE(b.length-12),7);
  for(const x of['name="January 2027"','name="January 2027 2"','A &amp; B','<v>46384</v>','<f>SUM(B2:B2)</f><v>-4.5</v>'])A.ok(t.includes(x),x);
});
