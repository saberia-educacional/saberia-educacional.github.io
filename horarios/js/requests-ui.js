import {formatDate,dateDefault,dayFor,activeEvents,eventInfo,TYPES} from "./daily.js?v=17";
import {REQUEST_TYPES,STATUS,noticeTime} from "./requests.js?v=17";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const opts=(items,value,empty="Selecione")=>'<option value="">'+esc(empty)+'</option>'+items.map(x=>'<option value="'+esc(x.id)+'" '+(String(value)===String(x.id)?"selected":"")+'>'+esc(x.name)+'</option>').join("");
const named=(arr,id)=>arr?.find(x=>x.id===id)?.name||"";
const time=slot=>slot?slot.start+"–"+slot.end:"";
const dateField=(id,value,p)=>'<input class="field" type="date" id="'+id+'" value="'+esc(value)+'" '+(p?.startDate?'min="'+esc(p.startDate)+'" ':"")+(p?.endDate?'max="'+esc(p.endDate)+'" ':"")+'/>';
function timestamp(v){const n=noticeTime(v);return n?new Date(n).toLocaleString("pt-BR"):"—";}
function requestForm(s,p,events,link,form,rows,revisionId){
 const d=form.sourceDate||dateDefault(p),type=form.type||"substituir",active=activeEvents(events);
 const choices=s.lessons.filter(l=>l.teacherId===link.targetId&&l.day===dayFor(s,d)).filter(l=>{
  if(rows.some(r=>r.status==="pendente"&&r.revisionId===revisionId&&r.proposal.sourceDate===d&&r.proposal.sourceLessonId===l.id))return false;
  const e=active.find(x=>x.sourceDate===d&&x.sourceLessonId===l.id&&x.type!=="repor");
  return type==="repor"?e?.type==="cancelar"&&!active.some(x=>x.type==="repor"&&x.ref===e.id):!e;
 });
 const l=choices.find(x=>x.id===form.sourceLessonId),destination=type==="remanejar"||type==="repor";
 return '<section class="panel request-form"><div class="panel-head"><h3>Nova solicitação</h3></div><p class="muted">Só podem ser solicitadas as suas aulas da grade publicada. A conferência inicial usa a grade oficial; a disponibilidade cadastral completa será conferida pelo gestor na aprovação.</p><div class="daily-form"><label for="requestType">Tipo<select class="field" id="requestType">'+REQUEST_TYPES.map(k=>'<option value="'+k+'" '+(type===k?"selected":"")+'>'+TYPES[k]+'</option>').join("")+'</select></label><label for="requestSourceDate">Data da aula original'+dateField("requestSourceDate",d,p)+'</label><label for="requestSourceLesson" class="daily-wide">Sua aula<select class="field" id="requestSourceLesson">'+opts(choices.map(x=>({id:x.id,name:[time(s.slots[x.slot]),named(s.classes,x.classId),named(s.subjects,x.subjectId)].join(" · ")})),l?.id,choices.length?"Selecione a aula":"Nenhuma aula elegível na data")+'</select></label>'+
 (l&&type!=="cancelar"?'<label for="requestTeacher">Professor'+(type==="substituir"?" substituto":" de destino")+'<select class="field" id="requestTeacher">'+opts(s.teachers.filter(t=>type!=="substituir"||t.id!==l.teacherId),form.teacherId??(type==="substituir"?"":l.teacherId))+'</select></label>':"")+
 (l&&destination?'<label for="requestTargetDate">Data de destino'+dateField("requestTargetDate",form.targetDate||d,p)+'</label><label for="requestSlot">Período de destino<select class="field" id="requestSlot">'+opts(s.slots.flatMap((x,i)=>x.break?[]:[{id:i,name:time(x)+" · "+x.name}]),form.slot??l.slot)+'</select></label><label for="requestSpace">Espaço<select class="field" id="requestSpace">'+opts(s.spaces,form.spaceId??l.spaceId??"","Sem espaço")+'</select></label>':"")+
 '<label for="requestReason" class="daily-wide">Motivo público se aprovado (não inclua dados pessoais ou de saúde)<input class="field" id="requestReason" maxlength="160" placeholder="Ex.: ajuste de planejamento acadêmico" value="'+esc(form.reason||"")+'"></label></div><div class="toolbar"><button class="btn btn-primary" data-request="submit" '+(!l?"disabled":"")+'>Validar e solicitar</button><button class="btn btn-light" data-request="clear">Limpar</button></div><p class="muted">O horário somente será alterado após aprovação do gestor institucional.</p></section>';
}
function requestCard(r,publication,manager,writable,teacher,focused,approvalReady,uid){
 const p=r.proposal,same=publication?.revisionId===r.revisionId,s=same?publication.data:null,info=s?eventInfo(s,p):null;
 const label=info?info.className+" — "+info.subjectName:"Aula de revisão anterior ou indisponível";
 const origin=formatDate(p.sourceDate)+(info?.originalSlot?" · "+time(info.originalSlot):"");
 const destination=p.type==="cancelar"?"":formatDate(p.targetDate)+(info?.targetSlot?" · "+time(info.targetSlot):"")+" · "+p.teacherName+(p.spaceName?" · "+p.spaceName:"");
 const pending=r.status==="pendente";
 const source=s?.lessons.find(l=>l.id===p.sourceLessonId);
 const calendarMismatch=!!(approvalReady&&same&&s&&s.calendarExceptions&&source&&(source.day!==dayFor(s,p.sourceDate)||dayFor(s,p.targetDate)<0));
 approvalReady=approvalReady&&!calendarMismatch;
 const own=!!uid&&r.requesterUid===uid;
 const actions=pending?(manager&&own?'<div class="notice">Você é o autor desta solicitação. Não é permitido aprovar ou recusar a própria solicitação.</div><div class="toolbar"><button class="btn btn-light" data-request="withdraw" data-id="'+esc(r.id)+'">Retirar solicitação</button></div>':manager&&writable?'<div class="toolbar"><button class="btn btn-primary" data-request="approve" data-id="'+esc(r.id)+'" '+(!same||!approvalReady?"disabled":"")+'>Aprovar</button><button class="btn btn-danger" data-request="reject" data-id="'+esc(r.id)+'">Recusar</button></div>':teacher?'<div class="toolbar"><button class="btn btn-light" data-request="withdraw" data-id="'+esc(r.id)+'">Retirar solicitação</button></div>':""):"";
 return '<article class="request-card '+(r.id===focused?"request-focused":"")+'"><div class="request-card-head"><div><strong>'+esc(TYPES[p.type]||p.type)+'</strong><small>'+esc(r.requesterName||"Professor")+" · "+esc(timestamp(r.createdAt))+'</small></div><span class="request-status request-'+esc(r.status)+'">'+esc(STATUS[r.status]||r.status)+'</span></div><p><strong>'+esc(label)+'</strong><br>Original: '+esc(origin)+(destination?"<br>Proposta: "+esc(destination):"")+'</p><p class="request-reason">'+esc(p.reason)+'</p>'+
 (!same&&pending?'<div class="notice">A revisão vigente mudou ou está indisponível. Não é possível aprovar esta proposta sem novo envio.</div>':pending&&manager&&calendarMismatch?'<div class="notice">O calendário acadêmico foi alterado e esta proposta não corresponde mais a uma data letiva válida. Recuse ou solicite novo envio.</div>':pending&&manager&&!approvalReady?'<div class="notice">A aprovação exige período aberto, calendário e revisão oficial confirmados.</div>':"")+
 (!pending?'<p class="muted">Decisão: '+esc(timestamp(r.decisionAt))+(r.decisionReason?" · "+esc(r.decisionReason):"")+(r.status==="aprovada"?" · Registrada no diário de alterações.":"")+'</p>':"")+actions+'</article>';
}
export function renderRequests({period,publication,publicationConnection,dailyConnection,events,link,linkConnection,rows,connection,errorDetail="",form,filter,manager,writable,teacher,focused,canSubmit,uid}){
 const intro='<div class="page-intro"><div><h2>'+(manager?"Central de solicitações":"Minhas solicitações")+'</h2><p>'+(manager?"Analise as solicitações docentes; cada aprovação revalida conflitos e atualiza somente o horário por data.":"Solicite substituições, cancelamentos, reposições e remanejamentos.")+'</p></div><button class="btn btn-light" data-request="refresh">Atualizar</button></div>';
 if(!period)return intro+'<div class="notice">Selecione um período letivo.</div>';
 let formHTML="";
 if(teacher){
  if(canSubmit)formHTML=requestForm(publication.data,period,events,link,form,rows,publication.revisionId);
  else{
   const why=linkConnection!=="ready"?"Confirmando vínculo acadêmico…":!link?"Vincule sua conta a um cadastro docente com o gestor.":publicationConnection!=="ready"||dailyConnection!=="ready"||connection!=="ready"?"Aguardando a confirmação dos dados pelo servidor.":period.status!=="aberto"||publication?.status!=="publicado"?"O envio exige período aberto e grade oficial publicada.":"Solicitações indisponíveis.";
   formHTML='<div class="notice">'+esc(why)+'</div>';
  }
 }
 if(connection!=="ready")return intro+formHTML+'<div class="notice">'+(connection==="error"?"Não foi possível carregar as solicitações. Confira a conexão e as regras do Firebase.":connection==="offline"?"Aguardando conexão com o servidor.":"Carregando solicitações…")+(connection==="error"&&errorDetail?'<br><small style="overflow-wrap:anywhere"><strong>Detalhe do Firebase:</strong> '+esc(errorDetail)+'</small>':"")+'</div>';
 const visible=rows.filter(r=>filter==="todas"||r.status===filter).sort((a,b)=>noticeTime(b.createdAt)-noticeTime(a.createdAt));
 return intro+formHTML+'<section class="panel"><div class="panel-head"><h3>'+(manager?"Solicitações recebidas":"Histórico de solicitações")+'</h3><small>'+rows.filter(r=>r.status==="pendente").length+' pendente(s)</small></div><div class="toolbar"><label for="requestFilter">Situação</label><select class="field" id="requestFilter">'+[["todas","Todas"],...Object.entries(STATUS)].map(([k,v])=>'<option value="'+k+'" '+(filter===k?"selected":"")+'>'+v+'</option>').join("")+'</select></div><div class="request-list">'+(visible.length?visible.map(r=>requestCard(r,publication,manager,writable,teacher,focused,period.status==="aberto"&&publicationConnection==="ready"&&dailyConnection==="ready"&&publication?.status==="publicado",uid)).join(""):'<div class="notice">Nenhuma solicitação neste filtro.</div>')+'</div></section>';
}
