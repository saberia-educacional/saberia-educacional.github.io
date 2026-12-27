import {TYPES,STATUSES,SCOPES,MAX_TARGETS,esc,keyOf,filterRecords} from './model.js?v=1.5';
const $=id=>document.getElementById(id);
const bridge=window.parent!==window?window.parent.getSaberiaAvaliaSession?.(window):null;
const editor=$('editor'),details=$('details'),form=$('evaluationForm');
const state={choices:[],data:null,uid:'',view:'dashboard',filters:{search:'',status:'',scope:'',year:'',archived:false},busy:false,epoch:0};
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
function gate(msg,retry=true){
 ++state.epoch;++catalogEpoch;state.data=null;state.busy=false;catalog=null;selected.clear();editing=null;saving=false;
 if(editor.open)editor.close();if(details.open)details.close();form.reset();$('targets').replaceChildren();$('detailsBody').replaceChildren();$('content').replaceChildren();
 $('institutionLogo').removeAttribute('src');$('institutionName').textContent='';$('sidebarInstitution').textContent='';$('institutionPicker').replaceChildren();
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
 const ticket=++state.epoch;++catalogEpoch;
 if(editor.open)editor.close();if(details.open)details.close();
 state.data=null;setBusy(true);$('shell').hidden=false;$('gate').hidden=true;
 $('institutionName').textContent=state.choices.find(x=>x.id===id)?.name||'';
 $('institutionPicker').value=id;$('content').innerHTML='<div class="loading">Carregando avaliações e períodos letivos…</div>';
 $('institutionBrand').hidden=true;$('institutionLogo').removeAttribute('src');
 try{
  const data=await bridge.load(id,()=>{if(ticket===state.epoch)gate('Seu acesso institucional foi alterado ou revogado. A visualização foi encerrada.');});
  if(ticket!==state.epoch)return;state.data=data;
  $('institutionName').textContent=data.context.name;
  $('accessRole').textContent={admin:'Administrador geral',manager:'Gestor institucional',teacher:'Professor'}[data.context.mode];
  $('sidebarInstitution').textContent=data.context.name;$('institutionBrand').hidden=false;
  const logo=typeof data.logo==='string'&&data.logo.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data.logo)?data.logo:'';
  $('institutionLogo').hidden=!logo;if(logo)$('institutionLogo').src=logo;
  setBusy(false);render();
 }catch(e){
  if(ticket!==state.epoch)return;
  if(e?.code==='permission-denied'||e?.code==='unauthenticated'){gate(errorText(e));return;}
  setBusy(false);$('content').innerHTML='<div class="panel empty"><h3>Não foi possível carregar o módulo</h3><p>'+esc(errorText(e))+'</p><button class="btn secondary" data-act="reload">Tentar novamente</button></div>';
 }
}
function dateLabel(d){return d?d.split('-').reverse().join('/'):'Não definida';}
function statusLabel(r){return r.archived?'Arquivada':(STATUSES[r.status]||r.status);}
function setView(v){
 if(!['dashboard','evaluations'].includes(v))return;state.view=v;
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===v));
 $('pageTitle').textContent=v==='dashboard'?'Visão geral':'Avaliações';
 $('sidebar').classList.remove('open');$('mobileMenu').setAttribute('aria-expanded','false');if(state.data&&!state.busy)render();
}
function canCreate(){return state.data?.periods.some(p=>p.status==='aberto');}
function newButton(){return '<button class="btn primary" data-act="new" '+(canCreate()?'':'disabled')+'>＋ Nova avaliação</button>';}
function periodWarning(){return canCreate()?'':'<div class="notice" style="margin-bottom:16px">Não há período letivo aberto '+(state.data.context.mode==='teacher'?'com horário publicado':'')+'. '+(state.data.context.mode==='teacher'?'Solicite à gestão a publicação e seu vínculo acadêmico.':'Cadastre ou abra um período no módulo Horários.')+'</div>';}
function render(){
 if(!state.data)return;
 if(state.view==='dashboard'){
  const r=state.data.records.filter(x=>!x.archived);
  const today=new Date();const td=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
  const next=r.filter(x=>x.status==='planejada'&&x.date>=td).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);
  $('content').innerHTML='<div class="intro"><div><h2>Gestão de avaliações</h2><p>Planeje, organize e acompanhe as avaliações '+(state.data.context.mode==='teacher'?'das suas turmas.':'da sua instituição.')+'</p></div>'+newButton()+'</div>'+periodWarning()+
  '<div class="stats">'+[['Avaliações ativas',r.length],['Rascunhos',r.filter(x=>x.status==='rascunho').length],['Planejadas',r.filter(x=>x.status==='planejada').length],['Aplicadas',r.filter(x=>x.status==='aplicada').length]].map(([a,b])=>'<div class="stat"><span>'+a+'</span><strong>'+b+'</strong></div>').join('')+'</div>'+
  '<div class="dashboard-grid"><section class="panel"><h3>Próximas aplicações</h3>'+(next.length?next.map(x=>'<div class="next-item"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.type)+' · '+esc(x.periodLabel)+'</small></div><time>'+esc(dateLabel(x.date))+'</time></div>').join(''):'<p>Nenhuma avaliação planejada para os próximos dias.</p>')+'<button class="btn secondary" data-act="list">Ver todas as avaliações →</button></section>'+
  '<section class="panel"><h3>Cadastros integrados</h3><p>Turmas, disciplinas, professores e períodos letivos são consultados no módulo Horários, sem duplicar os cadastros.</p><div class="notice">'+(state.data.context.mode==='teacher'?'Seu acesso docente utiliza o horário publicado e seu vínculo acadêmico.':'Sua gestão utiliza os cadastros do período letivo.')+'</div><p style="margin-top:15px;margin-bottom:0">Abrangência de rede de ensino: prevista para a próxima fase de gestão de redes.</p></section></div>';
 }else{
  const years=[...new Set(state.data.records.map(r=>r.year))].sort((a,b)=>b-a);
  $('content').innerHTML='<div class="intro"><div><h2>Avaliações</h2><p>Cadastre, consulte, edite, duplique ou arquive avaliações.</p></div>'+newButton()+'</div>'+periodWarning()+
  '<div class="tabs"><button class="tab '+(!state.filters.archived?'active':'')+'" data-act="active">Ativas</button><button class="tab '+(state.filters.archived?'active':'')+'" data-act="archived">Arquivadas</button></div>'+
  '<div class="filters"><input id="search" type="search" aria-label="Pesquisar avaliações" placeholder="Pesquisar título, tipo, turma ou disciplina" value="'+esc(state.filters.search)+'"><select id="statusFilter" aria-label="Filtrar situação"><option value="">Todas as situações</option>'+Object.entries(STATUSES).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select><select id="scopeFilter" aria-label="Filtrar abrangência"><option value="">Todas as abrangências</option><option value="docente">Docente</option><option value="institucional">Institucional</option></select><select id="yearFilter" aria-label="Filtrar ano letivo"><option value="">Todos os anos</option>'+years.map(y=>'<option>'+y+'</option>').join('')+'</select></div><div id="list"></div>';
  $('statusFilter').value=state.filters.status;$('scopeFilter').value=state.filters.scope;$('yearFilter').value=state.filters.year;
  $('search').oninput=e=>{state.filters.search=e.target.value;renderList();};
  for(const [id,key] of [['statusFilter','status'],['scopeFilter','scope'],['yearFilter','year']])$(id).onchange=e=>{state.filters[key]=e.target.value;renderList();};
  renderList();
 }
}
function renderList(){
 const records=filterRecords(state.data.records,state.filters).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)||a.title.localeCompare(b.title,'pt-BR'));
 $('list').innerHTML='<p class="muted" style="margin-bottom:9px">'+records.length+' avaliação(ões)</p><div class="table-wrap">'+(records.length?'<table class="data-table"><thead><tr><th>Avaliação</th><th>Abrangência</th><th>Turmas / Disciplinas</th><th>Aplicação</th><th>Situação</th><th>Ações</th></tr></thead><tbody>'+records.map(r=>{
  const id=esc(r.id),classes=[...new Set(r.targets.map(x=>x.className))],subjects=[...new Set(r.targets.map(x=>x.subjectName))];
  const button=(a,label,extra='')=>'<button class="btn small '+(a==='archive'?'danger':'secondary')+'" data-act="'+a+'" data-id="'+id+'" '+extra+'>'+label+'</button>';
  return '<tr><td><strong>'+esc(r.title)+'</strong><small>'+esc(r.type)+' · '+esc(r.year)+' · '+esc(r.term)+'</small></td><td>'+esc(SCOPES[r.scope]||r.scope)+'</td><td>'+esc(classes.join(', '))+'<small>'+esc(subjects.join(', '))+'</small></td><td>'+esc(dateLabel(r.date))+'<small>'+esc(r.score)+' pontos</small></td><td><span class="pill '+esc(r.archived?'':r.status)+'">'+esc(statusLabel(r))+'</span></td><td><div class="actions">'+button('details','Detalhes')+(r.archived?button('restore','Restaurar'):button('edit','Editar')+button('archive','Arquivar'))+button('duplicate','Duplicar',canCreate()?'':'disabled')+'</div></td></tr>';
 }).join('')+'</tbody></table>':'<div class="empty"><h3>Nenhuma avaliação encontrada</h3><p>'+(state.filters.archived?'As avaliações arquivadas aparecerão aqui.':'Cadastre uma avaliação ou altere os filtros.')+'</p></div>')+'</div>';
}
function showDetails(r){
 const vals=[['Tipo',r.type],['Abrangência',SCOPES[r.scope]],['Ano letivo',r.year],['Período letivo',r.periodLabel],['Período avaliativo',r.term],['Etapa',r.stage],['Ano / Série',r.grade||'—'],['Aplicação',dateLabel(r.date)],['Pontuação',r.score],['Situação',statusLabel(r)],['Orientações',r.notes||'—']];
 $('detailsBody').innerHTML='<h2 class="detail-title">'+esc(r.title)+'</h2><div class="detail-grid">'+vals.map(([a,b])=>'<div><small>'+a+'</small><p>'+esc(b)+'</p></div>').join('')+'<div class="full"><small>Turmas, disciplinas e professores responsáveis</small>'+r.targets.map(t=>'<p>'+esc(t.className)+' · '+esc(t.subjectName)+' · '+esc(t.teacherName)+'</p>').join('')+'</div></div>';
 details.showModal();
}
function showForm(r=null,duplicate=false){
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
  editor.close();toast(editing?'Avaliação atualizada.':'Avaliação cadastrada.');state.filters={search:'',status:'',scope:'',year:'',archived:false};setView('evaluations');await load(id);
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
 if(a==='new')showForm();else if(a==='list')setView('evaluations');else if(a==='active'||a==='archived'){state.filters.archived=a==='archived';render();}
 else{
  const r=state.data.records.find(x=>x.id===b.dataset.id);if(!r)return;
  if(a==='details')showDetails(r);if(a==='edit')showForm(r);if(a==='duplicate')showForm(r,true);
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
$('institutionPicker').onchange=()=>{state.filters={search:'',status:'',scope:'',year:'',archived:false};load($('institutionPicker').value);};
$('reload').onclick=()=>load($('institutionPicker').value);
$('gateRetry').onclick=start;
$('gateBack').onclick=e=>{if(bridge){e.preventDefault();try{bridge.back();}catch{window.top.location.href=new URL('../',window.location.href).href;}}};
$('backBtn').onclick=()=>bridge?.back();
$('logout').onclick=()=>bridge?.logout();
$('mobileMenu').onclick=()=>{const open=$('sidebar').classList.toggle('open');$('mobileMenu').setAttribute('aria-expanded',String(open));};
$('closeMenu').onclick=()=>{$('sidebar').classList.remove('open');$('mobileMenu').setAttribute('aria-expanded','false');$('mobileMenu').focus();};
start();
