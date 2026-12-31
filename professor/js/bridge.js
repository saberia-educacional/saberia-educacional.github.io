import {id,newId,normalize,readEntry,contextFrom,safeLogo,assist} from './model.js?v=1.0';
import {proofCatalog,analyzeBundles,summarize as assessmentSummary} from '../../avalia/js/analytics-model.js?v=5.4';
export function createProfessor({auth,db,sdk,approvedSession,preferredInstitution,preferredMode=()=>"gestor",back,logout,openModule}){
 const {doc,collection,query,where,orderBy,limit,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,setDoc,updateDoc,onSnapshot}=sdk;
 let host=null,frame=null,uid=null,stopWatch=null;
 function close(){if(stopWatch)stopWatch();stopWatch=null;host?.remove();host=null;frame=null;uid=null;}
 function open(){if(!approvedSession())return false;if(frame&&uid===auth.currentUser.uid)return true;close();uid=auth.currentUser.uid;host=document.createElement('div');host.id='professor-host';frame=document.createElement('iframe');frame.title='SABERIA — Professor Digital';frame.src='./professor/?integrado=1.1';host.append(frame);document.body.append(host);return true;}
 function connect(requester){
  if(!frame||requester!==frame.contentWindow||uid!==auth.currentUser?.uid||!approvedSession())return null;
  const f=frame,u=uid,indexed=new Set(),assert=()=>{if(frame!==f||requester!==f.contentWindow||auth.currentUser?.uid!==u||!approvedSession())throw Error('Sessão do SABERIA encerrada.');};
  const ref=(...x)=>doc(db,...x),col=(...x)=>collection(db,...x);
  const get=async r=>{assert();const s=await getDocFromServer(r);assert();return s.exists()?s.data():null};
  const list=async r=>{assert();const s=await getDocsFromServer(r);assert();return s.docs.map(x=>({id:x.id,raw:x.data()}))};
  const usr=()=>ref('users',u),institution=i=>ref('institutions',i),scope=()=>ref('institution_manager_scopes',u),member=i=>ref('institution_memberships',i+'_'+u);
  const root=i=>['professor_digital',i,'owners',u],entry=(i,e)=>ref(...root(i),'entries',e),entries=i=>col(...root(i),'entries'),revision=(i,e,v)=>ref(...root(i),'entries',e,'revisions',String(v)),grant=(i,p,c)=>ref(...root(i),'roster_grants',p,'classes',c);
  const pRoot=(i,p)=>['institution_schedule_periods',i,'periods',p],period=(i,p)=>ref(...pRoot(i,p)),link=(i,p)=>ref(...pRoot(i,p),'academic_links',u),published=(i,p,r)=>ref(...pRoot(i,p),'revisions',r);
  const shared=i=>col('professor_digital',i,'shared'),share=(i,e)=>ref('professor_digital',i,'shared',u+'_'+e);
  const valid=(...a)=>{if(a.some(x=>!id(x)))throw Error('Identificador inválido.');};
  async function profile(){const p=await get(usr());if(p?.status!=='aprovado')throw Error('Conta não aprovada.');return p;}
  const staff=m=>m?.status==='ativo'&&['professor','profissional'].includes(m.memberRole)&&m.userId===u;
  async function context(i){valid(i);const p=await profile(),identity=p.name||auth.currentUser.displayName||u;
   if(p.role==='admin_geral'){const inst=await get(institution(i));if(inst?.status!=='aprovado')throw Error('Instituição não autorizada.');return {id:i,name:inst.name,mode:'admin',role:p.role,userName:identity};}
   const s=await get(scope());if(s?.institutionId===i&&s.managerUserId===u&&preferredMode(i)!=='professor'){const inst=await get(institution(i));if(inst?.status!=='aprovado'||inst.resetLock||inst.managerUserId!==u)throw Error('Designação institucional não autorizada.');return {id:i,name:inst.name,mode:'manager',role:p.role,userName:identity};}
   const m=await get(member(i));if(!staff(m)||m.institutionId!==i||(preferredMode(i)==='professor'&&m.memberRole!=='professor'))throw Error('Professor Digital restrito a docentes, profissionais e gestores autorizados.');
   if(m.memberRole==='professor'&&!indexed.has(i)){
    await setDoc(ref('institution_schedule_access',i+'_'+u),{institutionId:i,userId:u,membershipId:i+'_'+u,memberRole:'professor',status:'ativo',updatedAt:serverTimestamp()},{merge:true});assert();indexed.add(i);
   }
   if(m.memberRole==='professor'){const inst=await get(institution(i));if(inst?.status!=='aprovado'||inst.resetLock)throw Error('Instituição indisponível.');}
   return {id:i,name:m.institutionName||'Instituição vinculada',mode:'staff',memberRole:m.memberRole,role:p.role,userName:identity};
  }
  async function choices(){const p=await profile(),items=[];
   if(p.role==='admin_geral'){for(const {id:i,raw} of await list(query(col('institutions'),where('status','==','aprovado'))))if(id(i))items.push({id:i,name:raw.name,mode:'admin'});}
   else{const s=await get(scope());if(s?.managerUserId===u&&id(s.institutionId)){try{items.push(await context(s.institutionId));}catch{}}
    for(const {raw:m} of await list(query(col('institution_memberships'),where('userId','==',u),where('status','==','ativo')))){if(staff(m)&&id(m.institutionId)&&!items.some(x=>x.id===m.institutionId))items.push({id:m.institutionId,name:m.institutionName||'Instituição vinculada',mode:'staff'});}}
   const preferred=preferredInstitution();return {uid:u,userName:p.name||auth.currentUser.displayName||u,items:items.sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred)||a.name.localeCompare(b.name,'pt-BR'))};
  }
  async function branding(i){await context(i);try{return safeLogo((await get(ref('institution_branding',i)))?.logoDataUrl);}catch{return '';}}
  async function loadEntries(i){await context(i);const rows=await list(query(entries(i),orderBy('updatedAt','desc'),limit(400)));return rows.map(({id:e,raw})=>readEntry(raw,i,u,e));}
  async function sharedList(i){await context(i);return (await list(query(shared(i),where('active','==',true),limit(200)))).map(({id,raw})=>({id,...raw}));}
  async function load(i){const c=await context(i),[rows,logo]=await Promise.all([loadEntries(i),branding(i)]);return {context:c,rows,logo};}
  async function save(i,k,e,v,d){await context(i);valid(e);const data=normalize(k,d);if(!Number.isInteger(v)||v<0||v>=999999999)throw Error('Versão inválida.');
   await runTransaction(db,async tx=>{assert();const s=await tx.get(entry(i,e)),old=s.exists()?readEntry(s.data(),i,u,e):null;if((old?.version||0)!==v||old&&old.kind!==k)throw Error('Registro alterado em outra sessão. Atualize antes de salvar.');const now=serverTimestamp(),n=v+1,raw={institutionId:i,ownerUid:u,entryId:e,kind:k,data,version:n,revisionKey:String(n),createdAt:old?.createdAt||now,createdBy:u,updatedAt:now,updatedBy:u};tx.set(entry(i,e),raw);tx.set(revision(i,e,n),raw);});assert();return e;
  }
  async function history(i,e){await context(i);valid(e);return (await list(query(col(...root(i),'entries',e,'revisions'),orderBy('version','desc'),limit(30)))).map(({raw})=>readEntry(raw,i,u,e));}
  async function publish(i,e){const c=await context(i);valid(e);const r=readEntry(await get(entry(i,e)),i,u,e),d=r.data;if(r.kind!=='material'||d.status==='archived')throw Error('Somente materiais ativos podem ser compartilhados.');const p=await profile();const author=typeof p.name==='string'?p.name:u;
   await setDoc(share(i,e),{institutionId:i,ownerUid:u,entryId:e,author,title:d.title,subject:d.subject,category:d.subtype,content:d.content,url:d.url,tags:d.tags,active:true,updatedAt:serverTimestamp(),updatedBy:u});assert();}
  async function unpublish(i,e){await context(i);valid(e);await updateDoc(share(i,e),{active:false,updatedAt:serverTimestamp(),updatedBy:u});assert();}
  async function withdraw(i,e){await context(i);valid(e);const listOf=await list(query(shared(i),where('ownerUid','==',u),where('entryId','==',e),where('active','==',true),limit(1)));if(listOf.some(x=>x.id===u+'_'+e))await unpublish(i,e);}
  async function schedule(i){const c=await context(i);const manager=c.mode!=='staff';if(!manager&&c.memberRole!=='professor')return {periods:[],targets:[],lessons:[],warnings:['A grade pessoal é vinculada ao perfil docente no Horários. Use planejamento manual.']};
   const all=await list(query(col('institution_schedule_periods',i,'periods'),where('publicationStatus','==','publicado'),limit(30)));
   const current=all.sort((a,b)=>String(b.raw.startDate||'').localeCompare(String(a.raw.startDate||''))).slice(0,12),out={periods:[],targets:[],lessons:[],warnings:[]};
   for(const {id:p,raw:m} of current){if(!id(p)||!id(m.revisionId))continue;try{const a=manager?null:await get(link(i,p));if(!manager&&(!a||a.userId!==u||a.membershipId!==i+'_'+u||a.kind!=='professor'))continue;const rev=await get(published(i,p,m.revisionId));const periodInfo={id:p,name:m.name||p,status:m.status,revisionId:m.revisionId,startDate:m.startDate||'',endDate:m.endDate||''},cat=contextFrom(periodInfo,rev,a,manager);out.periods.push(periodInfo);out.targets.push(...cat.targets);out.lessons.push(...cat.lessons);}catch(e){assert();out.warnings.push('Não foi possível carregar o período '+(m.name||p)+'. Confira o Horários.');}}
   if(!out.targets.length)out.warnings.push('Nenhuma turma publicada com vínculo docente disponível. Use os campos manuais ou verifique os vínculos no Horários.');return out;
  }
  async function roster(i,target){const c=await context(i);valid(target.periodId,target.classId);if(c.mode==='staff'&&c.memberRole!=='professor')throw Error('Consulta de estudantes restrita às turmas autorizadas.');
   const m=await get(period(i,target.periodId));if(!m||m.publicationStatus!=='publicado'||!id(m.revisionId))throw Error('Período acadêmico não publicado.');const rev=await get(published(i,target.periodId,m.revisionId)),manager=c.mode!=='staff',a=manager?null:await get(link(i,target.periodId)),cat=contextFrom({id:target.periodId,name:m.name,revisionId:m.revisionId},rev,a,manager),t=cat.targets.find(x=>x.classId===target.classId);
   if(!t)throw Error('Turma não consta da grade publicada autorizada.');
   if(!manager){await setDoc(grant(i,t.periodId,t.classId),{institutionId:i,ownerUid:u,periodId:t.periodId,classId:t.classId,teacherId:t.teacherId,revisionId:m.revisionId,lessonIndex:t.index,updatedAt:serverTimestamp()});assert();}
   const rosterRows=await list(query(col(...pRoot(i,t.periodId),'student_roster'),where('targetId','==',t.classId))),out=[],linked=new Set(),ids=new Set();
   for(const {id:e,raw:r} of rosterRows){if(!id(e)||r.targetId!==t.classId||typeof r.memberName!=='string')continue;ids.add(e);if(r.accountUid)linked.add(r.accountUid);out.push({id:e,name:r.memberName,classId:t.classId,accountUid:r.accountUid||''});}
   try{const old=await list(query(col(...pRoot(i,t.periodId),'academic_links'),where('kind','==','estudante'),where('targetId','==',t.classId)));for(const {id:e,raw:r} of old)if(id(e)&&!ids.has(e)&&!linked.has(e)&&r.kind==='estudante'&&r.targetId===t.classId){out.push({id:e,name:r.memberName||e,classId:t.classId,accountUid:e});}}catch(e){assert();}
   return out.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  }
  async function assessments(i){await context(i);const records=(await list(query(col('avalia_institutions',i,'exams'),where('createdBy','==',u),limit(100)))).map(({id,raw})=>({...raw,id}));const catalog=proofCatalog(records,u,i);const picks=catalog.items.slice(0,10),bundles=[],warnings=[];
   for(const p of picks){try{const exam=records.find(x=>x.id===p.id),path=['avalia_institutions',i,'exams',p.id],flatten=a=>a.map(({id,raw})=>({...raw,id}));const [assigned,results,lock,plans]=await Promise.all([list(col(...path,'card_assignments')),list(col(...path,'corrections')),get(ref(...path,'locks','cards')),list(col(...path,'interventions')).catch(()=>[])]);bundles.push({exam,assigned:flatten(assigned),results:flatten(results),lock,plans:flatten(plans)});}catch(e){assert();warnings.push('Não foi possível consultar '+p.title+'.');}}
   const a=analyzeBundles(bundles);return {proofCount:catalog.items.length,selected:picks.length,rows:a.rows.map(r=>({examId:r.examId,examTitle:r.examTitle,studentUid:r.studentUid,studentName:r.studentName,classId:r.classId,className:r.className,periodId:r.periodId,periodLabel:r.periodLabel,percent:r.percent,state:r.state})),summary:assessmentSummary(a.rows),plans:a.plans,warnings:[...warnings,...a.warnings],limited:catalog.items.length>10};
  }
  async function councils(i){const c=await context(i);const ms=await list(query(col('conselho_institutions',i,'meetings'),where('data.memberUids','array-contains',u),limit(30))),out=[],actions=[],warnings=[];
   for(const {id:m,raw:r} of ms){const d=r.data;if(!d||!d.memberUids?.includes(u))continue;out.push({id:m,title:d.title,date:d.date,status:d.status,scopeName:d.scopeName});if(c.mode==='staff'&&!d.privateUids?.includes(u))continue;try{const ar=await list(query(col('conselho_institutions',i,'meetings',m,'actions'),where('data.ownerUid','==',u),limit(50)));for(const {id:e,raw:a} of ar){if(a.data?.ownerUid!==u)continue;const x=a.data;actions.push({id:e,meetingId:m,meetingTitle:d.title,title:x.title,goal:x.goal,activity:x.activity,deadline:x.deadline,status:x.status,indicator:x.indicator});}}catch(e){assert();warnings.push('Encaminhamentos não disponíveis em '+d.title+'.');}}return {meetings:out,actions,warnings};
  }
  function watch(c,onLost){assert();if(stopWatch)stopWatch();let stopped=false,stops=[];const stop=()=>{if(stopped)return;stopped=true;for(const fn of stops)fn();if(stopWatch===stop)stopWatch=null};const lost=()=>{if(!stopped){stop();onLost();}};
   const w=(r,ok,optional=false)=>{const fn=onSnapshot(r,{includeMetadataChanges:true},s=>{if(stopped||s.metadata.fromCache||s.metadata.hasPendingWrites)return;try{assert();if(!s.exists()||!ok(s.data()))lost();}catch{lost();}},e=>{if(!optional&&(e.code==='permission-denied'||e.code==='unauthenticated'))lost();});if(stopped)fn();else stops.push(fn);};
   w(usr(),p=>p.status==='aprovado'&&p.role===c.role);
   if(c.mode==='manager'){w(scope(),s=>s.institutionId===c.id&&s.managerUserId===u);w(institution(c.id),x=>x.status==='aprovado'&&x.managerUserId===u);}
   else if(c.mode==='admin')w(institution(c.id),x=>x.status==='aprovado');
   else {w(member(c.id),m=>staff(m)&&m.institutionId===c.id&&m.memberRole===c.memberRole);w(institution(c.id),x=>x.status==='aprovado',true);}
   stopWatch=stop;return stop;
  }
  async function ai(i,task,fields,endpoint=''){await context(i);if(!endpoint)return {text:assist(task,fields.topic,fields.subject,fields.level,fields.goal,fields.duration),mode:'local'};
   const url=new URL(endpoint);if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||url.port||!/^([a-z0-9-]+)-saberia-e225b\.cloudfunctions\.net$/.test(url.hostname)||url.pathname!=='/professorAI')throw Error('Use apenas o endpoint professorAI do projeto SABERIA.');
   assert();const token=await auth.currentUser.getIdToken();assert();const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
   try{const res=await fetch(url.href,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({institutionId:i,task,fields}),signal:controller.signal,credentials:'omit',redirect:'error'});if(!res.ok)throw Error('Serviço de IA indisponível ('+res.status+').');const r=await res.json();if(typeof r.text!=='string'||!r.text.trim()||r.text.length>16000)throw Error('Resposta inválida.');assert();return {text:r.text,mode:'ai'};}finally{clearTimeout(timer);}
  }
  return Object.freeze({choices,load,save,history,sharedList,publish,unpublish,withdraw,schedule,roster,assessments,councils,watch,ai,back:()=>{assert();close();back();},logout:async()=>{assert();close();await logout();},openModule:k=>{assert();if(!['horarios','avalia','conselho'].includes(k))throw Error('Ambiente inválido.');close();openModule(k);}});
 }
 return Object.freeze({open,close,connect});
}
