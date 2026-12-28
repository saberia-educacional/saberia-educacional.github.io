import {MAX_ROWS,ROLES,validateInvitations,parseInvitationFile,invitationTemplate,invitationReport} from './invitations-model.js?v=5.3.1';
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const saveFile=(blob,name)=>{const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);};
export function mountInvitationBatch({root,loadData,sendInvite,onComplete,toast}){
 let opened=false,busy=false,loading=false,context=null,book=null,rows=[],period='',fileName='',message='',progress='',completed=false,ticket=0;
 const live=()=>root.isConnected;
 const get=id=>root.querySelector('#'+id);
 const validRows=()=>rows.filter(r=>r.state==='válido');
 const selected=()=>validRows().filter(r=>r.selected);
 function btn(action,label,disabled=false,secondary=false){return '<button type="button" class="app-action '+(secondary?'inv-secondary':'')+'" data-inv-batch="'+action+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';}
 function render(){
  if(!live())return;
  let html='<div class="inv-batch-head"><div><strong>Convites em lote</strong><p>Importe até '+MAX_ROWS+' membros de uma planilha Excel, com pré-vínculo opcional dos estudantes às turmas.</p></div>'+btn('toggle',opened?'Fechar importação':'Convidar em lote',busy||loading)+'</div>';
  if(!opened){root.innerHTML=html;return;}
  if(loading){root.innerHTML=html+'<p role="status">Consultando períodos letivos, turmas e convites existentes…</p>';return;}
  if(!context){root.innerHTML=html+'<p class="inv-warning">'+esc(message||'Não foi possível carregar os dados institucionais.')+'</p>'+btn('reload','Tentar novamente');return;}
  html+='<div class="inv-tools"><div>'+btn('template','Baixar planilha-modelo (.xlsx)',busy,true)+'</div><label class="inv-field">Período letivo padrão (opcional)<select id="invBatchPeriod" '+(busy||completed?'disabled':'')+'><option value="">Usar o período da planilha</option>'+context.catalog.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===period?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><label class="inv-field">Selecionar planilha preenchida<input type="file" id="invBatchFile" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" '+(busy?'disabled':'')+'></label></div>';
  html+='<p class="inv-help">Use a aba Convites. A aba Turmas contém os períodos e turmas disponíveis em Horários. Nome é opcional; o nome oficial será o da conta. O período padrão só é usado quando a linha tem turma, mas não informa período.</p>';
  if(context.catalogWarning)html+='<p class="inv-warning">'+esc(context.catalogWarning)+'</p>';
  if(message)html+='<div class="inv-status" role="status">'+esc(message)+'</div>';
  if(progress)html+='<div class="inv-status" role="status">'+esc(progress)+'</div>';
  if(rows.length){
   const count=validRows().length,sel=selected().length,invalid=rows.filter(r=>r.state==='inválido').length,dup=rows.filter(r=>r.state==='duplicado').length,linked=validRows().filter(r=>r.prelink).length,sent=rows.filter(r=>['criado','criado sem e-mail'].includes(r.state)).length,failed=rows.filter(r=>['falha','não confirmado'].includes(r.state)).length;
   html+='<div class="inv-batch-metrics"><span><strong>'+rows.length+'</strong> registros</span><span><strong>'+count+'</strong> válidos</span><span><strong>'+dup+'</strong> duplicados</span><span><strong>'+invalid+'</strong> inválidos</span><span><strong>'+linked+'</strong> pré-vínculos válidos</span><span><strong>'+sent+'</strong> convites criados</span>'+(failed?'<span><strong>'+failed+'</strong> falhas/indefinidos</span>':'')+'</div>';
   html+='<div class="inv-actions">'+btn('all','Selecionar válidos',busy||completed||!count,true)+btn('none','Desmarcar',busy||completed||!sel,true)+btn('report','Exportar relatório (.xlsx)',busy,true)+'<span>'+esc(fileName)+' · '+sel+' selecionado(s)</span></div>';
   html+='<div class="inv-table-wrap"><table class="inv-table"><thead><tr><th><span class="inv-sr">Selecionar</span></th><th>Linha</th><th>Nome / e-mail</th><th>Perfil</th><th>Período / turma</th><th>Situação</th></tr></thead><tbody>';
   for(const r of rows){const allowed=r.state==='válido'&&!busy&&!completed,description=r.outcome||[...r.errors,r.duplicate].filter(Boolean).join(' · ');html+='<tr><td><input type="checkbox" aria-label="Selecionar linha '+r.line+'" data-inv-line="'+r.line+'" '+(r.selected?'checked ':'')+(allowed?'':'disabled')+'></td><td>'+r.line+'</td><td>'+esc(r.name||'—')+'<small>'+esc(r.email||'—')+'</small></td><td>'+esc(ROLES[r.role]||'—')+'</td><td>'+esc(r.prelink?.periodName||r.period||'—')+'<small>'+esc(r.prelink?.className||r.className||'')+'</small></td><td><span class="inv-pill '+(['válido','criado'].includes(r.state)?'inv-ok':['inválido','falha','não confirmado'].includes(r.state)?'inv-bad':'inv-neutral')+'">'+esc(r.state)+'</span>'+(description?'<small>'+esc(description)+'</small>':'')+'</td></tr>';}
   html+='</tbody></table></div><div class="inv-actions">'+btn('send',busy?'Processando…':'Criar '+sel+' convite(s)',busy||completed||!sel)+btn('new','Nova importação',busy,true)+'</div>';
  }
  root.innerHTML=html;
  if(get('invBatchPeriod'))get('invBatchPeriod').onchange=e=>{period=e.target.value;if(book&&!completed)validate();render();};
  if(get('invBatchFile'))get('invBatchFile').onchange=e=>{const f=e.target.files?.[0];if(f)loadFile(f);};
  root.querySelectorAll('[data-inv-line]').forEach(el=>el.onchange=()=>{const r=rows.find(x=>x.line===Number(el.dataset.invLine));if(r?.state==='válido'){r.selected=el.checked;render();}});
 }
 function validate(){try{rows=validateInvitations(book,{...context,defaultPeriod:period});message='Prévia gerada. Revise os registros antes de criar os convites.';}catch(e){rows=[];message=e.message;}}
 async function loadContext(){
  const token=++ticket;loading=true;context=null;message='';render();
  try{const result=await loadData();if(token!==ticket||!live())return;context=result;if(!context.catalog.some(p=>p.id===period))period='';if(book&&!completed)validate();}
  catch(e){if(token===ticket)message=e.message||'Não foi possível consultar a instituição.';}
  finally{if(token===ticket){loading=false;render();}}
 }
 async function loadFile(file){
  const token=++ticket;busy=true;rows=[];book=null;completed=false;fileName=file.name;message='Lendo a planilha…';progress='';render();
  try{if(!/\.xlsx$/i.test(file.name))throw Error('Selecione arquivo .xlsx.');const parsed=await parseInvitationFile(file);if(token!==ticket||!live())return;book=parsed;validate();}
  catch(e){if(token===ticket){book=null;rows=[];message=e.message||'Planilha inválida.';}}
  finally{if(token===ticket){busy=false;render();}}
 }
 async function download(kind){try{const blob=kind==='template'?await invitationTemplate(context.catalog):await invitationReport(rows);if(live())saveFile(blob,kind==='template'?'SABERIA_Modelo_Convites.xlsx':'SABERIA_Relatorio_Convites.xlsx');}catch(e){toast(e.message);}}
 async function send(){
  const chosen=selected(),total=chosen.length;if(!total||busy||completed)return;
  if(!confirm('Criar '+total+' convite(s) para '+context.institutionName+'? '+chosen.filter(r=>r.prelink).length+' com pré-vínculo de turma. Os destinatários precisarão ter conta aprovada e aceitar.'))return;
  busy=true;message='';progress='Confirmando contexto e duplicidades…';render();let n=0;
  try{
   const fresh=await loadData();if(!live())return;
   if(fresh.institutionId!==context.institutionId||fresh.uid!==context.uid)throw Error('A sessão ou a instituição mudou. Abra a Gestão institucional novamente.');
   context=fresh;
   const newRows=validateInvitations(book,{...fresh,defaultPeriod:period}),byLine=new Map(newRows.map(r=>[r.line,r]));
   // Do not substitute a class whose name was changed or whose index is stale.
   for(const r of chosen){const x=byLine.get(r.line);if(!x||x.state!=='válido'){r.state=x?.state||'falha';r.errors=x?.errors||[];r.duplicate=x?.duplicate||'';r.outcome='Não enviado: '+([...(x?.errors||[]),x?.duplicate].filter(Boolean).join(' · ')||'registro alterado.');r.selected=false;continue;}
    if(JSON.stringify(x.prelink)!==JSON.stringify(r.prelink)){r.state='falha';r.outcome='Pré-vínculo mudou após a conferência. Importe novamente para confirmar a turma.';r.selected=false;continue;}
    if(!live())return;
    n++;progress='Processando '+n+' de '+total+' selecionado(s)…';const p=root.querySelector('[role=status]:last-of-type');if(p)p.textContent=progress;
    try{const out=await sendInvite(context,x);r.state=out.state;r.outcome=out.message;}
    catch(e){r.state=e?.uncertain?'não confirmado':(e?.duplicate?'duplicado':'falha');r.outcome=e.message||'Operação não concluída.';}
    finally{r.selected=false;}
    if(!live())return;
    render();
   }
   for(const r of rows)if(r.state==='válido'){r.state='não selecionado';r.selected=false;}
   completed=true;const sent=rows.filter(r=>['criado','criado sem e-mail'].includes(r.state)).length;
   message=sent+' convite(s) criado(s). Confira o relatório; fila de e-mail não significa entrega confirmada.';toast(message);await onComplete?.();
  }catch(e){message=e.message||'Não foi possível concluir o lote.';completed=true;}
  finally{busy=false;progress='';render();}
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-inv-batch]');if(!b||b.disabled||!live())return;const a=b.dataset.invBatch;
  if(a==='toggle'){if(busy||loading)return;opened=!opened;if(opened&&!context)loadContext();else render();}
  else if(a==='reload')loadContext();else if(a==='template'||a==='report')download(a);
  else if(a==='all'||a==='none'){for(const r of validRows())r.selected=a==='all';render();}
  else if(a==='new'){book=null;rows=[];message='';fileName='';completed=false;loadContext();}
  else if(a==='send')send();
 });
 render();
}
