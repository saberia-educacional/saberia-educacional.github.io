import {esc} from './model.js?v=2.0';
import {readProof,pointsText} from './proofs-model.js?v=4.0';
import {readSheet,toGray} from './omr-engine.js?v=5.0';
import {cardMarkup,openCardPrint,openCardsPrint} from './correction-card.js?v=5.3';
import {LETTERS,reviewReading,manualReview} from './correction-model.js?v=5.0';
import {resultPreview,manualPoints,readResult} from './results-model.js?v=5.3';
import {contentHTML} from './math-content.js?v=5.1';
const $=id=>document.getElementById(id);
const btn=(act,label,kind='secondary',disabled=false,code='')=>'<button type="button" class="btn '+kind+'" data-c="'+act+'" '+(code?'data-code="'+esc(code)+'" ':'')+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
const statusNames={correct:'Correta',wrong:'Incorreta',blank:'Em branco',multiple:'Múltipla',invalid:'Inválida',discursiva:'Discursiva — pendente',corrigida:'Discursiva — corrigida'};
const typeNames={multipla:'Múltipla escolha',vf:'Verdadeiro/falso',discursiva:'Discursiva'};
const humanAnswer=(v,type)=>v==='-'?'Em branco':v==='*'?'Múltipla':type==='vf'&&v==='A'?'A · V':type==='vf'&&v==='B'?'B · F':v;
const timeText=x=>{try{const d=x?.toDate?x.toDate():new Date(x);return Number.isFinite(+d)?d.toLocaleString('pt-BR'):'—';}catch{return '—';}};
export function createCorrectionUI({root,bridge,getContext,getUid,getBranding,isActive,toast}){
 let epoch=0,scanEpoch=0,rows=null,choice='',record=null,proof=null,error='',loading=false,reading=false,stream=null,starting=false,review=null,photo='',scanMessage='',cardOpen=false,popups=[],mode='avalia';
 let detail=null,roster=[],classIds=new Set(),studentIds=new Set(),distribution='alternate',fixedForm=0,busy=false,progress='',bound=null,discursive={},expectedVersion=0,reason='',studentChoice='',history=[],historyCode='',historyError='',contextError='';
 const active=()=>isActive()&&!!getContext();
 const blocked=()=>loading||busy||reading||starting;
 const editable=()=>!record?.archived&&!blocked();
 const assignment=code=>detail?.assigned.find(a=>a.code===code);
 const savedFor=code=>detail?.results.find(a=>a.code===code);
 const formLabel=i=>proof?.forms[i]?.label??'—';
 const validTicket=t=>t===epoch&&active();
 function stopCamera(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}starting=false;const v=$('cVideo');if(v){v.srcObject=null;v.hidden=true;}}
 function clearScan(){++scanEpoch;stopCamera();review=null;photo='';scanMessage='';reading=false;bound=null;discursive={};expectedVersion=0;reason='';studentChoice='';}
 function clearDetail(){detail=null;roster=[];classIds=new Set();studentIds=new Set();distribution='alternate';fixedForm=0;busy=false;progress='';history=[];historyCode='';historyError='';contextError='';}
 function reset(){++epoch;clearScan();clearDetail();rows=null;choice='';record=proof=null;error='';loading=false;cardOpen=false;mode='avalia';for(const w of popups){try{if(!w.closed)w.close();}catch{}}popups=[];}
 function leave(){reset();}
 function show(){if(!active())return;if(rows===null&&!loading&&!error)refresh();else render();}
 async function refresh(){
  if(!active())return;
  reset();const ticket=epoch;loading=true;render();
  try{
   const c=getContext(),data=await bridge.loadProofs(c.id);if(!validTicket(ticket))return;
   rows=data.filter(r=>r.createdBy===getUid()&&r.institutionId===c.id&&r.status==='pronta').map(r=>{try{return {r,p:readProof(r)}}catch{return null}}).filter(Boolean).sort((a,b)=>a.r.title.localeCompare(b.r.title,'pt-BR'));
  }catch(e){if(validTicket(ticket))error=e?.code==='permission-denied'?'Acesso à prova não autorizado.':e?.message||'Não foi possível carregar as provas.';}
  finally{if(validTicket(ticket)){loading=false;render();}}
 }
 const info=()=>{const objectives=proof.questions.filter(q=>q.type!=='discursiva').length;return {objectives,discursive:proof.questions.length-objectives};};
 async function select(id){++epoch;clearScan();clearDetail();cardOpen=false;choice=id;const found=rows?.find(x=>x.r.id===id);record=found?.r||null;proof=found?.p||null;render();if(!record)return;
  const t=epoch;busy=true;progress='Carregando estudantes vinculados e resultados…';render();
  try{const d=await bridge.loadCorrectionContext(getContext().id,id);if(!validTicket(t))return;detail=d;record=d.exam;proof=readProof(record);classIds=new Set(d.classes.map(c=>c.id));for(const r of d.results)readResult(record,r);}
  catch(e){if(validTicket(t)){detail=null;contextError=e.message||'Não foi possível carregar a correção.';}}
  finally{if(validTicket(t)){busy=false;progress='';render();}}
 }
 async function loadRoster(){
  if(!detail||!classIds.size)return toast('Selecione pelo menos uma turma.');
  const t=epoch;busy=true;stopCamera();progress='Consultando estudantes vinculados…';render();
  try{const data=await bridge.loadCorrectionRoster(getContext().id,record.id,[...classIds]);if(!validTicket(t))return;roster=data;studentIds=new Set(data.slice(0,100).map(s=>s.studentUid));toast(data.length?data.length+' estudante(s) localizado(s).':'Nenhum estudante vinculado às turmas selecionadas.');}
  catch(e){if(validTicket(t))toast(e.message);}
  finally{if(validTicket(t)){busy=false;progress='';render();}}
 }
 function mergeAssignments(items){const map=new Map(detail.assigned.map(a=>[a.code,a]));for(const a of items)map.set(a.code,a);detail.assigned=[...map.values()];if(items.length)detail.locked=true;}
 async function issue(print){
  if(!detail||!editable())return;const selected=roster.filter(s=>studentIds.has(s.studentUid));
  if(!selected.length||selected.length>100)return toast('Selecione de 1 a 100 estudantes.');
  let w=null;
  if(print){w=window.open('','_blank');if(!w)return toast('Permita pop-ups para imprimir os cartões.');popups.push(w);}
  const t=epoch;busy=true;stopCamera();progress='Vinculando estudantes…';render();
  try{
   const r=await bridge.assignCards(getContext().id,record.id,selected,proof.forms.length===1?'fixed':distribution,fixedForm,(n,total)=>{if(validTicket(t)){progress='Preparando '+n+' de '+total+' estudantes…';if($('cProgress'))$('cProgress').textContent=progress;}});
   if(!validTicket(t)){w?.close();return;}mergeAssignments(r.completed);
   if(print&&r.completed.length)openCardsPrint(record,proof,getBranding(),r.completed,w);else w?.close();
   toast(r.completed.length+' de '+r.requested+' vínculo(s) confirmado(s).'+(r.failures.length?' '+r.failures[0].message+' Os demais podem ser retomados.':''));
  }catch(e){w?.close();if(validTicket(t))toast(e.message);}
  finally{if(validTicket(t)){busy=false;progress='';render();}}
 }
 function attach(code,force=false){
  const a=assignment(code);if(!force&&bound?.code===a?.code&&a)return;
  bound=a??null;discursive={};expectedVersion=0;reason='';studentChoice='';
  if(a){const previous=savedFor(a.code);if(previous){expectedVersion=previous.version;const prior=readResult(record,previous);if(review.form===a.form)discursive=prior.discursive;}}
 }
 function changeForm(value){const f=value===''?null:Number(value);if(f===review.form)return;review.form=f;discursive={};if(bound&&f===bound.form&&savedFor(bound.code))discursive=readResult(record,savedFor(bound.code)).discursive;}
 function useAssignment(a){
  if(review.code&&review.code!==a.code&&!confirm('O código informado/lido difere do cartão vinculado. Confirma a identificação de '+a.studentName+' após conferir a folha física?'))return false;
  review.code=a.code;attach(a.code,true);return true;
 }
 async function linkStudent(){
  if(!review||!detail||!editable())return;
  const a=detail.assigned.find(x=>x.studentUid===studentChoice);
  if(a){useAssignment(a);renderReview();return;}
  const student=roster.find(x=>x.studentUid===studentChoice);
  if(!student)return toast('Carregue os estudantes das turmas e selecione um estudante.');
  if(!Number.isInteger(review.form))return toast('Confirme primeiro a versão que o estudante respondeu.');
  if(!confirm('Vincular este cartão a '+student.studentName+' · '+student.className+' · versão '+formLabel(review.form)+'? Confira a identificação na folha física.'))return;
  const t=epoch;busy=true;stopCamera();progress='Confirmando vínculo…';render();
  try{const r=await bridge.assignCards(getContext().id,record.id,[student],'fixed',review.form);if(!validTicket(t))return;mergeAssignments(r.completed);if(!r.completed.length)throw Error(r.failures[0]?.message||'Vínculo não confirmado.');const chosen=r.completed[0];review.code=chosen.code;attach(chosen.code,true);toast('Estudante vinculado. Confira a versão e as respostas.');}
  catch(e){if(validTicket(t))toast(e.message);}
  finally{if(validTicket(t)){busy=false;progress='';render();}}
 }
 function openResult(code){
  const r=savedFor(code);if(!r)return;
  try{clearScan();const data=readResult(record,r);review={...data,confirmed:!!record.archived};attach(code,true);discursive=data.discursive;expectedVersion=r.version;render();$('cReview')?.scrollIntoView?.({behavior:'smooth'});}
  catch(e){toast(e.message);}
 }
 async function save(){
  if(!review||!bound||review.confirmed||!editable())return;
  if(review.code!==bound.code)return toast('Use Localizar código para confirmar o estudante antes de salvar.');
  for(const el of root.querySelectorAll('[data-score]')){try{if(el.validity?.badInput)throw Error('Informe uma pontuação válida.');const i=Number(el.dataset.score),g=resultPreview(proof,review,discursive);discursive[i]={...(discursive[i]||{}),score:manualPoints(el.value,g.rows[i].points)};}catch(e){toast(e.message);return;}}
  if(review.form!==bound.form)return toast('A versão deve corresponder à atribuída ao estudante. Confira a prova física.');
  const g=resultPreview(proof,review,discursive);if(!g)return;
  if(expectedVersion&&!reason.trim())return toast('Informe o motivo da revisão.');
  if(!confirm('Confirma a identificação, a versão e as respostas de '+bound.studentName+'? '+(g.pendingDiscursive?'As discursivas pendentes ficarão sem nota final. ':'')+(g.flags?'Há '+g.flags+' marcação(ões) sinalizada(s). ':'')+(expectedVersion?'Uma nova revisão será registrada, preservando o histórico.':'A correção será gravada.')))return;
  const t=epoch;busy=true;stopCamera();progress='Salvando correção…';render();
  try{
   const result=await bridge.saveCorrection(getContext().id,record.id,{...review,discursive,reason},expectedVersion);
   if(!validTicket(t))return;detail.results=detail.results.filter(x=>x.code!==result.code).concat(result);expectedVersion=result.version;review={...readResult(record,result),confirmed:true};discursive=review.discursive;reason='';history=[];historyCode='';toast('Correção registrada · revisão '+result.version+'.');
  }catch(e){if(validTicket(t))toast(e.message);}
  finally{if(validTicket(t)){busy=false;progress='';render();}}
 }
 async function showHistory(code){
  if(historyCode===code){historyCode='';history=[];historyError='';render();return;}
  const t=epoch;historyCode=code;history=[];historyError='';busy=true;progress='Carregando histórico…';render();
  try{const h=await bridge.loadCorrectionHistory(getContext().id,record.id,code);if(validTicket(t))history=h;}
  catch(e){if(validTicket(t))historyError=e.message;}
  finally{if(validTicket(t)){busy=false;progress='';render();}}
 }
 function renderRoster(){
  if(!detail||record.archived)return '';
  const chosen=detail.classes.map(c=>'<label class="c-check"><input type="checkbox" data-cclass="'+esc(c.id)+'" '+(classIds.has(c.id)?'checked ':'')+(blocked()?'disabled':'')+'>'+esc(c.name)+'</label>').join('');
  return '<section class="panel c-roster"><div class="panel-heading"><h3>Estudantes e cartões identificados</h3><span class="pill">'+detail.assigned.length+' vinculado(s)</span></div><p class="muted">Importe os estudantes já vinculados às turmas da avaliação. O nome, a turma, o código e a versão são preenchidos antes de imprimir.</p>'+(detail.rosterError?'<div class="notice">'+esc(detail.rosterError)+'</div>':'<div class="c-class-list">'+chosen+'</div><div class="actions c-actions">'+btn('load-roster','Carregar estudantes','secondary',blocked()||!classIds.size)+'</div>')+
   (roster.length?'<div class="actions c-actions">'+btn('select-all','Selecionar até 100','secondary',blocked())+btn('select-new','Selecionar não vinculados','secondary',blocked())+btn('select-none','Desmarcar','secondary',blocked())+'<span class="muted">'+studentIds.size+' de '+roster.length+' selecionados</span></div><div class="c-students">'+roster.map(s=>{const a=detail.assigned.find(x=>x.studentUid===s.studentUid);return '<label class="c-check"><input type="checkbox" data-cstudent="'+esc(s.studentUid)+'" '+(studentIds.has(s.studentUid)?'checked ':'')+(blocked()?'disabled':'')+'><span><strong>'+esc(s.studentName)+'</strong><small>'+esc(s.className)+(a?' · '+esc(a.code)+' · '+esc(formLabel(a.form)):'')+'</small></span></label>';}).join('')+'</div><div class="c-distribution"><label>Distribuição das versões<select id="cDistribution" '+(blocked()||proof.forms.length===1?'disabled':'')+'><option value="alternate" '+(distribution==='alternate'?'selected':'')+'>Alternada e equilibrada</option><option value="random" '+(distribution==='random'?'selected':'')+'>Aleatória e equilibrada</option><option value="fixed" '+(distribution==='fixed'?'selected':'')+'>Versão fixa</option></select></label><label>Versão fixa<select id="cFixedForm" '+(blocked()||distribution!=='fixed'?'disabled':'')+'>'+proof.forms.map((f,i)=>'<option value="'+i+'" '+(fixedForm===i?'selected':'')+'>'+esc(f.label)+'</option>').join('')+'</select></label></div><div class="actions c-actions">'+btn(info().objectives?'issue':'bind-all',info().objectives?'Gerar cartões identificados / PDF':'Vincular estudantes','primary',blocked()||!studentIds.size||studentIds.size>100)+'</div>':'')+
   (detail.locked?'<p class="muted">Prova protegida após o primeiro vínculo. Reimpressões mantêm as versões originais; duplique a prova para alterar a montagem.</p>':'<p class="muted">A primeira emissão protege a montagem e o gabarito desta prova.</p>')+'</section>';
 }
 function renderHistory(){
  if(!detail)return '';
  const students=[...detail.assigned].sort((a,b)=>a.className.localeCompare(b.className,'pt-BR')||a.studentName.localeCompare(b.studentName,'pt-BR'));
  let h='<section class="panel c-history"><div class="panel-heading"><h3>Resultados e histórico</h3><span class="pill">'+detail.results.length+' corrigido(s) de '+students.length+'</span></div>';
  if(!students.length)return h+'<p class="muted">Nenhum estudante vinculado nesta prova.</p></section>';
  h+='<div class="table-wrap"><table class="data-table c-table"><thead><tr><th>Estudante / turma</th><th>Versão / código</th><th>Objetivas</th><th>Discursivas</th><th>Nota final</th><th>Ações</th></tr></thead><tbody>';
  for(const a of students){const r=savedFor(a.code);
   h+='<tr><td><strong>'+esc(a.studentName)+'</strong><small>'+esc(a.className)+'</small></td><td>'+esc(formLabel(a.form))+'<small>'+esc(a.code)+'</small></td><td>'+(r?pointsText(r.objectivePoints)+' / '+pointsText(r.objectiveMax):'—')+'</td><td>'+(r?pointsText(r.discursivePoints)+' / '+pointsText(r.discursiveMax)+(r.pendingDiscursive?'<small>'+r.pendingDiscursive+' pendente(s)</small>':''):'—')+'</td><td>'+(r?r.finalPoints<0?'Pendente':pointsText(r.finalPoints):'Não corrigida')+(r?'<small>Revisão '+r.version+'</small>':'')+'</td><td><div class="actions">'+(r?btn('open-result',record.archived?'Consultar':'Revisar','secondary',blocked(),a.code)+btn('history',historyCode===a.code?'Fechar histórico':'Histórico','secondary',blocked(),a.code):record.archived?'':btn('start-student','Corrigir','secondary',blocked(),a.code))+(!record.archived&&info().objectives?btn('reprint','Reimprimir','secondary',blocked(),a.code):'')+'</div></td></tr>';
  }
  h+='</tbody></table></div>';
  if(historyCode){h+='<div class="c-history-detail"><h4>Histórico · '+esc(assignment(historyCode)?.studentName??historyCode)+'</h4>';
   if(historyError)h+='<p class="warning-text">'+esc(historyError)+'</p>';
   else if(!history.length)h+='<p class="muted">'+(busy?'Carregando…':'Nenhuma revisão encontrada.')+'</p>';
   else for(const r of history){let g;try{const data=readResult(record,r);g=resultPreview(proof,data,data.discursive);}catch(e){h+='<p class="warning-text">'+esc(e.message)+'</p>';continue;}
    h+='<details class="c-revision"><summary>Revisão '+r.version+' · '+esc(timeText(r.updatedAt))+' · '+(r.finalPoints<0?'Nota pendente':pointsText(r.finalPoints)+' pontos')+'</summary><p>'+esc(r.reason||'Registro inicial')+'</p><p class="muted">Objetivas: '+pointsText(r.objectivePoints)+' / '+pointsText(r.objectiveMax)+' · Discursivas: '+pointsText(r.discursivePoints)+' / '+pointsText(r.discursiveMax)+'</p><div class="table-wrap"><table class="data-table"><thead><tr><th>Questão</th><th>Resposta / leitura</th><th>Pontos</th><th>Observação</th></tr></thead><tbody>'+g.rows.map(q=>'<tr><td>'+q.number+'</td><td>'+esc(q.type==='discursiva'?'Discursiva':humanAnswer(q.value,q.type)+' / '+humanAnswer(q.original,q.type))+'</td><td>'+ (q.type==='discursiva'&&q.manualScore===null?'Pendente':pointsText(q.earned))+' / '+pointsText(q.points)+'</td><td>'+esc([q.flag,q.feedback].filter(Boolean).join(' · '))+'</td></tr>').join('')+'</tbody></table></div></details>';
   }h+='</div>';}
  return h+'</section>';
 }
 function render(){
  if(!active())return;
  root.innerHTML='<div class="intro"><div><h2>Correção de provas</h2><p>Cartões identificados, leitura óptica, correção discursiva e resultados.</p></div>'+btn('refresh','Atualizar provas','secondary',blocked())+'</div><div class="notice c-notice">V5.3 · As correções são gravadas no Firestore. A imagem do cartão permanece apenas no seu dispositivo. Em nova leitura, a correção anterior é mantida no histórico.</div>';
  if(loading){root.insertAdjacentHTML('beforeend','<div class="loading">Carregando suas provas concluídas…</div>');return;}
  if(error){root.insertAdjacentHTML('beforeend','<div class="panel empty"><h3>Não foi possível carregar as provas</h3><p>'+esc(error)+'</p>'+btn('refresh','Tentar novamente')+'</div>');return;}
  if(!rows?.length){root.insertAdjacentHTML('beforeend','<div class="panel empty"><h3>Nenhuma prova concluída disponível</h3><p>Conclua uma prova em Elaboração de provas. Somente suas próprias provas aparecem aqui.</p></div>');return;}
  root.insertAdjacentHTML('beforeend','<section class="panel c-select"><label for="cProof">Prova concluída<select id="cProof" '+(blocked()?'disabled':'')+'><option value="">Selecione uma prova</option>'+rows.map(({r,p})=>'<option value="'+esc(r.id)+'" '+(choice===r.id?'selected':'')+'>'+esc(r.title+' · '+p.evaluation.classes.join(', ')+' · '+r.questionCount+' questões'+(r.archived?' · Arquivada':''))+'</option>').join('')+'</select></label></section>');
  $('cProof').onchange=e=>select(e.target.value);
  if(!proof)return;
  const {objectives,discursive:dis}=info();
  root.insertAdjacentHTML('beforeend','<section class="panel c-meta"><div><h3>'+esc(record.title)+'</h3><p class="muted">'+esc(proof.evaluation.title+' · '+proof.evaluation.classes.join(', ')+' · '+proof.evaluation.disciplines.join(', '))+'</p></div><div class="c-chips"><span class="pill">'+proof.questions.length+' questões</span><span class="pill">'+objectives+' objetivas</span><span class="pill">'+dis+' discursivas</span><span class="pill">'+pointsText(record.totalPoints)+' pontos</span><span class="pill">'+(proof.forms.length===1?'Versão única':proof.forms.map(f=>f.label).join(' / '))+'</span></div></section><p id="cProgress" class="c-message" role="status">'+esc(progress)+'</p>');
  if(contextError){root.insertAdjacentHTML('beforeend','<section class="panel"><p class="warning-text">'+esc(contextError)+'</p>'+btn('reload-detail','Tentar novamente')+'</section>');return;}
  if(!detail)return;
  if(record.archived){root.insertAdjacentHTML('beforeend','<div class="notice">Prova arquivada: resultados e histórico disponíveis apenas para consulta.</div><div id="cReview"></div>'+renderHistory());renderReview();return;}
  root.insertAdjacentHTML('beforeend',renderRoster());
  root.querySelectorAll('[data-cclass]').forEach(el=>el.onchange=()=>{if(el.checked)classIds.add(el.dataset.cclass);else classIds.delete(el.dataset.cclass);roster=[];studentIds.clear();render();});
  root.querySelectorAll('[data-cstudent]').forEach(el=>el.onchange=()=>{if(el.checked&&studentIds.size>=100){el.checked=false;return toast('Limite de 100 estudantes por emissão.');}if(el.checked)studentIds.add(el.dataset.cstudent);else studentIds.delete(el.dataset.cstudent);render();});
  if($('cDistribution'))$('cDistribution').onchange=e=>{distribution=e.target.value;render();};
  if($('cFixedForm'))$('cFixedForm').onchange=e=>{fixedForm=Number(e.target.value);};
  if(objectives)root.insertAdjacentHTML('beforeend','<div class="c-layout"><section class="panel"><div class="panel-heading"><h3>Cartão-resposta em branco</h3></div><p class="muted">A4 com '+proof.questions.length+' posições, versões e logos. Também poderá vincular manualmente a um estudante cadastrado após a leitura.</p><p class="muted c-hint">V/F: A = verdadeiro, B = falso. Discursivas ficam sem marcação. Utilize somente as alternativas existentes.</p><div class="actions c-actions">'+btn('preview',cardOpen?'Ocultar cartão':'Visualizar cartão','secondary',blocked())+btn('print','Imprimir / PDF','primary',blocked())+'</div>'+(cardOpen?'<div class="c-card-preview">'+cardMarkup(record,proof,getBranding())+'</div>':'')+'</section>'+
   '<section class="panel"><div class="panel-heading"><h3>Ler cartão preenchido</h3></div><label for="cMode">Modelo do cartão<select id="cMode" '+(blocked()||stream?'disabled':'')+'><option value="avalia" '+(mode==='avalia'?'selected':'')+'>Avalia+ (novo cartão)</option><option value="legacy" '+(mode==='legacy'?'selected':'')+'>IAISIM (original de 100 questões)</option></select></label><p class="muted c-hint">Fotografe a folha inteira com boa iluminação. Todos os marcadores pretos devem ficar visíveis. A leitura ocorre no dispositivo.</p><div class="actions c-actions">'+btn('camera',starting?'Abrindo câmera…':stream?'Fechar câmera':'Abrir câmera','primary',blocked())+btn('file','Selecionar imagem','secondary',blocked())+btn('manual','Conferência manual','secondary',blocked())+'</div><input type="file" id="cFile" accept="image/*" hidden><video id="cVideo" autoplay playsinline muted '+(stream?'':'hidden')+'></video><div id="cCapture" class="actions c-actions" '+(stream?'':'hidden')+'>'+btn('capture','Fotografar e ler','primary',blocked())+'</div><p id="cMessage" class="c-message" role="status">'+esc(reading?'Analisando as marcações…':scanMessage)+'</p></section></div>');
  else root.insertAdjacentHTML('beforeend','<section class="panel"><h3>Correção de questões discursivas</h3><p class="muted">Esta prova não precisa de cartão óptico. Vincule os estudantes e atribua as notas manualmente.</p>'+btn('manual','Iniciar correção','primary',blocked())+'</section>');
  root.insertAdjacentHTML('beforeend','<div id="cReview"></div>'+renderHistory());
  if($('cMode'))$('cMode').onchange=e=>{mode=e.target.value;clearScan();render();};
  if($('cFile'))$('cFile').onchange=e=>{const f=e.target.files?.[0];if(f)fromFile(f);};
  if(stream&&$('cVideo')){const v=$('cVideo');v.srcObject=stream;v.play().catch(()=>{});}
  renderReview();
 }
 function renderReview(){
  const target=$('cReview');if(!target||!review)return;
  const g=resultPreview(proof,review,discursive),disabled=review.confirmed||record.archived||blocked(),di=disabled?'disabled':'';
  const source=review.source==='optical'?'Leitura óptica · '+review.markers+' marcadores reconhecidos':'Conferência manual';
  const all=new Map(detail.assigned.map(s=>[s.studentUid,s]));for(const s of roster)if(!all.has(s.studentUid))all.set(s.studentUid,s);
  target.innerHTML='<section class="panel c-review"><div class="panel-heading"><h3>Conferir leitura e pontuação</h3><span class="pill '+(review.confirmed?'aplicada':'')+'">'+(review.confirmed?'Registro salvo':expectedVersion?'Revisão '+(expectedVersion+1):'Aguardando conferência')+'</span></div><p class="muted">'+esc(source)+' · confira a identificação, a versão e as respostas com a folha física.</p><div class="c-review-grid">'+(photo?'<figure class="c-photo"><img src="'+photo+'" alt="Imagem local do cartão lido"><figcaption>Imagem temporária do cartão</figcaption></figure>':'')+'<div class="c-review-fields"><label for="cCode">Código do estudante (até 9 dígitos)<input id="cCode" inputmode="numeric" maxlength="9" autocomplete="off" value="'+esc(review.code)+'" '+di+'></label>'+(!disabled?btn('find-code','Localizar código','secondary',blocked()):'')+(review.idDigits.length?'<p class="muted">Colunas lidas: '+esc(review.idDigits.join(' '))+(review.idDoubt?' · Confira a identificação.':'')+'</p>':'')+(bound?'<div class="notice"><strong>'+esc(bound.studentName)+'</strong> · '+esc(bound.className)+'<br>Versão atribuída: '+esc(formLabel(bound.form))+(expectedVersion?'<br>Já existe uma correção (revisão '+expectedVersion+'). O registro anterior será preservado.':'')+'</div>':!disabled?'<label>Estudante cadastrado<select id="cLinkStudent"><option value="">Selecione um estudante</option>'+[...all.values()].map(s=>'<option value="'+esc(s.studentUid)+'" '+(studentChoice===s.studentUid?'selected':'')+'>'+esc(s.studentName+' · '+s.className+(s.code?' · '+s.code:''))+'</option>').join('')+'</select></label>'+btn('link-student','Vincular ao estudante','secondary',blocked())+'<p class="muted">Se o estudante não estiver na lista, carregue os estudantes das turmas acima.</p>':'')+'<label for="cForm">Versão da prova<select id="cForm" '+di+'><option value="">Selecione a versão</option>'+proof.forms.map((f,i)=>'<option value="'+i+'" '+(review.form===i?'selected':'')+'>'+esc(f.label+(proof.forms.length===1?' (A no cartão)':''))+'</option>').join('')+'</select></label><p class="muted">Versão lida: '+esc(review.keyText)+(review.form===null?' · Selecione a versão após conferir a prova.':'')+'</p>'+(bound&&bound.form!==review.form?'<div class="notice warning-text">Versão divergente. Confira a prova física e selecione a versão atribuída antes de salvar.</div>':'')+'</div></div>'+
  (g?'<div class="c-score"><div><small>Pontuação objetiva</small><strong>'+pointsText(g.earned)+' / '+pointsText(g.objectiveMax)+'</strong><span>'+g.correct+' de '+g.objectiveCount+' corretas</span></div><div><small>Pontuação discursiva</small><strong id="cDisTotal">'+pointsText(g.discursiveEarned)+' / '+pointsText(g.discursiveMax)+'</strong><span id="cPending">'+g.pendingDiscursive+' pendente(s)</span></div><div><small>Nota final</small><strong id="cFinal">'+(g.finalPoints===null?'Pendente':pointsText(g.finalPoints))+'</strong><span>'+g.flags+' marcação(ões) para verificar</span></div></div>':'<div class="notice">Selecione a versão antes de calcular a pontuação.</div>')+
  (g?'<div class="table-wrap"><table class="data-table c-table"><thead><tr><th>Questão</th><th>Resposta</th><th>Gabarito / critérios</th><th>Situação</th><th>Pontos</th></tr></thead><tbody>'+g.rows.map((r,i)=>{
   const allowed=LETTERS.slice(0,r.answerCount).split(''),values=['-',...allowed,'*'];if(!values.includes(r.value))values.push(r.value);
   const isDis=r.type==='discursiva';
   return '<tr><td><strong>'+r.number+'</strong><small>'+typeNames[r.type]+'</small></td><td>'+(isDis?'<span class="muted">Resposta escrita na prova</span><label class="c-feedback">Observação<textarea data-feedback="'+i+'" maxlength="1000" '+di+'>'+esc(r.feedback)+'</textarea></label>':'<select data-answer="'+i+'" aria-label="Resposta da questão '+r.number+'" '+di+'>'+values.map(v=>'<option value="'+v+'" '+(v===r.value?'selected':'')+'>'+esc(humanAnswer(v,r.type)+(v!=='-'&&v!=='*'&&!allowed.includes(v)?' (inválida)':''))+'</option>').join('')+'</select>')+(r.changed?'<small>Alterada (leitura: '+esc(humanAnswer(r.original,r.type))+')</small>':'')+'</td><td>'+(isDis?'<details class="c-discursive"><summary>Ver questão e resposta esperada</summary><div>'+contentHTML(r.question.statement)+'</div>'+(r.question.imageData?'<img class="c-question-image" src="'+esc(r.question.imageData)+'" alt="'+esc(r.question.imageAlt||'Imagem da questão')+'">':'')+'<strong>Resposta esperada / critérios</strong><div>'+contentHTML(r.question.expectedAnswer)+'</div>'+(r.question.explanation?'<strong>Explicação</strong><div>'+contentHTML(r.question.explanation)+'</div>':'')+'</details>':esc(r.correct?humanAnswer(r.correct,r.type):'—'))+'</td><td><span '+(isDis?'data-disc-status ':'')+'class="'+(r.status==='correct'||r.status==='corrigida'?'c-correct':r.status==='wrong'||r.status==='invalid'?'c-wrong':'muted')+'">'+statusNames[r.status]+'</span>'+(r.flag||r.warning?'<small class="warning-text">'+esc([r.flag,r.warning].filter(Boolean).join(' · '))+'</small>':'')+'</td><td>'+(isDis?'<label class="c-manual-note"><input type="number" min="0" max="'+r.points/100+'" step=".01" inputmode="decimal" data-score="'+i+'" aria-label="Pontuação da questão '+r.number+'" placeholder="Pendente" value="'+(r.manualScore===null?'':r.manualScore/100)+'" '+di+'> / '+pointsText(r.points)+'</label>':pointsText(r.earned)+' / '+pointsText(r.points))+'</td></tr>';
  }).join('')+'</tbody></table></div>':'')+
  (expectedVersion&&!disabled?'<label>Motivo da revisão (obrigatório)<textarea id="cReason" maxlength="500" placeholder="Ex.: nova leitura, conferência manual, ajuste de nota discursiva">'+esc(reason)+'</textarea></label>':'')+
  '<div class="actions c-actions">'+(record.archived?'':review.confirmed?btn('edit','Revisar registro','secondary',blocked()):btn('confirm',g?.pendingDiscursive?'Salvar correção pendente':'Confirmar e salvar','primary',disabled||!g||!bound||bound.form!==review.form))+btn('clear','Limpar / próximo cartão','secondary',blocked())+'</div><p class="muted">Questões discursivas podem receber zero ou nota parcial; em branco significa pendente. Toda revisão mantém o registro anterior.</p></section>';
  $('cCode').oninput=e=>{review.code=e.target.value.replace(/\D/g,'').slice(0,9);e.target.value=review.code;};
  $('cForm').onchange=e=>{changeForm(e.target.value);renderReview();};
  if($('cLinkStudent'))$('cLinkStudent').onchange=e=>{studentChoice=e.target.value;};
  if($('cReason'))$('cReason').oninput=e=>{reason=e.target.value;};
  target.querySelectorAll('[data-answer]').forEach(el=>el.onchange=e=>{const r=review.answerRows[Number(el.dataset.answer)];r.value=e.target.value;r.changed=r.value!==r.original;renderReview();});
  target.querySelectorAll('[data-score]').forEach(el=>el.oninput=e=>{const i=Number(el.dataset.score);try{if(el.validity?.badInput)throw Error('Informe uma pontuação válida.');discursive[i]={...(discursive[i]||{}),score:manualPoints(e.target.value,g.rows[i].points)};el.setCustomValidity?.('');const x=resultPreview(proof,review,discursive);if($('cDisTotal'))$('cDisTotal').textContent=pointsText(x.discursiveEarned)+' / '+pointsText(x.discursiveMax);if($('cPending'))$('cPending').textContent=x.pendingDiscursive+' pendente(s)';if($('cFinal'))$('cFinal').textContent=x.finalPoints===null?'Pendente':pointsText(x.finalPoints);const status=el.closest('tr')?.querySelector('[data-disc-status]');if(status)status.textContent=statusNames[x.rows[i].status];const saveButton=target.querySelector('[data-c=confirm]');if(saveButton)saveButton.textContent=x.pendingDiscursive?'Salvar correção pendente':'Confirmar e salvar';}catch(err){el.setCustomValidity?.(err.message);}});
  target.querySelectorAll('[data-feedback]').forEach(el=>el.oninput=e=>{const i=Number(el.dataset.feedback);discursive[i]={...(discursive[i]||{}),feedback:e.target.value};});
 }
 async function camera(){
  if(stream){stopCamera();render();return;}
  if(!navigator.mediaDevices?.getUserMedia){scanMessage='Câmera indisponível. Selecione uma imagem do cartão.';render();return;}
  ++scanEpoch;const ticket=scanEpoch;starting=true;scanMessage='Solicitando permissão de câmera…';render();
  try{
   const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}}});
   if(ticket!==scanEpoch||!active()){s.getTracks().forEach(t=>t.stop());return;}
   stream=s;scanMessage='Enquadre o cartão inteiro e fotografe.';
  }catch(e){if(ticket===scanEpoch)scanMessage='Não foi possível abrir a câmera. Confira as permissões ou selecione uma imagem.';}
  finally{if(ticket===scanEpoch){starting=false;render();}}
 }
 function makePixels(source,w,h){
  if(!w||!h)throw Error('Imagem indisponível. Aguarde a câmera ou escolha outra foto.');
  const k=Math.min(1,1600/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
  return {pixels:toGray(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height),preview:canvas.toDataURL('image/jpeg',.76)};
 }
 async function scan(getPixels){
  if(!proof||reading)return;
  const ticket=++scanEpoch;review=null;bound=null;discursive={};reason='';expectedVersion=0;photo='';reading=true;scanMessage='';
  try{
   const {pixels,preview}=await getPixels();if(ticket!==scanEpoch||!active())return;
   stopCamera();render();await new Promise(r=>setTimeout(r,60));
   if(ticket!==scanEpoch||!active())return;
   const result=readSheet(pixels,mode==='legacy'?100:proof.questions.length,mode==='legacy'?5:proof.forms.length);
   if(!result.ok)throw Error('Não foi possível localizar os marcadores. Fotografe o cartão inteiro, em boa luz, ou use a conferência manual.');
   review=reviewReading(result,proof);review.originalCode=review.code;attach(review.code);photo=preview;scanMessage='Leitura concluída. Confira todos os dados antes de confirmar.';
  }catch(e){if(ticket===scanEpoch)scanMessage=e?.message||'Não foi possível ler o cartão.';}
  finally{if(ticket===scanEpoch){reading=false;stopCamera();render();}}
 }
 function fromFile(file){
  if(file.size>25*1024*1024){scanMessage='Escolha uma imagem de até 25 MB.';render();return;}
  scan(async()=>{const url=URL.createObjectURL(file);try{const im=new Image();im.src=url;await im.decode();return makePixels(im,im.naturalWidth,im.naturalHeight);}finally{URL.revokeObjectURL(url);}});
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-c]');if(!b||!active()||b.disabled)return;const a=b.dataset.c;
  if(a==='refresh'){refresh();return;}if(!proof||!record)return;
  if(a==='reload-detail'){select(choice);return;}if(!detail||blocked())return;
  if(a==='open-result')openResult(b.dataset.code);
  else if(a==='history')showHistory(b.dataset.code);
  else if(a==='clear'){clearScan();render();}
  else if(record.archived)return;
  else if(a==='load-roster')loadRoster();
  else if(a==='select-all'){studentIds=new Set(roster.slice(0,100).map(s=>s.studentUid));render();}
  else if(a==='select-new'){const existing=new Set(detail.assigned.map(x=>x.studentUid));studentIds=new Set(roster.filter(x=>!existing.has(x.studentUid)).slice(0,100).map(s=>s.studentUid));render();}
  else if(a==='select-none'){studentIds.clear();render();}
  else if(a==='issue')issue(true);
  else if(a==='bind-all')issue(false);
  else if(a==='link-student')linkStudent();
  else if(a==='find-code'&&review){attach(review.code);if(!bound)toast('Código não localizado nesta prova. Selecione um estudante cadastrado.');renderReview();}
  else if(a==='start-student'){clearScan();const s=assignment(b.dataset.code);if(s){review=manualReview(proof);review.form=s.form;review.code=s.code;attach(s.code,true);render();$('cReview')?.scrollIntoView?.({behavior:'smooth'});}}
  else if(a==='preview'){cardOpen=!cardOpen;render();}
  else if(a==='print'||a==='reprint'){try{popups=popups.filter(w=>!w.closed);popups.push(a==='print'?openCardPrint(record,proof,getBranding()):openCardsPrint(record,proof,getBranding(),[assignment(b.dataset.code)]));}catch(e){toast(e.message);}}
  else if(a==='camera')camera();
  else if(a==='file')$('cFile').click();
  else if(a==='capture'){const v=$('cVideo');if(v?.videoWidth)scan(()=>makePixels(v,v.videoWidth,v.videoHeight));else toast('Aguarde a imagem da câmera.');}
  else if(a==='manual'){clearScan();review=manualReview(proof);render();}
  else if(a==='edit'&&review){review.confirmed=false;reason='';renderReview();}
  else if(a==='confirm'&&review)save();
 });
 window.addEventListener('pagehide',reset);
 return {show,reset,leave};
}
