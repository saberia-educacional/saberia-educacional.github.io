// V14: motor de ocorrências por data. Não grava a grade semanal.
import {dayKey,available,eligible,spaceRule,spaceSuitable,spacesOf,slotShift,shiftName} from "./planner.js?v=10";
import {slotsOverlap} from "./validation.js?v=10";
export const DAILY_LIMIT=500;
export const TYPES={substituir:"Substituição",cancelar:"Cancelamento",remanejar:"Remanejamento",repor:"Reposição",revogar:"Revogação"};
const WEEK=["domingo","segunda","terca","quarta","quinta","sexta","sabado"];
const LIMIT_ID=120;
export function localDate(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
export function validDate(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+"T12:00:00Z");return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value;
}
export const formatDate=d=>validDate(d)?d.split("-").reverse().join("/"):String(d||"");
export function dayFor(s,date){
 if(!validDate(date))return -1;
 const key=WEEK[new Date(date+"T12:00:00Z").getUTCDay()];
 return s.days.findIndex(d=>dayKey(d)===key);
}
export function dateAllowed(period,date){return validDate(date)&&(!period?.startDate||date>=period.startDate)&&(!period?.endDate||date<=period.endDate);}
export function dateDefault(period){const now=localDate();return period?.startDate&&now<period.startDate?period.startDate:period?.endDate&&now>period.endDate?period.endDate:now;}
const sourceKey=(date,id)=>JSON.stringify([date,id]);
const base=(s,date,id)=>s.lessons.find(l=>l.id===id&&l.day===dayFor(s,date));
const named=(items,id)=>items.find(x=>x.id===id)?.name||"";
const cleanId=(v,optional=false)=>{if(typeof v!=="string"||v.length>LIMIT_ID||(!optional&&!v))throw Error("Identificador inválido.");return v;};
function cleanReason(v){const r=String(v??"").trim();if(!r||r.length>160)throw Error("Informe um motivo público de 1 a 160 caracteres, sem dados sensíveis.");return r;}
function cleanName(v){const n=String(v??"").trim();if(!n||n.length>120)throw Error("Nome de cadastro ausente ou acima de 120 caracteres.");return n;}
export function activeEvents(events){
 const active=new Map();
 for(const e of events||[]){if(e.type==="revogar")active.delete(e.ref);else if(TYPES[e.type])active.set(e.id,e);}
 return [...active.values()];
}
export function effectiveSchedule(s,events,date){
 const day=dayFor(s,date);if(day<0)return [];
 const active=activeEvents(events),suppressed=new Map(active.filter(e=>e.sourceDate===date&&e.type!=="repor").map(e=>[e.sourceLessonId,e]));
 const list=s.lessons.filter(l=>l.day===day&&!suppressed.has(l.id)).map(l=>({...l,occurrenceId:l.id,date,change:"",teacherName:named(s.teachers,l.teacherId),spaceName:named(s.spaces,l.spaceId)}));
 for(const e of active){
  if(e.type==="cancelar"||e.targetDate!==date)continue;
  const original=base(s,e.sourceDate,e.sourceLessonId);if(!original)continue;
  list.push({...original,id:e.id,occurrenceId:e.id,date,day,slot:e.slot,teacherId:e.teacherId,teacherName:e.teacherName,spaceId:e.spaceId||null,spaceName:e.spaceName,change:e.type,eventId:e.id});
 }
 return list.sort((a,b)=>a.slot-b.slot||String(a.classId).localeCompare(String(b.classId)));
}
export function eventInfo(s,e){
 const l=base(s,e.sourceDate,e.sourceLessonId);
 if(!l)return null;
 return {lesson:l,className:named(s.classes,l.classId),subjectName:named(s.subjects,l.subjectId),originalTeacher:named(s.teachers,l.teacherId),originalSpace:named(s.spaces,l.spaceId),originalSlot:s.slots[l.slot],targetSlot:s.slots[e.slot]};
}
export function relevantEvent(s,e,mode,id){
 const i=eventInfo(s,e);if(!i)return false;
 if(!mode||!id)return true;
 return mode==="class"?i.lesson.classId===id:mode==="teacher"?i.lesson.teacherId===id||e.teacherId===id:mode==="space"?i.lesson.spaceId===id||e.spaceId===id:false;
}
export function dateEvents(s,events,date,mode,id){
 return activeEvents(events).filter(e=>(e.sourceDate===date||e.targetDate===date)&&relevantEvent(s,e,mode,id));
}
function checkDate(s,p,date){if(!dateAllowed(p,date))throw Error("Informe uma data válida dentro do período letivo.");if(dayFor(s,date)<0)throw Error("A data não corresponde a um dia letivo da grade oficial.");}
function assertFree(s,events,date,lesson){
 const time=s.slots[lesson.slot];if(!time||time.break)throw Error("Selecione um período de aula válido.");
 for(const other of effectiveSchedule(s,events,date)){
  if(other.occurrenceId===lesson.occurrenceId||!slotsOverlap(time,s.slots[other.slot]))continue;
  if(other.classId===lesson.classId)throw Error("Conflito: a turma já possui outra aula neste horário.");
  if(other.teacherId===lesson.teacherId)throw Error("Conflito: o professor já possui outra aula neste horário.");
  if(lesson.spaceId&&other.spaceId===lesson.spaceId)throw Error("Conflito: a sala ou laboratório já está reservado neste horário.");
 }
}
function validateResources(s,draft,date,slot,l,teacherId,spaceId){
 const off=s.slots[slot],day=dayFor(s,date);
 if(!off||off.break)throw Error("Selecione um período de aula válido.");
 const draftDay=draft.days.findIndex(x=>dayKey(x)===dayKey(s.days[day]));
 const draftSlot=draft.slots.findIndex(x=>!x.break&&x.start===off.start&&x.end===off.end);
 if(draftDay<0||draftSlot<0)throw Error("O calendário do rascunho diverge da publicação. Confira as configurações antes de alterar aulas.");
 const t=draft.teachers.find(x=>x.id===teacherId),c=draft.classes.find(x=>x.id===l.classId);
 if(!c||!t)throw Error("Professor ou turma não localizado nos cadastros do período.");
 if(!eligible(c,t,draftDay,draftSlot,draft))throw Error("Professor indisponível neste dia/turno/período ou turno incompatível com a turma.");
 const row=(draft.curriculum||[]).find(x=>x.classId===l.classId&&x.subjectId===l.subjectId)||{};
 let rule=spaceRule(draft,c,row);
 // Remanejamento pontual admite espaço alternativo, preservando tipo e capacidade.
 if(rule.mode==="specific"){
  const designated=spacesOf(draft).find(x=>x.id===rule.spaceId);
  if(!designated)throw Error("Espaço obrigatório não encontrado no cadastro.");
  rule={mode:designated.type==="Laboratório"?"lab":designated.type==="Sala de aula"?"room":"specific",spaceId:rule.spaceId};
 }
 const room=spacesOf(draft).find(r=>r.id===spaceId);
 if(!spaceId){if(rule.mode!=="none"||l.spaceId)throw Error("Esta aula exige uma sala ou laboratório.");}
 else{
  if(!room||!spaceSuitable(room,c,rule))throw Error("Espaço inativo, incompatível ou com capacidade insuficiente.");
  if(!available(room,draftDay,draftSlot,draft))throw Error("Sala ou laboratório indisponível neste dia/período.");
 }
 return {teacherName:cleanName(t.name),spaceName:room?cleanName(room.name):""};
}
export function prepareDailyEvent(s,draft,period,events,input,id,{publicPreview=false}={}){
 if(!Array.isArray(events)||events.length>=DAILY_LIMIT)throw Error("Limite de "+DAILY_LIMIT+" registros nesta revisão atingido. Consulte o gestor geral antes de registrar novas alterações.");
 if(period.status!=="aberto"||period.publicationStatus!=="publicado")throw Error("Somente um período aberto com horário oficial publicado pode receber alterações.");
 const eventId=cleanId(id),type=String(input.type),reason=cleanReason(input.reason);
 if(events.some(e=>e.id===eventId)||!Object.hasOwn(TYPES,type))throw Error("Operação inválida.");
 const active=activeEvents(events);
 if(type==="revogar"){
  const target=active.find(e=>e.id===input.ref);if(!target)throw Error("A alteração já foi revogada ou não existe.");
  if(target.type==="cancelar"&&active.some(e=>e.type==="repor"&&e.ref===target.id))throw Error("Revogue primeiro a reposição relacionada ao cancelamento.");
  const reversal={...target,id:eventId,type,reason,ref:target.id};
  // Restaurar a ocorrência pode trazer de volta um conflito com outra mudança.
  if(target.type!=="repor"){
   const l=base(s,target.sourceDate,target.sourceLessonId);if(!l)throw Error("Aula original não encontrada.");
   checkDate(s,period,target.sourceDate);
   assertFree(s,[...events,reversal],target.sourceDate,{...l,occurrenceId:l.id});
  }
  return reversal;
 }
 const sourceDate=String(input.sourceDate||""),sourceLessonId=cleanId(input.sourceLessonId);
 checkDate(s,period,sourceDate);
 const l=base(s,sourceDate,sourceLessonId);if(!l)throw Error("Aula original não localizada na data selecionada.");
 const original=active.find(e=>sourceKey(e.sourceDate,e.sourceLessonId)===sourceKey(sourceDate,sourceLessonId)&&e.type!=="repor");
 let ref="";
 if(type==="repor"){
  if(original?.type!=="cancelar")throw Error("A reposição exige uma aula cancelada nesta data.");
  if(active.some(e=>e.type==="repor"&&e.ref===original.id))throw Error("Já existe reposição ativa para esta aula.");
  ref=original.id;
 }else if(original)throw Error("Já existe uma alteração ativa para esta aula. Revogue-a antes de registrar outra.");
 const targetDate=type==="remanejar"||type==="repor"?String(input.targetDate||""):sourceDate;
 checkDate(s,period,targetDate);
 if(type==="repor"&&targetDate<sourceDate)throw Error("A reposição não pode ocorrer antes da aula cancelada.");
 const slot=type==="remanejar"||type==="repor"?(input.slot===""||input.slot===undefined?NaN:Number(input.slot)):l.slot;
 if(!Number.isInteger(slot)||!s.slots[slot]||s.slots[slot].break)throw Error("Selecione um período de aula válido.");
 const teacherId=type==="cancelar"?l.teacherId:cleanId(input.teacherId||l.teacherId);
 const spaceId=type==="cancelar"||type==="substituir"?(l.spaceId||""):cleanId(input.spaceId??l.spaceId??"",true);
 if(type==="substituir"&&teacherId===l.teacherId)throw Error("Escolha um professor substituto diferente do titular.");
 if(type==="remanejar"&&targetDate===sourceDate&&slot===l.slot&&spaceId===(l.spaceId||"")&&teacherId===l.teacherId)throw Error("Selecione uma alteração de data, período, professor ou espaço.");
 if(type==="repor"&&targetDate===sourceDate&&slot===l.slot)throw Error("A reposição deve ocorrer em outro período ou data.");
 const previewNames=()=>{
  const t=s.teachers.find(x=>x.id===teacherId),c=s.classes.find(x=>x.id===l.classId);
  const room=s.spaces.find(x=>x.id===spaceId);
  if(!t||!c)throw Error("Selecione um professor da grade oficial.");
  if(c.shift&&shiftName(c.shift)!==slotShift(s.slots[slot]))throw Error("Turno incompatível com a turma.");
  if((spaceId&&!room)||(!spaceId&&l.spaceId))throw Error("Selecione um espaço da grade oficial.");
  return {teacherName:cleanName(t.name),spaceName:room?cleanName(room.name):""};
 };
 const names=type==="cancelar"?{teacherName:cleanName(named(s.teachers,l.teacherId)),spaceName:l.spaceId?cleanName(named(s.spaces,l.spaceId)):""}:publicPreview?previewNames():validateResources(s,draft,targetDate,slot,l,teacherId,spaceId);
 const event={id:eventId,type,sourceDate,sourceLessonId,targetDate,slot,teacherId,teacherName:names.teacherName,spaceId,spaceName:names.spaceName,reason,ref};
 if(type!=="cancelar")assertFree(s,[...events,event],targetDate,{...l,slot,teacherId,spaceId,occurrenceId:eventId});
 return event;
}
