import {validId,createId} from './model.js?v=8.0';
import {kinds,manageMode,staffMode,meetingDefaults,normMeeting,normalizeRecord,recordDefaults,readEnvelope,allowedTransition,assignRole,parsed,quorum,eligibleMembers,tally,stableId,hashText,aggregateForAI,localSynthesis,snapshotCatalog} from './flow-model.js?v=8.0';
import {proofCatalog,analyzeBundles} from '../../avalia/js/analytics-model.js?v=5.4';
export function createFlowApi({auth,db,sdk,u,assert,get,list,context,loadConfig}){
 const {doc,collection,query,where,orderBy,limit,runTransaction,serverTimestamp,onSnapshot}=sdk;
 const base=(i,m)=>['conselho_institutions',i,'meetings',m];
 const mr=(i,m)=>doc(db,...base(i,m));
 const cr=(i,m,k,id)=>doc(db,...base(i,m),k,id);
 const cc=(i,m,k)=>collection(db,...base(i,m),k);
 const revision=(i,m,k,id,v)=>k==='meeting'?doc(db,...base(i,m),'revisions',String(v)):doc(db,...base(i,m),k,id,'revisions',String(v));
 const read=async(i,m,k,id)=>{const raw=await get(k==='meeting'?mr(i,m):cr(i,m,k,id));return raw?readEnvelope(i,m,k,id,raw):null};
 const txRead=async(tx,i,m,k,id)=>{const s=await tx.get(k==='meeting'?mr(i,m):cr(i,m,k,id));assert();return s.exists()?readEnvelope(i,m,k,id,s.data()):null};
 const rows=async(i,m,k,r)=> (await list(r||cc(i,m,k))).map(({id,raw})=>readEnvelope(i,m,k,id,raw));
 const valid=(...a)=>{if(a.some(x=>!validId(x)))throw Error('Identificador inválido.')};
 const manage=async i=>{const c=await context(i);if(!manageMode(c))throw Error('Operação restrita à gestão institucional.');return c;};
 const requireMeeting=async(i,m)=>{valid(i,m);const c=await context(i),meeting=await read(i,m,'meeting',m);if(!meeting)throw Error('Conselho não localizado.');if(!manageMode(c)&&!meeting.data.memberUids.includes(u))throw Error('Você não está designado neste conselho.');return {c,meeting,privateAccess:manageMode(c)||staffMode(c)&&meeting.data.privateUids.includes(u)};};
 const isIn=(m,u)=>m.memberUids.includes(u);
 const envelope=(i,m,k,id,old,data)=>{const v=(old?.version||0)+1,now=serverTimestamp();return {institutionId:i,meetingId:m,kind:k,entryId:id,data,version:v,revisionKey:String(v),createdBy:old?.createdBy||u,createdAt:old?.createdAt||now,updatedBy:u,updatedAt:now}};
 function write(tx,i,m,k,id,old,data){const d=envelope(i,m,k,id,old,data);tx.set(k==='meeting'?mr(i,m):cr(i,m,k,id),d);tx.set(revision(i,m,k,id,d.version),d);return d;}
 const versionCheck=(old,v)=>{if((old?.version||0)!==v)throw Error('Registro alterado em outra sessão. Atualize antes de salvar.');};
 async function listMeetings(i){const c=await context(i),col=collection(db,'conselho_institutions',i,'meetings'),r=manageMode(c)?col:query(col,where('data.memberUids','array-contains',u));return (await list(r)).map(({id,raw})=>readEnvelope(i,id,'meeting',id,raw)).sort((a,b)=>b.data.date.localeCompare(a.data.date)||b.data.time.localeCompare(a.data.time));}
 async function createMeeting(i,input){
  await manage(i);const config=(await loadConfig(i)).records;if(!config.settings.length)throw Error('Salve as regras gerais na configuração institucional.');
  const type=config.types.find(x=>x.id===input.typeId&&x.data.active);if(!type)throw Error('Cadastre um tipo de conselho ativo.');
  const m=createId(),d=normMeeting({...meetingDefaults(config),...input,typeName:type.data.name,nature:type.data.nature,isFinal:type.data.isFinal,voting:type.data.voting,policy:config.settings[0].data,criteriaSnapshot:snapshotCatalog(config.criteria,'criteria'),rolesSnapshot:snapshotCatalog(config.roles,'roles'),status:'draft',phase:'opening',memberUids:[],privateUids:[],voterUids:[],collectiveSummary:'',opening:'',closing:'',convocationDate:''});
  await runTransaction(db,async tx=>{assert();const old=await txRead(tx,i,m,'meeting',m);versionCheck(old,0);write(tx,i,m,'meeting',m,old,d);});assert();return m;
 }
 const metadataKeys=['title','scopeKind','scopeName','periodId','periodLabel','year','classIds','extraordinary','date','time','format','location','agenda'];
 async function editMeeting(i,m,v,fields){await manage(i);await runTransaction(db,async tx=>{const old=await txRead(tx,i,m,'meeting',m);versionCheck(old,v);if(!old||!['draft','pre'].includes(old.data.status))throw Error('Edite os dados de reunião antes de encerrar o pré-conselho.');const patch={};for(const k of metadataKeys)if(k in fields)patch[k]=fields[k];if(old.data.status==='pre'&&(patch.periodId!==undefined&&patch.periodId!==old.data.periodId||patch.classIds!==undefined&&JSON.stringify(patch.classIds)!==JSON.stringify(old.data.classIds)))throw Error('Os vínculos de turma são fixados após a convocação.');write(tx,i,m,'meeting',m,old,normMeeting({...old.data,...patch}));});assert();}
 async function move(i,m,v,next,extra={}){
  await manage(i);const current=await read(i,m,'meeting',m);versionCheck(current,v);if(!current||!allowedTransition(current.data.status,next)||current.data.status===next)throw Error('Transição inválida.');
  const d={...current.data,status:next};const oldStatus=current.data.status;
  if(next==='pre'&&oldStatus==='draft'){
   const convocationDate=extra.convocationDate;
   if(typeof convocationDate!=='string'||convocationDate>new Date().toLocaleDateString('sv-SE'))throw Error('Registre uma data de convocação já realizada.');
   const days=(Date.parse(d.date)-Date.parse(convocationDate))/86400000;
   if(!Number.isInteger(days)||days<d.policy.noticeDays)throw Error('A convocação não atende à antecedência mínima configurada.');
   const all=await listMeetings(i);const n=all.filter(x=>x.id!==m&&x.data.year===d.year&&!x.data.extraordinary&&!['draft','cancelled'].includes(x.data.status)).length;
   if(!d.extraordinary&&d.policy.meetingLimit&&n>=d.policy.meetingLimit)throw Error('Limite anual de reuniões ordinárias atingido.');
   if(!d.memberUids.length&&!(await rows(i,m,'members')).some(r=>r.data.active))throw Error('Inclua os participantes antes de convocar.');
   d.convocationDate=convocationDate;
  }
  if(next==='running'){
   const members=await rows(i,m,'members'),q=quorum(d,members);if(!q.compositionOK)throw Error('A composição não atende aos mínimos/máximos configurados. Retorne ao pré-conselho para ajustar.');
   if(!q.ok){
    if(d.policy.secondCall!=='presentes'||!q.present)throw Error('Quórum não atingido. Reagende ou observe o regulamento.');
    const scheduled=new Date(d.date+'T'+d.time).getTime(),min=d.policy.secondMinutes;
    if(!Number.isFinite(scheduled)||Date.now()<scheduled+min*60000)throw Error('Aguarde o intervalo de segunda chamada ('+min+' minutos).');
    if(!(extra.reason||'').trim())throw Error('Registre a justificativa da segunda chamada.');
   }
   d.opening=(q.ok?'Quórum verificado':'Segunda chamada: '+extra.reason)+' | Presentes '+q.present+'/'+q.total+' | '+q.checks.map(c=>c.label+': '+c.present+'/'+c.required+' necessários').join('; ');d.phase='opening';
  }
  if(next==='closed'){const motions=await rows(i,m,'motions');if(motions.some(x=>x.data.status==='open'))throw Error('Encerre todas as votações abertas.');d.closing=String(extra.reason||'').trim();if(!d.closing)throw Error('Registre a síntese do encerramento.');d.phase='closing';}
  if(next==='homologated'){const a=await read(i,m,'documents','ata');if(a?.data.status!=='issued')throw Error('Emita a ata principal antes de homologar.');}
  await runTransaction(db,async tx=>{const old=await txRead(tx,i,m,'meeting',m);versionCheck(old,v);write(tx,i,m,'meeting',m,old,normMeeting(d));});assert();
 }
 async function stage(i,m,v,phase,summary){await manage(i);await runTransaction(db,async tx=>{const old=await txRead(tx,i,m,'meeting',m);versionCheck(old,v);if(old?.data.status!=='running')throw Error('Reunião não está em andamento.');write(tx,i,m,'meeting',m,old,normMeeting({...old.data,phase,collectiveSummary:summary}));});assert();}
 async function membersCatalog(i){await manage(i);const values=await list(query(collection(db,'institution_memberships'),where('institutionId','==',i)));return values.filter(x=>x.raw.institutionId===i&&x.raw.status==='ativo'&&validId(x.raw.userId)&&['professor','profissional','gestor','estudante','responsavel'].includes(x.raw.memberRole)).map(x=>({uid:x.raw.userId,name:x.raw.userName||x.raw.userEmail||x.raw.userId,memberRole:x.raw.memberRole,email:x.raw.userEmail||''}));}
 async function saveMember(i,m,entry,version,input){
  await manage(i);valid(m,entry);const meeting=await read(i,m,'meeting',m),old=await read(i,m,'members',entry);versionCheck(old,version);
  let d;
  if(old&&['ready','running'].includes(meeting.data.status)){d=normalizeRecord('members',{...old.data,attendance:input.attendance,justification:input.justification});}
  else{
   if(!['draft','pre'].includes(meeting.data.status))throw Error('Composição encerrada.');
   const role=parsed(meeting.data.rolesSnapshot).find(x=>x.id===input.roleId);if(!role)throw Error('Função não consta na configuração congelada.');
   let member;
   if(input.uid){if(entry!==input.uid)throw Error('ID incompatível.');const raw=await get(doc(db,'institution_memberships',i+'_'+input.uid));if(raw?.status!=='ativo'||raw.institutionId!==i||raw.userId!==input.uid)throw Error('Vínculo institucional não ativo.');member={uid:input.uid,name:raw.userName||raw.userEmail||input.uid,memberRole:raw.memberRole};}
   else{member={uid:'',name:input.name,memberRole:'guest'};if(!entry.startsWith('cc_'))throw Error('Convidado inválido.');}
   if(old&&old.data.uid!==member.uid)throw Error('Identidade não pode ser alterada.');
   d=normalizeRecord('members',{...assignRole(role,member,meeting.data),active:input.active!==false,attendance:input.attendance||old?.data.attendance||'pending',justification:input.justification||''});
  }
  if(d.attendance==='justified'&&!d.justification.trim())throw Error('Informe o motivo da ausência justificada.');
  await runTransaction(db,async tx=>{const [mm,prev]=await Promise.all([txRead(tx,i,m,'meeting',m),txRead(tx,i,m,'members',entry)]);versionCheck(mm,meeting.version);versionCheck(prev,version);
   if(!['draft','pre','ready','running'].includes(mm.data.status))throw Error('Reunião encerrada.');
   const patch={};for(const [key,include] of [['memberUids',d.active],['privateUids',d.active&&d.privateAccess],['voterUids',d.active&&d.canVote]]){const a=mm.data[key].filter(x=>x!==d.uid);if(d.uid&&include)a.push(d.uid);patch[key]=a;}
   if(['draft','pre'].includes(mm.data.status)&&JSON.stringify(patch)!==JSON.stringify(Object.fromEntries(Object.keys(patch).map(k=>[k,mm.data[k]]))))write(tx,i,m,'meeting',m,mm,normMeeting({...mm.data,...patch}));
   write(tx,i,m,'members',entry,prev,d);
  });assert();
 }
 async function bundle(i,m){
  const {c,meeting,privateAccess}=await requireMeeting(i,m);const manager=manageMode(c),x=meeting.data;
  const p={meeting,privateAccess,manager,uid:u,members:[],students:[],feedback:[],academics:[],cases:[],motions:[],decisions:[],documents:[],actions:[],myVotes:{},tallies:{},confirmations:{}};
  p.members=manager||privateAccess?await rows(i,m,'members'):(await read(i,m,'members',u)?[await read(i,m,'members',u)]:[]);
  p.feedback=privateAccess?await rows(i,m,'feedback'):await rows(i,m,'feedback',query(cc(i,m,'feedback'),where('data.ownerUid','==',u),where('data.studentId','==','')));
  p.motions=privateAccess?await rows(i,m,'motions'):await rows(i,m,'motions',query(cc(i,m,'motions'),where('data.visibility','==','collective')));
  if(privateAccess){const ks=['students','academics','cases','decisions','documents','actions'];await Promise.all(ks.map(async k=>p[k]=await rows(i,m,k)));}
  for(const r of p.motions){const vr=doc(db,...base(i,m),'motions',r.id,'votes',u);if(x.memberUids.includes(u)&&r.data.eligible.includes(u)){p.myVotes[r.id]=await get(vr);}
   if(manager){const vs=(await list(collection(db,...base(i,m),'motions',r.id,'votes'))).map(y=>y.raw);p.tallies[r.id]=tally(r.data,vs,x.policy);}}
  for(const r of p.documents.filter(r=>r.data.status==='issued')){const rr=doc(db,...base(i,m),'documents',r.id,'confirmations',u);if(manager||privateAccess)p.confirmations[r.id]=manager?(await list(collection(db,...base(i,m),'documents',r.id,'confirmations'))).map(y=>y.raw):(await get(rr)?[await get(rr)]:[]);}
  assert();return p;
 }
 async function saveRecord(i,m,k,entry,version,input){
  valid(i,m,entry);if(!kinds.includes(k)||k==='members')throw Error('Coleção inválida.');
  const x=await requireMeeting(i,m),manager=manageMode(x.c);
  const d=normalizeRecord(k,input);
  if(k==='feedback'||k==='academics'){if(d.ownerUid!==u)throw Error('Autoria inválida.');}
  if(k==='feedback'&&d.studentId&&!x.privateAccess)throw Error('Análise individual restrita.');
  if(!manager&&!['feedback','academics','actions'].includes(k))throw Error('Operação restrita à gestão.');
  if(!manager&&k==='academics'&&!x.privateAccess)throw Error('Evidências restritas.');
  if(k==='documents'&&d.status==='issued'){const h=await hashText(d.title+'\n'+d.body);if(h!==d.hash)throw Error('Hash documental divergente.');}
  if(k==='motions'&&d.status==='open'&&!version){const actual=eligibleMembers(x.meeting.data,await rows(i,m,'members'),d.visibility);if(JSON.stringify([...actual].sort())!==JSON.stringify([...d.eligible].sort()))throw Error('Lista de votantes mudou. Atualize a presença.');}
  await runTransaction(db,async tx=>{
   const [meeting,old]=await Promise.all([txRead(tx,i,m,'meeting',m),txRead(tx,i,m,k,entry)]);versionCheck(old,version);const status=meeting.data.status;
   if(status==='cancelled')throw Error('Conselho cancelado.');
   if(k==='students'){if(!['draft','pre','ready'].includes(status))throw Error('Lista de estudantes encerrada.');if(old&&old.data.externalId!==d.externalId)throw Error('Identidade externa não pode ser alterada.');}
   if(k==='feedback'){if(status!=='pre')throw Error('Pré-conselho não está aberto.');if(old&&(old.data.ownerUid!==u||old.data.studentId!==d.studentId||old.data.criterionId!==d.criterionId))throw Error('Registro de outra autoria ou alvo.');const criterion=parsed(meeting.data.criteriaSnapshot).find(t=>t.id===d.criterionId);if(!criterion||criterion.data.target==='turma'&&d.studentId||criterion.data.target==='estudante'&&!d.studentId)throw Error('Critério incompatível.');if(d.final&&criterion.data.required&&!d.value.trim())throw Error('Preencha o critério obrigatório.');}
   if(k==='academics'){if(!['pre','ready'].includes(status))throw Error('Diagnóstico não está aberto.');if(old&&(old.data.ownerUid!==u||old.data.studentId!==d.studentId||old.data.source!==d.source||old.data.sourceRef!==d.sourceRef))throw Error('Evidência de outra autoria ou fonte.');}
   if(k==='cases'||k==='decisions'){if(status!=='running')throw Error('Conduza a reunião antes de registrar análise ou decisão.');}
   if(k==='motions'){if(status!=='running'||!meeting.data.voting)throw Error('Votação não habilitada.');if(old&&!(old.data.status==='open'&&d.status==='closed'&&JSON.stringify({...old.data,status:'closed'})===JSON.stringify(d)))throw Error('A proposta é imutável; apenas encerramento permitido.');if(!old&&d.status!=='open')throw Error('Votação deve iniciar aberta.');}
   if(k==='documents'){if(!['closed','homologated'].includes(status)||status==='homologated'&&d.type!=='adendo')throw Error('Documentação disponível após encerramento; após homologação, somente adendos.');if(old?.data.status==='issued')throw Error('Documento emitido é imutável. Registre um adendo.');if(!old&&d.status!=='draft')throw Error('Salve a minuta antes de emitir.');if((entry==='ata')!==(d.type==='ata'))throw Error('Ata principal deve usar o registro único.');}
   if(k==='actions'){if(!['running','closed','homologated'].includes(status))throw Error('Intervenções disponíveis a partir da reunião.');if(!manager&&(!old||old.data.ownerUid!==u||!x.privateAccess||Object.keys(d).some(key=>!['progress','evidence','result','status'].includes(key)&&JSON.stringify(d[key])!==JSON.stringify(old.data[key]))))throw Error('Somente o responsável pode registrar o acompanhamento da própria ação.');}
   if(k==='actions'&&d.ownerUid&&!meeting.data.privateUids.includes(d.ownerUid))throw Error('Responsável deve ser membro autorizado deste conselho.');
   if(d.studentId){const s=await txRead(tx,i,m,'students',d.studentId);if(!s||!s.data.active)throw Error('Estudante não vinculado ao conselho.');}
   write(tx,i,m,k,entry,old,d);
  });assert();return entry;
 }
 async function cast(i,m,motionId,choice){
  valid(i,m,motionId);const x=await requireMeeting(i,m);if(!['yes','no','abstain'].includes(choice))throw Error('Voto inválido.');
  const v=doc(db,...base(i,m),'motions',motionId,'votes',u);
  await runTransaction(db,async tx=>{const [meeting,motion,old]=await Promise.all([txRead(tx,i,m,'meeting',m),txRead(tx,i,m,'motions',motionId),tx.get(v)]);if(!motion||meeting.data.status!=='running'||motion.data.status!=='open'||!motion.data.eligible.includes(u)||!meeting.data.voterUids.includes(u)||!meeting.data.memberUids.includes(u)||motion.data.visibility==='private'&&!x.privateAccess||old.exists())throw Error('Voto não permitido ou já registrado.');tx.set(v,{institutionId:i,meetingId:m,motionId,uid:u,choice,createdAt:serverTimestamp()});});assert();
 }
 async function confirmDocument(i,m,id){
  const x=await requireMeeting(i,m);if(!x.privateAccess)throw Error('Documento restrito.');
  const r=doc(db,...base(i,m),'documents',id,'confirmations',u);
  await runTransaction(db,async tx=>{const [docu,old]=await Promise.all([txRead(tx,i,m,'documents',id),tx.get(r)]);if(docu?.data.status!=='issued'||old.exists())throw Error('Documento não emitido ou já confirmado.');if(await hashText(docu.data.title+'\n'+docu.data.body)!==docu.data.hash)throw Error('Documento inconsistente.');tx.set(r,{institutionId:i,meetingId:m,documentId:id,uid:u,version:docu.version,hash:docu.data.hash,createdAt:serverTimestamp()});});assert();
 }
 async function revisions(i,m,k,id){await manage(i);valid(i,m,id);if(k!=='meeting'&&!kinds.includes(k))throw Error('Coleção inválida.');const col=k==='meeting'?collection(db,...base(i,m),'revisions'):collection(db,...base(i,m),k,id,'revisions');return (await list(query(col,orderBy('version','desc'),limit(50)))).map(({raw})=>readEnvelope(i,m,k,id,raw));}
 async function scheduleCatalog(i){await manage(i);const p=await list(collection(db,'institution_schedule_periods',i,'periods')),out=[];for(const {id,raw} of p){const draft=await get(doc(db,'institution_schedule_periods',i,'periods',id,'draft','current'));if(draft?.data?.classes)out.push({id,name:raw.name||id,classes:draft.data.classes.filter(c=>validId(c.id)).map(c=>({id:c.id,name:c.name||c.id})),status:raw.status});}return out;}
 async function importRosterPreview(i,m){await manage(i);const meeting=await read(i,m,'meeting',m);const {periodId,classIds}=meeting.data;if(!periodId||!classIds.length)throw Error('Selecione turmas do Horários ao criar o conselho.');const roster=await list(collection(db,'institution_schedule_periods',i,'periods',periodId,'student_roster'));const legacy=await list(collection(db,'institution_schedule_periods',i,'periods',periodId,'academic_links'));const catalog=await scheduleCatalog(i),classes=catalog.find(x=>x.id===periodId)?.classes||[];const out=[],linked=new Set();for(const {id,raw:r} of roster){if(!classIds.includes(r.targetId)||!validId(id))continue;if(r.accountUid)linked.add(r.accountUid);out.push({name:r.memberName,externalId:id,accountUid:r.accountUid||'',classId:r.targetId,className:classes.find(c=>c.id===r.targetId)?.name||r.enrollment?.className||r.targetId,registration:'',active:true});}
 for(const {id,raw:r} of legacy){if(r.kind!=='estudante'||!classIds.includes(r.targetId)||linked.has(id)||!validId(id))continue;out.push({name:r.memberName||r.userName||id,externalId:id,accountUid:id,classId:r.targetId,className:classes.find(c=>c.id===r.targetId)?.name||r.targetId,registration:'',active:true});}return out;
 }
 async function addRoster(i,m){const preview=await importRosterPreview(i,m);let saved=0,skipped=0;const existing=await rows(i,m,'students');for(const d of preview){if(existing.some(r=>r.data.externalId===d.externalId||d.accountUid&&r.data.accountUid===d.accountUid)){skipped++;continue;}const id=await stableId('student',d.externalId);await saveRecord(i,m,'students',id,0,d);saved++;}return {saved,skipped};}
 async function ownProofs(i,m){const x=await requireMeeting(i,m);if(!x.privateAccess||!manageMode(x.c)&&x.c.memberRole!=='professor')throw Error('Importação disponível somente ao autor autorizado de provas.');const records=(await list(query(collection(db,'avalia_institutions',i,'exams'),where('createdBy','==',u)))).map(({id,raw})=>({...raw,id}));return proofCatalog(records,u,i).items;}
 async function avaliaPreview(i,m,examId){const x=await requireMeeting(i,m);if(!x.privateAccess||!manageMode(x.c)&&x.c.memberRole!=='professor')throw Error('Importação restrita ao autor autorizado.');valid(examId);const raw=await get(doc(db,'avalia_institutions',i,'exams',examId));if(!raw||raw.createdBy!==u||raw.status!=='pronta'||raw.institutionId!==i)throw Error('Prova indisponível.');
  const d=x.meeting.data;if(!d.periodId||!d.classIds.length)throw Error('Vincule turmas do Horários para conciliar os resultados por identidade.');
  const er=(kind)=>collection(db,'avalia_institutions',i,'exams',examId,kind),flatten=a=>a.map(({id,raw})=>({...raw,id}));
  const [assigned,results,lock,students]=await Promise.all([list(er('card_assignments')),list(er('corrections')),get(doc(db,'avalia_institutions',i,'exams',examId,'locks','cards')),rows(i,m,'students')]);
  const data=analyzeBundles([{exam:{...raw,id:examId},assigned:flatten(assigned),results:flatten(results),lock}]);const out=[];
  for(const r of data.rows){if(r.periodId!==d.periodId||!d.classIds.includes(r.classId))continue;const s=students.find(s=>s.data.active&&s.data.classId===r.classId&&(s.data.externalId===r.studentUid||s.data.accountUid===r.studentUid));if(!s)continue;
   const id=await stableId('avalia',u,examId,s.id);out.push({id,data:{...recordDefaults('academics'),studentId:s.id,discipline:raw.title.slice(0,140),score:r.state==='complete'?r.final/100:-1,max:r.totalPoints/100,frequency:-1,source:'avalia',sourceRef:'Avalia+ · '+examId,sourceVersion:r.version||0,state:r.state,notes:'Resultado de avaliação compartilhado pelo autor; não é nota oficial.',ownerUid:u}});}
  return {rows:out,warnings:data.warnings.length,unmatched:data.rows.length-out.length,title:raw.title};
 }
 async function shareAvalia(i,m,examId){const p=await avaliaPreview(i,m,examId);let n=0;for(const r of p.rows){const old=await read(i,m,'academics',r.id);await saveRecord(i,m,'academics',r.id,old?.version||0,r.data);n++;}return n;}
 async function ai(i,m,task,endpoint){const b=await bundle(i,m);if(!b.privateAccess)throw Error('Recurso restrito à equipe autorizada.');const a=aggregateForAI(b);if(!['diagnostico','intervencoes','parecer','ata'].includes(task))throw Error('Tarefa de IA inválida.');if(!endpoint)return {text:localSynthesis(a,task),mode:'local'};const url=new URL(endpoint);if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||url.port||!/^([a-z0-9-]+)-saberia-e225b\.cloudfunctions\.net$/.test(url.hostname)||url.pathname!=='/conselhoAI')throw Error('Use apenas a função conselhoAI do próprio projeto Firebase SABERIA.');assert();const token=await auth.currentUser.getIdToken();assert();const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);try{const res=await fetch(url.href,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({institutionId:i,meetingId:m,task,aggregate:a}),signal:controller.signal,credentials:'omit',redirect:'error'});if(!res.ok)throw Error('Serviço de IA não disponível ('+res.status+').');const r=await res.json();if(typeof r.text!=='string'||!r.text.trim()||r.text.length>16000)throw Error('Resposta inválida do serviço de IA.');assert();return {text:r.text,mode:'ai'};}finally{clearTimeout(timer);}}
 function watchMeeting(i,m,expected,onLost){assert();const s=onSnapshot(mr(i,m),{includeMetadataChanges:true},snap=>{if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;try{assert();const d=snap.exists()?snap.data().data:null;if(!d||!expected.manager&&(!d.memberUids.includes(u)||expected.privateAccess&&!d.privateUids.includes(u)))onLost();}catch{onLost();}},e=>{if(['permission-denied','unauthenticated'].includes(e.code))onLost();});return s;}
 return Object.freeze({listMeetings,createMeeting,editMeeting,move,stage,membersCatalog,saveMember,bundle,saveRecord,cast,confirmDocument,revisions,scheduleCatalog,importRosterPreview,addRoster,ownProofs,avaliaPreview,shareAvalia,ai,watchMeeting});
}
