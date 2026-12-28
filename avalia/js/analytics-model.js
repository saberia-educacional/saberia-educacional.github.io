// Avalia+ V5.4 — analytics on confirmed, immutable card identities and the
// current saved correction. Revisions are never counted as separate results.
import {readProof,validId,orderedQuestions} from './proofs-model.js?v=5.4';
import {readResult,resultPreview} from './results-model.js?v=5.4';
export const MAX_REPORT_PROOFS=15;
export const DEFAULT_TARGET=60;
export const PLAN_STATUSES={planejada:'Planejada',andamento:'Em andamento',concluida:'Concluída'};
export const RESULT_STATES={complete:'Nota final',partial:'Discursiva pendente',missing:'Sem correção',invalid:'Inconsistente'};
export const TYPE_NAMES={multipla:'Múltipla escolha',vf:'Verdadeiro/falso',discursiva:'Discursiva'};
export const DIFFICULTIES={facil:'Fácil',media:'Média',dificil:'Difícil'};
const fold=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const compare=(a,b)=>String(a).localeCompare(String(b),'pt-BR',{numeric:true,sensitivity:'base'});
export const ratio=(n,d)=>d>0?n/d*100:null;
export const rounded=n=>n===null||!Number.isFinite(n)?null:Math.round(n*100)/100;
export const percentText=n=>n===null||!Number.isFinite(n)?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:1,minimumFractionDigits:1})+'%';
export const gradeText=n=>Number.isFinite(n)?(n/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
export const classKey=a=>JSON.stringify([a.periodId,a.classId]);
const periodKey=p=>JSON.stringify([p.evaluation.year,p.evaluation.periodLabel]);
const questionKey=(examId,id)=>JSON.stringify([examId,id]);
const validIdentity=(a,x,p,lock)=>!!a&&a.institutionId===x.institutionId&&a.proofId===x.id&&a.createdBy===x.createdBy&&validId(a.studentUid)&&validId(a.classId)&&validId(a.periodId)&&typeof a.studentName==='string'&&a.studentName.trim()&&typeof a.className==='string'&&a.className.trim()&&/^\d{9}$/.test(a.code)&&a.id===a.code&&Number.isInteger(a.form)&&a.form>=0&&a.form<p.forms.length&&Number.isInteger(a.proofVersion)&&a.proofVersion>0&&lock?.proofVersion===a.proofVersion&&lock.createdBy===x.createdBy;
export function proofCatalog(records,uid,institutionId){
 const valid=[],invalid=[];
 for(const x of records){if(x.institutionId!==institutionId||x.createdBy!==uid||x.status!=='pronta')continue;
  try{const p=readProof(x);valid.push({id:x.id,title:x.title,archived:x.archived===true,period:periodKey(p),periodLabel:p.evaluation.periodLabel,year:p.evaluation.year,date:p.evaluation.date,disciplines:[...new Set([...p.evaluation.disciplines,...p.questions.map(q=>q.discipline)])],evaluationTitle:p.evaluation.title,questionCount:p.questions.length,totalPoints:x.totalPoints});}
  catch{invalid.push({id:x.id,title:x.title});}
 }
 return {items:valid.sort((a,b)=>String(b.date).localeCompare(String(a.date))||compare(a.title,b.title)),invalid};
}
export function filterCatalog(items,{period='',discipline='',archive='active',search=''}={}){
 const s=fold(search);return items.filter(x=>(!period||x.period===period)&&(!discipline||x.disciplines.includes(discipline))&&(archive==='all'||x.archived===(archive==='archived'))&&(!s||fold([x.title,x.evaluationTitle,x.disciplines.join(' ')].join(' ')).includes(s)));
}
export function analyzeBundles(bundles){
 const exams=[],rows=[],warnings=[],plans=[];
 for(const bundle of bundles){
  const x=bundle.exam,p=readProof(x),period=periodKey(p),meta={id:x.id,title:x.title,date:p.evaluation.date,period,year:p.evaluation.year,periodLabel:p.evaluation.periodLabel,evaluationTitle:p.evaluation.title,totalPoints:x.totalPoints,archived:x.archived===true,questions:p.questions.map((q,k)=>({key:questionKey(x.id,q.id),id:q.id,number:k+1,type:q.type,discipline:q.discipline,topic:q.topic||'',skill:q.skill||'',difficulty:q.difficulty||'',statement:q.statement,points:q.points,options:q.options,correctIndex:q.correctIndex}))};
  exams.push(meta);
  const resultMap=new Map(),seenResult=new Set();
  for(const r of bundle.results||[]){if(seenResult.has(r.code)){resultMap.set(r.code,null);warnings.push('Resultado duplicado em '+x.title+'.');}else{seenResult.add(r.code);resultMap.set(r.code,r);}}
  const used=new Set(),seenStudent=new Set(),duplicateStudents=new Set();
  for(const a of bundle.assigned||[]){if(seenStudent.has(a.studentUid))duplicateStudents.add(a.studentUid);seenStudent.add(a.studentUid);}
  for(const a of bundle.assigned||[]){
   if(!validIdentity(a,x,p,bundle.lock)||used.has(a.code)||duplicateStudents.has(a.studentUid)){warnings.push('Vínculo de cartão inconsistente em '+x.title+'.');used.add(a.code);continue;}
   used.add(a.code);
   const base={examId:x.id,examTitle:x.title,date:meta.date,period,periodLabel:meta.periodLabel,year:meta.year,periodId:a.periodId,classId:a.classId,className:a.className,classKey:classKey(a),studentUid:a.studentUid,studentName:a.studentName,code:a.code,form:p.forms[a.form].label,formIndex:a.form,totalPoints:x.totalPoints,state:'missing',final:null,percent:null,objective:null,discursive:null,pending:null,version:null,items:[]};
   if(!resultMap.has(a.code)){rows.push(base);continue;}
   const r=resultMap.get(a.code);
   try{
    if(!r||r.id!==a.code||r.institutionId!==x.institutionId||r.proofId!==x.id||r.studentUid!==a.studentUid||r.code!==a.code||r.proofVersion!==a.proofVersion||r.form!==a.form||r.createdBy!==x.createdBy||!Number.isSafeInteger(r.version)||r.version<1)throw Error('Identidade divergente.');
    const review=readResult(x,r,p),g=resultPreview(p,review,review.discursive),ordered=orderedQuestions(p,a.form);
    base.state=g.pendingDiscursive?'partial':'complete';base.final=g.finalPoints;base.percent=ratio(g.finalPoints??0,g.totalPoints);
    if(base.state==='partial')base.percent=null;
    base.objective=g.earned;base.objectiveMax=g.objectiveMax;base.discursive=g.discursiveEarned;base.discursiveMax=g.discursiveMax;base.pending=g.pendingDiscursive;base.version=r.version;
    base.items=g.rows.map((rr,j)=>{const q=ordered[j];let option=null;if(q.type!=='discursiva'&&/^[A-E]$/.test(rr.value)&&rr.status!=='invalid'){const pos=rr.value.charCodeAt(0)-65;option=p.forms[a.form].items[j].optionOrder[pos];}return {key:questionKey(x.id,q.id),type:q.type,discipline:q.discipline,topic:q.topic||'',skill:q.skill||'',difficulty:q.difficulty||'',points:q.points,earned:rr.type==='discursiva'&&rr.manualScore===null?null:rr.earned,status:rr.status,option};});
   }catch{base.state='invalid';base.final=null;base.percent=null;base.objective=null;base.discursive=null;base.pending=null;base.version=null;base.items=[];warnings.push('Resultado inconsistente em '+x.title+' (cartão '+a.code+').');}
   rows.push(base);
  }
  for(const r of bundle.results||[])if(!used.has(r.code))warnings.push('Correção sem cartão correspondente em '+x.title+'.');
  for(const plan of bundle.plans||[]){if(plan.institutionId===x.institutionId&&plan.proofId===x.id&&plan.createdBy===x.createdBy&&validId(plan.id))plans.push(plan);else warnings.push('Plano de intervenção inconsistente em '+x.title+'.');}
 }
 return {exams,rows,warnings,plans};
}
export function filterRows(data,{classId='',studentId='',search=''}={}){
 const s=fold(search);return data.rows.filter(r=>(!classId||r.classKey===classId)&&(!studentId||r.studentUid===studentId)&&(!s||fold(r.studentName+' '+r.code).includes(s)));
}
export function summarize(rows,threshold=DEFAULT_TARGET){
 const completed=rows.filter(r=>r.state==='complete'),pct=completed.map(r=>r.percent);
 return {issued:rows.length,complete:completed.length,partial:rows.filter(r=>r.state==='partial').length,missing:rows.filter(r=>r.state==='missing').length,invalid:rows.filter(r=>r.state==='invalid').length,students:new Set(rows.map(r=>r.studentUid)).size,coverage:ratio(completed.length,rows.length),average:pct.length?pct.reduce((a,b)=>a+b,0)/pct.length:null,minimum:pct.length?Math.min(...pct):null,maximum:pct.length?Math.max(...pct):null,below:pct.filter(v=>v<threshold).length,met:pct.filter(v=>v>=threshold).length,bands:[pct.filter(v=>v<25).length,pct.filter(v=>v>=25&&v<50).length,pct.filter(v=>v>=50&&v<75).length,pct.filter(v=>v>=75).length]};
}
function groups(rows,key,label,threshold){const m=new Map();for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,{key:k,label:label(r),rows:[]});m.get(k).rows.push(r);}return [...m.values()].map(v=>({key:v.key,label:v.label,...summarize(v.rows,threshold)})).sort((a,b)=>compare(a.label,b.label));}
export function breakdown(rows,threshold){
 return {classes:groups(rows,r=>r.classKey,r=>r.className+' / '+r.periodLabel,threshold),students:groups(rows,r=>r.studentUid,r=>r.studentName,threshold),exams:groups(rows,r=>r.examId,r=>r.examTitle,threshold)};
}
function itemAccumulator(key,label,extra={}){return {key,label,scored:0,pending:0,earned:0,max:0,correct:0,wrong:0,blank:0,multiple:0,invalid:0,optionCounts:[0,0,0,0,0],...extra};}
function accumulate(t,i){
 if(i.earned===null){t.pending++;return;}
 t.scored++;t.earned+=i.earned;t.max+=i.points;
 if(i.type!=='discursiva'){if(['correct','wrong','blank','multiple','invalid'].includes(i.status))t[i.status]++;if(Number.isInteger(i.option)&&i.option>=0&&i.option<5)t.optionCounts[i.option]++;}
}
const enrich=t=>({...t,performance:ratio(t.earned,t.max)});
export function itemIndicators(data,rows){
 const items=new Map(),disc=new Map(),skill=new Map(),topic=new Map(),difficulty=new Map();
 // Include questions without results in the selected scope.
 for(const exam of data.exams){for(const q of exam.questions)items.set(q.key,itemAccumulator(q.key,exam.title+' / Q'+q.number,{...q,examId:exam.id,examTitle:exam.title}));}
 const add=(map,k,i)=>{if(!map.has(k))map.set(k,itemAccumulator(k,k));accumulate(map.get(k),i);};
 for(const r of rows)for(const i of r.items){const item=items.get(i.key);if(item)accumulate(item,i);add(disc,i.discipline||'Sem disciplina',i);add(skill,i.skill||'Sem habilidade registrada',i);add(topic,i.topic||'Sem conteúdo registrado',i);add(difficulty,DIFFICULTIES[i.difficulty]||'Sem dificuldade registrada',i);}
 const order=m=>[...m.values()].map(enrich).sort((a,b)=>compare(a.label,b.label));
 return {questions:[...items.values()].map(enrich),disciplines:order(disc),skills:order(skill),topics:order(topic),difficulties:order(difficulty)};
}
const text=(v,max,label,required=false)=>{const s=String(v??'').trim();if((required&&!s)||s.length>max)throw Error(label+': informe '+(required?'de 1 a ':'até ')+max+' caracteres.');return s;};
export function normalizePlan(input){
 if(!['turma','estudante'].includes(input.targetType)||!/^\d{9}$/.test(input.assignmentCode)||!Object.hasOwn(PLAN_STATUSES,input.status))throw Error('Selecione o público e a situação do plano.');
 const deadline=String(input.deadline??'');if(deadline&&!/^\d{4}-\d{2}-\d{2}$/.test(deadline))throw Error('Prazo inválido.');
 if(deadline){const d=new Date(deadline+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==deadline)throw Error('Prazo inválido.');}
 return {targetType:input.targetType,assignmentCode:input.assignmentCode,title:text(input.title,160,'Título',true),goal:text(input.goal,500,'Objetivo',true),action:text(input.action,2000,'Ação pedagógica',true),notes:text(input.notes,1500,'Acompanhamento'),deadline,status:input.status};
}
export function suggestionRows(bd,threshold){return bd.students.filter(r=>r.average!==null&&r.average<threshold).sort((a,b)=>a.average-b.average||compare(a.label,b.label));}
export const reportNumber=n=>rounded(n)??'';
export function csvText(rows){
 const cell=v=>{let s=typeof v==='number'?v.toLocaleString('pt-BR',{useGrouping:false,maximumFractionDigits:6}):String(v??'');if(typeof v!=='number'&&(/^[\s\uFEFF]*[=+\-@]/u.test(s)||/^[\t\r\n]/u.test(s)))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 return '\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n')+'\r\n';
}
export const resultTable=rows=>[['Prova','Data de aplicação','Período','Turma','Estudante','Código','Versão','Situação','Nota final','Pontuação máxima','Desempenho (%)','Objetiva (pontos)','Discursiva (pontos)','Discursivas pendentes','Revisão'],
 ...rows.map(r=>[r.examTitle,r.date,r.periodLabel,r.className,r.studentName,r.code,r.form,RESULT_STATES[r.state],r.final===null?'':r.final/100,r.totalPoints/100,reportNumber(r.percent),r.objective===null?'':r.objective/100,r.discursive===null?'':r.discursive/100,r.pending??'',r.version??''])];
