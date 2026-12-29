export const NAME='Professor Digital',VERSION='1.0';
export const kinds={agenda:'Agenda',plan:'Planejamento',diary:'Diário pedagógico',material:'Materiais didáticos',method:'Metodologias ativas',inclusion:'Educação inclusiva',followup:'Acompanhamento discente',portfolio:'Portfólio docente'};
export const states={draft:'Rascunho',planned:'Planejado',active:'Em andamento',done:'Concluído',archived:'Arquivado'};
export const subtypes={agenda:['Reunião','Entrega','Atividade','Lembrete'],plan:['Plano de ensino','Plano de aula','Sequência didática','Projeto interdisciplinar'],diary:['Aula','Atividade','Reposição'],material:['Texto','Atividade','Apresentação','Vídeo','Link','Roteiro','Questões','Outro'],method:['Aprendizagem baseada em projetos','Sala de aula invertida','Aprendizagem colaborativa','Rotação por estações','Investigação','Gamificação','Outro'],inclusion:['Estratégia coletiva','Adaptação pedagógica','Acessibilidade','Acompanhamento individual'],followup:['Observação pedagógica','Intervenção','Recuperação','Acompanhamento'],portfolio:['Experiência','Produção didática','Projeto','Formação','Reflexão','Relato de prática']};
export const labels={title:'Título',objective:'Objetivos',content:'Conteúdo',strategy:'Estratégia / metodologia',resources:'Recursos',evaluation:'Avaliação e evidências',notes:'Observações',url:'Link HTTPS do recurso',tags:'Marcadores',minutes:'Duração (minutos)'};
export const iso=()=>new Date().toLocaleDateString('sv-SE');
export const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(v);
export const newId=()=> 'pd_'+crypto.randomUUID().replaceAll('-','');
export const fail=s=>{throw Error(s)};
export const text=(v,n,label,required=false)=>{if(typeof v!=='string')fail(label+' inválido.');v=v.trim();if(v.length>n||required&&!v)fail(label+': '+(required?'preencha de 1 a '+n:'máximo de '+n)+' caracteres.');return v};
const key=(v,label)=>{if(v==='')return '';if(!id(v))fail(label+' inválido.');return v};
export function date(v,optional=true){if(v===''&&optional)return '';if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail('Data inválida.');return v;}
export const safeLogo=v=>typeof v==='string'&&v.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)?v:'';
export function safeUrl(v){v=text(v,1800,'Link');if(!v)return '';let u;try{u=new URL(v)}catch{fail('Informe um endereço HTTPS válido.')}if(u.protocol!=='https:'||u.username||u.password)fail('Utilize somente URLs HTTPS, sem credenciais.');if(u.href.length>1800)fail('O endereço HTTPS excede o limite de 1800 caracteres.');return u.href;}
const attendanceCodes=['pending','present','absent','justified'];
export const attendanceName={pending:'Não registrada',present:'Presente',absent:'Ausente',justified:'Justificada'};
export function parseAttendance(v){try{return JSON.parse(v)}catch{return []}}
export function normalizeAttendance(v){
 if(typeof v!=='string'||v.length>60000)fail('Lista de frequência muito extensa.');let a;try{a=JSON.parse(v)}catch{fail('Lista de frequência inválida.')}
 if(!Array.isArray(a)||a.length>300)fail('Máximo de 300 estudantes por registro de aula.');
 const used=new Set();return JSON.stringify(a.map(r=>{const studentId=key(r.studentId,'Estudante');if(!studentId||used.has(studentId))fail('Identificação de frequência duplicada.');used.add(studentId);if(!attendanceCodes.includes(r.presence))fail('Presença inválida.');return {studentId,name:text(r.name,200,'Nome',true),presence:r.presence};}));
}
export function defaults(k){if(!Object.hasOwn(kinds,k))fail('Tipo inválido.');return {title:'',subtype:subtypes[k][0],status:'draft',date:iso(),due:'',periodId:'',classId:'',subjectId:'',className:'',subject:'',studentId:'',studentName:'',objective:'',content:'',strategy:'',resources:'',evaluation:'',notes:'',url:'',tags:'',sourceId:'',minutes:0,attendance:'[]'};}
export function normalize(k,d){
 if(!Object.hasOwn(kinds,k))fail('Tipo inválido.');if(!subtypes[k].includes(d.subtype))fail('Categoria inválida.');if(!Object.hasOwn(states,d.status))fail('Situação inválida.');
 const a={title:text(d.title,160,'Título',true),subtype:d.subtype,status:d.status,date:date(d.date),due:date(d.due),periodId:key(d.periodId,'Período'),classId:key(d.classId,'Turma'),subjectId:key(d.subjectId,'Componente'),className:text(d.className,200,'Turma'),subject:text(d.subject,200,'Componente curricular'),studentId:key(d.studentId,'Estudante'),studentName:text(d.studentName,200,'Estudante'),objective:text(d.objective,4000,'Objetivo'),content:text(d.content,20000,'Conteúdo'),strategy:text(d.strategy,12000,'Estratégia'),resources:text(d.resources,6000,'Recursos'),evaluation:text(d.evaluation,6000,'Avaliação'),notes:text(d.notes,6000,'Observações'),url:safeUrl(d.url),tags:text(d.tags,400,'Marcadores'),sourceId:key(d.sourceId,'Referência'),minutes:d.minutes,attendance:normalizeAttendance(d.attendance)};
 if(!Number.isInteger(a.minutes)||a.minutes<0||a.minutes>30000)fail('Duração inválida.');
 if(a.classId&&!a.periodId||a.subjectId&&!a.classId)fail('Vínculo acadêmico incompleto.');
 if(a.due&&a.date&&a.due<a.date)fail('O prazo não pode anteceder a data de início.');
 if(k==='diary'&&!a.date)fail('Informe a data da aula.');
 if(!['inclusion','followup'].includes(k)&&(a.studentId||a.studentName))fail('O dado individual é restrito ao acompanhamento.');
 if(k!=='diary'&&a.attendance!=='[]')fail('A frequência é restrita ao diário.');
 return a;
}
export function readEntry(raw,i,u,entry){
 if(!raw||raw.institutionId!==i||raw.ownerUid!==u||raw.entryId!==entry||!id(entry)||!Object.hasOwn(kinds,raw.kind)||!Number.isInteger(raw.version)||raw.version<1||String(raw.version)!==raw.revisionKey)fail('Registro incompatível.');
 return {...raw,id:entry,data:normalize(raw.kind,raw.data)};
}
const fold=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function filterEntries(rows,{kind='',search='',status='all',classKey='',from='',to=''}={}){
 const s=fold(search);return rows.filter(r=>(!kind||r.kind===kind)&&(status==='all'?r.data.status!=='archived':r.data.status===status)&&(!classKey||classKey===r.data.periodId+'|'+r.data.classId)&&(!from||r.data.date>=from)&&(!to||r.data.date<=to)&&(!s||fold([r.data.title,r.data.subject,r.data.className,r.data.tags,r.data.subtype,r.data.studentName].join(' ')).includes(s))).sort((a,b)=>b.data.date.localeCompare(a.data.date)||a.data.title.localeCompare(b.data.title,'pt-BR'));
}
export function contextFrom(period,revision,link,manager=false){
 const data=revision?.data;if(!data||!Array.isArray(data.lessons)||!Array.isArray(data.classes)||!Array.isArray(data.subjects))return {targets:[],lessons:[]};
 const t=data.teachers||[],c=data.classes||[],s=data.subjects||[],spaces=data.spaces||[],targets=[],lessons=[],seen=new Set();
 for(const [index,l] of data.lessons.entries()){
  if(!manager&&(!link||link.kind!=='professor'||l.teacherId!==link.targetId))continue;
  if(!id(l.classId)||!id(l.subjectId))continue;
  const cls=c.find(x=>x.id===l.classId),sub=s.find(x=>x.id===l.subjectId);if(!cls||!sub)continue;
  const target={periodId:period.id,periodLabel:period.name,classId:cls.id,className:cls.name,subjectId:sub.id,subject:sub.name,index,teacherId:l.teacherId,teacherName:t.find(x=>x.id===l.teacherId)?.name||'',revisionId:period.revisionId||''};
  const k=cls.id+'|'+sub.id;if(!seen.has(k)){seen.add(k);targets.push(target);}
  let slot=data.slots?.[l.slot];if(!slot&&typeof l.slot==='string')slot=data.slots?.find(x=>x.id===l.slot||x.name===l.slot);
  const day=typeof l.day==='number'?(data.days?.[l.day]??String(l.day)):l.day;
  lessons.push({...target,day:String(day??''),slotLabel:slot?.name||String(l.slot??''),start:slot?.start||'',end:slot?.end||'',space:spaces.find(x=>x.id===l.spaceId)?.name||''});
 }
 return {targets,lessons};
}
export function attendanceStats(rows){
 const out={present:0,absent:0,justified:0,pending:0};for(const x of rows)if(Object.hasOwn(out,x.presence))out[x.presence]++;
 const denominator=out.present+out.absent+out.justified;return {...out,total:rows.length,rate:denominator?100*out.present/denominator:null};
}
export function summarize(entries){
 const live=entries.filter(x=>x.data.status!=='archived'),counts=Object.fromEntries(Object.keys(kinds).map(k=>[k,live.filter(x=>x.kind===k).length]));
 const today=iso(),due=live.filter(x=>x.data.due&&x.data.status!=='done'&&x.data.due<=today).length;
 return {counts,due,completed:live.filter(x=>x.data.status==='done').length,attendance:attendanceStats(live.filter(x=>x.kind==='diary').flatMap(x=>parseAttendance(x.data.attendance)))};
}
export function csv(rows){return '\ufeff'+rows.map(row=>row.map(x=>{let s=String(x??'');if(typeof x!=='number'&&(/^[\s\uFEFF]*[=+\-@]/u.test(s)||/^[\t\r\n]/u.test(s)))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(';')).join('\r\n');}
export function entryText(r,{privateDetail=true}={}){
 const d=r.data,sections=[r.data.title,kinds[r.kind]+' · '+d.subtype+' · '+states[d.status],['Data: '+(d.date||'—'),d.due?'Prazo: '+d.due:'',d.className?'Turma: '+d.className:'',d.subject?'Componente: '+d.subject:'',d.minutes?'Duração: '+d.minutes+' min':''].filter(Boolean).join(' | ')];
 if(privateDetail&&d.studentName)sections.push('Estudante: '+d.studentName);
 for(const [key,label] of Object.entries(labels))if(!['title','minutes','tags'].includes(key)&&d[key])sections.push(label.toUpperCase()+'\n'+d[key]);
 if(r.kind==='diary'){const a=attendanceStats(parseAttendance(d.attendance));sections.push('FREQUÊNCIA REGISTRADA\nPresentes: '+a.present+' | Ausentes: '+a.absent+' | Justificadas: '+a.justified+' | Não registradas: '+a.pending);}
 if(d.tags)sections.push('Marcadores: '+d.tags);
 return sections.join('\n\n');
}
export function assist(task,topic,subject,level,goal,duration){
 const header=[topic||'Tema a definir',subject&&'Componente: '+subject,level&&'Público: '+level,goal&&'Objetivo: '+goal,duration&&'Tempo: '+duration].filter(Boolean).join('\n');
 const templates={plan:'OBJETIVOS\nDefinir uma habilidade observável e os conhecimentos prévios.\n\nABERTURA\nApresentar situação-problema e sondar conhecimentos.\n\nDESENVOLVIMENTO\nModelar exemplos, propor investigação em pares e prática autônoma.\n\nENCERRAMENTO\nSocializar soluções e realizar bilhete de saída.\n\nAVALIAÇÃO\nUsar critério explícito de compreensão, argumentação e aplicação.\n\nACESSIBILIDADE\nOferecer representação visual e textual, alternativas de resposta e tempo adequado.',material:'ROTEIRO DE ATIVIDADE\n1. Apresentação contextualizada do tema.\n2. Exemplo guiado com apoio visual.\n3. Exercício de compreensão e aplicação.\n4. Desafio de transferência para outra situação.\n5. Autoavaliação e síntese.\n\nInclua enunciados claros, critérios de correção e acessibilidade. Verifique todo conteúdo antes de disponibilizar.',inclusion:'BARREIRAS A MAPEAR\nAcesso à informação, comunicação, participação, organização e expressão da aprendizagem.\n\nESTRATÉGIAS\nDiversificar meios de apresentação, antecipar etapas, oferecer opções de participação, instruções objetivas e recursos acessíveis.\n\nACOMPANHAMENTO\nObservar evidências, ouvir estudante e equipe, adaptar sem reduzir objetivos de aprendizagem de forma automática. Não inferir diagnósticos.',method:'PROPOSTA DE METODOLOGIA ATIVA\nQuestão orientadora contextualizada.\nTimes com funções rotativas e critérios de colaboração.\nInvestigação, criação de produto, feedback e revisão.\nSocialização e avaliação formativa por rubrica.\n\nPlanejar alternativas acessíveis e trabalho individual quando necessário.',followup:'PLANO DE ACOMPANHAMENTO\nDescrever evidência observável sem rótulo.\nDefinir objetivo específico e prazo.\nPlanejar atividades diferenciadas e apoio.\nRegistrar recursos e indicadores de progresso.\nReavaliar e ajustar em data combinada com a equipe.'};
 if(!Object.hasOwn(templates,task))fail('Tarefa inválida.');return header+'\n\n'+templates[task]+'\n\nMinuta orientativa — revisar e adaptar à realidade da turma antes de utilizar.';
}
