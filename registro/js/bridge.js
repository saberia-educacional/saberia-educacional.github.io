import {id,key,settings,defaultSettings,catalogData,transition,lessonData,attendanceData,gradeData,calculate,integrationGrades,integralization,date,safeId} from './model.js?v=9.0';
import {createAcademicStudentsStore} from '../../institucional/js/students-store.js?v=5.3.3';
import {contextFrom} from '../../professor/js/model.js?v=1.0';
import {analyzeBundles,proofCatalog} from '../../avalia/js/analytics-model.js?v=5.4';
export function createRegistro({auth,db,sdk,approvedSession,preferredInstitution,preferredMode,back,logout,openModule}){
 const {doc,collection,query,where,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,setDoc,onSnapshot,limit}=sdk;
 const ref=(...a)=>doc(db,...a),col=(...a)=>collection(db,...a),root=i=>['registro_academico',i],hor=(i,p)=>['institution_schedule_periods',i,'periods',p],mem=(i,u)=>ref('institution_memberships',i+'_'+u);
 let frame=null,uid=null,stop=null;
 const close=()=>{if(stop){stop();stop=null;}frame=null;uid=null;document.getElementById('registro-host')?.remove();};
 function open(){if(!approvedSession())return false;if(frame&&uid===auth.currentUser.uid)return true;close();uid=auth.currentUser.uid;const host=document.createElement('div');host.id='registro-host';frame=document.createElement('iframe');frame.title='SABERIA Registro Acadêmico';frame.src='./registro/?integrado=9';host.append(frame);document.body.append(host);return true;}
 function connect(requester){
  if(!frame||frame.contentWindow!==requester||auth.currentUser?.uid!==uid||!approvedSession())return null;
  const indexed=new Set(),u=uid,f=frame,assert=()=>{if(frame!==f||auth.currentUser?.uid!==u||!approvedSession())throw Error('Sessão acadêmica encerrada.');};
  const get=async r=>{assert();const s=await getDocFromServer(r);assert();return s.exists()?s.data():null;};
  const list=async r=>{assert();const s=await getDocsFromServer(r);assert();return s.docs.map(d=>({...d.data(),id:d.id}));};
  const profile=()=>get(ref('users',u)),institution=i=>get(ref('institutions',i)),roleRef=(i,a)=>ref(...root(i),'roles',a);
  const adminModes=['admin','manager'],staffModes=[...adminModes,'secretario','coordenador','pedagogo'],canCatalog=c=>[...adminModes,'secretario','coordenador'].includes(c.mode),canOffice=c=>[...adminModes,'secretario'].includes(c.mode),canWrite=c=>[...adminModes,'secretario','coordenador','teacher'].includes(c.mode);
  async function context(i){
   key(i);const p=await profile();if(p?.status!=='aprovado')throw Error('Conta indisponível.');
   let mode='',member=null,inst=null;
   if(p.role==='admin_geral'){mode='admin';inst=await institution(i);}
   else{
    const scope=await get(ref('institution_manager_scopes',u));
    if(scope?.institutionId===i&&scope.managerUserId===u&&preferredMode(i)!=='professor'){
     inst=await institution(i);if(inst?.managerUserId===u)mode='manager';
    }
    if(!mode){member=await get(mem(i,u));if(member?.status!=='ativo'||member.userId!==u||member.institutionId!==i)throw Error('Vínculo institucional ativo necessário.');
     if(member.memberRole==='professor')mode='teacher';else if(member.memberRole==='estudante')mode='student';else if(member.memberRole==='responsavel')mode='guardian';else if(member.memberRole==='profissional'){const r=await get(roleRef(i,u));if(r?.active&&['secretario','coordenador','pedagogo'].includes(r.role))mode=r.role;}
     if(!mode)throw Error('Perfil sem acesso ao Registro Acadêmico.');
     // Existing schedule index is established before reading institutional metadata.
     if(!indexed.has(i+'|'+mode)){await setDoc(ref('institution_schedule_access',i+'_'+u),{institutionId:i,userId:u,membershipId:i+'_'+u,memberRole:member.memberRole,status:'ativo',updatedAt:serverTimestamp()},{merge:true});assert();indexed.add(i+'|'+mode);}
     inst=await institution(i);
    }
   }
   if(!mode||inst?.status!=='aprovado'||inst.resetLock)throw Error('Instituição ou conta indisponível.');
   let logo='';try{const b=await get(ref('institution_branding',i));logo=b?.dataUrl||b?.logoDataUrl||'';}catch(e){assert();}
   return {id:i,name:inst.name,mode,uid:u,userName:p.name||auth.currentUser.displayName||'Usuário',role:p.role,logo:typeof logo==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(logo)?logo:'',preferred:preferredInstitution()===i};
  }
  async function choices(){const p=await profile(),ids=new Set();if(p?.role==='admin_geral'){for(const i of await list(query(col('institutions'),where('status','==','aprovado'))))ids.add(i.id);}else{const s=await get(ref('institution_manager_scopes',u));if(s?.managerUserId===u)ids.add(s.institutionId);for(const m of await list(query(col('institution_memberships'),where('userId','==',u),where('status','==','ativo'))))ids.add(m.institutionId);}
   const out=[];for(const i of ids)try{out.push(await context(i));}catch(e){assert();console.warn('Registro: contexto indisponível',i,e.message);}return out.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||a.name.localeCompare(b.name));}
  function watch(c,onLost){if(stop)stop();const stops=[];let dead=false;const end=()=>{if(dead)return;dead=true;for(const f of stops)f();};const lost=()=>{end();onLost();};const w=(r,predicate)=>{const fn=onSnapshot(r,{includeMetadataChanges:true},s=>{if(dead||s.metadata.fromCache||s.metadata.hasPendingWrites)return;try{assert();if(!s.exists()||!predicate(s.data()))lost();}catch{lost();}},e=>{if(e.code==='permission-denied'||e.code==='unauthenticated')lost();});if(dead)fn();else stops.push(fn);};w(ref('users',u),p=>p.status==='aprovado'&&p.role===c.role);w(ref('institutions',c.id),x=>x.status==='aprovado'&&!x.resetLock&&(c.mode!=='manager'||x.managerUserId===u));if(c.mode==='manager')w(ref('institution_manager_scopes',u),x=>x.institutionId===c.id&&x.managerUserId===u);if(!adminModes.includes(c.mode)){w(mem(c.id,u),m=>m.status==='ativo'&&m.memberRole===({teacher:'professor',student:'estudante',guardian:'responsavel'}[c.mode]||'profissional'));if(staffModes.includes(c.mode))w(roleRef(c.id,u),r=>r.active&&r.role===c.mode);}stop=end;return end;}
  const catRef=(i,e)=>ref(...root(i),'catalog',e);
  const recRef=(i,t,e)=>ref(...root(i),'targets',t,'records',e);
  function targetId(t){return [key(t.periodId),key(t.classId),key(t.subjectId)].join('~');}
  function validTargetId(t){if(typeof t!=='string'||t.split('~').length!==3||!t.split('~').every(safeId))throw Error('Componente de turma inválido.');return t;}
  const targetRef=(i,t)=>ref(...root(i),'targets',validTargetId(t));
  const grantRef=(i,t)=>ref(...root(i),'targets',validTargetId(t),'grants',u);
  async function pair(tx,path,old,kind,e,data,expected){
   if(old&&old.version!==expected||!old&&expected!==0)throw Error('Registro alterado por outro usuário. Atualize antes de salvar.');
   if(old&&old.kind!==kind)throw Error('Tipo de registro não pode mudar.');
   const version=(old?.version||0)+1,revisionKey='r_'+id(),stamp=serverTimestamp(),next={kind,id:e,data,version,revisionKey,createdAt:old?.createdAt||stamp,createdBy:old?.createdBy||u,updatedAt:stamp,updatedBy:u};
   tx.set(ref(...path),next);tx.set(ref(...path,'revisions',revisionKey),next);return next;
  }
  async function catalog(i){const c=await context(i);if(!staffModes.includes(c.mode))throw Error('Área administrativa.');return list(col(...root(i),'catalog'));}
  async function policy(i){return settings((await get(catRef(i,'settings')))?.data||defaultSettings);}
  async function saveCatalog(i,kind,e,x,expected=0){
   const c=await context(i);key(e);if(!canCatalog(c)||(!canOffice(c)&&['settings','student','enrollment','document','credit'].includes(kind)))throw Error('Perfil sem autorização para este registro.');
   let data=catalogData(kind,x);const enrollmentPeriod=kind==='enrollment'?await get(ref(...hor(i,data.periodId))):null;if(kind==='settings'&&e!=='settings')throw Error('Regulamento único.');
   if(kind==='classmap'&&e!=='map_'+data.periodId+'_'+data.classId)throw Error('Identificador de turma inválido.');
   if(kind==='student'&&e!=='student_'+data.studentId)throw Error('Identificador cadastral inválido.');
   if(kind==='enrollment'&&e!=='enr_'+data.periodId+'_'+data.studentId)throw Error('Identificador de matrícula inválido.');
   return runTransaction(db,async tx=>{assert();const s=await tx.get(catRef(i,e)),old=s.exists()?s.data():null;
    if(kind==='enrollment'){transition(old?.data?.status,data.status,data.reason);}
    if(kind==='matrix'||kind==='component'||kind==='classmap'||kind==='credit'){
     const related=kind==='matrix'?data.courseId:kind==='component'||kind==='classmap'||kind==='credit'?data.matrixId:null;
     if(related){const snap=await tx.get(catRef(i,related));if(!snap.exists()||snap.data().kind!==(kind==='matrix'?'course':'matrix'))throw Error('Curso ou matriz não encontrado.');}
     if(kind==='credit'){const comp=await tx.get(catRef(i,data.componentId));if(!comp.exists()||comp.data().kind!=='component'||comp.data().data.matrixId!==data.matrixId)throw Error('Componente não pertence à matriz.');}
    }
    const saved=await pair(tx,[...root(i),'catalog',e],old,kind,e,data,expected);
    if(kind==='enrollment'&&data.accountUid){const path=[...root(i),'portals',data.accountUid,'periods',data.periodId];tx.set(ref(...path),{periodName:enrollmentPeriod?.name||data.periodId,periodId:data.periodId});tx.set(ref(...path,'enrollment','current'),{version:saved.version,data:{...data,reason:''},updatedAt:serverTimestamp()});}
    assert();return saved;});
  }
  async function staffRoles(i){const c=await context(i);if(!adminModes.includes(c.mode))throw Error('Área restrita à gestão.');const members=await list(query(col('institution_memberships'),where('institutionId','==',i)));const grants=await list(col(...root(i),'roles'));return {members:members.filter(x=>x.status==='ativo'&&x.memberRole==='profissional'),grants};}
  async function setRole(i,a,role,active){const c=await context(i);if(!adminModes.includes(c.mode)||!['secretario','coordenador','pedagogo'].includes(role)||typeof active!=='boolean')throw Error('Permissão inválida.');key(a);const m=await get(mem(i,a));if(m?.status!=='ativo'||m.memberRole!=='profissional')throw Error('Convide e ative o profissional na instituição primeiro.');await setDoc(roleRef(i,a),{uid:a,role,active,updatedBy:u,updatedAt:serverTimestamp()});assert();}
  async function periods(i){const c=await context(i);return list(staffModes.includes(c.mode)?col('institution_schedule_periods',i,'periods'):query(col('institution_schedule_periods',i,'periods'),where('publicationStatus','==','publicado')));}
  async function schedule(i,p){const c=await context(i);key(p);const meta=await get(ref(...hor(i,p)));if(!meta)throw Error('Período inexistente.');
   if(staffModes.includes(c.mode)){const draft=await get(ref(...hor(i,p),'draft','current')),published=meta.publicationStatus==='publicado'&&meta.revisionId?await get(ref(...hor(i,p),'revisions',meta.revisionId)):null;const calendar=await list(col(...hor(i,p),'calendar_dates'));return {...meta,id:p,calendar,classes:draft?.data?.classes||published?.data?.classes||[],subjects:draft?.data?.subjects||published?.data?.subjects||[],targets:contextFrom({id:p,...meta},published,null,true).targets};}
   if(meta.publicationStatus!=='publicado'||!meta.revisionId)throw Error('Período não publicado.');
   const pub=await get(ref(...hor(i,p),'revisions',meta.revisionId));if(c.mode==='teacher'){const link=await get(ref(...hor(i,p),'academic_links',u));return {...meta,id:p,classes:[],subjects:[],targets:contextFrom({id:p,...meta},pub,link,false).targets};}
   return {...meta,id:p,classes:pub?.data?.classes||[],targets:[]};
  }
  async function authorizeTarget(i,t,{create=true}={}){
   const c=await context(i),tid=targetId(t),sched=await schedule(i,t.periodId),match=sched.targets.find(x=>x.classId===t.classId&&x.subjectId===t.subjectId);
   if(!match)throw Error('Componente não pertence à grade publicada autorizada.');
   if(c.mode==='teacher'){
    const g={periodId:match.periodId,classId:match.classId,subjectId:match.subjectId,teacherId:match.teacherId,revisionId:match.revisionId,lessonIndex:match.index,updatedAt:serverTimestamp()};
    await setDoc(grantRef(i,tid),g);
    await setDoc(ref('professor_digital',i,'owners',u,'roster_grants',match.periodId,'classes',match.classId),{institutionId:i,ownerUid:u,periodId:match.periodId,classId:match.classId,teacherId:match.teacherId,revisionId:match.revisionId,lessonIndex:match.index,updatedAt:serverTimestamp()});
   }else if(!staffModes.includes(c.mode))throw Error('Perfil sem acesso ao diário.');
   let target=await get(targetRef(i,tid));if(!target&&create&&canWrite(c)){const meta={periodId:match.periodId,periodName:match.periodLabel,classId:match.classId,className:match.className,subjectId:match.subjectId,subjectName:match.subject,policy:await policy(i),closed:false,updatedAt:serverTimestamp(),updatedBy:u};await runTransaction(db,async tx=>{assert();const r=await tx.get(targetRef(i,tid));if(!r.exists())tx.set(targetRef(i,tid),meta);});target=await get(targetRef(i,tid));}
   return {c,tid,match,target};
  }
  async function roster(i,p,cls,teacherTarget=null){const c=await context(i);key(p);key(cls);if(c.mode==='teacher'){if(!teacherTarget||teacherTarget.periodId!==p||teacherTarget.classId!==cls)throw Error('Informe componente autorizado.');await authorizeTarget(i,teacherTarget);}else if(!staffModes.includes(c.mode))throw Error('Acesso ao cadastro restrito.');
   const rr=await list(query(col(...hor(i,p),'student_roster'),where('targetId','==',cls))),legacy=await list(query(col(...hor(i,p),'academic_links'),where('kind','==','estudante'),where('targetId','==',cls))),seen=new Set(rr.map(r=>r.accountUid).filter(Boolean));
   return [...rr.map(r=>({id:r.id,name:r.memberName,accountUid:r.accountUid||'',classId:cls,legacy:false})),...legacy.filter(r=>!seen.has(r.id)).map(r=>({id:r.id,name:r.memberName,accountUid:r.id,classId:cls,legacy:true}))].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  }
  function studentStore(i){return createAcademicStudentsStore({db,auth,sdk,requireSession:a=>{assert();if(a!==u)throw Error('Sessão alterada.');},approvedSession,requireManagedContext:async()=>{const c=await context(i);if(!canOffice(c))throw Error('Cadastro canônico reservado à secretaria e à gestão.');return {id:i,name:c.name};}});}
  async function enrollmentRows(i,p,cls){const c=await context(i);if(!canOffice(c)&&!staffModes.includes(c.mode))throw Error('Área administrativa.');const [rows,all]=await Promise.all([roster(i,p,cls),catalog(i)]);return rows.map(x=>({...x,enrollment:all.find(e=>e.kind==='enrollment'&&e.data.periodId===p&&e.data.studentId===x.id)||null,student:all.find(e=>e.kind==='student'&&e.data.studentId===x.id)||null}));}
  async function enroll(i,p,cls,studentId,number,status,day,reason){const c=await context(i);if(!canOffice(c))throw Error('Somente secretaria e gestão.');const sched=await schedule(i,p),cl=sched.classes.find(x=>x.id===cls);if(!cl)throw Error('Turma não cadastrada.');const row=(await roster(i,p,cls)).find(x=>x.id===studentId);if(!row)throw Error('Estudante não consta da turma.');const all=await catalog(i),e='enr_'+p+'_'+studentId,old=all.find(x=>x.id===e),mapping=all.find(x=>x.kind==='classmap'&&x.data.periodId===p&&x.data.classId===cls);if(old?.data.classId!==cls&&old&&!reason)throw Error('Informe o motivo da movimentação.');
   if(mapping&&['matriculado','renovado'].includes(status)&&(!old||old.data.classId!==cls||old.data.matrixId!==mapping.data.matrixId)){
    const components=all.filter(x=>x.kind==='component'&&x.data.matrixId===mapping.data.matrixId),requiredCodes=new Set(components.filter(x=>x.data.stage===mapping.data.stage).flatMap(x=>x.data.prerequisites.split(/[,;\n]/).map(v=>v.trim()).filter(Boolean))),prior=requiredCodes.size?await history(i,studentId):[];
    const missing=[...requiredCodes].filter(code=>{const comp=components.find(x=>x.data.code===code);return !comp||!prior.some(r=>r.componentId===comp.id&&['aprovado','aproveitado'].includes(r.status))&&!all.some(x=>x.kind==='credit'&&x.data.studentId===studentId&&x.data.componentId===comp.id&&x.data.active&&x.data.hours>=comp.data.hours);});
    if(missing.length&&!reason?.trim())throw Error('Pré-requisitos pendentes: '+missing.join(', ')+'. Informe justificativa administrativa autorizada para exceção.');
   }
   return saveCatalog(i,'enrollment',e,{periodId:p,studentId,studentName:row.name,accountUid:row.accountUid,classId:cls,className:cl.name,matrixId:mapping?.data.matrixId||'',number,status,date:day,reason},old?.version||0);}
  async function associateStudent(i,s,p){const store=studentStore(i),d=await store.loadData();await store.associateAccount(d,s,p);const all=await catalog(i),old=all.find(x=>x.kind==='enrollment'&&x.data.studentId===s&&x.data.periodId===p);if(old)try{await enroll(i,p,old.data.classId,s,old.data.number,old.data.status,old.data.date,'Associação da conta acadêmica');}catch(e){throw Error('Conta vinculada no cadastro compartilhado; falta sincronizar a matrícula formal. Abra Matrículas, salve novamente e republique os resultados anteriores quando necessário. '+e.message);}}
  async function transfer(i,p,s,cls,reason){if(!reason?.trim())throw Error('Informe o motivo da transferência.');const store=studentStore(i),data=await store.loadData(),rows=await catalog(i),old=rows.find(x=>x.kind==='enrollment'&&x.data.periodId===p&&x.data.studentId===s);await store.transferStudent(data,s,p,cls);if(old)try{await enroll(i,p,cls,s,old.data.number,old.data.status,old.data.date,reason);}catch(e){throw Error('Turma atualizada no cadastro compartilhado; falta atualizar a matrícula formal na nova turma. Abra Matrículas e confirme a movimentação. '+e.message);}return true;}
  async function targetData(i,t){const a=await authorizeTarget(i,t);if(!a.target)return {target:{closed:false},records:[],roster:await roster(i,t.periodId,t.classId,t),policy:await policy(i)};const [records,students,reg]=await Promise.all([list(col(...root(i),'targets',a.tid,'records')),roster(i,t.periodId,t.classId,t),Promise.resolve(settings(a.target.policy||defaultSettings))]);return {target:a.target,records,roster:students,policy:reg};}
  async function saveRecord(i,t,kind,e,input,expected=0){const a=await authorizeTarget(i,t);if(!canWrite(a.c)||a.target?.closed)throw Error('Diário encerrado ou sem permissão.');key(e);let data;
   if(kind==='lesson'){data=lessonData(input);const sc=await schedule(i,t.periodId);if((sc.startDate&&data.date<sc.startDate)||(sc.endDate&&data.date>sc.endDate))throw Error('Data da aula fora do período letivo.');}
   else if(kind==='attendance'||kind==='grade'){const rows=await roster(i,t.periodId,t.classId,t);if(!rows.some(x=>x.id===input.studentId))throw Error('Estudante não pertence à turma.');data=kind==='attendance'?attendanceData(input):gradeData(input,a.target?.policy||await policy(i));if(kind==='attendance'){const l=await get(recRef(i,a.tid,data.lessonId));if(l?.kind!=='lesson'||l.data.date!==data.date||l.data.minutes!==data.minutes||!l.data.active||e!=='at_'+data.lessonId+'_'+data.studentId)throw Error('Aula não corresponde à frequência.');}}
   else throw Error('Registro não reconhecido.');
   return runTransaction(db,async tx=>{assert();const [s,h]=await Promise.all([tx.get(recRef(i,a.tid,e)),tx.get(targetRef(i,a.tid))]);if(!h.exists()||h.data().closed)throw Error('Diário fechado durante a operação.');return pair(tx,[...root(i),'targets',a.tid,'records',e],s.exists()?s.data():null,kind,e,data,expected);});
  }
  async function calculateTarget(i,t){const snap=await targetData(i,t);const lessons=snap.records.filter(x=>x.kind==='lesson').map(x=>({...x.data,id:x.id}));return {...snap,results:snap.roster.map(r=>({...r,...calculate(snap.records.filter(x=>x.kind==='grade'&&x.data.studentId===r.id).map(x=>x.data),snap.records.filter(x=>x.kind==='attendance'&&x.data.studentId===r.id).map(x=>x.data),lessons,snap.policy)}))};}
  async function publish(i,t,studentId,decision='',reason=''){const a=await authorizeTarget(i,t);if(!canOffice(a.c))throw Error('Somente secretaria ou gestão publica resultados.');const snap=await calculateTarget(i,t),r=snap.results.find(x=>x.id===studentId);if(!r)throw Error('Estudante inválido.');
   const all=await catalog(i),enr=all.find(x=>x.kind==='enrollment'&&x.data.periodId===t.periodId&&x.data.studentId===r.id),map=all.find(x=>x.kind==='classmap'&&x.data.periodId===t.periodId&&x.data.classId===t.classId),comp=all.find(x=>x.kind==='component'&&x.data.matrixId===map?.data.matrixId&&(x.data.subjectId===t.subjectId||x.data.name===a.match.subject));
   if(!enr||!['matriculado','renovado','concluido'].includes(enr.data.status))throw Error('Formalize a matrícula ativa do estudante.');
   if(['pendente','recuperacao'].includes(r.status)&&!decision)throw Error('Há nota, recuperação ou frequência pendente.');
   if(decision&&(!['aprovado','reprovado_nota','reprovado_frequencia','aproveitado'].includes(decision)||!String(reason).trim()||r.status==='pendente'))throw Error('Decisão extraordinária exige evidências completas e justificativa.');
   const data={studentId:r.id,studentName:r.name,accountUid:r.accountUid,registration:enr.data.number,componentId:comp?.id||'',periodId:t.periodId,periodName:a.match.periodLabel,classId:t.classId,className:a.match.className,subjectId:t.subjectId,subjectName:a.match.subject,scale:snap.policy.scale,final:r.final,frequency:r.frequency,minutes:r.minutes,stages:r.stages,status:decision||r.status,reason:String(reason).slice(0,1000),published:true};
   const e='res_'+studentId,old=snap.records.find(x=>x.id===e);if(!a.target?.closed)throw Error('Bloqueie o diário antes de publicar.');
   return runTransaction(db,async tx=>{assert();const [h,s]=await Promise.all([tx.get(targetRef(i,a.tid)),tx.get(recRef(i,a.tid,e))]);if(!h.data()?.closed||!h.data().updatedAt?.isEqual?.(a.target.updatedAt))throw Error('Diário alterado. Recalcule.');const saved=await pair(tx,[...root(i),'targets',a.tid,'records',e],s.exists()?s.data():null,'result',e,data,old?.version||0);
    if(data.accountUid){const periodPath=[...root(i),'portals',data.accountUid,'periods',t.periodId];tx.set(ref(...periodPath),{periodName:data.periodName,periodId:t.periodId});tx.set(ref(...periodPath,'items',a.tid),{targetId:a.tid,resultId:e,version:saved.version,data:{...data,reason:''},updatedAt:serverTimestamp()});}return saved;});
  }
  async function closeTarget(i,t,closed){const a=await authorizeTarget(i,t);if(!canOffice(a.c)||!a.target)throw Error('Somente secretaria ou gestão.');await runTransaction(db,async tx=>{assert();const s=await tx.get(targetRef(i,a.tid));tx.set(targetRef(i,a.tid),{...s.data(),closed:!!closed,updatedAt:serverTimestamp(),updatedBy:u});});}
  async function history(i,studentId=''){const c=await context(i);if(!staffModes.includes(c.mode))throw Error('Área administrativa.');const targets=await list(col(...root(i),'targets')),out=[];for(const t of targets){const records=await list(query(col(...root(i),'targets',t.id,'records'),where('kind','==','result')));for(const r of records)if(!studentId||r.data.studentId===studentId)out.push({...r.data,targetId:t.id,version:r.version});}return out;}
  async function portal(i){const c=await context(i);if(!['student','guardian'].includes(c.mode))throw Error('Use o perfil de estudante ou responsável.');let selections=[];if(c.mode==='student'){for(const p of await list(col(...root(i),'portals',u,'periods')))selections.push({uid:u,periodId:p.id,name:p.periodName});}
   else for(const p of await periods(i)){for(const g of await list(col(...hor(i,p.id),'guardian_links',u,'students')))selections.push({uid:g.id,periodId:p.id,name:p.name});}
   const out=[],enrollments=[];for(const x of selections)try{const enrollment=await get(ref(...root(i),'portals',x.uid,'periods',x.periodId,'enrollment','current'));if(enrollment)enrollments.push(enrollment.data);out.push(...(await list(col(...root(i),'portals',x.uid,'periods',x.periodId,'items'))).map(a=>({...a.data,version:a.version})));}catch(e){assert();if(e.code!=='permission-denied')throw e;}return {results:out,enrollments};}
  async function audit(i,kind,e,t=null){const c=await context(i);if(!staffModes.includes(c.mode)&&c.mode!=='teacher')throw Error('Acesso restrito.');if(t){const a=await authorizeTarget(i,t);return list(col(...root(i),'targets',a.tid,'records',key(e),'revisions'));}if(!staffModes.includes(c.mode))throw Error('Área administrativa.');return list(col(...root(i),'catalog',key(e),'revisions'));}
  async function sources(i,t){const a=await authorizeTarget(i,t),rows=await roster(i,t.periodId,t.classId,t),out={avalia:[],diary:[],council:[],warnings:[]};
   // Each module's original Firestore authorization remains in force.
   try{const exams=await list(query(col('avalia_institutions',i,'exams'),where('createdBy','==',u),limit(100))),bundles=[];for(const x of proofCatalog(exams,u,i).items){const exam=exams.find(e=>e.id===x.id),path=['avalia_institutions',i,'exams',x.id];try{const [assigned,results,lock]=await Promise.all([list(col(...path,'card_assignments')),list(col(...path,'corrections')),get(ref(...path,'locks','cards'))]);bundles.push({exam,assigned,results,lock,plans:[]});}catch(e){out.warnings.push('Avalia+: '+x.title);}}
    const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();out.avalia=integrationGrades(analyzeBundles(bundles).rows,t,rows).filter(x=>x.items?.length&&x.items.every(item=>fold(item.discipline)===fold(a.match.subject)));
   }catch(e){assert();out.warnings.push('Avalia+: '+e.message);}
   try{const entries=await list(col('professor_digital',i,'owners',u,'entries'));out.diary=entries.filter(x=>x.kind==='diary'&&x.data.periodId===t.periodId&&x.data.classId===t.classId&&(x.data.subjectId===t.subjectId||x.data.subject===a.match.subject)&&x.data.status!=='archived');}catch(e){assert();out.warnings.push('Professor Digital: '+e.message);}
   try{const ms=await list(adminModes.includes(a.c.mode)?col('conselho_institutions',i,'meetings'):query(col('conselho_institutions',i,'meetings'),where('data.memberUids','array-contains',u)));for(const m of ms){if(m.data?.periodId!==t.periodId||(!m.data?.classIds?.includes(t.classId)&&m.data?.scopeName!==a.match.className))continue;try{const [students,academics,decisions]=await Promise.all([list(col('conselho_institutions',i,'meetings',m.id,'students')),list(col('conselho_institutions',i,'meetings',m.id,'academics')),list(col('conselho_institutions',i,'meetings',m.id,'decisions'))]);for(const r of academics){const s=students.find(z=>z.id===r.data.studentId),student=rows.find(z=>z.id===s?.data.externalId||z.accountUid&&z.accountUid===s?.data.accountUid);if(student&&r.data.discipline===a.match.subject)out.council.push({id:r.id,meetingId:m.id,title:m.data.title,studentId:student.id,studentName:student.name,...r.data,studentId:student.id,version:r.version,decisions:decisions.filter(d=>d.data.studentId===s.id).map(d=>d.data)});}}catch(e){out.warnings.push('Conselho: '+m.data.title);}}}catch(e){assert();out.warnings.push('Conselho: '+e.message);}
   return out;
  }
  return {choices,context,watch,catalog,policy,saveCatalog,staffRoles,setRole,periods,schedule,studentData:i=>studentStore(i).loadData(),saveStudent:(i,row)=>studentStore(i).loadData().then(c=>studentStore(i).saveStudent(c,row)),associateStudent,transfer,enrollmentRows,enroll,targetData,saveRecord,calculateTarget,publish,closeTarget,history,portal,audit,sources,back:()=>{assert();close();back();},logout:()=>{assert();close();logout();},openModule:k=>{assert();if(!['horarios','avalia','conselho','professor','gestao'].includes(k))throw Error('Módulo inválido.');close();openModule(k);}};
 }
 return {open,close,connect};
}
