// Avalia+ V4 — question snapshots, points (integer cents) and stable forms.
import {normalizeQuestion, Q_TYPES, Q_DIFFICULTIES, safeQuestionImage} from './questions-model.js?v=3.1';
import {decodeTargets} from './model.js?v=2.0';
export const MAX_PROOF_QUESTIONS=60, MAX_PROOF_BYTES=650000;
const text=(v,n,label,required=false)=>{const s=String(v??'').trim();if((required&&!s)||s.length>n)throw Error(label+': '+(required?'informe um valor de até ':'limite de ')+n+' caracteres.');return s;};
export const validId=v=>typeof v==='string'&&v.length>0&&v.length<=160&&!v.includes('/');
export function scoreUnits(v){
 if(v===''||v==null)throw Error('Informe a pontuação.');
 const n=Number(v),c=Math.round(n*100);
 if(!Number.isFinite(n)||c<1||c>1000000||Math.abs(n*100-c)>1e-6)throw Error('Use pontuação positiva de até 10.000, com no máximo duas casas decimais.');
 return c;
}
export const pointsText=c=>(c/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
export function distributePoints(total,n){
 if(!Number.isSafeInteger(total)||!Number.isInteger(n)||n<1||total<n)throw Error('A pontuação total deve permitir pelo menos 0,01 ponto por questão.');
 const base=Math.floor(total/n),rem=total%n;
 return Array.from({length:n},(_,i)=>base+(i<rem?1:0));
}
const unique=arr=>[...new Set(arr.filter(Boolean))];
export function evaluationSnapshot(e){
 if(!validId(e.id))throw Error('Avaliação inválida.');
 const ts=decodeTargets(e.targets||[]);
 return {id:e.id,version:e.version,title:text(e.title,160,'Título da avaliação',true),type:text(e.type,80,'Tipo'),periodLabel:text(e.periodLabel,150,'Período'),year:String(e.year??''),term:text(e.term,100,'Período avaliativo'),stage:text(e.stage,100,'Etapa'),grade:text(e.grade,100,'Série'),date:text(e.date,10,'Data'),score:scoreUnits(e.score),
 classes:unique(ts.map(t=>t.className)),disciplines:unique(ts.map(t=>t.subjectName)),teachers:unique(ts.map(t=>t.teacherName))};
}
export function snapshotQuestion(q){
 if(!q||!validId(q.id)||!Number.isSafeInteger(q.version)||q.version<1)throw Error('Questão inválida. Atualize o banco.');
 const v=normalizeQuestion(q);
 return {id:q.id,sourceVersion:q.version,type:v.type,discipline:v.discipline,topic:v.topic,skill:v.skill,difficulty:v.difficulty,statement:v.statement,options:v.options,correctIndex:v.correctIndex,expectedAnswer:v.expectedAnswer,explanation:v.explanation,source:v.source,authorName:text(q.authorName,100,'Autoria',true),imageData:v.imageData,imageAlt:v.imageAlt};
}
function verifySnapshot(q){
 if(!q||!validId(q.id)||!Number.isSafeInteger(q.sourceVersion)||q.sourceVersion<1)throw Error('Cópia da questão inválida.');
 // Validate the frozen content without fetching a source that may be private now.
 if(Object.hasOwn(q,'difficulty')&&!Object.hasOwn(Q_DIFFICULTIES,q.difficulty))throw Error('Classificação da questão inválida.');
 const difficulty=Object.hasOwn(Q_DIFFICULTIES,q.difficulty)?q.difficulty:'media';
 const v=normalizeQuestion({...q,visibility:'pessoal',difficulty});
 const snap=snapshotQuestion({...v,id:q.id,version:q.sourceVersion,authorName:q.authorName});
 // Old snapshots did not retain these fields: never invent historical classification.
 if(!Object.hasOwn(q,'difficulty'))delete snap.difficulty;
 if(!Object.hasOwn(q,'topic'))delete snap.topic;
 if(!Object.hasOwn(q,'skill'))delete snap.skill;
 return snap;
}
function rng(seed){
 let a=seed>>>0;
 return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
function shuffled(arr,random){
 const a=Array.from(arr);for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;
}
export function drawQuestions(eligible,chosen,count,random=Math.random){
 if(!Number.isInteger(count)||count<1||count>MAX_PROOF_QUESTIONS)throw Error('Informe uma quantidade válida para o sorteio.');
 const used=new Set(chosen),pool=Array.from(new Map(eligible.filter(q=>!q.archived&&!used.has(q.id)).map(q=>[q.id,q])).values());
 if(count>pool.length)throw Error('Há somente '+pool.length+' questão(ões) disponíveis para esses critérios.');
 if(chosen.length+count>MAX_PROOF_QUESTIONS)throw Error('Limite de '+MAX_PROOF_QUESTIONS+' questões por prova.');
 return shuffled(pool,random).slice(0,count);
}
export function buildForms(questions,formCount,shuffleQuestions,shuffleOptions,seed){
 if(![1,2,3,4].includes(formCount)||!Number.isSafeInteger(seed)||seed<0||seed>4294967295)throw Error('Configuração de versões inválida.');
 const signatures=new Set(),ids=questions.map(q=>q.id);
 const byId=new Map(questions.map(q=>[q.id,q]));
 return Array.from({length:formCount},(_,idx)=>{
  let items,sig;
  // A uses the authored order. Subsequent forms try different realizable
  // permutations. When impossible (e.g. one discursive item), retain mapping.
  for(let attempt=0;attempt<48;attempt++){
   const random=rng((seed+Math.imul(idx+1,0x9E3779B9)+Math.imul(attempt,0x85EBCA6B))>>>0);
   const order=idx&&shuffleQuestions?shuffled(ids,random):Array.from(ids);
   items=order.map(id=>{const q=byId.get(id),indices=Array.from({length:q.options.length},(_,i)=>i);
    return {id,optionOrder:idx&&shuffleOptions&&q.type==='multipla'?shuffled(indices,random):indices};
   });
   sig=JSON.stringify(items);if(!signatures.has(sig)||!idx||(!shuffleQuestions&&!shuffleOptions))break;
  }
  signatures.add(sig);
  return {label:formCount===1?'Única':String.fromCharCode(65+idx),items};
 });
}
export function normalizeProof(input,evaluation,questionSnapshots,seed){
 const title=text(input.title,160,'Título da prova',true);
 const instructions=text(input.instructions,4000,'Orientações');
 const formCount=Number(input.formCount),shuffleQuestions=formCount>1&&input.shuffleQuestions===true,shuffleOptions=formCount>1&&input.shuffleOptions===true;
 if(![1,2,3,4].includes(formCount))throw Error('Selecione a quantidade de versões.');
 if(!Array.isArray(input.items)||input.items.length<1||input.items.length>MAX_PROOF_QUESTIONS)throw Error('Selecione de 1 a '+MAX_PROOF_QUESTIONS+' questões.');
 const evalSnap=evaluationSnapshot(evaluation),ids=new Set(),mode=input.pointMode==='custom'?'custom':'equal';
 const points=mode==='equal'?distributePoints(evalSnap.score,input.items.length):null;
 const questions=Array.from(input.items,(r,i)=>{
  if(!validId(r.id)||ids.has(r.id))throw Error('Questões repetidas ou inválidas.');ids.add(r.id);
  const snap=questionSnapshots.get(r.id);if(!snap)throw Error('Uma questão não está mais disponível. Atualize o banco.');
  return {...verifySnapshot(snap),points:mode==='equal'?points[i]:scoreUnits(r.points)};
 });
 const sum=questions.reduce((a,q)=>a+q.points,0);
 if(sum!==evalSnap.score)throw Error('A soma das questões ('+pointsText(sum)+') precisa ser igual à pontuação da avaliação ('+pointsText(evalSnap.score)+').');
 const responseLines=Number(input.responseLines);
 if(![2,3,4,5,6,8,10].includes(responseLines))throw Error('Selecione uma quantidade válida de linhas.');
 const payload={schema:1,evaluation:evalSnap,instructions,pointMode:mode,formCount,shuffleQuestions,shuffleOptions,showPoints:input.showPoints===true,responseLines,seed,questions,forms:buildForms(questions,formCount,shuffleQuestions,shuffleOptions,seed)};
 const content=JSON.stringify(payload);
 if(new TextEncoder().encode(content).length>MAX_PROOF_BYTES)throw Error('A prova excedeu o limite de armazenamento. Reduza o número ou o tamanho das questões com imagens.');
 return {title,evaluationId:evalSnap.id,evaluationVersion:evalSnap.version,questionCount:questions.length,totalPoints:sum,formCount,content};
}
export function readProof(record){
 let p;try{p=JSON.parse(record.content);}catch{throw Error('Conteúdo da prova inválido.');}
 if(!p||p.schema!==1||p.evaluation?.id!==record.evaluationId||p.evaluation?.version!==record.evaluationVersion||p.evaluation?.score!==record.totalPoints||!Array.isArray(p.questions)||p.questions.length!==record.questionCount||!Array.isArray(p.forms)||p.forms.length!==record.formCount||p.formCount!==record.formCount||p.questions.length<1||p.questions.length>MAX_PROOF_QUESTIONS)throw Error('Conteúdo da prova inválido.');
 if(![1,2,3,4].includes(p.formCount)||!['equal','custom'].includes(p.pointMode)||typeof p.shuffleOptions!=='boolean'||typeof p.shuffleQuestions!=='boolean'||typeof p.showPoints!=='boolean'||![2,3,4,5,6,8,10].includes(p.responseLines)||!Number.isSafeInteger(p.seed)||p.seed<0||p.seed>4294967295||typeof p.instructions!=='string'||p.instructions.length>4000)throw Error('Configuração da prova inválida.');
 const e=p.evaluation;
 for(const k of ['title','type','periodLabel','year','term','stage','grade','date'])if(typeof e[k]!=='string')throw Error('Identificação da avaliação inválida.');
 for(const k of ['classes','disciplines','teachers'])if(!Array.isArray(e[k])||!e[k].length||e[k].length>15||e[k].some(v=>typeof v!=='string'||v.length>200))throw Error('Vínculo armazenado inválido.');
 const seen=new Set();
 for(const q of p.questions){verifySnapshot(q);if(seen.has(q.id)||!Number.isSafeInteger(q.points)||q.points<1)throw Error('Questão armazenada inválida.');seen.add(q.id);}
 if(p.questions.reduce((a,q)=>a+q.points,0)!==record.totalPoints)throw Error('Pontuação armazenada inválida.');
 const map=new Map(p.questions.map(q=>[q.id,q]));
 for(let fi=0;fi<p.forms.length;fi++){
  const f=p.forms[fi];if(f.label!==(p.formCount===1?'Única':String.fromCharCode(65+fi))||!Array.isArray(f.items)||f.items.length!==map.size||new Set(f.items.map(x=>x.id)).size!==map.size)throw Error('Versão de prova inválida.');
  for(const item of f.items){const q=map.get(item.id);if(!q||!Array.isArray(item.optionOrder)||item.optionOrder.length!==q.options.length||new Set(item.optionOrder).size!==q.options.length||item.optionOrder.some(i=>!Number.isInteger(i)||i<0||i>=q.options.length))throw Error('Alternativas armazenadas inválidas.');}
 }
 return p;
}
export function orderedQuestions(p,formIndex){
 const f=p.forms[formIndex];if(!f)throw Error('Versão de prova inválida.');
 const map=new Map(p.questions.map(q=>[q.id,q]));
 return f.items.map((item,i)=>{const q=map.get(item.id);return {...q,number:i+1,displayOptions:item.optionOrder.map(j=>q.options[j]),displayCorrect:item.optionOrder.indexOf(q.correctIndex)};});
}
export function answerFor(q){
 if(q.type==='discursiva')return q.expectedAnswer;
 return q.type==='vf'?q.displayOptions[q.displayCorrect]:String.fromCharCode(65+q.displayCorrect)+') '+q.displayOptions[q.displayCorrect];
}
