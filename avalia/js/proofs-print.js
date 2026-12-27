import {esc} from './model.js?v=2.0';
import {safeQuestionImage} from './questions-model.js?v=3.1';
import {readProof,orderedQuestions,answerFor,pointsText} from './proofs-model.js?v=4.0';
import {dateBR} from './planning.js?v=2.0';
const safeLogo=v=>typeof v==='string'&&v.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)?v:'';
const lines=s=>esc(s).replace(/\r?\n/g,'<br>');
export function proofMarkup(record,formIndex,key,branding){
 const p=readProof(record),f=p.forms[formIndex],e=p.evaluation,qs=orderedQuestions(p,formIndex);
 const logo=safeLogo(branding.logo),saberia=branding.saberia;
 const head='<header class="exam-head"><img class="exam-logo" src="'+esc(saberia)+'" alt="SABERIA"><div><strong>'+esc(branding.name)+'</strong><h1>'+esc(record.title)+'</h1><p>'+esc(e.title)+'</p><div class="exam-version">'+(key?'GABARITO · ':'PROVA · ')+(f.label==='Única'?'VERSÃO ÚNICA':'VERSÃO '+esc(f.label))+'</div></div>'+(logo?'<img class="exam-logo" src="'+esc(logo)+'" alt="Logo institucional">':'<div></div>')+'</header>';
 const meta='<div class="exam-meta"><div><b>Disciplina(s):</b> '+esc(e.disciplines.join(', '))+'</div><div><b>Turma(s):</b> '+esc(e.classes.join(', '))+'</div><div><b>Professor(es):</b> '+esc(e.teachers.join(', '))+'</div><div><b>Aplicação:</b> '+esc(e.date?dateBR(e.date):'____/____/______')+' &nbsp; <b>Valor:</b> '+pointsText(e.score)+'</div></div>';
 const identification=key?'':'<div class="exam-identification"><div>Nome: <span></span></div><div class="exam-ident-row"><div>Turma: <span></span></div><div>Nº/Matrícula: <span></span></div><div>Nota: <span></span></div></div></div>';
 const intro=key?'<p class="exam-key-note">Material de uso docente. Questões discursivas devem ser corrigidas de acordo com a resposta esperada.</p>':(p.instructions?'<div class="exam-instructions"><b>Orientações</b><p>'+lines(p.instructions)+'</p></div>':'');
 const body=qs.map(q=>{
  if(key)return '<article class="exam-question key-item"><div class="exam-q-title"><strong>Questão '+q.number+'</strong><span>'+pointsText(q.points)+' ponto(s)</span></div><p class="exam-answer">'+lines(answerFor(q))+'</p>'+(q.explanation?'<p><b>Comentário:</b> '+lines(q.explanation)+'</p>':'')+'</article>';
  const image=safeQuestionImage(q.imageData);
  const answer=q.type==='discursiva'?'<div class="exam-lines">'+Array.from({length:p.responseLines},()=>'<div></div>').join('')+'</div>':q.type==='vf'?'<div class="exam-vf">(&nbsp;&nbsp;) Verdadeiro &nbsp;&nbsp;&nbsp; (&nbsp;&nbsp;) Falso</div>':'<div class="exam-options">'+q.displayOptions.map((v,i)=>'<div><strong>'+String.fromCharCode(65+i)+')</strong><span>'+lines(v)+'</span></div>').join('')+'</div>';
  return '<article class="exam-question"><div class="exam-q-title"><strong>Questão '+q.number+'</strong>'+(p.showPoints?'<span>'+pointsText(q.points)+' ponto(s)</span>':'')+'</div><p class="exam-statement">'+lines(q.statement)+'</p>'+(image?'<figure><img src="'+esc(image)+'" alt="'+esc(q.imageAlt)+'"></figure>':'')+(q.source?'<p class="exam-source">Fonte: '+esc(q.source)+'</p>':'')+answer+'</article>';
 }).join('');
 return '<section class="exam-sheet">'+head+meta+identification+intro+body+'</section>';
}
export const proofPaperCSS=`
.exam-sheet{font:11pt Arial,sans-serif;color:#151922;background:white;padding:14mm;max-width:210mm;margin:10px auto;box-shadow:0 1px 10px #0002;overflow-wrap:anywhere;text-align:left}
.exam-head{display:grid;grid-template-columns:32mm minmax(0,1fr) 32mm;align-items:center;gap:3mm;text-align:center;border-bottom:2px solid #26384e;padding-bottom:4mm;margin-bottom:3mm}
.exam-head h1{color:#151922;font:bold 15pt/1.2 Arial,sans-serif;margin:2mm 0}.exam-head p{font-size:10pt;margin:0}.exam-logo{width:100%;height:15mm;object-fit:contain}.exam-version{font-size:10pt;font-weight:bold;letter-spacing:.05em;border:1px solid #78818c;padding:1mm 3mm;display:inline-block;margin-top:2mm}
.exam-meta{font-size:9.5pt;display:grid;grid-template-columns:1fr 1fr;gap:2mm 5mm;margin-bottom:4mm}.exam-identification{font-size:10pt;margin-bottom:4mm}.exam-identification>div,.exam-ident-row>div{display:flex;align-items:baseline;gap:2mm;min-width:0}.exam-identification span{border-bottom:1px solid #333;flex:1;height:5mm;min-width:10mm}.exam-ident-row{display:grid!important;grid-template-columns:1fr 1.4fr .7fr;gap:4mm;margin-top:2mm}
.exam-instructions{border:1px solid #a1a8b3;padding:3mm;margin-bottom:4mm;font-size:10pt}.exam-instructions p{margin:1mm 0 0}.exam-question{padding:3mm 0;border-top:1px solid #b6bdc6;break-inside:avoid;page-break-inside:avoid}.exam-q-title{display:flex;justify-content:space-between;gap:3mm;margin-bottom:2mm;font-size:10pt}.exam-q-title span{color:#404a56;font-size:9pt;white-space:nowrap}.exam-statement{line-height:1.45;margin:0 0 2mm}.exam-options{display:grid;gap:1.5mm}.exam-options>div{display:grid;grid-template-columns:7mm minmax(0,1fr);gap:1mm;line-height:1.35}.exam-vf{margin:3mm 0}.exam-lines>div{height:7mm;border-bottom:1px solid #818995}.exam-source{font-size:8.5pt;color:#333;margin:1mm 0 2mm}.exam-question figure{margin:2mm 0;text-align:center}.exam-question figure img{max-width:100%;max-height:72mm;object-fit:contain}.exam-key-note{font-size:10pt;margin-bottom:3mm}.exam-answer{font-weight:bold;white-space:normal;line-height:1.4}.key-item p{margin:1mm 0}
@page{size:A4 portrait;margin:12mm}
@media print{html,body{margin:0;padding:0;background:white}.exam-print-toolbar{display:none!important}.exam-sheet{padding:0;max-width:none;margin:0;box-shadow:none}.exam-sheet:not(:last-child){break-after:page;page-break-after:always}.exam-head{break-inside:avoid;page-break-inside:avoid}}
`;
export function openProofPrint(record,indices,key,branding){
 const html=indices.map(i=>proofMarkup(record,i,key,branding)).join('');
 const w=window.open('','_blank');
 if(!w)throw Error('Permita a abertura de pop-ups para gerar a impressão.');
 try{
  w.document.open();w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>'+esc((key?'Gabarito — ':'Prova — ')+record.title)+'</title><style>body{margin:0;background:#e8ecf2;color:#222;font:14px Arial}.exam-print-toolbar{position:sticky;top:0;background:#14233b;color:white;padding:12px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px}.exam-print-toolbar button{border:0;border-radius:6px;padding:10px 16px;cursor:pointer;font-weight:bold}'+proofPaperCSS+'</style></head><body><div class="exam-print-toolbar"><span>'+(key?'Gabarito — material de uso docente':'Prova — impressão para aplicação')+'</span><button id="printExam">Imprimir / Salvar PDF</button></div>'+html+'</body></html>');w.document.close();
  const b=w.document.getElementById('printExam');b.onclick=async()=>{b.disabled=true;try{await Promise.race([Promise.all(Array.from(w.document.images,img=>img.decode?.().catch(()=>{}))),new Promise(r=>setTimeout(r,1800))]);w.print();}finally{b.disabled=false;}};
  w.opener=null;return w;
 }catch(e){w.close();throw e;}
}
