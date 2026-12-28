// Pure budget logic: no page access here, so it can be tested on its own.
const CATS=['Household','Food','Shopping','Travel','Car & Transport','Sport','Party & Cafe','Health','Invest','Donat','Work'];
const MN=['January','February','March','April','May','June','July','August','September','October','November','December'];
// Ukrainian needs the month in the right case: a "січень" (plain), g "січня" (until, since), l "січні" (in). Without a case it stands alone, "Січень".
let lang='en';
const UM={a:'січень лютий березень квітень травень червень липень серпень вересень жовтень листопад грудень',g:'січня лютого березня квітня травня червня липня серпня вересня жовтня листопада грудня',l:'січні лютому березні квітні травні червні липні серпні вересні жовтні листопаді грудні'};
const mo=(p,c)=>{const i=+p.slice(5)-1;if(lang!=='uk')return MN[i];const m=UM[c||'a'].split(' ')[i];return c?m:m[0].toUpperCase()+m.slice(1)};
const mName=(p,c)=>mo(p,c)+' '+p.slice(0,4);
const mShort=p=>mo(p).slice(0,3);
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const day=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const shiftM=(p,n)=>{const d=new Date(+p.slice(0,4),+p.slice(5)-1+n,1);return iso(d).slice(0,7)};
const monthsBetween=(a,b)=>(+b.slice(0,4)-+a.slice(0,4))*12+ +b.slice(5)-+a.slice(5);
const r2=n=>Math.round(n*100)/100;
const sum=(a,f=x=>x.a)=>r2(a.reduce((t,x)=>t+f(x),0));
const days=(a,b)=>Math.round((day(b)-day(a))/864e5);

// The month named p starts when the salary lands, normally around the usual salary day of the month before.
let payDay=24;const setPayDay=n=>{payDay=n>=15&&n<=28?n:24};
const startOf=(p,starts)=>starts[p]||shiftM(p,-1)+'-'+payDay;
function periodOf(date,ids,starts){let r=ids[0];for(const p of ids)if(startOf(p,starts)<=date)r=p;return r}
// The date in month p on which a cost with a fixed day of the month is charged. Short months use their last day.
function dayIn(p,n,starts){
  const s=startOf(p,starts);for(let q=s.slice(0,7);;q=shiftM(q,1)){const end=new Date(+q.slice(0,4),+q.slice(5),0).getDate(),d=q+'-'+pad(Math.min(n,end));if(d>=s)return d}
}
// Dates ahead can belong to months that have not started: those use the usual salary day. While a salary is late, the open month goes on until the calendar month turns.
function monthOf(date,ids,starts,today){
  let r=periodOf(date,ids,starts);if(date<=today||r!==ids[ids.length-1])return r;
  for(let q=shiftM(r,1);;q=shiftM(q,1)){const s=startOf(q,{});if(date>=s&&(s>today||date.slice(0,7)>=q))r=q;else return r}
}

