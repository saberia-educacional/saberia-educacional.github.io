// V5.0 — no persistent grades. Always use the frozen proof and its displayed
// permutations; never silently assume version A or a compressed student ID.
import {orderedQuestions} from './proofs-model.js?v=5.4';
export const LETTERS='ABCDE';
export function reviewReading(reading,p){
 const single=x=>x?.state==='single'&&Number.isInteger(x.value);
 const idDigits=reading.idDigits.map(d=>single(d)?String(d.value):d.state==='multiple'||d.doubt?'?':'-');
 const idDoubt=reading.idDigits.some(d=>d.state==='multiple'||d.doubt)||!/^[0-9]+-*$/.test(idDigits.join(''));
 const key=reading.key;
 const form=single(key)&&!key.doubt&&key.value<p.forms.length?key.value:null;
 const answerRows=Array.from({length:p.questions.length},(_,i)=>{
  const a=reading.answers[i];
  const value=single(a)?LETTERS[a.value]:a?.state==='multiple'?'*':'-';
  return {value,original:value,flag:a?.doubt?'Marcação duvidosa':a?.state==='multiple'?'Múltiplas marcações':'',changed:false};
 });
 return {code:idDoubt?'':idDigits.join('').replace(/-+$/,''),idDigits,idDoubt,form,keyText:single(key)?LETTERS[key.value]+(key.doubt?' (duvidosa)':''):key.state==='multiple'?'Múltipla':'Em branco',answerRows,markers:reading.markers,source:'optical',confirmed:false};
}
export function manualReview(p){
 return {code:'',idDigits:[],idDoubt:false,form:p.forms.length===1?0:null,keyText:'Não lida',answerRows:p.questions.map(()=>({value:'-',original:'-',flag:'',changed:false})),markers:null,source:'manual',confirmed:false};
}
export function gradePreview(p,review){
 if(!Number.isInteger(review.form)||review.form<0||review.form>=p.forms.length)return null;
 const qs=orderedQuestions(p,review.form);
 const rows=qs.map((q,i)=>{
  const r=review.answerRows[i],value=r.value,base={...r,number:q.number,type:q.type,points:q.points,answerCount:q.displayOptions.length,correct:q.type==='discursiva'?'':LETTERS[q.displayCorrect]};
  if(q.type==='discursiva')return {...base,status:'discursiva',earned:0,warning:value!=='-'?'Marcação ignorada: questão discursiva.':''};
  if(value==='-')return {...base,status:'blank',earned:0,warning:''};
  if(value==='*')return {...base,status:'multiple',earned:0,warning:'Mais de uma alternativa marcada.'};
  if(!LETTERS.slice(0,q.displayOptions.length).includes(value))return {...base,status:'invalid',earned:0,warning:'Alternativa inexistente nesta questão.'};
  const ok=value===base.correct;return {...base,status:ok?'correct':'wrong',earned:ok?q.points:0,warning:''};
 });
 const sum=rs=>rs.reduce((s,r)=>s+r.points,0);
 const objective=rows.filter(r=>r.type!=='discursiva'),discursive=rows.filter(r=>r.type==='discursiva');
 return {rows,objectiveMax:sum(objective),discursiveMax:sum(discursive),earned:objective.reduce((s,r)=>s+r.earned,0),correct:objective.filter(r=>r.status==='correct').length,objectiveCount:objective.length,discursiveCount:discursive.length,blank:objective.filter(r=>r.status==='blank').length,multiple:objective.filter(r=>r.status==='multiple').length,invalid:objective.filter(r=>r.status==='invalid').length,flags:rows.filter(r=>r.flag||r.warning).length};
}
