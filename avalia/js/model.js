export const MAX_TARGETS=10;
export const TYPES=['Diagnóstica','Formativa','Somativa','Bimestral','Simulado','Recuperação','Institucional'];
export const STATUSES={rascunho:'Rascunho',planejada:'Planejada',aplicada:'Aplicada'};
export const SCOPES={docente:'Docente',institucional:'Institucional',rede:'Rede de ensino'};
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const keyOf=t=>JSON.stringify([t.classId,t.subjectId,t.teacherId]);
export function buildTargets(data,teacherId=null){
 const classes=new Map((data?.classes||[]).map(x=>[x.id,x])),subjects=new Map((data?.subjects||[]).map(x=>[x.id,x])),teachers=new Map((data?.teachers||[]).map(x=>[x.id,x]));
 const seen=new Map();
 const add=(r,index)=>{
  const c=classes.get(r.classId),s=subjects.get(r.subjectId),t=teachers.get(r.teacherId);
  if(!c||!s||!t||(teacherId&&r.teacherId!==teacherId))return;
  const item={classId:c.id,subjectId:s.id,teacherId:t.id,className:c.name,subjectName:s.name,teacherName:t.name,index};
  if(!seen.has(keyOf(item)))seen.set(keyOf(item),item);
 };
 (data?.lessons||[]).forEach((l,i)=>add(l,teacherId?i:-1));
 if(!teacherId){
  (data?.curriculum||[]).forEach(l=>add(l,-1));
  // Sem distribuição, o gestor pode planejar com as disciplinas e seus responsáveis cadastrados.
  if(!seen.size)for(const c of classes.values())for(const s of subjects.values())add({classId:c.id,subjectId:s.id,teacherId:s.teacherId},-1);
 }
 return [...seen.values()].sort((a,b)=>(a.className+' '+a.subjectName+' '+a.teacherName).localeCompare(b.className+' '+b.subjectName+' '+b.teacherName,'pt-BR'));
}
function str(v,max,label,required=true){
 const s=String(v??'').trim();if((required&&!s)||s.length>max)throw Error(label+': '+(required?'informe até ':'limite de ')+max+' caracteres.');return s;
}
export function normalize(input,catalog,scope){
 if(!catalog||typeof catalog.periodId!=='string'||catalog.periodId.length>102||!/^p_[a-z0-9_]+$/.test(catalog.periodId))throw Error('Selecione um período letivo disponível.');
 // A regra compara o rótulo com o nome armazenado no período: preserve o valor exato.
 const periodLabel=catalog.periodLabel;
 if(typeof periodLabel!=='string'||!periodLabel.trim()||periodLabel.length>80)throw Error('Nome do período letivo inválido.');
 if(catalog.revisionId!=null&&(typeof catalog.revisionId!=='string'||catalog.revisionId.length>100))throw Error('Revisão acadêmica inválida.');
 const requested=Array.isArray(input.targetKeys)?[...new Set(input.targetKeys)]:[];
 if(!requested.length||requested.length>MAX_TARGETS)throw Error('Selecione de 1 a '+MAX_TARGETS+' combinações de turma, disciplina e responsável.');
 const targets=requested.map(k=>catalog.targets.find(t=>keyOf(t)===k));
 if(targets.some(t=>!t))throw Error('Os vínculos acadêmicos mudaram. Atualize e selecione novamente.');
 if(targets.some(t=>['classId','subjectId','teacherId','className','subjectName','teacherName'].some(k=>typeof t[k]!=='string'||!t[k]||t[k].length>200)))throw Error('Um cadastro acadêmico tem identificação inválida ou muito extensa.');
 const year=Number(input.year),score=Number(input.score),date=String(input.date||'');
 if(!Number.isInteger(year)||year<1900||year>2200)throw Error('Informe um ano letivo válido (1900 a 2200).');
 if(!String(input.score??'').trim()||!Number.isFinite(score)||score<=0||score>10000)throw Error('A pontuação deve ser maior que zero e até 10.000.');
 if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw Error('Informe uma data válida.');
 if(!Object.hasOwn(STATUSES,input.status))throw Error('Situação inválida.');
 if(input.status!=='rascunho'&&!date)throw Error('Informe a data de aplicação para planejar ou marcar como aplicada.');
 return {scope,networkId:null,title:str(input.title,160,'Título'),type:str(input.type,80,'Tipo de avaliação'),year,
  periodId:catalog.periodId,periodLabel,revisionId:catalog.revisionId||'',
  term:str(input.term,80,'Período avaliativo'),stage:str(input.stage,80,'Etapa de ensino'),grade:str(input.grade,100,'Ano/Série',false),
  date,score,notes:str(input.notes,4000,'Orientações',false),status:input.status,targets};
}
export function filterRecords(records,{search='',status='',scope='',year='',archived=false}={}){
 const q=search.trim().toLocaleLowerCase('pt-BR');
 return records.filter(r=>r.archived===archived&&(!status||r.status===status)&&(!scope||r.scope===scope)&&(!year||String(r.year)===String(year))&&(!q||[r.title,r.type,r.periodLabel,r.term,...r.targets.flatMap(t=>[t.className,t.subjectName,t.teacherName])].join(' ').toLocaleLowerCase('pt-BR').includes(q)));
}
