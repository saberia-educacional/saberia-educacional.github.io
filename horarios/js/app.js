import {linkedSubjectIds,associationFields,associationSelection,unlinkDeletedSubject,subjectOptions,teacherOptions,refreshSubjectTeacherOptions} from "./teacher-subjects.js?v=22";
import {draftVersion,auditKind,renderReports} from "./audit.js?v=20";
import { defaults } from "./storage.js?v=10";
import { renderView, slotRow } from "./views.js?v=22";
import { bindSchedule } from "./schedule.js?v=10";
import { validate, validateCalendar, remapCalendar, slotsOverlap } from "./validation.js?v=23.3.1";
import { generatePlan, anonymizedPlanningDiagnostic, blockStats, singleDayIssues, tripleDayIssues, inspectCurriculum, legacyCurriculum, slotShift, teacherShifts, hardIssues, dayKey, spacesOf, SPACE_TYPES, SPACE_MODES, spaceLessonIssues, spaceRule, spaceRuleLabel } from "./planner.js?v=23.2";
import { renderPlanning, distributionFields, availabilityFields } from "./planning-ui.js?v=23.2";
import {renderConsultation,reportCSV,heading} from "./consultation.js?v=13";
import {readTeacherFile,prepareImport,csvEncode,importTemplate} from "./import-teachers.js?v=22";
import {renderImport} from "./import-ui.js?v=22";
import {renderSpaces,spaceFields,spaceAvailabilityFields} from "./spaces-ui.js?v=10";
import {renderPublication,publicationProblems} from "./publication-ui.js?v=23.3.1";
import {renderPeriods,renderHistory} from "./periods-ui.js?v=12";
import {renderAcademic,renderPersonal,personalSelection} from "./academic-ui.js?v=17";
import {renderDaily,historyRows as dailyHistoryRows} from "./daily-ui.js?v=17";
import {dateDefault,validDate,activeEvents,prepareDailyEvent} from "./daily.js?v=17";
import {prepareRequest} from "./requests.js?v=17";
import {renderRequests} from "./requests-ui.js?v=17-perfis1";
import {managerMetrics,renderManagerDashboard,managerReportSheets} from "./manager-dashboard.js?v=23.3.1";
import {buildManagerWorkbook,workbookLogo} from "./manager-xlsx.js?v=17";
import {calendarBounds,inCalendarPeriod,validCalendarDate,normalizeCalendarInput,withCalendar,monthShift} from "./calendar.js?v=17";
import {renderCalendar} from "./calendar-ui.js?v=17";
import {SHARE_MODES,MAX_SHARE_CLASSES,validShareToken,validSharedRecord,shareUrl} from "./sharing.js?v=18";
import {renderSharePanel,renderSharedViewer} from "./sharing-ui.js?v=18.1";
import {qrSvg} from "./qr-local.js?v=18";
// Usa a sessão única do documento principal; nenhuma nova instância do Auth.
let portal=null;
try{
  if(window.parent!==window&&window.parent.location.origin===window.location.origin){
    portal=window.parent.getSaberiaHorariosSession?.(window)||null;
  }
}catch(error){console.error("Sessão integrada indisponível:",error);}

