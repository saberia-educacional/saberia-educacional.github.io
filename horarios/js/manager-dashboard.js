// V16 — indicadores derivados exclusivamente dos dados do período selecionado.
// Não escreve no Firestore e distingue rascunho semanal de ocorrências oficiais.
import {available,shiftName,slotShift,SHIFT_LABELS,teacherLimit,lessonKey,inspectCurriculum} from "./planner.js?v=10";
import {validate} from "./validation.js?v=23.3.1";
import {activeEvents,eventInfo} from "./daily.js?v=17";
import {heading} from "./consultation.js?v=13";

const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const list=v=>Array.isArray(v)?v:[];
const fmt=v=>v===null||v===undefined?"—":typeof v==="number"?v.toLocaleString("pt-BR"):String(v);
const pct=(n,d)=>d>0?Math.round(n/d*100):null;
const cellKey=l=>l.day+":"+l.slot;
const sortName=(a,b)=>String(a.name).localeCompare(String(b.name),"pt-BR");
const sum=(rows,k)=>rows.reduce((n,r)=>n+(r[k]||0),0);
const countBy=(rows,field)=>{const map=new Map();for(const r of rows){const k=r[field];if(!map.has(k))map.set(k,[]);map.get(k).push(r);}return map;};
const slotGrid=s=>s.days.flatMap((name,day)=>s.slots.flatMap((slot,i)=>slot.break?[]:[{name,day,slot:i,shift:slotShift(slot)}]));
function occupancy(cells,lessons){
 const keys=new Set(cells.map(cellKey)),used=new Set(lessons.map(cellKey).filter(k=>keys.has(k))).size;
 return {available:keys.size,occupied:used,free:keys.size-used,occupancy:pct(used,keys.size)};
}
function demandRows(s){
 const rows=list(s.curriculum);
 // Cargas não configuradas ou inconsistentes nunca são apresentadas como zero.
 const errors=Array.isArray(s.curriculum)?inspectCurriculum(s,rows):[];
 const defined=Array.isArray(s.curriculum)&&rows.length>0&&errors.length===0;
 const counts=new Map();
 for(const l of s.lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);counts.set(k,(counts.get(k)||0)+1);}
 return {defined,errors,rows:defined?rows.map(r=>{const planned=Number(r.workload),allocated=counts.get(lessonKey(r.classId,r.subjectId,r.teacherId))||0;return {...r,planned,matched:Math.min(allocated,planned),pending:Math.max(0,planned-allocated)};}):[]};
}
function allocationFor(id,byDemand,byLesson,defined){
 const assigned=byDemand.get(id)||[],lessons=byLesson.get(id)||[];
 // Sem distribuição específica para este professor/turma, não inferir carga.
 const known=defined&&assigned.length>0;
 return {allocated:lessons.length,planned:known?sum(assigned,"planned"):null,pending:known?sum(assigned,"pending"):null,extra:defined?lessons.length-sum(assigned,"matched"):null,lessons};
}
function occurrenceMetrics(publication,pubConnection,dailyConnection,events){
 if(pubConnection!=="ready")return {state:pubConnection,revision:null,counts:null,rows:[]};
 if(publication?.status!=="publicado"||!publication.data)return {state:"unpublished",revision:publication?.revision||null,counts:null,rows:[]};
 if(dailyConnection!=="ready")return {state:dailyConnection,revision:publication.revision,counts:null,rows:[]};
 const s=publication.data,active=activeEvents(list(events));
 const replacementRefs=new Set(active.filter(e=>e.type==="repor").map(e=>e.ref));
 const counts={cancelled:0,pending:0,replacements:0,substitutions:0,moved:0};
 const rows=[],teacherTotals=new Map(),classTotals=new Map();
 const tally=(map,id,name,e,pending)=>{
  if(!map.has(id))map.set(id,{name,cancelled:0,pending:0,replacements:0,substitutions:0,moved:0});
  const r=map.get(id);
  if(e.type==="cancelar"){r.cancelled++;if(pending)r.pending++;}
  else if(e.type==="repor")r.replacements++;
  else if(e.type==="substituir")r.substitutions++;
  else if(e.type==="remanejar")r.moved++;
 };
 for(const e of active){
  const info=eventInfo(s,e);if(!info)continue;
  const pending=e.type==="cancelar"&&!replacementRefs.has(e.id);
  if(e.type==="cancelar"){counts.cancelled++;if(pending)counts.pending++;}
  if(e.type==="repor")counts.replacements++;
  if(e.type==="substituir")counts.substitutions++;
  if(e.type==="remanejar")counts.moved++;
  tally(teacherTotals,info.lesson.teacherId,info.originalTeacher,e,pending);
  tally(classTotals,info.lesson.classId,info.className,e,pending);
  rows.push({type:({cancelar:pending?"Cancelamento sem reposição":"Cancelamento com reposição agendada",repor:"Reposição agendada",substituir:"Substituição",remanejar:"Remanejamento"})[e.type]||e.type,sourceDate:e.sourceDate,targetDate:e.type==="cancelar"?"":e.targetDate,className:info.className,subject:info.subjectName,originalTeacher:info.originalTeacher,teacher:e.type==="cancelar"?"":e.teacherName,space:e.type==="cancelar"?"":e.spaceName});
 }
 rows.sort((a,b)=>String(a.sourceDate).localeCompare(String(b.sourceDate))||a.className.localeCompare(b.className,"pt-BR"));
 return {state:"ready",revision:publication.revision,counts,rows,teacherTotals:[...teacherTotals.values()].sort(sortName),classTotals:[...classTotals.values()].sort(sortName)};
}
export function managerMetrics({state:s,period,publication,publicationConnection,dailyConnection,events,requests,requestConnection,draftChanged=false}){
 const grid=slotGrid(s),demand=demandRows(s),byTeacher=countBy(s.lessons,"teacherId"),byClass=countBy(s.lessons,"classId"),bySpace=countBy(s.lessons,"spaceId");
 const teacherDem=countBy(demand.rows,"teacherId"),classDem=countBy(demand.rows,"classId");
 const teachers=s.teachers.map(t=>{
  const {lessons,...allocation}=allocationFor(t.id,teacherDem,byTeacher,demand.defined);
  const cap=teacherLimit(t),limit=Number.isFinite(cap)?cap:null,occ=occupancy(grid.filter(c=>available(t,c.day,c.slot,s)),lessons);
  return {name:t.name,...allocation,limit,excess:limit===null?null:Math.max(0,allocation.allocated-limit),...occ};
 }).sort(sortName);
 const classes=s.classes.map(c=>{
  const {lessons,...allocation}=allocationFor(c.id,classDem,byClass,demand.defined);
  const shift=shiftName(c.shift),occ=shift?occupancy(grid.filter(x=>x.shift===shift),lessons):{available:null,occupied:null,free:null,occupancy:null};
  return {name:c.name,shift:shift||"Não definido",...allocation,...occ};
 }).sort(sortName);
 const spaces=list(s.spaces).filter(x=>x.active!==false).map(x=>({name:x.name,type:x.type,...occupancy(grid.filter(c=>available(x,c.day,c.slot,s)),bySpace.get(x.id)||[])})).sort(sortName);
 const shifts=SHIFT_LABELS.map(shift=>{const items=classes.filter(x=>x.shift===shift),available=sum(items,"available"),occupied=sum(items,"occupied");return {shift,available,occupied,occupancy:pct(occupied,available)};});
 const req=requestConnection==="ready"?{pending:0,approved:0,rejected:0,withdrawn:0}:null;
 if(req)for(const r of list(requests)){
  if(r.status==="pendente")req.pending++;else if(r.status==="aprovada")req.approved++;else if(r.status==="recusada")req.rejected++;else if(r.status==="retirada")req.withdrawn++;
 }
 const planned=demand.defined?sum(demand.rows,"planned"):null,matched=demand.defined?sum(demand.rows,"matched"):null;
 const pending=demand.defined?sum(demand.rows,"pending"):null;
 const issues=validate(s);
 const occurrences=occurrenceMetrics(publication,publicationConnection,dailyConnection,events);
 const published=publicationConnection==="ready"&&publication?.status==="publicado";
 return {period:period?.name||"",periodStatus:period?.status||"",teachers,classes,spaces,shifts,planned,matched,pending,allocated:s.lessons.length,extra:matched===null?null:s.lessons.length-matched,coverage:planned===null?null:pct(matched,planned),unplannedClasses:classes.filter(c=>c.planned===null).length,overloaded:teachers.filter(t=>t.excess>0).length,demandDefined:demand.defined,demandErrors:demand.errors,issues,requests:req,requestConnection,occurrences,publicationConnection,published,revision:published?publication.revision:null,draftChanged:published&&draftChanged};
}

