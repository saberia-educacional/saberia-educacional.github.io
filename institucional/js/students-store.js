import {catalogFrom,cleanEmail,validEmail} from './invitations-model.js?v=5.3.1';
import {studentId} from './students-model.js?v=5.3.2';
// New documents are independent from authentication. The directory and email
// are manager-only; class lists deliberately contain no email.
export function createAcademicStudentsStore({db,sdk,auth,requireManagedContext,requireSession,approvedSession}){
 const {doc,collection,query,where,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp}=sdk;
 const root=(i)=>collection(db,'institution_students',i,'students');
 const master=(i,s)=>doc(db,'institution_students',i,'students',s);
 const account=(i,u)=>doc(db,'institution_students',i,'accounts',u);
 const periods=i=>collection(db,'institution_schedule_periods',i,'periods');
 const period=(i,p)=>doc(db,'institution_schedule_periods',i,'periods',p);
 const draft=(i,p)=>doc(db,'institution_schedule_periods',i,'periods',p,'draft','current');
 const roster=(i,p)=>collection(db,'institution_schedule_periods',i,'periods',p,'student_roster');
 const enrollment=(i,p,s)=>doc(db,'institution_schedule_periods',i,'periods',p,'student_roster',s);
 const legacy=(i,p,u)=>doc(db,'institution_schedule_periods',i,'periods',p,'academic_links',u);
 const member=(i,u)=>doc(db,'institution_memberships',i+'_'+u);
 const members=i=>query(collection(db,'institution_memberships'),where('institutionId','==',i));
 const rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
 async function context(expected){const uid=auth.currentUser?.uid,inst=await requireManagedContext();requireSession(uid);if(!approvedSession()||(expected&&(expected.uid!==uid||expected.institutionId!==inst.id)))throw Error('Sessão ou instituição mudou. Reabra a Gestão institucional.');return {uid,i:inst.id,name:inst.name,email:auth.currentUser.email};}
 function assert(c){requireSession(c.uid);if(!approvedSession())throw Error('Sessão encerrada.');}
 const duplicate=message=>Object.assign(Error(message),{duplicate:true});
 function checkedLink(p,d,e){
  if(!p.exists()||!d.exists()||p.data().status!=='aberto'||p.data().name!==e.periodName)throw Error('Período letivo alterado ou encerrado.');
  const classes=d.data().data?.classes||[],c=classes[e.classIndex];if(!c||c.id!==e.classId||c.name!==e.className)throw Error('Turma alterada. Atualize a planilha e tente novamente.');
 }
 async function loadData(){
  const c=await context(),[ps,ss,ms]=await Promise.all([getDocsFromServer(periods(c.i)),getDocsFromServer(root(c.i)),getDocsFromServer(members(c.i))]);assert(c);
  const opened=rows(ps).filter(p=>p.status==='aberto'), enriched=[],enrollments=[];
  for(const p of opened){assert(c);const [d,r]=await Promise.all([getDocFromServer(draft(c.i,p.id)),getDocsFromServer(roster(c.i,p.id))]);if(d.exists())enriched.push({...p,classes:d.data().data?.classes||[]});enrollments.push(...rows(r));}
  assert(c);const catalog=catalogFrom(enriched);
  return {uid:c.uid,institutionId:c.i,institutionName:c.name,email:c.email,catalog,students:rows(ss),enrollments,members:rows(ms),catalogWarning:catalog.some(p=>p.classes.length)?'':'Cadastre um período letivo aberto e turmas em Horários antes de importar.'};
 }
 async function saveStudent(expected,row){
  // Deterministic IDs + a transaction prevent concurrent re-imports creating
  // two students with the same email or two classes in the same period.
  const c=await context(expected),email=cleanEmail(row.email),name=String(row.name||'').trim(),input=row.enrollment;
  if(!validEmail(email)||email.includes('/')||email===cleanEmail(c.email)||!name||name.length>200||!input)throw Error('Cadastro inválido.');
  // Registro Acadêmico chama a ponte de outro iframe. O SDK do Firestore
  // rejeita objetos de outro contexto JS. Reconstrua somente os campos
  // conhecidos aqui, no mesmo contexto do SDK, antes de abrir a transação.
  const e={periodId:input.periodId,periodName:input.periodName,classId:input.classId,className:input.className,classIndex:input.classIndex};
  if(![e.periodId,e.periodName,e.classId,e.className].every(v=>typeof v==='string'&&v.trim())||!Number.isInteger(e.classIndex)||e.classIndex<0)throw Error('Período ou turma inválidos. Atualize o cadastro e selecione novamente.');
  const s=await studentId(email),mref=master(c.i,s),eref=enrollment(c.i,e.periodId,s);
  const active=await getDocsFromServer(query(collection(db,'institution_memberships'),where('institutionId','==',c.i),where('userEmail','==',email)));
  assert(c);
  try{return await runTransaction(db,async tx=>{
   assert(c);const [ms,es,p,d]=await Promise.all([tx.get(mref),tx.get(eref),tx.get(period(c.i,e.periodId)),tx.get(draft(c.i,e.periodId))]);
   checkedLink(p,d,e);if(es.exists())throw duplicate('Estudante já vinculado neste período. Nenhum dado alterado.');
   if(ms.exists()){const m=ms.data();if(m.email!==email||m.name!==name||m.studentId!==s||m.institutionId!==c.i)throw Error('Identidade já cadastrada com dados diferentes. Confira o registro.');}
   else if(active.docs.some(x=>x.data().status==='ativo'))throw duplicate('Conta ativa existente. Utilize o vínculo acadêmico já disponível.');
   const now=serverTimestamp();
   if(!ms.exists())tx.set(mref,{institutionId:c.i,studentId:s,name,email,accountUid:'',createdBy:c.uid,createdAt:now,updatedBy:c.uid,updatedAt:now});
   tx.set(eref,{institutionId:c.i,studentUid:s,periodId:e.periodId,targetId:e.classId,memberName:name,accountUid:'',enrollment:e,createdBy:c.uid,createdAt:now,updatedBy:c.uid,updatedAt:now});
   return {state:'cadastrado',message:ms.exists()?'Vínculo em outro período criado.':'Cadastro acadêmico e vínculo criados sem convite.'};
  });}catch(err){
   if(err.code==='permission-denied')throw Error('Firestore recusou o cadastro ou o vínculo acadêmico (EA-01). Confira as regras e a turma.');
   if(err.duplicate||!err.code)throw err;
   const code=typeof err.code==='string'&&/^[a-z0-9-]{1,50}$/.test(err.code)?err.code:'desconhecido';
   // Não expor o conteúdo do cadastro nem e-mails em diagnósticos.
   console.warn('SABERIA cadastro acadêmico EA-02:',code);
   throw Error('Gravação não confirmada (EA-02: '+code+'). Atualize a lista antes de repetir; o identificador impede duplicidades.');
  }
 }
 async function associateAccount(expected,s,p){
  const c=await context(expected);
  if(!/^acad_[0-9a-f]{64}$/.test(s)||!/^p_[a-z0-9_]+$/.test(p))throw Error('Cadastro ou período inválido.');
  const mref=master(c.i,s),eref=enrollment(c.i,p,s),ms=await getDocFromServer(mref);assert(c);if(!ms.exists())throw Error('Cadastro não encontrado.');
  const email=ms.data().email,msnap=await getDocsFromServer(members(c.i));assert(c);
  const active=rows(msnap).filter(m=>m.status==='ativo'&&m.memberRole==='estudante'&&cleanEmail(m.userEmail)===email);
  if(active.length!==1)throw Error('É necessária uma única conta ativa de estudante com o mesmo e-mail.');
  const u=active[0].userId,aref=account(c.i,u),lref=legacy(c.i,p,u);
  try{await runTransaction(db,async tx=>{
   assert(c);
   const [m,r,a,l,mm,pp,dd]=await Promise.all([tx.get(mref),tx.get(eref),tx.get(aref),tx.get(lref),tx.get(member(c.i,u)),tx.get(period(c.i,p)),tx.get(draft(c.i,p))]);
   if(!m.exists()||!r.exists()||!mm.exists())throw Error('Cadastro, vínculo ou conta não localizado.');
   const rec=m.data(),link=r.data(),memberData=mm.data(),classes=dd.data()?.data?.classes||[];
   if(rec.email!==email||memberData.userEmail!==email||memberData.status!=='ativo'||memberData.memberRole!=='estudante'||memberData.userId!==u||memberData.institutionId!==c.i)throw Error('A conta ativa não corresponde ao e-mail do cadastro.');
   if((rec.accountUid&&rec.accountUid!==u)||(link.accountUid&&link.accountUid!==u)||(a.exists()&&a.data().studentUid!==s))throw Error('Conta ou cadastro já associado a outra identidade.');
   if(l.exists()&&(l.data().kind!=='estudante'||l.data().targetId!==link.targetId||l.data().membershipId!==c.i+'_'+u))throw Error('Existe vínculo em outra turma. Confira em Horários antes de associar.');
   const index=classes.findIndex(x=>x.id===link.targetId),current=classes[index];if(!current)throw Error('Turma não localizada.');
   const e={periodId:p,periodName:pp.data()?.name,classId:current.id,className:current.name,classIndex:index};checkedLink(pp,dd,e);
   const now=serverTimestamp();
   if(!rec.accountUid)tx.update(mref,{accountUid:u,updatedBy:c.uid,updatedAt:now});
   if(!a.exists())tx.set(aref,{institutionId:c.i,studentUid:s,accountUid:u,createdAt:now,createdBy:c.uid});
   if(!l.exists())tx.set(lref,{userId:u,membershipId:c.i+'_'+u,kind:'estudante',memberName:memberData.userName,targetId:link.targetId,updatedBy:c.uid,updatedAt:now});
   tx.update(eref,{accountUid:u,enrollment:e,updatedBy:c.uid,updatedAt:now});
  });}catch(err){if(err.code==='permission-denied')throw Error('Não foi possível associar a conta (EA-03). Confira se está aprovada e se já recebeu código de cartão pelo vínculo antigo. Não mesclamos históricos automaticamente.');throw err;}
 }
 async function transferStudent(expected,s,p,target){
  const c=await context(expected);
  if(!/^acad_[0-9a-f]{64}$/.test(s)||!/^p_[a-z0-9_]+$/.test(p)||typeof target!=='string'||!target)throw Error('Cadastro ou turma inválidos.');
  const eref=enrollment(c.i,p,s);
  try{await runTransaction(db,async tx=>{
   assert(c);const [r,pp,dd]=await Promise.all([tx.get(eref),tx.get(period(c.i,p)),tx.get(draft(c.i,p))]);
   if(!r.exists()||!pp.exists()||!dd.exists())throw Error('Vínculo ou período não encontrado.');
   const link=r.data(),classes=dd.data().data?.classes||[],index=classes.findIndex(x=>x.id===target),current=classes[index];
   if(!current)throw Error('Turma não localizada.');
   if(link.targetId===target)throw Error('O estudante já está nesta turma.');
   const e={periodId:p,periodName:pp.data().name,classId:current.id,className:current.name,classIndex:index};checkedLink(pp,dd,e);
   const now=serverTimestamp();
   if(link.accountUid){
    const lref=legacy(c.i,p,link.accountUid),[l,m]=await Promise.all([tx.get(lref),tx.get(member(c.i,link.accountUid))]);
    if(!l.exists()||!m.exists()||l.data().kind!=='estudante'||l.data().targetId!==link.targetId||m.data().status!=='ativo'||m.data().memberRole!=='estudante')throw Error('O vínculo da conta precisa ser conferido em Horários antes da transferência.');
    tx.set(lref,{userId:link.accountUid,membershipId:c.i+'_'+link.accountUid,kind:'estudante',memberName:m.data().userName,targetId:target,updatedBy:c.uid,updatedAt:now});
   }
   tx.update(eref,{targetId:target,enrollment:e,updatedBy:c.uid,updatedAt:now});
  });}catch(err){if(err.code==='permission-denied')throw Error('Transferência recusada (EA-04). Confira turma, período, conta e regras.');throw err;}
 }
 return {loadData,saveStudent,associateAccount,transferStudent};
}
