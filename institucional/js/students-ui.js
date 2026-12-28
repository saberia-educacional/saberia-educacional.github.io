import {MAX_STUDENTS,parseStudentFile,validateStudents,studentTemplate,studentReport} from './students-model.js?v=5.3.2';
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
export function mountAcademicStudents({root,loadData,saveStudent,associateAccount,transferStudent,toast}){
 let opened=false,busy=false,ctx=null,book=null,rows=[],period='',cls='',filterPeriod='',search='',msg='',file='',done=false,transfer=null;
 const live=()=>root.isConnected,byId=id=>root.querySelector('#'+id),valid=()=>rows.filter(r=>r.state==='válido'),selected=()=>valid().filter(r=>r.selected);
 const btn=(action,label,disabled=false,secondary=false)=>'<button type="button" class="app-action '+(secondary?'inv-secondary':'')+'" data-student-action="'+action+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
 const opts=(items,value,label)=>'<option value="">'+esc(label)+'</option>'+items.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===value?'selected':'')+'>'+esc(x.name)+'</option>').join('');
 function preview(){try{rows=validateStudents(book,{...ctx,defaultPeriod:period,defaultClass:cls});msg='Revise os registros antes de cadastrar. Nenhum convite será enviado.';}catch(e){rows=[];msg=e.message;}}
 function render(){
  if(!live())return;
  let h='<div class="inv-batch-head"><div><strong>Cadastro acadêmico de estudantes</strong><p>Vincule estudantes às turmas sem exigir conta ou aceite de convite.</p></div>'+btn('toggle',opened?'Fechar cadastro':'Cadastrar estudantes em lote',busy)+'</div>';
  if(!opened){root.innerHTML=h;return;}
  if(!ctx){root.innerHTML=h+'<p role="status">'+esc(msg||'Consultando cadastro acadêmico…')+'</p>'+(!busy?btn('refresh','Tentar novamente'): '');return;}
  const saved=ctx.students.length,enrolled=ctx.enrollments.length;
  h+='<div class="inv-batch-metrics"><span><strong>'+saved+'</strong> estudantes cadastrados</span><span><strong>'+enrolled+'</strong> vínculos acadêmicos (períodos abertos)</span></div>';
  if(ctx.catalogWarning)h+='<p class="inv-warning">'+esc(ctx.catalogWarning)+'</p>';
  h+='<div class="inv-tools">'+btn('template','Baixar planilha-modelo (.xlsx)',busy,true)+'<label class="inv-field">Período padrão<select id="academicPeriod" '+(busy||done?'disabled':'')+'>'+opts(ctx.catalog,period,'Selecione')+'</select></label><label class="inv-field">Turma padrão<select id="academicClass" '+(busy||done||!period?'disabled':'')+'>'+opts(ctx.catalog.find(p=>p.id===period)?.classes||[],cls,'Selecione')+'</select></label><label class="inv-field">Planilha de estudantes<input type="file" id="academicFile" accept=".xlsx" '+(busy?'disabled':'')+'></label></div><p class="inv-help">Até '+MAX_STUDENTS+' estudantes por planilha. Aceita a aba Estudantes ou Convites. Preencha a turma na planilha ou selecione período e turma padrão. E-mail identifica o cadastro; não envia mensagens nem cria contas.</p>';
  if(msg)h+='<p class="inv-status" role="status" id="academicStatus">'+esc(msg)+'</p>';
  if(rows.length){
   h+='<div class="inv-batch-metrics"><span><strong>'+rows.length+'</strong> registros</span><span><strong>'+valid().length+'</strong> válidos</span><span><strong>'+rows.filter(r=>r.state==='duplicado').length+'</strong> duplicados</span><span><strong>'+rows.filter(r=>r.state==='inválido').length+'</strong> inválidos</span><span><strong>'+rows.filter(r=>r.state==='cadastrado').length+'</strong> cadastrados</span></div><div class="inv-actions">'+btn('all','Selecionar válidos',busy||done,true)+btn('none','Desmarcar',busy||done,true)+btn('report','Exportar relatório',busy,true)+'<span>'+esc(file)+' · '+selected().length+' selecionado(s)</span></div><div class="inv-table-wrap"><table class="inv-table"><thead><tr><th>Selecionar</th><th>Linha</th><th>Nome / e-mail</th><th>Período / turma</th><th>Situação</th></tr></thead><tbody>';
   h+=rows.map(r=>'<tr><td><input type="checkbox" data-student-line="'+r.line+'" '+(r.selected?'checked ':'')+(busy||done||r.state!=='válido'?'disabled':'')+' aria-label="Selecionar linha '+r.line+'"></td><td>'+r.line+'</td><td>'+esc(r.name)+'<small>'+esc(r.email)+'</small></td><td>'+esc(r.enrollment?.periodName||'—')+'<small>'+esc(r.enrollment?.className||'')+'</small></td><td><span class="inv-pill '+(['cadastrado','válido'].includes(r.state)?'inv-ok':r.state==='duplicado'?'inv-neutral':'inv-bad')+'">'+esc(r.state)+'</span><small>'+esc(r.outcome||[...r.errors,r.duplicate].filter(Boolean).join(' · '))+'</small></td></tr>').join('');
   h+='</tbody></table></div><div class="inv-actions">'+btn('save','Cadastrar '+selected().length+' estudante(s) e vincular',busy||done||!selected().length)+btn('new','Nova importação',busy,true)+'</div>';
  }
  const master=new Map(ctx.students.map(s=>[s.studentId,s])),members=new Map(ctx.members.filter(m=>m.status==='ativo'&&m.memberRole==='estudante').map(m=>[String(m.userEmail||'').trim().toLowerCase(),m]));
  h+='<h3>Estudantes cadastrados</h3><div class="inv-tools"><label class="inv-field">Período<select id="academicListPeriod" '+(busy?'disabled':'')+'>'+opts(ctx.catalog,filterPeriod,'Todos os períodos abertos')+'</select></label><label class="inv-field">Pesquisar nome ou e-mail<input id="academicSearch" value="'+esc(search)+'" placeholder="Pesquisar" '+(busy?'disabled':'')+'></label>'+btn('refresh','Atualizar lista',busy,true)+'</div>';
  if(transfer){
   const s=master.get(transfer.studentUid),p=ctx.catalog.find(p=>p.id===transfer.periodId);
   h+='<div class="inv-status"><strong>Alterar turma de '+esc(s?.name||'Estudante')+'</strong><div class="inv-tools"><label class="inv-field">Nova turma<select id="academicTransferClass" '+(busy?'disabled':'')+'>'+opts((p?.classes||[]).filter(c=>c.id!==transfer.oldClass),transfer.target,'Selecione')+'</select></label>'+btn('confirm-transfer','Confirmar alteração',busy||!transfer.target)+btn('cancel-transfer','Cancelar',busy,true)+'</div><small>Os cartões já emitidos e suas correções permanecem no histórico original.</small></div>';
  }
  const list=ctx.enrollments.filter(r=>{const s=master.get(r.studentUid);return s&&(!filterPeriod||r.periodId===filterPeriod)&&(!search||[s.name,s.email].join(' ').toLowerCase().includes(search.toLowerCase()));}).sort((a,b)=>a.memberName.localeCompare(b.memberName,'pt-BR'));
  h+='<p class="inv-help">'+list.length+' vínculo(s) localizado(s). Contas podem ser associadas após o aceite do convite; os códigos e resultados acadêmicos serão mantidos.</p><div class="inv-table-wrap"><table class="inv-table"><thead><tr><th>Nome / e-mail</th><th>Período / turma</th><th>Conta SABERIA</th><th>Ações</th></tr></thead><tbody>';
  h+=list.map(r=>{const s=master.get(r.studentUid),m=members.get(s.email),c=ctx.catalog.find(p=>p.id===r.periodId),t=c?.classes.find(x=>x.id===r.targetId);return '<tr><td>'+esc(s.name)+'<small>'+esc(s.email)+'</small></td><td>'+esc(c?.name||r.periodId)+'<small>'+esc(t?.name||r.targetId)+'</small></td><td>'+(r.accountUid?'<span class="inv-pill inv-ok">Associada</span>':m?'<button type="button" class="app-action inv-secondary" data-associate="'+esc(r.studentUid)+'" data-period="'+esc(r.periodId)+'" '+(busy?'disabled':'')+'>Associar conta ativa</button>':'<span class="inv-pill inv-neutral">Sem conta ativa</span>')+'</td><td><button type="button" class="app-action inv-secondary" data-transfer="'+esc(r.studentUid)+'" data-period="'+esc(r.periodId)+'" data-old-class="'+esc(r.targetId)+'" '+(busy?'disabled':'')+'>Alterar turma</button></td></tr>';}).join('');
  h+='</tbody></table></div>';root.innerHTML=h;
  if(byId('academicPeriod'))byId('academicPeriod').onchange=e=>{period=e.target.value;cls='';if(book&&!done)preview();render();};
  if(byId('academicClass'))byId('academicClass').onchange=e=>{cls=e.target.value;if(book&&!done)preview();render();};
  if(byId('academicListPeriod'))byId('academicListPeriod').onchange=e=>{filterPeriod=e.target.value;render();};
  if(byId('academicTransferClass'))byId('academicTransferClass').onchange=e=>{transfer.target=e.target.value;render();};
  if(byId('academicSearch'))byId('academicSearch').onchange=e=>{search=e.target.value;render();};
  if(byId('academicFile'))byId('academicFile').onchange=e=>{if(e.target.files?.[0])loadFile(e.target.files[0]);};
  root.querySelectorAll('[data-student-line]').forEach(el=>el.onchange=()=>{const r=valid().find(x=>x.line===Number(el.dataset.studentLine));if(r){r.selected=el.checked;render();}});
 }
 async function refresh(){busy=true;msg='Consultando estudantes e turmas…';render();try{const d=await loadData();if(!live())return;ctx=d;if(!ctx.catalog.some(p=>p.id===period)){period='';cls='';}msg='';if(book&&!done)preview();}catch(e){msg=e.message||'Não foi possível carregar.';}finally{busy=false;render();}}
 async function loadFile(f){busy=true;rows=[];book=null;done=false;file=f.name;msg='Lendo planilha…';render();try{if(!/\.xlsx$/i.test(f.name))throw Error('Selecione uma planilha .xlsx.');book=await parseStudentFile(f);preview();}catch(e){msg=e.message;}finally{busy=false;render();}}
 async function save(){
  const chosen=selected();if(!chosen.length||busy||done)return;
  if(!confirm('Cadastrar e vincular '+chosen.length+' estudante(s) em '+ctx.institutionName+'? Nenhum convite será enviado.'))return;
  busy=true;msg='Verificando contexto…';render();
  try{const fresh=await loadData();if(fresh.uid!==ctx.uid||fresh.institutionId!==ctx.institutionId)throw Error('Contexto institucional alterado.');const updated=new Map(validateStudents(book,{...fresh,defaultPeriod:period,defaultClass:cls}).map(r=>[r.line,r]));ctx=fresh;
   let n=0;
   const process=async r=>{
    const x=updated.get(r.line);
    try{if(!x||x.state!=='válido')throw Error(x?.duplicate||x?.errors?.join(' · ')||'Registro mudou.');if(JSON.stringify(x.enrollment)!==JSON.stringify(r.enrollment))throw Error('Turma ou período mudou. Reimporte para confirmar.');const out=await saveStudent(ctx,x);r.state=out.state;r.outcome=out.message;}catch(e){r.state=e.duplicate?'duplicado':'falha';r.outcome=e.message||'Não confirmado; consulte a lista antes de repetir.';}finally{r.selected=false;n++;const st=byId('academicStatus');if(st)st.textContent='Processados '+n+' de '+chosen.length+'…';}
   };
   // Small bounded groups keep imports responsive without sending 500
   // simultaneous transactions. A conflict on the same ID is retried by Firestore.
   for(let start=0;start<chosen.length;start+=5){if(!live())return;await Promise.all(chosen.slice(start,start+5).map(process));}
   for(const r of valid()){r.state='não selecionado';r.selected=false;}done=true;msg=rows.filter(r=>r.state==='cadastrado').length+' vínculo(s) acadêmico(s) criado(s). Consulte o relatório.';toast(msg);
   try{ctx=await loadData();}catch(e){msg+=' Atualize a lista para conferir os registros.';}
  }catch(e){msg=e.message;done=true;}finally{busy=false;render();}
 }
 root.addEventListener('click',async e=>{
  const move=e.target.closest('[data-transfer]');
  if(move&&!move.disabled&&!busy){transfer={studentUid:move.dataset.transfer,periodId:move.dataset.period,oldClass:move.dataset.oldClass,target:''};render();byId('academicTransferClass')?.focus();return;}
  const link=e.target.closest('[data-associate]');if(link&&!link.disabled&&!busy){if(!confirm('Associar a conta ativa deste estudante ao cadastro acadêmico e à turma? O código de correção será preservado.'))return;busy=true;msg='Associando conta…';render();try{await associateAccount(ctx,link.dataset.associate,link.dataset.period);msg='Conta associada. O cadastro acadêmico foi preservado.';ctx=await loadData();toast(msg);}catch(err){msg=err.message;}finally{busy=false;render();}return;}
  const b=e.target.closest('[data-student-action]');if(!b||b.disabled||busy)return;switch(b.dataset.studentAction){case 'cancel-transfer':transfer=null;render();break;case 'confirm-transfer':
   if(!transfer?.target||!confirm('Alterar a turma deste estudante? Os cartões emitidos e o histórico anterior serão preservados.'))break;
   busy=true;msg='Alterando turma…';render();try{await transferStudent(ctx,transfer.studentUid,transfer.periodId,transfer.target);transfer=null;ctx=await loadData();msg='Turma alterada.';toast(msg);}catch(err){msg=err.message;}finally{busy=false;render();}break;
   case 'toggle':opened=!opened;if(opened&&!ctx)refresh();else render();break;case 'refresh':refresh();break;case 'template':case 'report':try{const t=b.dataset.studentAction==='template';download(t?await studentTemplate(ctx.catalog):await studentReport(rows),t?'SABERIA_Modelo_Estudantes.xlsx':'SABERIA_Relatorio_Estudantes.xlsx');}catch(err){toast(err.message);}break;case 'all':case 'none':valid().forEach(r=>r.selected=b.dataset.studentAction==='all');render();break;case 'new':book=null;rows=[];msg='';done=false;refresh();break;case 'save':save();}
 });
 render();
}
