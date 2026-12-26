import {validate,validateCalendar} from "./validation.js?v=10";
import {renderConsultation} from "./consultation.js?v=11";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function publicationProblems(s){
 const problems=[];
 try{
  validateCalendar(s.days,s.slots);
  if(!Array.isArray(s.curriculum)||!s.curriculum.length)problems.push("Cadastre a distribuição das disciplinas por turma em Geração automática.");
  if(!s.lessons.length)problems.push("A grade precisa ter aulas alocadas.");
  for(const issue of validate(s))problems.push(issue.message);
 }catch(e){problems.push("Dados inválidos: "+e.message);}
 return [...new Set(problems)];
}
function dateLabel(t){
 try{return t?.toDate().toLocaleString("pt-BR")||"—";}catch{return "—";}
}
export function renderPublication(s,inst,manager,p,connection,period,filters,changed){
 const ready=connection==="ready",live=ready&&p?.status==="publicado"&&p.data;
 const problems=manager?publicationProblems(s):[];
 const meta=live?`<div class="notice"><strong>Publicado • Revisão ${esc(p.revision)}</strong> — ${esc(p.period)} • ${esc(dateLabel(p.publishedAt))}${manager&&changed?"<br>Há um rascunho salvo posteriormente. A grade oficial permanece inalterada.":""}</div>`:
   !ready?`<div class="notice">${connection==="error"?"Não foi possível consultar a publicação. Verifique as permissões e a conexão.":connection==="loading"?"Consultando a versão oficial…":"Aguardando conexão com o servidor. A grade oficial não será exibida sem confirmação."}</div>`:
   p?.status==="retirado"?`<div class="notice">O horário oficial foi retirado. ${manager?"Última revisão: "+esc(p.revision)+".":""}</div>`:'<div class="notice">Nenhum horário oficial publicado para esta instituição.</div>';
 const controls=manager?`<div class="page-intro"><div><h2>Publicação institucional</h2><p>O rascunho e a versão oficial são independentes. A publicação disponibiliza a grade aos membros ativos da instituição.</p></div></div>
 <div class="toolbar"><label for="publicationPeriod">Período letivo</label><input id="publicationPeriod" type="text" maxlength="80" placeholder="Ex.: 2027.1" value="${esc(period)}"><button class="btn btn-primary" data-pub="publish" ${!ready||problems.length?"disabled":""}>${live?"Publicar nova revisão":p?.revision?"Republicar horário":"Publicar horário oficial"}</button>${live?'<button class="btn btn-danger" data-pub="withdraw">Retirar publicação</button>':""}<button class="btn btn-light" data-pub="refresh">Recarregar</button></div>
 ${problems.length?`<div class="notice"><strong>Publicação bloqueada: ${problems.length} pendência(s).</strong><ul>${problems.slice(0,12).map(x=>`<li>${esc(x)}</li>`).join("")}</ul>${problems.length>12?"Outras pendências podem ser consultadas no painel e na geração automática.":""}</div>`:'<div class="notice">Rascunho aprovado na verificação de conflitos e cargas previstas. Confira a grade antes de publicar.</div>'}`:
 '<div class="page-intro"><div><h2>Horários oficiais</h2><p>Consulte somente o horário publicado pela administração da instituição.</p></div><button class="btn btn-light" data-pub="refresh">Atualizar</button></div>';
 return `<div class="report-controls">${controls}${meta}</div>`+(live?renderConsultation(p.data,`${inst} — Horário oficial • ${p.period} • Rev. ${p.revision}`,filters,true):'');
}
