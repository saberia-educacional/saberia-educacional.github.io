// Versioned inventory of all currently installed SABERIA namespaces.
export const VERSION='1.0',MAX_DOCUMENTS=10000,MAX_BACKUP_BYTES=64*1024*1024;
export const labels={horarios:'Saberia Horários',avalia:'Avalia+',conselho:'Conselho de Classe',professor:'Professor Digital',estudantes:'Registro Acadêmico e cadastros de estudantes',vinculos:'Vínculos e índices de acesso',convites:'Convites institucionais',identidade:'Logo institucional',email:'Mensagens na fila dos convites'};
const leaf={};
const rev={revisions:leaf};
const meeting={revisions:leaf,members:rev,students:rev,feedback:rev,academics:rev,cases:rev,motions:{...rev,votes:leaf},decisions:rev,documents:{...rev,confirmations:leaf},actions:rev};
export const roots={
 institution_schedules:leaf,
 institution_schedule_publications:leaf,
 institution_schedule_periods:{periods:{academic_links:leaf,guardian_links:{students:leaf},sharing:leaf,calendar_dates:leaf,daily_changes:{audit:leaf},draft:leaf,draft_activity:leaf,revisions:leaf,student_roster:leaf}},
 institution_students:{students:leaf,accounts:leaf},
 avalia_institutions:{teacher_proofs:{checks:leaf},evaluations:leaf,questions:leaf,exams:{locks:leaf,card_assignments:leaf,corrections:rev,interventions:leaf},roster_grants:{periods:{classes:leaf}},student_codes:leaf,student_code_index:leaf},
 conselho_institutions:{settings:rev,types:rev,periods:rev,roles:rev,criteria:rev,templates:rev,meetings:meeting},
 registro_academico:{roles:leaf,catalog:rev,targets:{grants:leaf,records:rev},portals:{periods:{enrollment:leaf,items:leaf}}},
 professor_digital:{owners:{entries:rev,roster_grants:{classes:leaf}},shared:leaf}
};
const categories={registro_academico:'estudantes',institution_schedules:'horarios',institution_schedule_publications:'horarios',institution_schedule_periods:'horarios',institution_students:'estudantes',avalia_institutions:'avalia',conselho_institutions:'conselho',professor_digital:'professor',schedule_change_requests:'horarios',schedule_shared_views:'horarios',institution_branding:'identidade',institution_memberships:'vinculos',institution_schedule_access:'vinculos',institution_invitations:'convites',mail:'email'};
export const flatPartial=['schedule_change_requests','schedule_shared_views'];
export const flatFull=['institution_memberships','institution_schedule_access','institution_invitations'];
export const safeId=v=>typeof v==='string'&&v.length>0&&v.length<=1500&&!v.includes('/')&&v!=='.'&&v!=='..';
export const safeOperation=v=>typeof v==='string'&&/^reset_[a-f0-9]{32}$/.test(v);
export const field=(d,k)=>d?.fields?.[k]?.stringValue;
export const baseName=project=>'projects/'+project+'/databases/(default)/documents/';
export function segments(d,project){
 const prefix=baseName(project);
 if(typeof d?.name!=='string'||!d.name.startsWith(prefix))throw Error('Documento de outro projeto ou formato inválido.');
 const p=d.name.slice(prefix.length).split('/');
 if(p.length%2!==0||!p.every(safeId))throw Error('Caminho Firestore inválido.');
 return p;
}
export function actual(d){return !!d?.updateTime&&typeof d.updateTime==='string'&&typeof d.createTime==='string'&&d.fields!==null;}
export function pathAllowed(p,scope){
 const root=p[0];if(Object.hasOwn(roots,root)){
  if(p[1]!==scope.institutionId)return false;
  let node=roots[root];for(let k=2;k<p.length;k+=2){if(!Object.hasOwn(node,p[k]))return false;node=node[p[k]];}return true;
 }
 if(p.length!==2)return false;
 if(flatPartial.includes(root))return true;
 return scope.mode==='complete'&&(flatFull.includes(root)||root==='mail'||root==='institution_branding'&&p[1]===scope.institutionId);
}
export function allowedDocument(d,scope,inviteIds){
 const p=segments(d,scope.projectId),root=p[0];
 if(!actual(d)||!pathAllowed(p,scope))throw Error('Documento fora do escopo autorizado: '+p.join('/'));
 if(Object.hasOwn(roots,root)||root==='institution_branding')return true;
 if(root==='mail'){if(!inviteIds.has(field(d,'invitationId')))throw Error('Mensagem sem convite da instituição.');return true;}
 if(field(d,'institutionId')!==scope.institutionId)throw Error('Documento de outra instituição: '+p.join('/'));
 if(['institution_memberships','institution_schedule_access'].includes(root)&&field(d,'userId')===scope.managerUid) return false;
 return true;
}
export function categorize(d,scope){return categories[segments(d,scope.projectId)[0]];}
export function count(docs,scope){const result=Object.fromEntries(Object.keys(labels).map(k=>[k,0]));for(const d of docs)result[categorize(d,scope)]++;return result;}
const compareName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
export function backup(scope,docs){
 if(docs.length>MAX_DOCUMENTS)throw Error('Limite de segurança: 10.000 documentos.');
 return {format:'SABERIA-INSTITUTION-RESET',version:VERSION,projectId:scope.projectId,institutionId:scope.institutionId,institutionName:scope.institutionName,managerUid:scope.managerUid,mode:scope.mode,operationId:scope.operationId,createdAt:new Date().toISOString(),counts:count(docs,scope),documents:[...docs].sort(compareName)};
}
export function validateBackup(b,scope){
 if(b?.format!=='SABERIA-INSTITUTION-RESET'||b.version!==VERSION||!['projectId','institutionId','institutionName','managerUid','mode','operationId'].every(k=>b[k]===scope[k])||!Array.isArray(b.documents)||b.documents.length>MAX_DOCUMENTS)throw Error('O arquivo não corresponde a esta operação, projeto e instituição.');
 const seen=new Set(),inviteIds=new Set(b.documents.filter(d=>segments(d,scope.projectId)[0]==='institution_invitations'&&field(d,'institutionId')===scope.institutionId).map(d=>segments(d,scope.projectId)[1]));
 for(const d of b.documents){if(!allowedDocument(d,scope,inviteIds)||seen.has(d.name))throw Error('Backup contém documento protegido ou repetido.');seen.add(d.name);}
 const counts=count(b.documents,scope);if(!b.counts||Object.keys(b.counts).length!==Object.keys(counts).length||Object.entries(counts).some(([k,v])=>b.counts[k]!==v))throw Error('Contagem do backup inválida.');
 return b;
}
export function remaining(backupDocs,currentDocs){
 const original=new Map(backupDocs.map(d=>[d.name,d]));
 for(const d of currentDocs){const old=original.get(d.name);if(!old||old.updateTime!==d.updateTime)throw Error('Inventário alterado após o backup. Exclusão interrompida; não remova a trava até revisar.');}
 return currentDocs;
}
function rank(d,scope){
 const p=segments(d,scope.projectId);
 if(p[0]==='mail')return 0;
 if(p[0]==='schedule_shared_views')return 1;
 if(p[0]==='institution_invitations')return 4;
 if(p[0]==='institution_memberships'||p[0]==='institution_schedule_access'||p[0]==='institution_branding')return 5;
 return 2;
}
export function deletionBatches(docs,scope){
 const sorted=[...docs].sort((a,b)=>rank(a,scope)-rank(b,scope)||segments(b,scope.projectId).length-segments(a,scope.projectId).length||compareName(a,b)),batches=[];
 // Separate stages and descendant depths. An interrupted run can find any
 // remaining child without relying on a parent that has already been removed.
 let batch=[],stage='';
 for(const d of sorted){const p=segments(d,scope.projectId),key=rank(d,scope)+':'+p.length,cap=4;if(batch.length&&(key!==stage||batch.length>=cap)){batches.push(batch);batch=[];}stage=key;batch.push(d);}
 if(batch.length)batches.push(batch);return batches;
}
export const confirmation=scope=>'REINICIAR '+scope.institutionId;
export async function sha256(bytes){
 const bytesOut=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(bytesOut),b=>b.toString(16).padStart(2,'0')).join('');
}
export const encodeBackup=b=>new TextEncoder().encode(JSON.stringify(b));
export function decodeBackup(bytes,scope){if(bytes.byteLength>MAX_BACKUP_BYTES)throw Error('Backup excede 64 MB.');return validateBackup(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),scope);}
