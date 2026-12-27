// V20 — versão otimista do rascunho e auditoria de conteúdo sem dados pessoais.
// Antes da V20, a versão é o timestamp de atualização; depois, o ID único
// do evento gravado atomicamente com a alteração.
export const AUDIT_LIMIT=30;
export const AUDIT_KINDS=Object.freeze({
 cadastro:"Cadastros",disponibilidade:"Disponibilidade",distribuicao:"Distribuição curricular",
 grade:"Grade de aulas",configuracao:"Configuração de dias/horários",espacos:"Salas e laboratórios",
 geracao:"Geração/otimização de horários",importacao:"Importação de professores",
 restauracao:"Restauração de backup",demonstracao:"Dados de demonstração",
 limpeza:"Limpeza do rascunho",alteracao:"Alteração do rascunho"
});
export function draftVersion(data){
 if(!data)return null;
 if(typeof data.activityId==="string"&&/^a_[a-f0-9-]{36}$/.test(data.activityId))return {activityId:data.activityId};
 const t=data.updatedAt;
 return Number.isInteger(t?.seconds)&&Number.isInteger(t?.nanoseconds)?{seconds:t.seconds,nanoseconds:t.nanoseconds}:null;
}
export function sameDraftVersion(data,expected){
 const actual=draftVersion(data);
 if(!actual||!expected)return false;
 return actual.activityId?actual.activityId===expected.activityId:
  !expected.activityId&&actual.seconds===expected.seconds&&actual.nanoseconds===expected.nanoseconds;
}
export function auditKind(view,message=""){
 if(message.startsWith("Backup restaurado"))return "restauracao";
 if(message.startsWith("Rascunho do período limpo"))return "limpeza";
 if(message.startsWith("Demonstração adicionada"))return "demonstracao";
 if(message.startsWith("Disponibilidade salva"))return "disponibilidade";
 if(message.startsWith("Distribuição")||message.startsWith("Distribuições"))return "distribuicao";
 return ({teachers:"cadastro",classes:"cadastro",subjects:"cadastro",spaces:"espacos",schedule:"grade",
 settings:"configuracao",planning:"geracao",teacherImport:"importacao"})[view]||"alteracao";
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function formatStamp(t){
 if(!Number.isFinite(t?.seconds))return "—";
 const date=new Date(t.seconds*1000+Math.floor((t.nanoseconds||0)/1e6));
 return Number.isFinite(date.getTime())?date.toLocaleString("pt-BR"):"—";
}
export function renderReports({canEdit,maintenanceOpen=false,auditOpen=false,auditStatus="idle",rows=[],uid=""}){
 const maintenance=canEdit?'<section class="panel v20-secondary"><div class="panel-head"><h3>Manutenção do rascunho</h3><button class="btn btn-light btn-small" data-maintenance="toggle" aria-expanded="'+maintenanceOpen+'">'+(maintenanceOpen?"Fechar":"Abrir opções")+'</button></div>'+(maintenanceOpen?'<p class="muted">Estas operações afetam somente o rascunho do período selecionado. Baixe um backup antes de substituir ou limpar dados.</p><div class="report-grid"><div class="report-card"><h3>Restaurar backup</h3><input type="file" id="importFile" aria-label="Arquivo de backup JSON" accept=".json,application/json" class="field"><button class="btn btn-light" id="importBtn" style="margin-top:9px">Importar arquivo</button></div><div class="report-card"><h3>Dados de demonstração</h3><button class="btn btn-light" data-action="seed">Carregar demonstração</button></div><div class="report-card"><h3>Limpar rascunho</h3><button class="btn btn-danger" data-action="clear">Limpar dados</button></div></div>':"")+'</section>':"";
 let auditContent="";
 if(auditOpen){
  const label=auditStatus==="loading"?"Consultando o servidor…":auditStatus==="error"?"Não foi possível consultar a auditoria. Verifique a conexão e as regras do Firebase.":auditStatus==="ready"?"Últimas "+AUDIT_LIMIT+" alterações do rascunho, a partir da V20.":"";
  auditContent='<p class="muted">'+esc(label)+'</p><div class="toolbar"><button class="btn btn-light btn-small" data-audit="refresh" '+(auditStatus==="loading"?"disabled":"")+'>Atualizar registros</button><button class="btn btn-light btn-small" data-view="history">Histórico de publicações</button><button class="btn btn-light btn-small" data-view="daily">Alterações pontuais</button></div>';
  if(auditStatus==="ready")auditContent+=rows.length?'<div class="table-card v20-audit-table"><table class="data-table"><thead><tr><th>Data e hora</th><th>Operação informada</th><th>Conta responsável (UID)</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(formatStamp(r.createdAt))+'</td><td>'+esc(AUDIT_KINDS[r.kind]||"Alteração")+'</td><td>'+esc(r.actorUid===uid?"Você · "+uid:r.actorUid)+'</td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Ainda não há alterações do rascunho registradas pela V20 neste período.</p>';
 }
 return '<div class="panel-head"><div><h2>Relatórios e dados</h2><p class="muted">Consulte, exporte e proteja os dados do período selecionado.</p></div></div><div class="report-grid"><div class="report-card"><h3>Horários e relatórios</h3><p>Consulte por turma, professor, espaço e carga semanal. Imprima ou exporte em PDF.</p><div class="toolbar"><button class="btn btn-primary" data-view="consultation">Abrir consultas</button><button class="btn btn-light" data-action="csv">Exportar CSV</button></div></div><div class="report-card"><h3>Backup JSON</h3><p>Baixe os dados do rascunho salvo neste período.</p><button class="btn btn-light" data-action="export">Baixar backup</button></div></div>'+maintenance+'<section class="panel v20-secondary"><div class="panel-head"><h3>Auditoria do rascunho</h3><button class="btn btn-light btn-small" data-audit="toggle" aria-expanded="'+auditOpen+'">'+(auditOpen?"Fechar":"Ver registros")+'</button></div><p class="muted">Registros das alterações salvas, com conta e hora do servidor. As revisões oficiais e as alterações pontuais mantêm seus históricos próprios.</p>'+auditContent+'</section>';
}
