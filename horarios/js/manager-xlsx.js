// XLSX local, sem CDN ou envio de dados. Texto sempre em células inlineStr:
// nomes e textos que começam com "=" nunca são interpretados como fórmulas.
const utf8=new TextEncoder();
const xml=v=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rels="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships";
const bytes=v=>typeof v==="string"?utf8.encode(v):v;
function crc32(data){let c=0xffffffff;for(const v of data){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
const record=(len,fn)=>{const b=new Uint8Array(len),d=new DataView(b.buffer);fn((o,v)=>d.setUint16(o,v,true),(o,v)=>d.setUint32(o,v,true));return b;};
function zip(files){
 const locals=[],central=[];let offset=0,size=0;
 for(const [name,value] of files){
  const n=utf8.encode(name),b=bytes(value),crc=crc32(b);
  const local=record(30,(u16,u32)=>{u32(0,0x04034b50);u16(4,20);u16(6,0x0800);u16(12,0x21);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);});
  const c=record(46,(u16,u32)=>{u32(0,0x02014b50);u16(4,20);u16(6,20);u16(8,0x0800);u16(14,0x21);u32(16,crc);u32(20,b.length);u32(24,b.length);u16(28,n.length);u32(42,offset);});
  locals.push(local,n,b);central.push(c,n);offset+=local.length+n.length+b.length;size+=c.length+n.length;
 }
 const end=record(22,(u16,u32)=>{u32(0,0x06054b50);u16(8,files.length);u16(10,files.length);u32(12,size);u32(16,offset);});
 const result=new Uint8Array(offset+size+22);let at=0;for(const b of [...locals,...central,end]){result.set(b,at);at+=b.length;}return result;
}
function colName(n){let s="";for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function sheetXml(rows,drawing){
 const cols=Math.max(1,...rows.map(r=>r.length));
 return header+'<worksheet xmlns="'+ns+'" xmlns:r="'+rels+'"><cols>'+Array.from({length:cols},(_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.min(60,Math.max(i===0?36:22,...rows.slice(0,8).map(r=>String(r[i]??"").length+3)))+'" customWidth="1"/>').join("")+'</cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((value,j)=>{
 const addr=colName(j)+(i+1);
 if(typeof value==="number"&&Number.isFinite(value))return '<c r="'+addr+'"><v>'+value+'</v></c>';
 return '<c r="'+addr+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value===null?"—":value)+'</t></is></c>';
 }).join("")+'</row>').join("")+'</sheetData>'+(drawing?'<drawing r:id="rId1"/>':"")+'</worksheet>';
}
export function buildManagerWorkbook(sheets,image=null){
 const hasImage=!!(image&&image.data?.length&&["png","jpeg"].includes(image.ext));
 const files=[];
 const over=(path,type)=>'<Override PartName="/'+path+'" ContentType="'+type+'"/>';
 const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+rels+'/'+type+'" Target="'+target+'"/>';
 const wrap=v=>header+'<Relationships xmlns="'+pkg+'">'+v+'</Relationships>';
 files.push(["[Content_Types].xml",header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+(hasImage?'<Default Extension="'+image.ext+'" ContentType="image/'+image.ext+'"/>':"")+over("xl/workbook.xml","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml")+sheets.map((_,i)=>over("xl/worksheets/sheet"+(i+1)+".xml","application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml")).join("")+(hasImage?over("xl/drawings/drawing1.xml","application/vnd.openxmlformats-officedocument.drawing+xml"):"")+'</Types>']);
 files.push(["_rels/.rels",wrap(rel("rId1","officeDocument","xl/workbook.xml"))]);
 files.push(["xl/workbook.xml",header+'<workbook xmlns="'+ns+'" xmlns:r="'+rels+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>']);
 files.push(["xl/_rels/workbook.xml.rels",wrap(sheets.map((_,i)=>rel("rId"+(i+1),"worksheet","worksheets/sheet"+(i+1)+".xml")).join(""))]);
 sheets.forEach((s,i)=>files.push(["xl/worksheets/sheet"+(i+1)+".xml",sheetXml(s.rows,hasImage&&i===0)]));
 if(hasImage){
  const width=Math.max(1,Math.round(image.width||100)),height=Math.max(1,Math.round(image.height||60)),ratio=Math.min(1,160/width,85/height),cx=Math.round(width*ratio*9525),cy=Math.round(height*ratio*9525);
  files.push(["xl/worksheets/_rels/sheet1.xml.rels",wrap(rel("rId1","drawing","../drawings/drawing1.xml"))]);
  files.push(["xl/drawings/_rels/drawing1.xml.rels",wrap(rel("rId1","image","../media/logo."+image.ext))]);
  files.push(["xl/media/logo."+image.ext,image.data]);
  files.push(["xl/drawings/drawing1.xml",header+'<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="'+rels+'"><xdr:oneCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="'+cx+'" cy="'+cy+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Logo institucional"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>']);
 }
 return zip(files);
}
// O mesmo arquivo de logo institucional da sessão; conversão local inclui WebP.
export async function workbookLogo(dataUrl){
 if(!dataUrl)return null;
 if(typeof dataUrl!=="string"||dataUrl.length>180000||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl))return null;
 const img=new Image();
 await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("Logo institucional inválida."));img.src=dataUrl;});
 const scale=Math.min(1,320/img.naturalWidth,170/img.naturalHeight);
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
 const data=canvas.toDataURL("image/png").split(",")[1];
 return {ext:"png",data:Uint8Array.from(atob(data),x=>x.charCodeAt(0)),width:canvas.width,height:canvas.height};
}
