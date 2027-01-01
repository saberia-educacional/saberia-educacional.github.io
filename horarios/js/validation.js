import { hardIssues, inspectCurriculum, lessonKey, shiftName, slotShift } from "./planner.js?v=23.2";
// Apenas enriquece mensagens produzidas pelo validador; não modifica
// o motor, as restrições ou os dados da grade.
const label=(rows,id,fallback)=>rows.find(x=>x.id===id)?.name||fallback+(id?" ("+id+")":"");
function lessonContext(s,l){
 const slot=s.slots[l.slot],day=s.days[l.day]||"Dia não localizado";
 const period=slot?(slot.name||"Período")+(slot.start&&slot.end?" ("+slot.start+"–"+slot.end+")":""):"Período não localizado";
 let result="Turma: "+label(s.classes,l.classId,"Turma não localizada")
   +" | Disciplina: "+label(s.subjects,l.subjectId,"Disciplina não localizada")
   +" | Professor: "+label(s.teachers,l.teacherId,"Professor não localizado")
   +" | "+day+" — "+period;
 if(l.spaceId)result+=" | Espaço: "+label(s.spaces||[],l.spaceId,"Espaço não localizado");
 return result;
}
function detailIssue(s,rows,issue,byId){
 const found=issue.id==null?(issue.message==="Identificador de aula duplicado ou ausente."?s.lessons.filter(l=>!l.id):[]):byId.get(issue.id)||[];
 if(!found.length)return issue;
 const details=found.map(l=>{
  let detail=lessonContext(s,l);
  if(issue.message.includes("aula não consta na distribuição curricular com este professor.")){
   const expected=[...new Set(rows.filter(r=>r.classId===l.classId&&r.subjectId===l.subjectId).map(r=>label(s.teachers,r.teacherId,"Professor não localizado")))];
   detail+=expected.length?" | Professor previsto na distribuição: "+expected.join(", "):" | Disciplina sem distribuição cadastrada nesta turma.";
  }
  if(issue.message.startsWith("Conflito:")&&issue.message.endsWith("possui aulas simultâneas.")){
   const peers=s.lessons.filter(other=>other!==l&&other.day===l.day&&slotsOverlap(s.slots[other.slot],s.slots[l.slot])
     &&(other.classId===l.classId||other.teacherId===l.teacherId||l.spaceId&&other.spaceId===l.spaceId));
   if(peers.length)detail+=" | Aula(s) simultânea(s) relacionada(s): "+peers.map(other=>lessonContext(s,other)).join(" ; ");
  }
  return detail;
 });
 return {...issue,message:issue.message+" — "+details.join(" ; ")};
}
export function validate(s){
 const explicit=Array.isArray(s.curriculum);
 const rows=explicit?s.curriculum:[];
 const byId=new Map();
 for(const l of s.lessons){if(l.id){if(!byId.has(l.id))byId.set(l.id,[]);byId.get(l.id).push(l);}}
 const issues=hardIssues(s,s.lessons,rows,{requireCurriculum:explicit}).map(issue=>detailIssue(s,rows,issue,byId));
 if(!explicit&&s.classes.length&&s.subjects.length)issues.push({id:null,message:"Defina a distribuição por turma em Geração automática para conferir as cargas previstas."});
 if(explicit){
   // Agrupamentos e combinações são exclusivos da geração automática.
   // A edição manual e publicação validam somente restrições acadêmicas e conflitos.
   for(const message of inspectCurriculum(s,rows))issues.push({id:null,message});
   const count=new Map();for(const l of s.lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);count.set(k,(count.get(k)||0)+1);}
   for(const r of rows){
     const n=count.get(lessonKey(r.classId,r.subjectId,r.teacherId))||0;
     if(n<Number(r.workload))issues.push({id:null,message:(s.classes.find(c=>c.id===r.classId)?.name||"Turma")+" — "+(s.subjects.find(c=>c.id===r.subjectId)?.name||"Disciplina")+": "+n+"/"+r.workload+" aulas previstas. | Professor previsto: "+label(s.teachers,r.teacherId,"Professor não localizado")});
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