const tabs=[["teachers","Docentes"],["classes","Turmas"],["spaces","Ambientes"],["occurrences","Ocorrências oficiais"],["requests","Solicitações"]];
const fields={
 teachers:[["name","Professor"],["planned","Previstas"],["allocated","Alocadas"],["pending","Pendentes"],["extra","Fora da previsão"],["limit","Limite semanal"],["excess","Excesso do limite"],["available","Períodos disponíveis"],["free","Períodos livres"]],
 classes:[["name","Turma"],["shift","Turno"],["planned","Previstas"],["allocated","Alocadas"],["pending","Pendentes"],["extra","Fora da previsão"],["available","Períodos do turno"],["free","Períodos livres"]],
 spaces:[["name","Ambiente"],["type","Tipo"],["available","Períodos disponíveis"],["occupied","Períodos ocupados"],["free","Períodos livres"],["occupancy","Ocupação (%)"]],
 occurrences:[["type","Ocorrência"],["sourceDate","Data original"],["targetDate","Nova data"],["className","Turma"],["subject","Disciplina"],["originalTeacher","Professor original"],["teacher","Professor designado"],["space","Ambiente"]]
};
const stateText=s=>({loading:"Aguardando confirmação do servidor…",offline:"Aguardando conexão com o servidor.",error:"Consulta indisponível. Atualize a página ou verifique a conexão.",unpublished:"Sem horário oficial publicado neste período."})[s]||"Informação indisponível.";
function rowsFor(m,key){return key==="occurrences"?m.occurrences.rows:m[key]||[];}
function table(m,key){return dataTable(fields[key],rowsFor(m,key));}
function dataTable(cols,rows){
 return '<div class="manager-table-wrap"><table class="data-table manager-table"><thead><tr>'+cols.map(([_,h])=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+cols.map(([k])=>'<td>'+esc(fmt(r[k]))+'</td>').join("")+'</tr>').join(""):'<tr><td colspan="'+cols.length+'">Nenhum registro neste período.</td></tr>')+'</tbody></table></div>';
}
const occurrenceColumns=[["name","Nome"],["cancelled","Canceladas"],["pending","Sem reposição"],["replacements","Reposições agendadas"],["substitutions","Substituídas"],["moved","Remanejadas"]];
function requestRows(m){return m.requests?[["Pendentes",m.requests.pending],["Aprovadas",m.requests.approved],["Recusadas",m.requests.rejected],["Retiradas",m.requests.withdrawn]]:[];}
function occurrenceRows(m){const c=m.occurrences.counts;return c?[["Cancelamentos ativos",c.cancelled],["Sem reposição agendada",c.pending],["Reposições agendadas",c.replacements],["Substituições",c.substitutions],["Remanejamentos",c.moved]]:[];}
function indicators(rows){return '<div class="manager-inline-stats">'+rows.map(([name,value])=>'<div><span>'+esc(name)+'</span><strong>'+esc(fmt(value))+'</strong></div>').join("")+'</div>';}
function detail(m,key){
 if(key==="requests")return m.requests?indicators(requestRows(m))+'<p class="muted">Solicitações de todo o período selecionado, inclusive revisões anteriores.</p>':'<div class="notice">'+esc(stateText(m.requestConnection))+'</div>';
 if(key==="occurrences")return m.occurrences.state==="ready"?'<p class="muted">Revisão oficial '+esc(m.occurrences.revision)+'. Reposições agendadas não comprovam que as aulas foram ministradas. Registros revogados não são contabilizados.</p>'+indicators(occurrenceRows(m))+'<details class="manager-occurrence-detail"><summary>Total por professor original</summary>'+dataTable(occurrenceColumns,m.occurrences.teacherTotals)+'</details><details class="manager-occurrence-detail"><summary>Total por turma</summary>'+dataTable(occurrenceColumns,m.occurrences.classTotals)+'</details>'+table(m,key):'<div class="notice">'+esc(stateText(m.occurrences.state))+'</div>';
 if(key==="teachers")return '<p class="muted">Aulas semanais do rascunho salvo. Períodos livres respeitam a disponibilidade cadastrada; não equivalem a horas contratuais. “—” indica dado não definido.</p>'+table(m,key);
 if(key==="classes")return '<p class="muted">Cargas da distribuição curricular e grade semanal do rascunho. Turmas sem distribuição ou turno definido não têm previsão ou ocupação presumidas.</p>'+table(m,key);
 return '<p class="muted">Ambientes ativos. Ocupação = períodos distintos reservados ÷ períodos disponíveis conforme cadastro. Reservas incompatíveis aparecem na verificação da grade.</p>'+table(m,key);
}
function nav(label,view,primary=false){return '<button type="button" class="btn '+(primary?"btn-primary":"btn-light")+'" data-view="'+view+'">'+esc(label)+'</button>';}
function publicationLabel(m){
 if(m.publicationConnection!=="ready")return stateText(m.publicationConnection);
 return m.published?"Publicado · Revisão "+m.revision:"Não publicado";
}
function priorityRows(m,editable){
 const rows=[];
 if(m.requestConnection==="ready"&&m.requests.pending>0)rows.push(["warning",m.requests.pending+" solicitação(ões) docente(s) pendente(s)","Solicitações","requests"]);
 else if(m.requestConnection==="error")rows.push(["warning","Não foi possível atualizar as solicitações.","Consultar solicitações","requests"]);
 if(m.issues.length)rows.push(["warning",m.issues.length+" apontamento(s) na verificação do rascunho.",editable?"Ver grade":"Ver indicadores",editable?"schedule":"detail"]);
 if(m.occurrences.counts?.pending>0)rows.push(["warning",m.occurrences.counts.pending+" cancelamento(s) sem reposição agendada na revisão vigente.","Ver alterações","daily"]);
 if(m.occurrences.state==="error")rows.push(["warning","Ocorrências oficiais indisponíveis.","Ver alterações","daily"]);
 if(m.unplannedClasses>0)rows.push(["warning",m.unplannedClasses+" turma(s) sem carga curricular válida definida.",editable?"Definir distribuição":"Ver indicadores",editable?"planning":"detail"]);
 if(!rows.length&&m.requestConnection==="ready"&&m.publicationConnection==="ready"&&(!m.published||m.occurrences.state==="ready"))rows.push(["good","Nenhuma pendência prioritária nos dados disponíveis.","",""]);
 if(!rows.length)rows.push(["neutral","Aguardando a atualização das pendências.","",""]);
 return rows;
}
function summaryRows(m){return [
 ["Situação da publicação",publicationLabel(m)],["Professores",m.teachers.length],["Turmas",m.classes.length],["Aulas semanais previstas",m.planned],["Aulas semanais alocadas",m.allocated],["Aulas pendentes na distribuição",m.pending],["Cobertura da carga prevista (%)",m.coverage],["Aulas fora da previsão",m.extra],["Turmas sem previsão válida",m.unplannedClasses],["Docentes acima do limite semanal",m.overloaded],["Apontamentos da grade",m.issues.length],["Solicitações pendentes",m.requests?.pending??null],["Cancelamentos sem reposição (revisão vigente)",m.occurrences.counts?.pending??null]
];}
export function managerReportSheets(m,institution){
 const pre=[["SABERIA — "+institution],["Período letivo",m.period],["Rascunho semanal; ocorrências da publicação vigente. Não é registro de frequência."]];
 const sheet=(name,rows)=>({name,rows:[...pre,[],...rows]});
 return [sheet("Resumo",[["Indicador","Valor"],...summaryRows(m),["Consulta de solicitações",m.requests?"Confirmada":stateText(m.requestConnection)],["Consulta de ocorrências",m.occurrences.state==="ready"?"Confirmada, revisão "+m.occurrences.revision:stateText(m.occurrences.state)],["— = não definido/não confirmado"],[],["Ocupação das turmas por turno","Períodos disponíveis","Períodos ocupados","Ocupação (%)"],...m.shifts.map(r=>[r.shift,r.available,r.occupied,r.occupancy])]),
 ...["teachers","classes","spaces"].map(k=>sheet(tabs.find(t=>t[0]===k)[1],[fields[k].map(x=>x[1]),...rowsFor(m,k).map(r=>fields[k].map(([f])=>r[f]))])),
 sheet("Ocorrências",[["Não comprova realização das aulas"],...(m.occurrences.state==="ready"?[...occurrenceRows(m),[],fields.occurrences.map(x=>x[1]),...m.occurrences.rows.map(r=>fields.occurrences.map(([f])=>r[f]))]:[[stateText(m.occurrences.state)]])]),
 ...(m.occurrences.state==="ready"?[sheet("Ocorrências por docente",[["Professor original"],occurrenceColumns.map(x=>x[1]),...m.occurrences.teacherTotals.map(r=>occurrenceColumns.map(([f])=>r[f]))]),sheet("Ocorrências por turma",[occurrenceColumns.map(x=>x[1]),...m.occurrences.classTotals.map(r=>occurrenceColumns.map(([f])=>r[f]))])]:[]),
 sheet("Solicitações",m.requests?[["Situação","Quantidade"],...requestRows(m)]:[[stateText(m.requestConnection)]]),
 sheet("Verificação",[[ "Apontamentos do rascunho"],...m.issues.map(i=>[i.message])])];
}
export function renderManagerDashboard({metrics:m,institution,logo,editable,selected="",printing=false}){
 const prioritized=priorityRows(m,editable),pendingReq=m.requests?.pending??null;
 const cards=[["Professores",m.teachers.length,"Cadastrados neste período"],["Turmas",m.classes.length,"Cadastradas neste período"],["Aulas semanais alocadas",m.allocated,m.planned===null?"Previsão não definida":m.matched+" de "+m.planned+" previstas atendidas"],["Solicitações pendentes",pendingReq,m.requests?"Aguardando análise":stateText(m.requestConnection)]];
 const detailPanel=selected?'<section class="panel manager-details"><div class="panel-head"><h3>Indicadores detalhados</h3><div class="manager-actions"><button class="btn btn-light btn-small" data-manager="pdf">Imprimir / PDF</button><button class="btn btn-light btn-small" data-manager="excel">Excel (.xlsx)</button><button class="btn btn-light btn-small" data-manager="hide">Fechar detalhes</button></div></div><div class="manager-tabs" role="group" aria-label="Indicadores">'+tabs.map(([k,label])=>'<button type="button" class="btn '+(selected===k?"btn-primary":"btn-light")+'" aria-pressed="'+(selected===k)+'" data-manager-detail="'+k+'">'+esc(label)+'</button>').join("")+'</div>'+detail(m,selected)+'</section>':"";
 const overview='<div class="manager-screen"><div class="manager-publication"><div><div class="manager-kicker">Horário oficial</div><strong>'+esc(publicationLabel(m))+'</strong>'+(m.draftChanged?'<p class="muted">O rascunho possui alterações ainda não publicadas.</p>':"")+'</div>'+nav("Ver horário oficial","official")+'</div><h2 class="manager-section-title">Rascunho semanal</h2><div class="stats manager-stats">'+cards.map(([label,value,note])=>'<div class="stat-card"><div class="stat-label">'+esc(label)+'</div><div class="stat-value">'+esc(fmt(value))+'</div><div class="stat-note">'+esc(note)+'</div></div>').join("")+'</div><div class="manager-main-grid"><section class="panel manager-pending"><div class="panel-head"><h3>Pendências prioritárias</h3></div>'+prioritized.map(([kind,msg,label,view])=>'<div class="manager-alert '+kind+'"><span>'+esc(msg)+'</span>'+(view==="detail"?'<button class="btn btn-light btn-small" data-manager="show">'+esc(label)+'</button>':view?nav(label,view):"")+'</div>').join("")+'</section><section class="panel manager-coverage"><div class="panel-head"><h3>Carga semanal</h3></div>'+(m.coverage===null?'<p class="muted">Configure uma distribuição curricular válida para calcular a cobertura.</p>':'<div class="manager-percent">'+m.coverage+'%</div><progress aria-label="Cobertura da carga prevista" max="100" value="'+m.coverage+'"></progress><p>'+fmt(m.pending)+' aula(s) prevista(s) ainda não alocada(s).</p>')+'<div class="manager-shifts"><h4>Ocupação das turmas por turno</h4>'+m.shifts.filter(x=>x.available>0).map(x=>'<div><span>'+esc(x.shift)+'</span><progress aria-label="'+esc(x.shift)+'" max="100" value="'+x.occupancy+'"></progress><b>'+x.occupancy+'%</b></div>').join("")+(m.shifts.some(x=>x.available>0)?"":'<p class="muted">Defina os turnos das turmas para calcular a ocupação.</p>')+'</div></section></div><div class="manager-actions manager-quick">'+(editable?nav("Montar horários","schedule",true)+nav("Geração automática","planning"):nav("Histórico de horários","history",true))+nav("Solicitações docentes","requests")+(!selected?'<button class="btn btn-light" data-manager="show">Ver indicadores detalhados</button>':"")+'</div>'+detailPanel+'</div>';
 const printed=printing?'<article class="manager-print">'+heading(institution,"Painel gerencial de horários",m.period,logo)+'<p>Rascunho semanal e ocorrências da revisão oficial vigente. A realização das aulas não é comprovada por estes indicadores.</p><h3>Resumo</h3>'+indicators(summaryRows(m))+'<h3>Ocupação das turmas por turno</h3>'+indicators(m.shifts.map(x=>[x.shift,x.occupancy===null?"—":x.occupancy+"%"]))+tabs.map(([k,label])=>'<section class="manager-print-section"><h3>'+esc(label)+'</h3>'+detail(m,k).replaceAll('<details class="manager-occurrence-detail">','<details class="manager-occurrence-detail" open>')+'</section>').join("")+'</article>':"";
 return overview+printed;
}
