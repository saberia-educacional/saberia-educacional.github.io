import {createAnalyticsUI} from './analytics-ui.js?v=5.4';
import {createCorrectionUI} from './correction-ui.js?v=5.4';
import {createProofUI} from './proofs-ui.js?v=5.4';
import {createQuestionUI} from './questions-ui.js?v=5.2';
import {TYPES,STATUSES,SCOPES,MAX_TARGETS,esc,keyOf} from './model.js?v=2.0';
import {weekdays,todayISO,validDate,dateBR,monthOf,monthLabel,shiftMonth,calendarCells,addDays,overdue,cleanFilters,cleanAgenda,filterOptions,sortedRecords,agendaRecords,byDate,coincidences,managementCSV} from './planning.js?v=2.0';
const $=id=>document.getElementById(id);
const bridge=window.parent!==window?window.parent.getSaberiaAvaliaSession?.(window):null;
const editor=$('editor'),details=$('details'),form=$('evaluationForm');
const state={choices:[],data:null,uid:'',view:'dashboard',filters:cleanFilters(),agenda:cleanAgenda(),advanced:false,busy:false,epoch:0};
const bank=createQuestionUI({root:$('content'),bridge,getContext:()=>state.data?.context,getUid:()=>state.uid,getDisciplines:()=>state.data?.records.flatMap(r=>r.targets.map(t=>t.subjectName))||[],isActive:()=>state.view==='questions'&&!state.busy,toast});
const proofs=createProofUI({root:$('content'),bridge,getContext:()=>state.data?.context,getUid:()=>state.uid,getEvaluations:()=>state.data?.records||[],getBranding:()=>({name:state.data?.context.name||'',logo:$('printInstitutionLogo').hidden?'':$('printInstitutionLogo').src,saberia:new URL('logo-saberia.png',window.location.href).href}),isActive:()=>state.view==='proofs'&&!state.busy,toast});
const corrections=createCorrectionUI({root:$('content'),bridge,getContext:()=>state.data?.context,getUid:()=>state.uid,getBranding:()=>({name:state.data?.context.name||'',logo:$('printInstitutionLogo').hidden?'':$('printInstitutionLogo').src,saberia:new URL('logo-saberia.png',window.location.href).href}),isActive:()=>state.view==='corrections'&&!state.busy,toast});

const analyticsViews=['performance','interventions','reports'];
const analytics=createAnalyticsUI({root:$('content'),bridge,getContext:()=>state.data?.context,getUid:()=>state.uid,getView:()=>state.view,getBranding:()=>({name:state.data?.context.name||'',logo:$('printInstitutionLogo').hidden?'':$('printInstitutionLogo').src,saberia:new URL('logo-saberia.png',window.location.href).href}),isActive:()=>analyticsViews.includes(state.view)&&!state.busy,toast});