// "12,50", "1.234,56" and "1,234.56" all work.
function parseAmount(s){
  s=String(s).replace(/[€\s'+]/g,'').replace('−','-');
  const c=s.lastIndexOf(','),d=s.lastIndexOf('.');
  if(c>d)s=s.replace(/\./g,'').replace(',','.');else if(c>-1)s=s.replace(/,/g,'');
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(s)?r2(+s):NaN;
}
const norm=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const toks=s=>norm(s).split(' ').filter(t=>t.length>1&&!/^\d+$/.test(t)&&!/^(gmbh|co|kg|ag|se|sagt|danke|und|and|the|de|eu|filiale|payments|europe|sarl)$/.test(t));

// Learns name -> category from rows the person has already categorised.
function learn(rows){
  const full={},tok={},hit=(o,k,c)=>{(o[k]=o[k]||{})[c]=(o[k][c]||0)+1};
  for(const r of rows){hit(full,norm(r.n),r.c);for(const t of new Set(toks(r.n)))hit(tok,t,r.c)}
  const top=o=>{if(!o)return null;const e=Object.entries(o).sort((a,b)=>b[1]-a[1]),n=e.reduce((t,x)=>t+x[1],0);return{c:e[0][0],n:e[0][1],p:e[0][1]/n}};
  return name=>{
    const f=top(full[norm(name)]);if(f&&f.p>=.5)return{c:f.c,sure:true};
    let best=null;for(const t of toks(name)){const x=top(tok[t]);if(x){const s=x.p*Math.min(1,.5+x.n/6);if(!best||s>best.s)best={c:x.c,s}}}
    return best&&best.s>=.45?{c:best.c,sure:best.s>=.7}:{c:'Shopping',sure:false};
  };
}

function parseCSV(text){
  text=text.replace(/^\uFEFF/,'');
  const head=text.slice(0,text.indexOf('\n')),sep=(head.match(/;/g)||[]).length>(head.match(/,/g)||[]).length?';':',';
  const out=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch}
    else if(ch==='"')q=true;
    else if(ch===sep){row.push(cell);cell=''}
    else if(ch==='\n'){row.push(cell.replace(/\r$/,''));out.push(row);row=[];cell=''}
    else cell+=ch}
  if(cell||row.length){row.push(cell.replace(/\r$/,''));out.push(row)}
  return out.filter(r=>r.some(c=>c.trim()));
}
const hash=s=>{let a=5381,b=52711;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=(a*33^c)>>>0;b=(b*31^c)>>>0}return a.toString(36)+b.toString(36)};
const toISO=s=>{s=s.trim();let m;if(m=s.match(/^(\d{4})-(\d\d)-(\d\d)/))return m[0];if(m=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/))return`${m[3]}-${pad(m[2])}-${pad(m[1])}`;return null};
function readN26(text){
  const t=parseCSV(text),h=(t[0]||[]).map(x=>x.trim().toLowerCase());
  const col=(...res)=>{for(const re of res){const i=h.findIndex(x=>re.test(x));if(i>-1)return i}return-1};
  const D=col(/^booking date$/,/^date$/,/^buchungs(datum|tag)$/,/^datum$/,/value date/),N=col(/^partner name$/,/^payee$/,/empf[äa]nger/,/^name$/),A=col(/^amount \(eur\)$/,/^betrag \(eur\)$/,/^amount$/,/^betrag/),R=col(/reference/,/verwendungszweck/);
  if(D<0||A<0||N<0)throw Error('This does not look like an N26 account activity file. It needs date, partner name and amount columns.');
  const seen={},rows=[];let bad=0;
  for(const r of t.slice(1)){const d=toISO(r[D]||''),a=parseAmount(r[A]||'');if(!d||!isFinite(a)){bad++;continue}
    const n=(r[N]||'').trim()||'N26',ref=R<0?'':(r[R]||'').trim(),k=[d,n,ref,a].join('|');seen[k]=(seen[k]||0)+1;
    rows.push({d,n,ref:ref==='-'?'':ref,a,key:'n26-'+hash(k+'|'+seen[k])})}
  return{rows,bad};
}

