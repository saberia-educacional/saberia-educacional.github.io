import {normalize as configNormalize,defaultFor,threshold,validId,createId} from './model.js?v=8.0';
export const FLOW_VERSION='8.0';
export const statuses={draft:'Rascunho',pre:'Pré-conselho aberto',ready:'Pré-conselho encerrado',running:'Em reunião',closed:'Encerrado',homologated:'Homologado',cancelled:'Cancelado'};
export const phases={opening:'Abertura e quórum',collective:'Avaliação coletiva',individual:'Análise individual',deliberation:'Deliberações',closing:'Encerramento'};
export const groups={docente:'Docentes',profissional:'Profissionais',estudante:'Estudantes',responsavel:'Responsáveis',outro:'Outros'};
export const accessLabels={coletivo:'Etapa coletiva',restrito:'Análise individual',conducao:'Condução (proposição)'};
export const attendanceLabels={pending:'Não registrada',present:'Presente',absent:'Ausente',justified:'Ausência justificada'};
export const actionStates={planned:'Planejada',working:'Em andamento',done:'Concluída',cancelled:'Cancelada'};
export const recordNames={members:'Participantes',students:'Estudantes',feedback:'Registros do pré-conselho',academics:'Evidências acadêmicas',cases:'Análises individuais',motions:'Votações',decisions:'Deliberações',documents:'Documentos',actions:'Intervenções'};
export const kinds=Object.keys(recordNames);
export const manageMode=c=>['admin','manager'].includes(c?.mode);
export const staffMode=c=>['admin','manager','reader'].includes(c?.mode);
const fail=s=>{throw Error(s)};
export function text(v,n,label,req=false){if(typeof v!=='string')fail(label+' inválido.');const s=v.trim();if(s.length>n||req&&!s)fail(label+': '+(req?'informe de 1 a ':'máximo de ')+n+' caracteres.');return s;}
const id=(v,name,optional=false)=>{if(optional&&v==='')return '';if(!validId(v))fail(name+' inválido.');return v};
const one=(v,opts,name)=>{if(!opts.includes(v))fail(name+' inválido.');return v};
const int=(v,min,max,l)=>{if(!Number.isInteger(v)||v<min||v>max)fail(l+' inválido.');return v};
const num=(v,min,max,l)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail(l+' inválido.');return v};
const flag=(v,l)=>{if(typeof v!=='boolean')fail(l+' inválido.');return v};
const date=(v,label,optional=false)=>{if(optional&&v==='')return '';if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail(label+' inválida.');return v};
const hhmm=v=>{if(typeof v!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))fail('Horário inválido.');return v};
const ids=(v,n,l)=>{if(!Array.isArray(v)||v.length>n||v.some(x=>!validId(x))||new Set(v).size!==v.length)fail(l+' inválido.');return [...v]};
const snapshot=(v,k)=>{
 if(typeof v!=='string'||v.length>60000)fail('Parâmetros do conselho inválidos.');
 let rows;try{rows=JSON.parse(v)}catch{fail('Parâmetros inválidos.')}
 if(!Array.isArray(rows)||rows.length>60)fail('Máximo de 60 '+k+' por conselho.');
 return JSON.stringify(rows.map(r=>({id:id(r.id,k),data:configNormalize(k,r.data)})));
};
export function snapshotCatalog(rows,k){return snapshot(JSON.stringify(rows.filter(r=>r.data.active).map(r=>({id:r.id,data:r.data}))),k);}
export const parsed=(v)=>{try{return JSON.parse(v)}catch{return []}};
export function meetingDefaults(config){
 const t=config.types.find(x=>x.data.active);const p=config.periods.find(x=>x.data.active);
 const today=new Date().toLocaleDateString('sv-SE');
 return {title:'',scopeKind:'turma',scopeName:'',periodId:'',periodLabel:p?.data.name||'',year:new Date().getFullYear(),classIds:[],typeId:t?.id||'',typeName:t?.data.name||'',nature:t?.data.nature||'consultivo',isFinal:t?.data.isFinal||false,voting:t?.data.voting||false,extraordinary:false,date:today,time:'08:00',format:'presencial',location:'',agenda:'Abertura e verificação de quórum\nAvaliação coletiva\nAnálise individual\nDeliberações e encaminhamentos\nEncerramento',collectiveSummary:'',status:'draft',phase:'opening',convocationDate:'',opening:'',closing:'',memberUids:[],privateUids:[],voterUids:[],policy:config.settings[0]?.data||defaultFor('settings'),criteriaSnapshot:snapshotCatalog(config.criteria,'criteria'),rolesSnapshot:snapshotCatalog(config.roles,'roles')};
}
export function normMeeting(d){
 const r={title:text(d.title,160,'Título',true),scopeKind:one(d.scopeKind,['turma','curso','serie','etapa','agrupamento'],'Abrangência'),scopeName:text(d.scopeName,200,'Turma / agrupamento',true),periodId:id(d.periodId,'Período acadêmico',true),periodLabel:text(d.periodLabel,120,'Período avaliativo',true),year:int(d.year,1900,2200,'Ano letivo'),classIds:ids(d.classIds,20,'Turmas'),typeId:id(d.typeId,'Tipo'),typeName:text(d.typeName,100,'Tipo',true),nature:one(d.nature,['consultivo','deliberativo','misto'],'Natureza'),isFinal:flag(d.isFinal,'Final'),voting:flag(d.voting,'Votação'),extraordinary:flag(d.extraordinary,'Extraordinária'),date:date(d.date,'Data'),time:hhmm(d.time),format:one(d.format,['presencial','remoto','hibrido'],'Modalidade'),location:text(d.location,400,'Local ou link'),agenda:text(d.agenda,3000,'Pauta'),collectiveSummary:text(d.collectiveSummary,4000,'Síntese coletiva'),status:one(d.status,Object.keys(statuses),'Situação'),phase:one(d.phase,Object.keys(phases),'Etapa'),convocationDate:date(d.convocationDate,'Convocação',true),opening:text(d.opening,2000,'Abertura'),closing:text(d.closing,2000,'Encerramento'),memberUids:ids(d.memberUids,160,'Participantes'),privateUids:ids(d.privateUids,160,'Acesso individual'),voterUids:ids(d.voterUids,160,'Votantes'),policy:configNormalize('settings',d.policy),criteriaSnapshot:snapshot(d.criteriaSnapshot,'criteria'),rolesSnapshot:snapshot(d.rolesSnapshot,'roles')};
 if(r.classIds.length&&!r.periodId)fail('Selecione o período acadêmico das turmas.');if(r.privateUids.some(u=>!r.memberUids.includes(u))||r.voterUids.some(u=>!r.memberUids.includes(u)))fail('Composição inconsistente.');
 return r;
}
export const transitions={draft:['draft','pre','cancelled'],pre:['pre','ready','cancelled'],ready:['ready','pre','running','cancelled'],running:['running','closed'],closed:['closed','homologated'],homologated:[],cancelled:[]};
export function allowedTransition(old,next){return transitions[old]?.includes(next)||false}
export function recordDefaults(k){
 const o={
  members:{name:'',uid:'',roleId:'',roleName:'',segment:'outro',memberRole:'guest',privateAccess:false,canVote:false,active:true,attendance:'pending',justification:''},
  students:{name:'',externalId:'',accountUid:'',classId:'',className:'',registration:'',active:true},
  feedback:{studentId:'',criterionId:'',criterionName:'',value:'',notes:'',proposal:'',ownerUid:'',segment:'profissional',final:true},
  academics:{studentId:'',discipline:'',score:-1,max:100,frequency:-1,source:'manual',sourceRef:'',sourceVersion:0,state:'complete',notes:'',ownerUid:''},
  cases:{studentId:'',summary:'',strengths:'',needs:'',recommendation:'',status:'pending'},
  motions:{title:'',proposal:'',visibility:'collective',studentId:'',status:'open',eligible:[],notes:''},
  decisions:{studentId:'',title:'',outcome:'acompanhamento',reason:'',motionId:'',recommendation:'',status:'recorded'},
  documents:{type:'ata',title:'',body:'',status:'draft',hash:'',reference:''},
  actions:{studentId:'',title:'',goal:'',activity:'',ownerUid:'',responsible:'',deadline:'',indicator:'',progress:'',evidence:'',result:'',status:'planned'}
 };if(!o[k])fail('Registro inválido.');return structuredClone(o[k]);
}
export function normalizeRecord(k,d){
 if(!d||typeof d!=='object')fail('Registro inválido.');
 const t=(n,max,req=false)=>text(d[n],max,n,req),i=(n,optional=false)=>id(d[n],n,optional),e=(n,values)=>one(d[n],values,n),b=n=>flag(d[n],n);
 switch(k){
 case 'members':{const r={name:t('name',200,true),uid:i('uid',true),roleId:i('roleId'),roleName:t('roleName',100,true),segment:e('segment',Object.keys(groups)),memberRole:e('memberRole',['professor','profissional','gestor','estudante','responsavel','guest']),privateAccess:b('privateAccess'),canVote:b('canVote'),active:b('active'),attendance:e('attendance',Object.keys(attendanceLabels)),justification:t('justification',1000)};if(!r.uid&&(r.memberRole!=='guest'||r.privateAccess||r.canVote))fail('Convidados sem conta não obtêm acesso nem voto eletrônico.');if(r.privateAccess&&!['professor','profissional','gestor'].includes(r.memberRole))fail('Representantes não podem consultar análises individuais.');return r;}
 case 'students':return {name:t('name',200,true),externalId:i('externalId',true),accountUid:i('accountUid',true),classId:i('classId',true),className:t('className',200,true),registration:t('registration',100),active:b('active')};
 case 'feedback':return {studentId:i('studentId',true),criterionId:i('criterionId'),criterionName:t('criterionName',100,true),value:t('value',1000),notes:t('notes',3000),proposal:t('proposal',2000),ownerUid:i('ownerUid'),segment:e('segment',Object.keys(groups)),final:b('final')};
 case 'academics':{const r={studentId:i('studentId'),discipline:t('discipline',140,true),score:num(d.score,-1,100000,'Nota'),max:num(d.max,0.0001,100000,'Escala máxima'),frequency:num(d.frequency,-1,100,'Frequência'),source:e('source',['manual','planilha','avalia']),sourceRef:t('sourceRef',240),sourceVersion:int(d.sourceVersion,0,999999999,'Revisão da fonte'),state:e('state',['complete','partial','missing','invalid']),notes:t('notes',1000),ownerUid:i('ownerUid')};if(r.score>r.max||r.score<0&&r.score!==-1||r.frequency<0&&r.frequency!==-1||r.state!=='complete'&&r.score!==-1)fail('Nota ou frequência fora do intervalo.');if(r.score===-1&&r.frequency===-1&&r.state==='complete')fail('Informe nota ou frequência.');return r;}
 case 'cases':return {studentId:i('studentId'),summary:t('summary',3000),strengths:t('strengths',2000),needs:t('needs',2000),recommendation:t('recommendation',3000),status:e('status',['pending','analyzed','monitoring'])};
 case 'motions':{const r={title:t('title',160,true),proposal:t('proposal',3000,true),visibility:e('visibility',['collective','private']),studentId:i('studentId',true),status:e('status',['open','closed']),eligible:ids(d.eligible,160,'Aptos'),notes:t('notes',1000)};if(r.studentId&&r.visibility!=='private')fail('Propostas individuais são restritas.');if(!r.eligible.length)fail('Nenhum votante apto.');return r;}
 case 'decisions':return {studentId:i('studentId',true),title:t('title',160,true),outcome:e('outcome',['acompanhamento','recuperacao','aprovacao','reprovacao','retificacao','outro']),reason:t('reason',3000,true),motionId:i('motionId',true),recommendation:t('recommendation',3000),status:e('status',['recorded','rectified'])};
 case 'documents':{const r={type:e('type',['ata','parecer','relatorio','adendo']),title:t('title',160,true),body:t('body',60000,true),status:e('status',['draft','issued']),hash:t('hash',64),reference:t('reference',300)};if(r.status==='issued'&&!/^[a-f0-9]{64}$/.test(r.hash)||r.status==='draft'&&r.hash!=='')fail('Identificação documental inválida.');return r;}
 case 'actions':return {studentId:i('studentId',true),title:t('title',160,true),goal:t('goal',1500,true),activity:t('activity',3000,true),ownerUid:i('ownerUid',true),responsible:t('responsible',200,true),deadline:date(d.deadline,'Prazo',true),indicator:t('indicator',1000),progress:t('progress',3000),evidence:t('evidence',3000),result:t('result',3000),status:e('status',Object.keys(actionStates))};
 default:fail('Registro desconhecido.');
 }
}
export function readEnvelope(i,m,k,entry,raw){if(!raw||raw.institutionId!==i||raw.meetingId!==m||raw.kind!==k||raw.entryId!==entry||!Number.isInteger(raw.version)||raw.version<1)fail('Registro de conselho incompatível.');return {...raw,id:entry,data:k==='meeting'?normMeeting(raw.data):normalizeRecord(k,raw.data)};}
export function acl(members){const active=members.filter(r=>r.data.active&&r.data.uid);return {memberUids:[...new Set(active.map(r=>r.data.uid))],privateUids:[...new Set(active.filter(r=>r.data.privateAccess).map(r=>r.data.uid))],voterUids:[...new Set(active.filter(r=>r.data.canVote).map(r=>r.data.uid))]};}
export function assignRole(role,member,meeting){
 const staff=['professor','profissional','gestor'].includes(member.memberRole),v=role.data.vote;
 if(member.uid&&role.data.segment==='docente'&&member.memberRole!=='professor')fail('Somente professor pode ocupar o segmento docente.');
 if(member.uid&&role.data.segment==='estudante'&&member.memberRole!=='estudante')fail('Vínculo incompatível com representação estudantil.');
 if(member.uid&&role.data.segment==='responsavel'&&member.memberRole!=='responsavel')fail('Vínculo incompatível com representação de responsáveis.');
 if(member.uid&&['docente','profissional'].includes(role.data.segment)&&!staff)fail('Vínculo incompatível com função profissional.');
 return {...recordDefaults('members'),name:member.name,uid:member.uid,roleId:role.id,roleName:role.data.name,segment:role.data.segment,memberRole:member.memberRole,privateAccess:!!member.uid&&staff&&role.data.segment!=='estudante'&&role.data.segment!=='responsavel'&&role.data.roleAccess!=='coletivo',canVote:!!member.uid&&meeting.voting&&(v==='todos'||v==='final'&&meeting.isFinal||v==='nao_final'&&!meeting.isFinal)};
}
export function quorum(m,members){
 const rows=members.filter(x=>x.data.active).map(x=>x.data),p=m.policy;
 const g=(label,filter,rule,pct)=>{const a=rows.filter(filter),present=a.filter(x=>x.attendance==='present').length,n=a.length,required=threshold(n,rule,pct);return {label,total:n,present,required,ok:present>=required&&n>0}};
 const checks=p.quorumMode==='nenhum'?[]:p.quorumMode==='total'?[g('Todos os membros',()=>true,p.totalRule,p.totalPercent)]:[g('Docentes',r=>r.segment==='docente',p.teacherRule,p.teacherPercent),g('Demais profissionais',r=>r.segment==='profissional',p.otherRule,p.otherPercent)];
 const roles=parsed(m.rolesSnapshot).map(r=>{const n=rows.filter(x=>x.roleId===r.id).length;return {name:r.data.name,n,min:r.data.min,max:r.data.max,ok:n>=r.data.min&&(!r.data.max||n<=r.data.max)};});
 return {checks,roles,ok:checks.every(x=>x.ok)&&rows.some(x=>x.attendance==='present'),compositionOK:roles.every(x=>x.ok),present:rows.filter(r=>r.attendance==='present').length,total:rows.length};
}
export function eligibleMembers(m,members,visibility){return members.filter(x=>x.data.active&&x.data.uid&&x.data.canVote&&x.data.attendance==='present'&&(visibility==='collective'||x.data.privateAccess)).map(x=>x.data.uid).filter(u=>m.voterUids.includes(u));}
export function tally(motion,votes,policy){
 const allowed=new Set(motion.eligible),seen=new Set();const result={eligible:allowed.size,yes:0,no:0,abstain:0,missing:0,required:0,approved:false,tie:false};
 for(const v of votes){if(!allowed.has(v.uid)||seen.has(v.uid)||!['yes','no','abstain'].includes(v.choice))continue;seen.add(v.uid);result[v.choice]++;}
 result.missing=result.eligible-seen.size;
 const valid=result.yes+result.no;
 result.required=policy.voteMethod==='consenso'?result.eligible:policy.voteMethod==='absoluta'?Math.floor(result.eligible/2)+1:policy.voteMethod==='percentual'?Math.ceil(result.eligible*policy.votePercent/100):Math.floor(valid/2)+1;
 result.tie=valid>0&&result.yes===result.no;result.approved=result.eligible>0&&result.yes>=result.required&&!result.tie;return result;
}
export const mean=a=>a.length?a.reduce((n,v)=>n+v,0)/a.length:null;
export function diagnostics(students,academics,thresholdPct=60,frequencyPct=75){
 const rows=students.filter(s=>s.data.active).map(s=>{const data=academics.filter(a=>a.data.studentId===s.id).map(a=>a.data);const grades=data.filter(x=>x.state==='complete'&&x.score>=0),official=grades.filter(x=>x.source!=='avalia'),assessments=grades.filter(x=>x.source==='avalia'),f=data.filter(x=>x.frequency>=0&&x.source!=='avalia');const officialAverage=mean(official.map(x=>x.score/x.max*100)),assessmentAverage=mean(assessments.map(x=>x.score/x.max*100)),frequency=mean(f.map(x=>x.frequency));return {id:s.id,name:s.data.name,className:s.data.className,officialAverage,assessmentAverage,frequency,records:data.length,attention:(officialAverage!==null&&officialAverage<thresholdPct)||(assessmentAverage!==null&&assessmentAverage<thresholdPct)||(frequency!==null&&frequency<frequencyPct),missing:!data.length};});return {rows,students:rows.length,withEvidence:rows.filter(r=>!r.missing).length,attention:rows.filter(r=>r.attention).length,officialAverage:mean(rows.map(r=>r.officialAverage).filter(v=>v!==null)),assessmentAverage:mean(rows.map(r=>r.assessmentAverage).filter(v=>v!==null)),frequency:mean(rows.map(r=>r.frequency).filter(v=>v!==null)),pending:academics.filter(a=>a.data.state!=='complete').length};
}
export const pct=v=>v===null||v===undefined?'—':v.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
export async function hashText(s){const bytes=new TextEncoder().encode(s);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('')}
export async function stableId(...parts){return 'cc_'+(await hashText(JSON.stringify(parts))).slice(0,40)}
export function csv(rows){return '\ufeff'+rows.map(row=>row.map(x=>{let s=String(x??'');if(/^[=+\-@\t\r]/.test(s)&&typeof x!=='number')s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(';')).join('\r\n')}
export function parseCsv(s){
 s=s.replace(/^\ufeff/,'');const first=s.split(/\r?\n/)[0],sep=first.includes(';')?';':',';const rows=[];let row=[],v='',quoted=false;for(let j=0;j<s.length;j++){const c=s[j];if(c==='"'){if(quoted&&s[j+1]==='"'){v+='"';j++;}else quoted=!quoted;}else if(!quoted&&c===sep){row.push(v);v='';}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&s[j+1]==='\n')j++;row.push(v);if(row.some(x=>x.trim()))rows.push(row);row=[];v='';}else v+=c;}
 if(quoted)fail('CSV com aspas não fechadas.');row.push(v);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
export function sheetRows(rows,students,meeting){
 if(rows.length<2||rows.length>501)fail('Use entre 1 e 500 linhas de dados.');
 const key=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/\s+/g,'_');
 const h=rows[0].map(key),req=['estudante_id','disciplina','nota','nota_maxima','frequencia'];if(req.some(v=>!h.includes(v)))fail('Cabeçalhos esperados: '+req.join('; '));
 const val=(r,k)=>String(r[h.indexOf(k)]??'').trim(),n=(v,missing)=>v===''?missing:Number(v.replace(',','.'));
 const out=[],errors=[],keys=new Set();
 for(let j=1;j<rows.length;j++){try{const r=rows[j];if(r.some(x=>/^[=+@]/.test(String(x).trim())))fail('Fórmulas não são aceitas.');const sid=val(r,'estudante_id'),s=students.find(x=>x.id===sid||x.data.externalId&&x.data.externalId===sid);if(!s||!s.data.active)fail('Estudante não vinculado ao conselho.');const discipline=val(r,'disciplina'),score=n(val(r,'nota'),-1),max=n(val(r,'nota_maxima'),100),frequency=n(val(r,'frequencia'),-1),k=s.id+'|'+discipline.toLocaleLowerCase('pt-BR');if(keys.has(k))fail('Linha duplicada (estudante e componente).');keys.add(k);const d=normalizeRecord('academics',{...recordDefaults('academics'),studentId:s.id,discipline,score,max,frequency,source:'planilha',ownerUid:'valid',sourceRef:'Importação de planilha'});out.push({line:j+1,data:d});}catch(e){errors.push('Linha '+(j+1)+': '+e.message)}}
 return {out,errors};
}
export function aggregateForAI(bundle){
 const d=diagnostics(bundle.students,bundle.academics);const enough=d.students>=5;return {studentCount:enough?d.students:0,coverage:enough?d.withEvidence:0,attention:enough?d.attention:0,averageRegistered:enough?d.officialAverage:null,averageAvalia:enough?d.assessmentAverage:null,averageFrequency:enough?d.frequency:null,pendingEvidence:enough?d.pending:0,collectiveFeedbackCount:bundle.feedback.filter(f=>!f.data.studentId).length,actionCount:bundle.actions.length,completedActionCount:bundle.actions.filter(a=>a.data.status==='done').length,smallGroup:!enough};
}
export function localSynthesis(a,task='diagnostico'){
 const lines=['Minuta orientativa gerada por regras locais (não é IA).'];
 if(a.smallGroup)lines.push('Grupo reduzido: indicadores de estudantes omitidos para preservar privacidade. Analise evidências autorizadas localmente.');
 else{lines.push('Cobertura de evidências: '+a.coverage+' de '+a.studentCount+' estudantes; '+a.attention+' com sinalização pedagógica pelos limiares de referência.');lines.push('Médias de referências registradas: '+pct(a.averageRegistered)+'; Avalia+ separado: '+pct(a.averageAvalia)+'; frequência: '+pct(a.averageFrequency)+'.');}
 lines.push('Considere os registros qualitativos, contexto, evolução e recuperação. Não deduza aprovação, reprovação ou diagnóstico a partir dos indicadores.');
 lines.push('Sugestões: planejar recuperação paralela, verificar barreiras à aprendizagem, propor atendimento individualizado e definir responsável, prazo e evidência de acompanhamento.');
 if(task==='ata'||task==='parecer')lines.push('Estrutura para revisão humana: contexto, evidências, manifestações, decisões registradas, justificativas, responsáveis e prazos.');
 return lines.join('\n\n');
}
