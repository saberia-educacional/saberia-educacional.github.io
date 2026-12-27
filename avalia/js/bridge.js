import {validId,snapshotQuestion,normalizeProof,readProof} from './proofs-model.js?v=4.0';
import {normalizeQuestion,canManageQuestion} from './questions-model.js?v=3.1';
import {buildTargets,normalize,encodeTargets,decodeTargets} from './model.js?v=2.0';
export function createAvalia({auth,db,sdk,approvedSession,preferredInstitution,back,logout}){
 const {doc,collection,query,where,getDocFromServer,getDocsFromServer,setDoc,updateDoc,serverTimestamp,runTransaction,onSnapshot}=sdk;
 let frame=null,uid=null,stopWatch=null;
 const userRef=u=>doc(db,'users',u),instRef=i=>doc(db,'institutions',i),scopeRef=u=>doc(db,'institution_manager_scopes',u);
 const memRef=(i,u)=>doc(db,'institution_memberships',i+'_'+u);
 const periods=i=>collection(db,'institution_schedule_periods',i,'periods');
 const period=(i,p)=>doc(db,'institution_schedule_periods',i,'periods',p);
 const academic=(i,p,u)=>doc(db,'institution_schedule_periods',i,'periods',p,'academic_links',u);
 const evals=i=>collection(db,'avalia_institutions',i,'evaluations');
 const questions=i=>collection(db,'avalia_institutions',i,'questions');
 const question=(i,id)=>doc(db,'avalia_institutions',i,'questions',id);
 const proofs=i=>collection(db,'avalia_institutions',i,'exams');
 const proof=(i,id)=>doc(db,'avalia_institutions',i,'exams',id);
 const record=(i,id)=>doc(db,'avalia_institutions',i,'evaluations',id);
 const rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
 function close(){if(stopWatch){stopWatch();stopWatch=null;}frame=null;uid=null;document.getElementById('avalia-host')?.remove();}
 function open(){
  if(!approvedSession())return false;
  if(frame&&uid===auth.currentUser.uid)return true;
  close();uid=auth.currentUser.uid;
  const host=document.createElement('div');host.id='avalia-host';frame=document.createElement('iframe');frame.title='SABERIA Avalia+';frame.src='./avalia/?integrado=4.0';host.append(frame);document.body.append(host);return true;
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
   return {id:i,name:inst.name,mode,role:p.role,userName:p.name||auth.currentUser.displayName||'Usuário',questionAuthor:typeof p.name==='string'&&p.name.length>0&&p.name.length<=100?p.name:'Usuário',preferred:preferredInstitution()===i};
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
  async function loadCatalog(i,p,verifiedContext=null){
   const c=verifiedContext||await context(i),m=await get(period(i,p));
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
  // O erro de permissão do SDK é genérico. Identificamos a operação sem
  // mostrar IDs, dados dos cadastros, credenciais ou informações pessoais.
  async function savePhase(phase,operation,meta={}){
   try{return await operation();}
   catch(error){
    if(error?.code!=='permission-denied'&&error?.code!=='unauthenticated')throw error;
    console.warn('Avalia+ V1.5: operação recusada',{phase,code:error.code,...meta});
    const e=new Error('O servidor recusou a operação.');
    e.code=error.code;e.avaliaPhase=phase;e.avaliaTargets=meta.targets;e.avaliaStep=meta.step;
    throw e;
   }
  }
  // Um único documento é atualizado. A regra avSameIdentity compara a
  // versão enviada com resource.data.version + 1 atomicamente; uma versão
  // desatualizada é negada mesmo sem uma leitura dentro de transação.
  // Para 2 a 15 combinações, cada escrita comprova exatamente uma linha
  // da revisão oficial, conservando o prefixo já aprovado pelo servidor.
  // A avaliação em si permanece intacta até a última gravação.
  async function proveTargets(i,evaluationId,normalized,phase,signal){
   const targets=normalized.targets;
   if(targets.length<=1)return;
   const teacherId=decodeTargets(targets)[0].teacherId;
   const proof=doc(db,'avalia_institutions',i,'teacher_proofs',capturedUid,'checks',evaluationId);
   const {periodId,periodLabel,revisionId}=normalized;
   for(let j=0;j<targets.length;j++){
    assert();
    const step=j+1;signal(phase,{step,total:targets.length});
    await savePhase(phase,()=>setDoc(proof,{periodId,periodLabel,revisionId,teacherId,
     targets:targets.slice(0,step),candidate:targets[j]}),{scope:'docente',targets:targets.length,step});
   }
   assert();
  }
  function teacherRecord(i,r){
   if(!r||r.institutionId!==i||r.scope!=='docente'||r.createdBy!==capturedUid
      ||typeof r.id!=='string'||!r.id||r.id.includes('/')
      ||!Number.isSafeInteger(r.version)||r.version<1||r.version>=Number.MAX_SAFE_INTEGER)
    throw Error('Avaliação docente inválida ou de outro usuário. Atualize a lista.');
  }
  async function teacherUpdate(i,r,fields,phase,meta={}){
   teacherRecord(i,r);assert();
   const ref=record(i,r.id);
   const payload={...fields,updatedBy:capturedUid,updatedAt:serverTimestamp(),version:r.version+1};
   try{
    await savePhase(phase,()=>updateDoc(ref,payload),meta);
   }catch(error){
    // Uma recusa pode ser causada por uma versão anterior. Conferimos
    // separadamente, sem repetir a escrita nem substituir a negativa original.
    if(error?.code==='permission-denied'){
     let timer;
     try{
      const current=await Promise.race([get(ref),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3000);})]);
      if(current&&(current.version!==r.version||current.archived!==r.archived)){
       const conflict=Error('Registro atualizado em outra sessão ou arquivado. Atualize a lista.');
       conflict.avaliaConflict=true;throw conflict;
      }
     }catch(check){if(check?.avaliaConflict)throw check;}
     finally{clearTimeout(timer);}
    }
    throw error;
   }
   assert();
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
  function questionEditable(c,r){
   if(!r||typeof r.id!=='string'||!r.id||r.id.includes('/')||!canManageQuestion(c,r,capturedUid)
      ||!Number.isSafeInteger(r.version)||r.version<1||r.version>=Number.MAX_SAFE_INTEGER)
    throw Error('Questão inválida, desatualizada ou sem autorização para edição.');
  }
  async function writeQuestion(c,r,fields,phase){
   questionEditable(c,r);assert();
   try{
    await savePhase(phase,()=>updateDoc(question(c.id,r.id),{...fields,updatedBy:capturedUid,updatedAt:serverTimestamp(),version:r.version+1}),{scope:'questoes'});
   }catch(error){
    if(error?.code==='permission-denied'){
     let timer;
     try{
      const now=await Promise.race([get(question(c.id,r.id)),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3000)})]);
      if(now&&(now.version!==r.version||now.archived!==r.archived)){
       const conflict=Error('Questão atualizada em outra sessão. Atualize o banco antes de editar.');conflict.questionConflict=true;throw conflict;
      }
     }catch(e){if(e?.questionConflict)throw e;}finally{clearTimeout(timer);}
    }
    throw error;
   }
   assert();
  }
  async function ownProof(i,id,version=null){
   if(!validId(id))throw Error('Prova inválida.');
   const d=await savePhase('PR-02',()=>get(proof(i,id)));
   if(!d||d.institutionId!==i||d.createdBy!==capturedUid)throw Error('Prova não autorizada.');
   if(version!==null&&d.version!==version)throw Error('Prova alterada em outra sessão. Atualize a lista.');
   return {...d,id};
  }
  async function proofEvaluation(c,id){
   if(!validId(id))throw Error('Selecione uma avaliação válida.');
   const d=await savePhase('PR-03',()=>get(record(c.id,id)));
   if(!d||d.institutionId!==c.id||d.archived||(c.mode==='teacher'&&(d.createdBy!==capturedUid||d.scope!=='docente')))throw Error('Avaliação indisponível ou arquivada.');
   return {...d,id};
  }
  async function proofPatch(i,old,fields,phase){
   assert();
   await savePhase(phase,()=>updateDoc(proof(i,old.id),{...fields,version:old.version+1,updatedAt:serverTimestamp(),updatedBy:capturedUid}));
   assert();
  }
  return Object.freeze({
   choices,
   async loadProofs(i){
    await savePhase('PR-01',()=>context(i));
    return await savePhase('PR-02',()=>list(query(proofs(i),where('createdBy','==',capturedUid))));
   },
   async saveProof(i,input,existing=null,copyFrom=null){
    const c=await savePhase('PR-01',()=>context(i));
    const old=existing?await ownProof(i,existing.id,existing.version):null;
    if(old&&(old.archived||old.status!=='rascunho'))throw Error('Restaure ou reabra a prova antes de editar.');
    const copy=copyFrom&&!old?await ownProof(i,copyFrom.id,copyFrom.version):null;
    const base=old||copy;
    if(base&&input.evaluationId!==base.evaluationId)throw Error('A avaliação vinculada não pode ser alterada.');
    const e=await proofEvaluation(c,input.evaluationId);
    // Avoid storing a snapshot of outdated assessment score/metadata.
    if(input.evaluationVersion!==e.version)throw Error('A avaliação foi alterada. Atualize o Avalia+ e revise a prova.');
    if(!['rascunho','pronta'].includes(input.status))throw Error('Situação da prova inválida.');
    if(!Array.isArray(input.items)||input.items.length<1||input.items.length>60)throw Error('Selecione de 1 a 60 questões.');
    const previous=base?readProof(base):null,snaps=new Map((previous?.questions||[]).map(q=>[q.id,q]));
    const ids=new Set(),pending=[];
    for(const item of input.items){
     if(!validId(item?.id)||ids.has(item.id))throw Error('Questões repetidas ou inválidas.');
     ids.add(item.id);if(!snaps.has(item.id))pending.push(item);
    }
    for(let j=0;j<pending.length;j+=8){
     await Promise.all(pending.slice(j,j+8).map(async item=>{
      const q=await savePhase('PR-04',()=>get(question(i,item.id)));
      if(!q||q.institutionId!==i||q.archived||(q.createdBy!==capturedUid&&q.visibility!=='institucional'))throw Error('Uma questão não está mais disponível. Atualize o banco.');
      if(q.version!==item.sourceVersion)throw Error('Uma questão foi alterada. Atualize o banco e selecione novamente.');
      snaps.set(item.id,snapshotQuestion({...q,id:item.id}));
     }));
    }
    const seed=previous?.seed??globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
    const fields={...normalizeProof(input,e,snaps,seed),status:input.status};
    if(old){await proofPatch(i,old,fields,'PR-06');return old.id;}
    assert();const ref=doc(proofs(i)),stamp=serverTimestamp();
    await savePhase('PR-05',()=>setDoc(ref,{...fields,archived:false,institutionId:i,createdBy:capturedUid,createdAt:stamp,updatedBy:capturedUid,updatedAt:stamp,version:1}));assert();return ref.id;
   },
   async archiveProof(i,r,archived){
    await savePhase('PR-01',()=>context(i));
    const old=await ownProof(i,r.id,r.version);
    if(typeof archived!=='boolean'||old.archived===archived)throw Error('Prova desatualizada.');
    await proofPatch(i,old,{archived},'PR-07');
   },
   async reopenProof(i,r){
    await savePhase('PR-01',()=>context(i));
    const old=await ownProof(i,r.id,r.version);
    if(old.archived||old.status!=='pronta')throw Error('Prova indisponível para reabertura.');
    await proofPatch(i,old,{status:'rascunho'},'PR-07');
   },
   async loadQuestions(i){
    const c=await savePhase('BQ-01',()=>context(i));
    const own=query(questions(i),where('createdBy','==',capturedUid));
    const shared=c.mode==='teacher'?query(questions(i),where('visibility','==','institucional'),where('archived','==',false)):query(questions(i),where('visibility','==','institucional'));
    const results=await savePhase('BQ-02',()=>Promise.all([list(own),list(shared)]));
    assert();return [...new Map(results.flat().map(q=>[q.id,q])).values()];
   },
   async saveQuestion(i,input,existing=null){
    const c=await savePhase('BQ-01',()=>context(i));
    const fields=normalizeQuestion(input);
    if(!existing){
     assert();const ref=doc(questions(i)),stamp=serverTimestamp();
     const payload={...fields,institutionId:i,authorName:c.questionAuthor,createdBy:capturedUid,createdAt:stamp,updatedBy:capturedUid,updatedAt:stamp,version:1,archived:false};
     await savePhase('BQ-03',()=>setDoc(ref,payload),{scope:'questoes'});assert();return;
    }
    questionEditable(c,existing);
    if(existing.archived)throw Error('Restaure a questão antes de editar.');
    if(existing.createdBy!==capturedUid&&fields.visibility!=='institucional')throw Error('Não é possível alterar a visibilidade de outra autoria para privada.');
    await writeQuestion(c,existing,fields,'BQ-04');
   },
   async archiveQuestion(i,r,archived){
    const c=await savePhase('BQ-01',()=>context(i));
    questionEditable(c,r);
    if(typeof archived!=='boolean'||r.archived===archived)throw Error('Questão desatualizada. Atualize o banco.');
    await writeQuestion(c,r,{archived},'BQ-05');
   },
   async load(i,onLost){
    const c=await context(i);watch(c,onLost);
    const q=c.mode==='teacher'?query(evals(i),where('scope','==','docente'),where('createdBy','==',capturedUid)):evals(i);
    const pq=c.mode==='teacher'?query(periods(i),where('publicationStatus','==','publicado')):periods(i);
    const [records,ps,branding]=await Promise.all([list(q),list(pq),get(doc(db,'institution_branding',i)).catch(()=>null)]);
    assert();return {context:c,records:records.map(r=>({...r,packedTargets:r.targets.every(t=>typeof t==='string'),targets:decodeTargets(r.targets)})),periods:ps.map(p=>({id:p.id,name:p.name,status:p.status,startDate:p.startDate})),logo:branding?.logoDataUrl||''};
   },
   catalog:(i,p)=>loadCatalog(i,p),
   async save(i,input,existing,onPhase=()=>{}){
    const signal=(p,details)=>{try{onPhase(p,details);}catch(e){console.warn('Avalia+ sinal de progresso indisponível');}};
    signal('AV-01');
    const c=await savePhase('AV-01',()=>context(i));
    signal('AV-02');
    const catalog=await savePhase('AV-02',()=>loadCatalog(i,input.periodId,c));
    const scope=c.mode==='teacher'?'docente':'institucional';
    const validated=normalize(input,catalog,existing?.scope||scope);
    const normalized={...validated,targets:encodeTargets(validated.targets)};
    // Criação: uma gravação atômica. Edição docente: versão conferida pelas
    // regras do servidor. Edição administrativa: mantém a transação anterior.
    if(!existing){
     assert();const ref=doc(evals(i));
     if(c.mode==='teacher')await proveTargets(i,ref.id,normalized,'AV-03P',signal);
     assert();const stamp=serverTimestamp();
     const payload={...normalized,institutionId:i,createdBy:capturedUid,createdAt:stamp,
      updatedBy:capturedUid,updatedAt:stamp,version:1,archived:false};
     signal('AV-03');
     await savePhase('AV-03',()=>setDoc(ref,payload),{scope,targets:normalized.targets.length});
    }else if(c.mode==='teacher'){
     teacherRecord(i,existing);
     if(existing.archived)throw Error('A avaliação está arquivada. Restaure antes de editar.');
     // Não reenviar campos acadêmicos quando a referência é idêntica.
     // Se a revisão, período ou alvos mudaram, validar a referência completa.
     const fields={};
     for(const key of ['title','type','year','term','stage','grade','date','score','notes','status']){
      if(normalized[key]!==existing[key])fields[key]=normalized[key];
     }
     const academicChanged=!existing.packedTargets
      || ['periodId','periodLabel','revisionId'].some(key=>normalized[key]!==existing[key])
      || JSON.stringify(normalized.targets)!==JSON.stringify(encodeTargets(existing.targets));
     if(academicChanged){
      await proveTargets(i,existing.id,normalized,'AV-04P',signal);
      for(const key of ['periodId','periodLabel','revisionId','targets'])fields[key]=normalized[key];
     }
     const phase=academicChanged?'AV-04A':'AV-04M';
     signal(phase);
     await teacherUpdate(i,existing,fields,phase,{scope:'docente',targets:normalized.targets.length});
    }else{
     const ref=record(i,existing.id);
     signal('AV-04');
     await savePhase('AV-04',()=>runTransaction(db,async tx=>{
      assert();const old=await tx.get(ref),d=old.data();
      if(!old.exists()||d.version!==existing.version||d.archived)throw Error('Registro atualizado em outra sessão ou arquivado. Atualize a lista.');
      tx.update(ref,{...normalized,scope:d.scope,networkId:d.networkId,updatedBy:capturedUid,updatedAt:serverTimestamp(),version:d.version+1});
     }),{scope:normalized.scope,targets:normalized.targets.length});
    }
    assert();signal('OK');
   },
   async archive(i,r,archived){
    const c=await context(i);
    if(typeof archived!=='boolean'||r.archived===archived)throw Error('Registro desatualizado. Atualize a lista.');
    if(c.mode==='teacher'){
     await teacherUpdate(i,r,{archived},'AV-05D',{scope:'docente'});
     return;
    }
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
