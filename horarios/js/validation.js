export function validate(s){const issues=[];const get=(arr,id)=>arr.find(x=>x.id===id);for(const l of s.lessons){const c=get(s.classes,l.classId),t=get(s.teachers,l.teacherId),sub=get(s.subjects,l.subjectId);if(!c||!t||!sub)issues.push({id:l.id,message:"Aula com cadastro relacionado ausente."});if(!s.days[l.day]||!s.slots[l.slot])issues.push({id:l.id,message:"Aula fora dos dias ou períodos configurados."});const same=s.lessons.filter(x=>x.id!==l.id&&x.day===l.day&&slotsOverlap(s.slots[x.slot],s.slots[l.slot]));if(same.some(x=>x.classId===l.classId))issues.push({id:l.id,message:`Conflito: ${c?.name||"Turma"} possui mais de uma aula simultânea.`});if(same.some(x=>x.teacherId===l.teacherId))issues.push({id:l.id,message:`Conflito: ${t?.name||"Professor"} está em duas turmas simultaneamente.`});if(s.slots[l.slot]?.break)issues.push({id:l.id,message:"Aula alocada durante intervalo."});}
for(const t of s.teachers){const count=s.lessons.filter(l=>l.teacherId===t.id).length;if(t.workload&&count>+t.workload)issues.push({id:null,message:`${t.name}: carga alocada (${count}) supera a cadastrada (${t.workload}).`})}
for(const c of s.classes)for(const sub of s.subjects){const count=s.lessons.filter(l=>l.classId===c.id&&l.subjectId===sub.id).length;if(sub.workload&&count!==+sub.workload)issues.push({id:null,message:`${c.name} — ${sub.name}: ${count}/${sub.workload} aulas previstas.`})}
return issues}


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
