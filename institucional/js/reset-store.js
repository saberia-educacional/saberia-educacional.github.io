import {roots,flatPartial,flatFull,MAX_DOCUMENTS,MAX_BACKUP_BYTES,segments,actual,allowedDocument,field,baseName,backup,count,validateBackup,remaining,deletionBatches,safeId,safeOperation,encodeBackup,sha256,pathAllowed} from './reset-model.js?v=1.1-ra';
export function createResetStore({auth,db,sdk,adminSession,projectId,fetcher=globalThis.fetch,active=()=>true}){
 const {doc,collection,query,where,orderBy,limit,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,deleteField,updateDoc}=sdk;
 const uid=auth.currentUser?.uid;
 const check=()=>{if(!uid||auth.currentUser?.uid!==uid||!adminSession()||!active())throw Error('Sessão administrativa encerrada. A operação permanece registrada; retome pelo painel.');};
 if(!/^[a-z0-9-]+$/.test(projectId))throw Error('Projeto Firebase inválido.');
 const instRef=i=>doc(db,'institutions',i),logRef=(i,r)=>doc(db,'institution_reset_history',i,'runs',r);
 const lockKey=(i,l)=>{if(!safeId(i)||!l||l.ownerUid!==uid||!safeOperation(l.operationId)||!['partial','complete'].includes(l.mode)||!['preview','deleting'].includes(l.phase))throw Error('Operação indisponível para esta conta.');return l;};
 const makeScope=(i,inst,l)=>({projectId,institutionId:i,institutionName:inst.name,managerUid:typeof inst.managerUserId==='string'?inst.managerUserId:'',ownerUid:uid,mode:l.mode,operationId:l.operationId,phase:l.phase});
 async function institutions(){check();const s=await getDocsFromServer(query(collection(db,'institutions'),where('status','==','aprovado')));check();return s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name).localeCompare(String(b.name),'pt-BR'));}
 async function history(i){check();if(!safeId(i))throw Error('Instituição inválida.');const s=await getDocsFromServer(query(collection(db,'institution_reset_history',i,'runs'),orderBy('startedAt','desc'),limit(30)));check();return s.docs.map(d=>d.data());}
 async function status(i){check();if(!safeId(i))throw Error('Instituição inválida.');const s=await getDocFromServer(instRef(i));check();if(!s.exists()||s.data().status!=='aprovado')throw Error('Instituição não está aprovada.');const inst=s.data(),l=lockKey(i,inst.resetLock),rec=await getDocFromServer(logRef(i,l.operationId));check();if(!rec.exists())throw Error('Trava sem registro de operação. Não prossiga; procure suporte.');const record=rec.data();if(record.ownerUid!==uid||record.institutionId!==i||record.operationId!==l.operationId||record.mode!==l.mode||record.status!==l.phase)throw Error('Registro de auditoria inconsistente.');return {scope:makeScope(i,inst,l),record};}
 async function begin(i,mode,expectedName){check();if(!safeId(i)||!['partial','complete'].includes(mode))throw Error('Seleção inválida.');const operationId='reset_'+crypto.randomUUID().replaceAll('-','');
  await runTransaction(db,async tx=>{check();const snap=await tx.get(instRef(i));if(!snap.exists())throw Error('Instituição não encontrada.');const inst=snap.data();if(inst.status!=='aprovado'||inst.name!==expectedName)throw Error('Cadastro institucional alterado. Atualize a lista.');if(inst.resetLock)throw Error('Já existe uma reinicialização nesta instituição.');
   const l={operationId,ownerUid:uid,mode,phase:'preview'};
   tx.update(instRef(i),{resetLock:l});tx.set(logRef(i,operationId),{institutionId:i,institutionName:inst.name,operationId,ownerUid:uid,mode,status:'preview',startedAt:serverTimestamp()});
  });return status(i);
 }
 const sameScope=(a,b)=>['projectId','institutionId','institutionName','managerUid','ownerUid','mode','operationId'].every(k=>a[k]===b[k]);
 async function ensure(scope,phase=scope.phase){const a=await status(scope.institutionId);if(!sameScope(a.scope,scope)||a.scope.phase!==phase)throw Error('A operação ou a instituição foi alterada.');return a;}
 const urlRoot='https://firestore.googleapis.com/v1/'+baseName(projectId).slice(0,-1);
 const pathUrl=parts=>urlRoot+(parts.length?'/'+parts.map(encodeURIComponent).join('/'):'');
 async function request(url,{method='GET',body,missing=false,label='consulta'}={}){
  check();if(url!==urlRoot&&!url.startsWith(urlRoot+'/')&&!url.startsWith(urlRoot+':'))throw Error('Endpoint inválido.');
  const token=await auth.currentUser.getIdToken();check();
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000);
  try{const r=await fetcher(url,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:ctrl.signal,cache:'no-store',credentials:'omit',redirect:'error'});check();
   if(r.status===404&&missing)return null;if(!r.ok){const err=await r.json().catch(()=>null);throw Error('Firestore '+r.status+' ['+label+']: '+(err?.error?.message||r.statusText||'falha na consulta')+(r.status===403?' — consulta recusada; não prossiga até revisar as permissões.':''));}
   return await r.json();
  }finally{clearTimeout(timer);}
 }
 // Standard scoped RunQuery, rather than ListDocuments(showMissing), which
 // was refused for the authenticated browser in production. Query nested
 // collection IDs at the institution root, not just existing parent docs;
 // this retains orphan descendants even when intermediate docs are absent.
 function collectionPlan(node,depth=0,plan=new Map()){
  for(const [id,child] of Object.entries(node)){
   plan.set(id,Boolean(plan.get(id))||depth>0);
   collectionPlan(child,depth+1,plan);
  }
  return plan;
 }
 async function queryDocuments(parent,c,{recursive=false,filter=null}={}){
  const label=(parent.length?parent[0]+' / ':'')+c+(recursive?' (descendentes)':'')+(filter?' (filtro '+filter.field+')':'');
  const structuredQuery={from:[{collectionId:c,allDescendants:recursive}],limit:MAX_DOCUMENTS+1,
   ...(filter?{where:{fieldFilter:{field:{fieldPath:filter.field},op:'EQUAL',value:{stringValue:filter.value}}}}:{})};
  const rows=await request(pathUrl(parent)+':runQuery',{method:'POST',body:{structuredQuery},label});
  if(!Array.isArray(rows)||!rows.length||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||r.error||r.skippedResults||(!r.document&&typeof r.readTime!=='string'&&r.done!==true)))throw Error('Resposta incompleta do Firestore: '+label);
  const docs=rows.filter(r=>r.document).map(r=>r.document);
  if(!docs.length&&!rows.some(r=>typeof r.readTime==='string'))throw Error('Consulta vazia sem confirmação de leitura: '+label);
  if(docs.length>MAX_DOCUMENTS)throw Error('Limite de segurança de documentos excedido: '+label);
  const seen=new Set();
  for(const d of docs){
   const p=segments(d,projectId);
   if(!actual(d)||p.length<parent.length+2||parent.some((v,k)=>p[k]!==v)||p.at(-2)!==c||
      (!recursive&&p.length!==parent.length+2)||(filter&&field(d,filter.field)!==filter.value)||seen.has(d.name))
    throw Error('Consulta retornou documento fora do escopo: '+label);
   seen.add(d.name);
  }
  return docs;
 }
 async function exact(parts){const d=await request(pathUrl(parts),{missing:true,label:parts[0]+' (documento raiz)'});if(!d)return null;const p=segments(d,projectId);if(p.join('/')!==parts.join('/')||!actual(d))throw Error('Resposta de documento inválida.');return d;}
 async function flat(c,f,value){return queryDocuments([],c,{filter:{field:f,value}});}
 async function inventory(scope,onProgress=()=>{},cancelled=()=>false){
  await ensure(scope);const docs=[],seen=new Set(),invites=new Set();let estimatedBytes=0,visited=0;const i=scope.institutionId;
  const guard=()=>{check();if(cancelled())throw Error('Consulta pausada. A instituição permanece em manutenção.');};
  const add=d=>{if(!d||!actual(d))return;if(!allowedDocument(d,scope,invites))return;if(seen.has(d.name))throw Error('Documento duplicado no inventário.');seen.add(d.name);docs.push(d);estimatedBytes+=JSON.stringify(d).length*2;if(docs.length>MAX_DOCUMENTS||estimatedBytes>MAX_BACKUP_BYTES)throw Error('Limite de segurança: divida a operação com suporte técnico (10.000 documentos / 64 MB).');};
  // Only query the known tree beneath this unique institution. Recursive
  // queries do not depend on parent existence, and every returned document
  // must still match the versioned path allowlist. No denied query is skipped.
  for(const [root,node] of Object.entries(roots)){
   guard();const d=await exact([root,i]);if(d)add(d);
   for(const [c,recursive] of collectionPlan(node)){
    guard();
    const list=await queryDocuments([root,i],c,{recursive});
    guard();
    for(const entry of list){
     if(!pathAllowed(segments(entry,projectId),scope))throw Error('Caminho inesperado em '+root+' / '+c+' — operação interrompida.');
     add(entry);
    }
    onProgress(docs.length,++visited);
   }
  }
  const tables=[...flatPartial,...(scope.mode==='complete'?flatFull:[])];
  for(const c of tables){guard();const items=await flat(c,'institutionId',i);if(c==='institution_invitations')for(const d of items)invites.add(segments(d,projectId)[1]);for(const d of items)add(d);onProgress(docs.length,++visited);}
  if(scope.mode==='complete'){
   const d=await exact(['institution_branding',i]);if(d)add(d);
   const ids=[...invites];for(let j=0;j<ids.length;j+=6){guard();const groups=await Promise.all(ids.slice(j,j+6).map(e=>flat('mail','invitationId',e)));for(const group of groups)for(const d of group)add(d);visited+=groups.length;onProgress(docs.length,visited);}
  }
  guard();await ensure(scope);return docs;
 }
 async function cancel(scope){check();await ensure(scope,'preview');await runTransaction(db,async tx=>{check();const s=await tx.get(instRef(scope.institutionId)),a=await tx.get(logRef(scope.institutionId,scope.operationId));const l=lockKey(scope.institutionId,s.data()?.resetLock);if(l.operationId!==scope.operationId||l.phase!=='preview'||a.data()?.status!=='preview')throw Error('Não é possível cancelar após autorizar as exclusões.');tx.update(logRef(scope.institutionId,scope.operationId),{status:'cancelled',finishedAt:serverTimestamp()});tx.update(instRef(scope.institutionId),{resetLock:deleteField()});});}
 async function confirm(scope,b,hash,onProgress,cancelled){
  check();validateBackup(b,scope);if(!/^[a-f0-9]{64}$/.test(hash)||await sha256(encodeBackup(b))!==hash)throw Error('Hash do backup incompatível.');
  const current=await inventory(scope,onProgress,cancelled);remaining(b.documents,current);if(current.length!==b.documents.length)throw Error('Inventário mudou após a prévia. Cancele e gere novo backup.');
  if(cancelled?.())throw Error('Operação pausada antes da autorização.');
  await runTransaction(db,async tx=>{check();const st=await tx.get(instRef(scope.institutionId)),a=await tx.get(logRef(scope.institutionId,scope.operationId)),l=lockKey(scope.institutionId,st.data()?.resetLock);if(l.operationId!==scope.operationId||l.phase!=='preview'||a.data()?.status!=='preview')throw Error('A operação não está mais em prévia.');
   tx.update(logRef(scope.institutionId,scope.operationId),{status:'deleting',backupHash:hash,total:b.documents.length,counts:count(b.documents,scope),confirmedAt:serverTimestamp(),deletedCount:0});tx.update(instRef(scope.institutionId),{resetLock:{...l,phase:'deleting'}});
  });return status(scope.institutionId);
 }
 async function progress(scope,n){
  check();await runTransaction(db,async tx=>{check();const a=await tx.get(logRef(scope.institutionId,scope.operationId));if(!a.exists()||a.data().status!=='deleting')throw Error('Operação não está em execução.');const r=a.data();if(n<r.deletedCount||n>r.total)throw Error('Progresso inconsistente com o backup.');if(n>r.deletedCount)tx.update(logRef(scope.institutionId,scope.operationId),{deletedCount:n,lastProgressAt:serverTimestamp()});});
 }
 async function finish(scope,total){check();await runTransaction(db,async tx=>{check();const s=await tx.get(instRef(scope.institutionId)),a=await tx.get(logRef(scope.institutionId,scope.operationId));const l=lockKey(scope.institutionId,s.data()?.resetLock),r=a.data();if(l.operationId!==scope.operationId||l.phase!=='deleting'||r?.status!=='deleting'||r.total!==total)throw Error('Operação alterada.');tx.update(logRef(scope.institutionId,scope.operationId),{status:'completed',deletedCount:total,finishedAt:serverTimestamp()});tx.update(instRef(scope.institutionId),{resetLock:deleteField()});});}
 async function execute(scope,b,hash,{onProgress=()=>{},onInventory=()=>{},cancelled=()=>false}={}){
  check();validateBackup(b,scope);const {record}=await ensure(scope,'deleting');if(record.backupHash!==hash||record.total!==b.documents.length||await sha256(encodeBackup(b))!==hash)throw Error('Use o backup original conferido antes da autorização.');
  const now=remaining(b.documents,await inventory(scope,onInventory,cancelled));let done=b.documents.length-now.length;
  if(done<record.deletedCount)throw Error('O número de documentos restantes contradiz o histórico.');await progress(scope,done);onProgress(done,b.documents.length);
  const batches=deletionBatches(now,scope);
  for(const [batchIndex,batch] of batches.entries()){
   check();if(cancelled())return {paused:true,deleted:done,total:b.documents.length};
   // Precondition prevents deleting a document changed after the preview; each
   // commit is atomic. No automatic retry of an uncertain commit.
   await request(urlRoot+':commit',{method:'POST',label:'exclusão em lote',body:{writes:batch.map(d=>({delete:d.name,currentDocument:{updateTime:d.updateTime}}))}});done+=batch.length;
   onProgress(done,b.documents.length);if((batchIndex+1)%10===0||batchIndex===batches.length-1)await progress(scope,done);
  }
  check();if(cancelled())return {paused:true,deleted:done,total:b.documents.length};
  const left=await inventory(scope,onInventory,cancelled);if(left.length)throw Error('Ainda existem '+left.length+' documentos. Não foi liberada a instituição. Reabra a operação para revisar.');
  await finish(scope,b.documents.length);return {paused:false,deleted:done,total:b.documents.length};
 }
 return Object.freeze({institutions,history,status,begin,inventory,cancel,confirm,execute});
}
