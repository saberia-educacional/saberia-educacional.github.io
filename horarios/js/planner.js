// Planejamento institucional: motor puro, sem acesso ao Firebase.
// As únicas alterações persistentes são feitas por commit() no app.js.
export const SHIFT_LABELS=["Matutino","Vespertino","Noturno"];
const normalize=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function shiftName(v){
 const n=normalize(v);if(["matutino","manha","m"].includes(n))return "Matutino";
 if(["vespertino","tarde","v"].includes(n))return "Vespertino";
 if(["noturno","noite","n"].includes(n))return "Noturno";return "";
}
export function slotShift(s){
 if(!s)return "";const explicit=shiftName(s.shift);if(explicit)return explicit;
 const h=Number(String(s.start||"").split(":")[0]);
 return Number.isFinite(h)?(h<12?"Matutino":h<18?"Vespertino":"Noturno"):"";
}
export function teacherShifts(t){
 const raw=String(t?.shifts??"").trim();if(!raw||["todos","todas","livre","qualquer","integral"].includes(normalize(raw)))return {allowed:SHIFT_LABELS,invalid:[]};
 const tokens=raw.split(/[,;\/\n]+/).map(x=>x.trim()).filter(Boolean);
 return {allowed:[...new Set(tokens.map(shiftName).filter(Boolean))],invalid:tokens.filter(x=>!shiftName(x))};
}
export const lessonKey=(c,s,t)=>JSON.stringify([c,s,t]);
export function teacherLimit(t){
 if(t?.workload===""||t?.workload===null||t?.workload===undefined)return Infinity;
 const n=Number(t.workload);return Number.isInteger(n)&&n>=0?n:NaN;
}
export function available(t,day,slot,s){
 if(!t||!s.slots[slot]||s.slots[slot].break||!s.days[day])return false;
 const shifts=teacherShifts(t);if(shifts.invalid.length||!shifts.allowed.includes(slotShift(s.slots[slot])))return false;
 return !(Array.isArray(t.unavailable)&&t.unavailable.some(x=>x.day===day&&x.slot===slot));
}
export function eligible(c,t,day,slot,s){
 const shift=shiftName(c?.shift);
 return !!c&&(!String(c.shift||"").trim()||!!shift&&shift===slotShift(s.slots[slot]))&&available(t,day,slot,s);
}
// Uma linha única de disciplina por turma, com professor específico (não inferido).
export function legacyCurriculum(s){
 return s.classes.flatMap(c=>s.subjects.filter(sub=>Number(sub.workload)>0).map(sub=>({
  classId:c.id,subjectId:sub.id,teacherId:sub.teacherId||"",workload:Number(sub.workload)
 })));
}
export function effectiveCurriculum(s){return Array.isArray(s.curriculum)?s.curriculum:legacyCurriculum(s)}
export function inspectCurriculum(s,rows=effectiveCurriculum(s)){
 const errors=[],seen=new Set();
 for(const r of rows){
  const c=s.classes.find(x=>x.id===r.classId),sub=s.subjects.find(x=>x.id===r.subjectId),t=s.teachers.find(x=>x.id===r.teacherId);
  const label=(c?.name||"Turma ausente")+" — "+(sub?.name||"Disciplina ausente");
  if(!c||!sub||!t)errors.push(label+": selecione turma, disciplina e professor existentes.");
  const n=Number(r.workload);if(!Number.isInteger(n)||n<=0||n>100)errors.push(label+": informe um número inteiro de 1 a 100 aulas semanais.");
  const key=JSON.stringify([r.classId,r.subjectId]);if(seen.has(key))errors.push(label+": distribuição duplicada.");seen.add(key);
  if(c&&String(c.shift||"").trim()&&!shiftName(c.shift))errors.push(label+": turno da turma inválido.");
  if(t){
   const sh=teacherShifts(t);if(sh.invalid.length)errors.push(t.name+": turnos não reconhecidos ("+sh.invalid.join(", ")+"). Edite o cadastro.");
   if(Number.isNaN(teacherLimit(t)))errors.push(t.name+": carga semanal inválida.");
  }
 }
 return [...new Set(errors)];
}
function overlaps(a,b){return a.start<b.end&&b.start<a.end;}
export function hardIssues(s,lessons=s.lessons,rows=effectiveCurriculum(s),{requireCurriculum=false}={}){
 const errors=[],teacherUse=new Map(),classUse=new Map(),counts=new Map(),byDemand=new Map(rows.map(r=>[lessonKey(r.classId,r.subjectId,r.teacherId),r]));
 const teachers=new Map(s.teachers.map(t=>[t.id,t])),classes=new Map(s.classes.map(c=>[c.id,c])),subjects=new Set(s.subjects.map(x=>x.id)),ids=new Set();
 const push=(l,m)=>errors.push({id:l?.id??null,message:m});
 for(const l of lessons){
  const c=classes.get(l.classId),t=teachers.get(l.teacherId),time=s.slots[l.slot],key=lessonKey(l.classId,l.subjectId,l.teacherId);
  if(!l.id||ids.has(l.id))push(l,"Identificador de aula duplicado ou ausente.");ids.add(l.id);
  if(!c||!t||!subjects.has(l.subjectId)){push(l,"Aula com cadastro relacionado ausente.");continue;}
  if(!Number.isInteger(l.day)||!Number.isInteger(l.slot)||!s.days[l.day]||!time||time.break){push(l,"Aula fora dos períodos letivos.");continue;}
  if(requireCurriculum&&!byDemand.has(key))push(l,c.name+": aula não consta na distribuição curricular com este professor.");
  if(requireCurriculum&&!eligible(c,t,l.day,l.slot,s))push(l,c.name+" — "+t.name+": turno ou disponibilidade incompatível.");
  const check=(map,id,label)=>{
   const k=JSON.stringify([id,l.day]);const list=map.get(k)||[];
   if(list.some(x=>overlaps(s.slots[x.slot],time)))push(l,"Conflito: "+label+" possui aulas simultâneas.");
   list.push(l);map.set(k,list);
  };
  check(classUse,l.classId,c.name);check(teacherUse,l.teacherId,t.name);
  counts.set(key,(counts.get(key)||0)+1);
 }
 for(const t of s.teachers){
  const n=lessons.filter(l=>l.teacherId===t.id).length,limit=teacherLimit(t);
  if(Number.isFinite(limit)&&n>limit)push(null,t.name+": carga alocada ("+n+") supera a cadastrada ("+limit+").");
 }
 if(requireCurriculum)for(const [key,r] of byDemand){if((counts.get(key)||0)>Number(r.workload))push(null,"Carga acima do previsto: "+(classes.get(r.classId)?.name||"Turma")+" — "+(s.subjects.find(x=>x.id===r.subjectId)?.name||"Disciplina")+".");}
 return errors;
}
const rngSeed=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
export async function generatePlan(s,{preserve=true,attempts=14,maxMs=1800,onProgress=()=>{},cancelled=()=>false}={}){
 if(!Array.isArray(s.curriculum))throw new Error("Defina e confirme a distribuição de aulas por turma antes de gerar.");
 const rows=s.curriculum;
 if(!rows.length)throw new Error("Cadastre ao menos uma distribuição de aulas.");
 const inputErrors=inspectCurriculum(s,rows);if(inputErrors.length)throw new Error(inputErrors.join("\n"));
 const fixed=preserve?structuredClone(s.lessons):[];
 const fixedErrors=hardIssues(s,fixed,rows,{requireCurriculum:true});
 if(fixedErrors.length)throw new Error("As aulas atuais têm inconsistências. Corrija-as ou escolha Regerar toda a grade.\n"+fixedErrors.slice(0,12).map(x=>x.message).join("\n"));
 const cells=[];for(let day=0;day<s.days.length;day++)for(let slot=0;slot<s.slots.length;slot++)if(!s.slots[slot].break)cells.push({day,slot,k:day*s.slots.length+slot});
 const teachers=new Map(s.teachers.map(t=>[t.id,t])),classes=new Map(s.classes.map(c=>[c.id,c]));
 const demands=rows.map(r=>({...r,workload:Number(r.workload),key:lessonKey(r.classId,r.subjectId,r.teacherId),cells:cells.filter(p=>eligible(classes.get(r.classId),teachers.get(r.teacherId),p.day,p.slot,s))}));
 const total=demands.reduce((a,r)=>a+r.workload,0),fixedCounts=new Map();
 for(const l of fixed){const k=lessonKey(l.classId,l.subjectId,l.teacherId);fixedCounts.set(k,(fixedCounts.get(k)||0)+1);}
 const now=()=>performance.now(),deadline=now()+maxMs;
 let best={lessons:fixed,score:Infinity},usedAttempts=0;
 const run=(attempt)=>{
  const random=rngSeed((attempt+1)*81771+total);
  const lessons=structuredClone(fixed),tBusy=new Map(),cBusy=new Map(),tLoad=new Map(),dCounts=new Map(fixedCounts),dayCount=new Map(),classDay=new Map();
  const addBusy=(map,id,k)=>{if(!map.has(id))map.set(id,new Set());map.get(id).add(k);};
  const use=(l)=>{
   const k=l.day*s.slots.length+l.slot,dk=lessonKey(l.classId,l.subjectId,l.teacherId);
   addBusy(tBusy,l.teacherId,k);addBusy(cBusy,l.classId,k);tLoad.set(l.teacherId,(tLoad.get(l.teacherId)||0)+1);
   const dd=JSON.stringify([dk,l.day]),cd=JSON.stringify([l.classId,l.day]);
   dayCount.set(dd,(dayCount.get(dd)||0)+1);classDay.set(cd,(classDay.get(cd)||0)+1);
  };
  fixed.forEach(use);
  const open=(d,p)=>!tBusy.get(d.teacherId)?.has(p.k)&&!cBusy.get(d.classId)?.has(p.k);
  const limits=new Map(s.teachers.map(t=>[t.id,teacherLimit(t)]));
  const jobs=demands.map(d=>({d,remaining:d.workload-(dCounts.get(d.key)||0),noise:random()}));
  // Cada rodada prioriza as distribuições com menos alternativas por aula restante.
  let score=0;
  while(!cancelled()&&now()<deadline){
   let chosen=null,options=[],rank=Infinity;
   for(const j of jobs){
    if(j.remaining<=0||(tLoad.get(j.d.teacherId)||0)>=limits.get(j.d.teacherId))continue;
    const opts=j.d.cells.filter(p=>open(j.d,p));if(!opts.length)continue;
    const weight=opts.length/j.remaining+(attempt?j.noise*.7:0);
    if(weight<rank){chosen=j;options=opts;rank=weight;}
   }
   if(!chosen)break;
   const d=chosen.d;
   let selected=options[0],cost=Infinity;
   for(const p of options){
    const sameDay=dayCount.get(JSON.stringify([d.key,p.day]))||0;
    const classOnDay=classDay.get(JSON.stringify([d.classId,p.day]))||0;
    const val=sameDay*8+classOnDay*.45+p.slot*.08+(attempt?random()*2:p.day*.02);
    if(val<cost){cost=val;selected=p;}
   }
   const l={id:crypto.randomUUID(),classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,day:selected.day,slot:selected.slot};
   lessons.push(l);use(l);chosen.remaining--;score+=cost;
  }
  return {lessons,score};
 };
 for(let attempt=0;attempt<attempts&&!cancelled()&&now()<deadline;attempt++){
  const result=run(attempt);usedAttempts++;
  if(result.lessons.length>best.lessons.length||result.lessons.length===best.lessons.length&&result.score<best.score)best=result;
  onProgress(best.lessons.length,total,usedAttempts);
  if(best.lessons.length===total)break;
  await new Promise(r=>setTimeout(r,0));
 }
 if(cancelled())return null;
 const actual=new Map(),teacherCounts=new Map();
 for(const l of best.lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);actual.set(k,(actual.get(k)||0)+1);teacherCounts.set(l.teacherId,(teacherCounts.get(l.teacherId)||0)+1);}
 const pending=demands.map(d=>{
  const placed=actual.get(d.key)||0,missing=d.workload-placed;
  let reason="Horários restantes disputados pela turma ou pelo professor. Revise a disponibilidade ou tente novamente.";
  if(!d.cells.length)reason="Nenhum período compatível com o turno e a disponibilidade docente.";
  else if((teacherCounts.get(d.teacherId)||0)>=teacherLimit(teachers.get(d.teacherId)))reason="Limite de carga semanal do professor atingido.";
  else if(d.cells.length<d.workload)reason="Quantidade de períodos compatíveis inferior à carga prevista.";
  return {...d,cells:undefined,placed,missing,reason};
 }).filter(d=>d.missing>0);
 const errors=hardIssues(s,best.lessons,rows,{requireCurriculum:true});
 if(errors.length)throw new Error("A proposta não passou na verificação de segurança acadêmica: "+errors[0].message);
 return {lessons:best.lessons,total,allocated:best.lessons.length,pending,retained:fixed.length,attempts:usedAttempts,complete:best.lessons.length===total};
}
