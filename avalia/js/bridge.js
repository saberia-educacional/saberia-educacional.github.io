import {buildTargets,normalize} from './model.js?v=1';
export function createAvalia({auth,db,sdk,approvedSession,preferredInstitution,back,logout}){
 const {doc,collection,query,where,getDocFromServer,getDocsFromServer,setDoc,serverTimestamp,runTransaction,onSnapshot}=sdk;
 let frame=null,uid=null,stopWatch=null;
 const userRef=u=>doc(db,'users',u),instRef=i=>doc(db,'institutions',i),scopeRef=u=>doc(db,'institution_manager_scopes',u);
 const memRef=(i,u)=>doc(db,'institution_memberships',i+'_'+u);
 const periods=i=>collection(db,'institution_schedule_periods',i,'periods');
 const period=(i,p)=>doc(db,'institution_schedule_periods',i,'periods',p);
 const academic=(i,p,u)=>doc(db,'institution_schedule_periods',i,'periods',p,'academic_links',u);
 const evals=i=>collection(db,'avalia_institutions',i,'evaluations');
 const record=(i,id)=>doc(db,'avalia_institutions',i,'evaluations',id);
 const rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
 function close(){if(stopWatch){stopWatch();stopWatch=null;}frame=null;uid=null;document.getElementById('avalia-host')?.remove();}
 function open(){
  if(!approvedSession())return false;
  if(frame&&uid===auth.currentUser.uid)return true;
  close();uid=auth.currentUser.uid;
  const host=document.createElement('div');host.id='avalia-host';frame=document.createElement('iframe');frame.title='SABERIA Avalia+';frame.src='./avalia/?integrado=1';host.append(frame);document.body.append(host);return true;
 }
 function connect(requester){
  if(!frame||requester!==frame.contentWindow||uid!==auth.currentUser?.uid||!approvedSession())return null;
  const capturedUid=uid,capturedFrame=frame,indexed=new Set();
  const assert=()=>{if(!frame||frame!==capturedFrame||requester!==frame.contentWindow||auth.currentUser?.uid!==capturedUid||!approvedSession())throw Error('Sessão SABERIA encerrada.');};
  const get=async ref=>{assert();const s=await getDocFromServer(ref);assert();return s.exists()?s.data():null;};
  const list=async ref=>{assert();const s=await getDocsFromServer(ref);assert();return rows(s);};
  const profile=async()=>{const p=await get(userRef(capturedUid));if(p?.status!=='aprovado')throw Error('Conta não aprovada.');return p;};
  async function teacherIndex(i,m){
   assert();if(indexed.has(i))return;
   await setDoc(doc(db,'institution_schedule_access',i+'_'+capturedUid),{institutionId:i,userId:capturedUid,membershipId:i+'_'+capturedUid,memberRole:'professor',status:'ativo',updatedAt:serverTimestamp()},{merge:true});
   assert();indexed.add(i);
  }
  async function context(i){
   const p=await profile();
   let mode='';
   if(p.role==='admin_geral')mode='admin';
   else{
    const s=await get(scopeRef(capturedUid));
    if(s?.institutionId===i&&s.managerUserId===capturedUid)mode='manager';
    if(!mode){
     const m=await get(memRef(i,capturedUid));
     if(m?.institutionId!==i||m.userId!==capturedUid||m.status!=='ativo'||m.memberRole!=='professor')throw Error('Acesso institucional não autorizado.');
     mode='teacher';await teacherIndex(i,m);
    }
   }
   const inst=await get(instRef(i));
   if(inst?.status!=='aprovado'||(mode==='manager'&&inst.managerUserId!==capturedUid))throw Error('Instituição não autorizada.');
   return {id:i,name:inst.name,mode,role:p.role,userName:p.name||auth.currentUser.displayName||'Usuário',preferred:preferredInstitution()===i};
  }
  async function choices(){
   const p=await profile(),out=[];
   if(p.role==='admin_geral'){
    for(const i of await list(query(collection(db,'institutions'),where('status','==','aprovado'))))out.push({id:i.id,name:i.name,mode:'admin',preferred:preferredInstitution()===i.id});
   }else{
    const scope=await get(scopeRef(capturedUid));
    if(scope?.managerUserId===capturedUid&&scope.institutionId){try{out.push(await context(scope.institutionId));}catch(e){console.warn('Escopo Avalia+ indisponível',e);}}
    const memberships=await list(query(collection(db,'institution_memberships'),where('userId','==',capturedUid),where('status','==','ativo')));
    for(const m of memberships){if(m.memberRole!=='professor'||out.some(x=>x.id===m.institutionId))continue;try{out.push(await context(m.institutionId));}catch(e){console.warn('Vínculo Avalia+ indisponível',e);}}
   }
   return {userName:p.name||auth.currentUser.displayName||'Usuário',uid:capturedUid,items:out.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||a.name.localeCompare(b.name,'pt-BR'))};
  }
  async function loadCatalog(i,p){
   const c=await context(i),m=await get(period(i,p));
   if(!m||m.status!=='aberto')throw Error('O período letivo não está aberto.');
   let data,teacherId=null,revisionId='';
   if(c.mode==='teacher'){
    if(m.publicationStatus!=='publicado'||!m.revisionId)throw Error('Este período ainda não possui horário publicado.');
    const a=await get(academic(i,p,capturedUid));if(a?.kind!=='professor'||a.userId!==capturedUid||a.membershipId!==i+'_'+capturedUid)throw Error('Solicite ao gestor seu vínculo acadêmico em Horários.');
    teacherId=a.targetId;revisionId=m.revisionId;
    const r=await get(doc(db,'institution_schedule_periods',i,'periods',p,'revisions',revisionId));data=r?.data;
   }else{
    const d=await get(doc(db,'institution_schedule_periods',i,'periods',p,'draft','current'));data=d?.data;
   }
   if(!data)throw Error('Cadastros de Horários indisponíveis para este período.');
   return {periodId:p,periodLabel:m.name,revisionId,targets:buildTargets(data,teacherId)};
  }
  function watch(c,onLost){
   assert();if(stopWatch)stopWatch();
   let closed=false;const stops=[];
   const stop=()=>{if(closed)return;closed=true;for(const s of stops)s();if(stopWatch===stop)stopWatch=null;};
   stopWatch=stop;
   const lose=()=>{if(!closed){stop();onLost();}};
   const add=(ref,valid)=>{
    const s=onSnapshot(ref,{includeMetadataChanges:true},snap=>{if(closed||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;try{assert();if(!snap.exists()||!valid(snap.data()))lose();}catch(e){lose();}},e=>{if(e.code==='permission-denied'||e.code==='unauthenticated')lose();});
    if(closed)s();else stops.push(s);
   };
   add(userRef(capturedUid),p=>p.status==='aprovado'&&p.role===c.role);
   add(instRef(c.id),i=>i.status==='aprovado'&&(c.mode!=='manager'||i.managerUserId===capturedUid));
   if(c.mode==='manager')add(scopeRef(capturedUid),s=>s.institutionId===c.id&&s.managerUserId===capturedUid);
   if(c.mode==='teacher')add(memRef(c.id,capturedUid),m=>m.status==='ativo'&&m.memberRole==='professor'&&m.userId===capturedUid&&m.institutionId===c.id);
  }
  return Object.freeze({
   choices,
   async load(i,onLost){
    const c=await context(i);watch(c,onLost);
    const q=c.mode==='teacher'?query(evals(i),where('scope','==','docente'),where('createdBy','==',capturedUid)):evals(i);
    const pq=c.mode==='teacher'?query(periods(i),where('publicationStatus','==','publicado')):periods(i);
    const [records,ps,branding]=await Promise.all([list(q),list(pq),get(doc(db,'institution_branding',i)).catch(()=>null)]);
    assert();return {context:c,records,periods:ps.map(p=>({id:p.id,name:p.name,status:p.status,startDate:p.startDate})),logo:branding?.logoDataUrl||''};
   },
   catalog:loadCatalog,
   async save(i,input,existing){
    const c=await context(i),catalog=await loadCatalog(i,input.periodId),scope=c.mode==='teacher'?'docente':'institucional';
    // Edição por gestor preserva a autoria e a abrangência de uma avaliação docente.
    const normalized=normalize(input,catalog,existing?.scope||scope);
    const ref=existing?record(i,existing.id):doc(evals(i));
    await runTransaction(db,async tx=>{
     assert();
     if(existing){
      const old=await tx.get(ref);const d=old.data();
      if(!old.exists()||d.version!==existing.version||d.archived)throw Error('Registro atualizado em outra sessão ou arquivado. Atualize a lista.');
      tx.update(ref,{...normalized,scope:d.scope,networkId:d.networkId,updatedBy:capturedUid,updatedAt:serverTimestamp(),version:d.version+1});
     }else tx.set(ref,{...normalized,institutionId:i,createdBy:capturedUid,createdAt:serverTimestamp(),updatedBy:capturedUid,updatedAt:serverTimestamp(),version:1,archived:false});
    });
    assert();
   },
   async archive(i,r,archived){
    await context(i);
    await runTransaction(db,async tx=>{
     assert();const ref=record(i,r.id),snap=await tx.get(ref),d=snap.data();
     if(!snap.exists()||d.version!==r.version||d.archived===archived)throw Error('Registro desatualizado. Atualize a lista.');
     tx.update(ref,{archived,updatedBy:capturedUid,updatedAt:serverTimestamp(),version:d.version+1});
    });assert();
   },
   back(){assert();close();back();},
   logout(){assert();close();return logout();}
  });
 }
 return {open,close,connect};
}