let currentUser = null;
let userProfile = null;
let managerScopeId = null;
let institutions = [];
let activeInstitution = null;
let canEdit = false;
let canManage=false,periods=[],activePeriod=null,periodIndexReady=false,legacyPublication=null,legacyFallback=false;
let periodDateEdit=null;
let academicMembers=[],academicLinks=[],academicConnection="loading",academicSelected=null,academicToken=0;
let guardianLinks=[],guardianConnection="loading",guardianToken=0;
let personalLinks=[],personalConnection="loading",personalSelected=null,personalToken=0,stopPersonal=null;
const entryParams=new URLSearchParams(window.location.search);
const entrySharedToken=entryParams.get("view")==="shared"&&validShareToken(entryParams.get("share"))?entryParams.get("share"):"";
const entryView=["personal","requests","daily"].includes(entryParams.get("view"))?entryParams.get("view"):null;
const entryInstitution=entryParams.get("institution"),entryPeriod=entryParams.get("period"),entryDate=entryParams.get("day"),entryRequest=entryParams.get("request"),entryStudent=entryParams.get("student");
let institutionLogo="";
function setInstitutionLogo(value,name=""){
 institutionLogo=typeof value==="string"&&value.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:"";
 const box=document.querySelector("#institutionLogoBlock"),img=document.querySelector("#institutionLogo");if(box)box.hidden=!institutionLogo;
 if(img){if(institutionLogo)img.src=institutionLogo;else if(img.removeAttribute)img.removeAttribute("src");}
 const label=document.querySelector("#institutionLogoName");if(label)label.textContent=institutionLogo?name:"";
}
let historyToken=0,historyRows=[],historySelected=null,historyConnection="loading",historyFilters={mode:"class",day:"",shift:""};
let state = defaults();
let current = "dashboard";
let managerDetail="",managerPrinting=false,navOpenGroup="";
let calendarExceptions={},calendarConnection="loading",calendarError="",calendarStop=null,calendarToken=0,calendarMonth="",calendarDate="",calendarForm={};
function resetCalendar(){
 ++calendarToken;if(calendarStop){calendarStop();calendarStop=null;}
 calendarExceptions={};calendarConnection="loading";calendarError="";calendarMonth="";calendarDate="";calendarForm={};
}
function currentDatePublication(){return officialPublication?.data?{...officialPublication,data:withCalendar(officialPublication.data,calendarExceptions)}:officialPublication;}
function dateConnection(){return calendarConnection==="ready"?dailyConnection:calendarConnection;}
function calendarBase(){
 if(publicationConnection!=="ready")return null;
 if(officialPublication?.status==="publicado"&&officialPublication.data)return withCalendar(officialPublication.data,calendarExceptions);
 return canManage?withCalendar(state,calendarExceptions):null;
}
function canWriteCalendar(){return canEdit&&!!activePeriod&&calendarConnection==="ready"&&!!calendarBase()&&calendarBounds(activePeriod);}
function watchCalendar(){
 if(!activePeriod)return;
 ++calendarToken;if(calendarStop){calendarStop();calendarStop=null;}
 calendarConnection="loading";calendarError="";calendarExceptions={};
 const token=calendarToken,serial=loadSerial,session=sessionSerial;
 const valid=()=>token===calendarToken&&serial===loadSerial&&session===sessionSerial;
 const refresh=()=>{if(["calendar","personal","daily","requests"].includes(current))render();};
 try{
  calendarStop=portal.watchCalendar(activeInstitution.id,activePeriod.id,rows=>{
   if(!valid())return;calendarExceptions=rows||{};calendarConnection=rows?"ready":"loading";calendarError="";refresh();
  },error=>{if(!valid())return;calendarExceptions={};calendarConnection="error";calendarError=requestErrorMessage(error);console.warn(error);refresh();});
 }catch(error){if(valid()){calendarConnection="error";calendarError=requestErrorMessage(error);console.warn(error);refresh();}}
}
function selectCalendarDate(date){
 if(!validCalendarDate(date))return;
 calendarDate=date;calendarMonth=date.slice(0,7);calendarForm={...(calendarExceptions[date]||{})};render();
}
function bindCalendar(){
 for(const [id,key] of [["calKind","kind"],["calLabel","label"],["calReference","referenceDay"]]){
  const el=root.querySelector("#"+id);
  if(el)el.addEventListener(id==="calLabel"?"input":"change",()=>{calendarForm[key]=el.value;if(id==="calKind")render();});
 }
}
async function calendarAction(action,value){
 if(current!=="calendar"||!activePeriod||busy)return;
 if(action==="refresh"){await selectInstitution(activeInstitution.id,activePeriod.id,"calendar");return;}
 if(action==="select"){selectCalendarDate(value);return;}
 if(action==="prev"||action==="next"){
  const m=monthShift(calendarMonth,action==="prev"?-1:1);if(!m)return;
  if(m<activePeriod.startDate.slice(0,7)||m>activePeriod.endDate.slice(0,7))return;
  selectCalendarDate(m===activePeriod.startDate.slice(0,7)?activePeriod.startDate:m+"-01");return;
 }
 if(action==="daily"){if(calendarConnection==="ready"&&inCalendarPeriod(activePeriod,calendarDate)){dailyDate=calendarDate;goView("daily");}return;}
 if(action==="print"){if(calendarConnection!=="ready"||!calendarBase()||!calendarBounds(activePeriod))return;document.body.classList.add("print-calendar");try{window.print();}finally{document.body.classList.remove("print-calendar");}return;}
 if(!canWriteCalendar()||!["save","remove"].includes(action))return;
 let input=null;
 try{
  if(action==="save"){
   input=normalizeCalendarInput(activePeriod,calendarDate,{kind:root.querySelector("#calKind")?.value,label:root.querySelector("#calLabel")?.value,referenceDay:root.querySelector("#calReference")?.value},calendarBase().days);
   if(!confirm("Salvar esta data no calendário? O horário por data será atualizado sem alterar a grade semanal."))return;
  }else{if(!calendarExceptions[calendarDate]||!confirm("Remover a data especial e restaurar a programação regular?"))return;}
 }catch(error){toast(error.message,"error");return;}
 const serial=loadSerial,session=sessionSerial,id=activeInstitution.id,key=activePeriod.id,date=calendarDate;
 busy=true;document.querySelector("#institutionSelector").disabled=true;document.querySelector("#periodSelector").disabled=true;
 root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
 try{
  await portal.saveCalendarDate(id,key,date,input);
  if(serial!==loadSerial||session!==sessionSerial)return;
  calendarForm=input||{};toast(input?"Data registrada no calendário.":"Data especial removida.");
 }catch(error){if(serial===loadSerial&&session===sessionSerial)toast("Não foi possível atualizar o calendário: "+friendlyAuthError(error),"error");}
 finally{if(serial===loadSerial&&session===sessionSerial){busy=false;document.querySelector("#institutionSelector").disabled=false;document.querySelector("#periodSelector").disabled=false;render();}}
}
const managerViews=["teachers","classes","spaces","occurrences","requests"];
function currentMetrics(){
 return managerMetrics({state,period:activePeriod,publication:officialPublication,publicationConnection,dailyConnection,events:dailyEvents,requests:requestRows,requestConnection,draftChanged:officialDraftChanged()});
}
async function managerAction(action){
 if(!activeInstitution||!activePeriod||!canManage||busy||current!=="dashboard")return;
 if(action==="show"){managerDetail="teachers";render();return;}
 if(action==="hide"){managerDetail="";render();return;}
 if(managerViews.includes(action)){managerDetail=action;render();return;}
 if(action==="pdf"){
  managerPrinting=true;document.body.classList.add("print-manager");render();
  try{window.print();}finally{managerPrinting=false;document.body.classList.remove("print-manager");render();}
  return;
 }
 if(action==="excel"){
  const serial=loadSerial,session=sessionSerial,id=activeInstitution.id,key=activePeriod.id;
  const sheets=managerReportSheets(currentMetrics(),activeInstitution.name);
  let image=null;
  try{image=await workbookLogo(institutionLogo);}catch(error){console.warn(error);if(session===sessionSerial&&serial===loadSerial)toast("Logo indisponível para esta exportação. A planilha mantém o nome institucional.","error");}
  if(session!==sessionSerial||serial!==loadSerial||activeInstitution?.id!==id||activePeriod?.id!==key||!canManage||current!=="dashboard")return;
  try{download("saberia-painel-gerencial.xlsx",buildManagerWorkbook(sheets,image),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");}catch(error){toast("Não foi possível exportar os indicadores: "+error.message,"error");}
 }
}
function syncNavGroups(reveal=false){
 const nav=document.querySelector("#navigation");if(!nav)return;
 nav.classList.toggle("member-nav",!canManage);
 const groups=[...nav.querySelectorAll(".nav-group")];
 if(reveal){
  const selected=groups.find(g=>[...g.querySelectorAll("[data-view]")].some(b=>b.dataset.view===current&&!b.hidden));
  if(selected)navOpenGroup=selected.dataset.group;
  else if(current==="dashboard")navOpenGroup="";
 }
 for(const g of groups){
  const links=[...g.querySelectorAll("[data-view]")];
  const visible=links.some(b=>!b.hidden),selected=links.some(b=>!b.hidden&&b.dataset.view===current);
  const toggle=g.querySelector("[data-nav-group]"),items=g.querySelector(".nav-group-items");
  g.hidden=!visible;g.classList.toggle("has-current",selected);
  if(toggle){toggle.hidden=!canManage;toggle.setAttribute("aria-expanded",String(canManage&&navOpenGroup===g.dataset.group));}
  if(items)items.hidden=!visible||(canManage&&navOpenGroup!==g.dataset.group);
 }
}
let editing = null;
let busy = false;
let loadSerial = 0;
let officialPublication=null,publicationConnection="loading",publicationPeriod="",officialFilters={mode:"class",day:"",shift:""};
let stopPublication=null,watchSerial=0,draftUpdatedAt=null,draftSavedAfterLoad=false;
let loadedDraftVersion=null,draftStale=false;
function setDraftStale(stale){draftStale=stale;const btn=document.querySelector("#reloadDraftBtn");if(btn)btn.hidden=!stale;}
let shareOpen=false,shareMode="restricted",sharePolicy=null,shareDraft={classIds:[],showTeacherNames:true},shareConnection="loading",shareError="",shareLoadToken=0,shareQR=false,shareStamp="",shareSaving=false;
function resetSharing(){++shareLoadToken;shareOpen=false;shareMode="restricted";sharePolicy=null;shareDraft={classIds:[],showTeacherNames:true};shareConnection="loading";shareError="";shareQR=false;shareStamp="";shareSaving=false;}
function canManageSharing(){return canManage&&!!activePeriod&&activeInstitution?.managerUserId===currentUser?.uid&&managerScopeId===activeInstitution.id;}
function liveForSharing(){return publicationConnection==="ready"&&officialPublication?.status==="publicado"&&!!officialPublication.data;}
function sharingClasses(){return liveForSharing()?officialPublication.data.classes||[]:[];}
function currentShareUrl(){return sharePolicy?.enabled&&sharePolicy.available&&liveForSharing()&&validShareToken(sharePolicy.token)?shareUrl(window.location.href,shareMode,sharePolicy.token):"";}
function sharePanelHTML(){return canManageSharing()?renderSharePanel({open:shareOpen,mode:shareMode,connection:shareConnection,policy:sharePolicy,draft:shareDraft,ready:liveForSharing(),classes:sharingClasses(),url:currentShareUrl(),qr:shareQR,error:shareError,saving:shareSaving}):"";}
async function loadShareSettings(mode=shareMode){
 if(!canManageSharing()||!shareOpen||shareSaving)return;
 const token=++shareLoadToken,session=sessionSerial,serial=loadSerial;
 shareMode=mode;shareConnection="loading";shareError="";sharePolicy=null;shareQR=false;render();
 const valid=()=>token===shareLoadToken&&session===sessionSerial&&serial===loadSerial&&shareOpen;
 try{
  const policy=await portal.shareSettings(activeInstitution.id,activePeriod.id,mode);
  if(!valid())return;
  sharePolicy=policy;const ids=sharingClasses().map(c=>c.id);
  shareDraft={classIds:(policy?.classIds||[]).filter(id=>ids.includes(id)),showTeacherNames:policy?.showTeacherNames??(mode==="restricted")};
  shareConnection="ready";
 }catch(error){if(!valid())return;shareConnection="error";shareError=friendlyAuthError(error);}
 if(valid()&&current==="official")render();
}
function sharePublicationUpdated(){
 if(!shareOpen||!canManageSharing())return;
 const stamp=[publicationConnection,officialPublication?.status,officialPublication?.revisionId].join(":");
 if(stamp===shareStamp)return;
 shareStamp=stamp;
 if(publicationConnection==="ready")loadShareSettings();
}
async function shareAction(action){
 if(!canManageSharing()||current!=="official"||shareSaving)return;
 if(action==="open"){shareOpen=true;shareStamp=[publicationConnection,officialPublication?.status,officialPublication?.revisionId].join(":");return loadShareSettings();}
 if(action==="close"){resetSharing();render();return;}
 if(action==="reload")return loadShareSettings();
 if(shareConnection!=="ready")return;
 if(action==="all"&&liveForSharing()&&sharingClasses().length<=MAX_SHARE_CLASSES){shareDraft.classIds=sharingClasses().map(c=>c.id);render();return;}
 const url=currentShareUrl();
 if(action==="qr"&&url){shareQR=!shareQR;render();return;}
 if(action==="downloadQR"&&url){download("saberia-horario-qr.svg",qrSvg(url),"image/svg+xml");return;}
 if(action==="copy"&&url){
  try{await navigator.clipboard.writeText(url);toast("Link copiado.");}
  catch{const input=root.querySelector("#shareUrl");input?.focus();input?.select();try{if(document.execCommand("copy")){toast("Link copiado.");return;}}catch{}toast("Copie o link selecionado manualmente.");}return;
 }
 if(!["save","revoke"].includes(action))return;
 if(action==="save"){
  if(!liveForSharing()||!shareDraft.classIds.length)return;
  if(shareMode==="public"&&!confirm("Ativar ou atualizar link público? Qualquer pessoa com o link poderá ver as turmas selecionadas"+(shareDraft.showTeacherNames?", incluindo os nomes dos professores":" sem nomes dos professores")+". O link pode ser encaminhado a terceiros."))return;
 }else if(!sharePolicy?.enabled||!confirm("Desativar este link? Consultas futuras por ele serão bloqueadas. Uma nova ativação criará outro link."))return;
 const session=sessionSerial,serial=loadSerial,mode=shareMode,token=++shareLoadToken;
 shareSaving=true;shareConnection="loading";shareQR=false;render();
 const valid=()=>session===sessionSerial&&serial===loadSerial&&token===shareLoadToken&&shareOpen;
 try{
  await portal.saveShareSettings(activeInstitution.id,activePeriod.id,mode,action==="revoke"?null:structuredClone(shareDraft));
  if(valid()){shareSaving=false;toast(action==="revoke"?"Link desativado.":"Compartilhamento salvo.");await loadShareSettings(mode);}
 }catch(error){if(valid()){shareSaving=false;shareConnection="error";shareError=friendlyAuthError(error);render();toast(shareError,"error");}}
}
function bindSharing(){
 if(!shareOpen||shareConnection!=="ready")return;
 root.querySelectorAll("[data-share-class]").forEach(box=>box.onchange=()=>{
  const id=box.dataset.shareClass;
  if(box.checked){if(shareDraft.classIds.length>=MAX_SHARE_CLASSES){box.checked=false;toast("Selecione até "+MAX_SHARE_CLASSES+" turmas.","error");return;}if(!shareDraft.classIds.includes(id))shareDraft.classIds.push(id);}
  else shareDraft.classIds=shareDraft.classIds.filter(x=>x!==id);
  const save=root.querySelector('[data-share="save"]');if(save)save.disabled=!shareDraft.classIds.length;
 });
 const names=root.querySelector("#shareNames");if(names)names.onchange=()=>{shareDraft.showTeacherNames=names.checked;};
}
function resetPublication(){
 resetSharing();
 managerDetail="";managerPrinting=false;navOpenGroup="";resetCalendar();resetDaily();resetRequests();
 ++watchSerial;
 if(stopPublication){stopPublication();stopPublication=null;}
 officialPublication=null;publicationConnection="loading";publicationPeriod="";
 officialFilters={mode:"class",day:"",shift:""};draftUpdatedAt=null;draftSavedAfterLoad=false;loadedDraftVersion=null;setDraftStale(false);resetAudit();
}
function watchOfficial(){
 if(!activeInstitution||(!activePeriod&&!legacyFallback))return;
 if(stopPublication){stopPublication();stopPublication=null;}
 const token=++watchSerial,session=sessionSerial,serial=loadSerial;
 publicationConnection="loading";officialPublication=null;if(["official","personal","daily","requests","dashboard","calendar"].includes(current))render();
 const valid=()=>token===watchSerial&&session===sessionSerial&&serial===loadSerial;
 try{
  stopPublication=portal.watchPublication(activeInstitution.id,activePeriod?.id||null,snap=>{
   if(!valid())return;
   officialPublication=snap&&snap.exists()?snap.data():null;
   publicationConnection=snap?"ready":"offline";
   if(snap&&activePeriod&&officialPublication){
    activePeriod.publicationStatus=officialPublication.status;
    activePeriod.revision=officialPublication.revision;
    if(officialPublication.revisionId)activePeriod.revisionId=officialPublication.revisionId;
    const status=officialPublication.periodStatus;
    if(status&&activePeriod.status!==status){activePeriod.status=status;canEdit=canManage&&status==="aberto";setPeriodNavigation();}
    for(const k of ["startDate","endDate"])if(typeof officialPublication[k]==="string")activePeriod[k]=officialPublication[k];
   }
   if(officialPublication?.period&&!publicationPeriod)publicationPeriod=officialPublication.period;
   if(snap&&officialPublication?.status==="publicado"&&activePeriod&&officialPublication.revisionId){
    watchDaily(officialPublication.revisionId);
    if(!canManage&&calendarConnection==="error")watchCalendar();
   }
   else {clearDailyWatch();if(snap)dailyConnection="ready";}
   sharePublicationUpdated();
   if(["official","history","personal","daily","requests","dashboard","calendar"].includes(current))render();
   if(!canManage)setSaveState(snap?"● Consulta oficial sincronizada":"● Aguardando conexão",!snap);
  },error=>{
   if(!valid())return;
   officialPublication=null;publicationConnection="error";clearDailyWatch();
   if(["official","personal","daily","requests","dashboard","calendar"].includes(current))render();
   if(!canEdit)setSaveState("● Falha na consulta oficial",true);
   console.error("Falha ao consultar a publicação:",error);
  });
 }catch(error){
  officialPublication=null;publicationConnection="error";clearDailyWatch();
  if(["official","personal","daily","requests","dashboard","calendar"].includes(current))render();
  if(!canEdit)setSaveState("● Falha na consulta oficial",true);
  console.error(error);
 }
}
function officialDraftChanged(){
 const published=officialPublication?.sourceUpdatedAt;
 if(!published)return false;
 if(draftSavedAfterLoad)return true;
 if(!draftUpdatedAt)return false;
 return published.seconds!==draftUpdatedAt.seconds||published.nanoseconds!==draftUpdatedAt.nanoseconds;
}
let consultationFilters={mode:"class",day:"",shift:""},teacherImportPreview=null,teacherImportLoading=false,teacherImportName="",importSerial=0,teacherImportMode="registry";
function resetTeacherImport(){++importSerial;teacherImportPreview=null;teacherImportLoading=false;teacherImportName="";}
let auditOpen=false,auditStatus="idle",auditRows=[],auditToken=0,maintenanceOpen=false;
function resetAudit(){++auditToken;auditOpen=false;auditStatus="idle";auditRows=[];maintenanceOpen=false;}
async function auditAction(name){
 if(!canManage||!activePeriod||!activeInstitution||busy||current!=="reports")return;
 if(name==="toggle"&&auditOpen){++auditToken;auditOpen=false;auditRows=[];auditStatus="idle";render();return;}
 if(!["toggle","refresh"].includes(name))return;
 auditOpen=true;auditStatus="loading";auditRows=[];const token=++auditToken,serial=loadSerial,session=sessionSerial;
 const valid=()=>token===auditToken&&serial===loadSerial&&session===sessionSerial&&canManage&&current==="reports";
 render();
 try{
  const snap=await portal.draftActivity(activeInstitution.id,activePeriod.id);
  if(!valid())return;
  auditRows=snap.docs.map(x=>x.data());auditStatus="ready";
 }catch(error){if(!valid())return;auditRows=[];auditStatus="error";console.warn("Auditoria indisponível",error);}
 if(valid())render();
}
function resetReports(){resetAudit();consultationFilters={mode:"class",day:"",shift:""};resetTeacherImport();}

let proposal=null,progress=null,planToken=0,planningMode="preserve",previewClass=null,planError="";
function resetPlanning(){++planToken;proposal=null;progress=null;previewClass=null;planError="";}
const fingerprint=value=>JSON.stringify(value,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const planningFingerprint=s=>fingerprint(Object.fromEntries(["teachers","classes","subjects","days","slots","lessons","curriculum","spaces","requireSpaces"].map(k=>[k,s[k]??null])));

let sessionSerial = 0;
const root = document.querySelector("#viewRoot");
const dialog = document.querySelector("#editDialog");
const titles = {calendar:"Calendário acadêmico",requests:"Solicitações docentes",daily:"Alterações pontuais",academic:"Vínculos acadêmicos",personal:"Meu horário",periods:"Períodos letivos",history:"Histórico de horários",official:"Horários oficiais",dashboard:"Painel geral",schedule:"Montar horários",consultation:"Consultas de horários",spaces:"Salas e laboratórios",teacherImport:"Importar professores e disciplinas",planning:"Geração automática",teachers:"Professores",classes:"Turmas",subjects:"Disciplinas",settings:"Configurações",reports:"Relatórios e dados"};

function toast(msg, kind="normal") {
  const el = document.createElement("div");
  el.className = `toast ${kind === "error" ? "toast-error" : ""}`;
  el.textContent = msg;
  document.querySelector("#toastRegion").append(el);
  setTimeout(() => el.remove(), 5200);
}
function setSaveState(msg, error=false) {
  const el = document.querySelector("#saveState");
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("save-error", error);
}
function showGate(title, message) {
  document.querySelector("#restrictedShareShell").hidden=true;
  document.querySelector("#authGate").hidden = false;
  document.querySelector("#appShell").hidden = true;
  document.querySelector("#gateTitle").textContent = title;
  document.querySelector("#gateMessage").textContent = message;
  document.querySelector("#gateLogout").hidden = !currentUser;
}
function showApplication() {
  document.querySelector("#restrictedShareShell").hidden=true;
  document.querySelector("#authGate").hidden = true;
  document.querySelector("#appShell").hidden = false;
}
function friendlyAuthError(error) {
  const code = error?.code || "";
  const messages = {
    "auth/invalid-credential":"E-mail ou senha incorretos.",
    "auth/user-not-found":"Não encontramos uma conta com esse e-mail.",
    "auth/wrong-password":"Senha incorreta.",
    "auth/too-many-requests":"Muitas tentativas. Aguarde alguns minutos e tente novamente.",
    "auth/popup-closed-by-user":"A janela de autenticação foi fechada.",
    "auth/unauthorized-domain":"Este domínio ainda não está autorizado no Firebase Authentication.",
    "permission-denied":"O Firestore recusou a operação (permission-denied). Confira as regras do módulo Horários.",
    "session-ended":"A sessão SABERIA foi encerrada. Volte à página principal."
  };
  return messages[code] || (error?.message ? error.message+(code?" ("+code+")":"") : "Não foi possível concluir a operação.");
}

function leaveModule(){
  if(portal){try{portal.back();return;}catch(error){console.warn(error);}}
  window.top.location.assign(new URL("../",window.location.href).href);
}
async function logoutPortal(){
  try{if(portal)await portal.logout();else leaveModule();}
  catch(error){toast(friendlyAuthError(error),"error");}
}
document.querySelectorAll("[data-back-saberia]").forEach(link=>link.addEventListener("click",e=>{e.preventDefault();leaveModule()}));
document.querySelector("#gateLogout").addEventListener("click",logoutPortal);
document.querySelector("#logoutBtn").addEventListener("click",logoutPortal);

let restrictedRecord=null,restrictedSelected="",restrictedStatus="loading",restrictedDiagnostic="",restrictedStop=null,restrictedTimer=null,restrictedGeneration=0,restrictedVersion=0;
const restrictedRoot=document.querySelector("#restrictedShareRoot");
function renderRestricted(){restrictedRoot.innerHTML=renderSharedViewer({record:restrictedRecord,mode:"restricted",selected:restrictedSelected,status:restrictedStatus,detail:restrictedDiagnostic});}
function clearRestricted(status="loading",detail=""){++restrictedVersion;restrictedRecord=null;restrictedSelected="";restrictedStatus=status;restrictedDiagnostic=detail;renderRestricted();}
function restrictedFailure(error){
 const code=String(error?.code||"").split("/").pop();
 const known=["permission-denied","unauthenticated","unavailable","deadline-exceeded","failed-precondition","not-found","resource-exhausted"];
 const detail=known.includes(code)?code:"consulta-indisponivel";
 clearRestricted("error",detail);
}
function resetRestricted(){++restrictedGeneration;if(restrictedStop)restrictedStop();restrictedStop=null;if(restrictedTimer)clearInterval(restrictedTimer);restrictedTimer=null;clearRestricted();}
function acceptRestricted(record,confirmed=true){
 if(validSharedRecord(record,"restricted")){++restrictedVersion;restrictedRecord=record;restrictedStatus="ready";restrictedDiagnostic="";renderRestricted();}
 else if(confirmed)clearRestricted("error",record?"grade-indisponivel":"link-indisponivel");
 else clearRestricted("loading");
}
function startRestrictedViewer(){
 resetRestricted();
 document.querySelector("#authGate").hidden=true;document.querySelector("#appShell").hidden=true;document.querySelector("#restrictedShareShell").hidden=false;
 const generation=restrictedGeneration,session=sessionSerial;
 const valid=()=>generation===restrictedGeneration&&session===sessionSerial&&!!currentUser;
 async function verify(){
  if(!valid()||document.hidden)return;
  const version=restrictedVersion;
  try{const record=await portal.restrictedShare(entrySharedToken);if(valid()&&version===restrictedVersion)acceptRestricted(record,true);}
  catch(error){if(valid()&&version===restrictedVersion)restrictedFailure(error);}
 }
 try{restrictedStop=portal.watchRestrictedShare(entrySharedToken,(record,confirmed)=>{if(valid())acceptRestricted(record,confirmed===true||!!record);},error=>{if(valid())restrictedFailure(error);});}catch(error){restrictedFailure(error);}
 restrictedTimer=setInterval(verify,60000);verify();
}
restrictedRoot.addEventListener("change",e=>{if(e.target.id==="sharedClass"&&restrictedRecord){restrictedSelected=e.target.value;renderRestricted();}});
restrictedRoot.addEventListener("click",e=>{const b=e.target.closest("[data-view-share]");if(!b)return;if(b.dataset.viewShare==="refresh"&&currentUser)startRestrictedViewer();if(b.dataset.viewShare==="print"&&restrictedStatus==="ready"&&restrictedRecord)window.print();});
document.querySelector("#restrictedShareLogout").addEventListener("click",logoutPortal);
const restrictedVisible=()=>entrySharedToken&&currentUser&&!document.querySelector("#restrictedShareShell").hidden;
window.addEventListener?.("offline",()=>{if(restrictedVisible())resetRestricted();});
window.addEventListener?.("online",()=>{if(restrictedVisible())startRestrictedViewer();});
document.addEventListener?.("visibilitychange",()=>{if(!document.hidden&&restrictedVisible())startRestrictedViewer();});
window.addEventListener?.("pagehide",()=>{if(restrictedVisible())resetRestricted();});
window.addEventListener?.("pageshow",e=>{if(e.persisted&&restrictedVisible())startRestrictedViewer();});

async function getUserInstitutions(user) {
  const result=[],seen=new Set();
  managerScopeId=null;
  const addInstitution=async (id,membership=null)=>{
    if(!id||seen.has(id))return null;
    const snap=await portal.institution(id);
    if(!snap.exists()||snap.data().status!=="aprovado")return null;
    const institution={...snap.data(),id:snap.id,membershipId:membership?.id||null,memberRole:membership?.memberRole||null};
    seen.add(id);result.push(institution);return institution;
  };
  if(userProfile?.role==="admin_geral"){
    const snaps=await portal.approvedInstitutions();
    snaps.forEach(s=>{if(!seen.has(s.id)){seen.add(s.id);result.push({...s.data(),id:s.id,isGlobalAdminView:true});}});
  }else{
    // O escopo é único por UID e não pode ser criado pelo gestor.
    const scope=await portal.managerScope();
    if(scope.exists()&&scope.data().managerUserId===user.uid){
      const id=scope.data().institutionId;
      try{
        const institution=await addInstitution(id);
        if(institution?.managerUserId===user.uid)managerScopeId=id;
        else if(institution){
          // Um escopo desatualizado não substitui a prova de vínculo comum.
          seen.delete(id);const i=result.indexOf(institution);if(i>=0)result.splice(i,1);
        }
      }catch(error){if(error.code!=="permission-denied")throw error;}
    }
    const membershipSnaps=await portal.memberships();
    for(const membershipDoc of membershipSnaps.docs){
      const membership={...membershipDoc.data(),id:membershipDoc.id};
      if(membership.userId!==user.uid||membership.status!=="ativo")continue;
      if(seen.has(membership.institutionId)){
        // A gestão é conferida pelo escopo; o vínculo docente do mesmo UID
        // deve ser mantido para o horário pessoal e para a alternância.
        const own=result.find(x=>x.id===membership.institutionId);
        if(own&&managerScopeId===own.id&&membership.memberRole==="professor"){
          try{
            await portal.setAccess(own.id,membership.id,membership.memberRole);
            own.membershipId=membership.id;own.memberRole=membership.memberRole;
          }catch(error){
            if(portal.preferredMode?.(own.id)==="professor"||error.code!=="permission-denied")throw error;
          }
        }
        continue;
      }
      try{
        // Primeiro prova o vínculo ao Firestore, depois consulta dados institucionais.
        await portal.setAccess(membership.institutionId,membership.id,membership.memberRole);
        await addInstitution(membership.institutionId,membership);
      }catch(error){if(error.code!=="permission-denied")throw error;}
    }
  }
  return result.sort((a,b)=>(a.name||"").localeCompare(b.name||"","pt-BR"));
}

async function initializeUser(user) {
  resetRestricted();resetPlanning();resetReports();resetPublication();resetPeriodContext();planningMode="preserve";
  currentUser = user;
  if(dialog.open)dialog.close();
  root.innerHTML="";
  showGate("Validando acesso","Verificando sua conta e seus vínculos.");
  userProfile = null;
  managerScopeId=null;
  institutions = [];
  activeInstitution = null;
  canEdit = false;
  state = defaults();
  const session = ++sessionSerial;
  ++loadSerial;
  busy=false;
  try {
    const profileSnap = await (entrySharedToken&&portal.restrictedShareProfile?portal.restrictedShareProfile():portal.profile());
    if(session!==sessionSerial)return;
    if (!profileSnap.exists()) {
      showGate("Cadastro não localizado", "Sua conta está autenticada, mas não encontramos seu cadastro no SABERIA. Entre em contato com o Administrador Geral.");
      return;
    }
    userProfile = profileSnap.data();
    if (userProfile.status !== "aprovado") {
      showGate(userProfile.status === "bloqueado" ? "Acesso bloqueado" : "Aguardando aprovação", userProfile.status === "bloqueado" ? "Seu acesso ao SABERIA está bloqueado. Procure o Administrador Geral." : "Sua conta ainda não foi aprovada pelo Administrador Geral. Depois da aprovação, entre novamente para acessar os horários.");
      return;
    }
    // Para um link restrito, a regra do Firestore verifica a conta e o
    // vínculo ativo na instituição do próprio token. Não criar índice nem
    // consultar outras instituições antes da leitura autorizada.
    if(entrySharedToken){startRestrictedViewer();return;}
    const foundInstitutions = await getUserInstitutions(user);
    if(session!==sessionSerial)return;
    institutions = foundInstitutions;
    if (!institutions.length) {
      showGate("Nenhuma instituição vinculada", "Sua conta está aprovada, mas ainda não possui vínculo ativo com uma instituição. Solicite ao Administrador Institucional um convite ou peça ao Administrador Geral para verificar seu vínculo.");
      return;
    }
    showApplication();
    populateInstitutionSelector();
    const preferred=portal.preferredInstitution?.();
    await selectInstitution(institutions.find(i=>i.id===entryInstitution)?.id||institutions.find(i=>i.id===preferred)?.id||institutions[0].id,entryPeriod,entryView);
    if(entryInstitution&&activeInstitution?.id!==entryInstitution)toast("A instituição da notificação não está disponível nesta conta.","error");
    if(entryPeriod&&activePeriod?.id!==entryPeriod)toast("O período da notificação não está disponível neste vínculo.","error");
    if(entryDate&&validDate(entryDate)&&activePeriod?.id===entryPeriod){dailyDate=entryDate;render();}
  } catch (error) {
    if(session!==sessionSerial)return;
    console.error("Falha ao inicializar o SABERIA HORÁRIOS:", error);
    showGate("Sessão reconhecida. Falha ao verificar acesso", `${friendlyAuthError(error)} Volte à página principal e tente novamente.`);
  }
}

function populateInstitutionSelector() {
  const select = document.querySelector("#institutionSelector");
  select.innerHTML = institutions.map(i=>`<option value="${escapeAttr(i.id)}">${escapeHtml(i.name||"Instituição")}</option>`).join("");
  select.hidden = institutions.length < 2;
  select.onchange = () => selectInstitution(select.value,null,["personal","academic","daily","requests"].includes(current)?current:null);
}
let stopAuthorization=null;
function stopAccessWatch(){if(stopAuthorization){stopAuthorization();stopAuthorization=null;}}
function invalidateInstitutionAccess(){
 ++sessionSerial;++loadSerial;busy=false;stopAccessWatch();
 resetRestricted();resetPlanning();resetReports();resetPublication();resetPeriodContext();
 if(dialog.open)dialog.close();editing=null;state=defaults();root.innerHTML="";
 userProfile=null;managerScopeId=null;institutions=[];activeInstitution=null;canEdit=false;
 showGate("Acesso institucional atualizado","Sua conta, vínculo ou autorização mudou. Volte ao SABERIA e abra o módulo novamente para validar o acesso.");
}
function startAccessWatch(institution,manager){
 stopAccessWatch();if(typeof portal.watchAuthorization!=="function")return;
 const session=sessionSerial,id=institution.id;
 const stop=portal.watchAuthorization(id,{role:userProfile.role,manager,membershipId:institution.membershipId,memberRole:institution.memberRole},()=>{
  if(session===sessionSerial&&activeInstitution?.id===id)invalidateInstitutionAccess();
 });
 if(session===sessionSerial&&activeInstitution?.id===id)stopAuthorization=stop;else stop?.();
}
function resetPeriodContext(){
 stopAccessWatch();resetAcademic(); setInstitutionLogo(""); canManage=false;periods=[];activePeriod=null;periodIndexReady=false;legacyPublication=null;legacyFallback=false;periodDateEdit=null;
 resetHistory();document.querySelector("#periodBar").hidden=true;
}
function resetHistory(){
 ++historyToken;historyRows=[];historySelected=null;historyConnection="loading";historyFilters={mode:"class",day:"",shift:""};
}
function allowedView(view){
 if(view==="dashboard")return canManage&&!!activePeriod;
 if(view==="calendar")return !!activePeriod;
 if(view==="personal")return !!activeInstitution;
 if(view==="daily")return !!activePeriod;
 if(view==="requests")return !!activePeriod&&(canManage||personalRole()==="professor");
 if(view==="academic")return canManage&&!!activePeriod;
 if(canManage&&view==="periods")return true;
 if(canManage&&activePeriod&&["history","reports","consultation"].includes(view))return true;
 if(view==="official")return !!activePeriod||!canManage;
 return canEdit&&["schedule","planning","teachers","classes","subjects","spaces","settings","teacherImport"].includes(view);
}
function setPeriodNavigation(){
 document.body.classList.toggle("read-only",!canEdit);
 document.querySelector("#sidebarStatus").textContent=canEdit?"Edição do período habilitada":canManage?"Gestão dos períodos":"Consulta do horário oficial";
 const backup=document.querySelector("#backupBtn");backup.disabled=!canEdit;backup.hidden=!canEdit;
 document.querySelectorAll("#navigation [data-view]").forEach(b=>b.hidden=!allowedView(b.dataset.view));
 syncNavGroups(true);
 const bar=document.querySelector("#periodBar"),sel=document.querySelector("#periodSelector");
 bar.hidden=!periodIndexReady||!periods.length;
 sel.innerHTML=periods.map(p=>`<option value="${escapeAttr(p.id)}" ${p.id===activePeriod?.id?"selected":""}>${escapeHtml(p.name)}</option>`).join("");
 sel.disabled=busy;sel.onchange=()=>{if(!busy)selectPeriod(sel.value,current);};
 document.querySelector("#periodStatus").textContent=activePeriod?(canManage?(activePeriod.status==="encerrado"?"Encerrado — somente consulta":"Aberto"):"Consulta da grade publicada"):"";
}
function goView(view){
 if(!allowedView(view))return;
 if(current==="reports"&&view!=="reports")resetAudit();
 if(["personal","requests"].includes(current)&&!["personal","requests"].includes(view))stopPersonalWatch();
 if(["requests","dashboard"].includes(current)&&!["requests","dashboard"].includes(view))stopRequestWatch();
 current=view;syncNavGroups(true);
 if(view==="history")loadHistory();else if(view==="academic")loadAcademic();else if(view==="personal")watchPersonal();else if(view==="daily"){render();loadDailyHistory();}else if(view==="requests"){watchRequests();watchPersonal();}else if(view==="dashboard"){render();watchRequests();}else render();
}
function sortedPeriods(docs){
 return docs.map(s=>({id:s.id,...s.data()})).sort((a,b)=>(b.startDate||"").localeCompare(a.startDate||"")||String(b.name).localeCompare(String(a.name),"pt-BR",{numeric:true}));
}
async function selectInstitution(institutionId,preferredPeriod=null,preferredView=null) {
 if(busy)return;
 const institution=institutions.find(i=>i.id===institutionId);
 if(!institution)return;
 resetPlanning();resetReports();resetPublication();resetPeriodContext();planningMode="preserve";
 const serial=++loadSerial, session=sessionSerial;
 activeInstitution=null;canEdit=false;state=defaults();
 if(dialog.open)dialog.close();editing=null;
 const selector=document.querySelector("#institutionSelector");selector.disabled=true;
 document.querySelector("#backupBtn").disabled=true;
 document.querySelector("#institutionName").textContent=institution.name||"Instituição";
 document.querySelector("#currentUserName").textContent=userProfile?.name||currentUser.email||"Usuário";
 document.querySelector("#sidebarStatus").textContent="Carregando instituição";
 setSaveState("● Carregando períodos...");
 root.innerHTML='<div class="notice">Carregando os períodos letivos…</div>';
 try{
  const designated=managerScopeId===institutionId&&institution.managerUserId===currentUser.uid;
  const teacherMode=designated&&portal.preferredMode?.(institutionId)==="professor";
  if(teacherMode&&(institution.memberRole!=="professor"||!institution.membershipId))throw Error("Atuação docente não está ativa. Volte ao SABERIA e valide seu vínculo.");
  const manager=userProfile?.role==="admin_geral"||(designated&&!teacherMode);
  if(teacherMode&&!preferredView)preferredView="personal";
  const index=await portal.periodIndex(institutionId);
  if(serial!==loadSerial||session!==sessionSerial)return;
  let list=[],legacy=null;
  if(index.exists()){
   const docs=await portal.periods(institutionId,manager);list=sortedPeriods(docs.docs);
  }else if(manager){
   const p=await portal.legacyPublication(institutionId);legacy=p.exists()?p.data():null;
  }
  let logo="";
  try{const brand=await portal.branding(institutionId);if(brand.exists())logo=brand.data().logoDataUrl||"";}
  catch(error){console.warn("Logo institucional indisponível:",error);}
  if(serial!==loadSerial||session!==sessionSerial)return;
  setInstitutionLogo(logo,institution.name||"Instituição");
  try{portal.selectBrandInstitution?.(institutionId);}catch(error){console.warn(error);}
  activeInstitution=institution;canManage=manager;periodIndexReady=index.exists();periods=list;legacyPublication=legacy;
  startAccessWatch(institution,manager);if(serial!==loadSerial||session!==sessionSerial)return;
  legacyFallback=!periodIndexReady&&!manager;
  if(periodIndexReady&&list.length){
   const preferred=list.find(p=>p.id===preferredPeriod)|| (manager?list.find(p=>p.status==="aberto"):null)||list[0];
   await selectPeriod(preferred.id,preferredView);
  }else{
   current=manager?"periods":preferredView==="personal"?"personal":"official";setPeriodNavigation();
   publicationConnection=legacyFallback?"loading":"ready";
   setSaveState(manager?"● Gerenciamento de períodos":"● Consulta oficial");
   render();if(legacyFallback)watchOfficial();
  }
 }catch(error){
  if(serial!==loadSerial||session!==sessionSerial)return;
  activeInstitution=null;canEdit=false;canManage=false;state=defaults();
  setSaveState("● Falha ao carregar",true);
  root.innerHTML='<div class="notice">Não foi possível carregar os períodos. <button type="button" class="btn btn-light" id="retryLoad">Tentar novamente</button></div>';
  const retry=root.querySelector("#retryLoad");if(retry)retry.onclick=()=>selectInstitution(institutionId);
  toast("Não foi possível carregar: "+friendlyAuthError(error),"error");
 }finally{if(session===sessionSerial)selector.disabled=false;}
}
async function selectPeriod(key,view=null){
 if(busy||!activeInstitution)return;
 const p=periods.find(x=>x.id===key);if(!p)return;
 const id=activeInstitution.id,serial=++loadSerial,session=sessionSerial;
 resetPlanning();resetReports();resetPublication();resetHistory();resetAcademic();planningMode="preserve";
 if(dialog.open)dialog.close();editing=null;activePeriod=null;canEdit=false;state=defaults();busy=true;
 document.querySelector("#institutionSelector").disabled=true;document.querySelector("#periodSelector").disabled=true;
 root.innerHTML='<div class="notice">Carregando período letivo…</div>';
 try{
  const snap=canManage?await portal.schedule(id,key):null;
  if(serial!==loadSerial||session!==sessionSerial)return;
  if(snap?.exists()){
   state={...defaults(),...(snap.data().data||{})};draftUpdatedAt=snap.data().updatedAt||null;loadedDraftVersion=draftVersion(snap.data());
   for(const k of ["teachers","classes","subjects","slots","days","lessons","spaces"])if(!Array.isArray(state[k]))throw new Error("Dados acadêmicos inválidos.");
  }
  activePeriod=p;publicationPeriod=p.name;canEdit=canManage&&p.status==="aberto";
  calendarDate=dateDefault(p);calendarMonth=calendarDate.slice(0,7);
  current=view&&allowedView(view)?view:canManage?"dashboard":"official";
  busy=false;setPeriodNavigation();setSaveState(canManage?"● Período sincronizado":"● Consultando publicação...");
  render();watchOfficial();watchCalendar();if(current==="history")loadHistory();else if(current==="academic")loadAcademic();else if(current==="personal")watchPersonal();else if(current==="daily")loadDailyHistory();else if(current==="requests"){watchRequests();watchPersonal();}else if(current==="dashboard")watchRequests();
 }catch(error){
  if(serial!==loadSerial||session!==sessionSerial)return;
  state=defaults();activePeriod=null;canEdit=false;busy=false;current=canManage?"periods":"official";
  setPeriodNavigation();setSaveState("● Falha ao carregar período",true);
  toast("Não foi possível carregar o período: "+friendlyAuthError(error),"error");render();
 }finally{if(serial===loadSerial&&session===sessionSerial){busy=false;document.querySelector("#institutionSelector").disabled=false;document.querySelector("#periodSelector").disabled=false;}}
}
// V15 — solicitações privadas, confirmação somente após resposta do servidor.
let requestRows=[],requestConnection="loading",requestError="",requestStop=null,requestToken=0,requestForm={},requestFilter="todas";
function stopRequestWatch(){
 ++requestToken;if(requestStop){requestStop();requestStop=null;}requestRows=[];requestConnection="loading";requestError="";
}
function resetRequests(){stopRequestWatch();requestForm={};requestFilter="todas";}
function canReviewRequests(){return !!(canManage&&activeInstitution&&managerScopeId===activeInstitution.id&&activeInstitution.managerUserId===currentUser.uid);}
function canSubmitRequest(){return !!(!canManage&&activePeriod?.status==="aberto"&&officialPublication?.status==="publicado"&&publicationConnection==="ready"&&dateConnection()==="ready"&&personalConnection==="ready"&&requestConnection==="ready"&&personalRole()==="professor"&&personalLinks[0]?.kind==="professor");}
function requestErrorMessage(error){
 const code=String(error?.code||"erro desconhecido").slice(0,80);
 const detail=String(error?.message||"").slice(0,600);
 return code+(detail?" — "+detail:"");
}
function watchRequests(){
 stopRequestWatch();if(!activePeriod||!allowedView("requests"))return;
 const token=requestToken,session=sessionSerial,serial=loadSerial;
 const valid=()=>token===requestToken&&session===sessionSerial&&serial===loadSerial;
 try{
  requestStop=portal.watchRequests(activeInstitution.id,activePeriod.id,canManage,rows=>{
   if(!valid())return;requestRows=rows||[];requestConnection=rows?"ready":"loading";requestError="";if(current==="requests"||current==="dashboard")render();
  },error=>{if(!valid())return;requestRows=[];requestConnection="error";requestError=requestErrorMessage(error);console.warn(error);if(current==="requests"||current==="dashboard")render();});
 }catch(error){if(valid()){requestConnection="error";requestError=requestErrorMessage(error);console.warn(error);render();}}
}
function bindRequests(){
 const on=(id,fn,event="change")=>{const el=root.querySelector("#"+id);if(el)el.addEventListener(event,()=>fn(el.value));};
 on("requestFilter",v=>{requestFilter=v;render();});
 on("requestType",v=>{requestForm={type:v,sourceDate:requestForm.sourceDate||dateDefault(activePeriod),reason:requestForm.reason||""};render();});
 on("requestSourceDate",v=>{if(validDate(v)){requestForm={type:requestForm.type||"substituir",sourceDate:v,reason:requestForm.reason||""};render();}});
 on("requestSourceLesson",v=>{requestForm={type:requestForm.type||"substituir",sourceDate:requestForm.sourceDate||dateDefault(activePeriod),sourceLessonId:v,reason:requestForm.reason||""};render();});
 for(const [id,k] of [["requestTeacher","teacherId"],["requestTargetDate","targetDate"],["requestSlot","slot"],["requestSpace","spaceId"]])on(id,v=>{requestForm[k]=v;});
 on("requestReason",v=>{requestForm.reason=v;},"input");
}
async function requestAction(name,id){
 if(!activeInstitution||busy)return;
 if(name==="open"){goView("requests");return;}
 if(current!=="requests"||!activePeriod)return;
 if(name==="refresh"){await selectInstitution(activeInstitution.id,activePeriod.id,"requests");return;}
 if(name==="clear"){requestForm={};render();return;}
 let input=null,decision="",reason="";
 if(name==="submit"){
  if(!canSubmitRequest())return;
  const get=id=>root.querySelector("#"+id)?.value;
  input={type:get("requestType"),sourceDate:get("requestSourceDate"),sourceLessonId:get("requestSourceLesson"),targetDate:get("requestTargetDate"),slot:get("requestSlot"),teacherId:get("requestTeacher"),spaceId:get("requestSpace"),reason:get("requestReason")};
  if(requestRows.some(r=>r.status==="pendente"&&r.revisionId===officialPublication.revisionId&&r.proposal.sourceDate===input.sourceDate&&r.proposal.sourceLessonId===input.sourceLessonId))return toast("Já existe solicitação pendente para essa aula.","error");
  try{prepareRequest(currentDatePublication().data,activePeriod,dailyEvents,personalLinks[0],input,"preview");}
  catch(error){return toast(error.message,"error");}
  if(!confirm("Enviar ao gestor institucional? A grade não será alterada até a aprovação."))return;
 }else{
  const r=requestRows.find(x=>x.id===id&&x.status==="pendente");if(!r)return;
  if(name==="approve"&&canReviewRequests()&&r.requesterUid!==currentUser.uid){
   if(dateConnection()!=="ready")return toast("Aguarde a confirmação do calendário e do diário de alterações.","error");
   if(!confirm("Aprovar? O sistema revalidará os conflitos e registrará a alteração apenas se a proposta continuar válida."))return;
   decision="aprovada";
  }else if(name==="reject"&&canReviewRequests()&&r.requesterUid!==currentUser.uid){
   reason=window.prompt("Motivo da recusa (até 160 caracteres, sem dados sensíveis):","");if(reason===null)return;decision="recusada";
  }else if(name==="withdraw"&&r.requesterUid===currentUser.uid){
   reason=window.prompt("Motivo da retirada (até 160 caracteres):","Retirada pelo professor");if(reason===null)return;decision="retirada";
  }else return;
  if(reason.length>160||((decision==="recusada"||decision==="retirada")&&!reason.trim()))return toast("Informe um motivo válido de até 160 caracteres.","error");
 }
 const institution=activeInstitution.id,period=activePeriod.id,rev=officialPublication?.revisionId,session=sessionSerial,serial=loadSerial;
 busy=true;document.querySelector("#institutionSelector").disabled=true;document.querySelector("#periodSelector").disabled=true;
 root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
 try{
  if(input){await portal.submitRequest(institution,period,rev,input);if(session===sessionSerial&&serial===loadSerial){requestForm={};toast("Solicitação enviada ao gestor.");}}
  else {await portal.decideRequest(institution,period,id,decision,reason);if(session===sessionSerial&&serial===loadSerial)toast(decision==="aprovada"?"Solicitação aprovada e alteração registrada.":decision==="recusada"?"Solicitação recusada.":"Solicitação retirada.");}
 }catch(error){if(session===sessionSerial&&serial===loadSerial)toast("Não foi possível concluir: "+friendlyAuthError(error),"error");}
 finally{if(session===sessionSerial&&serial===loadSerial){busy=false;document.querySelector("#institutionSelector").disabled=false;document.querySelector("#periodSelector").disabled=false;render();}}
}

// Diário V14. A consulta usa somente snapshots confirmados pelo servidor.
let dailyEvents=[],dailyConnection="loading",dailyRevision="",dailyStop=null,dailyToken=0;
let dailyDate="",dailyMode="",dailyFilter="",dailyForm={};
let dailyHistoryData=null,dailyHistoryRevisions=[],dailyHistoryId="",dailyHistoryConnection="idle",dailyHistoryToken=0,dailyHistoryType="";
function clearDailyWatch(){
 ++dailyToken;if(dailyStop){dailyStop();dailyStop=null;}
 dailyEvents=[];dailyRevision="";dailyConnection="loading";
}
function resetDaily(){
 clearDailyWatch();dailyDate="";dailyMode="";dailyFilter="";dailyForm={};
 ++dailyHistoryToken;dailyHistoryData=null;dailyHistoryRevisions=[];dailyHistoryId="";dailyHistoryConnection="idle";dailyHistoryType="";
}
function canWriteDaily(){
 return !!(activePeriod&&canEdit&&managerScopeId===activeInstitution?.id&&activeInstitution?.managerUserId===currentUser?.uid&&officialPublication?.status==="publicado"&&publicationConnection==="ready"&&dateConnection()==="ready");
}
function watchDaily(revision){
 if(dailyRevision===revision&&dailyStop)return;
 clearDailyWatch();dailyRevision=revision;
 const token=dailyToken,session=sessionSerial,serial=loadSerial;
 const valid=()=>token===dailyToken&&session===sessionSerial&&serial===loadSerial;
 try{
  dailyStop=portal.watchDaily(activeInstitution.id,activePeriod.id,revision,events=>{
   if(!valid())return;
   dailyEvents=events||[];dailyConnection=events?"ready":"loading";
   if(["daily","personal","requests","dashboard"].includes(current))render();
   if(events&&current==="daily"&&canManage&&dailyHistoryId===revision&&dailyHistoryConnection!=="loading"&&dailyHistoryData?.events?.length!==events.length&&!busy)loadDailyHistory(revision);
  },error=>{
   if(!valid())return;dailyEvents=[];dailyConnection="error";
   if(["daily","personal","requests","dashboard"].includes(current))render();
   console.warn("Diário indisponível:",error);
  });
 }catch(error){if(valid()){dailyEvents=[];dailyConnection="error";console.warn(error);if(current==="dashboard")render();}}
}
async function loadDailyHistory(preferred=null){
 if(!activePeriod||!canManage||current!=="daily")return;
 const institution=activeInstitution.id,key=activePeriod.id,token=++dailyHistoryToken,session=sessionSerial,serial=loadSerial;
 const valid=()=>token===dailyHistoryToken&&session===sessionSerial&&serial===loadSerial;
 dailyHistoryConnection="loading";dailyHistoryData=null;render();
 try{
  const result=await portal.history(institution,key);
  if(!valid())return;
  dailyHistoryRevisions=result.docs.map(d=>({id:d.id,revision:d.data().revision})).sort((a,b)=>b.revision-a.revision);
  dailyHistoryId=[preferred,dailyHistoryId,officialPublication?.revisionId,dailyHistoryRevisions[0]?.id].find(id=>dailyHistoryRevisions.some(r=>r.id===id))||"";
  if(dailyHistoryId){
   const data=await portal.dailyHistory(institution,key,dailyHistoryId);
   if(!valid())return;dailyHistoryData=data;
  }
  dailyHistoryConnection="ready";
 }catch(error){if(valid()){dailyHistoryConnection="error";console.warn(error);}}
 finally{if(valid()&&current==="daily")render();}
}
function bindDaily(){
 const on=(id,fn,event="change")=>{const el=root.querySelector("#"+id);if(el)el.addEventListener(event,()=>fn(el.value));};
 on("dailyDate",v=>{if(validDate(v)){dailyDate=v;render();}});
 on("dailyMode",v=>{dailyMode=v;dailyFilter="";render();});
 on("dailyFilter",v=>{dailyFilter=v;render();});
 on("dailyType",v=>{dailyForm={type:v,sourceDate:dailyForm.sourceDate||dailyDate||dateDefault(activePeriod),reason:dailyForm.reason||""};render();});
 on("dailySourceDate",v=>{if(validDate(v)){dailyForm={type:dailyForm.type||"substituir",sourceDate:v,reason:dailyForm.reason||""};render();}});
 on("dailySourceLesson",v=>{dailyForm={type:dailyForm.type||"substituir",sourceDate:dailyForm.sourceDate||dailyDate||dateDefault(activePeriod),sourceLessonId:v,reason:dailyForm.reason||""};render();});
 for(const [id,k] of [["dailyTeacher","teacherId"],["dailyTargetDate","targetDate"],["dailySlot","slot"],["dailySpace","spaceId"]])on(id,v=>{dailyForm[k]=v;});
 on("dailyReason",v=>{dailyForm.reason=v;},"input");
 on("dailyHistoryRev",v=>{if(v)loadDailyHistory(v);});
 on("dailyHistoryType",v=>{dailyHistoryType=v;render();});
}
function printDaily(kind){
 document.body.classList.add(kind==="history"?"print-daily-history":"print-daily-only");
 try{window.print();}finally{document.body.classList.remove("print-daily-history","print-daily-only");}
}
async function dailyAction(name,id){
 if(!activeInstitution||busy)return;
 if(name==="open"){goView("daily");return;}
 if(!["daily","personal"].includes(current)||!activePeriod)return;
 if(name==="refresh"){await selectInstitution(activeInstitution.id,activePeriod.id,current);return;}
 if(name==="date"||name==="today"){dailyDate=name==="today"?dateDefault(activePeriod):id;render();return;}
 if(name==="print"){
  if(publicationConnection==="ready"&&officialPublication?.status==="publicado"&&dateConnection()==="ready"&&(current!=="personal"||personalConnection==="ready"))printDaily("day");
  return;
 }
 if(current!=="daily")return;
 if(name==="history"&&canManage){await loadDailyHistory(root.querySelector("#dailyHistoryRev")?.value||null);return;}
 if(name==="histPrint"&&canManage&&dailyHistoryConnection==="ready"&&dailyHistoryData){printDaily("history");return;}
 if(name==="csv"&&canManage&&dailyHistoryConnection==="ready"&&dailyHistoryData){
  const rows=dailyHistoryRows(dailyHistoryData,dailyHistoryType).map(row=>row.map(v=>typeof v==="string"&&/^[=+@\-\t\r]/.test(v)?"'"+v:v??""));
  download("saberia-alteracoes-revisao-"+dailyHistoryData.publication.revision+".csv",csvEncode(rows),"text/csv;charset=utf-8");return;
 }
 if(name==="clear"){dailyForm={};render();return;}
 if(!canWriteDaily()||!["save","revoke"].includes(name))return;
 let input;
 if(name==="revoke"){
  if(!activeEvents(dailyEvents).some(e=>e.id===id))return toast("Esta alteração não está mais ativa.","error");
  const reason=window.prompt("Informe o motivo público da revogação (sem dados sensíveis):","Correção de planejamento");
  if(reason===null)return;input={type:"revogar",ref:id,reason};
 }else{
  const get=id=>root.querySelector("#"+id)?.value;
  input={type:get("dailyType"),sourceDate:get("dailySourceDate"),sourceLessonId:get("dailySourceLesson"),targetDate:get("dailyTargetDate"),slot:get("dailySlot"),teacherId:get("dailyTeacher"),spaceId:get("dailySpace"),reason:get("dailyReason")};
 }
 try{prepareDailyEvent(currentDatePublication().data,state,{...activePeriod,status:"aberto",publicationStatus:"publicado"},dailyEvents,input,"preview");}
 catch(error){return toast(error.message,"error");}
 if(!confirm(name==="revoke"?"Revogar esta alteração? A operação ficará no histórico.":"Confirmar a alteração pontual? Os membros da instituição poderão consultar o aviso e o horário por data."))return;
 const institution=activeInstitution.id,key=activePeriod.id,rev=officialPublication.revisionId,session=sessionSerial,serial=loadSerial;
 busy=true;document.querySelector("#institutionSelector").disabled=true;document.querySelector("#periodSelector").disabled=true;
 root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
 try{
  await portal.saveDaily(institution,key,rev,input);
  if(session!==sessionSerial||serial!==loadSerial)return;
  dailyForm={};dailyDate=input.targetDate||input.sourceDate||dailyDate;toast(name==="revoke"?"Alteração revogada.":"Alteração registrada e disponibilizada.");
 }catch(error){if(session===sessionSerial&&serial===loadSerial)toast("Não foi possível registrar: "+friendlyAuthError(error),"error");}
 finally{
  if(session===sessionSerial&&serial===loadSerial){
   busy=false;document.querySelector("#institutionSelector").disabled=false;document.querySelector("#periodSelector").disabled=false;render();loadDailyHistory(rev);
  }
 }
}
function resetAcademic(){
 ++academicToken;++guardianToken;++personalToken;
 if(stopPersonal){stopPersonal();stopPersonal=null;}
 academicMembers=[];academicLinks=[];academicConnection="loading";academicSelected=null;
 guardianLinks=[];guardianConnection="loading";personalLinks=[];personalConnection="loading";personalSelected=null;
}
function personalRole(){return activeInstitution?.memberRole||(canManage?"gestor":"");}
function stopPersonalWatch(){
 ++personalToken;if(stopPersonal){stopPersonal();stopPersonal=null;}personalLinks=[];personalConnection="loading";
}
function watchPersonal(){
 stopPersonalWatch();
 if(!activeInstitution||!activePeriod){personalConnection="ready";render();return;}
 const role=personalRole();
 if(!["professor","estudante","responsavel"].includes(role)){personalConnection="ready";render();return;}
 const token=personalToken,session=sessionSerial,serial=loadSerial;
 const valid=()=>token===personalToken&&session===sessionSerial&&serial===loadSerial;
 render();
 try{
  stopPersonal=portal.watchAcademicPersonal(activeInstitution.id,activePeriod.id,role,links=>{
   if(!valid())return;
   personalLinks=links?links.filter(l=>role==="responsavel"?l.kind==="estudante":l.kind===role&&l.userId===currentUser.uid):[];
   personalConnection=links?"ready":"loading";
   if(!personalSelected&&entryStudent&&personalLinks.some(l=>l.userId===entryStudent))personalSelected=entryStudent;
   if(current==="personal"||current==="requests")render();
  },error=>{
   if(!valid())return;personalLinks=[];personalConnection="error";if(current==="personal"||current==="requests")render();
   console.warn("Vínculo acadêmico indisponível:",error);
  });
 }catch(error){if(valid()){personalLinks=[];personalConnection="error";render();console.warn(error);}}
}
async function loadAcademic(preferred=null){
 if(!canManage||!activePeriod||busy)return;
 const id=activeInstitution.id,key=activePeriod.id,session=sessionSerial,serial=loadSerial,token=++academicToken;
 ++guardianToken;
 academicConnection="loading";academicMembers=[];academicLinks=[];academicSelected=null;guardianLinks=[];guardianConnection="loading";render();
 try{
  const [members,links]=await Promise.all([portal.academicMembers(id),portal.academicLinks(id,key)]);
  if(token!==academicToken||session!==sessionSerial||serial!==loadSerial)return;
  academicMembers=members.docs.map(d=>({...d.data(),id:d.id})).filter(m=>m.institutionId===id).sort((a,b)=>String(a.userName||"").localeCompare(String(b.userName||""),"pt-BR"));
  academicLinks=links.docs.map(d=>({...d.data(),userId:d.id}));
  academicConnection="ready";
  if(preferred&&academicMembers.some(m=>m.id===preferred)){
   academicSelected=preferred;
   if(academicMembers.find(m=>m.id===preferred)?.memberRole==="responsavel")await loadGuardian();
  }
 }catch(error){
  if(token!==academicToken||session!==sessionSerial||serial!==loadSerial)return;
  academicConnection="error";toast("Não foi possível consultar os vínculos: "+friendlyAuthError(error),"error");
 }finally{if(token===academicToken&&session===sessionSerial&&serial===loadSerial&&current==="academic")render();}
}
async function loadGuardian(){
 if(!canManage||!activePeriod||busy)return;
 const m=academicMembers.find(x=>x.id===academicSelected);
 if(!m||m.memberRole!=="responsavel")return;
 const id=activeInstitution.id,key=activePeriod.id,session=sessionSerial,serial=loadSerial,token=++guardianToken;
 guardianConnection="loading";guardianLinks=[];render();
 try{
  const result=await portal.guardianLinks(id,key,m.userId);
  if(token!==guardianToken||session!==sessionSerial||serial!==loadSerial)return;
  guardianLinks=result.docs.map(s=>({...s.data(),studentUserId:s.id}));guardianConnection="ready";
 }catch(error){
  if(token!==guardianToken||session!==sessionSerial||serial!==loadSerial)return;
  guardianConnection="error";toast("Não foi possível consultar as autorizações: "+friendlyAuthError(error),"error");
 }finally{if(token===guardianToken&&session===sessionSerial&&serial===loadSerial&&current==="academic")render();}
}
async function academicAction(action,requestedId){
 if(!canManage||!activePeriod||busy||current!=="academic")return;
 if(action==="reload")return loadAcademic(academicSelected);
 if(academicConnection!=="ready")return;
 if(action==="select"){
  ++guardianToken;guardianConnection="loading";guardianLinks=[];
  academicSelected=academicMembers.find(m=>m.id===requestedId)?.id||null;render();
  if(academicMembers.find(m=>m.id===academicSelected)?.memberRole==="responsavel")await loadGuardian();
  return;
 }
 if(!["save","remove","addGuardian","removeGuardian"].includes(action))return;
 const m=academicMembers.find(x=>x.id===academicSelected);if(!m)return;
 const id=activeInstitution.id,key=activePeriod.id,session=sessionSerial,serial=loadSerial;
 let target="",student=null;
 if(action==="save"){
  if(m.status!=="ativo"||!["professor","estudante"].includes(m.memberRole))return;
  target=root.querySelector("#academicTarget")?.value||"";
  const list=m.memberRole==="professor"?state.teachers:state.classes;
  if(!list.some(x=>x.id===target))return toast("Selecione um cadastro acadêmico do período.","error");
  if(m.memberRole==="professor"&&academicLinks.some(l=>l.kind==="professor"&&l.targetId===target&&l.userId!==m.userId&&academicMembers.some(a=>a.userId===l.userId&&a.id===l.membershipId&&a.status==="ativo"&&a.memberRole==="professor")))return toast("O cadastro docente já está associado a outra conta ativa.","error");
  if(!confirm("Associar "+(m.userName||"a conta selecionada")+" ao cadastro selecionado neste período?"))return;
 }
 if(action==="remove"&&!confirm("Desvincular esta conta do cadastro acadêmico? A grade oficial geral e as aulas não serão alteradas."))return;
 if(action==="addGuardian"){
  if(m.status!=="ativo"||m.memberRole!=="responsavel"||guardianConnection!=="ready")return;
  const studentId=root.querySelector("#academicStudent")?.value||"";
  student=academicMembers.find(x=>x.id===studentId&&x.status==="ativo"&&x.memberRole==="estudante");
  if(!student||!academicLinks.some(l=>l.kind==="estudante"&&l.userId===student.userId&&l.membershipId===student.id))return toast("Vincule primeiro um estudante ativo à turma deste período.","error");
  if(!confirm("Confirma que "+(m.userName||"o responsável")+" tem autorização para acompanhar "+(student.userName||"o estudante")+"?"))return;
 }
 if(action==="removeGuardian"){
  if(m.memberRole!=="responsavel"||!guardianLinks.some(g=>g.studentUserId===requestedId)||!confirm("Revogar a autorização de consulta individual deste estudante?"))return;
 }
 busy=true;document.querySelector("#institutionSelector").disabled=true;document.querySelector("#periodSelector").disabled=true;
 root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
 try{
  if(action==="save")await portal.saveAcademicLink(id,key,m.id,target);
  if(action==="remove")await portal.removeAcademicLink(id,key,m.userId);
  if(action==="addGuardian")await portal.saveGuardianLink(id,key,m.id,student.id);
  if(action==="removeGuardian")await portal.removeGuardianLink(id,key,m.userId,requestedId);
  if(session!==sessionSerial||serial!==loadSerial)return;
  toast(action==="remove"||action==="removeGuardian"?"Vínculo revogado.":"Vínculo acadêmico salvo.");
  busy=false;await loadAcademic(m.id);
 }catch(error){if(session===sessionSerial&&serial===loadSerial){busy=false;toast("Não foi possível concluir: "+friendlyAuthError(error),"error");render();}}
 finally{if(session===sessionSerial&&serial===loadSerial){busy=false;document.querySelector("#institutionSelector").disabled=false;document.querySelector("#periodSelector").disabled=false;}}
}
async function personalAction(action){
 if(!activeInstitution||busy||current!=="personal")return;
 if(action==="refresh"){await selectInstitution(activeInstitution.id,activePeriod?.id||null,"personal");return;}
 if(action==="general"){goView("official");return;}
 if(action==="manage"){goView("academic");return;}
 if(action==="print"&&personalConnection==="ready"&&publicationConnection==="ready"){
  const selected=personalSelection(officialPublication,personalRole(),personalLinks,personalSelected);
  if(selected?.target&&selected.lessons.length)window.print();
 }
}
async function loadHistory(){
 if(!canManage||!activePeriod||busy)return;
 const id=activeInstitution.id,key=activePeriod.id,session=sessionSerial,serial=loadSerial,token=++historyToken;
 historyConnection="loading";historyRows=[];render();
 try{
  const snaps=await portal.history(id,key);
  if(token!==historyToken||session!==sessionSerial||serial!==loadSerial)return;
  historyRows=snaps.docs.map(s=>({id:s.id,...s.data()})).sort((a,b)=>b.revision-a.revision);
  historyConnection="ready";
 }catch(error){
  if(token!==historyToken||session!==sessionSerial||serial!==loadSerial)return;
  historyConnection="error";toast("Não foi possível carregar o histórico: "+friendlyAuthError(error),"error");
 }finally{if(token===historyToken&&session===sessionSerial&&serial===loadSerial&&current==="history")render();}
}
async function periodAction(name,key){
 if(!canManage||busy||!activeInstitution)return;
 if(name==="reloadHistory")return loadHistory();
 if(name==="dates"){periodDateEdit=periods.find(p=>p.id===key)||null;render();return;}
 if(name==="cancelDates"){periodDateEdit=null;render();return;}
 if(name==="select"||name==="history")return selectPeriod(key,name==="history"?"history":null);
 if(!["migrate","create","status","saveDates"].includes(name))return;
 const id=activeInstitution.id,session=sessionSerial,serial=loadSerial;
 const p=periods.find(x=>x.id===key);
 const input={name:root.querySelector("#periodName")?.value?.trim()||"",startDate:root.querySelector("#periodStart")?.value||"",endDate:root.querySelector("#periodEnd")?.value||""};
 const copy=root.querySelector("#periodCopy")?.value||"";
 if(name==="status"){
  if(!p)return;
  if(!confirm(p.status==="encerrado"?"Reabrir "+p.name+" para edições e publicações?":"Encerrar "+p.name+" e bloquear edições? A publicação vigente será preservada."))return;
 }else{
  if(name!=="saveDates"&&!input.name)return toast("Informe o nome do período letivo.","error");
  if(input.startDate&&input.endDate&&input.startDate>input.endDate)return toast("A data final não pode ser anterior à inicial.","error");
  if(name==="migrate"&&!confirm("Migrar a grade atual para "+input.name+"? Os dados originais serão preservados; após a migração use somente a versão 14."))return;
  if(name==="create"&&copy&&!confirm("Copiar os cadastros e configurações para o novo período, sem copiar as aulas alocadas?"))return;
 }
 busy=true;document.querySelector("#institutionSelector").disabled=true;document.querySelector("#periodSelector").disabled=true;
 root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
 let selected=activePeriod?.id;
 try{
  if(name==="migrate"){selected=await portal.migratePeriods(id,input,defaults());toast("Grade anterior preservada no primeiro período.");}
  if(name==="create"){selected=await portal.createPeriod(id,input,copy||null,defaults());toast("Período letivo criado.");}
  if(name==="saveDates"){await portal.setPeriodDates(id,key,input.startDate,input.endDate);selected=key;toast("Datas atualizadas.");}
  if(name==="status"){await portal.setPeriodStatus(id,key,p.status==="encerrado"?"aberto":"encerrado");selected=key;toast("Situação do período atualizada.");}
  if(session!==sessionSerial||serial!==loadSerial)return;
  busy=false;await selectInstitution(id,selected,"periods");
 }catch(error){
  if(session!==sessionSerial||serial!==loadSerial)return;
  busy=false;toast("Não foi possível concluir: "+friendlyAuthError(error),"error");render();
 }finally{if(session===sessionSerial){busy=false;document.querySelector("#institutionSelector").disabled=false;document.querySelector("#periodSelector").disabled=false;}}
}
function escapeHtml(value) { return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function escapeAttr(value) { return escapeHtml(value).replace(/`/g,"&#96;"); }

// Todas as alterações passam por uma gravação confirmada. Em caso de falha,
// reverte-se a interface para o último estado conhecido, sem fingir sucesso.
async function commit(change,successMessage){
  if(!activeInstitution||!canEdit||busy)return false;
  if(draftStale||!loadedDraftVersion){setDraftStale(true);toast("Recarregue o período para editar a versão mais recente.","error");return false;}
  const institutionId=activeInstitution.id, periodId=activePeriod.id, session=sessionSerial, serial=loadSerial,expectedVersion=loadedDraftVersion,kind=auditKind(current,successMessage);
  const before=structuredClone(state);
  resetPlanning();resetTeacherImport();
  busy=true;
  document.querySelector("#institutionSelector").disabled=true;
  document.querySelector("#periodSelector").disabled=true;
  document.querySelector("#dialogSave").disabled=true;
  try {
    change();
    const payload=JSON.parse(JSON.stringify(state));
    setSaveState("● Salvando na nuvem...");
    root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
    const newVersion=await portal.saveSchedule(institutionId,payload,periodId,expectedVersion,kind);
    if(session!==sessionSerial||serial!==loadSerial)return false;
    loadedDraftVersion=newVersion;draftSavedAfterLoad=true;resetAudit();
    setSaveState("● Rascunho salvo no Firestore");
    if(successMessage)toast(successMessage);
    return true;
  }catch(error){
    if(session!==sessionSerial||serial!==loadSerial)return false;
    state=before;
    if(error?.code==="draft-changed"){setDraftStale(true);setSaveState("● Rascunho desatualizado",true);}
    else setSaveState("● Erro ao salvar",true);
    toast("Não foi possível salvar: "+friendlyAuthError(error),"error");
    return false;
  }finally{
    if(session===sessionSerial&&serial===loadSerial){
      busy=false;
      document.querySelector("#institutionSelector").disabled=false;
      document.querySelector("#periodSelector").disabled=false;
      document.querySelector("#dialogSave").disabled=false;
      render();
    }
  }
}
function render() {
  if (!activeInstitution || busy) return;
  if(!allowedView(current))current=canManage?"periods":"official";
  document.querySelector("#pageTitle").textContent = titles[current];
  document.querySelectorAll(".nav-link").forEach(b=>{
    b.classList.toggle("active",b.dataset.view===current);
    if(b.dataset.view&&b.setAttribute){if(b.dataset.view===current)b.setAttribute("aria-current","page");else b.removeAttribute?.("aria-current");}
  });syncNavGroups();
  root.innerHTML = current==="reports"?renderReports({canEdit,maintenanceOpen,auditOpen,auditStatus,rows:auditRows,uid:currentUser?.uid}):current==="calendar"?renderCalendar({period:activePeriod,s:calendarBase(),connection:calendarConnection,month:calendarMonth,date:calendarDate,form:calendarForm,writable:canWriteCalendar(),manager:canManage,logo:institutionLogo,institution:activeInstitution.name,baseLabel:officialPublication?.status==="publicado"?"Grade oficial vigente — revisão "+officialPublication.revision:"Rascunho semanal (não oficial)",publicationReady:publicationConnection==="ready"&&officialPublication?.status==="publicado",error:calendarError}):current==="dashboard"?renderManagerDashboard({metrics:currentMetrics(),institution:activeInstitution.name,logo:institutionLogo,editable:canEdit,selected:managerDetail,printing:managerPrinting}):current==="requests"?renderRequests({period:activePeriod,publication:currentDatePublication(),publicationConnection,dailyConnection:dateConnection(),events:dailyEvents,link:personalLinks[0],linkConnection:personalConnection,rows:requestRows,connection:requestConnection,errorDetail:requestError,form:requestForm,filter:requestFilter,manager:canManage,writable:canReviewRequests(),teacher:!canManage&&personalRole()==="professor",uid:currentUser?.uid,focused:entryRequest,canSubmit:canSubmitRequest()}):current==="daily"?renderDaily({inst:activeInstitution.name,p:activePeriod,publication:currentDatePublication(),connection:publicationConnection==="ready"?dateConnection():publicationConnection,events:dailyEvents,date:dailyDate,mode:dailyMode,id:dailyFilter,form:dailyForm,draft:state,manager:canManage,writable:canWriteDaily(),logo:institutionLogo,history:dailyHistoryData,historyRevisions:dailyHistoryRevisions,historyId:dailyHistoryId,historyConnection:dailyHistoryConnection,historyType:dailyHistoryType}):current==="academic"?renderAcademic(state,activePeriod,academicMembers,academicLinks,academicConnection,academicSelected,guardianLinks,guardianConnection):current==="personal"?renderPersonal(activeInstitution.name,activePeriod,personalRole(),currentDatePublication(),publicationConnection,personalLinks,personalConnection,personalSelected,institutionLogo,canManage,{connection:dateConnection(),events:dailyEvents,date:dailyDate}):current==="periods"?renderPeriods(periodIndexReady,periods,activePeriod,legacyPublication,periodDateEdit):current==="history"?renderHistory(activeInstitution.name,activePeriod,historyRows,historyConnection,historySelected,historyFilters,institutionLogo):current==="official"?renderPublication(state,activeInstitution.name,canEdit,officialPublication,publicationConnection,publicationPeriod,officialFilters,officialDraftChanged(),institutionLogo):
    (current==="planning"?renderPlanning(state,canEdit,proposal,progress,previewClass,planError):
    current==="consultation"?renderConsultation(state,activeInstitution.name+" — "+(activePeriod?.name||"")+" — RASCUNHO (não oficial)",consultationFilters,false,institutionLogo):
    current==="spaces"?renderSpaces(state,canEdit):
    current==="teacherImport"?(canEdit?renderImport(teacherImportPreview,teacherImportLoading,teacherImportName,teacherImportMode):'<div class="notice">Importação restrita ao gestor institucional.</div>'):
    renderView(current,state,validate(state),canEdit));
  if(current==="schedule"){const cl=state.classes.find(c=>c.id===state.selectedClassId)||state.classes[0];root.innerHTML=heading(activeInstitution.name+" — "+(activePeriod?.name||""),"RASCUNHO (não oficial)",cl?.name||"",institutionLogo,"schedule-print-heading")+root.innerHTML;}
  if(current==="official"&&activePeriod&&officialPublication?.status==="publicado"&&publicationConnection==="ready"){root.innerHTML='<div class="notice report-controls"><strong>Grade semanal oficial.</strong> Consulte as ocorrências, substituições e reposições por data. <button class="btn btn-light btn-small" data-daily="open">Alterações por data</button></div>'+root.innerHTML;}
  if(current==="personal"&&personalRole()==="professor"&&activePeriod)root.innerHTML='<div class="toolbar report-controls"><button class="btn btn-primary" data-request="open">Minhas solicitações</button></div>'+root.innerHTML;
  if(current==="official"){root.innerHTML=sharePanelHTML()+root.innerHTML;bindSharing();}
  bindCommon();
  if(current==="calendar")bindCalendar();
  if(current==="requests")bindRequests();
  if(current==="personal"||current==="daily"||current==="requests")bindDaily();
  if(current==="personal"){const student=root.querySelector("#personalStudent");if(student)student.onchange=()=>{personalSelected=student.value;render();};}
  if(current==="history"){
    const rev=root.querySelector("#historyRevision");if(rev)rev.onchange=()=>{historySelected=rev.value;render();};
  }
  if(current==="consultation"||current==="official"||current==="history"){
    const filters=current==="history"?historyFilters:current==="official"?officialFilters:consultationFilters;
    const mode=root.querySelector("#consultMode"),id=root.querySelector("#consultId"),day=root.querySelector("#consultDay"),shift=root.querySelector("#consultShift");
    if(mode)mode.onchange=()=>{filters.mode=mode.value;render();};
    if(id)id.onchange=()=>{filters[filters.mode==="teacher"?"teacherId":filters.mode==="space"?"spaceId":"classId"]=id.value;render();};
    if(day)day.onchange=()=>{filters.day=day.value;render();};
    if(shift)shift.onchange=()=>{filters.shift=shift.value;render();};
  }
  if(current==="planning"){
    const mode=root.querySelector("#generateMode");if(mode){if(planningMode==="optimize"&&!state.lessons.length)planningMode="preserve";mode.value=planningMode;mode.onchange=()=>{planningMode=mode.value;proposal=null;planError="";render()};}
    const sel=root.querySelector("#previewClass");if(sel)sel.onchange=()=>{previewClass=sel.value;render()};
  }
  if (current === "schedule") bindSchedule(root,state,{commit,toast,openLesson,generate,moveLesson,canEdit:()=>canEdit&&!busy});
}
function bindCommon(){
  root.querySelector("#importBtn")?.addEventListener("click",importBackup);
  root.querySelector("#tableSearch")?.addEventListener("input",e=>{
    const term=e.target.value.toLocaleLowerCase("pt-BR");
    root.querySelectorAll(current==="academic"?"#academicMembersTable tbody tr":".data-table tbody tr").forEach(row=>row.hidden=!row.textContent.toLocaleLowerCase("pt-BR").includes(term));
  });
  root.querySelector("#classFilter")?.addEventListener("change",e=>{state.selectedClassId=e.target.value;render()});
  root.querySelector("#settingsForm")?.addEventListener("submit",e=>{e.preventDefault();saveSettings()});
}
root.addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(!b||busy||!activeInstitution)return;
  if(b.dataset.shareMode&&canManageSharing()&&shareOpen&&!shareSaving&&SHARE_MODES.includes(b.dataset.shareMode)){loadShareSettings(b.dataset.shareMode);return;}
  if(b.dataset.share){shareAction(b.dataset.share);return;}
  if(b.dataset.calendar){calendarAction(b.dataset.calendar,b.dataset.id);return;}
  if(b.dataset.manager||b.dataset.managerDetail){managerAction(b.dataset.managerDetail||b.dataset.manager);return;}
  if(b.dataset.audit){auditAction(b.dataset.audit);return;}
  if(b.dataset.maintenance&&current==="reports"&&canEdit){maintenanceOpen=!maintenanceOpen;render();return;}
  if(b.dataset.view){goView(b.dataset.view);return;}
  if(b.dataset.request){requestAction(b.dataset.request,b.dataset.id);return;}
  if(b.dataset.daily){dailyAction(b.dataset.daily,b.dataset.id);return;}
  if(b.dataset.academic){academicAction(b.dataset.academic,b.dataset.id);return;}
  if(b.dataset.personal){personalAction(b.dataset.personal);return;}
  if(b.dataset.pub){publicationAction(b.dataset.pub);return;}
  if(b.dataset.period){periodAction(b.dataset.period,b.dataset.id);return;}
  if(current==="history"&&canManage&&historyConnection==="ready"&&historyRows.length&&b.dataset.report==="print"){window.print();return;}
  if(!canEdit){
    if(current==="official"&&b.dataset.report==="print"&&publicationConnection==="ready"&&officialPublication?.status==="publicado")window.print();
    else if(canManage&&current==="reports"&&["export","csv"].includes(b.dataset.action))action(b.dataset.action);
    else if(canManage&&current==="consultation"&&b.dataset.report==="print")window.print();
    else if(canManage&&current==="consultation"&&b.dataset.report==="csv")download("saberia-carga-docente.csv",reportCSV(state),"text/csv;charset=utf-8");
    return;
  }
  if(b.dataset.space)spaceAction(b.dataset.space,b.dataset.id);
  else if(b.dataset.report){if(b.dataset.report==="print")window.print();else if(b.dataset.report==="csv")download("saberia-carga-docente.csv",reportCSV(state),"text/csv;charset=utf-8");}
  else if(b.dataset.importTeacher)teacherImportAction(b.dataset.importTeacher);
  else if(b.dataset.plan)planningAction(b.dataset.plan,b.dataset.index);
  else if(b.dataset.availability)openAvailability(b.dataset.availability);
  else if(b.dataset.add)openEditor(b.dataset.add);
  else if(b.dataset.edit)openEditor(b.dataset.edit,b.dataset.id);
  else if(b.dataset.delete)removeRecord(b.dataset.delete,b.dataset.id);
  else if(b.hasAttribute("data-add-slot")&&canEdit){
    const tbody=root.querySelector("#slotRows");
    const row=tbody.lastElementChild;
    const lastEnd=row?.querySelector('[data-slot-field="end"]')?.value||"";
    tbody.insertAdjacentHTML("beforeend",slotRow({name:"Novo período",start:lastEnd,end:""}, "",true));
  }
  else if(b.hasAttribute("data-remove-slot")&&canEdit){b.closest("tr").remove();}
  else if(b.dataset.action&&b.dataset.action!=="saveSettings")action(b.dataset.action);
});
async function publicationAction(name){
 if(!activeInstitution||busy||current!=="official")return;
 if(name==="refresh"){
  await selectInstitution(activeInstitution.id,activePeriod?.id||null,"official");
  return;
 }
 if(!canEdit||!activePeriod||publicationConnection!=="ready"||!["publish","withdraw"].includes(name))return;
 const period=activePeriod.name,rev=officialPublication?.revision||0;
 if(name==="publish"){
  if(draftStale)return toast("Recarregue o período antes de publicar.","error");
  if(calendarConnection!=="ready")return toast("Aguarde a confirmação do calendário acadêmico antes de publicar.","error");
  const days=state.days.map(dayKey);
  const invalid=Object.entries(calendarExceptions).find(([date,e])=>inCalendarPeriod(activePeriod,date)&&e.kind==="letivo"&&!days.includes(e.referenceDay));
  if(invalid)return toast("O dia letivo especial "+invalid[0]+" não possui mais uma grade de referência. Confira o calendário.","error");
  if(!period||period.length>80)return toast("Informe o período letivo (até 80 caracteres).","error");
  const problems=publicationProblems(state);if(problems.length)return toast(problems[0],"error");
  if(!confirm("Publicar a revisão "+(rev+1)+" do período "+period+"? A nova versão substituirá a publicação vigente deste período. A revisão anterior e suas alterações pontuais permanecerão no histórico administrativo. Alterações pontuais NÃO serão copiadas automaticamente para a nova revisão."))return;
 }else{
  if(officialPublication?.status!=="publicado"||!confirm("Retirar o horário oficial da consulta dos membros? O rascunho será preservado."))return;
 }
 const id=activeInstitution.id,key=activePeriod.id,session=sessionSerial,serial=loadSerial;
 busy=true;document.querySelector("#institutionSelector").disabled=true;document.querySelector("#periodSelector").disabled=true;
 root.querySelectorAll("button, input, select").forEach(el=>el.disabled=true);
 try{
  if(name==="publish"){
   const latest=await portal.scheduleFromServer(id,key);
   if(session!==sessionSerial||serial!==loadSerial)return;
   if(!latest.exists())throw new Error("Não há rascunho salvo.");
   const remote={...defaults(),...latest.data().data},stamp=latest.data().updatedAt;
   if(planningFingerprint(remote)!==planningFingerprint(state))throw new Error("O rascunho foi atualizado no Firestore. Recarregue a instituição e confira a grade.");
   const problems=publicationProblems(remote);if(problems.length)throw new Error(problems[0]);
   const revision=await portal.publishSchedule(id,key,{seconds:stamp.seconds,nanoseconds:stamp.nanoseconds},rev,officialPublication?.status||"nenhum");
   if(session!==sessionSerial||serial!==loadSerial)return;
   draftUpdatedAt=stamp;draftSavedAfterLoad=false;
   toast("Horário oficial publicado. Revisão "+revision+".");
  }else{
   await portal.withdrawSchedule(id,key,rev);
   if(session!==sessionSerial||serial!==loadSerial)return;
   toast("Publicação retirada. O rascunho permanece salvo.");
  }
  watchOfficial();
 }catch(error){if(session===sessionSerial&&serial===loadSerial)toast("Não foi possível concluir: "+friendlyAuthError(error),"error");}
 finally{
  if(session===sessionSerial&&serial===loadSerial){busy=false;document.querySelector("#institutionSelector").disabled=false;document.querySelector("#periodSelector").disabled=false;render();}
 }
}
async function saveSettings(){
  if(!canEdit||busy)return;
  const days=(root.querySelector("#daysInput")?.value||"").split(",").map(x=>x.trim()).filter(Boolean);
  const rows=[...root.querySelectorAll("#slotRows tr")];
  const slots=rows.map(row=>{
    const get=k=>row.querySelector('[data-slot-field="'+k+'"]').value;
    const shiftInput=row.querySelector('[data-slot-field="shift"]');
    return {name:get("name").trim(),start:get("start"),end:get("end"),break:get("break")==="true",shift:shiftInput?.value||""};
  });
  const indices=rows.map(row=>row.dataset.slotIndex===""?null:Number(row.dataset.slotIndex));
  try {
    validateCalendar(days,slots);
    const lessons=remapCalendar(state,days,slots,indices);
    const remapUnavailable=items=>(Array.isArray(items)?items:[]).flatMap(x=>{
      const old=state.days[x.day];const day=old===undefined?-1:days.findIndex(d=>d.trim().toLocaleLowerCase("pt-BR")===old.trim().toLocaleLowerCase("pt-BR"));const slot=indices.indexOf(x.slot);
      return day>=0&&slot>=0&&!slots[slot].break?[{day,slot}]:[];
    });
    const removedBlocks=[...state.teachers,...spacesOf(state)].reduce((n,t)=>n+(Array.isArray(t.unavailable)?t.unavailable.length:0)-remapUnavailable(t.unavailable).length,0);
    if(removedBlocks>0&&!confirm("A mudança de calendário removerá "+removedBlocks+" bloqueio(s) de disponibilidade em dias ou períodos excluídos. Continuar?"))return;
    const saved=await commit(()=>{state.teachers=state.teachers.map(t=>({...t,unavailable:remapUnavailable(t.unavailable)}));state.spaces=spacesOf(state).map(t=>({...t,unavailable:remapUnavailable(t.unavailable)}));state.days=days;state.slots=slots;state.lessons=lessons},"Configurações salvas e sincronizadas.");
    if(!saved&&current==="settings")showSettingsError("As alterações não foram salvas. Confira a conexão e as permissões.");
  }catch(error){showSettingsError(error.message);}
}
function showSettingsError(message){
  const el=root.querySelector("#settingsError");
  if(el){el.textContent=message;el.hidden=false;}else toast(message,"error");
}
function openEditor(type,id=null) {
  if (!canEdit||busy) return toast("Apenas o Administrador Institucional pode editar os cadastros.","error");
  editing={type,id};
  const old=id?state[type].find(x=>x.id===id):{};
  if(!old)return toast("Registro não encontrado.","error");
  const configs={
    teachers:[["name","Nome completo","text"],["registration","Matrícula/identificação","text"],["workload","Carga horária semanal (aulas)","number"],["shifts","Turnos disponíveis (matutino, vespertino, noturno)","text"]],
    classes:[["name","Identificação da turma","text"],["course","Curso","text"],["period","Série/período","text"],["shift","Turno","select","Matutino|Matutino;Vespertino|Vespertino;Noturno|Noturno"],["students","Quantidade de alunos","number"],["homeSpaceId","Sala base fixa (opcional)","select",spacesOf(state).filter(s=>s.type==="Sala de aula").map(s=>[s.id,s.name+" ("+s.capacity+" lugares)"+(s.active===false?" • inativa":"")])]],
    subjects:[["name","Nome da disciplina","text"],["code","Sigla","text"],["workload","Aulas semanais previstas","number"],["teacherId","Professor responsável","select",state.teachers.map(t=>[t.id,t.name])],["color","Cor de identificação","color"]]
  };
  const cfg=configs[type]; if(!cfg)return;
  document.querySelector("#dialogTitle").textContent=(id?"Editar ":"Cadastrar ")+({teachers:"professor",classes:"turma",subjects:"disciplina"}[type]);
  document.querySelector("#dialogFields").innerHTML='<div class="form-grid">'+cfg.map(([key,label,kind,opts])=>{
    const val=old[key]??(key==="color"?"#dce8ff":"");
    const input=kind==="select"?`<select name="${key}"><option value="">Selecione</option>${(Array.isArray(opts)?opts:(opts||"").split(";").filter(Boolean).map(o=>o.split("|"))).map(([v,l])=>{return `<option value="${escapeAttr(v)}" ${v===val?"selected":""}>${escapeHtml(l)}</option>`}).join("")}</select>`:`<input name="${key}" type="${kind}" value="${escapeAttr(val)}" ${kind==="number"?'min="0"':''} ${key==="name"?"required":""}>`;
    return `<div class="form-field"><label>${label}</label>${input}</div>`;
  }).join("")+(type==="teachers"?associationFields(state,old):"")+'</div>';
  if(type==="teachers"){
    const fields=document.querySelector("#dialogFields"),search=fields.querySelector("#teacherSubjectSearch");
    if(search)search.addEventListener("input",()=>{
      const term=search.value.trim().toLocaleLowerCase("pt-BR");
      fields.querySelectorAll("[data-teacher-subject-option]").forEach(label=>label.style.display=label.textContent.toLocaleLowerCase("pt-BR").includes(term)?"flex":"none");
    });
  }
  document.querySelector("#dialogError").hidden=true;
  if(!dialog.open)dialog.showModal();
}
function openLesson(lesson=null,defaultsForCell={}) {
  if (!canEdit||busy) return toast("Seu perfil permite consultar, mas não alterar horários.","error");
  if(!state.classes.length||!state.subjects.length||!state.teachers.length)return toast("Cadastre uma turma, um professor e uma disciplina antes de adicionar aula.","error");
  if(!state.days.length||!state.slots.some(x=>!x.break))return toast("Configure os dias e períodos de aula.","error");
  editing={type:"lesson",id:lesson?.id};
  const teacherOpts=teacherOptions(state,lesson?.subjectId||"",lesson?.teacherId||"");
  const classOpts=state.classes.map(t=>`<option value="${escapeAttr(t.id)}" ${(lesson?.classId||state.selectedClassId)===t.id?"selected":""}>${escapeHtml(t.name)}</option>`).join("");
  const subjectOpts=subjectOptions(state,lesson?.teacherId||"",lesson?.subjectId||"");
  const baseClass=state.classes.find(c=>c.id===(lesson?.classId||state.selectedClassId))||state.classes[0];
  const initialSpace=lesson?.spaceId??baseClass?.homeSpaceId??"";
  const spaceOpts='<option value="">Sem espaço atribuído</option>'+spacesOf(state).map(x=>`<option value="${escapeAttr(x.id)}" ${initialSpace===x.id?"selected":""}>${escapeHtml(x.name)} — ${escapeHtml(x.type)} (${escapeHtml(x.capacity)} lugares)${x.active===false?" · inativo":""}</option>`).join("");
  document.querySelector("#dialogTitle").textContent=lesson?"Editar aula":"Adicionar aula";
  document.querySelector("#dialogFields").innerHTML=`<div class="form-grid"><div class="form-field"><label>Turma</label><select name="classId" required>${classOpts}</select></div><div class="form-field"><label>Disciplina</label><select name="subjectId" required>${subjectOpts}</select></div><div class="form-field"><label>Professor</label><select name="teacherId" required>${teacherOpts}</select></div><div class="form-field"><label>Dia</label><select name="day">${state.days.map((d,i)=>`<option value="${i}" ${(lesson?.day??defaultsForCell.day)===i?"selected":""}>${escapeHtml(d)}</option>`).join("")}</select></div><div class="form-field"><label>Horário</label><select name="slot">${state.slots.map((s,i)=>s.break?"":`<option value="${i}" ${(lesson?.slot??defaultsForCell.slot)===i?"selected":""}>${escapeHtml(s.name)} (${escapeHtml(s.start)}–${escapeHtml(s.end)})</option>`).join("")}</select></div><div class="form-field"><label>Espaço físico</label><select name="spaceId">${spaceOpts}</select></div></div><p id="lessonSpaceHelp" class="planning-note"></p>`;
  const fields=document.querySelector("#dialogFields");
  const updateSpace=()=>{
   const cls=fields.querySelector?.('[name="classId"]'),sub=fields.querySelector?.('[name="subjectId"]'),sel=fields.querySelector?.('[name="spaceId"]'),help=fields.querySelector?.("#lessonSpaceHelp");
   if(!cls||!sub||!sel||!help)return;
   const c=state.classes.find(x=>x.id===cls.value),r=Array.isArray(state.curriculum)?state.curriculum.find(x=>x.classId===cls.value&&x.subjectId===sub.value):null;
   const rule=spaceRule(state,c,r);
   help.textContent="Exigência: "+spaceRuleLabel(state,c,r)+". A reserva será validada ao salvar.";
   if(rule.mode==="specific")sel.value=rule.spaceId;
  };
  const lessonTeacher=fields.querySelector('[name="teacherId"]'),lessonSubject=fields.querySelector('[name="subjectId"]');
  const refreshLessonOptions=()=>refreshSubjectTeacherOptions(state,lessonTeacher,lessonSubject);
  lessonTeacher?.addEventListener("change",()=>{refreshLessonOptions();updateSpace();});
  lessonSubject?.addEventListener("change",()=>{refreshLessonOptions();updateSpace();});
  fields.querySelector?.('[name="classId"]')?.addEventListener("change",updateSpace);
  if(!lesson)updateSpace();
  document.querySelector("#dialogError").hidden=true;
  if(!dialog.open)dialog.showModal();
}

document.querySelector("#editForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!editing||busy||!canEdit)return;
  const feedback=document.querySelector("#dialogError"); feedback.hidden=true;
  const target={...editing},form=new FormData(e.target),obj=Object.fromEntries(form.entries());
  if(target.type==="space"||target.type==="spaceAvailability"){
    const confirmSpaceEdit=(id,changes)=>{
      if(!id)return true;
      const proposed={...state,spaces:spacesOf(state).map(x=>x.id===id?{...x,...changes}:x)};
      const affected=state.lessons.filter(l=>l.spaceId===id&&spaceLessonIssues(proposed,l).length);
      return !affected.length||confirm(affected.length+" reserva(s) atual(is) ficarão inválidas com esta alteração. As aulas serão preservadas, mas será preciso revisar ou regenerar a grade. Continuar?");
    };
    let saved=false;
    if(target.type==="space"){
      const name=(obj.name||"").trim(),capacity=Number(obj.capacity);
      if(!name||!SPACE_TYPES.includes(obj.type)||!Number.isInteger(capacity)||capacity<1||capacity>10000){feedback.textContent="Informe nome, tipo e capacidade de 1 a 10000 alunos.";feedback.hidden=false;return;}
      if(teacherShifts(obj).invalid.length){feedback.textContent="Informe turnos válidos separados por vírgula.";feedback.hidden=false;return;}
      if(spacesOf(state).some(x=>x.id!==target.id&&x.name.trim().toLocaleLowerCase("pt-BR")===name.toLocaleLowerCase("pt-BR"))){feedback.textContent="Já existe um espaço com este nome.";feedback.hidden=false;return;}
      const data={name,type:obj.type,capacity,active:obj.active!=="false",shifts:(obj.shifts||"").trim(),location:(obj.location||"").trim(),notes:(obj.notes||"").trim()};
      if(!confirmSpaceEdit(target.id,data))return;
      saved=await commit(()=>{if(target.id){const r=spacesOf(state).find(x=>x.id===target.id);if(!r)throw Error("Espaço não encontrado.");Object.assign(r,data);}else state.spaces.push({id:crypto.randomUUID(),...data,unavailable:[]});},"Espaço salvo.");
    }else{
      const room=spacesOf(state).find(x=>x.id===target.id);if(!room)return;
      const allowed=teacherShifts(room).allowed;
      const blocked=(room.unavailable||[]).filter(x=>state.slots[x.slot]&&!allowed.includes(slotShift(state.slots[x.slot])));
      for(const key of Object.keys(obj)){const m=/^blocked_(\d+)_(\d+)$/.exec(key);if(m)blocked.push({day:Number(m[1]),slot:Number(m[2])});}
      const days=state.days.filter((_,i)=>Object.hasOwn(obj,"available_day_"+i)).map(dayKey);
      if(!confirmSpaceEdit(target.id,{availableDays:days,unavailable:blocked}))return;
      saved=await commit(()=>{room.availableDays=days;room.unavailable=blocked;},"Disponibilidade do espaço salva.");
    }
    if(saved&&dialog.open)dialog.close();else if(dialog.open){feedback.textContent="Não foi possível salvar. Confira a conexão e as permissões.";feedback.hidden=false;}
    return;
  }
  if(target.type==="distribution"||target.type==="availability"){
    let saved=false;
    if(target.type==="distribution"){
      const rows=Array.isArray(state.curriculum)?structuredClone(state.curriculum):[];
      const old=target.index===null?{}:rows[target.index]||{};
      const mode=obj.spaceMode||old.spaceMode||"inherit";
      const row={...old,classId:obj.classId,subjectId:obj.subjectId,teacherId:obj.teacherId,workload:Number(obj.workload),spaceMode:mode,spaceId:mode==="specific"?(obj.spaceId||old.spaceId||""):""};
      const rowErrors=inspectCurriculum(state,[row]);
      if(rows.some((r,i)=>i!==target.index&&r.classId===row.classId&&r.subjectId===row.subjectId))rowErrors.push("A turma já possui uma distribuição para esta disciplina.");
      if(rowErrors.length){feedback.textContent=rowErrors.join(" ");feedback.hidden=false;return;}
      if(target.index===null)rows.push(row);else rows[target.index]=row;
      saved=await commit(()=>{state.curriculum=rows},"Distribuição salva.");
    }else{
      const t=state.teachers.find(x=>x.id===target.id);if(!t)return;
      const allowed=teacherShifts(t).allowed;
      const blocked=(Array.isArray(t.unavailable)?t.unavailable:[]).filter(x=>state.slots[x.slot]&&!allowed.includes(slotShift(state.slots[x.slot])));
      for(const key of Object.keys(obj)){const match=/^blocked_(\d+)_(\d+)$/.exec(key);if(match)blocked.push({day:Number(match[1]),slot:Number(match[2])});}
      const dayFields=Array.from(document.querySelectorAll?.('#dialogFields input[name^="available_day_"]')||[]);
      const availableDays=dayFields.length?state.days.filter((_,i)=>Object.hasOwn(obj,"available_day_"+i)).map(dayKey):t.availableDays;
      saved=await commit(()=>{t.unavailable=blocked;if(Array.isArray(availableDays))t.availableDays=availableDays;},"Disponibilidade salva.");
    }
    if(saved&&dialog.open)dialog.close();else if(dialog.open){feedback.textContent="Não foi possível salvar. Confira a conexão e as permissões.";feedback.hidden=false;}
    return;
  }
  if(target.type==="lesson"){
    obj.day=Number(obj.day);obj.slot=Number(obj.slot);
    if(!state.days[obj.day]||!state.slots[obj.slot]||state.slots[obj.slot].break)return toast("Selecione um período de aula válido.","error");
    const old=target.id?state.lessons.find(l=>l.id===target.id):null;
    const errors=spaceLessonIssues(state,{...old,...obj,id:target.id||"__new__"});
    if(errors.length){feedback.textContent=errors.join(" ");feedback.hidden=false;return;}
  }else{
    if(!obj.name?.trim())return toast("Informe o nome do registro.","error");
    obj.name=obj.name.trim();
    for(const key of ["workload","students"])if(key in obj){obj[key]=obj[key]===""?"":Number(obj[key]);if(obj[key]!==""&&(!Number.isInteger(obj[key])||obj[key]<0)){feedback.textContent="Informe um número inteiro não negativo.";feedback.hidden=false;return;}}
    if(target.type==="teachers"&&teacherShifts(obj).invalid.length){feedback.textContent="Informe turnos válidos separados por vírgula: matutino, vespertino, noturno; deixe em branco para todos.";feedback.hidden=false;return;}
    if(target.type==="teachers"){
      try{obj.subjectIds=associationSelection(state,form);delete obj.associatedSubjectIds;}
      catch(error){feedback.textContent=error.message;feedback.hidden=false;return;}
    }
  }
  const key=target.type==="lesson"?"lessons":target.type;
  const saved=await commit(()=>{
    if(target.id){const record=state[key].find(x=>x.id===target.id);if(!record)throw new Error("Registro não encontrado.");Object.assign(record,obj);}
    else state[key].push({id:crypto.randomUUID(),...obj});
  },target.type==="lesson"?"Aula salva.":"Registro salvo.");
  if(saved&&dialog.open){dialog.close();editing=null;}else if(dialog.open){feedback.textContent="O registro não foi gravado. Confira a conexão e as permissões no Firestore e tente novamente.";feedback.hidden=false;}
});
async function moveLesson(lesson,day,slot){
  if(!canEdit||busy)return false;
  const currentLesson=state.lessons.find(x=>x.id===lesson.id);if(!currentLesson)return false;
  const errors=spaceLessonIssues(state,{...currentLesson,day,slot});
  if(errors.length){toast(errors[0],"error");return false;}
  return commit(()=>Object.assign(currentLesson,{day,slot}),"Aula reposicionada.");
}
async function spaceAction(name,id){
  if(!activeInstitution||busy)return;
  if(name==="report"){consultationFilters.mode="space";current="consultation";render();return;}
  if(!canEdit)return toast("Apenas gestores autorizados podem alterar os espaços.","error");
  if(name==="policy"){
    const next=state.requireSpaces!==true;
    if(!confirm(next?"Ativar a exigência geral de sala? As aulas existentes serão preservadas. Complete ou regenere a grade para atribuir espaços.":"Desativar a exigência geral? As exigências específicas e as reservas existentes serão mantidas."))return;
    await commit(()=>{state.requireSpaces=next;},"Regra geral atualizada.");return;
  }
  const room=spacesOf(state).find(x=>x.id===id);
  if(name==="delete"){
    if(!room)return;
    if(state.lessons.some(l=>l.spaceId===id)||state.classes.some(c=>c.homeSpaceId===id)||(state.curriculum||[]).some(r=>r.spaceMode==="specific"&&r.spaceId===id)){toast("Este espaço está em uso. Remova as reservas ou referências antes de excluir.","error");return;}
    if(!confirm("Excluir "+room.name+"?"))return;
    await commit(()=>{state.spaces=spacesOf(state).filter(x=>x.id!==id);},"Espaço excluído.");return;
  }
  if(name!=="add"&&!room)return;
  if(!["add","edit","availability"].includes(name))return;
  editing={type:name==="availability"?"spaceAvailability":"space",id:room?.id};
  document.querySelector("#dialogTitle").textContent=name==="availability"?"Disponibilidade do espaço":name==="edit"?"Editar espaço":"Cadastrar espaço";
  const fields=document.querySelector("#dialogFields");
  fields.innerHTML=name==="availability"?spaceAvailabilityFields(state,room):spaceFields(state,room||{});
  if(name==="availability")fields.querySelectorAll?.(".availability-cell input:not(:disabled)").forEach(input=>input.onchange=()=>{const text=input.parentElement.querySelector("span");if(text)text.textContent=input.checked?"Bloqueado":"Livre";});
  document.querySelector("#dialogError").hidden=true;
  if(!dialog.open)dialog.showModal();
}
async function removeRecord(type,id){
  if(!canEdit||busy)return;
  const key={teachers:"teacherId",classes:"classId",subjects:"subjectId"}[type];
  if(state.lessons.some(l=>l[key]===id)||(Array.isArray(state.curriculum)&&state.curriculum.some(r=>r[key]===id))||(type==="teachers"&&state.subjects.some(sub=>sub.teacherId===id)))return toast("Este cadastro está em uso. Remova ou altere as aulas, distribuições e disciplinas relacionadas antes de excluí-lo.","error");
  const associated=type==="subjects"?state.teachers.filter(t=>linkedSubjectIds(state,t).includes(id)).length:0;
  if(!confirm(associated?"Excluir esta disciplina? "+associated+" associação(ões) docente(s) serão removidas. Nenhuma aula ou distribuição será alterada.":"Excluir este registro?"))return;
  await commit(()=>{if(type==="subjects")unlinkDeletedSubject(state,id);state[type]=state[type].filter(x=>x.id!==id)},"Registro excluído.");
}
function download(name,data,type){const a=document.createElement("a");const url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function teacherImportAction(name){
  if(!canEdit||busy||!activeInstitution||current!=="teacherImport")return;
  if(teacherImportLoading||progress)return;
  if(name==="modeRegistry"||name==="modeAssignments"){
    const chosen=name==="modeRegistry"?"registry":"assignments";
    if(chosen!==teacherImportMode){teacherImportMode=chosen;resetTeacherImport();render();}
    return;
  }
  const template=importTemplate(teacherImportMode),headers=template.headers;
  if(name==="template"){download("modelo-professores-"+template.suffix+"-saberia.xlsx",buildManagerWorkbook([{name:"Professores",rows:[headers,headers.map(()=>"")]}]),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");return;}
  if(name==="templateCSV"){download("modelo-professores-"+template.suffix+"-saberia.csv",csvEncode([headers,headers.map(()=>"")]),"text/csv;charset=utf-8");return;}
  if(name==="example"){download("exemplo-professores-"+template.suffix+"-saberia.xlsx",buildManagerWorkbook([{name:"Professores",rows:template.example}]),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");return;}
  if(name==="discard"){resetTeacherImport();render();return;}
  if(name==="preview"){
    const file=root.querySelector("#teacherFile")?.files?.[0];
    if(!file)return toast("Selecione uma planilha CSV ou XLSX.","error");
    const snapshot=structuredClone(state),token=++importSerial,session=sessionSerial,serial=loadSerial,mode=teacherImportMode;
    teacherImportPreview=null;teacherImportLoading=true;teacherImportName=file.name;render();
    try{
      const rows=await readTeacherFile(file);
      if(token!==importSerial||session!==sessionSerial||serial!==loadSerial)return;
      const result=prepareImport(snapshot,rows,mode);
      if(planningFingerprint(snapshot)!==planningFingerprint(state))throw new Error("Os dados mudaram. Importe novamente.");
      teacherImportPreview={...result,sourceFingerprint:planningFingerprint(snapshot)};
    }catch(error){if(token===importSerial)teacherImportPreview={mode,errors:[error.message],warnings:[],summary:[],rows:[]};}
    finally{if(token===importSerial){teacherImportLoading=false;render();}}
    return;
  }
  if(name==="apply"&&teacherImportPreview&&teacherImportPreview.mode===teacherImportMode&&!teacherImportPreview.errors.length&&teacherImportPreview.state){
    const p=teacherImportPreview,session=sessionSerial,serial=loadSerial,institutionId=activeInstitution.id;
    if(p.sourceFingerprint!==planningFingerprint(state)){resetTeacherImport();render();return toast("Os dados mudaram. Importe novamente.","error");}
    const registry=p.mode==="registry";
    if(!confirm(registry?"Confirmar o cadastro de professores e disciplinas no período selecionado? Serão adicionadas associações, sem modificar turmas, distribuições ou aulas. Confira os avisos e a lista de disciplinas antes de continuar.":"Confirmar a importação desta planilha com atribuições de aulas no período selecionado? Os vínculos não correspondentes e a grade salva serão mantidos."))return;
    teacherImportLoading=true;render();
    try{
      const latest=await portal.schedule(institutionId,activePeriod?.id);
      if(session!==sessionSerial||serial!==loadSerial||teacherImportPreview!==p)return;
      const remote={...defaults(),...(latest.exists()?latest.data().data:{})};
      if(planningFingerprint(remote)!==p.sourceFingerprint){resetTeacherImport();render();return toast("Os dados no Firestore mudaram. Reabra a instituição e importe novamente.","error");}
      const saved=await commit(()=>{
        if(registry)state={...state,teachers:p.state.teachers,subjects:p.state.subjects};
        else state={...state,teachers:p.state.teachers,subjects:p.state.subjects,curriculum:p.state.curriculum};
      },registry?"Professores e disciplinas cadastrados/atualizados. Atribuições preservadas.":"Professores e distribuições importados.");
      if(saved){current="teachers";render();}
    }catch(error){toast("Falha ao confirmar a importação: "+friendlyAuthError(error),"error");}
    finally{if(session===sessionSerial&&serial===loadSerial){teacherImportLoading=false;render();}}
  }
}
async function action(name){
  if(!activeInstitution||busy||(!canEdit&&!(canManage&&activePeriod&&current==="reports"&&["export","csv"].includes(name))))return;
  if(["export","csv"].includes(name)&&draftStale)return toast("Recarregue o período antes de exportar.","error");
  if(name==="print"){if(current==="reports"){consultationFilters.mode="class";consultationFilters.classId=state.selectedClassId;current="consultation";render();}else window.print();}
  if(name==="export")download("saberia-horarios-backup.json",JSON.stringify({institutionId:activeInstitution.id,institutionName:activeInstitution.name,periodId:activePeriod?.id,periodName:activePeriod?.name,data:state},null,2),"application/json");
  if(name==="csv"){
    const rows=[["Turma","Disciplina","Professor","Dia","Período","Início","Término","Espaço"],...state.lessons.map(l=>[state.classes.find(x=>x.id===l.classId)?.name,state.subjects.find(x=>x.id===l.subjectId)?.name,state.teachers.find(x=>x.id===l.teacherId)?.name,state.days[l.day],state.slots[l.slot]?.name,state.slots[l.slot]?.start,state.slots[l.slot]?.end,spacesOf(state).find(x=>x.id===l.spaceId)?.name||""])];
    download("horarios.csv",csvEncode(rows),"text/csv;charset=utf-8");
  }
  if(name==="seed"){
    if(!canEdit)return;
    if(!confirm("Adicionar dados de demonstração ao período selecionado?"))return;
    if(state.teachers.length||state.classes.length||state.subjects.length)return toast("Já existem cadastros.");
    await commit(seed,"Demonstração adicionada.");
  }
  if(name==="clear"){
    if(!canEdit)return;
    if(!confirm("Apagar todos os dados do rascunho do período selecionado? Os outros períodos, a publicação vigente e o histórico não serão alterados."))return;
    await commit(()=>{state=defaults()},"Rascunho do período limpo.");
  }
  if(name==="generate")generate();

}
function seed(){
  if(state.teachers.length||state.classes.length||state.subjects.length)return toast("Já existem cadastros. Não foi possível inserir a demonstração.");
  const t1={id:crypto.randomUUID(),name:"Ana Martins",workload:20},t2={id:crypto.randomUUID(),name:"Carlos Souza",workload:20};state.teachers.push(t1,t2);
  const c1={id:crypto.randomUUID(),name:"Informática 1",course:"Técnico em Informática",shift:"Matutino"},c2={id:crypto.randomUUID(),name:"Informática 2",course:"Técnico em Informática",shift:"Matutino"};state.classes.push(c1,c2);
  const s1={id:crypto.randomUUID(),name:"Matemática",code:"MAT",workload:4,color:"#dce8ff",teacherId:t1.id},s2={id:crypto.randomUUID(),name:"Lógica de Programação",code:"LOG",workload:4,color:"#d8f4ed",teacherId:t2.id};state.subjects.push(s1,s2);
  const available=state.slots.map((x,i)=>x.break?null:i).filter(x=>x!==null);
  if(available.length&&state.days.length)state.lessons.push({id:crypto.randomUUID(),classId:c1.id,subjectId:s1.id,teacherId:t1.id,day:0,slot:available[0]});
  if(available.length&&(available.length>1||state.days.length>1))state.lessons.push({id:crypto.randomUUID(),classId:c1.id,subjectId:s2.id,teacherId:t2.id,day:state.days.length>1?1:0,slot:available[1]??available[0]});
}
function generate(){
  if(!canEdit||busy)return toast("Somente o Administrador Institucional pode gerar propostas.","error");
  current="planning";render();
}
function openDistribution(index=null){
  if(!canEdit||busy||progress)return;
  const row=index===null?{}:state.curriculum?.[index];if(!row)return;
  editing={type:"distribution",index};
  document.querySelector("#dialogTitle").textContent=index===null?"Adicionar distribuição":"Editar distribuição";
  document.querySelector("#dialogFields").innerHTML=distributionFields(state,row);
  document.querySelector("#dialogError").hidden=true;
  if(!dialog.open)dialog.showModal();
  const spaceMode=document.querySelector("#dist-space-mode"),picker=document.querySelector("#dist-space-picker"),spaceSelect=document.querySelector("#dist-space");
  if(spaceMode&&picker&&spaceSelect)spaceMode.onchange=()=>{const show=spaceMode.value==="specific";picker.hidden=!show;spaceSelect.disabled=!show;spaceSelect.required=show;};
  const subject=document.querySelector("#dist-subject"),teacher=document.querySelector("#dist-teacher");
  const refresh=()=>refreshSubjectTeacherOptions(state,teacher,subject);
  if(teacher)teacher.addEventListener("change",refresh);
  if(subject)subject.addEventListener("change",()=>{
    const sub=state.subjects.find(x=>x.id===subject.value);
    if(index===null&&sub){
      const count=document.querySelector("#dist-count");
      if(teacher&&!teacher.value&&state.teachers.some(t=>t.id===sub.teacherId))teacher.value=sub.teacherId;
      if(count&&!count.value&&Number(sub.workload)>0)count.value=sub.workload;
    }
    refresh();
  });
  refresh();
}
function openAvailability(id){
  if(!canEdit||busy||progress)return;
  const t=state.teachers.find(x=>x.id===id);if(!t)return;
  editing={type:"availability",id};
  document.querySelector("#dialogTitle").textContent="Disponibilidade docente";
  document.querySelector("#dialogFields").innerHTML=availabilityFields(state,t);
  document.querySelector("#dialogFields").querySelectorAll?.(".availability-cell input:not(:disabled)").forEach(input=>input.onchange=()=>{const text=input.parentElement.querySelector("span");if(text)text.textContent=input.checked?"Bloqueado":"Livre";});
  document.querySelector("#dialogError").hidden=true;
  if(!dialog.open)dialog.showModal();
}
async function planningAction(name,value){
  if(!canEdit||busy)return;
  if(name==="cancel"){resetPlanning();render();return;}
  if(progress)return;
  if(name==="add")return openDistribution();
  if(name==="edit")return openDistribution(Number(value));
  if(name==="delete"){
    const i=Number(value);if(!state.curriculum?.[i]||!confirm("Remover essa distribuição? As aulas já existentes não serão apagadas automaticamente."))return;
    await commit(()=>{state.curriculum.splice(i,1)},"Distribuição removida.");return;
  }
  if(name==="legacy"){
    if(state.curriculum?.length)return;
    if(!confirm("Copiar a carga padrão de cada disciplina para TODAS as turmas? Revise cada distribuição antes de gerar. Nenhuma aula será alterada."))return;
    await commit(()=>{state.curriculum=legacyCurriculum(state)},"Distribuições copiadas. Revise professor e carga por turma.");return;
  }
  if(name==="discard"){resetPlanning();render();return;}
  if(name==="diagnostic"){
    const currentProposal=proposal?.sourceFingerprint===planningFingerprint(state)?proposal:null;
    const diagnostic=anonymizedPlanningDiagnostic(state,currentProposal,planningMode);
    download(diagnostic.schema.replaceAll(".","_")+".json",JSON.stringify(diagnostic,null,2),"application/json");
    return;
  }
  if(name==="generate"){
    const snapshot=structuredClone(state);
    try{validateCalendar(snapshot.days,snapshot.slots);}catch(error){planError=error.message;render();return;}
    const deep=value==="deep",previous=proposal?.sourceFingerprint===planningFingerprint(snapshot)&&proposal.mode===planningMode?proposal:null;
    const seed=(deep||previous)?crypto.getRandomValues(new Uint32Array(1))[0]:0;
    proposal=null;planError="";progress={text:"Preparando…"};
    const token=++planToken,session=sessionSerial,serial=loadSerial,mode=planningMode;
    render();
    // Deixa a interface renderizar antes da busca limitada.
    await new Promise(r=>setTimeout(r,30));
    let lastProgress=0,lastStage="";
    try{
      const result=await generatePlan(snapshot,{preserve:mode==="preserve",optimizeExisting:mode==="optimize",maxMs:deep?120000:45000,attempts:deep?2048:512,seed,seedLessons:previous?.lessons,cancelled:()=>token!==planToken||session!==sessionSerial||serial!==loadSerial,onProgress:(placed,total,attempt,stage)=>{
        if(token!==planToken)return;const now=performance.now();if(stage===lastStage&&now-lastProgress<120&&stage!=="done")return;lastStage=stage;lastProgress=now;progress={text:placed+"/"+total+" aulas • "+(stage==="repair"?"Realocando aulas pendentes":stage==="done"?"Validando proposta":stage==="refine"?"Refinando a distribuição e as janelas":"tentativa "+attempt)};if(current==="planning")render();
      }});
      if(token!==planToken||!result)return;
      if(planningFingerprint(state)!==planningFingerprint(snapshot))throw new Error("Os dados foram alterados. Gere uma nova proposta.");
      proposal={...result,sourceFingerprint:planningFingerprint(snapshot),mode};previewClass=state.classes[0]?.id;
    }catch(error){if(token===planToken){planError=error.message;}}
    finally{if(token===planToken){progress=null;render();}}
    return;
  }
  if(name==="apply"&&proposal&&!proposal.noImprovement&&!proposal.strictBlocked){
    const p=proposal,session=sessionSerial,serial=loadSerial,institutionId=activeInstitution.id;
    if(p.sourceFingerprint!==planningFingerprint(state)){resetPlanning();render();return toast("A grade mudou. Gere uma nova proposta.","error");}
    if(!p.allocated)return toast("Não há aulas alocadas para aplicar.","error");
    // Compatibilidade: V23.1 mantém a antiga validação rígida; V23.2
    // trata as combinações como preferência, identificada pelas métricas.
    const errors=[...hardIssues(state,p.lessons,state.curriculum,{requireCurriculum:true}),...singleDayIssues(state,p.lessons),...(!Object.hasOwn(p.diagnostics||{},"preferredDays")?tripleDayIssues(state,p.lessons,state.curriculum):[])];
    if(errors.length)return toast("Proposta inválida: "+errors[0].message,"error");
    const blockCheck=blockStats(state,p.lessons,state.curriculum);
    if(blockCheck.preferredMatched!==p.lessons.length)return toast("Cada disciplina da turma deve ter toda a carga em um único bloco consecutivo no mesmo dia. Gere outra proposta.","error");
    if(!confirm((p.complete?"Aplicar a proposta de "+p.allocated+" aulas?":"Aplicar proposta PARCIAL? Faltarão "+(p.total-p.allocated)+" aulas.")+(p.mode==="optimize"?" A otimização pode realocar aulas já existentes.":"")+" Isso atualizará apenas o rascunho do período selecionado."))return;
    try{
      // Detecta mudanças persistidas desde a geração; não substitui o controle de acesso do Firestore.
      const latest=await portal.schedule(institutionId,activePeriod?.id);
      if(session!==sessionSerial||serial!==loadSerial||proposal!==p)return;
      const remote={...defaults(),...(latest.exists()?latest.data().data:{})};
      if(planningFingerprint(remote)!==p.sourceFingerprint){resetPlanning();render();return toast("Os dados no Firestore mudaram. Reabra a instituição e gere novamente.","error");}
      current="schedule";
      const saved=await commit(()=>{state.lessons=structuredClone(p.lessons)},p.complete?"Horário completo salvo.":"Horário parcial salvo. Confira as aulas pendentes.");
      if(!saved&&activeInstitution?.id===institutionId){current="planning";render();}
    }catch(error){toast("Não foi possível conferir os dados antes de aplicar: "+friendlyAuthError(error),"error");}
  }
}
async function importBackup(){
  if(!canEdit||busy)return toast("Somente o Administrador Institucional pode restaurar dados.","error");
  const file=root.querySelector("#importFile")?.files?.[0];if(!file)return toast("Selecione um arquivo JSON.","error");
  const institutionId=activeInstitution.id,serial=loadSerial,session=sessionSerial;
  try{
    const parsed=JSON.parse(await file.text());
    if(serial!==loadSerial||session!==sessionSerial||activeInstitution?.id!==institutionId)return;
    if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("Formato de backup inválido.");
    if(parsed.institutionId && parsed.institutionId !== activeInstitution.id) throw new Error("Este backup pertence a outra instituição. Selecione a instituição correta antes de restaurá-lo.");
    if(parsed.periodId && parsed.periodId!==activePeriod?.id)throw new Error("Este backup corresponde a outro período letivo.");
    const incoming=parsed.data||parsed;
    for(const key of ["teachers","classes","subjects","slots","days","lessons"])if(!Array.isArray(incoming[key]))throw new Error(`O backup não contém a lista ${key}.`);
    if("spaces" in incoming&&!Array.isArray(incoming.spaces))throw Error("Lista de espaços inválida no backup.");
    if(incoming.curriculum!=null&&!Array.isArray(incoming.curriculum))throw Error("Distribuição curricular inválida no backup.");
    for(const k of ["teachers","classes","subjects","lessons","spaces"]){
      const values=incoming[k]||[];if(values.some(x=>!x||typeof x!=="object"||typeof x.id!=="string"||!x.id)||new Set(values.map(x=>x.id)).size!==values.length)throw Error("Registros inválidos ou duplicados em "+k+".");
    }
    if(incoming.days.some(x=>typeof x!=="string"||!x.trim())||incoming.slots.some(x=>!x||typeof x!=="object"))throw Error("Calendário inválido no backup.");
    for(const l of incoming.lessons){
      if(!Number.isInteger(l.day)||!Number.isInteger(l.slot)||!incoming.days[l.day]||!incoming.slots[l.slot]||incoming.slots[l.slot].break||
       !incoming.teachers.some(t=>t.id===l.teacherId)||!incoming.classes.some(c=>c.id===l.classId)||!incoming.subjects.some(q=>q.id===l.subjectId))throw Error("O backup contém aulas sem cadastro ou período letivo válido.");
    }
    validateCalendar(incoming.days,incoming.slots);
    if(!confirm("Substituir todos os dados do período letivo selecionado pelo backup? A publicação oficial e o histórico não serão alterados."))return;
    await commit(()=>{state={...defaults(),...incoming}},"Backup restaurado e sincronizado.");
  }catch(error){toast(`Não foi possível restaurar o backup: ${error.message}`,"error")}
}

document.querySelector("#navigation").addEventListener("click",e=>{
 const toggle=e.target.closest("[data-nav-group]");
 if(toggle){if(canManage&&!busy&&activeInstitution){navOpenGroup=navOpenGroup===toggle.dataset.navGroup?"":toggle.dataset.navGroup;syncNavGroups();}return;}
 const b=e.target.closest("[data-view]");if(b&&!busy&&activeInstitution&&allowedView(b.dataset.view)){goView(b.dataset.view);document.querySelector("#sidebar").classList.remove("open")}
});
document.querySelector("#mobileMenu").onclick=()=>document.querySelector("#sidebar").classList.toggle("open");
document.querySelector("#backupBtn").onclick=()=>action("export");
document.querySelector("#reloadDraftBtn").onclick=()=>{
 if(!busy&&activeInstitution&&activePeriod&&canManage&&confirm("Recarregar o período com os dados mais recentes do servidor? Alterações não salvas serão descartadas."))selectPeriod(activePeriod.id,current);
};
dialog.querySelectorAll("[data-close-dialog]").forEach(b=>b.onclick=()=>{if(!busy)dialog.close()});
dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
dialog.addEventListener("close",()=>{editing=null});
dialog.addEventListener("click",e=>{if(e.target===dialog&&!busy)dialog.close()});

if(!portal){
  showGate("Abra o Horários pelo SABERIA","A sessão integrada não está disponível. Volte à página principal e acesse Horários pelo menu. Confira se os dois arquivos novos foram publicados.");
}else try{portal.subscribe(user=>{
  if(user) initializeUser(user);
  else {
    ++sessionSerial;++loadSerial;busy=false;resetRestricted();resetPlanning();resetReports();resetPublication();resetPeriodContext();
    if(dialog.open)dialog.close();editing=null;state=defaults();root.innerHTML="";
    currentUser=null;userProfile=null;managerScopeId=null;institutions=[];activeInstitution=null;canEdit=false;
    document.body.classList.remove("read-only");
    showGate("Sessão finalizada","Volte ao SABERIA e entre novamente pela página principal.");
  }
});
}catch(error){showGate("Sessão indisponível",friendlyAuthError(error));}
