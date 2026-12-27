import {MAX_SHARE_CLASSES,validSharedRecord,safeShareLogo} from "./sharing.js?v=18";
import {qrSvg} from "./qr-local.js?v=18";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const color=v=>/^#[a-f0-9]{6}$/i.test(String(v||""))?v:"#8ca7dd";
const btn=(a,t,extra="")=>'<button type="button" class="btn btn-light" data-share="'+a+'" '+extra+'>'+esc(t)+'</button>';
export function renderSharePanel({open,mode,connection,policy,draft,ready,classes,url,qr,error,saving=false}){
 if(!open)return '<div class="share-entry report-controls">'+btn("open","Compartilhar horários")+'</div>';
 let content="";
 if(saving)content='<div class="notice" role="status">Salvando configuração de compartilhamento…</div>';
 else if(connection!=="ready")content='<div class="notice">'+(connection==="error"?"Não foi possível carregar o compartilhamento.":"Consultando configurações de compartilhamento…")+(error?'<br><small>'+esc(error)+'</small>':"")+'</div>'+btn("reload","Tentar novamente");
 else{
  const enabled=policy?.enabled===true,available=policy?.available===true;
  const stats=enabled?(available?"Link ativo":"Link configurado, mas consulta suspensa"):"Compartilhamento desativado";
  const list=classes||[];
  content='<div class="share-status '+(available?"is-active":"")+'">'+esc(stats)+'</div><p class="muted">'+(mode==="public"?"Qualquer pessoa que receber o link poderá consultar somente as turmas selecionadas.":"O link exige login aprovado e vínculo ativo à instituição (ou acesso administrativo autorizado).")+'</p>'+
   (ready?'<div class="share-form"><div class="panel-head"><h4>Turmas autorizadas</h4><small>Até '+MAX_SHARE_CLASSES+'</small></div><div class="share-classes">'+(list.length?list.map(c=>'<label class="share-class"><input type="checkbox" data-share-class="'+esc(c.id)+'" '+(draft.classIds.includes(c.id)?"checked":"")+'><span>'+esc(c.name)+'</span></label>').join(""):'<p class="muted">Nenhuma turma na grade oficial.</p>')+'</div><label class="share-names"><input type="checkbox" id="shareNames" '+(draft.showTeacherNames?"checked":"")+'><span>Exibir nomes dos professores</span></label><div class="manager-actions"><button class="btn btn-primary" data-share="save" '+(!draft.classIds.length?"disabled":"")+'>'+(enabled?"Salvar seleção":"Ativar link")+'</button>'+btn("all","Selecionar todas",list.length>MAX_SHARE_CLASSES?"disabled":"")+(enabled?'<button class="btn btn-danger" data-share="revoke">Desativar link</button>':"")+'</div></div>':'<p class="muted">Publique a grade oficial antes de ativar ou alterar a seleção.</p>'+(enabled?'<button class="btn btn-danger" data-share="revoke">Desativar link</button>':""))+
   (url?'<div class="share-link-box"><label for="shareUrl">Link '+(mode==="public"?"público":"restrito")+'</label><input id="shareUrl" class="field" readonly value="'+esc(url)+'"><div class="manager-actions">'+btn("copy","Copiar link")+'<a class="btn btn-light" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">Abrir consulta</a>'+btn("qr",qr?"Ocultar QR Code":"Mostrar QR Code")+'</div>'+(qr?'<div class="share-qr">'+qrSvg(url)+btn("downloadQR","Baixar QR Code (SVG)")+'</div>':"")+'<p class="muted">A desativação impede novas consultas; arquivos e PDFs já baixados não são recolhidos.</p></div>':"");
 }
 return '<section class="panel share-panel report-controls"><div class="panel-head"><h3>Compartilhar horários oficiais</h3>'+btn("close","Fechar",saving?"disabled":"")+'</div><div class="share-modes" role="group" aria-label="Modalidade">'+["restricted","public"].map(k=>'<button type="button" class="btn '+(mode===k?"btn-primary":"btn-light")+'" aria-pressed="'+(mode===k)+'" data-share-mode="'+k+'" '+(saving?"disabled":"")+'>'+(k==="restricted"?"Restrito":"Público")+'</button>').join("")+'</div>'+content+'</section>';
}
function scheduleGrid(record,cl){
 const {days,slots}=record.data,index=new Map();
 for(const l of cl.lessons){const k=l.day+":"+l.slot;if(!index.has(k))index.set(k,[]);index.get(k).push(l);}
 const rows=slots.map((slot,i)=>'<tr><td class="time-cell">'+esc(slot.start)+'<br>—<br>'+esc(slot.end)+'</td>'+(slot.break?'<td class="report-interval" colspan="'+days.length+'">'+esc(slot.name||"Intervalo")+'</td>':days.map((_,di)=>'<td>'+(index.get(di+":"+i)||[]).map(l=>{
  const teacher=record.showTeacherNames?record.teacherNames[l.key]:"",c=color(l.color);
  return '<div class="lesson report-lesson" style="--lesson-color:'+c+';--lesson-bg:'+c+'"><strong>'+esc(l.subject)+'</strong>'+(teacher?'<small>'+esc(teacher)+'</small>':"")+'</div>';
 }).join("")+'</td>').join(""))+'</tr>').join("");
 return '<div class="schedule-card shared-grid"><table class="schedule-grid report-grid-table"><thead><tr><th>PERÍODO</th>'+days.map(d=>'<th>'+esc(d.toUpperCase())+'</th>').join("")+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}
