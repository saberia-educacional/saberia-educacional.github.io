import {mountQuestionSheets} from './questions-sheet-ui.js?v=5.2';
import {contentHTML} from './math-content.js?v=5.1';
import {mountMathEditor} from './math-editor.js?v=5.1';
import {esc} from './model.js?v=2.0';
import {Q_TYPES,Q_DIFFICULTIES,Q_VISIBILITY,Q_MAX_IMAGE_BYTES,safeQuestionImage,optionLetter,cleanQuestionFilters,normalizeQuestion,canManageQuestion,questionAnswer,filterQuestions,questionDisciplines} from './questions-model.js?v=3.1';
const $=id=>document.getElementById(id);
const maps=(obj,all)=>'<option value="">'+esc(all)+'</option>'+Object.entries(obj).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');
const clip=(v,n)=>String(v||'').length>n?String(v).slice(0,n-1)+'…':String(v||'');
const stamp=t=>typeof t?.seconds==='number'?new Date(t.seconds*1000).toLocaleString('pt-BR'):'Não disponível';
const questionError=e=>{
 if(e?.code==='permission-denied'||e?.code==='unauthenticated'){
  const phases={'BQ-01':'O servidor recusou a conferência do acesso institucional.','BQ-02':'Não foi possível consultar o banco de questões.','BQ-03':'O Firestore recusou o cadastro da questão.','BQ-04':'O Firestore recusou a edição da questão.','BQ-05':'O Firestore recusou o arquivamento ou restauração.'};
  return (phases[e.avaliaPhase]||'Acesso ao banco não autorizado.')+(e.avaliaPhase?' Código '+e.avaliaPhase+'.':'');
 }
 return e?.message||'Não foi possível concluir a operação.';
};
export function createQuestionUI({root,bridge,getContext,getUid,getDisciplines=()=>[],isActive,toast}){
 const ed=$('questionEditor'),form=$('questionForm'),detail=$('questionDetails');
 const math=mountMathEditor(form,ed);
 let items=null,error='',loading=false,token=0,filters=cleanQuestionFilters(),tab='all',editing=null,imageData='',fileSeq=0,imageLoading=false,saving=false;
 const current=()=>getContext();
 const active=()=>isActive()&&!!current();
 const manageable=q=>canManageQuestion(current(),q,getUid());
 const listFilters=()=>({...filters,mine:tab==='mine',archived:tab==='archived',visibility:tab==='shared'?'institucional':filters.visibility});
 const sheets=mountQuestionSheets({bridge,getContext,getUid,isActive:active,getFiltered:records=>filterQuestions(records,listFilters(),getUid()),onImported:refresh,toast,onError:questionError});
 function hideError(){ $('qFormError').hidden=true;$('qFormError').textContent=''; }
 function formError(e){$('qFormError').hidden=false;$('qFormError').textContent=typeof e==='string'?e:questionError(e);}
 function reset(){
  ++token;++fileSeq;items=null;error='';loading=false;filters=cleanQuestionFilters();tab='all';editing=null;imageData='';imageLoading=false;saving=false;
  if(ed.open)ed.close();if(detail.open)detail.close();
  form.reset();for(const x of form.querySelectorAll('input,select,textarea,button'))x.disabled=false;
  for(let i=0;i<5;i++)$('qOption'+i).value='';
  $('qImagePreview').removeAttribute('src');$('qImagePreview').hidden=true;$('qImageFile').value='';$('qDetailsBody').replaceChildren();hideError();$('qSaveFeedback').textContent='';math.reset();sheets.reset();
 }
 function button(action,label,id='',disabled=false,style='secondary'){return '<button class="btn small '+style+'" data-q="'+action+'"'+(id?' data-id="'+esc(id)+'"':'')+(disabled?' disabled':'')+'>'+esc(label)+'</button>';}
 function show(){
  if(!active())return;
  if(items===null&&!loading&&!error){refresh();return;}
  render();
 }
 async function refresh(){
  if(!active())return;
  const c=current(),ticket=++token;
  loading=true;error='';render();
  try{
   const data=await bridge.loadQuestions(c.id);
   if(ticket!==token||current()?.id!==c.id)return;
   items=data;
  }catch(e){
   if(ticket!==token||current()?.id!==c.id)return;
   items=null;error=questionError(e);
  }finally{
   if(ticket===token){loading=false;if(active())render();}
  }
 }
 function render(){
  if(!active())return;
  const counts=items||[],uid=getUid();
  const actives=counts.filter(q=>!q.archived);
  const header='<div class="intro"><div><h2>Banco de questões</h2><p>Crie, classifique e reutilize questões pessoais e compartilhadas da instituição.</p></div><div class="actions q-sheet-actions"><button class="btn secondary" data-q="import" '+(loading||error?'disabled':'')+'>Importar planilha</button><button class="btn secondary" data-q="export" '+(loading||error?'disabled':'')+'>Exportar lista Excel</button><button class="btn primary" data-q="new" '+(loading||error?'disabled':'')+'>＋ Nova questão</button></div></div>';
  if(loading||items===null){root.innerHTML=header+(error?'<div class="panel empty"><h3>Não foi possível carregar o banco</h3><p>'+esc(error)+'</p>'+button('refresh','Tentar novamente')+'</div>':'<div class="loading">Carregando questões autorizadas…</div>');return;}
  const nav=[['all','Todas',actives.length],['mine','Minhas questões',actives.filter(q=>q.createdBy===uid).length],['shared','Banco institucional',actives.filter(q=>q.visibility==='institucional').length],['archived','Arquivadas',counts.filter(q=>q.archived).length]];
  const disciplines=questionDisciplines(counts.filter(q=>q.archived===filters.archived));
  const sel=(id,label,options)=>'<select id="'+id+'" aria-label="'+label+'">'+options+'</select>';
  root.innerHTML=header+'<div class="tabs q-tabs">'+nav.map(([id,name,n])=>'<button class="tab '+(tab===id?'active':'')+'" data-q="tab" data-id="'+id+'">'+name+' <span class="q-tab-count">'+n+'</span></button>').join('')+'</div>'+
   '<div class="filters q-filters"><input id="qSearch" type="search" placeholder="Buscar enunciado, conteúdo, habilidade ou autor" aria-label="Pesquisar questões" value="'+esc(filters.search)+'">'+sel('qFilterType','Tipo de questão',maps(Q_TYPES,'Todos os tipos'))+sel('qFilterDiscipline','Disciplina','<option value="">Todas as disciplinas</option>'+disciplines.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join(''))+sel('qFilterDifficulty','Dificuldade',maps(Q_DIFFICULTIES,'Todas as dificuldades'))+sel('qFilterVisibility','Visibilidade',maps(Q_VISIBILITY,'Todas as visibilidades'))+'</div>'+
   '<div class="list-toolbar"><div class="list-toolbar-left"><label class="sort-label">Ordenar por <select id="qSort"><option value="recent">Última alteração</option><option value="oldest">Mais antigas</option><option value="discipline">Disciplina</option></select></label>'+button('clear','Limpar filtros')+'</div>'+button('refresh','Atualizar banco')+'</div><div id="qList"></div>';
  $('qSearch').oninput=e=>{filters.search=e.target.value;renderList();};
  for(const [id,key] of [['qFilterType','type'],['qFilterDiscipline','discipline'],['qFilterDifficulty','difficulty'],['qFilterVisibility','visibility'],['qSort','sort']]){
   const el=$(id);el.value=filters[key];filters[key]=el.value;el.onchange=e=>{filters[key]=e.target.value;renderList();};
  }
  $('qFilterVisibility').disabled=tab==='shared';
  renderList();
 }
 function renderList(){
  if(!active()||!items||!$('qList'))return;
  const uid=getUid(),fs=listFilters();
  const results=filterQuestions(items,fs,uid);
  const cards=results.map(q=>{
   const own=q.createdBy===uid,manage=manageable(q),image=safeQuestionImage(q.imageData);
   const buttons=button('details','Ver questão',q.id)+button('copy','Duplicar',q.id)+(manage?(q.archived?button('restore','Restaurar',q.id):button('edit','Editar',q.id)+button('archive','Arquivar',q.id,false,'danger')):'');
   return '<article class="q-card"><div class="q-card-head"><span class="pill q-type">'+esc(Q_TYPES[q.type]||q.type)+'</span><span class="pill q-difficulty '+esc(q.difficulty)+'">'+esc(Q_DIFFICULTIES[q.difficulty]||q.difficulty)+'</span><span class="pill q-visibility">'+(q.visibility==='institucional'?'Institucional':'Privada')+'</span></div><button class="text-button q-statement" data-q="details" data-id="'+esc(q.id)+'">'+contentHTML(q.statement,280)+'</button><div class="q-meta"><strong>'+esc(q.discipline)+'</strong>'+(q.topic?' · '+esc(q.topic):'')+(q.stage?' · '+esc(q.stage):'')+(q.grade?' · '+esc(q.grade):'')+'</div>'+(q.skill?'<p class="q-skill">'+esc(clip(q.skill,180))+'</p>':'')+'<p class="muted">'+esc(q.authorName)+(own?' · Minha autoria':'')+(image?' · Com imagem':'')+'</p><div class="actions">'+buttons+'</div></article>';
  });
  $('qList').innerHTML='<p class="muted q-count">'+results.length+' questão(ões) encontrada(s)</p>'+(cards.length?'<div class="q-grid">'+cards.join('')+'</div>':'<div class="panel empty"><h3>Nenhuma questão encontrada</h3><p>'+(tab==='archived'?'Nenhuma questão arquivada para esta consulta.':'Cadastre uma questão ou altere os filtros.')+'</p></div>');
 }
 function chooseTab(v){
  if(!['all','mine','shared','archived'].includes(v))return;
  tab=v;filters=cleanQuestionFilters();filters.archived=v==='archived';filters.mine=v==='mine';if(v==='shared')filters.visibility='institucional';render();
 }
 function updateType(resetAnswer=false){
  const type=$('qType').value,count=Number($('qOptionCount').value)||4,old=resetAnswer?'':$('qCorrect').value;
  $('qMultiple').hidden=type!=='multipla';$('qOptionCount').disabled=type!=='multipla';
  for(let i=0;i<5;i++){
   const on=type==='multipla'&&i<count;$('qOptionRow'+i).hidden=!on;$('qOption'+i).required=on;$('qOption'+i).disabled=!on;
  }
  const objective=type!=='discursiva';
  $('qCorrectLabel').hidden=!objective;$('qCorrect').required=objective;$('qCorrect').disabled=!objective;
  $('qCorrect').innerHTML='<option value="">Selecione a resposta correta</option>'+(type==='multipla'?Array.from({length:count},(_,i)=>'<option value="'+i+'">Alternativa '+optionLetter(i)+'</option>').join(''):type==='vf'?'<option value="0">Verdadeiro</option><option value="1">Falso</option>':'');
  $('qCorrect').value=old!==''&&Number(old)<(type==='vf'?2:count)?old:'';
  $('qExpectedLabel').hidden=objective;$('qExpected').disabled=objective;$('qExpected').required=!objective;math.sync();
 }
 function syncImage(){
  const img=$('qImagePreview'),has=!!imageData;
  img.hidden=!has;$('qRemoveImage').hidden=!has;$('qImageAltLabel').hidden=!has;$('qImageAlt').required=has;$('qImageAlt').disabled=!has;
  if(has){img.src=imageData;img.alt=$('qImageAlt').value||'Imagem da questão';}else{img.removeAttribute('src');$('qImageAlt').value='';}
  $('qSave').disabled=saving||imageLoading;
 }
 function openEditor(q=null,copy=false){
  if(!active()||loading||saving||imageLoading||(!copy&&q&&(!manageable(q)||q.archived)))return;
  if(detail.open)detail.close();++fileSeq;imageLoading=false;editing=copy?null:q;
  form.reset();for(const x of form.querySelectorAll('input,select,textarea,button'))x.disabled=false;hideError();$('qSaveFeedback').textContent='';$('qImageFile').value='';
  const el=form.elements;const src=q||{};
  $('qEditorTitle').textContent=copy?'Duplicar questão':q?'Editar questão':'Nova questão';
  $('qEditorNotice').textContent=copy?'A cópia será uma nova questão privada, de sua autoria. A questão original não será alterada.':'Questões pessoais são privadas. Ao selecionar Institucional, a questão e o gabarito ficam disponíveis aos professores autorizados da instituição.';
  for(const key of ['type','difficulty','visibility','discipline','topic','stage','grade','skill','keywords','source','statement','expectedAnswer','explanation','imageAlt'])el[key].value=src[key]??({type:'multipla',difficulty:'media',visibility:'pessoal'}[key]??'');
  if(copy){el.visibility.value='pessoal';if(src.createdBy!==getUid())el.source.value=clip('Questão original de '+src.authorName+(src.source?' — '+src.source:''),300);}
  $('qVisibility').disabled=!!editing&&editing.createdBy!==getUid();
  $('qOptionCount').value=String(src.type==='multipla'?src.options.length:4);
  for(let i=0;i<5;i++)$('qOption'+i).value=src.type==='multipla'?(src.options[i]||''):'';
  updateType(true);if(src.type&&src.type!=='discursiva')$('qCorrect').value=String(src.correctIndex);
  const suggestions=questionDisciplines([...(items||[]),...getDisciplines().map(discipline=>({discipline}))]);
  $('qDisciplineSuggestions').innerHTML=suggestions.map(x=>'<option value="'+esc(x)+'">').join('');
  imageData=safeQuestionImage(src.imageData);syncImage();
  math.sync();ed.showModal();
 }
 function showDetails(q){
  if(!active())return;
  const image=safeQuestionImage(q.imageData),answers=q.type==='discursiva'?'':('<div class="q-detail-options">'+(q.options||[]).map((v,i)=>'<div class="q-detail-option '+(i===q.correctIndex?'correct':'')+'"><strong>'+esc(q.type==='multipla'?optionLetter(i)+')':'•')+'</strong><span>'+contentHTML(v)+'</span>'+(i===q.correctIndex?'<span class="q-correct-label">Gabarito</span>':'')+'</div>').join('')+'</div>');
  const vals=[['Disciplina / área',q.discipline],['Conteúdo',q.topic],['Etapa',q.stage],['Ano / série',q.grade],['Habilidade / competência',q.skill],['Palavras-chave',q.keywords],['Fonte / referência',q.source],['Autor(a)',q.authorName],['Criada em',stamp(q.createdAt)],['Última alteração',stamp(q.updatedAt)],['Versão',q.version]];
  $('qDetailsBody').innerHTML='<div class="q-card-head"><span class="pill q-type">'+esc(Q_TYPES[q.type])+'</span><span class="pill q-difficulty '+esc(q.difficulty)+'">'+esc(Q_DIFFICULTIES[q.difficulty])+'</span><span class="pill">'+esc(Q_VISIBILITY[q.visibility])+'</span>'+(q.archived?'<span class="pill">Arquivada</span>':'')+'</div><div class="q-stem">'+contentHTML(q.statement)+'</div>'+(image?'<figure class="q-figure"><img src="'+esc(image)+'" alt="'+esc(q.imageAlt)+'"><figcaption>'+esc(q.imageAlt)+'</figcaption></figure>':'')+answers+'<section class="q-answer"><h3>'+(q.type==='discursiva'?'Resposta esperada / critérios':'Gabarito')+'</h3><p>'+contentHTML(questionAnswer(q))+'</p></section>'+(q.explanation?'<section class="q-explanation"><h3>Resolução / comentário</h3><p>'+contentHTML(q.explanation)+'</p></section>':'')+'<div class="detail-grid q-detail-meta">'+vals.filter(([,v])=>v!==''&&v!=null).map(([a,b])=>'<div><small>'+esc(a)+'</small><p>'+esc(b)+'</p></div>').join('')+'</div>';
  detail.showModal();
 }
 async function archive(q,archived){
  if(!manageable(q)||saving||loading)return;
  if(!confirm(archived?'Arquivar esta questão? Ela deixará de aparecer no banco ativo.':'Restaurar esta questão para o banco ativo?'))return;
  const ticket=token,c=current();saving=true;
  try{
   await bridge.archiveQuestion(c.id,q,archived);
   if(ticket!==token||current()?.id!==c.id)return;
   toast(archived?'Questão arquivada.':'Questão restaurada.');saving=false;await refresh();
  }catch(e){if(ticket===token){saving=false;toast(questionError(e));}}
 }
 $('qType').onchange=()=>updateType(true);
 $('qOptionCount').onchange=()=>updateType();
 $('qImageAlt').oninput=()=>{$('qImagePreview').alt=$('qImageAlt').value||'Imagem da questão';};
 $('qRemoveImage').onclick=()=>{++fileSeq;imageData='';imageLoading=false;$('qImageFile').value='';syncImage();};
 $('qImageFile').onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>Q_MAX_IMAGE_BYTES){formError('Selecione uma imagem PNG, JPEG ou WebP de até 120 KB.');$('qImageFile').value='';return;}
  const n=++fileSeq;imageLoading=true;syncImage();hideError();
  try{
   const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Não foi possível ler a imagem.'));reader.readAsDataURL(file);});
   if(n!==fileSeq||!ed.open)return;
   if(!safeQuestionImage(data))throw Error('Imagem inválida.');imageData=data;
  }catch(e){if(n===fileSeq)formError(e);}finally{if(n===fileSeq){imageLoading=false;syncImage();}}
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!active()||!ed.open||saving||imageLoading)return;
  const c=current(),ticket=token;hideError();
  const input=Object.fromEntries(new FormData(form));input.visibility=form.elements.visibility.value;input.imageData=imageData;
  input.options=$('qType').value==='multipla'?Array.from({length:Number($('qOptionCount').value)},(_,i)=>$('qOption'+i).value):[];
  try{math.validate(editing);normalizeQuestion(input);}catch(err){formError(err);return;}
  saving=true;$('qSaveFeedback').textContent='Salvando no Firestore…';
  for(const x of form.querySelectorAll('input,select,textarea,button'))x.disabled=true;
  try{
   await bridge.saveQuestion(c.id,input,editing);
   if(ticket!==token||current()?.id!==c.id)return;
   const changed=!!editing;ed.close();toast(changed?'Questão atualizada.':'Questão cadastrada.');tab='all';filters=cleanQuestionFilters();saving=false;await refresh();
  }catch(err){if(ticket===token){formError(err);$('qSaveFeedback').textContent='';}}
  finally{
   if(ticket===token){saving=false;for(const x of form.querySelectorAll('input,select,textarea,button'))x.disabled=false;$('qVisibility').disabled=!!editing&&editing.createdBy!==getUid();updateType();syncImage();}
  }
 };
 ed.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
 ed.addEventListener('close',()=>{++fileSeq;imageLoading=false;math.reset();});
 form.querySelectorAll('[data-q-close]').forEach(b=>b.onclick=()=>{if(!saving){++fileSeq;imageLoading=false;ed.close();}});
 $('qDetailsClose').onclick=()=>detail.close();
 root.addEventListener('click',async e=>{
  const b=e.target.closest('[data-q]');if(!b||!active()||saving)return;
  const action=b.dataset.q;
  if(action==='import'){if(!loading&&!error&&!sheets.busy())sheets.open();return;}
  if(action==='export'){if(!loading&&!error&&!sheets.busy())await sheets.exportList();return;}
  if(action==='refresh'){await refresh();return;}
  if(action==='new'){openEditor();return;}
  if(action==='tab'){chooseTab(b.dataset.id);return;}
  if(action==='clear'){chooseTab(tab);return;}
  const q=items?.find(x=>x.id===b.dataset.id);if(!q)return;
  if(action==='details')showDetails(q);
  else if(action==='edit')openEditor(q);
  else if(action==='copy')openEditor(q,true);
  else if(action==='archive'||action==='restore')await archive(q,action==='archive');
 });
 return {show,reset};
}