export const groupTable=(group,title)=>[[title,'Cartões vinculados','Notas finais','Pendentes','Sem correção','Inconsistentes','Estudantes únicos','Cobertura (%)','Média normalizada (%)','Abaixo da referência','Na referência ou acima'],...group.map(g=>[g.label,g.issued,g.complete,g.partial,g.missing,g.invalid,g.students,reportNumber(g.coverage),reportNumber(g.average),g.below,g.met])];
export const itemTable=group=>[['Categoria','Itens pontuados','Discursivas pendentes','Pontos obtidos','Pontos possíveis','Desempenho (%)','Acertos objetivos','Erros objetivos','Em branco','Múltiplas','Inválidas'],...group.map(i=>[i.label,i.scored,i.pending,i.earned/100,i.max/100,reportNumber(i.performance),i.correct,i.wrong,i.blank,i.multiple,i.invalid])];
export const questionsTable=group=>[['Prova','Questão (ordem original)','Tipo','Disciplina','Conteúdo','Habilidade','Dificuldade','Enunciado','Itens pontuados','Pendentes','Pontos obtidos','Pontos possíveis','Desempenho (%)','Acertos','Erros','Em branco','Múltiplas','Inválidas','A original','B original','C original','D original','E original'],...group.map(i=>[i.examTitle,i.number,TYPE_NAMES[i.type],i.discipline,i.topic||'Não registrado',i.skill||'Não registrada',DIFFICULTIES[i.difficulty]||'Não registrada',i.statement,i.scored,i.pending,i.earned/100,i.max/100,reportNumber(i.performance),i.type==='discursiva'?'':i.correct,i.type==='discursiva'?'':i.wrong,i.type==='discursiva'?'':i.blank,i.type==='discursiva'?'':i.multiple,i.type==='discursiva'?'':i.invalid,...i.optionCounts.map((n,j)=>i.type==='discursiva'||j>=i.options.length?'':n)])];
export const planTable=(plans,exams)=>[['Prova','Público','Turma','Estudante','Título','Objetivo','Ação','Prazo','Situação','Acompanhamento','Arquivado'],...plans.map(p=>[exams.find(x=>x.id===p.proofId)?.title||'',p.targetType==='turma'?'Turma':'Estudante',p.className,p.studentName,p.title,p.goal,p.action,p.deadline,PLAN_STATUSES[p.status]||p.status,p.notes,p.archived?'Sim':'Não'])];
