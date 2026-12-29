import {KINDS,CATALOGS,TITLES,DESCRIPTIONS,OPTIONS,defaultFor,suggestions,normalize,createId,quorumPreview,roleLabel,nameKey} from './model.js?v=1.0';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const yes=v=>v?'Sim':'Não';
const opt=(k,v)=>OPTIONS[k]?.[v]||v;
const labelKind=k=>TITLES[k]||k;
let api=null,session=null,selected='',ctx=null,records=null,view='dashboard',busy=false,stopWatch=null,seq=0,editing=null,search='',filter='all';
const manager=()=>ctx&&ctx.mode!=='reader';
const activeCount=k=>records?.[k]?.filter(r=>r.data.active).length||0;
const getRecord=(k,id)=>records?.[k]?.find(r=>r.id===id);
const message=e=>e?.code==='permission-denied'?'O servidor recusou o acesso. Confira as regras do Firebase, a aprovação da conta e o vínculo institucional.':e?.message||'Não foi possível concluir a operação.';
function button(label,action,extra='',style='secondary'){return '<button type="button" class="btn '+style+'" data-action="'+action+'" '+extra+'>'+esc(label)+'</button>'}
function flash(text='',type='info'){
 const n=$('notice');n.hidden=!text;n.className='notice-shell '+type;n.textContent=text;
}
function setBusy(value){
 busy=value;for(const node of document.querySelectorAll('#shell button,#shell select,#shell input'))node.disabled=value;
 if($('editor').open){for(const n of $('editForm').querySelectorAll('button,input,select,textarea'))n.disabled=value;}
}
function clearScope(){
 seq++;if(stopWatch)stopWatch();stopWatch=null;ctx=null;records=null;editing=null;
 if($('editor').open)$('editor').close();if($('historyDialog').open)$('historyDialog').close();
 $('content').replaceChildren();$('institutionName').textContent='';$('sideInstitution').textContent='';$('accessRole').textContent='';flash();
}
function gate(text,retry=true){
 clearScope();setBusy(false);$('shell').hidden=true;$('gate').hidden=false;$('gateMessage').textContent=text;$('retry').hidden=!retry;
}
function menu(open){$('sidebar').classList.toggle('open',open);$('openMenu').setAttribute('aria-expanded',String(open));}
async function init(){
 if(window.parent===window){location.replace('../?modulo=conselho');return;}
 try{api=window.parent.getSaberiaConselhoSession?.(window)||null;}catch{api=null;}
 if(!api){gate('Entre no Saberia com uma conta aprovada para acessar o Conselho de Classe.',true);return;}
 gate('Consultando suas instituições…',false);
 try{
  session=await api.choices();
  if(!session.items.length){gate('Nenhuma instituição aprovada disponível. O acesso inicial é destinado à gestão institucional e aos professores ou profissionais com vínculo ativo. Solicite acesso ao gestor.');return;}
  $('institutionPicker').replaceChildren(...session.items.map(i=>new Option(i.name,i.id)));
  $('userName').textContent=session.userName;
  $('gate').hidden=true;$('shell').hidden=false;
  selected=session.items[0].id;view='dashboard';await load(selected);
 }catch(e){gate(message(e));}
}
async function load(i,{keepNotice=false}={}){
 if(!api)return;
 const prevNotice=keepNotice?{text:$('notice').textContent,kind:$('notice').className.replace('notice-shell ','')}:null;
 clearScope();selected=i;const token=seq;
 $('institutionPicker').value=i;$('content').innerHTML='<div class="loading">Consultando configurações institucionais…</div>';setBusy(true);
 try{
  const result=await api.load(i);
  if(token!==seq)return;
  ctx=result.context;records=result.records;
  $('institutionName').textContent=ctx.name;$('sideInstitution').textContent=ctx.name;$('accessRole').textContent=roleLabel[ctx.mode];
  const watched=api.watch(ctx,()=>gate('Seu acesso institucional foi alterado ou encerrado. Verifique a sessão novamente.'));
  if(token!==seq){watched();return;}stopWatch=watched;
  setBusy(false);render();if(prevNotice?.text)flash(prevNotice.text,prevNotice.kind);
 }catch(e){
  if(token!==seq)return;
  setBusy(false);ctx=null;records=null;
  $('content').innerHTML='<div class="empty"><h3>Não foi possível consultar a instituição</h3><p>'+esc(message(e))+'</p>'+button('Tentar novamente','reload', '', 'primary')+'</div>';
 }
}
function show(k){
 if(busy||!records)return;
 view=k;search='';filter='all';menu(false);render();
 window.scrollTo({top:0,behavior:'instant'});
}
function render(){
 if(!records)return;
 $('pageTitle').textContent=view==='dashboard'?'Painel geral':TITLES[view];
 for(const n of document.querySelectorAll('[data-view]')){const active=n.dataset.view===view;n.classList.toggle('active',active);if(active)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');}
 if(view==='dashboard')renderDashboard();
 else if(view==='settings')renderSettings();
 else renderCatalog();
}
function renderDashboard(){
 const completed=Number(records.settings.length>0)+CATALOGS.filter(k=>activeCount(k)>0).length;
 const tiles=CATALOGS.map(k=>'<button class="stat" data-action="view" data-kind="'+k+'"><span>'+esc(TITLES[k])+'</span><strong>'+activeCount(k)+'</strong><small>Ativos · '+records[k].length+' cadastrados</small></button>').join('');
 const setups=KINDS.map(k=>{const done=k==='settings'?records.settings.length>0:activeCount(k)>0;return '<div class="setup-row"><span class="badge '+(done?'active':'warn')+'">'+(done?'Configurado':'Pendente')+'</span><strong>'+esc(TITLES[k])+'</strong>'+button('Abrir','view','data-kind="'+k+'"','small outline')+'</div>'}).join('');
 $('content').innerHTML='<section class="hero"><div><h2>Gestão do Conselho de Classe</h2><p>Organize a configuração pedagógica da sua instituição para o pré-conselho, a reunião e o acompanhamento dos encaminhamentos.</p></div>'+button('Configurar regras','view','data-kind="settings"','secondary')+'</section>'+(!manager()?'<div class="info">Você possui acesso de consulta. A gestão institucional é responsável por configurar os parâmetros.</div>':'')+'<section class="stats" aria-label="Cadastros institucionais">'+tiles+'</section><div class="dash-grid"><section class="panel"><h3>Preparação institucional</h3><p>'+completed+' de 5 áreas possuem regras salvas ou pelo menos um cadastro ativo. Confira se estão de acordo com seu regulamento.</p><div class="progress" aria-label="Progresso da configuração"><div style="width:'+completed/5*100+'%"></div></div>'+setups+'</section><section class="panel"><h3>Etapas do módulo</h3><div class="phase"><span>✓</span><div><strong>Configuração institucional · V1</strong><small class="muted">Disponível nesta versão</small></div></div>'+[['1','Pré-conselho','Agendamento, instrumentos de avaliação e diagnóstico'],['2','Sala do Conselho','Presença, análise, votação e deliberações'],['3','Pós-conselho','Atas, intervenções e acompanhamento']].map(x=>'<div class="phase"><span>'+x[0]+'</span><div><strong>'+x[1]+'</strong><small class="muted">'+x[2]+' · etapa futura</small></div></div>').join('')+'<div class="info" style="margin:12px 0 0">Na V1, não são coletados dados individuais de estudantes. O módulo não depende do Horários nem do Avalia+.</div></section></div>';
}
const kv=(k,v)=>'<div class="kv"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>';
function qLabel(rule,pct){return rule==='absoluta'?'Maioria absoluta':pct+'%'}
function settingsBlocks(d){
 const groups=d.quorumMode==='nenhum'?kv('Obrigatoriedade','Sem quórum obrigatório'):d.quorumMode==='total'?kv('Total dos membros',qLabel(d.totalRule,d.totalPercent)):kv('Docentes',qLabel(d.teacherRule,d.teacherPercent))+kv('Demais profissionais',qLabel(d.otherRule,d.otherPercent));
 return '<div class="settings-view"><section class="panel"><h3>Organização</h3>'+kv('Limite de reuniões ordinárias',d.meetingLimit||'Sem limite definido')+kv('Antecedência mínima',d.noticeDays+' dias')+'</section><section class="panel"><h3>Quórum</h3>'+kv('Regra',opt('quorumMode',d.quorumMode))+groups+'</section><section class="panel"><h3>Segunda chamada</h3>'+kv('Procedimento',opt('secondCall',d.secondCall))+(d.secondCall!=='nao'?kv('Intervalo',d.secondMinutes+' min'):'')+'</section><section class="panel"><h3>Votação</h3>'+kv('Método',opt('voteMethod',d.voteMethod))+(d.voteMethod==='percentual'?kv('Percentual dos aptos',d.votePercent+'%'):'')+kv('Empate',opt('tie',d.tie))+'</section><section class="panel wide"><h3>Referência institucional</h3>'+kv('Regulamento',d.regulationTitle||'Não informado')+'<p class="reg-notes">'+esc(d.regulationNotes||'Sem orientações adicionais.')+'</p></section></div>';
}
function renderSettings(){
 const r=records.settings[0],d=r?.data;
 $('content').innerHTML='<div class="intro"><div><h2>'+TITLES.settings+'</h2><p>'+DESCRIPTIONS.settings+'</p></div><div class="actions">'+(manager()?button(d?'Editar regras':'Configurar regras','edit','data-kind="settings" data-id="general"','primary')+(d?button('Histórico','history','data-kind="settings" data-id="general"'):''):'')+'</div></div>'+(d?'<div class="info">Parâmetros salvos · versão '+r.version+'. As regras orientam a configuração futura do conselho; não há execução de reuniões ou votação na V1.</div>'+settingsBlocks(d):'<section class="empty"><h3>Regras ainda não configuradas</h3><p>'+(manager()?'Defina e salve os parâmetros de acordo com a normativa da sua instituição. Nenhuma regra padrão será adotada automaticamente.':'Aguarde a configuração pelo administrador institucional.')+'</p>'+(manager()?button('Começar configuração','edit','data-kind="settings" data-id="general"','primary'):'')+'</section>');
}
function properties(k,d){
 if(k==='types')return [['Natureza',opt('nature',d.nature)],['Final',yes(d.isFinal)],['Votação',yes(d.voting)]];
 if(k==='periods')return [['Tipo',opt('periodType',d.periodType)],['Ano',d.year||'Reutilizável'],['Ordem',d.order]];
 if(k==='roles')return [['Segmento',opt('segment',d.segment)],['Composição',d.min+' mín. / '+(d.max||'sem limite')+' máx.'],['Acesso previsto',opt('roleAccess',d.roleAccess)],['Voto previsto',opt('vote',d.vote)]];
 return [['Abrangência',opt('target',d.target)],['Instrumento',opt('scale',d.scale)],['Obrigatório',yes(d.required)]];
}
function detailHTML(k,d){return properties(k,d).map(([a,b])=>'<span><b>'+esc(a)+':</b> '+esc(b)+'</span>').join('')}
function renderCatalog(){
 const k=view;
 const admin=manager();
 $('content').innerHTML='<div class="intro"><div><h2>'+esc(TITLES[k])+'</h2><p>'+esc(DESCRIPTIONS[k])+'</p></div><div class="actions">'+(admin?button('Inserir sugestões','suggest','data-kind="'+k+'"','outline')+button('+ Novo cadastro','new','data-kind="'+k+'"','primary'):'')+'</div></div>'+(k==='roles'?'<div class="info">As funções são parâmetros pedagógicos, não atribuições de acesso ao Firebase. Nesta versão, gestores editam configurações e profissionais vinculados consultam-nas.</div>':'')+'<div class="toolbar"><div class="filters"><input id="searchBox" type="search" placeholder="Buscar por nome ou descrição" aria-label="Buscar cadastro" value="'+esc(search)+'"><select id="statusFilter" aria-label="Filtrar situação"><option value="all">Todos</option><option value="active">Ativos</option><option value="inactive">Inativos</option></select></div><span id="listCount" class="muted"></span></div><section id="catalogList" class="list"></section>';
 $('statusFilter').value=filter;
 $('searchBox').addEventListener('input',e=>{search=e.target.value;renderList()});
 $('statusFilter').addEventListener('change',e=>{filter=e.target.value;renderList()});
 renderList();
}
function renderList(){
 const k=view,admin=manager(),q=nameKey(search);
 const items=records[k].filter(r=>(filter==='all'||(filter==='active')===r.data.active)&&(!q||nameKey(r.data.name+' '+r.data.description).includes(q))).sort((a,b)=>(k==='periods'?a.data.year-b.data.year||a.data.order-b.data.order:0)||a.data.name.localeCompare(b.data.name,'pt-BR'));
 $('listCount').textContent=items.length+' de '+records[k].length+' cadastros';
 $('catalogList').innerHTML=items.length?items.map(r=>{
  const d=r.data,attr='data-kind="'+k+'" data-id="'+esc(r.id)+'"';
  return '<article class="item"><div><h3>'+esc(d.name)+'</h3><span class="badge '+(d.active?'active':'inactive')+'">'+(d.active?'Ativo':'Inativo')+'</span><p>'+esc(d.description||'Sem descrição.')+'</p><div class="details">'+detailHTML(k,d)+'</div><small class="muted">Revisão '+r.version+'</small></div>'+(admin?'<div class="actions">'+button('Editar','edit',attr,'small secondary')+button('Histórico','history',attr,'small outline')+button(d.active?'Desativar':'Reativar','toggle',attr,'small outline')+'</div>':'')+'</article>';
 }).join(''):'<div class="empty"><h3>'+(records[k].length?'Nenhum resultado':'Nenhum cadastro nesta área')+'</h3><p>'+(records[k].length?'Altere os filtros de pesquisa.':admin?'Adicione um novo cadastro ou insira sugestões editáveis.':'Aguarde a configuração institucional.')+'</p>'+(admin&&!records[k].length?button('+ Novo cadastro','new','data-kind="'+k+'"','primary'):'')+'</div>';
}
const input=(n,l,v,{type='text',min,max,maxlength,required=false,hint='',wide=false}={})=>'<label class="'+(wide?'wide':'')+'">'+esc(l)+'<input name="'+n+'" type="'+type+'" value="'+esc(v)+'" '+(min===undefined?'':'min="'+min+'"')+' '+(max===undefined?'':'max="'+max+'"')+' '+(maxlength?'maxlength="'+maxlength+'"':'')+' '+(required?'required':'')+'>'+(hint?'<small>'+esc(hint)+'</small>':'')+'</label>';
const area=(n,l,v,max=1000,hint='')=>'<label class="wide">'+esc(l)+'<textarea name="'+n+'" maxlength="'+max+'" rows="3">'+esc(v)+'</textarea>'+(hint?'<small>'+esc(hint)+'</small>':'')+'</label>';
const select=(n,l,v,o=n,hint='')=>'<label>'+esc(l)+'<select name="'+n+'">'+Object.entries(OPTIONS[o]).map(([key,label])=>'<option value="'+key+'" '+(v===key?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>'+(hint?'<small>'+esc(hint)+'</small>':'')+'</label>';
const check=(n,l,v)=>'<label class="check"><input type="checkbox" name="'+n+'" '+(v?'checked':'')+'> '+esc(l)+'</label>';
const num=(n,l,v,min,max,hint='')=>input(n,l,v,{type:'number',min,max,required:true,hint});
const fieldset=(l,html)=>'<fieldset class="form-section"><legend>'+esc(l)+'</legend><div class="form-grid">'+html+'</div></fieldset>';
function settingsFields(d){
 return '<p class="muted" style="margin-bottom:16px">Os valores iniciais são sugestões neutras. Confirme todos os parâmetros antes de salvar.</p>'+
 fieldset('Organização e regulamento',input('regulationTitle','Identificação da normativa',d.regulationTitle,{maxlength:140,wide:true,hint:'Nome, número ou referência do regulamento institucional.'})+num('meetingLimit','Limite de reuniões ordinárias por ano',d.meetingLimit,0,99,'0 = sem limite definido')+num('noticeDays','Antecedência mínima de convocação (dias)',d.noticeDays,0,365)+area('regulationNotes','Orientações institucionais',d.regulationNotes,2000,'Não inclua nomes, notas ou informações sensíveis de pessoas.'))+
 fieldset('Quórum',select('quorumMode','Composição do quórum',d.quorumMode)+
 '<div id="totalFields" class="wide form-grid">'+select('totalRule','Regra para total de membros',d.totalRule,'quorumRule')+num('totalPercent','Percentual mínimo (%)',d.totalPercent,1,100)+'</div>'+
 '<div id="groupFields" class="wide form-grid">'+select('teacherRule','Regra para docentes',d.teacherRule,'quorumRule')+num('teacherPercent','Percentual de docentes (%)',d.teacherPercent,1,100)+select('otherRule','Regra para demais profissionais',d.otherRule,'quorumRule')+num('otherPercent','Percentual de demais profissionais (%)',d.otherPercent,1,100)+'</div><div id="quorumPreview" class="wide preview"></div>')+
 fieldset('Segunda chamada',select('secondCall','Procedimento',d.secondCall)+num('secondMinutes','Intervalo após primeira chamada (minutos)',d.secondMinutes,0,1440))+
 fieldset('Votação',select('voteMethod','Critério de aprovação',d.voteMethod)+num('votePercent','Percentual dos aptos (%)',d.votePercent,1,100)+select('tie','Procedimento em caso de empate',d.tie)+'<div class="wide muted">O sistema ainda não realiza votações. Consenso é tratado como unanimidade dos aptos nesta configuração.</div>');
}
function catalogFields(k,d){
 let more='';
 if(k==='types')more=select('nature','Natureza',d.nature)+check('isFinal','Identifica conselho final',d.isFinal)+check('voting','Prevê votação',d.voting);
 if(k==='periods')more=select('periodType','Tipo do período',d.periodType)+num('year','Ano letivo',d.year,0,2200,'0 = modelo reutilizável; caso contrário, de 1900 a 2200.')+num('order','Ordem de apresentação',d.order,1,99);
 if(k==='roles')more=select('segment','Segmento de representação',d.segment)+select('roleAccess','Acesso previsto na reunião',d.roleAccess,'roleAccess','Não altera o acesso à plataforma.')+num('min','Quantidade mínima (0 = opcional)',d.min,0,999)+num('max','Quantidade máxima (0 = sem limite)',d.max,0,999)+select('vote','Direito a voto previsto',d.vote);
 if(k==='criteria')more=select('target','Abrangência',d.target)+select('scale','Instrumento de registro',d.scale)+check('required','Preenchimento obrigatório',d.required);
 return '<div class="form-grid">'+input('name','Nome',d.name,{maxlength:100,required:true,wide:true})+area('description','Descrição / orientações',d.description)+more+check('active','Cadastro ativo',d.active)+'</div>';
}
function readForm(k){
 const d=defaultFor(k),form=$('editForm');
 for(const key of Object.keys(d)){const el=form.elements.namedItem(key);if(!el)continue;d[key]=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?NaN:Number(el.value)):el.value;}
 return d;
}
function refreshPreview(){
 const raw=readForm('settings');
 $('totalFields').hidden=raw.quorumMode!=='total';
 $('groupFields').hidden=raw.quorumMode!=='grupos';
 const form=$('editForm').elements;
 for(const [n,hidden] of [['totalPercent',raw.quorumMode!=='total'||raw.totalRule!=='percentual'],['teacherPercent',raw.quorumMode!=='grupos'||raw.teacherRule!=='percentual'],['otherPercent',raw.quorumMode!=='grupos'||raw.otherRule!=='percentual'],['votePercent',raw.voteMethod!=='percentual'],['secondMinutes',raw.secondCall==='nao']]){
  const field=form.namedItem(n);field.closest('label').hidden=hidden;if(hidden&&!field.checkValidity())field.value=defaultFor('settings')[n];
 }
 try{
  const sample=quorumPreview(readForm('settings'));$('quorumPreview').textContent=sample.length?'Exemplo ilustrativo (10 membros: 6 docentes e 4 demais profissionais): '+sample.map(([l,n,min])=>l+': '+min+' de '+n).join(' · ')+'.':'Nenhum mínimo definido. Confirme o procedimento com sua instituição.';
 }catch{$('quorumPreview').textContent='Preencha valores válidos para calcular a simulação.'}
}
function openEditor(k,id){
 if(!manager()||busy||!KINDS.includes(k))return;
 let r=id?getRecord(k,id):null;
 if(id&&k!=='settings'&&!r)return;
 const d=r?.data||defaultFor(k);
 editing={k,id:id||createId(),version:r?.version||0,institution:ctx.id};$('editTitle').textContent=r?'Editar configuração':k==='settings'?'Configurar regras':'Novo cadastro';
 $('editorSubtitle').textContent=TITLES[k];$('fields').innerHTML=k==='settings'?settingsFields(d):catalogFields(k,d);$('editError').hidden=true;$('editFeedback').textContent='';
 if(k==='settings')refreshPreview();
 $('editor').showModal();
}
function closeEditor(){if(busy)return;editing=null;$('editor').close();}
function uniqueName(k,d,id){
 if(k==='settings')return true;
 return !records[k].some(r=>r.id!==id&&nameKey(r.data.name)===nameKey(d.name)&&(k!=='periods'||r.data.year===d.year));
}
async function saveEditor(e){
 e.preventDefault();if(!editing||busy||!manager()||ctx.id!==editing.institution)return;
 const {k,id,version,institution}=editing;
 try{
  const d=normalize(k,readForm(k));if(!uniqueName(k,d,id))throw Error('Já existe um cadastro com este nome'+(k==='periods'?' neste ano':'')+'.');
  $('editError').hidden=true;$('editFeedback').textContent='Salvando revisão no Firebase…';setBusy(true);
  const token=seq;
  await api.save(institution,k,id,version,d);
  if(token!==seq)return;
  setBusy(false);closeEditor();flash('Configuração salva com sucesso. O histórico foi preservado.','success');await load(institution,{keepNotice:true});
 }catch(err){if(!editing)return;setBusy(false);$('editError').hidden=false;$('editError').textContent=message(err);$('editFeedback').textContent='';}
}
async function toggle(k,id){
 if(!manager()||busy)return;
 const r=getRecord(k,id);if(!r)return;
 if(!confirm((r.data.active?'Desativar':'Reativar')+' "'+r.data.name+'"? O cadastro e seu histórico serão preservados.'))return;
 const i=ctx.id,token=seq;setBusy(true);
 try{await api.save(i,k,id,r.version,{...r.data,active:!r.data.active});if(token!==seq)return;flash('Situação atualizada.','success');}
 catch(e){if(token!==seq)return;flash(message(e),'error');}
 await load(i,{keepNotice:true});
}
async function suggest(k){
 if(!manager()||busy||!CATALOGS.includes(k))return;
 const missing=suggestions[k].filter(([id,d])=>!getRecord(k,'modelo_'+id)&&uniqueName(k,d,''));
 if(!missing.length){flash('As sugestões desta área já estão cadastradas.','info');return;}
 if(!confirm('Inserir '+missing.length+' sugestões editáveis? São exemplos genéricos, não exigências normativas. Os registros existentes serão mantidos.'))return;
 const i=ctx.id,token=seq;
 setBusy(true);let saved=0;
 try{
  for(const [id,d] of missing){if(token!==seq)return;flash('Salvando sugestões: '+saved+'/'+missing.length+'…');await api.save(i,k,'modelo_'+id,0,d);saved++;}
  if(token!==seq)return;flash(saved+' sugestões cadastradas. Edite ou desative conforme seu regulamento.','success');
 }catch(e){if(token!==seq)return;flash(saved+' de '+missing.length+' sugestões confirmadas. '+message(e)+' A lista será atualizada; confira os registros antes de tentar novamente.','error');}
 await load(i,{keepNotice:true});
}
const labels={name:'Nome',description:'Descrição',active:'Ativo',nature:'Natureza',isFinal:'Conselho final',voting:'Prevê votação',periodType:'Tipo de período',year:'Ano',order:'Ordem',segment:'Segmento',min:'Mínimo',max:'Máximo',roleAccess:'Acesso previsto',vote:'Direito a voto',target:'Abrangência',scale:'Instrumento',required:'Obrigatoriedade',regulationTitle:'Regulamento',regulationNotes:'Orientações',meetingLimit:'Limite de reuniões',noticeDays:'Antecedência (dias)',quorumMode:'Composição do quórum',totalRule:'Regra total',totalPercent:'Percentual total',teacherRule:'Regra docente',teacherPercent:'Percentual docente',otherRule:'Regra demais profissionais',otherPercent:'Percentual demais profissionais',secondCall:'Segunda chamada',secondMinutes:'Intervalo (min)',voteMethod:'Método de votação',votePercent:'Percentual de votos',tie:'Empate'};
function displayValue(key,v){if(typeof v==='boolean')return yes(v);if(['totalRule','teacherRule','otherRule'].includes(key))return opt('quorumRule',v);if(key==='year'&&v===0)return 'Reutilizável';return opt(key,v);}
function dateLabel(value){try{const date=value?.toDate?.()||new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString('pt-BR'):'Data não disponível';}catch{return 'Data não disponível';}}
async function openHistory(k,id){
 if(!manager()||busy)return;
 const i=ctx.id,token=seq;
 $('historyTitle').textContent='Histórico · '+(getRecord(k,id)?.data.name||TITLES[k]);
 $('historyBody').textContent='Carregando revisões…';$('historyDialog').showModal();
 try{
  const rows=await api.history(i,k,id);if(token!==seq||!$('historyDialog').open)return;
  $('historyBody').innerHTML='<p class="muted" style="margin-bottom:14px">Até 50 revisões recentes. Registros de auditoria somente para consulta; as versões anteriores não são apagadas.</p>'+rows.map((r,index)=>'<details class="history-card" '+(index===0?'open':'')+'><summary>Revisão '+r.version+' · '+esc(dateLabel(r.updatedAt))+'</summary><p>UID responsável: '+esc(r.updatedBy)+'</p>'+Object.entries(r.data).map(([k,v])=>kv(labels[k]||k,displayValue(k,v))).join('')+'</details>').join('')+(!rows.length?'<p>Nenhuma revisão encontrada.</p>':'');
 }catch(e){if(token===seq&&$('historyDialog').open)$('historyBody').textContent=message(e);}
}
$('content').addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b||busy)return;const {action,kind,id}=b.dataset;
 if(action==='view')show(kind);if(action==='reload')load(selected);if(action==='new')openEditor(kind);if(action==='edit')openEditor(kind,id);if(action==='history')openHistory(kind,id);if(action==='toggle')toggle(kind,id);if(action==='suggest')suggest(kind);
});
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>show(b.dataset.view));
$('institutionPicker').addEventListener('change',e=>{if(busy)return;view='dashboard';search='';filter='all';load(e.target.value);});
$('reload').addEventListener('click',()=>{if(!busy)load(selected)});
$('retry').addEventListener('click',init);
$('editForm').addEventListener('submit',saveEditor);
$('editForm').addEventListener('input',()=>{if(editing?.k==='settings'&&!busy)refreshPreview()});
$('cancelEdit').addEventListener('click',closeEditor);$('cancelFooter').addEventListener('click',closeEditor);
$('editor').addEventListener('cancel',e=>{if(busy)e.preventDefault();else editing=null});
$('closeHistory').addEventListener('click',()=>$('historyDialog').close());
$('openMenu').addEventListener('click',()=>menu(true));$('closeMenu').addEventListener('click',()=>menu(false));
$('back').addEventListener('click',()=>api?.back());
$('logout').addEventListener('click',()=>{if(!busy)api?.logout()});
$('gateBack').addEventListener('click',e=>{if(api){e.preventDefault();try{api.back()}catch{window.top.location.href='../';}}});
init();
