// Conselho V8 — configuração institucional e fluxo de reuniões.
import {createFlowApi} from "./flow-bridge.js?v=8.0";
import {KINDS,CATALOGS,validateKind,normalize,readRecord,validId} from './model.js?v=8.0';
export function createConselho({auth,db,sdk,approvedSession,preferredInstitution,preferredMode=()=>"gestor",back,logout}){
 const {doc,collection,query,where,getDocFromServer,getDocsFromServer,serverTimestamp,runTransaction,onSnapshot,orderBy,limit}=sdk;
 let frame=null,uid=null,stopWatch=null;
 const userRef=u=>doc(db,'users',u),instRef=i=>doc(db,'institutions',i),scopeRef=u=>doc(db,'institution_manager_scopes',u),memRef=(i,u)=>doc(db,'institution_memberships',i+'_'+u);
 const col=(i,k)=>collection(db,'conselho_institutions',i,k);
 const ref=(i,k,id)=>doc(db,'conselho_institutions',i,k,id);
 const revCol=(i,k,id)=>collection(db,'conselho_institutions',i,k,id,'revisions');
 const revision=(i,k,id,v)=>doc(db,'conselho_institutions',i,k,id,'revisions',String(v));
 const isStaff=m=>m?.status==='ativo'&&['professor','profissional'].includes(m.memberRole);
 const isMember=m=>m?.status==='ativo'&&['professor','profissional','estudante','responsavel'].includes(m.memberRole);
 function close(){if(stopWatch)stopWatch();stopWatch=null;frame=null;uid=null;document.getElementById('conselho-host')?.remove();}
 function open(){
  if(!approvedSession())return false;
  if(frame&&uid===auth.currentUser.uid)return true;
  close();uid=auth.currentUser.uid;
  const host=document.createElement('div');host.id='conselho-host';
  frame=document.createElement('iframe');frame.title='SABERIA Conselho de Classe';frame.src='./conselho/?integrado=8.5';
  host.append(frame);document.body.append(host);return true;
 }
 function connect(requester){
  if(!frame||requester!==frame.contentWindow||uid!==auth.currentUser?.uid||!approvedSession())return null;
  const f=frame,u=uid;
  const assert=()=>{if(frame!==f||requester!==f.contentWindow||auth.currentUser?.uid!==u||!approvedSession())throw Error('Sessão SABERIA encerrada.');};
  const get=async r=>{assert();const s=await getDocFromServer(r);assert();return s.exists()?s.data():null;};
  const list=async r=>{assert();const s=await getDocsFromServer(r);assert();return s.docs.map(d=>({id:d.id,raw:d.data()}));};
  async function profile(){const p=await get(userRef(u));if(p?.status!=='aprovado')throw Error('Conta não aprovada.');return p;}
  async function context(i){
   if(!validId(i))throw Error('Instituição inválida.');
   const p=await profile(),role=p.role;
   if(role==='admin_geral'){const inst=await get(instRef(i));if(inst?.status!=='aprovado')throw Error('Instituição não autorizada.');return {id:i,name:inst.name,mode:'admin',role};}
   const scope=await get(scopeRef(u));
   if(scope?.institutionId===i&&scope.managerUserId===u&&preferredMode(i)!=='professor'){
    const inst=await get(instRef(i));
    if(inst?.status==='aprovado'&&!inst.resetLock&&inst.managerUserId===u)return {id:i,name:inst.name,mode:'manager',role};
    throw Error('Designação institucional não autorizada.');
   }
   const m=await get(memRef(i,u));
   if(!isMember(m)||m.institutionId!==i||m.userId!==u||(preferredMode(i)==='professor'&&m.memberRole!=='professor'))throw Error('Acesso institucional não autorizado.');
   // Leitura autorizada da configuração verifica também instituição aprovada.
   // Não cria índice de Horários nem amplia a leitura de institutions/.
   if(isStaff(m))await get(ref(i,'settings','general'));
   else await list(query(collection(db,'conselho_institutions',i,'meetings'),where('data.memberUids','array-contains',u)));
   return {id:i,name:m.institutionName||'Instituição vinculada',mode:isStaff(m)?'reader':'representative',role,memberRole:m.memberRole};
  }
  async function choices(){
   const p=await profile(),out=[];
   const include=async id=>{if(out.some(x=>x.id===id)||!validId(id))return;try{out.push(await context(id));}catch(e){assert();if(e?.code&&e.code!=='permission-denied')throw e;}};
   if(p.role==='admin_geral'){
    for(const {id,raw} of await list(query(collection(db,'institutions'),where('status','==','aprovado'))))if(validId(id))out.push({id,name:raw.name,mode:'admin',role:p.role});
   }else{
    const scope=await get(scopeRef(u));if(scope?.managerUserId===u)await include(scope.institutionId);
    for(const {raw:m} of await list(query(collection(db,'institution_memberships'),where('userId','==',u),where('status','==','ativo'))))if(isMember(m)&&m.userId===u)await include(m.institutionId);
   }
   const preferred=preferredInstitution();
   return {uid:u,userName:p.name||auth.currentUser.displayName||'Usuário',items:out.sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred)||a.name.localeCompare(b.name,'pt-BR'))};
  }
  async function load(i){
   const c=await context(i);
   try{const b=await get(doc(db,'institution_branding',i));const logo=b?.logoDataUrl;c.logo=typeof logo==='string'&&logo.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)?logo:'';}catch(e){assert();c.logo='';}
   if(c.mode==='representative')return {context:c,records:{settings:[],types:[],periods:[],roles:[],criteria:[],templates:[]}};
   const [general,...catalogs]=await Promise.all([get(ref(i,'settings','general')),...CATALOGS.map(k=>list(col(i,k)))]);
   const records={settings:general?[readRecord('settings','general',general,i)]:[]};
   CATALOGS.forEach((k,j)=>records[k]=catalogs[j].map(({id,raw})=>readRecord(k,id,raw,i)));
   assert();return {context:c,records};
  }
  async function save(i,k,id,expectedVersion,input){
   assert();validateKind(k,id);
   if(!Number.isInteger(expectedVersion)||expectedVersion<0||expectedVersion>=999999999)throw Error('Versão inválida.');
   const c=await context(i);if(!['admin','manager'].includes(c.mode))throw Error('Somente gestores autorizados podem configurar.');
   const data=normalize(k,input),r=ref(i,k,id);
   const version=expectedVersion+1;
   await runTransaction(db,async tx=>{
    assert();const s=await tx.get(r);assert();
    const old=s.exists()?readRecord(k,id,s.data(),i):null;
    if((old?.version||0)!==expectedVersion)throw Error('Registro atualizado em outra sessão. Atualize a lista antes de tentar novamente.');
    const now=serverTimestamp();
    const d={institutionId:i,kind:k,entryId:id,data,version,revisionKey:String(version),
      createdBy:old?old.createdBy:u,createdAt:old?old.createdAt:now,updatedBy:u,updatedAt:now};
    tx.set(r,d);tx.set(revision(i,k,id,version),d);
   });
   assert();return {id,version};
  }
  async function history(i,k,id){
   validateKind(k,id);const c=await context(i);if(!['admin','manager'].includes(c.mode))throw Error('Histórico restrito à gestão.');
   const rows=await list(query(revCol(i,k,id),orderBy('version','desc'),limit(50)));
   return rows.map(({id:rev,raw})=>{if(String(raw.version)!==rev)throw Error('Revisão incompatível.');return readRecord(k,id,raw,i)});
  }
  function watch(c,onLost){
   assert();if(stopWatch)stopWatch();
   let closed=false;const stops=[];
   const stop=()=>{if(closed)return;closed=true;for(const s of stops)s();if(stopWatch===stop)stopWatch=null;};
   stopWatch=stop;
   const lose=()=>{if(!closed){stop();onLost();}};
   const add=(r,valid)=>{
    const unsub=onSnapshot(r,{includeMetadataChanges:true},s=>{
     if(closed||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
     try{assert();if(!valid(s.exists()?s.data():null))lose();}catch{lose();}
    },e=>{if(e.code==='permission-denied'||e.code==='unauthenticated')lose();});
    if(closed)unsub();else stops.push(unsub);
   };
   add(userRef(u),p=>p?.status==='aprovado'&&p.role===c.role);
   if(['reader','representative'].includes(c.mode)){
    add(memRef(c.id,u),m=>isMember(m)&&m.userId===u&&m.institutionId===c.id&&m.memberRole===c.memberRole);
    if(c.mode==='reader')add(ref(c.id,'settings','general'),()=>true);
   }else{
    add(instRef(c.id),i=>i?.status==='aprovado'&&(c.mode!=='manager'||i.managerUserId===u));
    if(c.mode==='manager')add(scopeRef(u),s=>s?.institutionId===c.id&&s.managerUserId===u);
   }
   return stop;
  }
  const flow=createFlowApi({auth,db,sdk,u,assert,get,list,context,loadConfig:load});
  return Object.freeze({choices,load,save,history,watch,flow,back:()=>{assert();close();back();},logout:async()=>{assert();close();await logout();}});
 }
 return Object.freeze({open,close,connect});
}
