import {esc} from './model.js?v=2.0';
import {readProof,pointsText} from './proofs-model.js?v=4.0';
import {readSheet,toGray} from './omr-engine.js?v=5.0';
import {cardMarkup,openCardPrint} from './correction-card.js?v=5.0';
import {LETTERS,reviewReading,manualReview,gradePreview} from './correction-model.js?v=5.0';
const $=id=>document.getElementById(id);
const btn=(act,label,kind='secondary',disabled=false)=>'<button type="button" class="btn '+kind+'" data-c="'+act+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
const statusNames={correct:'Correta',wrong:'Incorreta',blank:'Em branco',multiple:'Múltipla',invalid:'Inválida',discursiva:'Discursiva — pendente'};
const typeNames={multipla:'Múltipla escolha',vf:'Verdadeiro/falso',discursiva:'Discursiva'};
const humanAnswer=(v,type)=>v==='-'?'Em branco':v==='*'?'Múltipla':type==='vf'&&v==='A'?'A · V':type==='vf'&&v==='B'?'B · F':v;
export function createCorrectionUI({root,bridge,getContext,getUid,getBranding,isActive,toast}){
 let epoch=0,scanEpoch=0,rows=null,choice='',record=null,proof=null,error='',loading=false,reading=false,stream=null,starting=false,review=null,photo='',scanMessage='',cardOpen=false,popups=[],mode='avalia';
 const active=()=>isActive()&&!!getContext();
 function stopCamera(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}starting=false;const v=$('cVideo');if(v){v.srcObject=null;v.hidden=true;}}
 function clearScan(){++scanEpoch;stopCamera();review=null;photo='';scanMessage='';reading=false;}
 function reset(){++epoch;clearScan();rows=null;choice='';record=proof=null;error='';loading=false;cardOpen=false;mode='avalia';for(const w of popups){try{if(!w.closed)w.close();}catch{}}popups=[];}
 function leave(){reset();}
 function show(){if(!active())return;if(rows===null&&!loading&&!error)refresh();else render();}
 async function refresh(){
  if(!active())return;
  reset();const ticket=epoch;loading=true;render();
  try{
   const c=getContext(),data=await bridge.loadProofs(c.id);if(ticket!==epoch||!active())return;
   rows=data.filter(r=>r.createdBy===getUid()&&r.institutionId===c.id&&r.status==='pronta'&&!r.archived).map(r=>{try{return {r,p:readProof(r)}}catch{return null}}).filter(Boolean).sort((a,b)=>a.r.title.localeCompare(b.r.title,'pt-BR'));
  }catch(e){if(ticket===epoch)error=e?.code==='permission-denied'?'Acesso à prova não autorizado.':e?.message||'Não foi possível carregar as provas.';}
  finally{if(ticket===epoch){loading=false;render();}}
 }
 const info=()=>{const objectives=proof.questions.filter(q=>q.type!=='discursiva').length;return {objectives,discursive:proof.questions.length-objectives};};
 function select(id){clearScan();cardOpen=false;choice=id;const found=rows?.find(x=>x.r.id===id);record=found?.r||null;proof=found?.p||null;render();}
 function render(){
  if(!active())return;
  root.innerHTML='<div class="intro"><div><h2>Correção de provas</h2><p>Cartão-resposta, leitura óptica e conferência das marcações.</p></div>'+btn('refresh','Atualizar provas','secondary',loading||reading)+'</div><div class="notice c-notice">V5.0 · Ambiente de conferência. Nenhuma nota ou imagem é gravada no Firestore. Use o cartão correspondente à prova escolhida.</div>';
  if(loading){root.insertAdjacentHTML('beforeend','<div class="loading">Carregando suas provas concluídas…</div>');return;}
  if(error){root.insertAdjacentHTML('beforeend','<div class="panel empty"><h3>Não foi possível carregar as provas</h3><p>'+esc(error)+'</p>'+btn('refresh','Tentar novamente')+'</div>');return;}
  if(!rows?.length){root.insertAdjacentHTML('beforeend','<div class="panel empty"><h3>Nenhuma prova concluída disponível</h3><p>Conclua uma prova em Elaboração de provas. Somente as suas provas prontas e não arquivadas aparecem aqui.</p></div>');return;}
  root.insertAdjacentHTML('beforeend','<section class="panel c-select"><label for="cProof">Prova concluída<select id="cProof" '+(reading?'disabled':'')+'><option value="">Selecione uma prova</option>'+rows.map(({r,p})=>'<option value="'+esc(r.id)+'" '+(choice===r.id?'selected':'')+'>'+esc(r.title+' · '+p.evaluation.classes.join(', ')+' · '+r.questionCount+' questões')+'</option>').join('')+'</select></label></section>');
  $('cProof').onchange=e=>select(e.target.value);
  if(!proof)return;
  const {objectives,discursive}=info();
  root.insertAdjacentHTML('beforeend','<section class="panel c-meta"><div><h3>'+esc(record.title)+'</h3><p class="muted">'+esc(proof.evaluation.title+' · '+proof.evaluation.classes.join(', ')+' · '+proof.evaluation.disciplines.join(', '))+'</p></div><div class="c-chips"><span class="pill">'+proof.questions.length+' questões</span><span class="pill">'+objectives+' objetivas</span><span class="pill">'+discursive+' discursivas</span><span class="pill">'+pointsText(record.totalPoints)+' pontos</span><span class="pill">'+(proof.forms.length===1?'Versão única':proof.forms.map(f=>f.label).join(' / '))+'</span></div></section>');
  if(!objectives){root.insertAdjacentHTML('beforeend','<section class="panel"><h3>Correção de discursivas</h3><p class="muted">Esta prova não possui questões objetivas. Não precisa de cartão-resposta. A correção discursiva será tratada na próxima etapa.</p></section>');return;}
  root.insertAdjacentHTML('beforeend','<div class="c-layout"><section class="panel"><div class="panel-heading"><h3>1. Cartão-resposta</h3></div><p class="muted">Cartão A4 com '+proof.questions.length+' linhas, as versões da prova, o código do estudante e as logos cadastradas.</p><p class="muted c-hint">V/F: A = verdadeiro, B = falso. Questões discursivas ficam sem marcação no cartão. Utilize somente as alternativas existentes na questão.</p><div class="actions c-actions">'+btn('preview',cardOpen?'Ocultar cartão':'Visualizar cartão')+btn('print','Imprimir / PDF','primary')+'</div>'+(cardOpen?'<div class="c-card-preview">'+cardMarkup(record,proof,getBranding())+'</div>':'')+'</section>'+
   '<section class="panel"><div class="panel-heading"><h3>2. Ler cartão preenchido</h3></div><label for="cMode">Modelo do cartão<select id="cMode" '+(reading||starting||stream?'disabled':'')+'><option value="avalia" '+(mode==='avalia'?'selected':'')+'>Avalia+ (novo cartão)</option><option value="legacy" '+(mode==='legacy'?'selected':'')+'>IAISIM (original de 100 questões)</option></select></label><p class="muted c-hint">Fotografe a folha inteira com boa iluminação. Todos os marcadores pretos devem ficar visíveis. A leitura ocorre no dispositivo.</p><div class="actions c-actions">'+btn('camera',starting?'Abrindo câmera…':stream?'Fechar câmera':'Abrir câmera','primary',reading||starting)+btn('file','Selecionar imagem','secondary',reading||starting)+btn('manual','Conferência manual','secondary',reading||starting)+'</div><input type="file" id="cFile" accept="image/*" hidden><video id="cVideo" autoplay playsinline muted '+(stream?'':'hidden')+'></video><div id="cCapture" class="actions c-actions" '+(stream?'':'hidden')+'>'+btn('capture','Fotografar e ler','primary',reading)+'</div><p id="cMessage" class="c-message" role="status">'+esc(reading?'Analisando as marcações…':scanMessage)+'</p></section></div><div id="cReview"></div>');
  $('cMode').onchange=e=>{mode=e.target.value;clearScan();render();};
  $('cFile').onchange=e=>{const f=e.target.files?.[0];if(f)fromFile(f);};
  if(stream){const v=$('cVideo');v.srcObject=stream;v.play().catch(()=>{});}
  renderReview();
 }
 function renderReview(){
  const target=$('cReview');if(!target||!review)return;
  const g=gradePreview(proof,review);
  const disabled=review.confirmed;
  const source=review.source==='optical'?'Leitura óptica · '+review.markers+' marcadores reconhecidos':'Conferência manual';
  target.innerHTML='<section class="panel c-review"><div class="panel-heading"><h3>3. Conferir leitura e pontuação</h3><span class="pill '+(review.confirmed?'aplicada':'')+'">'+(review.confirmed?'Conferida (temporária)':'Aguardando conferência')+'</span></div><p class="muted">'+esc(source)+' · confira o código, a versão e as respostas com a folha física.</p><div class="c-review-grid">'+(photo?'<figure class="c-photo"><img src="'+photo+'" alt="Imagem local do cartão lido"><figcaption>Imagem temporária do cartão</figcaption></figure>':'')+'<div class="c-review-fields"><label for="cCode">Código do estudante (até 9 dígitos)<input id="cCode" inputmode="numeric" maxlength="9" autocomplete="off" value="'+esc(review.code)+'" '+(disabled?'disabled':'')+'></label>'+(review.idDigits.length?'<p class="muted">Colunas lidas: '+esc(review.idDigits.join(' '))+(review.idDoubt?' · Confira a identificação.':'')+'</p>':'')+'<label for="cForm">Versão da prova<select id="cForm" '+(disabled?'disabled':'')+'><option value="">Selecione a versão</option>'+proof.forms.map((f,i)=>'<option value="'+i+'" '+(review.form===i?'selected':'')+'>'+esc(f.label+(proof.forms.length===1?' (A no cartão)':''))+'</option>').join('')+'</select></label><p class="muted">Versão lida: '+esc(review.keyText)+(review.form===null?' · Selecione a versão após conferir a prova.':'')+'</p></div></div>'+
  (g?'<div class="c-score"><div><small>Pontuação objetiva '+(review.confirmed?'conferida':'provisória')+'</small><strong>'+pointsText(g.earned)+' / '+pointsText(g.objectiveMax)+'</strong><span>'+g.correct+' de '+g.objectiveCount+' corretas</span></div><div><small>Discursivas pendentes</small><strong>'+g.discursiveCount+'</strong><span>'+pointsText(g.discursiveMax)+' pontos a corrigir</span></div><div><small>Marcações para verificar</small><strong>'+g.flags+'</strong><span>'+g.blank+' em branco · '+g.multiple+' múltiplas · '+g.invalid+' inválidas</span></div></div>':'<div class="notice">Selecione a versão antes de calcular a pontuação.</div>')+
  (g?'<div class="table-wrap"><table class="data-table c-table"><thead><tr><th>Questão</th><th>Resposta</th><th>Gabarito</th><th>Situação</th><th>Pontos</th></tr></thead><tbody>'+g.rows.map((r,i)=>{
   const allowed=LETTERS.slice(0,r.answerCount).split(''),values=['-',...allowed,'*'];if(!values.includes(r.value))values.push(r.value);
   return '<tr><td><strong>'+r.number+'</strong><small>'+typeNames[r.type]+'</small></td><td>'+(r.type==='discursiva'?'<span class="muted">Não corrigida</span>':'<select data-answer="'+i+'" aria-label="Resposta da questão '+r.number+'" '+(disabled?'disabled':'')+'>'+values.map(v=>'<option value="'+v+'" '+(v===r.value?'selected':'')+'>'+esc(humanAnswer(v,r.type)+(v!=='-'&&v!=='*'&&!allowed.includes(v)?' (inválida)':''))+'</option>').join('')+'</select>')+(r.changed?'<small>Alterada (leitura: '+esc(humanAnswer(r.original,r.type))+')</small>':'')+'</td><td>'+esc(r.correct?humanAnswer(r.correct,r.type):'—')+'</td><td><span class="'+(r.status==='correct'?'c-correct':r.status==='wrong'||r.status==='invalid'?'c-wrong':'muted')+'">'+statusNames[r.status]+'</span>'+(r.flag||r.warning?'<small class="warning-text">'+esc([r.flag,r.warning].filter(Boolean).join(' · '))+'</small>':'')+'</td><td>'+ (r.type==='discursiva'?'—':pointsText(r.earned)+' / '+pointsText(r.points))+'</td></tr>';
  }).join('')+'</tbody></table></div>':'')+
  '<div class="actions c-actions">'+(review.confirmed?btn('edit','Reabrir conferência'):btn('confirm','Confirmar conferência temporária','primary',!g))+btn('clear','Limpar / próximo cartão')+'</div><p class="muted">A conferência é descartada ao sair da tela ou atualizar a página. O vínculo institucional do estudante e a gravação das notas serão desenvolvidos na etapa V5.1.</p></section>';
  $('cCode').oninput=e=>{review.code=e.target.value.replace(/\D/g,'').slice(0,9);e.target.value=review.code;};
  $('cForm').onchange=e=>{review.form=e.target.value===''?null:Number(e.target.value);renderReview();};
  target.querySelectorAll('[data-answer]').forEach(el=>el.onchange=e=>{const r=review.answerRows[Number(el.dataset.answer)];r.value=e.target.value;r.changed=r.value!==r.original;renderReview();});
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
  const ticket=++scanEpoch;review=null;photo='';reading=true;scanMessage='';
  try{
   const {pixels,preview}=await getPixels();if(ticket!==scanEpoch||!active())return;
   stopCamera();render();await new Promise(r=>setTimeout(r,60));
   if(ticket!==scanEpoch||!active())return;
   const result=readSheet(pixels,mode==='legacy'?100:proof.questions.length,mode==='legacy'?5:proof.forms.length);
   if(!result.ok)throw Error('Não foi possível localizar os marcadores. Fotografe o cartão inteiro, em boa luz, ou use a conferência manual.');
   review=reviewReading(result,proof);photo=preview;scanMessage='Leitura concluída. Confira todos os dados antes de confirmar.';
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
  if(a==='preview'){cardOpen=!cardOpen;render();}
  else if(a==='print'){try{popups=popups.filter(w=>!w.closed);popups.push(openCardPrint(record,proof,getBranding()));}catch(e){toast(e.message);}}
  else if(a==='camera')camera();
  else if(a==='file')$('cFile').click();
  else if(a==='capture'){const v=$('cVideo');if(v?.videoWidth)scan(()=>makePixels(v,v.videoWidth,v.videoHeight));else toast('Aguarde a imagem da câmera.');}
  else if(a==='manual'){clearScan();review=manualReview(proof);render();}
  else if(a==='clear'){clearScan();render();}
  else if(a==='edit'&&review){review.confirmed=false;renderReview();}
  else if(a==='confirm'&&review){
   const g=gradePreview(proof,review);if(!g)return;
   if(!/^\d{1,9}$/.test(review.code)){toast('Confira e informe o código numérico do estudante.');$('cCode')?.focus();return;}
   if(!confirm('Confirma que conferiu a identificação, a versão e todas as respostas? '+(g.flags?'Há '+g.flags+' marcação(ões) sinalizada(s). ':'')+'A pontuação é apenas temporária.'))return;
   review.confirmed=true;renderReview();toast('Conferência temporária confirmada.');
  }
 });
 window.addEventListener('pagehide',reset);
 return {show,reset,leave};
}
