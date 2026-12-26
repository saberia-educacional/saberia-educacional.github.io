import { defaults } from "./storage.js?v=2";
import { renderView, slotRow } from "./views.js?v=2";
import { bindSchedule } from "./schedule.js?v=2";
import { validate, validateCalendar, remapCalendar, slotsOverlap } from "./validation.js?v=2";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, collection, query, where,
  setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Mesmo projeto Firebase já utilizado pelo SABERIA principal.
const firebaseConfig = {
  apiKey: "AIzaSyC-G_n4I4NRieh7jYUfAsjVmu5Ls9Gl7olQ",
  authDomain: "saberia-e225b.firebaseapp.com",
  projectId: "saberia-e225b",
  storageBucket: "saberia-e225b.firebasestorage.app",
  messagingSenderId: "174749912967",
  appId: "1:174749912967:web:b1fa9432cff397db420d22",
  measurementId: "G-WQQ1YH8TN1"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const googleProvider = new GoogleAuthProvider();

let currentUser = null;
let userProfile = null;
let institutions = [];
let activeInstitution = null;
let canEdit = false;
let state = defaults();
let current = "dashboard";
let editing = null;
let busy = false;
let loadSerial = 0;
let sessionSerial = 0;
const root = document.querySelector("#viewRoot");
const dialog = document.querySelector("#editDialog");
const titles = {dashboard:"Painel geral",schedule:"Montar horários",teachers:"Professores",classes:"Turmas",subjects:"Disciplinas",settings:"Configurações",reports:"Relatórios e dados"};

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
function showGate(title, message, showLogin=false) {
  document.querySelector("#authGate").hidden = false;
  document.querySelector("#appShell").hidden = true;
  document.querySelector("#gateTitle").textContent = title;
  document.querySelector("#gateMessage").textContent = message;
  document.querySelector("#loginForm").hidden = !showLogin;
  document.querySelector("#googleLogin").hidden = !showLogin;
  document.querySelector("#gateLogout").hidden = !currentUser;
}
function showApplication() {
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
    "auth/unauthorized-domain":"Este domínio ainda não está autorizado no Firebase Authentication."
  };
  return messages[code] || error?.message || "Não foi possível concluir a operação.";
}

async function signInEmail(email, password) {
  const button = document.querySelector("#loginSubmit");
  button.disabled = true; button.textContent = "Entrando...";
  try { await signInWithEmailAndPassword(auth, email.trim(), password); }
  catch (error) { toast(friendlyAuthError(error), "error"); }
  finally { button.disabled = false; button.textContent = "Entrar no SABERIA"; }
}
document.querySelector("#loginForm").addEventListener("submit", e => {
  e.preventDefault();
  signInEmail(document.querySelector("#loginEmail").value, document.querySelector("#loginPassword").value);
});
document.querySelector("#googleLogin").addEventListener("click", async () => {
  try { await signInWithPopup(auth, googleProvider); }
  catch (error) { toast(friendlyAuthError(error), "error"); }
});
document.querySelector("#gateLogout").addEventListener("click", () => signOut(auth));
document.querySelector("#logoutBtn").addEventListener("click", () => signOut(auth));