// An instalment is part i of `of`. Rows from the old sheet carry it as "1/3" in the note.
function instOf(r){
  if(r.lt)return null;
  if(r.of)return{i:r.i,of:r.of,tot:r.tot||0,g:r.g};
  const m=/^(\d+)\/(\d+)/.exec(r.k||'');return m&&r.s==='inst'?{i:+m[1],of:+m[2],tot:0,g:hash(norm(r.n))}:null;
}
const noteOf=r=>r.of?r.k||'':(r.k||'').replace(/^\d+\/\d+\s*/,'');
// Equal parts, with the odd cents in the last one.
const partOf=(tot,of,i)=>{const b=r2(tot/of);return i<of?b:r2(tot-b*(of-1))};
function nextPart(r,p,step=1){
  const x=instOf(r);if(!x||x.i+step>x.of)return null;
  return{id:p+'-in-'+x.g,n:r.n,a:x.tot?partOf(x.tot,x.of,x.i+step):r.a,c:r.c,s:'inst',t:r.t||'',k:noteOf(r),d:null,i:x.i+step,of:x.of,tot:x.tot,g:x.g,p};
}
// Rows a new month begins with: fixed costs and the next part of each running instalment.
function plannedRows(p,fixed,lastRows){
  return[...fixed.filter(f=>(!f.from||f.from<=p)&&(!f.to||p<=f.to)).map(f=>({id:p+'-fx-'+f.id,n:f.n,a:f.a,c:f.c,s:'fixed',t:'',k:'',d:null})),...lastRows.map(r=>nextPart(r,p)).filter(Boolean)];
}
// "kaufland 23,40, dm 5" or one per line; "gestern", "yesterday" or 24.12. set the date, a plus means income.
function parseQuick(text,today){
  const back=n=>{const d=day(today);d.setDate(d.getDate()-n);return iso(d)};
  return text.split(/[\n;]+|,\s+/).map(x=>x.trim()).filter(Boolean).map(x=>{
    let d=today,e=false,mo='';
    x=x.replace(/(^|\s)(today|heute|сьогодні)(?=\s|$)/i,' ').replace(/(^|\s)(yesterday|gestern|вчора)(?=\s|$)/i,()=>{d=back(1);e=true;return' '});
    x=x.replace(/(^|\s)(\d{1,2})\.(\d{1,2})\.(\d{4})?(?=\s|$)/,(m,_,a,b,y)=>{if(+b<1||+b>12||+a<1||+a>31)return m;const at=y=>`${y}-${pad(+b)}-${pad(+a)}`,Y=+today.slice(0,4),t=y?at(y):[Y-1,Y,Y+1].map(at).sort((m,n)=>Math.abs(days(today,m))-Math.abs(days(today,n)))[0];d=t;e=true;return' '}).trim();
    // "in march" anywhere, or a month name as the last word, plans for that month.
    const M='(jan(?:uary|uar)|feb(?:ruary|ruar)|march|märz|april|may|mai|june|juni|july|juli|august|september|o[ck]tober|november|de[cz]ember|лют(?:ий|ого|ому)|листопад[аі]?|(?:січ|берез|квіт|трав|черв|лип|серп|верес|жовт|груд)(?:ень|ня|ні))(?:\\s+(20\\d\\d))?';
    x=x.replace(new RegExp('\\s+(?:in|im|у|в|на)\\s+'+M+'(?=\\s|$)|\\s+'+M+'$','i'),(_,a,b,f,g)=>{const w=(a||f).toLowerCase(),u=UM.a.split(' ').findIndex(x=>x.slice(0,3)===w.slice(0,3)),i=u>-1?u+1:['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(w.slice(0,3).replace('mär','mar').replace('mai','may').replace('okt','oct').replace('dez','dec'))+1,Y=+today.slice(0,4);mo=`${b||g||(i<+today.slice(5,7)?Y+1:Y)}-${pad(i)}`;return''});
    const N='([+-]?\\s?€?\\d[\\d.,]*)\\s?€?';
    let m=x.match(new RegExp('^(.+?)\\s+'+N+'$')),n,v;
    if(m){n=m[1];v=m[2]}else if(m=x.match(new RegExp('^'+N+'\\s+(\\D.*)$'))){v=m[1];n=m[2]}else return{n:x,a:null,d,e,m:mo};
    const a=parseAmount(v.replace(/[.,]$/,''));if(!isFinite(a)||!a)return{n,a:null,d,e,m:mo};
    return{n:n.trim(),a:/^\s*\+/.test(v)?a:-Math.abs(a),d,e,m:mo};
  });
}
function findSalary(bank,lastSalary,after){
  return bank.filter(r=>r.a>0&&r.d>after&&days(after,r.d)>=18&&(/salary|gehalt|lohn|bezüge/i.test(r.n+' '+r.ref)&&r.a>=lastSalary*.5||Math.abs(r.a-lastSalary)<=lastSalary*.12)).sort((a,b)=>a.d<b.d?1:-1)[0]||null;
}
// Pairs bank rows with rows already tracked, so nothing is counted twice.
function matchBank(bank,tracked,pOf,shot){
  const used=new Set();
  return bank.map(b=>{
    const known=tracked.find(t=>t.b===b.key);if(known){used.add(known.id);return{...b,p:known.p,known}}
    const p=pOf(b.d);
    const c=tracked.filter(t=>(shot||!t.b)&&!used.has(t.id)&&Math.abs(t.a-b.a)<.005&&t.a!==0&&(t.d?Math.abs(days(t.d,b.d))<=4:t.p===p));
    const share=t=>toks(t.n).some(x=>toks(b.n+' '+b.ref).includes(x))?1:0;
    c.sort((x,y)=>share(y)-share(x));// A plan is a rough amount, so a shared word is enough when the price is close.
    const m=c[0]||tracked.find(t=>t.pl&&!used.has(t.id)&&t.p===p&&t.a*b.a>0&&Math.abs(t.a-b.a)<=Math.abs(t.a)*.4&&share(t));if(m)used.add(m.id);
    return{...b,p,match:m||null};
  });
}
if(typeof module!=='undefined')module.exports={setPayDay,parseAmount,periodOf,monthOf,readN26,plannedRows,findSalary,matchBank,learn,startOf,shiftM,instOf,partOf,nextPart,parseQuick,dayIn};
