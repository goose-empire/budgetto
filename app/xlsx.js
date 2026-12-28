// A small Excel file writer. sheets: [{name, widths, rows}], the first row of each sheet is its heading and the last its total.
// A cell is text, a number (money), {date:'2026-12-28'} or {sum:'D2:D9', v:12.5}.
function xlsx(sheets){
  const enc=new TextEncoder(),X=s=>String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',M='http://schemas.openxmlformats.org/spreadsheetml/2006/main',O='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/';
  const serial=d=>Math.round((Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8))-Date.UTC(1899,11,30))/864e5);
  // Excel allows 31 characters in a sheet name, some signs not at all, and no name twice.
  const used=new Set(),names=sheets.map(s=>{const b=s.name.replace(/[\\/?*:[\]]/g,' ').slice(0,28)||'-';let n=b;for(let i=2;used.has(n.toLowerCase());i++)n=b+' '+i;used.add(n.toLowerCase());return n});
  const cell=(v,ref,bold)=>v==null||v===''?'':typeof v==='number'?`<c r="${ref}" s="${bold?4:2}"><v>${v}</v></c>`:v.date?`<c r="${ref}" s="3"><v>${serial(v.date)}</v></c>`:v.sum?`<c r="${ref}" s="4"><f>SUM(${v.sum})</f><v>${v.v}</v></c>`:`<c r="${ref}" s="${bold?1:0}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
  const sheet=s=>`${XML}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r,y)=>`<row r="${y+1}">${r.map((v,x)=>cell(v,String.fromCharCode(65+x)+(y+1),!y||y===s.rows.length-1)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const files=[
    ['[Content_Types].xml',`${XML}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels',`${XML}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml',`${XML}<workbook xmlns="${M}" xmlns:r="${O}"><sheets>${names.map((n,i)=>`<sheet name="${X(n)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',`${XML}<Relationships xmlns="${P}relationships">${names.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${O}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${names.length+1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    // Styles: 0 text, 1 bold, 2 money, 3 date, 4 bold money.
    ['xl/styles.xml',`${XML}<styleSheet xmlns="${M}"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${[[0,0],[0,1],[164,0],[165,0],[164,1]].map(([n,f])=>`<xf numFmtId="${n}" fontId="${f}" fillId="0" borderId="0" xfId="0"${n?' applyNumberFormat="1"':''}${f?' applyFont="1"':''}/>`).join('')}</cellXfs></styleSheet>`],
    ...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheet(s)])
  ];
  // The zip around it, stored without compression.
  const crc=b=>{let c=-1;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c>>>1^(c&1?0xEDB88320:0)}return~c>>>0};
  const le=(...v)=>v.flatMap(([n,s])=>Array.from({length:s},(_,i)=>n>>>8*i&255)),out=[],dir=[];let at=0;
  const put=(to,...p)=>{for(const x of p){const b=x instanceof Uint8Array?x:Uint8Array.from(x);to.push(b);if(to===out)at+=b.length}};
  for(const[n,t]of files){
    const name=enc.encode(n),d=enc.encode(t),head=le([20,2],[0x800,2],[0,2],[0,2],[0x21,2],[crc(d),4],[d.length,4],[d.length,4],[name.length,2],[0,2]),pos=at;
    put(out,le([0x04034b50,4]),head,name,d);put(dir,le([0x02014b50,4],[20,2]),head,le([0,2],[0,2],[0,2],[0,4],[pos,4]),name);
  }
  const size=dir.reduce((n,b)=>n+b.length,0),start=at;
  put(out,...dir,le([0x06054b50,4],[0,2],[0,2],[files.length,2],[files.length,2],[size,4],[start,4],[0,2]));
  const all=new Uint8Array(at);let i=0;for(const b of out){all.set(b,i);i+=b.length}return all;
}
if(typeof module!=='undefined')module.exports={xlsx};