async function getUserInstitutions(user) {
  const result = [];
  const seen = new Set();
  const addInstitution = async (id, membership=null) => {
    if (!id || seen.has(id)) return null;
    const snap = await getDoc(doc(db, "institutions", id));
    if (!snap.exists() || snap.data().status !== "aprovado") return null;
    seen.add(id);
    const institution={...snap.data(), id:snap.id, membershipId:membership?.id || null, memberRole:membership?.memberRole || null};
    result.push(institution);return institution;
  };

  if (userProfile?.role === "admin_geral") {
    const q = query(collection(db,"institutions"), where("status","==","aprovado"));
    const snaps = await getDocs(q);
    snaps.forEach(s => { if (!seen.has(s.id)) { seen.add(s.id); result.push({id:s.id,...s.data(),isGlobalAdminView:true}); } });
  } else {
    const membershipQuery = query(collection(db,"institution_memberships"), where("userId","==",user.uid), where("status","==","ativo"));
    const membershipSnaps = await getDocs(membershipQuery);
    for (const membershipDoc of membershipSnaps.docs) {
      const membership = {id:membershipDoc.id,...membershipDoc.data()};
      let institution;
      try{institution=await addInstitution(membership.institutionId, membership);}catch(error){if(error.code==="permission-denied")continue;throw error;}
      if(!institution || institution.managerUserId===user.uid)continue;
      // Índice de autorização com ID previsível. As regras verificam o vínculo original.
      const accessId = `${membership.institutionId}_${user.uid}`;
      await setDoc(doc(db,"institution_schedule_access",accessId), {
        institutionId:membership.institutionId,
        userId:user.uid,
        membershipId:membership.id,
        memberRole:membership.memberRole,
        status:"ativo",
        updatedAt:serverTimestamp()
      }, {merge:true});
    }
    const managedQuery = query(collection(db,"institutions"), where("managerUserId","==",user.uid), where("status","==","aprovado"));
    const managedSnaps = await getDocs(managedQuery);
    managedSnaps.forEach(s => {
      if (!seen.has(s.id)) { seen.add(s.id); result.push({id:s.id,...s.data(),isInstitutionManager:true}); }
    });
  }
  return result.sort((a,b)=>(a.name||"").localeCompare(b.name||"","pt-BR"));
}

async function initializeUser(user) {
  currentUser = user;
  if(dialog.open)dialog.close();
  root.innerHTML="";
  showGate("Validando acesso","Verificando sua conta e seus vínculos.");
  userProfile = null;
  institutions = [];
  activeInstitution = null;
  canEdit = false;
  state = defaults();
  const session = ++sessionSerial;
  ++loadSerial;
  busy=false;
  try {
    const profileSnap = await getDoc(doc(db,"users",user.uid));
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
    const foundInstitutions = await getUserInstitutions(user);
    if(session!==sessionSerial)return;
    institutions = foundInstitutions;
    if (!institutions.length) {
      showGate("Nenhuma instituição vinculada", "Sua conta está aprovada, mas ainda não possui vínculo ativo com uma instituição. Solicite ao Administrador Institucional um convite ou peça ao Administrador Geral para verificar seu vínculo.");
      return;
    }
    showApplication();
    populateInstitutionSelector();
    await selectInstitution(institutions[0].id);
  } catch (error) {
    if(session!==sessionSerial)return;
    console.error("Falha ao inicializar o SABERIA HORÁRIOS:", error);
    showGate("Não foi possível carregar seus dados", `${friendlyAuthError(error)} Atualize a página. Se o problema continuar, confira as regras do Firestore.`);
  }
}