let catalog=null,selected=new Set(),editing=null,catalogEpoch=0,saving=false,toastTimer;
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5000);}
function errorText(e){
 if(e?.code==='permission-denied'||e?.code==='unauthenticated'){
  const phases={'AV-01':'O servidor recusou a conferência da sessão e do vínculo.','AV-02':'O servidor recusou a conferência do período ou dos cadastros.','AV-03':'O Firestore recusou a criação da avaliação.','AV-03P':'O Firestore recusou a validação de um vínculo antes do cadastro.','AV-04P':'O Firestore recusou a validação de um vínculo antes da edição.','AV-04':'O Firestore recusou a atualização da avaliação.','AV-04D':'O Firestore recusou a edição docente.','AV-04M':'O Firestore recusou a alteração dos dados da avaliação docente.','AV-04A':'O Firestore recusou a alteração dos vínculos acadêmicos da avaliação docente.','AV-05D':'O Firestore recusou o arquivamento ou restauração da avaliação docente.'};
  const phase=e.avaliaPhase;
  if(phases[phase])return phases[phase]+' Código '+phase+(Number.isInteger(e.avaliaTargets)?' | '+e.avaliaTargets+' combinação(ões) selecionada(s)':'')+(Number.isInteger(e.avaliaStep)?' | validação '+e.avaliaStep+'/'+e.avaliaTargets:'')+'. Informe este código ao suporte.';
  return 'Acesso não autorizado ou permissões alteradas. Verifique seu vínculo e as regras do Firestore.';
 }
 return e?.code==='unavailable'?'Sem conexão com o servidor. Atualize e tente novamente.':e?.message||'Não foi possível completar a operação.';
}
function setInstitutionLogo(logo=''){
 for(const id of ['institutionLogo','printInstitutionLogo']){
  const img=$(id);img.hidden=!logo;
  if(logo)img.src=logo;else img.removeAttribute('src');
 }
}
function gate(msg,retry=true){
 bank.reset();proofs.reset();corrections.reset();analytics.reset();
 ++state.epoch;++catalogEpoch;state.data=null;state.busy=false;state.filters=cleanFilters();state.agenda=cleanAgenda();state.advanced=false;catalog=null;selected.clear();editing=null;saving=false;
 if(editor.open)editor.close();if(details.open)details.close();form.reset();$('targets').replaceChildren();$('detailsBody').replaceChildren();$('content').replaceChildren();
 setInstitutionLogo();$('institutionName').textContent='';$('sidebarInstitution').textContent='';$('institutionPicker').replaceChildren();
 $('shell').hidden=true;$('gate').hidden=false;$('gateMessage').textContent=msg;$('gateRetry').hidden=!retry;
}
async function start(){
 if(!bridge){gate('Abra o Avalia+ pelo portal SABERIA com uma conta aprovada.',false);return;}
 gate('Verificando a sessão institucional…',false);
 const ticket=state.epoch;
 try{
  const info=await bridge.choices();if(ticket!==state.epoch)return;
  state.choices=info.items;state.uid=info.uid;$('userName').textContent=info.userName;
  if(!info.items.length){gate('Nenhuma instituição autorizada. O Avalia+ está disponível para gestores, administradores gerais e professores com vínculo institucional ativo.');return;}
  $('institutionPicker').innerHTML=info.items.map(i=>'<option value="'+esc(i.id)+'">'+esc(i.name)+'</option>').join('');
  $('institutionPicker').hidden=info.items.length<2;
  await load(info.items[0].id);
 }catch(e){if(ticket===state.epoch)gate(errorText(e));}
}
function setBusy(v){
 state.busy=v;$('institutionPicker').disabled=v;$('reload').disabled=v;
}
async function load(id){
 bank.reset();proofs.reset();corrections.reset();analytics.reset();
 const ticket=++state.epoch;++catalogEpoch;
 if(editor.open)editor.close();if(details.open)details.close();
 state.data=null;setBusy(true);$('shell').hidden=false;$('gate').hidden=true;
 $('institutionName').textContent=state.choices.find(x=>x.id===id)?.name||'';
 $('institutionPicker').value=id;$('content').innerHTML='<div class="loading">Carregando avaliações e períodos letivos…</div>';
 $('institutionBrand').hidden=true;setInstitutionLogo();
 try{
  const data=await bridge.load(id,()=>{if(ticket===state.epoch)gate('Seu acesso institucional foi alterado ou revogado. A visualização foi encerrada.');});
  if(ticket!==state.epoch)return;state.data=data;
  $('institutionName').textContent=data.context.name;
  $('accessRole').textContent={admin:'Administrador geral',manager:'Gestor institucional',teacher:'Professor'}[data.context.mode];
  $('sidebarInstitution').textContent=data.context.name;$('institutionBrand').hidden=false;
  const logo=typeof data.logo==='string'&&data.logo.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data.logo)?data.logo:'';
  setInstitutionLogo(logo);
  setBusy(false);render();
 }catch(e){
  if(ticket!==state.epoch)return;
  if(e?.code==='permission-denied'||e?.code==='unauthenticated'){gate(errorText(e));return;}
  setBusy(false);$('content').innerHTML='<div class="panel empty"><h3>Não foi possível carregar o módulo</h3><p>'+esc(errorText(e))+'</p><button class="btn secondary" data-act="reload">Tentar novamente</button></div>';
 }
}
function dateLabel(d){return dateBR(d);}
function statusLabel(r){return r.archived?'Arquivada':(STATUSES[r.status]||r.status);}
function setView(v){
 if(!['dashboard','evaluations','agenda','questions','proofs','corrections',...analyticsViews].includes(v))return;if(state.view==='corrections'&&v!=='corrections')corrections.leave();if(analyticsViews.includes(state.view)&&!analyticsViews.includes(v))analytics.leave();state.view=v;
 document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===v);if(b.dataset.view===v)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 $('pageTitle').textContent={dashboard:'Visão geral',evaluations:'Avaliações',agenda:'Agenda de avaliações',questions:'Banco de questões',proofs:'Elaboração de provas',corrections:'Correção de provas',performance:'Desempenho',interventions:'Intervenções pedagógicas',reports:'Relatórios'}[v];
 $('sidebar').classList.remove('open');$('mobileMenu').setAttribute('aria-expanded','false');if(state.data&&!state.busy)render();
}
function canCreate(){return state.data?.periods.some(p=>p.status==='aberto');}
function newButton(label='Nova avaliação'){return '<button class="btn primary" data-act="new" '+(canCreate()?'':'disabled')+'>＋ '+esc(label)+'</button>';}
function periodWarning(){return canCreate()?'':'<div class="notice" style="margin-bottom:16px">Não há período letivo aberto '+(state.data.context.mode==='teacher'?'com horário publicado':'')+'. '+(state.data.context.mode==='teacher'?'Solicite à gestão a publicação e seu vínculo acadêmico.':'Cadastre ou abra um período no módulo Horários.')+'</div>';}
const options=(xs,all)=>'<option value="">'+esc(all)+'</option>'+xs.map(({value,label})=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('');
const statusOptions=Object.entries(STATUSES).map(([value,label])=>({value,label}));
const detailButton=(r,label='Detalhes')=>'<button class="btn small secondary" data-act="details" data-id="'+esc(r.id)+'">'+esc(label)+'</button>';
function scopeHint(){return state.data.context.mode==='teacher'?'Somente suas avaliações estão incluídas.':'Somente avaliações da instituição selecionada estão incluídas.';}
function dashboard(){
 const r=state.data.records.filter(x=>!x.archived),td=todayISO(),week=addDays(td,6);
 const future=r.filter(x=>x.status==='planejada'&&validDate(x.date)&&x.date>=td).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'pt-BR'));
 const late=r.filter(x=>overdue(x,td)).sort((a,b)=>a.date.localeCompare(b.date));
 const c=coincidences(r),month=monthOf(td);
 const stats=[['Avaliações ativas',r.length,''],['Rascunhos',r.filter(x=>x.status==='rascunho').length,'rascunho'],['Planejadas',r.filter(x=>x.status==='planejada').length,'planejada'],['Aplicadas',r.filter(x=>x.status==='aplicada').length,'aplicada']];
 const line=x=>'<div class="next-item"><div><button class="text-button" data-act="details" data-id="'+esc(x.id)+'">'+esc(x.title)+'</button><small>'+esc(x.type)+' · '+esc(x.periodLabel)+' · '+esc([...new Set(x.targets.map(t=>t.className))].join(', '))+'</small></div><time>'+esc(dateLabel(x.date))+'</time></div>';
 $('content').innerHTML='<div class="intro"><div><h2>Gestão de avaliações</h2><p>Planeje, organize e acompanhe as avaliações '+(state.data.context.mode==='teacher'?'das suas turmas.':'da sua instituição.')+'</p></div>'+newButton()+'</div>'+periodWarning()+
 '<div class="stats">'+stats.map(([a,b,k])=>'<button class="stat stat-action" data-act="stat" data-filter="'+k+'"><span>'+a+'</span><strong>'+b+'</strong><small>Ver avaliações →</small></button>').join('')+'</div>'+
 '<div class="management-stats"><button class="management-stat '+(late.length?'warning-stat':'')+'" data-act="stat" data-filter="overdue"><span><strong>'+late.length+'</strong> Planejadas com prazo vencido</span><small>Ver pendências →</small></button><button class="management-stat" data-act="week"><span><strong>'+future.filter(x=>x.date<=week).length+'</strong> Próximos 7 dias</span><small>Ver planejamento →</small></button><button class="management-stat" data-act="agenda"><span><strong>'+[...c.byDay.keys()].filter(d=>monthOf(d)===month).length+'</strong> Datas coincidentes neste mês</span><small>Abrir agenda →</small></button></div>'+
 '<div class="dashboard-grid"><section class="panel"><div class="panel-heading"><h3>Próximas aplicações</h3><button class="btn small secondary" data-act="agenda">Abrir agenda →</button></div>'+(future.length?future.slice(0,6).map(line).join(''):'<p>Nenhuma avaliação planejada para os próximos dias.</p>')+'</section>'+
 '<section class="panel"><div class="panel-heading"><h3>Prazos vencidos</h3>'+(late.length?'<button class="btn small secondary" data-act="stat" data-filter="overdue">Ver todas</button>':'')+'</div>'+(late.length?'<p class="muted">Avaliações que continuam planejadas após a data de aplicação.</p>'+late.slice(0,5).map(line).join(''):'<div class="positive-note">Nenhuma avaliação planejada com prazo vencido.</div>')+'</section></div><p class="scope-note muted">'+scopeHint()+' A situação de aplicação continua sendo registrada manualmente.</p>';
}
function filtersPanel(){
 const base=state.data.records.filter(r=>r.archived===state.filters.archived),o=filterOptions(base),years=[...new Set(base.map(r=>r.year))].sort((a,b)=>b-a).map(v=>({value:String(v),label:String(v)}));
 const sel=(id,aria,content)=>'<select id="'+id+'" aria-label="'+aria+'">'+content+'</select>';
 const selectLabel=(name,id,opts,all)=>'<label>'+name+sel(id,name,options(opts,all))+'</label>';
 const scopeChoices=state.data.context.mode==='teacher'?[{value:'docente',label:'Docente'}]:[{value:'docente',label:'Docente'},{value:'institucional',label:'Institucional'}];
 $('content').innerHTML='<div class="intro"><div><h2>Avaliações</h2><p>Cadastre, consulte, edite, duplique ou arquive avaliações.</p></div>'+newButton()+'</div>'+periodWarning()+
 '<div class="tabs"><button class="tab '+(!state.filters.archived?'active':'')+'" data-act="active">Ativas</button><button class="tab '+(state.filters.archived?'active':'')+'" data-act="archived">Arquivadas</button></div>'+
 '<div class="filters basic-filters"><input id="search" type="search" aria-label="Pesquisar avaliações" placeholder="Pesquisar título, tipo, turma ou disciplina" value="'+esc(state.filters.search)+'">'+sel('statusFilter','Filtrar situação',options(statusOptions,'Todas as situações'))+sel('scopeFilter','Filtrar abrangência',options(scopeChoices,'Todas as abrangências'))+sel('yearFilter','Filtrar ano letivo',options(years,'Todos os anos'))+'</div>'+
 '<details class="advanced-filters" id="advancedFilters" '+(state.advanced?'open':'')+'><summary>Filtros acadêmicos e datas</summary><div class="advanced-grid">'+selectLabel('Período letivo','periodFilter',o.periods,'Todos')+selectLabel('Período avaliativo','termFilter',o.terms,'Todos')+selectLabel('Turma','classFilter',o.classes,'Todas')+selectLabel('Disciplina','subjectFilter',o.subjects,'Todas')+selectLabel('Professor','teacherFilter',o.teachers,'Todos')+'<label>De<input type="date" id="dateFrom" aria-label="Data inicial"></label><label>Até<input type="date" id="dateTo" aria-label="Data final"></label><label class="checkbox-line"><input type="checkbox" id="overdueFilter" '+(state.filters.archived?'disabled':'')+'> Somente planejadas com prazo vencido</label></div></details>'+
 '<div class="list-toolbar"><div class="list-toolbar-left"><label class="sort-label">Ordenar por <select id="sortFilter" aria-label="Ordenar avaliações"><option value="recent">Última atualização</option><option value="date-asc">Data (crescente)</option><option value="date-desc">Data (decrescente)</option><option value="title">Título (A–Z)</option></select></label><button class="btn small secondary" data-act="clearFilters">Limpar filtros</button></div><div class="list-toolbar-actions"><button class="btn small secondary" data-act="print" id="printList">Imprimir lista</button><button class="btn small secondary" data-act="export" id="exportList">Exportar CSV</button></div></div><div id="dateRangeWarning" class="notice" hidden>A data inicial deve ser anterior ou igual à final.</div><div id="list"></div>';
 const binds=[['statusFilter','status'],['scopeFilter','scope'],['yearFilter','year'],['periodFilter','periodId'],['termFilter','term'],['classFilter','classKey'],['subjectFilter','subjectKey'],['teacherFilter','teacherKey'],['dateFrom','dateFrom'],['dateTo','dateTo'],['sortFilter','sort']];
 for(const [id,key] of binds){
  const el=$(id);el.value=state.filters[key];state.filters[key]=el.value;
  el.onchange=e=>{state.filters[key]=e.target.value;renderList();};
 }
 $('overdueFilter').checked=state.filters.overdue;
 $('overdueFilter').onchange=e=>{state.filters.overdue=e.target.checked;renderList();};
 $('search').oninput=e=>{state.filters.search=e.target.value;renderList();};
 $('advancedFilters').ontoggle=e=>{state.advanced=e.target.open;};
 renderList();
}
function listRecords(){return sortedRecords(state.data.records,state.filters);}
function renderList(){
 const records=listRecords(),badRange=state.filters.dateFrom&&state.filters.dateTo&&state.filters.dateFrom>state.filters.dateTo,overlaps=coincidences(state.data.records).byRecord;
 $('dateRangeWarning').hidden=!badRange;$('exportList').disabled=!records.length||!!badRange;$('printList').disabled=!records.length||!!badRange;
 $('list').innerHTML='<div class="list-result"><p class="muted">'+records.length+' avaliação(ões)</p><p class="muted">'+scopeHint()+'</p></div><div class="table-wrap">'+(records.length?'<table class="data-table"><thead><tr><th>Avaliação</th><th>Abrangência</th><th>Turmas / Disciplinas</th><th>Aplicação</th><th>Situação</th><th class="no-print">Ações</th></tr></thead><tbody>'+records.map(r=>{
  const id=esc(r.id),classes=[...new Set(r.targets.map(x=>x.className))],subjects=[...new Set(r.targets.map(x=>x.subjectName))],teachers=[...new Set(r.targets.map(x=>x.teacherName))];
  const button=(a,label,extra='')=>'<button class="btn small '+(a==='archive'?'danger':'secondary')+'" data-act="'+a+'" data-id="'+id+'" '+extra+'>'+label+'</button>';
  const warnings=(overdue(r)?'<small class="warning-text">Prazo vencido</small>':'')+(overlaps.has(r.id)?'<small class="warning-text" title="'+esc(overlaps.get(r.id).join(', '))+'">Coincidência de data</small>':'');
  return '<tr><td><strong>'+esc(r.title)+'</strong><small>'+esc(r.type)+' · '+esc(r.year)+' · '+esc(r.term)+'</small></td><td>'+esc(SCOPES[r.scope]||r.scope)+'</td><td>'+esc(classes.join(', '))+'<small>'+esc(subjects.join(', '))+'</small><small>'+esc(teachers.join(', '))+'</small></td><td>'+esc(dateLabel(r.date))+'<small>'+esc(r.score)+' pontos</small></td><td><span class="pill '+esc(r.archived?'':r.status)+'">'+esc(statusLabel(r))+'</span>'+warnings+'</td><td class="no-print"><div class="actions">'+button('details','Detalhes')+(r.archived?button('restore','Restaurar'):button('edit','Editar')+button('makeProof','Montar prova')+button('archive','Arquivar'))+button('duplicate','Duplicar',canCreate()?'':'disabled')+'</div></td></tr>';
 }).join('')+'</tbody></table>':'<div class="empty"><h3>Nenhuma avaliação encontrada</h3><p>'+(state.filters.archived?'As avaliações arquivadas aparecerão aqui.':'Cadastre uma avaliação ou altere os filtros.')+'</p></div>')+'</div><p class="scope-note muted">Coincidência de data: duas ou mais avaliações planejadas/aplicadas da mesma turma no mesmo período e dia, entre os registros aos quais você tem acesso. Não indica conflito de horário.</p>';
}
function renderAgenda(){
 const a=state.agenda,td=todayISO(),base=state.data.records.filter(r=>!r.archived),o=filterOptions(base);
 if(a.periodId&&!o.periods.some(x=>x.value===a.periodId))a.periodId='';
 if(a.classKey&&!o.classes.some(x=>x.value===a.classKey))a.classKey='';
 const rs=agendaRecords(base,a),dayMap=byDate(rs),c=coincidences(base),monthRecords=rs.filter(r=>monthOf(r.date)===a.month),dayList=dayMap.get(a.selected)||[];
 const card=r=>'<article class="agenda-event"><div class="event-top"><button class="text-button" data-act="details" data-id="'+esc(r.id)+'">'+esc(r.title)+'</button><span class="pill '+esc(r.status)+'">'+esc(statusLabel(r))+'</span></div><p>'+esc(r.type)+' · '+esc(r.periodLabel)+' · '+esc(r.score)+' pontos</p><p>'+esc([...new Set(r.targets.map(t=>t.className+' / '+t.subjectName))].join(' · '))+'</p>'+(overdue(r,td)?'<p class="warning-text">Prazo vencido</p>':'')+(c.byRecord.has(r.id)?'<p class="warning-text">Mesma data: '+esc([...new Set(c.byRecord.get(r.id))].join(', '))+'</p>':'')+'<div class="actions">'+detailButton(r)+'<button class="btn small secondary" data-act="edit" data-id="'+esc(r.id)+'">Editar</button></div></article>';
 $('content').innerHTML='<div class="intro"><div><h2>Agenda de avaliações</h2><p>Acompanhe avaliações por data e turma. '+scopeHint()+'</p></div>'+newButton('Nova avaliação na data selecionada')+'</div>'+periodWarning()+
 '<div class="agenda-filters"><label>Período letivo<select id="agendaPeriod">'+options(o.periods,'Todos')+'</select></label><label>Turma<select id="agendaClass">'+options(o.classes,'Todas')+'</select></label><label>Situação<select id="agendaStatus">'+options(statusOptions,'Todas')+'</select></label><button class="btn secondary" data-act="exportMonth" '+(monthRecords.length?'':'disabled')+'>Exportar mês (CSV)</button></div>'+
 '<div class="agenda-layout"><section class="panel calendar-panel"><div class="calendar-toolbar"><button class="btn secondary" aria-label="Mês anterior" data-act="monthPrev">←</button><h3>'+esc(monthLabel(a.month))+'</h3><button class="btn secondary" aria-label="Próximo mês" data-act="monthNext">→</button><button class="btn small secondary today-btn" data-act="today">Hoje</button></div><div class="calendar-summary muted">'+monthRecords.length+' avaliação(ões) com data no mês</div><div class="calendar-grid">'+weekdays.map(d=>'<div class="calendar-weekday">'+d+'</div>').join('')+calendarCells(a.month).map(cell=>{
  const items=dayMap.get(cell.date)||[],same=c.byDay.has(cell.date)&&items.some(r=>c.byRecord.has(r.id)),late=items.some(r=>overdue(r,td)),selected=a.selected===cell.date;
  return '<button class="calendar-day '+(!cell.inMonth?'outside ':'')+(selected?'selected ':'')+(cell.date===td?'is-today ':'')+(same?'same-day':'')+'" data-act="calendarDay" data-date="'+cell.date+'" aria-pressed="'+selected+'" aria-label="'+esc(dateLabel(cell.date)+': '+items.length+' avaliações'+(same?', coincidência de data':'')+(late?', prazo vencido':''))+'" '+(cell.date===td?'aria-current="date"':'')+'><span class="day-number">'+cell.day+'</span>'+(items.length?'<span class="day-count">'+items.length+'<span class="day-count-word"> aval.</span></span>':'')+((late||same)?'<span class="day-markers">'+(late?'<i class="calendar-marker late-marker" aria-hidden="true"></i>':'')+(same?'<i class="calendar-marker same-marker" aria-hidden="true"></i>':'')+'</span>':'')+'</button>';
 }).join('')+'</div><div class="calendar-legend"><span><i class="legend-dot scheduled"></i> Com avaliação</span><span><i class="legend-dot late-marker"></i> Prazo vencido</span><span><i class="legend-dot same-marker"></i> Mesma data/turma</span></div><p class="muted">Coincidências são informativas: o sistema ainda não registra horários de aplicação. Rascunhos com data também aparecem, mas não geram alertas de coincidência.</p></section>'+
 '<section class="panel day-panel"><div class="panel-heading"><h3>'+esc(dateLabel(a.selected))+'</h3><span class="muted">'+dayList.length+' avaliação(ões)</span></div>'+(dayList.length?dayList.map(card).join(''):'<div class="empty day-empty"><h3>Nenhuma avaliação nesta data</h3><p>Selecione outro dia ou cadastre uma avaliação.</p></div>')+'</section></div>';
 for(const [id,key] of [['agendaPeriod','periodId'],['agendaClass','classKey'],['agendaStatus','status']]){$(id).value=a[key];$(id).onchange=e=>{a[key]=e.target.value;renderAgenda();};}
}
function render(){
 if(!state.data)return;
 if(state.view==='dashboard')dashboard();else if(state.view==='agenda')renderAgenda();else if(state.view==='questions')bank.show();else if(state.view==='proofs')proofs.show();else if(state.view==='corrections')corrections.show();else if(analyticsViews.includes(state.view))analytics.show();else filtersPanel();
}
function downloadCSV(records,label){
 if(!records.length){toast('Nenhuma avaliação para exportar.');return;}
 const data=managementCSV(records,state.data.context.name);
 const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8;'})),link=document.createElement('a');
 link.href=url;link.download='SABERIA-Avalia-'+label+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 toast(records.length+' avaliação(ões) exportada(s).');
}
async function printList(){
 if(!state.data||state.busy||!listRecords().length)return;
 const ticket=state.epoch;
 const imgs=[$('printSaberiaLogo'),$('printInstitutionLogo')].filter(img=>!img.hidden);
 // Wait briefly for image decoding, including the print-only images, before
 // invoking the browser preview. A broken optional logo must not block print.
 let timer;
 try{
  await Promise.race([
   Promise.all(imgs.map(async img=>{
    if(typeof img.decode!=='function')return;
    try{await img.decode();}catch{if(ticket===state.epoch&&img.id==='printInstitutionLogo')img.hidden=true;}
   })),
   new Promise(resolve=>{timer=setTimeout(resolve,1800)})
  ]);
 }finally{clearTimeout(timer);}
 if(ticket===state.epoch&&state.data&&!state.busy&&state.view==='evaluations'&&listRecords().length)window.print();
}
function timestampLabel(t){const seconds=t?.seconds;if(typeof seconds!=='number'||!Number.isFinite(seconds))return 'Não disponível';return new Date(seconds*1000).toLocaleString('pt-BR');}
function showDetails(r){
 const vals=[['Tipo',r.type],['Abrangência',SCOPES[r.scope]],['Ano letivo',r.year],['Período letivo',r.periodLabel],['Período avaliativo',r.term],['Etapa',r.stage],['Ano / Série',r.grade||'—'],['Aplicação',dateLabel(r.date)],['Pontuação',r.score],['Situação',statusLabel(r)],['Criada em',timestampLabel(r.createdAt)],['Última alteração',timestampLabel(r.updatedAt)],['Versão do registro',r.version],['Orientações',r.notes||'—']];
 $('detailsBody').innerHTML='<h2 class="detail-title">'+esc(r.title)+'</h2><div class="detail-grid">'+vals.map(([a,b])=>'<div><small>'+a+'</small><p>'+esc(b)+'</p></div>').join('')+'<div class="full"><small>Turmas, disciplinas e professores responsáveis</small>'+r.targets.map(t=>'<p>'+esc(t.className)+' · '+esc(t.subjectName)+' · '+esc(t.teacherName)+'</p>').join('')+'</div></div>';
 details.showModal();
}
function showForm(r=null,duplicate=false,prefillDate=''){
 if(state.busy||saving||!state.data)return;
 if(!canCreate()){toast('Nenhum período letivo aberto.');return;}
 editing=duplicate?null:r;catalog=null;selected=new Set(r?.targets.map(keyOf)||[]);form.reset();
 const el=form.elements;
 $('editTitle').textContent=duplicate?'Duplicar avaliação':r?'Editar avaliação':'Nova avaliação';
 const scope=editing?.scope||(state.data.context.mode==='teacher'?'docente':'institucional');
 el.scopeLabel.value=SCOPES[scope];
 $('editorNotice').textContent=(duplicate?'A cópia será uma nova avaliação em rascunho. ':'')+(state.data.context.mode==='teacher'?'Selecione as combinações disponíveis no seu horário oficial.':'Selecione as combinações dos cadastros acadêmicos do período.');
 const ps=state.data.periods.filter(p=>p.status==='aberto');
 el.periodId.innerHTML='<option value="">Selecione um período</option>'+ps.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');
 for(const k of ['title','type','year','term','stage','grade','score','date','status','notes'])el[k].value=r?.[k]??({year:new Date().getFullYear(),score:10,status:'rascunho'}[k]??'');
 if(!r&&validDate(prefillDate))el.date.value=prefillDate;
 if(duplicate){el.title.value=(r.title.slice(0,150)+' (cópia)').slice(0,160);el.status.value='rascunho';el.date.value='';}
 el.periodId.value=ps.some(p=>p.id===r?.periodId)?r.periodId:ps.length===1?ps[0].id:'';
 if(!r&&el.periodId.value){const p=ps.find(x=>x.id===el.periodId.value);if(p?.startDate)el.year.value=p.startDate.slice(0,4);}
 $('formError').hidden=true;$('saveFeedback').hidden=true;$('saveFeedback').textContent='';$('targetSearch').value='';$('save').disabled=true;
 editor.showModal();loadTargets(true);
}
async function loadTargets(preserve=false){
 const token=++catalogEpoch,ticket=state.epoch;
 catalog=null;if(!preserve)selected.clear();
 $('save').disabled=true;$('targetSearch').hidden=true;$('targetSearch').value='';$('targets').replaceChildren();$('targetCount').textContent='';
 const p=form.elements.periodId.value;
 if(!p){$('catalogNote').textContent='Selecione um período letivo aberto.';return;}
 $('catalogNote').textContent='Consultando cadastros acadêmicos…';
 try{
  const c=await bridge.catalog(state.data.context.id,p);
  if(token!==catalogEpoch||ticket!==state.epoch||!editor.open)return;
  catalog=c;const available=new Set(c.targets.map(keyOf)),old=selected.size;
  selected=new Set([...selected].filter(k=>available.has(k)));
  $('catalogNote').textContent=c.targets.length?(old>selected.size?'Algumas combinações anteriores não estão disponíveis. Selecione novamente. ':'')+'Selecione até '+MAX_TARGETS+' combinações.':'Nenhuma combinação encontrada. Confira os cadastros, distribuição de aulas e vínculos no módulo Horários.';
  $('targetSearch').hidden=!c.targets.length;$('save').disabled=!c.targets.length;renderTargets();
 }catch(e){if(token===catalogEpoch&&ticket===state.epoch&&editor.open)$('catalogNote').textContent=errorText(e);}
}
function renderTargets(){
 if(!catalog)return;
 const q=$('targetSearch').value.trim().toLowerCase();
 $('targets').innerHTML=catalog.targets.map((t,i)=>({t,i})).filter(({t})=>(t.className+' '+t.subjectName+' '+t.teacherName).toLowerCase().includes(q)).map(({t,i})=>'<label class="target"><input type="checkbox" data-index="'+i+'" '+(selected.has(keyOf(t))?'checked':'')+'><span><strong>'+esc(t.className)+'</strong> · '+esc(t.subjectName)+'<small>'+esc(t.teacherName)+'</small></span></label>').join('');
 $('targetCount').textContent=selected.size+' / '+MAX_TARGETS+' selecionadas';$('save').disabled=saving||!catalog.targets.length||!selected.size;
}
$('targets').onchange=e=>{
 const i=Number(e.target.dataset.index),t=catalog?.targets[i];if(!t)return;
 const k=keyOf(t);
 if(e.target.checked){if(selected.size>=MAX_TARGETS){e.target.checked=false;toast('Limite de '+MAX_TARGETS+' combinações.');return;}selected.add(k);}else selected.delete(k);
 $('targetCount').textContent=selected.size+' / '+MAX_TARGETS+' selecionadas';$('save').disabled=saving||!selected.size;
};
$('targetSearch').oninput=renderTargets;
form.elements.periodId.onchange=()=>{const p=state.data.periods.find(x=>x.id===form.elements.periodId.value);if(p?.startDate)form.elements.year.value=p.startDate.slice(0,4);loadTargets();};
form.onsubmit=async e=>{
 e.preventDefault();if(saving||!catalog||!state.data||!selected.size)return;
 const ticket=state.epoch,id=state.data.context.id;
 const count=selected.size;
 const feedback=$('saveFeedback');
 saving=true;$('save').disabled=true;$('save').textContent='Salvando…';$('formError').hidden=true;
 const input=Object.fromEntries(new FormData(form));input.targetKeys=[...selected];
 for(const x of form.querySelectorAll('input,select,textarea,button'))x.disabled=true;
 let phase='AV-01',timer=null;
 const labels={'AV-01':'Conferindo acesso institucional','AV-02':'Conferindo os vínculos acadêmicos','AV-03':'Enviando a nova avaliação ao Firestore','AV-03P':'Validando vínculos do cadastro','AV-04P':'Validando vínculos da edição','AV-04':'Enviando a edição ao Firestore','AV-04D':'Enviando a edição docente ao Firestore','AV-04M':'Enviando somente os dados alterados','AV-04A':'Enviando a edição dos vínculos acadêmicos','OK':'Gravação confirmada pelo servidor'};
 const signal=(p,details)=>{
  if(ticket!==state.epoch||!editor.open)return;phase=p;
  clearTimeout(timer);feedback.hidden=false;feedback.style.color='';
  const progress=details?.step?' · '+details.step+' de '+details.total+' vínculos':' · '+count+' combinação(ões)';
  feedback.textContent=(labels[p]||'Aguardando confirmação')+progress+(p==='OK'?'.':'…');
  if(p!=='OK')timer=setTimeout(()=>{
   if(ticket!==state.epoch||!editor.open||!saving||phase!==p)return;
   feedback.textContent=(labels[p]||'Gravando')+' ('+p+')'+progress+'. Ainda aguardando resposta do servidor. Não envie novamente. Se precisar atualizar a página, confira a listagem antes de repetir.';
  },12000);
 };
 signal('AV-01');
 try{
  await bridge.save(id,input,editing,signal);if(ticket!==state.epoch)return;
  editor.close();toast(editing?'Avaliação atualizada.':'Avaliação cadastrada.');
  if(state.view==='agenda'){
   if(validDate(input.date)){state.agenda.month=monthOf(input.date);state.agenda.selected=input.date;}
  }else{state.filters=cleanFilters();state.advanced=false;setView('evaluations');}
  await load(id);
 }catch(e){
  if(ticket===state.epoch){
   const message=errorText(e);
   $('formError').hidden=false;$('formError').textContent=message;
   feedback.hidden=false;feedback.style.color='#a83b4a';feedback.textContent=message;
  }
 }
 finally{
  clearTimeout(timer);saving=false;$('save').textContent='Salvar avaliação';
  for(const x of form.querySelectorAll('input,select,textarea,button'))x.disabled=false;
  $('save').disabled=!selected.size;
 }
};
editor.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
form.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!saving)editor.close();});
document.querySelector('[data-close-details]').onclick=()=>details.close();
editor.addEventListener('close',()=>{if(!editor.open){++catalogEpoch;catalog=null;selected.clear();}});
$('content').onclick=async e=>{
 const b=e.target.closest('[data-act]');if(!b||state.busy)return;
 const a=b.dataset.act;
 if(a==='reload'){await load($('institutionPicker').value);return;}
 if(!state.data)return;
 if(a==='new')showForm(null,false,state.view==='agenda'?state.agenda.selected:'');
 else if(a==='list')setView('evaluations');
 else if(a==='active'||a==='archived'){state.filters.archived=a==='archived';if(state.filters.archived)state.filters.overdue=false;render();}
 else if(a==='clearFilters'){const archived=state.filters.archived;state.filters={...cleanFilters(),archived};render();}
 else if(a==='stat'){state.filters=cleanFilters();state.advanced=b.dataset.filter==='overdue';if(state.advanced)state.filters.overdue=true;else state.filters.status=b.dataset.filter||'';setView('evaluations');}
 else if(a==='week'){const t=todayISO();state.filters={...cleanFilters(),status:'planejada',dateFrom:t,dateTo:addDays(t,6),sort:'date-asc'};state.advanced=true;setView('evaluations');}
 else if(a==='agenda'){state.agenda=cleanAgenda();setView('agenda');}
 else if(a==='today'){const t=todayISO();state.agenda.month=monthOf(t);state.agenda.selected=t;renderAgenda();}
 else if(a==='monthPrev'||a==='monthNext'){const m=shiftMonth(state.agenda.month,a==='monthPrev'?-1:1);if(m>='1900-01'&&m<='2200-12'){state.agenda.month=m;state.agenda.selected=m+'-01';renderAgenda();}}
 else if(a==='calendarDay'&&validDate(b.dataset.date)){state.agenda.selected=b.dataset.date;state.agenda.month=monthOf(b.dataset.date);renderAgenda();document.querySelector('.calendar-day.selected')?.focus();}
 else if(a==='export')downloadCSV(listRecords(),'lista-'+todayISO());
 else if(a==='exportMonth')downloadCSV(agendaRecords(state.data.records,state.agenda).filter(r=>monthOf(r.date)===state.agenda.month),'agenda-'+state.agenda.month);
 else if(a==='print'){await printList();}
 else{
  const r=state.data.records.find(x=>x.id===b.dataset.id);if(!r)return;
  if(a==='details')showDetails(r);if(a==='edit')showForm(r);if(a==='duplicate')showForm(r,true);
  if(a==='makeProof'&&!r.archived){setView('proofs');proofs.startForEvaluation(r.id);}
  if(a==='archive'||a==='restore'){
   if(!confirm(a==='archive'?'Arquivar esta avaliação? O histórico será mantido.':'Restaurar esta avaliação para a lista ativa?'))return;
   const id=state.data.context.id,ticket=state.epoch;setBusy(true);b.disabled=true;
   try{await bridge.archive(id,r,a==='archive');if(ticket!==state.epoch)return;toast(a==='archive'?'Avaliação arquivada.':'Avaliação restaurada.');await load(id);}
   catch(e){if(ticket===state.epoch){toast(errorText(e));setBusy(false);b.disabled=false;}}
  }
 }
};
$('types').innerHTML=TYPES.map(t=>'<option value="'+esc(t)+'"></option>').join('');
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
$('institutionPicker').onchange=()=>{state.filters=cleanFilters();state.agenda=cleanAgenda();state.advanced=false;load($('institutionPicker').value);};
$('reload').onclick=()=>load($('institutionPicker').value);
$('gateRetry').onclick=start;
$('gateBack').onclick=e=>{if(bridge){e.preventDefault();try{bridge.back();}catch{window.top.location.href=new URL('../',window.location.href).href;}}};
$('backBtn').onclick=()=>bridge?.back();
$('logout').onclick=()=>bridge?.logout();
$('mobileMenu').onclick=()=>{const open=$('sidebar').classList.toggle('open');$('mobileMenu').setAttribute('aria-expanded',String(open));};
$('closeMenu').onclick=()=>{$('sidebar').classList.remove('open');$('mobileMenu').setAttribute('aria-expanded','false');$('mobileMenu').focus();};
start();
