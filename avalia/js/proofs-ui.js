import {contentHTML} from './math-content.js?v=5.1';
import {esc} from './model.js?v=2.0';
import {Q_TYPES,Q_DIFFICULTIES,cleanQuestionFilters,filterQuestions,questionDisciplines,safeQuestionImage} from './questions-model.js?v=3.1';
import {MAX_PROOF_QUESTIONS,scoreUnits,pointsText,distributePoints,drawQuestions,readProof,snapshotQuestion} from './proofs-model.js?v=5.4';
import {proofMarkup,openProofPrint} from './proofs-print.js?v=5.4';
const $=id=>document.getElementById(id);
const clip=(s,n=180)=>String(s??'').length>n?String(s).slice(0,n-1)+'…':String(s??'');
const btn=(a,label,id='',disabled=false,kind='secondary')=>'<button type="button" class="btn small '+kind+'" data-p="'+a+'"'+(id?' data-id="'+esc(id)+'"':'')+(disabled?' disabled data-p-disabled':'')+'>'+esc(label)+'</button>';
const opts=(values,empty)=>'<option value="">'+esc(empty)+'</option>'+values.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('');
const errorText=e=>{
 const code=e?.avaliaPhase;
 const byCode={'PR-01':'Acesso institucional recusado.','PR-02':'Não foi possível consultar a prova.','PR-03':'Não foi possível consultar a avaliação vinculada.','PR-04':'Uma questão não está mais acessível. Atualize o banco.','PR-05':'O Firestore recusou o cadastro da prova.','PR-06':'O Firestore recusou a edição da prova. Atualize e confira a versão.','PR-07':'O Firestore recusou a mudança de situação.'};
 if(e?.code==='permission-denied'||e?.code==='unauthenticated')return (byCode[code]||'Acesso não autorizado.')+(code?' Código '+code+'.':'');
 return e?.message||'Não foi possível completar a operação.';
};
export function createProofUI({root,bridge,getContext,getUid,getEvaluations,getBranding,isActive,toast}){
 const ed=$('proofEditor'),form=$('proofForm'),preview=$('proofPreview');
 const el=form.elements;
 let rows=null,loading=false,error='',epoch=0,editorEpoch=0,archived=false,search='',evalFilter='',pendingEval='',bank=[],bankLoading=false,selected=[],baseSnaps=new Map(),editing=null,copying=null,saving=false,filter=cleanQuestionFilters(),page=0,previewing=null,popups=[];
 const active=()=>isActive()&&!!getContext();
 const current=()=>getContext();
 const evals=()=>getEvaluations().filter(r=>!r.archived);
 const evaluation=()=>evals().find(r=>r.id===el.evaluationId.value);
 const currentRow=id=>rows?.find(r=>r.id===id&&r.createdBy===getUid());
 const owned=r=>r?.createdBy===getUid();
 function reset(){
  ++epoch;++editorEpoch;rows=null;loading=false;error='';archived=false;search='';evalFilter='';pendingEval='';bank=[];bankLoading=false;selected=[];baseSnaps.clear();editing=copying=previewing=null;saving=false;filter=cleanQuestionFilters();page=0;
  if($('pInspect').open)$('pInspect').close();if(ed.open)ed.close();if(preview.open)preview.close();$('pInspectBody').replaceChildren();$('pSaveStatus').textContent='';form.reset();$('pPreviewPaper').replaceChildren();$('pBankList').replaceChildren();$('pSelected').replaceChildren();
  for(const w of popups){try{if(!w.closed)w.close();}catch{}}popups=[];
 }
 function show(){
  if(!active())return;
  if(rows===null&&!loading&&!error){refresh();return;}render();
  if(pendingEval&&!loading&&rows!==null){const id=pendingEval;pendingEval='';openEditor(null,false,id);}
 }
 function startForEvaluation(id){pendingEval=id;show();}
 async function refresh(){
  if(!active())return;
  const c=current(),ticket=++epoch;loading=true;error='';render();
  try{const data=await bridge.loadProofs(c.id);if(ticket!==epoch)return;rows=data.filter(owned);}
  catch(e){if(ticket!==epoch)return;rows=null;error=errorText(e);}
  finally{if(ticket===epoch){loading=false;if(active())show();}}
 }
 function render(){
  if(!active())return;
  root.innerHTML='<div class="intro"><div><h2>Elaboração de provas</h2><p>Monte provas a partir das suas avaliações e das questões disponíveis no banco.</p></div><button class="btn primary" data-p="new" '+(loading||error||!evals().length?'disabled':'')+'>＋ Nova prova</button></div>';
  if(loading||rows===null){root.insertAdjacentHTML('beforeend',error?'<div class="panel empty"><h3>Não foi possível carregar as provas</h3><p>'+esc(error)+'</p>'+btn('refresh','Tentar novamente')+'</div>':'<div class="loading">Carregando provas…</div>');return;}
  if(!evals().length)root.insertAdjacentHTML('beforeend','<div class="notice p-no-eval">Cadastre ou restaure uma avaliação antes de montar uma nova prova.</div>');
  root.insertAdjacentHTML('beforeend','<div class="tabs"><button class="tab '+(!archived?'active':'')+'" data-p="active">Ativas ('+rows.filter(r=>!r.archived).length+')</button><button class="tab '+(archived?'active':'')+'" data-p="archived">Arquivadas ('+rows.filter(r=>r.archived).length+')</button></div><div class="filters"><input id="pSearch" type="search" placeholder="Pesquisar prova ou avaliação" aria-label="Pesquisar provas" value="'+esc(search)+'"><select id="pEvalFilter" aria-label="Filtrar avaliação">'+opts(Array.from(new Map(getEvaluations().map(r=>[r.id,r.title]))),'Todas as avaliações')+'</select>'+btn('refresh','Atualizar provas')+'</div><div id="pList"></div>');
  $('pSearch').oninput=e=>{search=e.target.value;renderList();};$('pEvalFilter').value=evalFilter;evalFilter=$('pEvalFilter').value;$('pEvalFilter').onchange=e=>{evalFilter=e.target.value;renderList();};
  renderList();
 }
 function renderList(){
  const list=$('pList');if(!list)return;
  const term=search.trim().toLocaleLowerCase('pt-BR');
  const rs=rows.filter(r=>r.archived===archived&&(!evalFilter||r.evaluationId===evalFilter)).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)||a.title.localeCompare(b.title,'pt-BR'));
  const cards=[];
  for(const r of rs){
   let p;try{p=readProof(r);}catch(e){cards.push('<div class="panel"><strong>'+esc(r.title)+'</strong><p>Conteúdo inválido. Nenhuma alteração efetuada.</p></div>');continue;}
   if(term&&!(r.title+' '+p.evaluation.title+' '+p.evaluation.disciplines.join(' ')).toLocaleLowerCase('pt-BR').includes(term))continue;
   const ev=evals().find(x=>x.id===r.evaluationId),locked=!ev;
   const actions=btn('view','Visualizar / gabarito',r.id)+(!locked?btn('copy','Duplicar',r.id):'')+(r.archived?btn('restore','Restaurar',r.id):((r.status==='rascunho'?btn('edit','Editar',r.id,locked):btn('reopen','Reabrir',r.id,locked))+btn('archive','Arquivar',r.id,false,'danger')));
   cards.push('<article class="q-card p-card"><div class="q-card-head"><span class="pill '+(r.status==='pronta'?'aplicada':'')+'">'+(r.archived?'Arquivada':r.status==='pronta'?'Pronta':'Rascunho')+'</span><span class="pill">'+(r.formCount===1?'Versão única':r.formCount+' versões')+'</span></div><button class="text-button q-statement" data-p="view" data-id="'+esc(r.id)+'">'+esc(r.title)+'</button><div class="q-meta">'+esc(p.evaluation.title)+'</div><p class="muted">'+esc(p.evaluation.classes.join(', '))+' · '+r.questionCount+' questões · '+pointsText(r.totalPoints)+' pontos</p>'+(locked?'<p class="warning-text">Avaliação indisponível ou arquivada. Histórico preservado.</p>':ev.version!==r.evaluationVersion?'<p class="warning-text">Avaliação alterada após a montagem. Revise antes de aplicar.</p>':'')+'<div class="actions">'+actions+'</div></article>');
  }
  list.innerHTML='<p class="muted q-count">'+cards.length+' prova(s)</p>'+(cards.length?'<div class="q-grid">'+cards.join('')+'</div>':'<div class="panel empty"><h3>Nenhuma prova encontrada</h3><p>Monte uma prova a partir de uma avaliação ativa.</p></div>');
 }
 function showError(s=''){$('pError').hidden=!s;$('pError').textContent=s;}
 function syncControls(){
  const disabled=saving||bankLoading;
  for(const x of form.querySelectorAll('input,select,textarea,button'))x.disabled=disabled||x.hasAttribute('data-p-disabled');
  el.evaluationId.disabled=disabled||!!editing||!!copying;
  el.shuffleQuestions.disabled=disabled||Number(el.formCount.value)===1;
  el.shuffleOptions.disabled=disabled||Number(el.formCount.value)===1;
  if(!evaluation()){for(const x of $('pBuilder').querySelectorAll('input,select,textarea,button'))x.disabled=true;}
  $('pSaveDraft').disabled=disabled||!evaluation()||!selected.length;
  $('pSaveReady').disabled=disabled||!evaluation()||!selected.length;
  $('pCancel').disabled=saving;
 }
 function selectEvaluation(fill=false){
  const ev=evaluation();
  $('pBuilder').hidden=!ev;
  if(ev){
   if(fill&&!editing&&!copying){el.title.value=ev.title;el.instructions.value=ev.notes||'';}
   let summary='';try{summary=pointsText(scoreUnits(ev.score))+' pontos';}catch(e){summary=e.message;}
   $('pEvalSummary').textContent=ev.targets.map(t=>t.className+' / '+t.subjectName).filter((v,i,a)=>a.indexOf(v)===i).join(' · ')+' | '+summary;
  }else $('pEvalSummary').textContent='Selecione uma avaliação ativa.';
  if(el.pointMode.value==='equal')equalize();renderSelected();renderBank();syncControls();
 }
 async function openEditor(r=null,duplicate=false,evalId=''){
  if(!active()||saving)return;
  if(r&&!evals().some(e=>e.id===r.evaluationId)){toast('A avaliação vinculada está indisponível ou arquivada.');return;}
  let p=null;if(r){try{p=readProof(r);}catch(e){toast(errorText(e));return;}}
  const editTicket=++editorEpoch;editing=duplicate?null:r;copying=duplicate?r:null;bank=[];bankLoading=true;selected=[];baseSnaps=new Map();filter=cleanQuestionFilters();page=0;form.reset();showError();
  $('pEditorTitle').textContent=duplicate?'Duplicar prova':r?'Editar prova':'Nova prova';
  el.evaluationId.innerHTML=opts(evals().map(e=>[e.id,e.title+' — '+e.periodLabel]),'Selecione uma avaliação');
  el.evaluationId.value=r?.evaluationId||evalId||(evals().length===1?evals()[0].id:'');
  if(p){
   el.title.value=duplicate?(r.title.slice(0,150)+' (cópia)'):r.title;el.instructions.value=p.instructions;el.pointMode.value=p.pointMode;el.formCount.value=String(p.formCount);el.shuffleQuestions.checked=p.shuffleQuestions;el.shuffleOptions.checked=p.shuffleOptions;el.showPoints.checked=p.showPoints;el.responseLines.value=String(p.responseLines);
   for(const q of p.questions){baseSnaps.set(q.id,q);selected.push({q,points:q.points/100});}
  }
  $('pQuestionSearch').value='';$('pTypeFilter').value='';$('pDifficultyFilter').value='';$('pDisciplineFilter').innerHTML='<option value="">Todas as disciplinas</option>';$('pDrawCount').value='5';
  selectEvaluation(!r);
  if(p&&evaluation()?.version!==p.evaluation.version)showError('A avaliação foi alterada desde a montagem. Confira os vínculos e a pontuação antes de salvar.');
  ed.showModal();syncControls();
  const ticket=epoch,c=current();
  try{const qs=await bridge.loadQuestions(c.id);if(ticket!==epoch||editTicket!==editorEpoch||!ed.open||current()?.id!==c.id)return;bank=qs.filter(q=>!q.archived);}
  catch(e){if(ticket!==epoch||editTicket!==editorEpoch||!ed.open)return;showError(errorText(e));}
  finally{if(ticket===epoch&&editTicket===editorEpoch&&ed.open){bankLoading=false;$('pDisciplineFilter').innerHTML=opts(questionDisciplines(bank).map(v=>[v,v]),'Todas as disciplinas');renderBank();syncControls();}}
 }
 function equalize(){
  const ev=evaluation();if(!ev||!selected.length)return;
  try{const pts=distributePoints(scoreUnits(ev.score),selected.length);selected.forEach((item,i)=>item.points=pts[i]/100);}
  catch{selected.forEach(x=>x.points=0);}
 }
 function totals(){
  let sum=0,valid=true,total=0;
  try{total=scoreUnits(evaluation()?.score);}catch{valid=false;}
  for(const x of selected){try{sum+=scoreUnits(x.points);}catch{valid=false;}}
  const good=valid&&selected.length>0&&sum===total;
  $('pTotal').textContent=selected.length+' / '+MAX_PROOF_QUESTIONS+' questões · '+pointsText(sum)+' de '+pointsText(total)+' pontos';
  $('pTotal').className=good?'positive-note':'notice';
  $('pTotal').setAttribute('aria-label',good?'Pontuação conferida':'Confira a soma da pontuação');
 }
 function renderSelected(){
  const custom=el.pointMode.value==='custom';
  $('pSelected').innerHTML=selected.length?selected.map(({q,points},i)=>'<article class="p-selected-row"><div class="p-order">'+(i+1)+'</div><div class="p-selected-copy"><strong>'+contentHTML(q.statement,125)+'</strong><small>'+esc(q.discipline)+' · '+esc(Q_TYPES[q.type])+'</small></div><label class="p-point-input">Pontos<input type="number" min=".01" max="10000" step=".01" aria-label="Pontos questão '+(i+1)+'" data-p-point="'+i+'" value="'+esc(points)+'" '+(!custom?'readonly':'')+'></label><div class="actions">'+btn('up','↑',String(i),i===0)+btn('down','↓',String(i),i===selected.length-1)+btn('remove','Remover',String(i))+'</div></article>').join(''):'<div class="empty"><p>Nenhuma questão selecionada.</p></div>';
  totals();
 }
 function eligible(){
  return filterQuestions(bank,filter,getUid()).filter(q=>!selected.some(x=>x.q.id===q.id));
 }
 function renderBank(){
  const list=$('pBankList');
  if(bankLoading){list.innerHTML='<div class="loading">Consultando questões autorizadas…</div>';$('pBankCount').textContent='';return;}
  const items=eligible(),per=10,maxPage=Math.max(0,Math.ceil(items.length/per)-1);page=Math.min(page,maxPage);
  $('pBankCount').textContent=items.length+' questão(ões) disponível(is) para seleção e sorteio';
  list.innerHTML=(items.length?items.slice(page*per,(page+1)*per).map(q=>'<article class="p-bank-row"><div><strong>'+contentHTML(q.statement,170)+'</strong><small>'+esc(q.discipline)+' · '+esc(Q_TYPES[q.type])+' · '+esc(Q_DIFFICULTIES[q.difficulty])+(q.visibility==='institucional'?' · Institucional':' · Pessoal')+'</small></div><div class="actions">'+btn('inspect','Ver',q.id)+btn('add','Adicionar',q.id,selected.length>=MAX_PROOF_QUESTIONS,'primary')+'</div></article>').join(''):'<div class="empty"><p>Nenhuma questão disponível para esses critérios.</p></div>')+(maxPage?'<div class="p-page">'+btn('prev','←', '',page===0)+'<span>Página '+(page+1)+' de '+(maxPage+1)+'</span>'+btn('next','→','',page===maxPage)+'</div>':'');
 }
 function choose(q){
  if(selected.length>=MAX_PROOF_QUESTIONS||selected.some(x=>x.q.id===q.id))return;
  selected.push({q:baseSnaps.get(q.id)||snapshotQuestion(q),points:1});
 }
 function afterChange(){if(el.pointMode.value==='equal')equalize();renderSelected();renderBank();syncControls();}
 function previewRecord(r){
  try{
   const p=readProof(r);previewing=r;$('pPreviewTitle').textContent=r.title;
   $('pPreviewVersion').innerHTML=p.forms.map((f,i)=>'<option value="'+i+'">'+esc(f.label==='Única'?'Versão única':'Versão '+f.label)+'</option>').join('');
   $('pPreviewKind').value='student';const distinct=new Set(p.forms.map(f=>JSON.stringify(f.items))).size;
   $('pPreviewNotice').textContent=(r.status==='pronta'?'Prova pronta. Selecione a versão e o documento para impressão.':'Rascunho. Conclua a montagem antes de imprimir.')+(distinct<p.forms.length?' Algumas versões têm ordem ou alternativas idênticas; confira as opções de embaralhamento e a quantidade de questões.':'');
   $('pPrintOne').disabled=r.status!=='pronta';$('pPrintAll').disabled=r.status!=='pronta'||r.formCount===1;
   renderPreview();preview.showModal();
  }catch(e){toast(errorText(e));}
 }
 function renderPreview(){if(!previewing)return;$('pPreviewPaper').innerHTML=proofMarkup(previewing,Number($('pPreviewVersion').value),$('pPreviewKind').value==='key',getBranding());}
 async function mutate(action,r){
  if(!r||!active()||loading)return;
  if(!confirm(action==='reopen'?'Reabrir esta prova? Novas edições poderão alterar versões e gabaritos.':action==='archive'?'Arquivar esta prova? O histórico será preservado.':'Restaurar esta prova?'))return;
  const ticket=epoch,c=current();loading=true;render();
  try{if(action==='reopen')await bridge.reopenProof(c.id,r);else await bridge.archiveProof(c.id,r,action==='archive');if(ticket!==epoch)return;toast('Prova '+(action==='reopen'?'reaberta':action==='archive'?'arquivada':'restaurada')+'.');await refresh();}
  catch(e){if(ticket===epoch){toast(errorText(e));loading=false;render();}}
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-p]');if(!b||!active()||loading)return;
  const a=b.dataset.p,r=currentRow(b.dataset.id);
  if(a==='new')openEditor();else if(a==='refresh')refresh();else if(a==='active'||a==='archived'){archived=a==='archived';render();}
  else if(r&&a==='view')previewRecord(r);else if(r&&a==='edit'&&r.status==='rascunho'&&!r.archived)openEditor(r);else if(r&&a==='copy')openEditor(r,true);else if(r&&['archive','restore','reopen'].includes(a))mutate(a,r);
 });
 ed.addEventListener('click',e=>{
  const b=e.target.closest('[data-p]');if(!b||saving||bankLoading)return;
  const a=b.dataset.p,i=Number(b.dataset.id),q=bank.find(x=>x.id===b.dataset.id);
  if(a==='add'&&q){try{choose(q);afterChange();}catch(err){showError(errorText(err));}}
  if(a==='inspect'&&q){
   const d=$('pInspect');$('pInspectBody').innerHTML='<h3>'+esc(q.discipline)+'</h3><p class="p-inspect-statement">'+contentHTML(q.statement)+'</p>'+(safeQuestionImage(q.imageData)?'<img class="q-preview-image" src="'+esc(q.imageData)+'" alt="'+esc(q.imageAlt)+'">':'')+(q.options||[]).map((v,j)=>'<p>'+String.fromCharCode(65+j)+') '+contentHTML(v)+(j===q.correctIndex?' — correta':'')+'</p>').join('')+(q.expectedAnswer?'<p><b>Resposta esperada:</b> '+contentHTML(q.expectedAnswer)+'</p>':'');d.showModal();
  }
  if(a==='remove'&&selected[i]){selected.splice(i,1);afterChange();}
  if(a==='up'&&i>0&&selected[i]){[selected[i-1],selected[i]]=[selected[i],selected[i-1]];afterChange();}
  if(a==='down'&&i>=0&&i<selected.length-1){[selected[i+1],selected[i]]=[selected[i],selected[i+1]];afterChange();}
  if(a==='prev'){page=Math.max(0,page-1);renderBank();}if(a==='next'){page++;renderBank();}
  if(a==='draw'){try{for(const q of drawQuestions(eligible(),selected.map(x=>x.q.id),Number($('pDrawCount').value)))choose(q);showError();afterChange();}catch(err){showError(errorText(err));}}
 });
 $('pInspectClose').onclick=()=>$('pInspect').close();
 $('pSelected').oninput=e=>{const i=Number(e.target.dataset.pPoint);if(selected[i]&&el.pointMode.value==='custom'){selected[i].points=e.target.value;totals();}};
 for(const [id,k] of [['pTypeFilter','type'],['pDisciplineFilter','discipline'],['pDifficultyFilter','difficulty']])$(id).onchange=e=>{filter[k]=e.target.value;page=0;renderBank();};
 $('pQuestionSearch').oninput=e=>{filter.search=e.target.value;page=0;renderBank();};
 el.evaluationId.onchange=()=>{showError();selectEvaluation(true);};
 el.pointMode.onchange=()=>{if(el.pointMode.value==='equal')equalize();renderSelected();};
 el.formCount.onchange=syncControls;
 $('pCancel').onclick=()=>{if(!saving)ed.close();};
 ed.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
 ed.addEventListener('close',()=>{if(!ed.open){++editorEpoch;if($('pInspect').open)$('pInspect').close();$('pInspectBody').replaceChildren();bank=[];bankLoading=false;}});
 form.onsubmit=async e=>{
  e.preventDefault();if(saving||bankLoading||!active()||!evaluation())return;
  const ev=evaluation(),status=e.submitter?.id==='pSaveReady'?'pronta':'rascunho';
  if(status==='pronta'&&!confirm('Concluir a prova? As versões e os gabaritos serão fixados até uma reabertura explícita.'))return;
  const input={evaluationId:ev.id,evaluationVersion:ev.version,title:el.title.value,instructions:el.instructions.value,pointMode:el.pointMode.value,formCount:Number(el.formCount.value),shuffleQuestions:el.shuffleQuestions.checked,shuffleOptions:el.shuffleOptions.checked,showPoints:el.showPoints.checked,responseLines:Number(el.responseLines.value),status,items:selected.map(({q,points})=>({id:q.id,sourceVersion:q.sourceVersion,points}))};
  showError();const c=current(),ticket=epoch;saving=true;syncControls();$('pSaveStatus').textContent='Salvando prova…';
  try{await bridge.saveProof(c.id,input,editing,copying);if(ticket!==epoch)return;saving=false;$('pSaveStatus').textContent='';ed.close();toast(status==='pronta'?'Prova concluída.':'Rascunho salvo.');await refresh();}
  catch(err){if(ticket===epoch&&ed.open)showError(errorText(err));}
  finally{if(ticket===epoch){saving=false;syncControls();$('pSaveStatus').textContent='';}}
 };
 $('pPreviewClose').onclick=()=>preview.close();
 $('pPreviewKind').onchange=renderPreview;$('pPreviewVersion').onchange=renderPreview;
 function print(all){
  if(!previewing||previewing.status!=='pronta'||!active())return;
  try{popups=popups.filter(w=>!w.closed);popups.push(openProofPrint(previewing,all?Array.from({length:previewing.formCount},(_,i)=>i):[Number($('pPreviewVersion').value)],$('pPreviewKind').value==='key',getBranding()));}catch(e){toast(errorText(e));}
 }
 $('pPrintOne').onclick=()=>print(false);$('pPrintAll').onclick=()=>print(true);
 preview.addEventListener('close',()=>{previewing=null;$('pPreviewPaper').replaceChildren();});
 return {show,reset,startForEvaluation};
}
