import {renderPersonalDaily} from "./daily-ui.js?v=17";
import {heading,grid} from "./consultation.js?v=13";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const roleName=r=>({professor:"Professor",estudante:"Estudante",responsavel:"Responsável",gestor:"Gestor",profissional:"Profissional"})[r]||r||"—";
const name=(m)=>m?.userName||"Conta sem nome";
const byUser=(members,uid)=>members.find(m=>m.userId===uid&&m.status==="ativo")||members.find(m=>m.userId===uid);
const targetName=(s,l)=>l?(l.kind==="professor"?s.teachers:s.classes).find(x=>x.id===l.targetId)?.name||"Cadastro ausente no período":"Não vinculado";
const active=(m)=>m?.status==="ativo";

export function renderAcademic(s,period,members,links,connection,selectedId,guardianLinks,guardianConnection){
 const intro=`<div class="page-intro"><div><h2>Vínculos acadêmicos</h2><p>Associe contas a cadastros em ${esc(period?.name||"")}. Não altera a grade nem as publicações.</p></div><button class="btn btn-light" data-academic="reload">Atualizar</button></div>`;
 if(!period)return intro+'<div class="notice">Selecione um período letivo.</div>';
 if(connection!=="ready")return intro+`<div class="notice">${connection==="error"?"Não foi possível carregar os vínculos. Confira as permissões e a conexão.":"Carregando contas e vínculos acadêmicos…"}</div>`;
 const relevant=members.filter(m=>["professor","estudante","responsavel"].includes(m.memberRole)||links.some(l=>l.userId===m.userId));
 const selected=relevant.find(m=>m.id===selectedId);
 const link=selected?links.find(l=>l.userId===selected.userId):null;
 const title=(selected?.memberRole==="responsavel"?"Autorizações de estudantes":"Associação acadêmica");
 let detail="";
 if(selected){
  if(selected.memberRole==="responsavel"){
   const eligible=members.filter(m=>m.memberRole==="estudante"&&active(m)&&links.some(l=>l.userId===m.userId&&l.kind==="estudante"&&l.membershipId===m.id)&&!guardianLinks.some(g=>g.studentUserId===m.userId));
   const rows=guardianLinks.map(g=>{const student=byUser(members,g.studentUserId),l=links.find(x=>x.userId===g.studentUserId&&x.kind==="estudante");return `<tr><td>${esc(student?name(student):"Conta não localizada")}</td><td>${esc(targetName(s,l))}</td><td>${student&&active(student)&&l?.membershipId===g.studentMembershipId?"Vínculo cadastrado":"Vínculo indisponível"}</td><td><button class="btn btn-danger btn-small" data-academic="removeGuardian" data-id="${esc(g.studentUserId)}">Revogar</button></td></tr>`}).join("");
   detail=guardianConnection!=="ready"?`<div class="notice">${guardianConnection==="error"?"Falha ao consultar autorizações.":"Carregando autorizações…"}</div>`:
    `<p class="muted">Autorize apenas quando houver confirmação da responsabilidade pelo estudante.</p>
    <div class="toolbar"><label for="academicStudent">Estudante vinculado à turma</label><select id="academicStudent" class="field" ${!active(selected)||!eligible.length?"disabled":""}><option value="">Selecione</option>${eligible.map(m=>`<option value="${esc(m.id)}">${esc(name(m))} — ${esc(targetName(s,links.find(l=>l.userId===m.userId)))}${m.userEmail?" · "+esc(m.userEmail):""}</option>`).join("")}</select><button class="btn btn-primary" data-academic="addGuardian" ${!active(selected)||!eligible.length?"disabled":""}>Autorizar estudante</button></div>
    ${!eligible.length?'<p class="muted">Não há outro estudante ativo com associação à turma disponível. Vincule o estudante primeiro.</p>':""}
    <div class="planning-scroll"><table class="data-table"><thead><tr><th>Estudante</th><th>Turma</th><th>Situação</th><th>Ação</th></tr></thead><tbody>${rows||'<tr><td colspan="4">Nenhuma autorização cadastrada.</td></tr>'}</tbody></table></div>`;
  }else if(["professor","estudante"].includes(selected.memberRole)){
   const targets=selected.memberRole==="professor"?s.teachers:s.classes;
   const other=l=>l.kind==="professor"&&l.userId!==selected.userId&&members.some(m=>active(m)&&m.userId===l.userId&&m.memberRole==="professor"&&m.id===l.membershipId);
   const options=targets.map(t=>{const occupied=selected.memberRole==="professor"&&links.some(l=>other(l)&&l.targetId===t.id);return `<option value="${esc(t.id)}" ${link?.kind===selected.memberRole&&link.targetId===t.id?"selected":""} ${occupied?"disabled":""}>${esc(t.name)}${occupied?" — já associado":""}</option>`;}).join("");
   detail=`<div class="toolbar"><label for="academicTarget">${selected.memberRole==="professor"?"Cadastro docente":"Turma"}</label><select id="academicTarget" class="field" ${!active(selected)?"disabled":""}><option value="">Selecione</option>${options}</select><button class="btn btn-primary" data-academic="save" ${!active(selected)||!targets.length?"disabled":""}>Salvar vínculo</button>${link?'<button class="btn btn-danger" data-academic="remove">Desvincular</button>':""}</div>
   ${link?`<p class="muted">Vínculo atual: ${esc(targetName(s,link))}${link.kind!==selected.memberRole||link.membershipId!==selected.id?" (cadastro antigo — atualize o vínculo)":""}.</p>`:""}
   ${!targets.length?'<p class="muted">Cadastre os professores ou as turmas deste período primeiro.</p>':""}`;
  }else detail=link?'<div class="notice">O perfil atual não corresponde ao vínculo anterior.</div><button class="btn btn-danger" data-academic="remove">Desvincular</button>':'<div class="notice">Este perfil não possui associação acadêmica.</div>';
 }
 const editor=selected?`<section class="panel academic-editor"><div class="panel-head"><h3>${esc(title)}</h3><small>${active(selected)?"Conta ativa":"Conta inativa"}</small></div><strong>${esc(name(selected))}</strong><p class="muted">${esc(selected.userEmail||"")} · ${esc(roleName(selected.memberRole))}</p>${detail}</section>`:'<div class="notice">Escolha uma conta na lista abaixo para configurar seu acesso personalizado.</div>';
 const rows=relevant.map(m=>{
  const l=links.find(x=>x.userId===m.userId);
  const status=m.memberRole==="responsavel"?"Gerenciar autorizações":l?targetName(s,l):"Não vinculado";
  return `<tr><td><strong>${esc(name(m))}</strong><br><small class="muted">${esc(m.userEmail||"")}</small></td><td>${esc(roleName(m.memberRole))}</td><td>${active(m)?"Ativo":"Inativo"}</td><td>${esc(status)}</td><td><button class="btn btn-light btn-small" data-academic="select" data-id="${esc(m.id)}">${selectedId===m.id?"Selecionado":"Configurar"}</button></td></tr>`;
 }).join("");
 return intro+editor+`<section class="panel"><div class="panel-head"><h3>Contas institucionais</h3><small>${relevant.length} conta(s)</small></div><div class="toolbar"><input id="tableSearch" type="search" class="field" placeholder="Buscar nome, e-mail ou perfil"></div><div class="planning-scroll"><table class="data-table" id="academicMembersTable"><thead><tr><th>Usuário</th><th>Perfil</th><th>Situação</th><th>Associação</th><th>Ação</th></tr></thead><tbody>${rows||'<tr><td colspan="5">Nenhum professor, estudante ou responsável vinculado à instituição.</td></tr>'}</tbody></table></div></section><p class="muted">Somente contas ativas podem receber novas associações. Professores e estudantes sem vínculo continuam podendo consultar a grade oficial geral.</p>`;
}
function minutes(value){const [h,m]=String(value||"").split(":").map(Number);return Number.isFinite(h)&&Number.isFinite(m)?h*60+m:0;}
function hoursLabel(n){return Math.floor(n/60)+"h"+(n%60?" "+n%60+"min":"");}
export function personalSelection(publication,role,links,selectedUid){
 if(!publication||publication.status!=="publicado"||!publication.data)return null;
 const valid=links.filter(l=>role==="responsavel"?l.kind==="estudante":l.kind===role);
 const link=valid.find(x=>x.userId===selectedUid)||valid[0];if(!link)return null;
 const s=publication.data,mode=link.kind==="professor"?"teacher":"class";
 const target=(mode==="teacher"?s.teachers:s.classes).find(x=>x.id===link.targetId);
 if(!target)return {link,s,mode,target:null,lessons:[]};
 const lessons=s.lessons.filter(l=>mode==="teacher"?l.teacherId===target.id:l.classId===target.id);
 return {link,s,mode,target,lessons};
}
export function renderPersonal(inst,period,role,publication,publicationConnection,links,personalConnection,selectedUid,logo,manager=false,daily=null){
 const intro=`<div class="report-controls"><div class="page-intro"><div><h2>Meu horário</h2><p>Grade oficial personalizada — ${esc(period?.name||"selecione o período")}</p></div><button class="btn btn-light" data-personal="refresh">Atualizar</button><button class="btn btn-light" data-personal="general">Horários oficiais</button>${manager&&period?'<button class="btn btn-light" data-personal="manage">Gerenciar vínculos</button>':""}</div></div>`;
 if(!["professor","estudante","responsavel"].includes(role))return intro+'<div class="notice">Esta conta não possui perfil institucional de professor, estudante ou responsável. Use a consulta geral dos horários oficiais. Para associação acadêmica, procure o gestor.</div>';
 if(!period)return intro+'<div class="notice">Nenhum período com horário oficial disponível. Aguarde a publicação institucional.</div>';
 if(personalConnection!=="ready")return intro+`<div class="notice">${personalConnection==="error"?"Não foi possível confirmar sua associação. Atualize ou procure o gestor.":"Verificando seus vínculos acadêmicos…"}</div>`;
 if(!links.length)return intro+`<div class="notice">${role==="responsavel"?"Nenhum estudante autorizado e com associação acadêmica ativa neste período. Solicite ao gestor o vínculo com o estudante.":"Sua conta ainda não está associada ao cadastro acadêmico deste período. Solicite ao Administrador Institucional o vínculo com "+(role==="professor"?"o cadastro docente.":"sua turma.")}</div>`;
 if(publicationConnection!=="ready")return intro+'<div class="notice">Aguardando confirmação da grade oficial pelo servidor.</div>';
 if(!publication||publication.status!=="publicado")return intro+'<div class="notice">Nenhum horário oficial publicado para este período ou a publicação foi retirada.</div>';
 const result=personalSelection(publication,role,links,selectedUid);
 if(!result)return intro+'<div class="notice">Nenhuma associação válida neste período.</div>';
 const {link,s,mode,target,lessons}=result;
 const chooser=role==="responsavel"?`<div class="toolbar report-controls"><label for="personalStudent">Estudante autorizado</label><select id="personalStudent" class="field">${links.map(l=>`<option value="${esc(l.userId)}" ${l.userId===link.userId?"selected":""}>${esc(l.memberName||"Estudante autorizado")}</option>`).join("")}</select></div>`:"";
 const dated=daily?renderPersonalDaily(inst,period,publication,daily.connection,daily.events,daily.date,mode,link.targetId,logo):"";
 if(!target||!lessons.length)return intro+chooser+dated+'<div class="notice">O cadastro associado não possui aulas nesta publicação oficial. Aguarde a próxima revisão ou procure o gestor.</div>';
 const totalMinutes=lessons.reduce((n,l)=>{const slot=s.slots[l.slot];return n+(slot?Math.max(0,minutes(slot.end)-minutes(slot.start)):0)},0);
 const label=mode==="teacher"?target.name:role==="responsavel"?(link.memberName||"Estudante")+" — "+target.name:target.name;
 const subjects=new Set(lessons.map(l=>l.subjectId)),classes=new Set(lessons.map(l=>l.classId)),teachers=new Set(lessons.map(l=>l.teacherId));
 const stat=(value,text)=>`<div class="stat-card"><div class="stat-value">${esc(value)}</div><div class="stat-label">${esc(text)}</div></div>`;
 const stats=`<div class="stats report-controls">${stat(lessons.length,"Aulas semanais publicadas")}${stat(hoursLabel(totalMinutes),"Tempo semanal de aula")}${stat(subjects.size,"Disciplinas")}${stat(mode==="teacher"?classes.size:teachers.size,mode==="teacher"?"Turmas":"Professores")}</div>`;
 const title=mode==="teacher"?"Horário individual do professor":role==="responsavel"?"Horário do estudante autorizado":"Horário individual do estudante";
 return intro+chooser+dated+stats+`<div class="toolbar report-controls"><span class="muted">Revisão oficial ${esc(publication.revision)}</span><button class="btn btn-primary" data-personal="print">Imprimir / Salvar PDF</button></div><div class="consultation-output"><section class="report-print-sheet">${heading(inst+" — "+publication.period+" • Rev. "+publication.revision,title,label+" • "+lessons.length+" aula(s) semanais",logo)}${grid(s,lessons,mode)}</section></div>`;
}
