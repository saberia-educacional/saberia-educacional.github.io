// Avalia+ V5.2. Minimal local XLSX reader/writer using native browser ZIP
// streams and XML. No remote dependencies, macros, formulas, or links run.
export const XLSX_MAX_BYTES=32*1024*1024;
const EXPANDED_MAX=64*1024*1024, MAX_ENTRY=48*1024*1024;
const enc=new TextEncoder(),utf8=new TextDecoder('utf-8',{fatal:true});
const CRC=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[i]=c>>>0;}return t;})();
export function crc32(u){let c=0xffffffff;for(const b of u)c=CRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const zipError='Arquivo XLSX inválido, corrompido ou incompatível.';
const validPath=n=>typeof n==='string'&&n.length<=300&&!n.includes('\\')&&!n.startsWith('/')&&!n.split('/').some(x=>x==='..'||x==='.')&&!/[\x00-\x1f]/.test(n);
const view=u=>new DataView(u.buffer,u.byteOffset,u.byteLength);
async function transform(bytes,compress,limit){
 const C=compress?globalThis.CompressionStream:globalThis.DecompressionStream;
 if(!C)throw Error('Seu navegador não suporta compactação de planilhas. Utilize Chrome ou Edge atualizado.');
 let pipe;try{pipe=new C('deflate-raw');}catch{throw Error('Compactação de planilhas indisponível. Atualize o navegador.');}
 const stream=new Blob([bytes]).stream().pipeThrough(pipe),reader=stream.getReader(),chunks=[];let n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit)throw Error('O arquivo excede o limite de dados descompactados.');chunks.push(value);}}
 catch(e){try{await reader.cancel();}catch{}throw e;}
 const result=new Uint8Array(n);let p=0;for(const c of chunks){result.set(c,p);p+=c.length;}return result;
}
export function inspectZip(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
 assert(bytes.length>=22&&bytes.length<=XLSX_MAX_BYTES,'Selecione um arquivo XLSX com até 32 MB.');
 const d=view(bytes);let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(d.getUint32(i,true)===0x06054b50&&i+22+d.getUint16(i+20,true)===bytes.length){end=i;break;}
 assert(end>=0,zipError);
 const disk=d.getUint16(end+4,true),centralDisk=d.getUint16(end+6,true),count=d.getUint16(end+10,true),size=d.getUint32(end+12,true),offset=d.getUint32(end+16,true);
 assert(disk===0&&centralDisk===0&&count===d.getUint16(end+8,true)&&count>0&&count<=1000&&offset+size<=end,zipError);
 let p=offset,total=0;const entries=new Map();
 for(let k=0;k<count;k++){
  assert(p+46<=offset+size&&d.getUint32(p,true)===0x02014b50,zipError);
  const flags=d.getUint16(p+8,true),method=d.getUint16(p+10,true),crc=d.getUint32(p+16,true),compressed=d.getUint32(p+20,true),expanded=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),el=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),local=d.getUint32(p+42,true);
  assert((flags&1)===0&&(flags&0x40)===0&&(method===0||method===8)&&nl>0&&expanded<=MAX_ENTRY&&p+46+nl+el+cl<=offset+size,zipError);
  const name=utf8.decode(bytes.subarray(p+46,p+46+nl));
  assert(validPath(name)&&!entries.has(name)&&local+30<=offset&&d.getUint32(local,true)===0x04034b50,zipError);
  const lf=d.getUint16(local+6,true),lm=d.getUint16(local+8,true),ln=d.getUint16(local+26,true),le=d.getUint16(local+28,true),start=local+30+ln+le;
  assert((lf&1)===0&&lm===method&&local+30+ln<=offset&&start+compressed<=offset&&utf8.decode(bytes.subarray(local+30,local+30+ln))===name,zipError);
  total+=expanded;assert(total<=EXPANDED_MAX,'O XLSX excede o limite de 64 MB descompactados.');
  entries.set(name,{name,method,crc,compressed,expanded,start});p+=46+nl+el+cl;
 }
 assert(p===offset+size,zipError);
 return {entries,async read(name){
  const e=entries.get(name);if(!e)throw Error('Estrutura XLSX incompleta: '+name+'.');
  const src=bytes.subarray(e.start,e.start+e.compressed);
  const data=e.method===0?src:await transform(src,false,e.expanded);
  assert(data.length===e.expanded&&crc32(data)===e.crc,zipError);return data;
 }};
}
function xml(data,part,Parser=globalThis.DOMParser){
 if(!Parser)throw Error('Leitor XML indisponível.');
 let s;
 if(data[0]===0xff&&data[1]===0xfe)s=new TextDecoder('utf-16le',{fatal:true}).decode(data);
 else if(data[0]===0xfe&&data[1]===0xff)s=new TextDecoder('utf-16be',{fatal:true}).decode(data);
 else s=utf8.decode(data);
 assert(!/<!DOCTYPE|<!ENTITY/i.test(s),'Estrutura XML externa não permitida no XLSX.');
 const doc=new Parser().parseFromString(s,'application/xml');
 assert(doc.documentElement&&!doc.getElementsByTagName('parsererror').length&&doc.documentElement.localName!=='parsererror','XML inválido em '+part+'.');
 return doc;
}
const descendants=(n,tag)=>Array.from(n.getElementsByTagNameNS('*',tag));
const children=(n,tag)=>Array.from(n.children||[]).filter(x=>x.localName===tag);
const child=(n,tag)=>children(n,tag)[0];
const deOOXML=s=>String(s??'').replace(/_x([0-9a-fA-F]{4})_/g,(_,h)=>String.fromCharCode(parseInt(h,16)));
function richString(n){
 if(!n)return '';
 let out='';for(const el of Array.from(n.children||[])){if(el.localName==='t')out+=el.textContent;else if(el.localName==='r')out+=child(el,'t')?.textContent||'';}
 return deOOXML(out);
}
function colIndex(s){let n=0;for(const c of s)n=n*26+c.charCodeAt(0)-64;return n-1;}
function cellRef(s){const m=String(s||'').match(/^([A-Z]{1,3})([1-9]\d{0,6})$/);if(!m)return null;return {col:colIndex(m[1]),line:Number(m[2])};}
function resolvePart(base,target){
 if(!target||target.includes('\\')||/[:?#]/.test(target))throw Error('Referência de planilha inválida.');
 const parts=target.startsWith('/')?[]:base.split('/').slice(0,-1);
 for(const n of target.replace(/^\//,'').split('/')){if(n==='..'){if(!parts.length)throw Error('Referência inválida.');parts.pop();}else if(n&&n!=='.')parts.push(n);}
 const path=parts.join('/');assert(validPath(path)&&path.startsWith('xl/'),'Referência de planilha não autorizada.');return path;
}
function readCells(doc,shared,maxRows=300,maxRowsMessage='A planilha contém linhas demais. Use até 250 questões por arquivo.'){
 const data=descendants(doc,'sheetData')[0];assert(data,'A planilha não contém dados.');
 const rows=[],seen=new Set();let rowCount=0,lastLine=0,cellCount=0;
 for(const r of children(data,'row')){
  assert(++rowCount<=20000,'A planilha contém muitas linhas físicas. Remova formatação ou células vazias excedentes.');
  const line=Number(r.getAttribute('r')||lastLine+1);lastLine=line;
  assert(Number.isInteger(line)&&line>=1&&line<=1048576&&!seen.has(line),'Numeração de linhas inválida.');
  seen.add(line);const cells=[],errors=[],used=new Set();let lastCol=-1;
  for(const c of children(r,'c')){
   assert(++cellCount<=100000,'A planilha contém muitas células físicas. Remova formatação excedente.');
   const prevErrors=errors.length,ref=c.getAttribute('r'),pos=ref?cellRef(ref):{line,col:lastCol+1};
   assert(pos&&pos.line===line&&pos.col>=0&&pos.col<16384&&!used.has(pos.col),'Referência de célula inválida na linha '+line+'.');lastCol=pos.col;used.add(pos.col);
   const formula=child(c,'f'),type=c.getAttribute('t')||'n',v=child(c,'v')?.textContent??'';
   let text='';
   if(formula){errors.push((ref||'Célula')+': fórmulas do Excel não são importadas; use valores ou LaTeX como texto.');}
   else if(type==='e'){errors.push((ref||'Célula')+': valor com erro do Excel.');}
   else if(type==='s'){const idx=Number(v);assert(v!==''&&Number.isInteger(idx)&&idx>=0&&idx<shared.length,'Referência de texto compartilhado inválida.');text=shared[idx];}
   else if(type==='inlineStr')text=richString(child(c,'is'));
   else if(type==='b'){text=v==='1'?'TRUE':v==='0'?'FALSE':'';if(!text&&v!=='')errors.push((ref||'Célula')+': valor lógico inválido.');}
   else if(['n','str','d'].includes(type))text=deOOXML(v);
   else if(v||child(c,'is'))errors.push((ref||'Célula')+': tipo de célula não suportado.');
   if(text.length>32767)errors.push((ref||'Célula')+': conteúdo superior a 32.767 caracteres.');
   if((text||errors.length>prevErrors)&&pos.col>=80)throw Error('Há dados além das primeiras 80 colunas. Use a estrutura do modelo.');
   if(text)cells[pos.col]=text;
  }
  if(cells.some(x=>String(x||'').trim())||errors.length){rows.push({line,cells:Array.from(cells,x=>x||''),errors});if(rows.length>maxRows)throw Error(maxRowsMessage);}
 }
 return rows.sort((a,b)=>a.line-b.line);
}
export async function readXlsx(input,Parser=globalThis.DOMParser,options={}){
 const z=inspectZip(input),wbPath='xl/workbook.xml';
 const wb=xml(await z.read(wbPath),wbPath,Parser),rels=xml(await z.read('xl/_rels/workbook.xml.rels'),'relacionamentos',Parser);
 const relMap=new Map(),relList=descendants(rels,'Relationship');
 for(const r of relList){const id=r.getAttribute('Id');if(id)relMap.set(id,{target:r.getAttribute('Target'),type:r.getAttribute('Type')||'',external:r.getAttribute('TargetMode')==='External'});}
 const sheets=descendants(wb,'sheet').map(s=>({name:s.getAttribute('name')||'',rel:s.getAttributeNS?.('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||s.getAttributeNS?.('http://purl.oclc.org/ooxml/officeDocument/relationships','id')||s.getAttribute('r:id')}));
 assert(sheets.length>0&&sheets.length<=100,'Nenhuma aba de planilha válida.');
 const folded=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 const sheet=sheets.find(sh=>(options.sheetNames||['questoes','questao','banco de questoes']).includes(folded(sh.name)))|| (sheets.length===1?sheets[0]:null);
 assert(sheet,options.missingSheetMessage||'Não encontrei a aba Questões. Renomeie a aba de dados como Questões ou utilize o modelo.');
 const getSheet=async sh=>{
  const r=relMap.get(sh.rel);assert(r&&!r.external&&r.type.endsWith('/worksheet'),'Referência inválida para a aba '+sh.name+'.');
  return xml(await z.read(resolvePart(wbPath,r.target)),sh.name,Parser);
 };
 let shared=[];const ss=Array.from(relMap.values()).find(r=>r.type.endsWith('/sharedStrings')&&!r.external);
 const sharedPath=ss?resolvePart(wbPath,ss.target):z.entries.has('xl/sharedStrings.xml')?'xl/sharedStrings.xml':null;
 if(sharedPath){const doc=xml(await z.read(sharedPath),'textos compartilhados',Parser),items=descendants(doc,'si');assert(items.length<=30000,'A planilha contém textos compartilhados demais.');shared=items.map(richString);}
 const questions=readCells(await getSheet(sheet),shared,options.maxRows??275,options.maxRowsMessage);
 const imagesSheet=options.includeImages===false?null:sheets.find(sh=>folded(sh.name)==='imagens');
 const images=imagesSheet?readCells(await getSheet(imagesSheet),shared,260):[];
 return {questions,images,sheetName:sheet.name};
}
// OOXML writer: store everything as text, never as spreadsheet formulas.
// A separate hidden image tab preserves data without exceeding cell limits.
const xmlEscape=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const excelText=s=>xmlEscape(String(s??'').replace(/_x[0-9A-Fa-f]{4}_/g,x=>'_x005F_'+x.slice(1)).replace(/[\x00-\x08\x0b\x0c\x0d\x0e-\x1f\ufffe\uffff]/g,c=>'_x'+c.charCodeAt(0).toString(16).padStart(4,'0').toUpperCase()+'_'));
const X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const SS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',RL='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PKG='http://schemas.openxmlformats.org/package/2006/relationships';
function letters(n){let out='';for(n++;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
function worksheet(rows,widths,options={}){
 const colCount=widths.length,last=letters(colCount-1)+(Math.max(1,rows.length)),filter=options.filter?' <autoFilter ref="A1:'+last+'"/>':'';
 const cols=widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1" style="'+(options.technical?3:2)+'"/>').join('');
 const body=rows.map((r,i)=>{
  const h=i===0?26:options.technical?18:Math.max(18,Math.min(110,15*Math.max(...r.map((v,j)=>String(v||'').split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.length/Math.max(8,widths[j]-3))),0)))));
  const cells=Array.from({length:colCount},(_,j)=>{const raw=r[j];if(options.typedNumbers&&i>0&&typeof raw==='number'&&Number.isFinite(raw))return '<c r="'+letters(j)+(i+1)+'" s="4" t="n"><v>'+raw+'</v></c>';const v=String(raw??'');assert(v.length<=32767,'Uma célula excedeu o limite do Excel.');return '<c r="'+letters(j)+(i+1)+'" s="'+(i===0?1:options.technical?3:2)+'" t="inlineStr"><is><t xml:space="preserve">'+excelText(v)+'</t></is></c>';}).join('');
  return '<row r="'+(i+1)+'" ht="'+h+'" customHeight="1">'+cells+'</row>';
 }).join('');
 return X+'<worksheet xmlns="'+SS+'"><dimension ref="A1:'+last+'"/><sheetViews><sheetView workbookViewId="0" showGridLines="0">'+(options.freeze?'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>':'')+'</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>'+cols+'</cols><sheetData>'+body+'</sheetData>'+filter+'<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>';
}
const STYLES=X+'<styleSheet xmlns="'+SS+'"><fonts count="2"><font><sz val="10"/><name val="Arial"/><color rgb="FF243247"/></font><font><b/><sz val="10"/><name val="Arial"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17334F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" wrapText="0"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
function makeParts(sheets){
 const parts=new Map(),sheetEls=sheets.map((sh,i)=>'<sheet name="'+xmlEscape(sh.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"'+(sh.hidden?' state="hidden"':'')+'/>').join('');
 parts.set('xl/workbook.xml',X+'<workbook xmlns="'+SS+'" xmlns:r="'+RL+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+sheetEls+'</sheets><calcPr calcId="191029" calcMode="autoNoTable" iterate="1" iterateCount="100" iterateDelta="0.001"/></workbook>');
 parts.set('_rels/.rels',X+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+RL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 const r=sheets.map((sh,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+RL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+RL+'/styles" Target="styles.xml"/>';
 parts.set('xl/_rels/workbook.xml.rels',X+'<Relationships xmlns="'+PKG+'">'+r+'</Relationships>');
 parts.set('xl/styles.xml',STYLES);
 for(let i=0;i<sheets.length;i++)parts.set('xl/worksheets/sheet'+(i+1)+'.xml',worksheet(sheets[i].rows,sheets[i].widths,sheets[i]));
 parts.set('[Content_Types].xml',X+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');
 return parts;
}
function header(len){const a=new Uint8Array(len);return {a,d:view(a)};}
export async function writeZip(parts){
 const local=[],central=[];let offset=0,centralSize=0,total=0;
 for(const [name,text] of parts){
  assert(validPath(name),zipError);const n=enc.encode(name),raw=typeof text==='string'?enc.encode(text):text;total+=raw.length;
  assert(raw.length<=MAX_ENTRY&&total<=EXPANDED_MAX,'A exportação excede o limite de dados. Exporte menos questões por vez.');
  let packed=raw,method=0;try{if(globalThis.CompressionStream){const c=await transform(raw,true,Math.min(MAX_ENTRY,raw.length+65536));if(c.length<raw.length){packed=c;method=8;}}}catch{}
  const crc=crc32(raw),{a:h,d}=header(30);d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x0800,true);d.setUint16(8,method,true);d.setUint16(12,0x0021,true);d.setUint32(14,crc,true);d.setUint32(18,packed.length,true);d.setUint32(22,raw.length,true);d.setUint16(26,n.length,true);
  const {a:c,d:cd}=header(46);cd.setUint32(0,0x02014b50,true);cd.setUint16(4,20,true);cd.setUint16(6,20,true);cd.setUint16(8,0x0800,true);cd.setUint16(10,method,true);cd.setUint16(14,0x0021,true);cd.setUint32(16,crc,true);cd.setUint32(20,packed.length,true);cd.setUint32(24,raw.length,true);cd.setUint16(28,n.length,true);cd.setUint32(42,offset,true);
  local.push(h,n,packed);central.push(c,n);offset+=h.length+n.length+packed.length;centralSize+=c.length+n.length;
  assert(offset+centralSize+22<=XLSX_MAX_BYTES,'O arquivo ultrapassou 32 MB. Exporte em partes.');
 }
 const {a:e,d}=header(22);d.setUint32(0,0x06054b50,true);d.setUint16(8,parts.size,true);d.setUint16(10,parts.size,true);d.setUint32(12,centralSize,true);d.setUint32(16,offset,true);
 return new Blob([...local,...central,e],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export async function writeXlsx(sheets){return writeZip(makeParts(sheets));}
