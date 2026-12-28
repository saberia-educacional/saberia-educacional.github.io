// The sheet uses the original, measured IAISIM coordinates. The black
// registration markers and orientation stair must never be moved or scaled
// independently of the bubbles. Omitted question rows are not scanned.
import {TEMPLATE as T} from './omr-engine.js?v=5.0';
import {esc} from './model.js?v=2.0';
export const CARD_VIEWBOX='-135 -240 1270 1796.1';
const clip=(s,n)=>String(s??'').length>n?String(s).slice(0,n-1)+'…':String(s??'');
const tx=(x,y,s,size=19,anchor='start',weight='normal',fill='#161616')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="'+anchor+'" font-weight="'+weight+'" fill="'+fill+'">'+esc(s)+'</text>';
const rect=(x,y,w,h,o='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" '+o+'/>';
const square=([x,y],side)=>rect(x-side/2,y-side/2,side,side,'fill="#000"');
const circle=([x,y],filled=false)=>'<circle cx="'+x+'" cy="'+y+'" r="'+T.bubbleR+'" fill="'+(filled?'#000':'none')+'" stroke="#444" stroke-width="1.5"/>';
const logo=(url,x,y,w,h)=>url?'<image href="'+esc(url)+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="xMidYMid meet"/>':'';
const field=(x,y,w,label)=>tx(x,y-8,label,19)+rect(x,y,w,45,'fill="none" stroke="#333" stroke-width="1.5"');
export function cardMarkup(record,p,branding={},identity=null){
 const n=p.questions.length,forms=p.forms.length;
 if(identity&&(!/^\d{9}$/.test(identity.code)||!Number.isInteger(identity.form)||identity.form<0||identity.form>=forms))throw Error('Identificação inválida.');
 if(n<1||n>60||forms<1||forms>4)throw Error('Prova fora do limite do cartão Avalia+.');
 if(!p.questions.some(q=>q.type!=='discursiva'))throw Error('Esta prova contém somente questões discursivas.');
 // Keep the whole marker array including those beside unused groups.
 let s='<svg xmlns="http://www.w3.org/2000/svg" class="av-card-svg" viewBox="'+CARD_VIEWBOX+'" role="img" aria-label="Cartão-resposta Avalia+ com '+n+' questões" font-family="Arial, sans-serif">';
 s+=rect(-135,-240,1270,1796.1,'fill="white"');
 s+=logo(branding.saberia,-42,-212,218,96)+logo(branding.logo,824,-212,218,96);
 s+=tx(500,-180,clip(branding.name,44),23,'middle','bold')+tx(500,-144,'AVALIA+  |  CARTÃO-RESPOSTA',27,'middle','bold','#183c64')+tx(500,-112,clip(record.title,54),21,'middle','bold')+tx(500,-81,n+' questão(ões) na prova · '+(forms===1?'Versão única — marque A':'Versões '+p.forms.map(f=>f.label).join(', ')),18,'middle');
 s+=tx(500,-42,identity?clip(p.evaluation.disciplines.join(' · '),88):'Preencha completamente as marcações com caneta azul ou preta.',17,'middle');
 s+=T.big.map(q=>square(q,T.bigSide)).join('')+T.small.map(q=>square(q,T.smallSide)).join('');
 // Orientation stair matching original left-hand fiducial.
 s+=rect(-20,931.6,28,28,'fill="#000"')+rect(8,959.6,28,28,'fill="#000"')+rect(-20,987.6,28,28,'fill="#000"')+rect(8,1015.6,28,28,'fill="#000"')+rect(-20,1043.6,56.1,22.5,'fill="#000"');
 s+=field(149,8,350,'Nome')+field(510,8,220,'Turma')+field(742,8,218,'Data');
 if(identity){
 const parts=String(identity.studentName).match(/.{1,39}(?:\s|$)|.{1,39}/g)||[''];
 s+=tx(158,parts.length>1?26:37,clip(parts[0].trim(),39),15,'start','bold');if(parts.length>1)s+=tx(158,44,clip(parts.slice(1).join('').trim(),39),15,'start','bold');
 s+=tx(518,37,clip(identity.className,23),14,'start','bold');
 const date=p.evaluation.date;if(/^\d{4}-\d{2}-\d{2}$/.test(date||''))s+=tx(754,37,date.split('-').reverse().join('/'),16,'start','bold');
 }
 s+=tx(150,78,'CÓDIGO DO ESTUDANTE',19,'start','bold')+tx(480,78,'VERSÃO',17,'middle','bold');
 const cols=T.id;
 for(const [index,col] of cols.entries()){
  s+=rect(col[0][0]-15.5,85,31,37,'fill="none" stroke="#999" stroke-width="1"');
  if(identity)s+=tx(col[0][0],111,identity.code[index],19,'middle','bold');
  s+=col.map((pt,d)=>circle(pt,!!identity&&Number(identity.code[index])===d)).join('');
 }
 for(let i=0;i<10;i++)s+=tx(146,cols[0][i][1]+6,String(i),18,'end');
 T.key.slice(0,forms).forEach((pt,i)=>{s+=circle(pt,!!identity&&identity.form===i)+tx(pt[0]-23,pt[1]+6,String.fromCharCode(65+i),19,'end','bold');});
 s+=tx(150,494,identity?'Código preenchido pelo SABERIA.':'Até 9 dígitos, da esquerda para a direita.',14);
 for(let i=0;i<n;i++){
  const row=T.q[i];
  if(i%10===0)row.forEach(([x,y],j)=>{s+=tx(x,y-25,String.fromCharCode(65+j),19,'middle','bold');});
  s+=tx(row[0][0]-23,row[0][1]+6,String(i+1),19,'end','bold')+row.map(pt=>circle(pt)).join('');
 }
 // The rightmost question column (71–100) is not used by V4 proofs.
 // Keep this text distant from all retained registration markers.
 s+=tx(804,134,'ORIENTAÇÕES',20,'start','bold','#183c64');
 ['Use caneta azul ou preta.','Preencha completamente.','','Verdadeiro / Falso:','A = Verdadeiro','B = Falso','','Discursiva: responda na prova.','Não marque esta linha.','','Não dobre nem amasse','o cartão.','Não risque os marcadores.'].forEach((l,i)=>{if(l)s+=tx(804,167+i*28,l,16);});
 s+=tx(500,1410,'SABERIA · Avalia+  |  '+n+' posições · Cartão de leitura óptica',18,'middle','bold','#183c64');
 s+=tx(500,1440,'Imprima em A4, escala 100%, sem cabeçalhos e rodapés do navegador.',16,'middle');
 return s+'</svg>';
}
export function openCardPrint(record,p,branding){return openCardsPrint(record,p,branding,[null]);}
export function openCardsPrint(record,p,branding,identities,providedWindow=null){
 if(!Array.isArray(identities)||!identities.length||identities.length>100)throw Error('Selecione até 100 cartões.');
 const svg=identities.map(a=>'<section class="card-page">'+cardMarkup(record,p,branding,a)+'</section>').join(''),w=providedWindow||window.open('','_blank');
 if(!w)throw Error('Permita pop-ups para imprimir o cartão.');
 try{
  w.document.open();w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>'+esc('Cartão-resposta — '+record.title)+'</title><style>body{margin:0;background:#e6eaf0;color:#1b3047;font:14px Arial}.bar{position:sticky;top:0;background:#142b45;color:white;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 18px}.bar button{font:600 14px Arial;border:0;padding:10px 15px;border-radius:6px;cursor:pointer}.av-card-svg{display:block;background:white;width:190mm;height:auto;max-width:100%;margin:10px auto;box-shadow:0 1px 12px #0002}@page{size:A4 portrait;margin:8mm}@media print{body{background:white;margin:0}.bar{display:none}.card-page{break-inside:avoid;break-after:page}.card-page:last-child{break-after:auto}.av-card-svg{width:190mm;height:auto;margin:0 auto;max-width:none;box-shadow:none;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><div class="bar"><span>Cartão-resposta · A4 · escala 100%</span><button id="printCard">Imprimir / Salvar PDF</button></div>'+svg+'</body></html>');w.document.close();
  w.document.getElementById('printCard').onclick=async()=>{const b=w.document.getElementById('printCard');b.disabled=true;try{await Promise.race([Promise.all([branding.saberia,branding.logo].filter(Boolean).map(src=>new Promise(resolve=>{const im=new w.Image();im.onload=im.onerror=resolve;im.src=src;}))),new Promise(resolve=>setTimeout(resolve,2000))]);w.print();}finally{b.disabled=false;}};
  return w;
 }catch(e){w.close();throw e;}
}