export function renderSharedViewer({record,mode,selected,status="ready",detail=""}){
 if(status!=="ready"||!validSharedRecord(record,mode))return '<div class="shared-empty" role="status"><h2>'+(status==="loading"?"Consultando horário…":"Horário indisponível")+'</h2><p>'+(status==="loading"?"Aguardando confirmação do servidor.":mode==="restricted"?"O link foi desativado, o horário foi retirado ou sua conta não tem acesso. Verifique o vínculo com a instituição.":"O link não está disponível, foi desativado ou o horário oficial foi retirado.")+'</p>'+((mode==="restricted"&&status==="error"&&detail)?'<p class="muted">Código de diagnóstico: '+esc(detail)+'</p>':"")+'<button type="button" class="btn btn-light" data-view-share="refresh">Tentar novamente</button></div>';
 const entries=Object.entries(record.data.classes).filter(([,c])=>c.lessons.length).sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name),"pt-BR"));
 if(!entries.length)return '<div class="shared-empty"><h2>Sem turmas disponíveis</h2></div>';
 const item=entries.find(([id])=>id===selected)||entries[0];
 const [id,cl]=item,logo=safeShareLogo(record.logoDataUrl);
 return '<div class="shared-tools report-controls"><div><h2>'+esc(record.institutionName)+'</h2><p class="muted">'+esc(record.periodName)+' · Revisão oficial '+esc(record.revision)+'</p></div><div class="manager-actions"><label for="sharedClass">Turma</label><select class="field" id="sharedClass">'+entries.map(([k,c])=>'<option value="'+esc(k)+'" '+(k===id?"selected":"")+'>'+esc(c.name)+'</option>').join("")+'</select><button class="btn btn-light" data-view-share="print">Imprimir / Salvar PDF</button><button class="btn btn-light" data-view-share="refresh">Atualizar</button></div></div><section class="report-print-sheet shared-sheet"><div class="report-heading shared-heading"><img class="report-logo" src="logo-saberia.png" alt="SABERIA">'+(logo?'<img class="report-institution-logo" src="'+esc(logo)+'" alt="Logo institucional">':"")+'<div><h2>'+esc(record.institutionName)+'</h2><h3>Horário oficial — '+esc(cl.name)+'</h3><p>'+esc(record.periodName)+' · Revisão '+esc(record.revision)+'</p></div></div>'+scheduleGrid(record,cl)+'<p class="shared-note">Grade semanal oficial. Consulte a instituição para feriados, calendário e alterações pontuais por data.</p></section>';
}
