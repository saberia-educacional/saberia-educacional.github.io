import {createResetStore} from './reset-store.js?v=1.1-ra';
import {labels,MAX_BACKUP_BYTES,backup,encodeBackup,decodeBackup,sha256,confirmation} from './reset-model.js?v=1.1-ra';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>Number(n||0).toLocaleString('pt-BR');
const date=v=>{try{return v?.toDate?.().toLocaleString('pt-BR')||'—'}catch{return '—'}};
const names={preview:'Prévia em manutenção',deleting:'Exclusão autorizada',cancelled:'Cancelada',completed:'Concluída'};
const modeName=m=>m==='complete'?'Completa':'Parcial';
const btn=(label,id,style='')=>'<button type="button" class="app-action '+style+'" id="'+id+'">'+esc(label)+'</button>';
export function mountInstitutionReset(root,options){
 const {auth,adminSession,back}=options;
 if(!adminSession())return;
 const uid=auth.currentUser.uid,store=createResetStore({...options,active:()=>root.isConnected&&auth.currentUser?.uid===uid&&adminSession()});
 let institutions=[],selected='',mode='partial',state=null,original=null,bytes=null,hash='',verified=false,busy=false,paused=false,notice='',error=false;
 const $=id=>root.querySelector('#rset-'+id);
 const act=()=>root.isConnected&&adminSession()&&auth.currentUser?.uid===uid;
 const msg=(s,isError=false)=>{notice=s;error=isError;const el=$('notice');if(el){el.textContent=s;el.hidden=!s;el.classList.toggle('rset-error',isError);}};
 const fail=e=>msg(e?.message||'Falha. A operação não foi liberada automaticamente. Retome pelo painel.',true);
 const resetLocal=()=>{original=null;bytes=null;hash='';verified=false;};
 const current=()=>institutions.find(x=>x.id===selected);
 const fmtLock=l=>l?.phase==='deleting'?'Exclusão autorizada — exige backup original':'Prévia ativa — nenhuma exclusão autorizada';
 function shell(body){
  if(!act())return;root.innerHTML=`<style>
 .rset{max-width:1000px;margin:auto;color:#203047}.rset h2{font-size:23px;color:#173d69;margin:0 0 8px}.rset h3{font-size:17px;color:#173d69;margin:0 0 8px}.rset p{font-size:14px;line-height:1.55;margin:5px 0 12px}.rset .rset-box{background:#fff;border:1px solid #dce4ed;border-radius:12px;padding:18px;margin:14px 0}.rset .rset-warn{background:#fff7e7;border:1px solid #f2daaa;color:#754713;border-radius:10px;padding:12px}.rset .rset-danger{background:#a83232!important}.rset .rset-error{background:#fff0f0!important;color:#991b1b;border-color:#f0b1b1!important}.rset .rset-note{padding:12px;border:1px solid #c6dbde;background:#f1faf8;border-radius:10px;white-space:pre-wrap;overflow-wrap:anywhere;margin:16px 0}.rset label{font-size:13px;font-weight:600;display:block;margin:12px 0 5px}.rset input:not([type=checkbox]),.rset select{width:100%;box-sizing:border-box;font:inherit;padding:10px;border:1px solid #c7d5e3;border-radius:8px;background:white;color:#213449}.rset input[type=file]{font-size:13px}.rset .rset-table{width:100%;border-collapse:collapse;font-size:13px}.rset .rset-table td,.rset .rset-table th{text-align:left;padding:10px 6px;border-bottom:1px solid #e4eaf0;vertical-align:top}.rset .rset-table th{color:#173d69;background:#f3f6fa}.rset .rset-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.rset .rset-muted{color:#607086;font-size:13px}.rset .rset-total{font-size:22px;font-weight:750;color:#173d69}.rset .rset-progress{width:100%;height:12px;margin:14px 0}.rset .rset-check{display:flex;align-items:flex-start;gap:10px;font-size:13px}.rset code{word-break:break-all}.rset button:disabled{opacity:.55;cursor:not-allowed}.rset [hidden]{display:none!important}
 </style><section class="rset"><div class="rset-row" style="justify-content:space-between"><div><div class="kicker">Administração geral · manutenção</div><h2>Reinicialização institucional</h2></div>${btn('← Voltar','rset-back')}</div><p>Reinicie apenas uma instituição de testes. Contas de acesso, cadastro institucional, gestor designado e dados de outras instituições não são excluídos.</p><div id="rset-notice" class="rset-note ${error?'rset-error':''}" role="status" ${notice?'':'hidden'}>${esc(notice)}</div>${body}</section>`;
  $('back').onclick=()=>{if(busy&&!window.confirm('Sair agora? A operação será pausada após a solicitação em andamento, mantendo a instituição em manutenção.'))return;paused=true;back();};
 }
 function initial(){
  const item=current(),lock=item?.resetLock,owned=lock?.ownerUid===uid;
  shell(`<div class="rset-warn"><strong>Atenção: operação irreversível pelo painel.</strong><p style="margin:5px 0 0">Use apenas instituição de homologação. O sistema congela as gravações antes da prévia. Não há exclusão até conferir o backup e autorizar expressamente.</p></div>
  <div class="rset-box"><label for="rset-institution">Instituição aprovada</label><select id="rset-institution"><option value="">Selecione a instituição de testes</option>${institutions.map(x=>'<option value="'+esc(x.id)+'" '+(selected===x.id?'selected':'')+'>'+esc(x.name)+' — '+esc(x.city||'')+' ('+esc(x.id)+')'+(x.resetLock?' · manutenção':'')+'</option>').join('')}</select>
  ${item?`<p class="rset-muted">Identificador: <code>${esc(item.id)}</code><br>Gestor: ${esc(item.managerName||item.managerUserId||'Não designado')}</p>`:''}
  ${lock?`<div class="rset-warn"><strong>${esc(fmtLock(lock))}</strong><p>${owned?'Retome a operação já aberta.':'Somente o administrador que iniciou a operação pode retomá-la.'}</p>${owned?btn('Retomar operação','rset-resume'):''}</div>`:`<label for="rset-mode">Tipo de reinicialização</label><select id="rset-mode"><option value="partial" ${mode==='partial'?'selected':''}>Parcial — preservar vínculos, logo e convites</option><option value="complete" ${mode==='complete'?'selected':''}>Completa — remover também vínculos, logo e convites</option></select>
  <table class="rset-table" style="margin-top:14px"><thead><tr><th>Dados</th><th>Parcial</th><th>Completa</th></tr></thead><tbody><tr><td>Horários, Avalia+, Conselho, Professor Digital e cadastro acadêmico</td><td>Remover</td><td>Remover</td></tr><tr><td>Logo, membros, convites e índices de acesso</td><td>Preservar</td><td>Remover, exceto gestor</td></tr><tr><td>Instituição, administrador designado, contas e outras instituições</td><td>Preservar</td><td>Preservar</td></tr></tbody></table>
  <div class="rset-row" style="margin-top:16px">${btn('Iniciar prévia e bloquear gravações','rset-start')}</div>`}</div>
  ${item?`<div class="rset-box"><h3>Histórico de reinicializações</h3>${btn('Consultar histórico','rset-history')}<div id="rset-history-body" style="margin-top:10px"></div></div>`:''}`);
  $('institution').onchange=e=>{selected=e.target.value;notice='';initial();};
  if($('mode'))$('mode').onchange=e=>{mode=e.target.value;initial();};
  if($('start')){$('start').disabled=!item||busy;$('start').onclick=async()=>{if(!item||busy)return;if(!window.confirm('Bloquear temporariamente as gravações em "'+item.name+'" para gerar a prévia? Nenhum registro será excluído nesta etapa.'))return;busy=true;paused=false;resetLocal();msg('Abrindo operação de manutenção...');$('start').disabled=true;
   try{state=await store.begin(item.id,mode,item.name);await prepare();}catch(e){busy=false;if(act()){fail(e);await reloadChoices();}}};}
  if($('resume'))$('resume').onclick=async()=>{if(busy)return;busy=true;paused=false;resetLocal();try{state=await store.status(item.id);if(state.scope.phase==='preview')await prepare();else{busy=false;operation();}}catch(e){busy=false;fail(e);}};
  if($('history'))$('history').onclick=async()=>{try{const result=await store.history(selected);if(!act()||selected!==item.id)return;$('history-body').innerHTML=result.length?'<table class="rset-table"><thead><tr><th>Início</th><th>Modo</th><th>Situação</th><th>Documentos</th></tr></thead><tbody>'+result.map(r=>'<tr><td>'+esc(date(r.startedAt))+'<br><small>'+esc(r.operationId)+'</small></td><td>'+esc(modeName(r.mode))+'</td><td>'+esc(names[r.status]||r.status)+'</td><td>'+esc(r.total===undefined?'—':number(r.deletedCount)+' / '+number(r.total))+'</td></tr>').join('')+'</tbody></table>':'<p class="rset-muted">Nenhuma operação registrada.</p>';}catch(e){fail(e);}};
 }
 function tableStats(c){return '<table class="rset-table"><thead><tr><th>Grupo de dados a remover</th><th>Documentos</th></tr></thead><tbody>'+Object.entries(labels).map(([k,v])=>'<tr><td>'+esc(v)+'</td><td>'+number(c?.[k])+'</td></tr>').join('')+'</tbody></table>';}
 function operation(){
  if(!state||!act())return;const {scope,record}=state,del=scope.phase==='deleting',stats=original?.counts||record.counts;
  shell(`<div class="rset-box"><h3>${esc(scope.institutionName)} — ${modeName(scope.mode)}</h3><p class="rset-muted">ID: <code>${esc(scope.institutionId)}</code><br>Operação: <code>${esc(scope.operationId)}</code><br>Estado: ${esc(names[scope.phase])}</p><div class="rset-warn"><strong>Gravações bloqueadas nesta instituição.</strong> ${del?'A exclusão já foi autorizada; a trava só será liberada após verificação final.':'Ainda não existe autorização de exclusão.'}</div>
  ${stats?'<div class="rset-total" style="margin-top:14px">'+number(original?.documents.length??record.total)+' documentos</div>'+tableStats(stats):'<p id="rset-scan" class="rset-muted">Consultando coleções e descendentes conhecidos, inclusive históricos...</p>'}
  ${del?`<progress class="rset-progress" id="rset-progress" max="${Math.max(1,record.total)}" value="${record.deletedCount||0}"></progress><p id="rset-progress-label">${number(record.deletedCount)} de ${number(record.total)} documentos removidos</p>`:''}
  </div>
  ${!del&&original?`<div class="rset-box"><h3>Backup obrigatório</h3><p>O arquivo contém os dados que serão removidos, com os caminhos e tipos originais do Firestore. Guarde-o em local privado. O backup não será enviado à nuvem pelo painel.</p><div class="rset-row">${btn('Baixar backup JSON','rset-download')}</div><p class="rset-muted">SHA-256: <code>${esc(hash)}</code></p></div>`:''}
  ${del||original?`<div class="rset-box"><h3>${del?'Retomar com o backup original':'Conferir backup e autorizar'}</h3>
  <label for="rset-file">${del?'Selecione o backup original da operação':'Selecione o mesmo arquivo JSON que acabou de baixar'}</label><input type="file" id="rset-file" accept=".json,application/json" ${busy?'disabled':''}><p id="rset-hash-status" class="rset-muted">${verified?'✓ Backup conferido.':'Aguardando conferência do SHA-256.'}</p>
  <label for="rset-phrase">Digite exatamente: <code>${esc(confirmation(scope))}</code></label><input id="rset-phrase" autocomplete="off" spellcheck="false" ${busy?'disabled':''}>
  <label class="rset-check"><input type="checkbox" id="rset-declare" ${busy?'disabled':''}> Confirmei o nome e o identificador da instituição, conferi o backup e autorizo a remoção dos dados indicados.</label>
  <div class="rset-row">${btn(del?'Retomar exclusão':'Autorizar e reinicializar','rset-execute','rset-danger')} ${del?'':btn('Cancelar prévia','rset-cancel')}</div>
  </div>`:!del?`<div class="rset-row">${btn('Cancelar prévia','rset-cancel')}</div>`:''}
  <div class="rset-row">${busy?btn('Pausar com segurança','rset-pause'):''}</div>
  `);
  const doEnable=()=>{if($('execute'))$('execute').disabled=busy||!verified||$('phrase').value!==confirmation(scope)||!$('declare').checked;};
  if($('file')){$('file').onchange=async()=>{verified=false;doEnable();const file=$('file').files[0];if(!file)return;const input=$('file');const still=()=>act()&&$('file')===input&&input.files[0]===file;try{if(file.size>MAX_BACKUP_BYTES)throw Error('Arquivo excede 64 MB.');const data=new Uint8Array(await file.arrayBuffer());const actualHash=await sha256(data);if(!still())return;const required=del?record.backupHash:hash;if(actualHash!==required)throw Error('SHA-256 não confere. Use o arquivo original da operação.');const parsed=decodeBackup(data,scope);if(del&&parsed.documents.length!==record.total)throw Error('Contagem não confere com a auditoria.');original=parsed;bytes=data;hash=actualHash;verified=true;$('hash-status').textContent='✓ Backup conferido: '+number(parsed.documents.length)+' documentos.';msg('Backup válido. Confira a instituição antes de autorizar.');}catch(e){if(still()){$('hash-status').textContent='Backup não conferido.';fail(e);}}finally{if(still())doEnable();}};}
  if($('phrase')){$('phrase').oninput=doEnable;$('declare').onchange=doEnable;}
  if($('download'))$('download').onclick=()=>{if(!bytes)return;const blob=new Blob([bytes],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='SABERIA_Backup_'+scope.institutionId.replace(/[^A-Za-z0-9_-]/g,'_')+'_'+scope.operationId+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);msg('Backup preparado para download. Selecione o arquivo salvo para conferir.');};
  if($('cancel')){$('cancel').disabled=busy;$('cancel').onclick=async()=>{if(busy||!window.confirm('Cancelar a prévia e liberar a instituição sem excluir dados?'))return;busy=true;try{await store.cancel(scope);state=null;resetLocal();msg('Prévia cancelada. Nenhum dado removido.');await reloadChoices();}catch(e){fail(e);}finally{busy=false;if(state)operation();}};}
  if($('pause'))$('pause').onclick=()=>{paused=true;$('pause').disabled=true;msg('Pausa solicitada. A operação termina a solicitação atual sem liberar a instituição.');};
  if($('execute'))$('execute').onclick=()=>{if(!verified||busy||$('phrase').value!==confirmation(scope)||!$('declare').checked)return;execute();};
  doEnable();
 }
 function scanning(n,visited){if(!act())return;const s=$('scan');if(s)s.textContent='Inventário: '+number(n)+' documentos identificados em '+number(visited)+' consultas.';else msg('Conferindo inventário: '+number(n)+' documentos...');}
 async function prepare(){busy=true;notice='';operation();try{
   const docs=await store.inventory(state.scope,scanning,()=>paused||!act());if(paused||!act())throw Error('Prévia pausada.');
   original=backup(state.scope,docs);bytes=encodeBackup(original);if(bytes.byteLength>MAX_BACKUP_BYTES)throw Error('Backup excede 64 MB.');hash=await sha256(bytes);verified=false;
   msg('Prévia concluída. Baixe o backup e confira o arquivo antes de autorizar.');
  }catch(e){resetLocal();fail(e);}finally{busy=false;if(act())operation();}
 }
 async function execute(){
  if(busy||!state||!original||!verified)return;busy=true;paused=false;const held=original,heldHash=hash;notice='';operation();
  try{if(state.scope.phase==='preview'){
    state=await store.confirm(state.scope,held,heldHash,scanning,()=>paused||!act());
    if(!act())return;operation();
   }
   const update=(done,total)=>{if(!act())return;const bar=$('progress');if(bar){bar.max=Math.max(1,total);bar.value=done;}const p=$('progress-label');if(p)p.textContent=number(done)+' de '+number(total)+' documentos removidos';};
   const result=await store.execute(state.scope,held,heldHash,{onProgress:update,onInventory:scanning,cancelled:()=>paused||!act()});if(!act())return;
   if(result.paused){msg('Operação pausada com '+number(result.deleted)+' documentos removidos. Guarde o backup original.');state=await store.status(state.scope.institutionId);verified=false;original=null;bytes=null;hash='';}
   else{const name=state.scope.institutionName;state=null;resetLocal();msg('Reinicialização concluída em '+name+'. '+number(result.deleted)+' documentos removidos; instituição liberada.');await reloadChoices(false);}
  }catch(e){if(act()){fail(e);try{state=await store.status(state.scope.institutionId);if(state.scope.phase==='deleting'){verified=false;original=null;bytes=null;hash='';}}catch{}}}finally{busy=false;if(act()){if(state)operation();else initial();}}
 }
 async function reloadChoices(redraw=true){try{institutions=await store.institutions();}catch(e){fail(e);}finally{if(redraw&&act()){busy=false;initial();}}}
 shell('<div class="rset-box">Carregando instituições aprovadas...</div>');void reloadChoices();
}
