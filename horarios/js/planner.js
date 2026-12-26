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
export function dayKey(value){
 const n=normalize(value).replace(/[- ]?feira$/,"").trim();
 const aliases={seg:"segunda","2a":"segunda",ter:"terca","3a":"terca",qua:"quarta","4a":"quarta",qui:"quinta","5a":"quinta",sex:"sexta","6a":"sexta",sab:"sabado",dom:"domingo"};
 return aliases[n]||n;
}
export function dayAllowed(t,dayName){
 return !Array.isArray(t?.availableDays)||t.availableDays.some(d=>dayKey(d)===dayKey(dayName));
}
export function available(t,day,slot,s){
 if(!t||!s.slots[slot]||s.slots[slot].break||!s.days[day]||!dayAllowed(t,s.days[day]))return false;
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
// Períodos formam um bloco somente se forem consecutivos no calendário,
// sem intervalo, sem lacuna de horário e no mesmo turno.
export function adjacentSlots(s,a,b){
 const first=s.slots[a],second=s.slots[b];
 return b===a+1&&!!first&&!!second&&!first.break&&!second.break
   &&first.end===second.start&&slotShift(first)===slotShift(second);
}
// Política: 1 = 1; 2 = 2; 3 = 3; 4 = 2+2; 5 = 2+3; 6 = 3+3.
// A mesma decomposição se estende a cargas superiores: maximiza os
// blocos de 3 sem deixar resto 1 (exceto carga 1).
export function preferredBlocks(workload){
 const n=Number(workload);
 if(!Number.isInteger(n)||n<1)return [];
 if(n===1)return [1];
 const out=[];
 if(n%3===1){out.push(2,2);for(let i=0;i<(n-4)/3;i++)out.push(3);}
 else{if(n%3===2)out.push(2);for(let i=0;i<Math.floor(n/3);i++)out.push(3);}
 return out;
}
function countRuns(lengths){
 const counts=new Map();
 for(const n of lengths)if(n>0)counts.set(n,(counts.get(n)||0)+1);
 return counts;
}
function matchedLessons(counts,target){
 let n=0;
 for(const [size,count] of target)n+=Math.min(counts.get(size)||0,count)*size;
 return n;
}
function currentRunLengths(s,lessons){
 const groups=new Map(),byDemand=new Map();
 for(const l of lessons){
  const demand=lessonKey(l.classId,l.subjectId,l.teacherId);
  const key=JSON.stringify([demand,l.day]);
  if(!groups.has(key))groups.set(key,{demand,list:[]});
  groups.get(key).list.push(l.slot);
 }
 for(const {demand,list} of groups.values()){
  const lengths=byDemand.get(demand)||[];
  list.sort((a,b)=>a-b);let run=0,prev=-2;
  for(const slot of list){
   if(run&&!adjacentSlots(s,prev,slot)){lengths.push(run);run=0;}
   run++;prev=slot;
  }
  if(run)lengths.push(run);
  byDemand.set(demand,lengths);
 }
 return byDemand;
}
export function blockStats(s,lessons,rows=s.curriculum||[]){
 const targets=new Map(rows.map(r=>[lessonKey(r.classId,r.subjectId,r.teacherId),countRuns(preferredBlocks(r.workload))]));
 const byDemand=currentRunLengths(s,lessons);
 let pairs=0,triples=0,singleLessons=0,longRuns=0,longLessons=0,preferredMatched=0;
 for(const [key,lengths] of byDemand){
  preferredMatched+=matchedLessons(countRuns(lengths),targets.get(key)||new Map());
  for(const n of lengths){
   if(n===1)singleLessons++;
   else if(n===2)pairs++;
   else if(n===3)triples++;
   else {longRuns++;longLessons+=n;}
  }
 }
 return {pairs,triples,pairedLessons:pairs*2,tripledLessons:triples*3,singleLessons,longRuns,longLessons,preferredMatched};
}
const rngSeed=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
export async function generatePlan(s,{preserve=true,attempts=16,maxMs=2500,onProgress=()=>{},cancelled=()=>false}={}){
 if(!Array.isArray(s.curriculum))throw new Error("Defina e confirme a distribuição de aulas por turma antes de gerar.");
 const rows=s.curriculum;
 if(!rows.length)throw new Error("Cadastre ao menos uma distribuição de aulas.");
 const inputErrors=inspectCurriculum(s,rows);if(inputErrors.length)throw new Error(inputErrors.join("\n"));
 const fixed=preserve?structuredClone(s.lessons):[];
 const fixedErrors=hardIssues(s,fixed,rows,{requireCurriculum:true});
 if(fixedErrors.length)throw new Error("As aulas atuais têm inconsistências. Corrija-as ou escolha Regerar toda a grade.\n"+fixedErrors.slice(0,12).map(x=>x.message).join("\n"));
 const cells=[];for(let day=0;day<s.days.length;day++)for(let slot=0;slot<s.slots.length;slot++)if(!s.slots[slot].break)cells.push({day,slot,k:day*s.slots.length+slot});
 const teachers=new Map(s.teachers.map(t=>[t.id,t])),classes=new Map(s.classes.map(c=>[c.id,c]));
 const demands=rows.map(r=>({...r,workload:Number(r.workload),key:lessonKey(r.classId,r.subjectId,r.teacherId),target:countRuns(preferredBlocks(r.workload)),cells:cells.filter(p=>eligible(classes.get(r.classId),teachers.get(r.teacherId),p.day,p.slot,s))}));
 const total=demands.reduce((a,r)=>a+r.workload,0),fixedCounts=new Map();
 for(const l of fixed){const k=lessonKey(l.classId,l.subjectId,l.teacherId);fixedCounts.set(k,(fixedCounts.get(k)||0)+1);}
 const slotCount=s.slots.length;
 const preceding=s.slots.map((_,i)=>adjacentSlots(s,i-1,i)?i-1:-1);
 const following=s.slots.map((_,i)=>adjacentSlots(s,i,i+1)?i+1:-1);
 const prevKey=k=>preceding[k%slotCount]<0?-1:k-1;
 const nextKey=k=>following[k%slotCount]<0?-1:k+1;
 const now=()=>performance.now(),deadline=now()+maxMs;
 let best={lessons:fixed,score:Infinity,...blockStats(s,fixed)},usedAttempts=0;
 const run=(attempt,runDeadline)=>{
  const random=rngSeed((attempt+1)*81771+total);
  // Busca combinações de 2 e 3 aulas; intercalar tentativas unitárias
  // preserva a prioridade da cobertura quando os blocos disputam horários.
  const blockMode=attempt%4!==1;
  const lessons=structuredClone(fixed),tBusy=new Map(),cBusy=new Map(),tLoad=new Map(),dayCount=new Map(),classDay=new Map(),dBusy=new Map();
  const addBusy=(map,id,k)=>{if(!map.has(id))map.set(id,new Set());map.get(id).add(k);};
  const use=l=>{
   const k=l.day*slotCount+l.slot,dk=lessonKey(l.classId,l.subjectId,l.teacherId);
   addBusy(tBusy,l.teacherId,k);addBusy(cBusy,l.classId,k);addBusy(dBusy,dk,k);
   tLoad.set(l.teacherId,(tLoad.get(l.teacherId)||0)+1);
   const dd=JSON.stringify([dk,l.day]),cd=JSON.stringify([l.classId,l.day]);
   dayCount.set(dd,(dayCount.get(dd)||0)+1);classDay.set(cd,(classDay.get(cd)||0)+1);
  };
  fixed.forEach(use);
  const open=(d,p)=>!tBusy.get(d.teacherId)?.has(p.k)&&!cBusy.get(d.classId)?.has(p.k);
  const limits=new Map(s.teachers.map(t=>[t.id,teacherLimit(t)]));
  const jobs=demands.map(d=>({d,remaining:d.workload-(fixedCounts.get(d.key)||0),noise:random()}));
  const chain=(used,k,direction)=>{
   let n=0;for(let q=direction(k);q>=0&&used.has(q);q=direction(q))n++;
   return n;
  };
  // Comprimentos dos blocos já alocados (incluindo aulas preservadas).
  function liveCounts(used){
   const counts=new Map();
   for(const k of used){
    if(used.has(prevKey(k)))continue;
    const n=1+chain(used,k,nextKey);
    counts.set(n,(counts.get(n)||0)+1);
   }
   return counts;
  }
  function blockGain(used,first,last,n,counts,target,matchedBefore){
   const left=chain(used,first.k,prevKey),right=chain(used,last.k,nextKey);
   const merged=left+n+right,after=new Map(counts);
   const adjust=(size,change)=>{if(size>0)after.set(size,(after.get(size)||0)+change);};
   adjust(left,-1);adjust(right,-1);adjust(merged,1);
   const grouped=size=>size>1?size:0;
   const long=size=>size>3?size:0;
   return {matchGain:matchedLessons(after,target)-matchedBefore,
    groupGain:grouped(merged)-grouped(left)-grouped(right),
    longGain:long(merged)-long(left)-long(right)};
  }
  let score=0;
  while(!cancelled()&&now()<runDeadline){
   let chosen=null,options=[],rank=Infinity;
   for(const j of jobs){
    if(j.remaining<=0||(tLoad.get(j.d.teacherId)||0)>=limits.get(j.d.teacherId))continue;
    const opts=j.d.cells.filter(p=>open(j.d,p));if(!opts.length)continue;
    const weight=opts.length/j.remaining+(attempt?j.noise*.7:0);
    if(weight<rank){chosen=j;options=opts;rank=weight;}
   }
   if(!chosen)break;
   const d=chosen.d,used=dBusy.get(d.key)||new Set(),byKey=new Map(options.map(p=>[p.k,p]));
   const remainingCapacity=limits.get(d.teacherId)-(tLoad.get(d.teacherId)||0);
   const candidates=[],counts=liveCounts(used),matchedBefore=matchedLessons(counts,d.target);
   // Considera novas aulas avulsas e sequências de 2/3, inclusive ao
   // lado de aulas preservadas. Os limites são verificados antes de alocar.
   for(const p of options){
    const group=[p];
    const maxSize=blockMode?Math.min(3,chosen.remaining,remainingCapacity):1;
    for(let n=1;n<=maxSize;n++){
     if(n>1){const q=byKey.get(nextKey(group[group.length-1].k));if(!q)break;group.push(q);}
     candidates.push({cells:[...group],...blockGain(used,p,group[group.length-1],n,counts,d.target,matchedBefore)});
    }
   }
   // Em tentativas de blocos, primeiro respeita a composição prescrita.
   // Fallbacks de 2, 3 ou 1 continuam disponíveis quando o ideal não cabe.
   let pool=candidates;
   if(blockMode){
    const maxMatch=Math.max(...candidates.map(c=>c.matchGain));
    if(maxMatch>0){
     // Em algumas tentativas, permite os dois tamanhos desejados, para
     // experimentar 2+3 e 3+2 sem impor a ordem cronológica.
     pool=candidates.filter(c=>attempt%4===2?c.matchGain>0:c.matchGain===maxMatch);
    }
   }
   let selected=pool[0],cost=Infinity;
   for(const candidate of pool){
    const p=candidate.cells[0],size=candidate.cells.length;
    const sameDay=dayCount.get(JSON.stringify([d.key,p.day]))||0;
    const classOnDay=classDay.get(JSON.stringify([d.classId,p.day]))||0;
    const blockBonus=blockMode?candidate.matchGain*(attempt%4===2?8:22)/size+
       candidate.groupGain*4/size-candidate.longGain*7:0;
    const val=sameDay*8+classOnDay*.45+p.slot*.08-size*.5-blockBonus+
      (attempt?random()*2:p.day*.02);
    if(val<cost){cost=val;selected=candidate;}
   }
   for(const p of selected.cells){
    const l={id:crypto.randomUUID(),classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,day:p.day,slot:p.slot};
    lessons.push(l);use(l);chosen.remaining--;
   }
   score+=cost;
  }
  return {lessons,score,...blockStats(s,lessons)};
 };
 for(let attempt=0;attempt<attempts&&!cancelled()&&now()<deadline;attempt++){
  // Reserva parte do tempo para uma alternativa unitária caso a
  // preferência por blocos não encontre a carga completa.
  const remaining=deadline-now(),runDeadline=attempt===0&&attempts>1
   ?now()+remaining*.6:deadline;
  const result=run(attempt,runDeadline);usedAttempts++;
  const moreLessons=result.lessons.length>best.lessons.length;
  const sameLessons=result.lessons.length===best.lessons.length;
  // Primeiro completa a carga; depois maximiza a quantidade de aulas
  // em blocos exatamente da composição pedida, sem dupla contagem.
  const betterBlocks=result.preferredMatched>best.preferredMatched||
   (result.preferredMatched===best.preferredMatched&&(
    result.singleLessons<best.singleLessons||result.singleLessons===best.singleLessons&&(
     result.longLessons<best.longLessons||result.longLessons===best.longLessons&&result.score<best.score)));
  if(moreLessons||sameLessons&&betterBlocks)best=result;
  onProgress(best.lessons.length,total,usedAttempts);
  if(best.lessons.length===total&&best.preferredMatched===total)break;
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
  return {...d,cells:undefined,target:undefined,placed,missing,reason};
 }).filter(d=>d.missing>0);
 const errors=hardIssues(s,best.lessons,rows,{requireCurriculum:true});
 if(errors.length)throw new Error("A proposta não passou na verificação de segurança acadêmica: "+errors[0].message);
 return {lessons:best.lessons,total,allocated:best.lessons.length,pending,retained:fixed.length,attempts:usedAttempts,complete:best.lessons.length===total,pairs:best.pairs,triples:best.triples,pairedLessons:best.pairedLessons,tripledLessons:best.tripledLessons,singleLessons:best.singleLessons,longRuns:best.longRuns,longLessons:best.longLessons,preferredMatched:best.preferredMatched};
}