function populateInstitutionSelector() {
  const select = document.querySelector("#institutionSelector");
  select.innerHTML = institutions.map(i=>`<option value="${escapeAttr(i.id)}">${escapeHtml(i.name||"Instituição")}</option>`).join("");
  select.hidden = institutions.length < 2;
  select.onchange = () => selectInstitution(select.value);
}
async function selectInstitution(institutionId) {
  if(busy)return;
  const institution=institutions.find(i=>i.id===institutionId);
  if(!institution)return;
  const serial=++loadSerial, session=sessionSerial;
  activeInstitution=null; canEdit=false; state=defaults();
  if(dialog.open)dialog.close();
  editing=null;
  document.body.classList.add("read-only");
  const selector=document.querySelector("#institutionSelector"); selector.disabled=true;
  document.querySelector("#backupBtn").disabled=true;
  document.querySelector("#institutionName").textContent=institution.name||"Instituição";
  document.querySelector("#currentUserName").textContent=userProfile?.name||currentUser.email||"Usuário";
  document.querySelector("#sidebarStatus").textContent="Carregando instituição";
  setSaveState("● Carregando dados...");
  root.innerHTML='<div class="notice">Carregando os horários da instituição…</div>';
  try {
    const scheduleSnap=await getDoc(doc(db,"institution_schedules",institutionId));
    if(serial!==loadSerial||session!==sessionSerial)return;
    if(scheduleSnap.exists()){
      state={...defaults(),...(scheduleSnap.data().data||{})};
      for(const k of ["teachers","classes","subjects","slots","days","lessons"])if(!Array.isArray(state[k]))throw new Error("Dados acadêmicos inválidos na instituição.");
    }
    activeInstitution=institution;
    canEdit=userProfile?.role==="admin_geral"||institution.managerUserId===currentUser.uid;
    document.body.classList.toggle("read-only",!canEdit);
    document.querySelector("#sidebarStatus").textContent=canEdit?"Edição institucional habilitada":"Acesso de consulta";
    document.querySelector("#backupBtn").disabled=false;
    current="dashboard"; render();
    setSaveState(scheduleSnap.exists()?"● Dados sincronizados com o Firestore":"● Nenhum horário cadastrado");
  }catch(error){
    if(serial!==loadSerial||session!==sessionSerial)return;
    activeInstitution=null;canEdit=false;state=defaults();
    setSaveState("● Falha ao carregar",true);
    root.innerHTML='<div class="notice">Não foi possível carregar os horários. <button type="button" class="btn btn-light" id="retryLoad">Tentar novamente</button></div>';
    root.querySelector("#retryLoad").onclick=()=>selectInstitution(institutionId);
    toast("Não foi possível carregar: "+friendlyAuthError(error),"error");
  }finally{if(serial===loadSerial&&session===sessionSerial)selector.disabled=false;}
}
function escapeHtml(value) { return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function escapeAttr(value) { return escapeHtml(value).replace(/`/g,"&#96;"); }

// Todas as alterações passam por uma gravação confirmada. Em caso de falha,
// reverte-se a interface para o último estado conhecido, sem fingir sucesso.
async function commit(change,successMessage){
  if(!activeInstitution||!canEdit||busy)return false;
  const institutionId=activeInstitution.id, uid=currentUser.uid, session=sessionSerial, serial=loadSerial;
  const before=structuredClone(state);
  busy=true;
  document.querySelector("#institutionSelector").disabled=true;
  document.querySelector("#dialogSave").disabled=true;
  try {
    change();
    const payload=JSON.parse(JSON.stringify(state));
    setSaveState("● Salvando na nuvem...");
    root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
    await setDoc(doc(db,"institution_schedules",institutionId),{institutionId,data:payload,updatedAt:serverTimestamp(),updatedBy:uid},{merge:true});
    if(session!==sessionSerial||serial!==loadSerial)return false;
    setSaveState("● Salvo no Firestore");
    if(successMessage)toast(successMessage);
    return true;
  }catch(error){
    if(session!==sessionSerial||serial!==loadSerial)return false;
    state=before;
    setSaveState("● Erro ao salvar",true);
    toast("Não foi possível salvar: "+friendlyAuthError(error),"error");
    return false;
  }finally{
    if(session===sessionSerial&&serial===loadSerial){
      busy=false;
      document.querySelector("#institutionSelector").disabled=false;
      document.querySelector("#dialogSave").disabled=false;
      render();
    }
  }
}
function render() {
  if (!activeInstitution || busy) return;
  document.querySelector("#pageTitle").textContent = titles[current];
  document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===current));
  root.innerHTML = (!canEdit ? '<div class="notice readonly-notice">Você está no modo de consulta. Para cadastrar ou alterar horários, solicite ao Administrador Institucional a permissão de gestão.</div>' : '') + renderView(current,state,validate(state),canEdit);
  bindCommon();
  if (current === "schedule") bindSchedule(root,state,{commit,toast,openLesson,generate,canEdit:()=>canEdit&&!busy});
}
function bindCommon(){
  root.querySelector("#importBtn")?.addEventListener("click",importBackup);
  root.querySelector("#tableSearch")?.addEventListener("input",e=>{
    const term=e.target.value.toLocaleLowerCase("pt-BR");
    root.querySelectorAll(".data-table tbody tr").forEach(row=>row.hidden=!row.textContent.toLocaleLowerCase("pt-BR").includes(term));
  });
  root.querySelector("#classFilter")?.addEventListener("change",e=>{state.selectedClassId=e.target.value;render()});
  root.querySelector("#settingsForm")?.addEventListener("submit",e=>{e.preventDefault();saveSettings()});
}
root.addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(!b||busy||!activeInstitution)return;
  if(b.dataset.view){current=b.dataset.view;render();}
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
async function saveSettings(){
  if(!canEdit||busy)return;
  const days=(root.querySelector("#daysInput")?.value||"").split(",").map(x=>x.trim()).filter(Boolean);
  const rows=[...root.querySelectorAll("#slotRows tr")];
  const slots=rows.map(row=>{
    const get=k=>row.querySelector('[data-slot-field="'+k+'"]').value;
    return {name:get("name").trim(),start:get("start"),end:get("end"),break:get("break")==="true"};
  });
  const indices=rows.map(row=>row.dataset.slotIndex===""?null:Number(row.dataset.slotIndex));
  try {
    validateCalendar(days,slots);
    const lessons=remapCalendar(state,days,slots,indices);
    const saved=await commit(()=>{state.days=days;state.slots=slots;state.lessons=lessons},"Configurações salvas e sincronizadas.");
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
    teachers:[["name","Nome completo","text"],["registration","Matrícula/identificação","text"],["subjects","Disciplinas (separadas por vírgula)","text"],["workload","Carga horária semanal (aulas)","number"],["shifts","Turnos disponíveis (matutino, vespertino, noturno)","text"]],
    classes:[["name","Identificação da turma","text"],["course","Curso","text"],["period","Série/período","text"],["shift","Turno","select","Matutino|Matutino;Vespertino|Vespertino;Noturno|Noturno"],["students","Quantidade de alunos","number"]],
    subjects:[["name","Nome da disciplina","text"],["code","Sigla","text"],["workload","Aulas semanais previstas","number"],["teacherId","Professor responsável","select",state.teachers.map(t=>[t.id,t.name])],["color","Cor de identificação","color"]]
  };
  const cfg=configs[type]; if(!cfg)return;
  document.querySelector("#dialogTitle").textContent=(id?"Editar ":"Cadastrar ")+({teachers:"professor",classes:"turma",subjects:"disciplina"}[type]);
  document.querySelector("#dialogFields").innerHTML='<div class="form-grid">'+cfg.map(([key,label,kind,opts])=>{
    const val=old[key]??(key==="color"?"#dce8ff":"");
    const input=kind==="select"?`<select name="${key}"><option value="">Selecione</option>${(Array.isArray(opts)?opts:(opts||"").split(";").filter(Boolean).map(o=>o.split("|"))).map(([v,l])=>{return `<option value="${escapeAttr(v)}" ${v===val?"selected":""}>${escapeHtml(l)}</option>`}).join("")}</select>`:`<input name="${key}" type="${kind}" value="${escapeAttr(val)}" ${kind==="number"?'min="0"':''} ${key==="name"?"required":""}>`;
    return `<div class="form-field"><label>${label}</label>${input}</div>`;
  }).join("")+'</div>';
  document.querySelector("#dialogError").hidden=true;
  if(!dialog.open)dialog.showModal();
}
function openLesson(lesson=null,defaultsForCell={}) {
  if (!canEdit||busy) return toast("Seu perfil permite consultar, mas não alterar horários.","error");
  if(!state.classes.length||!state.subjects.length||!state.teachers.length)return toast("Cadastre uma turma, um professor e uma disciplina antes de adicionar aula.","error");
  if(!state.days.length||!state.slots.some(x=>!x.break))return toast("Configure os dias e períodos de aula.","error");
  editing={type:"lesson",id:lesson?.id};
  const teacherOpts=state.teachers.map(t=>`<option value="${escapeAttr(t.id)}" ${lesson?.teacherId===t.id?"selected":""}>${escapeHtml(t.name)}</option>`).join("");
  const classOpts=state.classes.map(t=>`<option value="${escapeAttr(t.id)}" ${(lesson?.classId||state.selectedClassId)===t.id?"selected":""}>${escapeHtml(t.name)}</option>`).join("");
  const subjectOpts=state.subjects.map(t=>`<option value="${escapeAttr(t.id)}" ${lesson?.subjectId===t.id?"selected":""}>${escapeHtml(t.name)}</option>`).join("");
  document.querySelector("#dialogTitle").textContent=lesson?"Editar aula":"Adicionar aula";
  document.querySelector("#dialogFields").innerHTML=`<div class="form-grid"><div class="form-field"><label>Turma</label><select name="classId" required>${classOpts}</select></div><div class="form-field"><label>Disciplina</label><select name="subjectId" required>${subjectOpts}</select></div><div class="form-field"><label>Professor</label><select name="teacherId" required>${teacherOpts}</select></div><div class="form-field"><label>Dia</label><select name="day">${state.days.map((d,i)=>`<option value="${i}" ${(lesson?.day??defaultsForCell.day)===i?"selected":""}>${escapeHtml(d)}</option>`).join("")}</select></div><div class="form-field"><label>Horário</label><select name="slot">${state.slots.map((s,i)=>s.break?"":`<option value="${i}" ${(lesson?.slot??defaultsForCell.slot)===i?"selected":""}>${escapeHtml(s.name)} (${escapeHtml(s.start)}–${escapeHtml(s.end)})</option>`).join("")}</select></div></div>`;
  document.querySelector("#dialogError").hidden=true;
  if(!dialog.open)dialog.showModal();
}

document.querySelector("#editForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!editing||busy||!canEdit)return;
  const feedback=document.querySelector("#dialogError"); feedback.hidden=true;
  const target={...editing},obj=Object.fromEntries(new FormData(e.target).entries());
  if(target.type==="lesson"){
    obj.day=Number(obj.day);obj.slot=Number(obj.slot);
    if(!state.days[obj.day]||!state.slots[obj.slot]||state.slots[obj.slot].break)return toast("Selecione um período de aula válido.","error");
  }else{
    if(!obj.name?.trim())return toast("Informe o nome do registro.","error");
    obj.name=obj.name.trim();
    for(const key of ["workload","students"])if(key in obj)obj[key]=obj[key]===""?"":Number(obj[key]);
  }
  const key=target.type==="lesson"?"lessons":target.type;
  const saved=await commit(()=>{
    if(target.id){const record=state[key].find(x=>x.id===target.id);if(!record)throw new Error("Registro não encontrado.");Object.assign(record,obj);}
    else state[key].push({id:crypto.randomUUID(),...obj});
  },target.type==="lesson"?"Aula salva.":"Registro salvo.");
  if(saved&&dialog.open){dialog.close();editing=null;}else if(dialog.open){feedback.textContent="O registro não foi gravado. Confira a conexão e as permissões no Firestore e tente novamente.";feedback.hidden=false;}
});
async function removeRecord(type,id){
  if(!canEdit||busy)return;
  const key={teachers:"teacherId",classes:"classId",subjects:"subjectId"}[type];
  if(state.lessons.some(l=>l[key]===id)||(type==="teachers"&&state.subjects.some(sub=>sub.teacherId===id)))return toast("Este cadastro está em uso. Remova ou altere as aulas e disciplinas relacionadas antes de excluí-lo.","error");
  if(!confirm("Excluir este registro?"))return;
  await commit(()=>{state[type]=state[type].filter(x=>x.id!==id)},"Registro excluído.");
}
function download(name,data,type){const a=document.createElement("a");const url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function action(name){
  if(!activeInstitution||busy)return;
  if(name==="print")window.print();
  if(name==="export")download("saberia-horarios-backup.json",JSON.stringify({institutionId:activeInstitution.id,institutionName:activeInstitution.name,data:state},null,2),"application/json");
  if(name==="csv"){
    const rows=[["Turma","Disciplina","Professor","Dia","Período","Início","Término"],...state.lessons.map(l=>[state.classes.find(x=>x.id===l.classId)?.name,state.subjects.find(x=>x.id===l.subjectId)?.name,state.teachers.find(x=>x.id===l.teacherId)?.name,state.days[l.day],state.slots[l.slot]?.name,state.slots[l.slot]?.start,state.slots[l.slot]?.end])];
    download("horarios.csv",rows.map(r=>r.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(";")).join("\n"),"text/csv;charset=utf-8");
  }
  if(name==="seed"){
    if(!canEdit)return;
    if(!confirm("Adicionar dados de demonstração à instituição atual?"))return;
    if(state.teachers.length||state.classes.length||state.subjects.length)return toast("Já existem cadastros.");
    await commit(seed,"Demonstração adicionada.");
  }
  if(name==="clear"){
    if(!canEdit)return;
    if(!confirm("Apagar todos os dados de horários desta instituição? Esta ação afeta todos os usuários vinculados."))return;
    await commit(()=>{state=defaults()},"Dados da instituição apagados.");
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
async function generate(){
  if(!canEdit||busy)return toast("Somente o Administrador Institucional pode gerar propostas.","error");
  try{validateCalendar(state.days,state.slots)}catch(error){return toast(error.message,"error")}
  if(!state.classes.length||!state.subjects.length||!state.teachers.length)return toast("Cadastre professores, turmas e disciplinas antes de gerar.");
  const candidates=[];
  for(const c of state.classes)for(const s of state.subjects){const teacher=s.teacherId||state.teachers[0]?.id;for(let n=0;n<Math.min(+(s.workload||0),state.days.length*state.slots.filter(x=>!x.break).length);n++)candidates.push({classId:c.id,subjectId:s.id,teacherId:teacher})}
  const placed=[];
  for(const item of candidates){let found=false;for(let d=0;d<state.days.length&&!found;d++)for(let sl=0;sl<state.slots.length&&!found;sl++){if(state.slots[sl].break)continue;const clash=placed.some(x=>x.day===d&&slotsOverlap(state.slots[x.slot],state.slots[sl])&&(x.classId===item.classId||x.teacherId===item.teacherId));if(!clash){placed.push({id:crypto.randomUUID(),...item,day:d,slot:sl});found=true}}}
  if(!confirm(`O gerador encontrou ${placed.length} alocações possíveis. Substituir o horário atual por esta proposta?`))return;
  await commit(()=>{state.lessons=placed},"Proposta gerada. Revise os avisos antes de validar.");
}
async function importBackup(){
  if(!canEdit||busy)return toast("Somente o Administrador Institucional pode restaurar dados.","error");
  const file=root.querySelector("#importFile")?.files?.[0];if(!file)return toast("Selecione um arquivo JSON.","error");
  const institutionId=activeInstitution.id,serial=loadSerial,session=sessionSerial;
  try{
    const parsed=JSON.parse(await file.text());
    if(serial!==loadSerial||session!==sessionSerial||activeInstitution?.id!==institutionId)return;
    if(parsed.institutionId && parsed.institutionId !== activeInstitution.id) throw new Error("Este backup pertence a outra instituição. Selecione a instituição correta antes de restaurá-lo.");
    const incoming=parsed.data||parsed;
    for(const key of ["teachers","classes","subjects","slots","days","lessons"])if(!Array.isArray(incoming[key]))throw new Error(`O backup não contém a lista ${key}.`);
    validateCalendar(incoming.days,incoming.slots);
    if(!confirm("Substituir todos os dados atuais desta instituição pelo backup selecionado?"))return;
    await commit(()=>{state={...defaults(),...incoming}},"Backup restaurado e sincronizado.");
  }catch(error){toast(`Não foi possível restaurar o backup: ${error.message}`,"error")}
}

document.querySelector("#navigation").addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(b&&!busy&&activeInstitution){current=b.dataset.view;render();document.querySelector("#sidebar").classList.remove("open")}});
document.querySelector("#mobileMenu").onclick=()=>document.querySelector("#sidebar").classList.toggle("open");
document.querySelector("#backupBtn").onclick=()=>action("export");
dialog.querySelectorAll("[data-close-dialog]").forEach(b=>b.onclick=()=>{if(!busy)dialog.close()});
dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
dialog.addEventListener("close",()=>{editing=null});
dialog.addEventListener("click",e=>{if(e.target===dialog&&!busy)dialog.close()});

onAuthStateChanged(auth, user=>{
  if(user) initializeUser(user);
  else {
    ++sessionSerial;++loadSerial;busy=false;
    if(dialog.open)dialog.close();editing=null;state=defaults();root.innerHTML="";
    currentUser=null;userProfile=null;institutions=[];activeInstitution=null;canEdit=false;
    document.body.classList.remove("read-only");
    showGate("Entre no SABERIA HORÁRIOS","Use a mesma conta aprovada no SABERIA. O acesso depende de aprovação do Administrador Geral e de vínculo institucional ativo.",true);
  }
});
