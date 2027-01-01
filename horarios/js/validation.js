import { hardIssues, inspectCurriculum, lessonKey, shiftName, slotShift } from "./planner.js?v=23.2";
export function validate(s){
 const explicit=Array.isArray(s.curriculum);
 const rows=explicit?s.curriculum:[];
 const issues=hardIssues(s,s.lessons,rows,{requireCurriculum:explicit});
 if(!explicit&&s.classes.length&&s.subjects.length)issues.push({id:null,message:"Defina a distribuição por turma em Geração automática para conferir as cargas previstas."});
 if(explicit){
   // Agrupamentos e combinações são exclusivos da geração automática.
   // A edição manual e publicação validam somente restrições acadêmicas e conflitos.
   for(const message of inspectCurriculum(s,rows))issues.push({id:null,message});
   const count=new Map();for(const l of s.lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);count.set(k,(count.get(k)||0)+1);}
   for(const r of rows){
     const n=count.get(lessonKey(r.classId,r.subjectId,r.teacherId))||0;
     if(n<Number(r.workload))issues.push({id:null,message:(s.classes.find(c=>c.id===r.classId)?.name||"Turma")+" — "+(s.subjects.find(c=>c.id===r.subjectId)?.name||"Disciplina")+": "+n+"/"+r.workload+" aulas previstas."});
   }
 }
 return issues;
}
export function minutes(value){
 if(typeof value!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return NaN;
 const [h,m]=value.split(":").map(Number);return h*60+m;
}
export function slotsOverlap(a,b){
 return !!a&&!!b&&minutes(a.start)<minutes(b.end)&&minutes(b.start)<minutes(a.end);
}
const normalizeDay=s=>String(s).trim().toLocaleLowerCase("pt-BR");
export function validateCalendar(days,slots){
 if(!days.length)throw new Error("Informe ao menos um dia letivo.");
 if(new Set(days.map(normalizeDay)).size!==days.length)throw new Error("Os dias letivos não podem estar duplicados.");
 if(!slots.length||!slots.some(s=>!s.break))throw new Error("Configure pelo menos um período de aula.");
 let previous=-1;
 for(const [i,slot] of slots.entries()){
   const name=String(slot.name||"").trim(),start=minutes(slot.start),end=minutes(slot.end);
   if(!name||!Number.isFinite(start)||!Number.isFinite(end))throw new Error("Preencha nome, início e término do período "+(i+1)+".");
   if(start>=end)throw new Error(name+": o término deve ser posterior ao início.");
   if(slot.shift && !shiftName(slot.shift))throw new Error(name+": selecione um turno válido.");
   if(start<previous)throw new Error(name+": os períodos estão fora de ordem ou sobrepostos.");
   previous=end;
 }
}
export function remapCalendar(state,days,slots,indices){
 return state.lessons.map(lesson=>{
   const oldDay=state.days[lesson.day];
   const day=oldDay===undefined?-1:days.findIndex(d=>normalizeDay(d)===normalizeDay(oldDay));
   const slot=indices.indexOf(lesson.slot);
   if(day<0)throw new Error("Não é possível remover ou renomear um dia com aulas. Realoque as aulas antes.");
   if(slot<0||slots[slot].break)throw new Error("Não é possível remover um período ocupado ou convertê-lo em intervalo. Realoque as aulas antes.");
   return {...lesson,day,slot};
 });
}
