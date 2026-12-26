import {teacherLimit,lessonKey,slotShift,shiftName,spacesOf} from "./planner.js?v=10";
import {csvEncode} from "./import-teachers.js?v=10";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const name=(arr,id)=>arr.find(v=>v.id===id)?.name||"Não cadastrado";
const valColor=v=>/^#[0-9a-f]{6}$/i.test(v||"")?v:"#6285e8";
export function loadReport(s){
 const defined=Array.isArray(s.curriculum),rows=defined?s.curriculum:[];
 const counts=new Map(),actual=new Map();
 for(const l of s.lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);counts.set(k,(counts.get(k)||0)+1);actual.set(l.teacherId,(actual.get(l.teacherId)||0)+1);}
 return s.teachers.map(t=>{
  const assignments=rows.filter(r=>r.teacherId===t.id),planned=assignments.reduce((n,r)=>n+Number(r.workload||0),0);
  let pending=0,matched=0;
  for(const r of assignments){const count=counts.get(lessonKey(r.classId,r.subjectId,r.teacherId))||0,expected=Number(r.workload)||0;pending+=Math.max(0,expected-count);matched+=Math.min(count,expected);}
  const allocated=actual.get(t.id)||0,limit=teacherLimit(t);
  return {id:t.id,name:t.name,planned:defined?planned:null,allocated,pending:defined?pending:null,extra:defined?allocated-matched:null,limit:Number.isFinite(limit)?limit:null,excess:Number.isFinite(limit)?Math.max(0,allocated-limit):null};
 });
}
export function reportCSV(s){
 const rows=loadReport(s);
 return csvEncode([["Professor","Previstas","Alocadas","Pendentes","Fora da previsão/excedentes","Limite semanal","Excesso sobre limite"],...rows.map(r=>[r.name,r.planned??"",r.allocated,r.pending??"",r.extra??"",r.limit??"",r.excess??""])]);
}
function cell(l,s,mode){
 const sub=s.subjects.find(x=>x.id===l.subjectId),color=valColor(sub?.color);
 return `<div class="lesson report-lesson" style="--lesson-color:${color};--lesson-bg:${color}"><strong>${esc(sub?.name||"Disciplina")}</strong><small>${esc(mode==="teacher"?name(s.classes,l.classId):name(s.teachers,l.teacherId))}</small>${mode==="teacher"?"":mode==="general"?"":`<small>${esc(name(s.classes,l.classId))}</small>`}${l.spaceId&&mode!=="space"?`<small>${esc(name(spacesOf(s),l.spaceId))}</small>`:""}</div>`;
}
const opts=(items,id)=>items.map(x=>`<option value="${esc(x.id)}" ${x.id===id?"selected":""}>${esc(x.name)}</option>`).join("");
export function heading(inst,title,context,logo="",extraClass=""){
 const safe=typeof logo==="string"&&logo.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)?logo:"";
 return `<div class="report-heading ${esc(extraClass)}"><img src="logo-saberia.png" alt="SABERIA" class="report-logo">${safe?`<img src="${esc(safe)}" alt="Logo institucional" class="report-institution-logo">`:""}<div><h2>${esc(inst)}</h2><h3>${esc(title)}</h3><p>${esc(context||"")}</p></div></div>`;
}
export function grid(s,lessons,mode){
 const map=new Map();for(const l of lessons){const k=l.day+":"+l.slot;if(!map.has(k))map.set(k,[]);map.get(k).push(l);}
 return `<div class="schedule-card report-card-scroll"><table class="schedule-grid report-grid-table"><thead><tr><th>PERÍODO</th>${s.days.map(d=>`<th>${esc(d.toUpperCase())}</th>`).join("")}</tr></thead><tbody>${s.slots.map((slot,i)=>slot.break?`<tr><td class="time-cell">${esc(slot.start)}<br>INTERVALO<br>${esc(slot.end)}</td><td colspan="${s.days.length}" class="report-interval">${esc(slot.name)}</td></tr>`:`<tr><td class="time-cell">${esc(slot.start)}<br>—<br>${esc(slot.end)}</td>${s.days.map((_,day)=>`<td>${(map.get(day+":"+i)||[]).map(l=>cell(l,s,mode)).join("")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function general(s,inst,day,shift,logo){
 const cs=s.classes.filter(c=>!shift||shiftName(c.shift)===shift);
 if(!cs.length)return '<div class="notice">Não há turmas neste filtro.</div>';
 const days=s.days.map((d,i)=>({d,i})).filter(x=>day===""||String(x.i)===day),groups=[];
 for(let i=0;i<cs.length;i+=5)groups.push(cs.slice(i,i+5));
 const index=new Map();for(const l of s.lessons){const k=JSON.stringify([l.classId,l.day,l.slot]);if(!index.has(k))index.set(k,[]);index.get(k).push(l);}
 return days.flatMap(({d,i:dayIndex})=>groups.map((group,k)=>{
 const slots=s.slots.map((slot,i)=>({slot,i})).filter(({slot})=>!shift||slotShift(slot)===shift);
 return `<section class="report-print-sheet">${heading(inst,"Horário geral — "+d, (shift||"Todos os turnos")+(groups.length>1?" • Grupo "+(k+1)+" de "+groups.length:""),logo)}<div class="schedule-card report-card-scroll"><table class="schedule-grid report-grid-table consolidated-grid"><thead><tr><th>PERÍODO</th>${group.map(c=>`<th>${esc(c.name)}</th>`).join("")}</tr></thead><tbody>${slots.map(({slot,i})=>slot.break?`<tr><td class="time-cell">${esc(slot.start)}–${esc(slot.end)}</td><td colspan="${group.length}" class="report-interval">${esc(slot.name)}</td></tr>`:`<tr><td class="time-cell">${esc(slot.start)}<br>—<br>${esc(slot.end)}</td>${group.map(c=>`<td>${(index.get(JSON.stringify([c.id,dayIndex,i]))||[]).map(l=>cell(l,s,"general")).join("")}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>`;
 })).join("");
}
function loadTable(s,inst,logo){
 const rows=loadReport(s);const n=x=>x===null?"—":x;
 const totals={planned:0,allocated:0,pending:0,extra:0};for(const r of rows)for(const k of Object.keys(totals))totals[k]+=r[k]||0;
 const defined=Array.isArray(s.curriculum);
 return `<section class="report-print-sheet">${heading(inst,"Relatório de carga docente","Carga semanal em número de aulas",logo)}${!defined?'<div class="notice">A distribuição curricular ainda não está definida; a carga prevista e pendente não podem ser calculadas.</div>':""}<div class="planning-scroll report-table"><table class="data-table"><thead><tr><th>Professor</th><th>Previstas</th><th>Alocadas</th><th>Pendentes</th><th>Fora da previsão</th><th>Limite</th><th>Excesso do limite</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${n(r.planned)}</td><td>${r.allocated}</td><td class="${r.pending>0?"load-warning":""}">${n(r.pending)}</td><td class="${r.extra>0?"load-warning":""}">${n(r.extra)}</td><td>${n(r.limit)}</td><td class="${r.excess>0?"load-warning":""}">${n(r.excess)}</td></tr>`).join("")||'<tr><td colspan="7">Nenhum professor cadastrado.</td></tr>'}</tbody><tfoot><tr><th>Total</th><td>${defined?totals.planned:"—"}</td><td>${totals.allocated}</td><td>${defined?totals.pending:"—"}</td><td>${defined?totals.extra:"—"}</td><td>—</td><td>—</td></tr></tfoot></table></div><p class="planning-note">Pendentes: aulas faltantes na distribuição por turma e disciplina. Fora da previsão: aulas sem distribuição correspondente ou acima da carga prevista. O limite docente é independente da carga curricular. “—” indica dado não definido.</p></section>`;
}
export function renderConsultation(s,inst,filters={},official=false,logo=""){
 const modes=official?["class","teacher","space","general"]:["class","teacher","space","general","load"];
 const mode=modes.includes(filters.mode)?filters.mode:"class";
 const list=mode==="class"?s.classes:mode==="teacher"?s.teachers:mode==="space"?spacesOf(s):[];
 const selected=mode==="class"?filters.classId:mode==="teacher"?filters.teacherId:filters.spaceId;
 const id=list.some(x=>x.id===selected)?selected:list[0]?.id;
 let out="";
 if(["class","teacher","space"].includes(mode)){
  out=id?`<section class="report-print-sheet">${heading(inst,mode==="class"?"Horário por turma":mode==="teacher"?"Horário por professor":"Ocupação do espaço",name(list,id),logo)}${grid(s,s.lessons.filter(l=>mode==="class"?l.classId===id:mode==="teacher"?l.teacherId===id:l.spaceId===id),mode)}</section>`:'<div class="notice">Nenhum registro cadastrado para consulta.</div>';
 }else if(mode==="general")out=general(s,inst,filters.day||"",filters.shift||"",logo);
 else out=loadTable(s,inst,logo);
 return `<div class="page-intro report-controls"><div><h2>${official?"Consultar grade oficial":"Consultas e relatórios"}</h2><p>${official?"Versão oficial vigente, somente para consulta e impressão.":"Consulte o rascunho salvo e prepare as visualizações para impressão ou PDF."}</p></div></div><div class="toolbar report-controls"><label for="consultMode">Visualização</label><select id="consultMode"><option value="class" ${mode==="class"?"selected":""}>Por turma</option><option value="teacher" ${mode==="teacher"?"selected":""}>Por professor</option><option value="space" ${mode==="space"?"selected":""}>Por sala ou laboratório</option><option value="general" ${mode==="general"?"selected":""}>Geral da instituição</option>${official?"":`<option value="load" ${mode==="load"?"selected":""}>Carga docente</option>`}</select>
 ${["class","teacher","space"].includes(mode)?`<label for="consultId">${mode==="class"?"Turma":mode==="teacher"?"Professor":"Espaço"}</label><select id="consultId">${opts(list,id)}</select>`:""}
 ${mode==="general"?`<label for="consultDay">Dia</label><select id="consultDay"><option value="">Todos os dias</option>${s.days.map((d,i)=>`<option value="${i}" ${filters.day===String(i)?"selected":""}>${esc(d)}</option>`).join("")}</select><label for="consultShift">Turno</label><select id="consultShift"><option value="">Todos</option>${["Matutino","Vespertino","Noturno"].map(x=>`<option value="${x}" ${filters.shift===x?"selected":""}>${x}</option>`).join("")}</select>`:""}
 <button class="btn btn-primary" data-report="print">Imprimir / Salvar PDF</button>${mode==="load"?'<button class="btn btn-light" data-report="csv">Exportar carga CSV</button>':""}</div><div class="consultation-output">${out}</div>`;
}
