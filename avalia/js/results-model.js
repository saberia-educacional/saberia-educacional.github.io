// Avalia+ V5.3 — persistent corrections. All points are integer hundredths.
// The confirmed responses and teacher-awarded discursive scores are the source
// of truth; summary fields are recomputed and checked against the frozen proof.
import {readProof,orderedQuestions,validId} from './proofs-model.js?v=5.4';
import {LETTERS,gradePreview} from './correction-model.js?v=5.4';
export const RESULT_MAX_BYTES=125000;
export const RESULT_FLAGS=['','Marcação duvidosa','Múltiplas marcações'];
export const validCode=c=>typeof c==='string'&&/^\d{1,9}$/.test(c);
const text=(v,max,label,required=false)=>{
 if(typeof v!=='string')throw Error(label+' inválido(a).');
 const s=v.trim();if((required&&!s)||s.length>max)throw Error(label+': '+(required?'informe até ':'limite de ')+max+' caracteres.');return s;
};
export function manualPoints(v,max){
 if(v===''||v===null||v===undefined)return null;
 if(typeof v==='string'&&!/^\d+(?:[.,]\d{1,2})?$/.test(v.trim()))throw Error('Informe uma pontuação com até duas casas decimais.');
 const n=Number(typeof v==='string'?v.replace(',','.') : v),p=Math.round(n*100);
 if(!Number.isFinite(n)||!Number.isSafeInteger(p)||Math.abs(n*100-p)>1e-6||p<0||p>max)throw Error('Pontuação discursiva fora do intervalo permitido.');
 return p;
}
const validAnswer=v=>typeof v==='string'&&/^[-*A-E]$/.test(v);
const validSource=v=>['manual','optical'].includes(v);
export function resultPreview(proof,review,discursive={}){
 const g=gradePreview(proof,review);
 if(!g)return null;
 const qs=orderedQuestions(proof,review.form);
 const details=g.rows.map((r,i)=>{
  if(r.type!=='discursiva')return {...r,question:qs[i],manualScore:null,feedback:''};
  const s=discursive[i]??{},score=s.score===undefined?null:s.score;
  if(score!==null&&(!Number.isSafeInteger(score)||score<0||score>r.points))throw Error('Pontuação inválida na questão '+r.number+'.');
  return {...r,question:qs[i],manualScore:score,feedback:s.feedback??'',earned:score??0,status:score===null?'discursiva':'corrigida'};
 });
 const ds=details.filter(r=>r.type==='discursiva'),disEarned=ds.reduce((n,r)=>n+r.earned,0),pending=ds.filter(r=>r.manualScore===null).length;
 return {...g,rows:details,discursiveEarned:disEarned,pendingDiscursive:pending,finalPoints:pending?null:g.earned+disEarned,totalPoints:g.objectiveMax+g.discursiveMax};
}
export function normalizeResult(record,input,verifiedProof=null){
 const proof=verifiedProof||readProof(record);
 if(!validCode(input.code))throw Error('Informe o código numérico do estudante (1 a 9 dígitos).');
 const form=input.form;
 if(!Number.isInteger(form)||form<0||form>=proof.forms.length)throw Error('Selecione a versão da prova.');
 if(!validSource(input.source)||!Array.isArray(input.answerRows)||input.answerRows.length!==proof.questions.length)throw Error('Respostas inválidas.');
 const qs=orderedQuestions(proof,form),answers=Array.from(input.answerRows,(r,i)=>{
  if(!r||!validAnswer(r.value)||!validAnswer(r.original)||!RESULT_FLAGS.includes(r.flag))throw Error('Resposta inválida na questão '+(i+1)+'.');
  if(qs[i].type==='discursiva')return {value:'-',original:r.original,flag:r.flag,changed:r.original!=='-'};
  return {value:r.value,original:r.original,flag:r.flag,changed:r.value!==r.original};
 });
 const discursive=Array.from(qs,(q,i)=>{
  const r=input.discursive?.[i]??{};
  if(q.type!=='discursiva'){
   if(r.score!==undefined&&r.score!==null||r.feedback)throw Error('Questão objetiva não aceita nota discursiva.');
   return null;
  }
  const score=r.score===undefined?null:r.score;
  if(score!==null&&(!Number.isSafeInteger(score)||score<0||score>q.points))throw Error('Pontuação inválida na questão '+(i+1)+'.');
  return {score,feedback:text(r.feedback??'',1000,'Comentário da questão '+(i+1))};
 });
 const originalCode=text(input.originalCode??'',9,'Código originalmente lido');
 if(originalCode&&!validCode(originalCode))throw Error('Código original inválido.');
 const idDigits=Array.from(input.idDigits??[]);
 if(idDigits.length>9||idDigits.some(v=>typeof v!=='string'||!/^[-?0-9]$/.test(v)))throw Error('Leitura de identificação inválida.');
 const keyText=text(input.keyText??'',100,'Versão originalmente lida');
 const markers=input.markers??null;
 if(markers!==null&&(!Number.isInteger(markers)||markers<0||markers>100))throw Error('Leitura dos marcadores inválida.');
 const review={code:input.code,form,source:input.source,answerRows:answers,idDigits,originalCode,keyText,markers};
 const g=resultPreview(proof,review,discursive);
 const content=JSON.stringify({schema:1,source:review.source,answerRows:answers,discursive,idDigits,originalCode,keyText,markers});
 if(new TextEncoder().encode(content).length>RESULT_MAX_BYTES)throw Error('Resultado excede o limite. Reduza os comentários.');
 return {code:input.code,form,content,objectivePoints:g.earned,objectiveMax:g.objectiveMax,discursivePoints:g.discursiveEarned,discursiveMax:g.discursiveMax,pendingDiscursive:g.pendingDiscursive,finalPoints:g.finalPoints??-1};
}
export function readResult(record,saved,verifiedProof=null){
 let data;try{data=JSON.parse(saved.content);}catch{throw Error('Resultado armazenado inválido.');}
 if(!data||data.schema!==1||!Array.isArray(data.discursive)||data.discursive.length!==record.questionCount)throw Error('Resultado armazenado inválido.');
 const normalized=normalizeResult(record,{...data,form:saved.form,code:saved.code},verifiedProof);
 for(const k of ['code','form','objectivePoints','objectiveMax','discursivePoints','discursiveMax','pendingDiscursive','finalPoints'])if(normalized[k]!==saved[k])throw Error('Resultado armazenado inconsistente. Confira o histórico.');
 return {...JSON.parse(normalized.content),code:saved.code,form:saved.form,confirmed:true,idDoubt:false};
}
