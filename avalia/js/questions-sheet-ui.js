import {esc} from './model.js?v=2.0';
import {Q_TYPES,Q_DIFFICULTIES,questionAnswer,safeQuestionImage} from './questions-model.js?v=3.1';
import {contentHTML} from './math-content.js?v=5.1';
import {COLUMNS,HEADERS,IMAGE_HEADERS,SHEET_MAX_ROWS,validateWorkbook,exportQuestionRows} from './questions-sheet-model.js?v=5.2';
import {readXlsx,writeXlsx,XLSX_MAX_BYTES} from './xlsx-local.js?v=5.2';
const $=id=>document.getElementById(id);
const statusLabel={pending:'',saved:'Cadastrada',failed:'Falha na gravação',skipped:'Não enviada'};
const date=()=>new Date().toISOString().slice(0,10);
const downloadable=(blob,name)=>{const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);};
const guidance=[
 ['Orientação','Como utilizar'],
 ['Arquivo','Uma questão por linha na aba Questões. Até 250 questões e 32 MB por arquivo.'],
 ['Múltipla escolha','Preencha de duas a cinco alternativas consecutivas e escreva A, B, C, D ou E em Gabarito.'],
 ['Verdadeiro/Falso','Deixe Alternativa A–E em branco; informe V ou F em Gabarito.'],
 ['Discursiva','Deixe alternativas e gabarito em branco; preencha Resposta esperada / critérios.'],
 ['Equações','Use \\( ... \\) no texto ou \\[ ... \\] em linha própria. $...$ e $$...$$ também são reconhecidos. Não use fórmulas do Excel.'],
 ['Visibilidade','Importação privada por padrão. É possível autorizar explicitamente a publicação das linhas marcadas Institucional.'],
 ['Autoria e situação','Autor(a) original e Situação original são informativos. A importação cria questões ativas de sua autoria, preservando a referência original quando aplicável.'],
 ['Imagens','A aba técnica Imagens (quando disponível) guarda dados de imagens exportadas. Não altere a chave nem os fragmentos. Imagens apenas coladas na planilha não serão importadas.'],
 ['Atenção','Mantenha os cabeçalhos. Para preservar códigos, zeros à esquerda, datas e sinais, formate as células como Texto antes de digitar.']
];
export function mountQuestionSheets({bridge,getContext,getUid,isActive,getFiltered,onImported,toast,onError=e=>e?.message||"Não foi possível concluir a operação."}){
 const dialog=$('qSheetDialog'),file=$('qSheetFile'),list=$('qSheetRows'),summary=$('qSheetSummary'),msg=$('qSheetMessage'),privateBox=$('qSheetPrivate'),importBtn=$('qSheetImport'),viewFilter=$('qSheetFilter');
 let epoch=0,workbook=null,rows=[],filename='',reading=false,saving=false,exporting=false,finished=false,page=0,progress='',lastError='';
 const active=()=>isActive()&&!!getContext();
 const allowed=(records,c)=>records.filter(q=>q.institutionId===c.id&&(q.createdBy===getUid()||(q.visibility==='institucional'&&(c.mode!=='teacher'||!q.archived))));
 function reset(){
  ++epoch;workbook=null;rows=[];filename='';reading=saving=exporting=finished=false;page=0;progress=lastError='';file.value='';privateBox.checked=true;viewFilter.value='all';
  if(dialog.open)dialog.close();list.replaceChildren();summary.textContent='';msg.textContent='';$('qSheetReport').textContent='';
 }
 function open(){
  if(!active()||saving||reading||dialog.open)return;
  reset();dialog.showModal();render();
 }
 function markMessage(s='',error=false){msg.textContent=s;msg.classList.toggle('error',error);msg.classList.toggle('muted',!error);}
 function selectable(row){return !!row.data&&!row.errors.length&&row.status==='pending';}
 function chosen(){return rows.filter(r=>selectable(r)&&r.selected);}
 function refreshControls(){
  const valid=rows.filter(r=>r.data).length,invalid=rows.length-valid,dups=rows.filter(r=>r.duplicate&&r.data).length,selected=chosen(),pub=privateBox.checked?0:selected.filter(r=>r.data.visibility==='institucional').length,saved=rows.filter(r=>r.status==='saved').length;
  summary.innerHTML=rows.length?'<span><b>'+rows.length+'</b> linhas</span><span><b>'+valid+'</b> válidas</span><span><b>'+invalid+'</b> com erro</span><span><b>'+dups+'</b> possíveis duplicadas</span><span><b>'+selected.length+'</b> selecionadas</span>'+(saved?'<span><b>'+saved+'</b> cadastradas</span>':''):'';
  $('qSheetVisibilityNote').textContent=pub?pub+' questão(ões) selecionada(s) serão publicadas no banco institucional após confirmação.':'As questões selecionadas serão cadastradas como pessoais (privadas).';
  file.disabled=saving||reading;privateBox.disabled=saving||reading||finished;viewFilter.disabled=reading||saving||!rows.length;
  $('qSheetAll').disabled=reading||saving||finished||!rows.length;$('qSheetNone').disabled=reading||saving||finished||!rows.length;
  $('qSheetClose').disabled=saving;importBtn.disabled=reading||saving||finished||!selected.length;importBtn.textContent=saving?'Cadastrando…':'Importar '+selected.length+' questão(ões)';
  $('qSheetReport').textContent=progress;
 }
 function displayRow(r){
  const q=r.data,visibility=q?(privateBox.checked?'Pessoal':q.visibility==='institucional'?'Institucional':'Pessoal'):'';
  const tag=r.status!=='pending'?statusLabel[r.status]:r.errors.length?'Corrigir na planilha':r.duplicate?'Possível duplicidade':'Válida';
  const details=q?'<div class="sheet-preview-body"><p>'+contentHTML(q.statement)+'</p>'+(q.type==='multipla'?'<ol type="A" class="sheet-options">'+q.options.map(v=>'<li>'+contentHTML(v)+'</li>').join('')+'</ol>':'')+'<p><b>'+(q.type==='discursiva'?'Resposta esperada / critérios':'Gabarito')+':</b> '+contentHTML(questionAnswer(q))+'</p>'+(q.explanation?'<p><b>Resolução:</b> '+contentHTML(q.explanation)+'</p>':'')+(safeQuestionImage(q.imageData)?'<img class="q-preview-image" alt="'+esc(q.imageAlt)+'" src="'+esc(q.imageData)+'">':'')+(q.source?'<p class="muted">Fonte / referência: '+esc(q.source)+'</p>':'')+'<p class="muted">'+esc(Q_DIFFICULTIES[q.difficulty])+' · '+esc([q.topic,q.stage,q.grade,q.skill].filter(Boolean).join(' · '))+'</p></div>':'';
  return '<article class="sheet-row '+(r.errors.length?'sheet-row-error':'')+'"><div class="sheet-row-top"><input type="checkbox" data-sheet-row="'+r.line+'" aria-label="Selecionar linha '+r.line+'" '+(r.selected&&selectable(r)?'checked':'')+' '+(!selectable(r)||saving||finished?'disabled':'')+'><div class="sheet-row-main"><div class="sheet-row-meta"><strong>Linha '+r.line+'</strong><span>'+esc(Q_TYPES[r.type]||'Tipo inválido')+'</span><span>'+esc(r.discipline)+'</span><span data-sheet-vis="'+r.line+'">'+esc(visibility)+'</span><span class="pill '+(r.errors.length?'sheet-bad':r.status==='saved'?'aplicada':r.duplicate?'sheet-warn':'')+'">'+esc(tag)+'</span></div><div class="sheet-stem">'+contentHTML(r.statement,220)+'</div>'+(r.errors.length?'<ul class="sheet-errors">'+r.errors.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+(r.warnings.length?'<ul class="sheet-warnings">'+r.warnings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+(details?'<details class="sheet-details"><summary>Conferir questão completa</summary>'+details+'</details>':'')+'</div></div></article>';
 }
 function renderList(){
  const filter=viewFilter.value,filtered=rows.filter(r=>filter==='all'||filter==='valid'&&r.data&&!r.duplicate||filter==='errors'&&r.errors.length||filter==='duplicates'&&r.data&&r.duplicate||filter==='selected'&&r.selected&&selectable(r)||filter==='saved'&&r.status==='saved');
  const count=filtered.length,pages=Math.max(1,Math.ceil(count/20));page=Math.max(0,Math.min(page,pages-1));
  $('qSheetPager').hidden=!rows.length;$('qSheetPage').textContent=count?page+1+' / '+pages+' · '+count+' linha(s)':'Nenhuma linha neste filtro';
  $('qSheetPrev').disabled=page===0||saving;$('qSheetNext').disabled=page>=pages-1||saving;
  list.innerHTML=filtered.slice(page*20,page*20+20).map(displayRow).join('')|| (rows.length?'<p class="muted">Nenhuma linha neste filtro.</p>':'<div class="empty"><p>Envie a planilha preenchida para validar e conferir as questões.</p></div>');
 }
 function render(){markMessage(lastError|| (reading?'Lendo e validando o arquivo…':filename?'Arquivo: '+filename:''),!!lastError);refreshControls();renderList();}
 file.onchange=async e=>{
  const f=e.target.files?.[0];if(!f||!active()||saving||reading)return;
  const ticket=++epoch,c=getContext();workbook=null;rows=[];page=0;finished=false;progress=lastError='';filename=f.name;reading=true;privateBox.checked=true;viewFilter.value='all';render();
  try{
   if(!/\.xlsx$/i.test(f.name)||f.size>XLSX_MAX_BYTES)throw Error('Selecione uma planilha .xlsx de até 32 MB.');
   const parsed=await readXlsx(await f.arrayBuffer());
   if(ticket!==epoch||!active()||getContext()?.id!==c.id)return;
   const existing=allowed(await bridge.loadQuestions(c.id),c);
   if(ticket!==epoch||!active()||getContext()?.id!==c.id)return;
   rows=validateWorkbook(parsed,existing,c.questionAuthor||c.userName);workbook=parsed;
  }catch(e){if(ticket===epoch)lastError=onError(e);}
  finally{if(ticket===epoch){reading=false;file.value='';render();}}
 };
 privateBox.onchange=()=>{refreshControls();for(const r of rows){const node=list.querySelector('[data-sheet-vis="'+r.line+'"]');if(node&&r.data)node.textContent=privateBox.checked?'Pessoal':r.data.visibility==='institucional'?'Institucional':'Pessoal';}};
 viewFilter.onchange=()=>{page=0;renderList();};
 $('qSheetAll').onclick=()=>{for(const r of rows)if(selectable(r)&&!r.duplicate)r.selected=true;refreshControls();renderList();};
 $('qSheetNone').onclick=()=>{for(const r of rows)r.selected=false;refreshControls();renderList();};
 $('qSheetPrev').onclick=()=>{page--;renderList();};$('qSheetNext').onclick=()=>{page++;renderList();};
 list.addEventListener('change',e=>{const input=e.target.closest('[data-sheet-row]');if(!input||saving||finished)return;const r=rows.find(x=>x.line===Number(input.dataset.sheetRow));if(r&&selectable(r)){r.selected=input.checked;refreshControls();if(viewFilter.value==='selected')renderList();}});
 $('qSheetClose').onclick=()=>{if(!saving)dialog.close();};
 dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
 dialog.addEventListener('close',()=>{if(!saving){++epoch;workbook=null;rows=[];reading=false;file.value='';list.replaceChildren();summary.textContent='';}});
 importBtn.onclick=async()=>{
  if(!active()||!dialog.open||!workbook||reading||saving||finished||!chosen().length)return;
  const c=getContext(),ticket=++epoch;const original=new Map(rows.map(r=>[r.line,r]));saving=true;progress='Conferindo duplicidades e acesso institucional…';lastError='';refreshControls();renderList();
  try{
   const fresh=allowed(await bridge.loadQuestions(c.id),c);if(ticket!==epoch||!active()||getContext()?.id!==c.id)return;
   const revalidated=validateWorkbook(workbook,fresh,c.questionAuthor||c.userName);let newDup=0;
   for(const r of revalidated){const prev=original.get(r.line);r.selected=!!prev?.selected&&!!r.data;if(r.selected&&r.duplicate&&!prev?.duplicate){r.selected=false;newDup++;}}
   rows=revalidated;
   if(newDup){progress=newDup+' nova(s) possível(is) duplicidade(s) identificada(s). Confira a seleção antes de confirmar.';saving=false;render();return;}
   const pending=chosen(),pub=privateBox.checked?0:pending.filter(r=>r.data.visibility==='institucional').length;
   if(!pending.length){progress='Nenhuma questão selecionada após a validação.';saving=false;render();return;}
   const question='Cadastrar '+pending.length+' nova(s) questão(ões)? '+(pub?pub+' serão compartilhadas com os professores autorizados da instituição. ':'Todas serão privadas. ')+'As questões existentes não serão alteradas.';
   if(!confirm(question)){progress='Importação cancelada antes de gravar.';saving=false;render();return;}
   let saved=0,failed=null;
   for(let i=0;i<pending.length;i++){
    if(ticket!==epoch||!active()||getContext()?.id!==c.id)return;
    const r=pending[i];progress='Gravando '+(i+1)+' de '+pending.length+' · linha '+r.line+' · '+saved+' confirmada(s).';refreshControls();
    try{
     await bridge.saveQuestion(c.id,{...r.data,visibility:privateBox.checked?'pessoal':r.data.visibility},null);
     if(ticket!==epoch||!active()||getContext()?.id!==c.id)return;
     r.status='saved';r.selected=false;saved++;
    }catch(e){
     if(ticket!==epoch)return;
     r.status='failed';r.selected=false;r.errors.push(onError(e));failed=r;
     for(let j=i+1;j<pending.length;j++){pending[j].status='skipped';pending[j].selected=false;}
     break;
    }
   }
   finished=true;progress=saved+' de '+pending.length+' questão(ões) cadastrada(s).'+(failed?' Interrompida na linha '+failed.line+'. Confira o banco antes de reenviar as restantes; a gravação dessa linha pode não ter sido confirmada.':' Importação concluída.');
   if(failed)lastError='Uma gravação falhou. As questões já confirmadas permanecem no banco; o sistema não reenviará automaticamente.';
   if(saved||failed){try{await onImported();}catch{}}
   if(ticket===epoch&&active())toast(saved+' questão(ões) cadastrada(s).');
  }catch(e){if(ticket===epoch){lastError=onError(e);progress='Nenhuma nova gravação foi iniciada nesta tentativa.';}}
  finally{if(ticket===epoch){saving=false;render();}}
 };
 async function exportList(){
  if(!active()||exporting||saving||reading)return;
  const ticket=epoch,c=getContext();exporting=true;
  try{
   toast('Preparando a planilha da lista atual…');
   const current=allowed(await bridge.loadQuestions(c.id),c);
   if(ticket!==epoch||!active()||getContext()?.id!==c.id)return;
   const selected=getFiltered(current);
   if(!selected.length)throw Error('Nenhuma questão na lista atual para exportar.');
   if(selected.length>SHEET_MAX_ROWS)throw Error('Limite de '+SHEET_MAX_ROWS+' questões por arquivo. Refine os filtros para exportar em partes.');
   const shared=selected.filter(q=>q.createdBy!==getUid()).length;
   if(shared&&!confirm('Exportar '+selected.length+' questões da lista atual, incluindo '+shared+' de outras autorias compartilhadas? A planilha contém gabaritos e nomes de autoria; mantenha-a em local seguro.'))return;
   const {rows:values,images}=exportQuestionRows(selected);
   const sheets=[{name:'Questões',rows:values,widths:COLUMNS.map(c=>c[2]),freeze:true,filter:true},{name:'Orientações',rows:guidance,widths:[24,100],freeze:true}];
   if(images)sheets.push({name:'Imagens',rows:images,widths:[22,24,24,24,24,24,24],technical:true,hidden:true,freeze:true});
   const blob=await writeXlsx(sheets);
   if(ticket!==epoch||!active()||getContext()?.id!==c.id)return;
   downloadable(blob,'SABERIA-Avalia-Questoes-'+date()+'.xlsx');toast(selected.length+' questão(ões) exportada(s).');
  }catch(e){if(ticket===epoch&&active())toast(onError(e));}
  finally{if(ticket===epoch)exporting=false;}
 }
 return {open,reset,exportList,busy:()=>saving||reading||exporting};
}
