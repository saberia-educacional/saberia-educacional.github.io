import {TYPES,DAILY_LIMIT,dayFor,dateAllowed,dateDefault,formatDate,activeEvents,effectiveSchedule,eventInfo,relevantEvent,dateEvents,localDate} from "./daily.js?v=17";
import {heading} from "./consultation.js?v=13";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const named=(items,id)=>items.find(x=>x.id===id)?.name||"";
const select=(items,value,empty="Selecione")=>'<option value="">'+esc(empty)+'</option>'+items.map(x=>'<option value="'+esc(x.id)+'" '+(String(x.id)===String(value)?"selected":"")+'>'+esc(x.name)+'</option>').join("");
const dateField=(id,date,p)=>'<input type="date" class="field" id="'+id+'" value="'+esc(date)+'" '+(p?.startDate?'min="'+esc(p.startDate)+'" ':"")+(p?.endDate?'max="'+esc(p.endDate)+'" ':"")+'/>';
const time=s=>s?s.start+"–"+s.end:"—";
const names=(s,l)=>({className:named(s.classes,l.classId),subjectName:named(s.subjects,l.subjectId)});
const byMode=(l,mode,id)=>!mode||!id||l[mode==="teacher"?"teacherId":mode==="space"?"spaceId":"classId"]===id;
function eventDescription(s,e){
 const i=eventInfo(s,e);if(!i)return "Aula original indisponível";
 const from=formatDate(e.sourceDate)+" · "+time(i.originalSlot)+" · "+i.originalTeacher+(i.originalSpace?" · "+i.originalSpace:"");
 const to=formatDate(e.targetDate)+" · "+time(i.targetSlot)+" · "+e.teacherName+(e.spaceName?" · "+e.spaceName:"");
 return '<strong>'+esc(i.className+" — "+i.subjectName)+'</strong><br><small>Original: '+esc(from)+'</small>'+(e.type==="cancelar"?"":'<br><small>Alteração: '+esc(to)+'</small>');
}
function notices(s,events,date,mode,id){
 const rows=dateEvents(s,events,date,mode,id);
 return rows.length?'<div class="daily-notices"><h3>Avisos desta data</h3>'+rows.map(e=>'<article class="daily-notice"><span class="daily-kind '+(e.type==="cancelar"?"daily-cancel":"")+'">'+esc(TYPES[e.type])+'</span><div>'+eventDescription(s,e)+'<p>'+esc(e.reason)+'</p></div></article>').join("")+'</div>':'<p class="muted">Nenhuma alteração pontual registrada para este filtro nesta data.</p>';
}
function upcoming(s,events,date,mode,id){
 const today=localDate();
 const rows=activeEvents(events).filter(e=>relevantEvent(s,e,mode,id)&&(e.sourceDate>=today||e.targetDate>=today)&&e.sourceDate!==date&&e.targetDate!==date)
 .sort((a,b)=>a.targetDate.localeCompare(b.targetDate)).slice(0,12);
 if(!rows.length)return "";
 return '<section class="daily-upcoming report-controls"><h3>Próximas alterações</h3>'+rows.map(e=>'<button class="daily-link" data-daily="date" data-id="'+esc(e.targetDate)+'">'+esc(formatDate(e.targetDate)+" — "+TYPES[e.type]+" · "+(eventInfo(s,e)?.className||"")+" · "+(eventInfo(s,e)?.subjectName||""))+'</button>').join("")+'</section>';
}
export function renderDailyReport(inst,p,s,events,date,mode,id,logo,context=""){
 const lessons=effectiveSchedule(s,events,date).filter(l=>byMode(l,mode,id));
 const day=dayFor(s,date),exception=s.calendarExceptions?.[date];
 if(!dateAllowed(p,date))return '<div class="notice">Selecione uma data dentro do período letivo.</div>';
 const rows=lessons.map(l=>{const n=names(s,l);return '<tr><td>'+esc(time(s.slots[l.slot]))+'</td><td>'+esc(n.className)+'</td><td><strong>'+esc(n.subjectName)+'</strong></td><td>'+esc(l.teacherName)+'</td><td>'+esc(l.spaceName||"—")+'</td><td>'+(l.change?'<span class="daily-kind">'+esc(TYPES[l.change])+'</span>':'<span class="muted">Regular</span>')+'</td></tr>';}).join("");
 return '<section class="report-print-sheet daily-sheet">'+heading(inst+" — "+(p?.name||""),"Horário por data",formatDate(date)+(exception?" · "+exception.label+(exception.kind==="letivo"?(day>=0?" · Grade de "+s.days[day]:" · Grade de referência indisponível"):" · Sem aulas"):(day>=0?" · "+s.days[day]:" · Sem aulas regulares neste dia"))+(context?" · "+context:""),logo)+notices(s,events,date,mode,id)+'<div class="planning-scroll"><table class="data-table"><thead><tr><th>Horário</th><th>Turma</th><th>Disciplina</th><th>Professor</th><th>Espaço</th><th>Situação</th></tr></thead><tbody>'+(rows||'<tr><td colspan="6">Nenhuma aula prevista para esta data e filtro.</td></tr>')+'</tbody></table></div></section>';
}
export function renderPersonalDaily(inst,p,publication,connection,events,date,mode,id,logo){
 const d=date||dateDefault(p);
 const controls='<div class="toolbar report-controls"><label for="dailyDate">Consulta por data</label>'+dateField("dailyDate",d,p)+'<button class="btn btn-light" data-daily="today">Hoje</button>'+(connection==="ready"?'<button class="btn btn-light" data-daily="print">Imprimir horário por data</button>':'')+'</div>';
 if(connection!=="ready")return '<section class="panel daily-personal"><h3>Alterações e horário por data</h3>'+controls+'<div class="notice">Não foi possível confirmar o calendário e as alterações pontuais pelo servidor. A grade semanal abaixo permanece a versão base.</div></section>';
 const s=publication.data;
 return '<section class="panel daily-personal"><div class="report-controls"><h3>Alterações e horário por data</h3><p class="muted">Consulte cancelamentos, substituições, reposições e remanejamentos. A grade semanal permanece inalterada.</p></div>'+controls+'<div class="daily-personal-output">'+renderDailyReport(inst,p,s,events,d,mode,id,logo)+ '</div>'+upcoming(s,events,d,mode,id)+'</section>';
}
function editor(s,draft,p,events,form,date){
 const active=activeEvents(events),d=form.sourceDate||date, type=form.type||"substituir";
 const originalList=s.lessons.filter(l=>l.day===dayFor(s,d)).filter(l=>{
  const e=active.find(x=>x.sourceDate===d&&x.sourceLessonId===l.id&&x.type!=="repor");
  return type==="repor"?e?.type==="cancelar"&&!active.some(x=>x.type==="repor"&&x.ref===e.id):!e;
 });
 const orig=originalList.find(l=>l.id===form.sourceLessonId);
 const choices=originalList.map(l=>({id:l.id,name:time(s.slots[l.slot])+" · "+named(s.classes,l.classId)+" · "+named(s.subjects,l.subjectId)+" · "+named(s.teachers,l.teacherId)}));
 const targetDate=form.targetDate||d,slotChoices=s.slots.flatMap((slot,i)=>slot.break?[]:[{id:i,name:time(slot)+" · "+slot.name}]);
 const changeTime=type==="remanejar"||type==="repor";
 return '<section class="panel report-controls"><div class="panel-head"><h3>Registrar alteração</h3><small>'+events.length+' de '+DAILY_LIMIT+' operações nesta revisão</small></div><div class="daily-form"><label>Tipo<select class="field" id="dailyType">'+Object.entries(TYPES).filter(([k])=>k!=="revogar").map(([k,v])=>'<option value="'+k+'" '+(type===k?"selected":"")+'>'+v+'</option>').join("")+'</select></label><label>Data da aula original'+dateField("dailySourceDate",d,p)+'</label><label class="daily-wide">Aula original<select class="field" id="dailySourceLesson">'+select(choices,orig?.id,choices.length?"Selecione a aula":"Nenhuma aula elegível")+'</select></label>'+
 (orig&&(type!=="cancelar")?'<label>Professor'+(type==="substituir"?' substituto':' da aula')+'<select class="field" id="dailyTeacher">'+select(draft.teachers.filter(t=>type!=="substituir"||t.id!==orig.teacherId),form.teacherId??(type==="substituir"?"":orig.teacherId))+'</select></label>':"")+
 (orig&&changeTime?'<label>Data de destino'+dateField("dailyTargetDate",targetDate,p)+'</label><label>Período de destino<select class="field" id="dailySlot">'+select(slotChoices,form.slot??orig.slot)+'</select></label><label>Espaço de destino<select class="field" id="dailySpace">'+select(draft.spaces||[],form.spaceId??orig.spaceId??"","Sem espaço")+'</select></label>':"")+
 '<label class="daily-wide">Motivo público (sem dados pessoais ou de saúde)<input class="field" id="dailyReason" maxlength="160" placeholder="Ex.: ajuste de planejamento acadêmico" value="'+esc(form.reason||"")+'"></label></div><div class="toolbar"><button class="btn btn-primary" data-daily="save" '+(!orig||events.length>=DAILY_LIMIT?"disabled":"")+'>Validar e registrar</button><button class="btn btn-light" data-daily="clear">Limpar</button></div><p class="muted">Cada operação afeta uma ocorrência de aula, não toda a semana. A reposição parte de uma aula cancelada. Para alterar novamente, revogue a operação anterior.</p></section>';
}
function historyTable(inst,p,h,logo,writable,rev,liveEvents,filter=""){
 if(!h)return '<div class="notice">Selecione uma revisão e carregue o histórico.</div>';
 const s=h.publication.data,events=h.events,active=new Set(activeEvents(events).map(e=>e.id));
 const filtered=events.filter(e=>!filter||e.type===filter);
 const rows=[...filtered].reverse().map(e=>{
  const a=h.audit.find(x=>x.id===e.id);let stamp="—";try{stamp=a?.createdAt?.toDate()?.toLocaleString("pt-BR")||"—";}catch{}
  return '<tr><td>'+esc(TYPES[e.type])+'<br><small>'+esc(active.has(e.id)?"Ativa":e.type==="revogar"?"Registro de revogação":"Revogada")+'</small></td><td>'+eventDescription(s,e)+'</td><td>'+esc(e.reason)+'</td><td>'+esc(a?.actorName||a?.actorUid||"—")+'<br><small>'+esc(stamp)+'</small></td><td class="report-controls">'+(writable&&rev&&active.has(e.id)&&liveEvents.some(x=>x.id===e.id)?'<button class="btn btn-danger btn-small" data-daily="revoke" data-id="'+esc(e.id)+'">Revogar</button>':"—")+'</td></tr>';
 }).join("");
 return '<div class="daily-history-output"><section class="report-print-sheet">'+heading(inst+" — "+p.name,"Histórico de alterações pontuais","Revisão "+h.publication.revision+" · "+filtered.length+" registro(s)"+(filter?" · "+TYPES[filter]:""),logo)+'<div class="planning-scroll"><table class="data-table"><thead><tr><th>Operação</th><th>Aula</th><th>Motivo</th><th>Gestor / registro</th><th class="report-controls">Ação</th></tr></thead><tbody>'+(rows||'<tr><td colspan="5">Nenhuma alteração registrada nesta revisão.</td></tr>')+'</tbody></table></div></section></div>';
}
export function renderDaily({inst,p,publication,connection,events,date,mode,id,form,draft,manager,writable,logo,history,historyRevisions,historyId,historyConnection,historyType=""}){
 const intro='<div class="page-intro report-controls"><div><h2>Alterações pontuais</h2><p>Consulte a execução diária da grade oficial. A programação semanal e o histórico de publicações não são modificados.</p></div><button class="btn btn-light" data-daily="refresh">Atualizar</button></div>';
 const live=publication?.status==="publicado"&&publication?.data&&connection==="ready";
 const s=publication?.data;
 const revisions=historyRevisions||[];
 const hist=manager?'<section class="panel daily-history"><div class="panel-head report-controls"><h3>Histórico e relatórios</h3><small>Registros de todas as revisões</small></div><div class="toolbar report-controls"><label for="dailyHistoryRev">Revisão</label><select class="field" id="dailyHistoryRev">'+select(revisions.map(r=>({id:r.id,name:"Revisão "+r.revision+(r.id===publication?.revisionId?" — vigente":" — histórica")})),historyId)+'</select><button class="btn btn-light" data-daily="history">Carregar histórico</button><label for="dailyHistoryType">Tipo</label><select class="field" id="dailyHistoryType">'+select(Object.entries(TYPES).map(([id,name])=>({id,name})),historyType,"Todos os tipos")+'</select>'+(historyConnection==="ready"&&history?'<button class="btn btn-light" data-daily="histPrint">Imprimir / Salvar PDF</button><button class="btn btn-light" data-daily="csv">Exportar CSV</button>':"")+'</div>'+(historyConnection==="loading"?'<div class="notice">Consultando histórico…</div>':historyConnection==="error"?'<div class="notice">Falha ao carregar histórico. Atualize e tente novamente.</div>':historyTable(inst,p,history,logo,writable,historyId===publication?.revisionId,events,historyType))+'</section>':"";
 if(!p)return intro+'<div class="notice">Selecione um período letivo.</div>';
 if(!live)return intro+'<div class="notice">'+(connection==="ready"?"Não há publicação vigente para consultar.":"Aguardando confirmação do calendário e das alterações pelo servidor.")+'</div>'+hist;
 const d=date||dateDefault(p);
 const places=new Map((s.spaces||[]).map(x=>[x.id,x])),teachers=new Map(s.teachers.map(x=>[x.id,x]));
 for(const e of activeEvents(events)){if(e.teacherId)teachers.set(e.teacherId,{id:e.teacherId,name:e.teacherName});if(e.spaceId)places.set(e.spaceId,{id:e.spaceId,name:e.spaceName});}
 const choices=mode==="teacher"?[...teachers.values()]:mode==="space"?[...places.values()]:s.classes;
 const chosen=choices.some(x=>x.id===id)?id:"";
 return intro+(writable?editor(s,draft,p,events,form,d):manager?'<div class="notice report-controls">Somente o administrador institucional do período aberto pode registrar ou revogar alterações.</div>':"")+
 '<section class="panel daily-output"><div class="toolbar report-controls"><label for="dailyDate">Data</label>'+dateField("dailyDate",d,p)+'<button class="btn btn-light" data-daily="today">Hoje</button><label for="dailyMode">Visualização</label><select class="field" id="dailyMode">'+[["","Geral"],["class","Por turma"],["teacher","Por professor"],["space","Por espaço"]].map(([k,v])=>'<option value="'+k+'" '+(mode===k?"selected":"")+'>'+v+'</option>').join("")+'</select>'+(mode?'<select class="field" id="dailyFilter">'+select(choices,chosen,"Todos")+'</select>':"")+'<button class="btn btn-light" data-daily="print">Imprimir / Salvar PDF</button></div><div class="daily-report-output">'+renderDailyReport(inst,p,s,events,d,mode,chosen,logo,named(choices,chosen))+'</div>'+upcoming(s,events,d,mode,chosen)+'</section>'+hist;
}
export function historyRows(h,filter=""){
 const active=new Set(activeEvents(h.events).map(e=>e.id));
 return [["Revisão","Operação","Situação","Data original","Data destino","Turma","Disciplina","Professor original","Professor destino","Espaço destino","Motivo","Gestor","UID gestor","Registro"],...h.events.filter(e=>!filter||e.type===filter).map(e=>{
  const i=eventInfo(h.publication.data,e),a=h.audit.find(x=>x.id===e.id);let stamp="";try{stamp=a?.createdAt?.toDate()?.toISOString()||"";}catch{}
  return [h.publication.revision,TYPES[e.type],active.has(e.id)?"Ativa":e.type==="revogar"?"Revogação":"Revogada",e.sourceDate,e.targetDate,i?.className,i?.subjectName,i?.originalTeacher,e.teacherName,e.spaceName,e.reason,a?.actorName,a?.actorUid,stamp];
 })];
}
