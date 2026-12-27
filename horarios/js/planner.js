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
// Recursos físicos opcionais por instituição. Os dados antigos não exigem
// espaços até o gestor ativar a regra geral ou configurar um vínculo.
export const SPACE_TYPES=["Sala de aula","Laboratório","Auditório","Outro"];
export const SPACE_MODES=["inherit","none","any","room","lab","specific"];
export const spacesOf=s=>Array.isArray(s.spaces)?s.spaces:[];
export function spaceRule(s,c,r={}){
 const mode=r?.spaceMode||"inherit";
 if(mode==="specific")return {mode,spaceId:r.spaceId||""};
 if(mode==="room"||mode==="lab"||mode==="any")return {mode};
 if(mode==="none")return {mode:"none"};
 if(mode!=="inherit")return {mode:"invalid"};
 if(c?.homeSpaceId)return {mode:"specific",spaceId:c.homeSpaceId,base:true};
 return {mode:s.requireSpaces===true?"room":"none"};
}
export function spaceRuleLabel(s,c,r={}){
 const rule=spaceRule(s,c,r);
 if(rule.mode==="specific")return (rule.base?"Sala base: ":"")+ (spacesOf(s).find(x=>x.id===rule.spaceId)?.name||"Espaço não definido");
 return ({none:"Sem exigência de espaço",any:"Qualquer espaço",room:"Sala de aula",lab:"Laboratório",invalid:"Regra inválida"})[rule.mode]||"Sem exigência";
}
export function spaceSuitable(space,c,rule){
 if(!space||space.active===false||!SPACE_TYPES.includes(space.type))return false;
 const capacity=Number(space.capacity),students=Number(c?.students);
 if(!Number.isInteger(capacity)||capacity<1||(Number.isFinite(students)&&students>0&&capacity<students))return false;
 if(rule.mode==="invalid")return false;
 if(rule.mode==="specific")return space.id===rule.spaceId;
 if(rule.mode==="room")return space.type==="Sala de aula";
 if(rule.mode==="lab")return space.type==="Laboratório";
 return true;
}
export function spaceChoices(s,c,r,day,slot){
 const rule=spaceRule(s,c,r);
 if(rule.mode==="none")return [null]; // Não ocupa espaço se não há exigência.
 return spacesOf(s).filter(x=>spaceSuitable(x,c,rule)&&available(x,day,slot,s))
   .sort((a,b)=>(rule.mode==="any"?Number(a.type!=="Sala de aula")-Number(b.type!=="Sala de aula"):0)||Number(a.capacity)-Number(b.capacity)||a.name.localeCompare(b.name,"pt-BR"))
   .map(x=>x.id);
}
function lessonDistribution(rows,l){return rows.find(r=>r.classId===l.classId&&r.subjectId===l.subjectId)||{};}
export function spaceLessonIssues(s,l,lessons=s.lessons,rows=effectiveCurriculum(s),options={}){
 const c=s.classes.find(x=>x.id===l.classId),r=lessonDistribution(rows,l),rule=spaceRule(s,c,r);
 const errors=[],label=c?.name||"Turma";
 if(rule.mode==="invalid")errors.push(label+": regra de espaço inválida.");
 if(!l.spaceId){
  if(rule.mode!=="none"&&!options.allowMissingSpaces)errors.push(label+": aula requer "+spaceRuleLabel(s,c,r)+".");
  return errors;
 }
 const place=spacesOf(s).find(x=>x.id===l.spaceId);
 if(!place)return [label+": espaço vinculado não encontrado."];
 if(!spaceSuitable(place,c,rule))errors.push(label+" — "+place.name+": espaço inativo, tipo incompatível ou capacidade insuficiente.");
 if(!available(place,l.day,l.slot,s))errors.push(place.name+": indisponível neste dia/período.");
 const time=s.slots[l.slot];
 if(!options.skipCollision&&time&&lessons.some(x=>x.id!==l.id&&x.spaceId===l.spaceId&&x.day===l.day&&s.slots[x.slot]&&overlaps(s.slots[x.slot],time)))errors.push("Conflito: "+place.name+" está reservado para outra aula simultânea.");
 return errors;
}
// Preserva horários e espaços já definidos; resolve as reservas ausentes por
// emparelhamento bipartido em cada período, evitando a escolha gulosa errada.
export function allocateFixedSpaces(s,fixed,rows){
 const groups=new Map(),chosenByDemand=new Map();
 for(const l of fixed){
  const key=l.day+":"+l.slot;if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(l);
 }
 for(const [key,group] of [...groups.entries()].sort((a,b)=>{
   const [ad,as]=a[0].split(":").map(Number),[bd,bs]=b[0].split(":").map(Number);return ad-bd||as-bs;
 })){
  const occupied=new Set(group.filter(l=>l.spaceId).map(l=>l.spaceId)),missing=[];
  for(const l of group){
   const dk=lessonKey(l.classId,l.subjectId,l.teacherId);
   if(l.spaceId){chosenByDemand.set(dk,l.spaceId);continue;}
   const c=s.classes.find(x=>x.id===l.classId),r=lessonDistribution(rows,l);
   if(spaceRule(s,c,r).mode==="none")continue;
   const choices=spaceChoices(s,c,r,l.day,l.slot).filter(id=>id&&!occupied.has(id));
   const previous=chosenByDemand.get(dk);if(previous&&choices.includes(previous))choices.sort((a,b)=>Number(b===previous)-Number(a===previous));
   missing.push({lesson:l,choices,dk});
  }
  missing.sort((a,b)=>a.choices.length-b.choices.length);
  const owner=new Map(), assigned=new Map();
  const match=(item,seen)=>{
   for(const id of item.choices){if(seen.has(id))continue;seen.add(id);
    const old=owner.get(id);
    if(!old||match(old,seen)){owner.set(id,item);assigned.set(item.lesson.id,id);return true;}
   }
   return false;
  };
  for(const item of missing)if(!match(item,new Set())){
   const c=s.classes.find(x=>x.id===item.lesson.classId);
   throw Error("Não foi possível reservar o espaço exigido para "+(c?.name||"a turma")+" em "+s.days[item.lesson.day]+" "+s.slots[item.lesson.slot]?.start+". Ajuste os espaços ou escolha Regerar toda a grade.");
  }
  for(const item of missing){item.lesson.spaceId=assigned.get(item.lesson.id);chosenByDemand.set(item.dk,item.lesson.spaceId);}
 }
 return fixed;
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
  const rule=spaceRule(s,c,r);
  if(rule.mode==="invalid"||rule.mode==="specific"&&!spacesOf(s).some(x=>x.id===rule.spaceId))errors.push(label+": espaço específico não selecionado ou não cadastrado.");
  if(t){
   const sh=teacherShifts(t);if(sh.invalid.length)errors.push(t.name+": turnos não reconhecidos ("+sh.invalid.join(", ")+"). Edite o cadastro.");
   if(Number.isNaN(teacherLimit(t)))errors.push(t.name+": carga semanal inválida.");
  }
 }
 return [...new Set(errors)];
}
function overlaps(a,b){return a.start<b.end&&b.start<a.end;}
export function hardIssues(s,lessons=s.lessons,rows=effectiveCurriculum(s),{requireCurriculum=false,allowMissingSpaces=false}={}){
 const errors=[],teacherUse=new Map(),classUse=new Map(),spaceUse=new Map(),counts=new Map(),byDemand=new Map(rows.map(r=>[lessonKey(r.classId,r.subjectId,r.teacherId),r]));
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
  for(const message of spaceLessonIssues(s,l,lessons,rows,{allowMissingSpaces,skipCollision:true}))push(l,message);
  if(l.spaceId)check(spaceUse,l.spaceId,spacesOf(s).find(x=>x.id===l.spaceId)?.name||"Espaço");
  counts.set(key,(counts.get(key)||0)+1);
 }
 for(const t of s.teachers){
  const n=lessons.filter(l=>l.teacherId===t.id).length,limit=teacherLimit(t);
  if(Number.isFinite(limit)&&n>limit)push(null,t.name+": carga alocada ("+n+") supera a cadastrada ("+limit+").");
 }
 if(requireCurriculum)for(const [key,r] of byDemand){if((counts.get(key)||0)>Number(r.workload))push(null,"Carga acima do previsto: "+(classes.get(r.classId)?.name||"Turma")+" — "+(s.subjects.find(x=>x.id===r.subjectId)?.name||"Disciplina")+".");}
 return errors;
}
// V19.3: o intervalo é uma pausa entre aulas consecutivas do mesmo turno.
// Não se pode saltar uma aula letiva (ainda que ela esteja vazia).
export function adjacentSlots(s,a,b){
 const first=s.slots[a],second=s.slots[b];
 return Number.isInteger(a)&&Number.isInteger(b)&&b>a&&!!first&&!!second&&!first.break&&!second.break
   &&first.end<=second.start&&slotShift(first)===slotShift(second)
   &&s.slots.slice(a+1,b).every(slot=>slot.break);
}
// Chaves de posições letivas consecutivas, sem atravessar dias ou turnos.
// A pausa pode ser uma linha explícita de intervalo ou uma lacuna no relógio.
function blockCalendar(s){
 const N=s.slots.length,previous=Array(N).fill(-1),following=Array(N).fill(-1),pauses=Array.from({length:N},()=>[]),pairs=[];
 let last=-1;
 for(let i=0;i<N;i++){
  if(s.slots[i].break)continue;
  if(last>=0&&adjacentSlots(s,last,i)){
   previous[i]=last;following[last]=i;
   if(i>last+1||s.slots[last].end<s.slots[i].start){
    pauses[last].push(i);pauses[i].push(last);pairs.push([last,i]);
   }
  }
  last=i;
 }
 const remap=(k,list)=>{if(!Number.isInteger(k)||k<0||!N)return -1;const i=list[k%N];return i>=0?k-k%N+i:-1;};
 return {prevKey:k=>remap(k,previous),nextKey:k=>remap(k,following),pauseNeighbors:k=>k>=0&&N?pauses[k%N].map(i=>k-k%N+i):[],pairs};
}
// Quando as duas aulas que ladeiam o intervalo estão preenchidas, elas
// precisam ser do mesmo vínculo curricular (turma, disciplina e professor).
// A regra também vale quando a flexibilidade de blocos é autorizada.
export function intervalIssues(s,lessons){
 const {pairs}=blockCalendar(s);if(!pairs.length)return [];
 const byCell=new Map(lessons.map(l=>[JSON.stringify([l.classId,l.day,l.slot]),l]));
 const afterBySlot=new Map(pairs),issues=[];
 for(const l of lessons){
  const afterSlot=afterBySlot.get(l.slot);if(afterSlot===undefined)continue;
  const other=byCell.get(JSON.stringify([l.classId,l.day,afterSlot]));
  if(other&&(l.teacherId!==other.teacherId||l.subjectId!==other.subjectId)){
   issues.push({key:JSON.stringify([l.classId,l.day,l.slot,afterSlot]),classId:l.classId,day:l.day,beforeSlot:l.slot,afterSlot,
    beforeSubjectId:l.subjectId,beforeTeacherId:l.teacherId,afterSubjectId:other.subjectId,afterTeacherId:other.teacherId});
  }
 }
 return issues;
}
// V19.2 — composição definida para cargas de 1 a 8 aulas.
// Acima de 8, mantém a regra anterior (duplas e uma tripla para
// cargas ímpares), até que haja uma nova orientação específica.
const BLOCK_TABLE=Object.freeze({
 1:[1],2:[2],3:[3],4:[2,2],5:[2,3],6:[3,3],7:[4,3],8:[4,4]
});
const MAX_PREFERRED_BLOCK=4;
export function preferredBlocks(workload){
 const n=Number(workload);
 if(!Number.isInteger(n)||n<1)return [];
 if(BLOCK_TABLE[n])return BLOCK_TABLE[n].slice();
 const odd=n%2===1,out=Array((n-(odd?3:0))/2).fill(2);
 if(odd)out.push(3);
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
function spaceChanges(s,lessons){
 const groups=new Map();for(const l of lessons){const k=JSON.stringify([l.classId,l.subjectId,l.teacherId,l.day]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l);}
 let changes=0;
 for(const list of groups.values()){list.sort((a,b)=>a.slot-b.slot);for(let i=1;i<list.length;i++)if(adjacentSlots(s,list[i-1].slot,list[i].slot)&&list[i-1].spaceId&&list[i].spaceId&&list[i-1].spaceId!==list[i].spaceId)changes++;}
 return changes;
}
export function blockStats(s,lessons,rows=s.curriculum||[]){
 const targets=new Map(rows.map(r=>[lessonKey(r.classId,r.subjectId,r.teacherId),countRuns(preferredBlocks(r.workload))]));
 const byDemand=currentRunLengths(s,lessons);
 let pairs=0,triples=0,quadruples=0,singleLessons=0,longRuns=0,longLessons=0,preferredMatched=0;
 const mismatches=new Map();
 for(const [key,lengths] of byDemand){
  const matched=matchedLessons(countRuns(lengths),targets.get(key)||new Map());
  preferredMatched+=matched;
  const mismatch=lengths.reduce((n,v)=>n+v,0)-matched;
  if(mismatch)mismatches.set(key,mismatch);
  for(const n of lengths){
   if(n===1)singleLessons++;
   else if(n===2)pairs++;
   else if(n===3)triples++;
   else if(n===4)quadruples++;
   else {longRuns++;longLessons+=n;}
  }
 }
 return {pairs,triples,quadruples,pairedLessons:pairs*2,tripledLessons:triples*3,quadrupledLessons:quadruples*4,singleLessons,longRuns,longLessons,preferredMatched,spaceChanges:spaceChanges(s,lessons),mismatches};
}
// Qualidade da grade: conta períodos letivos vazios entre aulas de um
// mesmo dia/turno (intervalos e mudanças de turno não contam).
function shiftRanks(s){
 const counts=new Map();
 return s.slots.map(slot=>{const shift=slotShift(slot);if(slot.break)return null;const rank=counts.get(shift)||0;counts.set(shift,rank+1);return {shift,rank};});
}
function addSpan(map,key,rank){
 const old=map.get(key);
 map.set(key,old?{min:Math.min(old.min,rank),max:Math.max(old.max,rank),count:old.count+1}:{min:rank,max:rank,count:1});
}
const spanGaps=v=>v?Math.max(0,v.max-v.min+1-v.count):0;
const spanKey=(id,day,shift)=>JSON.stringify([id,day,shift]);
export function qualityStats(s,lessons){
 const ranks=shiftRanks(s),teachers=new Map(),classes=new Map(),teacherDays=new Set(),classDays=new Map();
 for(const l of lessons){
  const pos=ranks[l.slot];if(!pos||!s.days[l.day])continue;
  addSpan(teachers,spanKey(l.teacherId,l.day,pos.shift),pos.rank);
  addSpan(classes,spanKey(l.classId,l.day,pos.shift),pos.rank);
  teacherDays.add(JSON.stringify([l.teacherId,l.day]));
  const k=JSON.stringify([l.classId,l.day]);classDays.set(k,(classDays.get(k)||0)+1);
 }
 const countGaps=m=>[...m.values()].reduce((n,v)=>n+spanGaps(v),0);
 return {teacherGaps:countGaps(teachers),classGaps:countGaps(classes),teacherDays:teacherDays.size,
  classDaySpread:[...classDays.values()].reduce((n,v)=>n+v*v,0)};
}
function planStats(s,lessons,score=0){return {lessons,score,...blockStats(s,lessons),...qualityStats(s,lessons),intervalIssues:intervalIssues(s,lessons)};}
// Comparação lexicográfica: NUNCA sacrifica cobertura ou blocos
// preferenciais em troca de conveniência. Menos janelas e concentração
// diária são critérios secundários; menos dias docentes/deslocamentos
// desempata sem impor nenhuma nova restrição rígida.
const qualityRank=p=>[-p.lessons.length,p.intervalIssues.length,-p.preferredMatched,p.singleLessons,p.longLessons,
 p.teacherGaps+p.classGaps,p.classGaps,p.teacherGaps,p.classDaySpread,p.spaceChanges,p.teacherDays];
function comparePlans(a,b){
 const x=qualityRank(a),y=qualityRank(b);
 for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];
 return 0;
}
function demandCounts(lessons){
 const counts=new Map();for(const l of lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);counts.set(k,(counts.get(k)||0)+1);}return counts;
}
function keepsCoverage(candidate,minimum){const counts=demandCounts(candidate);return [...minimum].every(([k,n])=>(counts.get(k)||0)>=n);}
// Reaproveita os identificadores das aulas já presentes, primeiro nas
// posições iguais e depois dentro do mesmo vínculo curricular.
function preserveExistingIds(original,candidate){
 const cellId=l=>JSON.stringify([lessonKey(l.classId,l.subjectId,l.teacherId),l.day,l.slot]);
 const cells=new Map(original.map(l=>[cellId(l),l.id])),pool=new Map();
 const assigned=new Set(),reserved=new Set(original.map(l=>l.id));
 for(const l of original){const k=lessonKey(l.classId,l.subjectId,l.teacherId);if(!pool.has(k))pool.set(k,[]);pool.get(k).push(l.id);}
 const out=candidate.map(l=>{const id=cells.get(cellId(l));if(id&&!assigned.has(id)){assigned.add(id);return {...l,id};}return {...l,id:null};});
 for(let i=0;i<out.length;i++){const l=out[i];if(l.id)continue;const k=lessonKey(l.classId,l.subjectId,l.teacherId),old=(pool.get(k)||[]).find(x=>!assigned.has(x));let id=old||candidate[i].id;
  if(!old&&(assigned.has(id)||reserved.has(id)))id=crypto.randomUUID();
  assigned.add(id);l.id=id;
 }
 return out;
}
function contiguousGroups(s,lessons,fixedIds){
 const groups=new Map();
 for(const l of lessons){if(fixedIds.has(l.id))continue;const k=JSON.stringify([lessonKey(l.classId,l.subjectId,l.teacherId),l.day]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l);}
 const result=[];
 for(const list of groups.values()){list.sort((a,b)=>a.slot-b.slot);let group=[];for(const l of list){if(group.length&&!adjacentSlots(s,group.at(-1).slot,l.slot)){result.push(group);group=[];}group.push(l);}if(group.length)result.push(group);}
 return result;
}
// Busca local limitada: tenta reparar uma aula pendente deslocando até
// uma aula móvel; em seguida move/troca blocos inteiros (também blocos
// unitários). A grade de trabalho é indexada, nunca gravada no Firebase.
async function refinePlan(s,start,demands,fixedIds,deadline,cancelled,onProgress,strictBlocks){
 const now=()=>performance.now(),N=s.slots.length,random=rngSeed(93991+start.lessons.length*17);
 const byDemand=new Map(demands.map(d=>[d.key,{...d,cellMap:new Map(d.cells.map(p=>[p.k,p]))}]));
 const {nextKey,pauseNeighbors}=blockCalendar(s);
 const limits=new Map(s.teachers.map(t=>[t.id,teacherLimit(t)]));
 const key=l=>l.day*N+l.slot,dk=l=>lessonKey(l.classId,l.subjectId,l.teacherId);
 const occKey=(id,k)=>JSON.stringify([id,k]);
 let best=start,examined=0,repairs=0,improvements=0,lastYield=now(),indexes=null,groups=null;
 const sample=list=>list[Math.floor(random()*list.length)];
 const alive=()=>!cancelled()&&now()<deadline;
 function rebuild(){
  const teacher=new Map(),clazz=new Map(),room=new Map(),load=new Map(),actual=demandCounts(best.lessons);
  for(const l of best.lessons){const k=key(l);teacher.set(occKey(l.teacherId,k),l);clazz.set(occKey(l.classId,k),l);if(l.spaceId)room.set(occKey(l.spaceId,k),l);load.set(l.teacherId,(load.get(l.teacherId)||0)+1);}
  indexes={teacher,clazz,room,load,actual};groups=contiguousGroups(s,best.lessons,fixedIds);
 }
 rebuild();
 // Avalia todas as colocações juntas sem deixar que ocupações
 // intermediárias apareçam no resultado.
 function propose(placements,remove){
  if(!alive())return false;examined++;
  const left=new Set(remove),next=[],addedTeacher=new Set(),addedClass=new Set(),addedSpace=new Set();
  const blocked=(map,id,k)=>{const l=map.get(occKey(id,k));return l&&!left.has(l.id);};
  let lastRoom=null,lastDemand=null;
  for(const {lesson:l,k} of placements){
   const d=byDemand.get(dk(l)),p=d?.cellMap.get(k);if(!p)return false;
   const tk=occKey(l.teacherId,k),ck=occKey(l.classId,k);
   if(blocked(indexes.teacher,l.teacherId,k)||blocked(indexes.clazz,l.classId,k)||addedTeacher.has(tk)||addedClass.has(ck))return false;
   addedTeacher.add(tk);addedClass.add(ck);
   const rooms=p.roomChoices.filter(id=>id===null||(!blocked(indexes.room,id,k)&&!addedSpace.has(occKey(id,k))));
   if(!rooms.length)return false;
   const id=rooms.includes(l.spaceId)?l.spaceId:dk(l)===lastDemand&&rooms.includes(lastRoom)?lastRoom:rooms[0];
   const moved={...l,day:p.day,slot:p.slot};delete moved.spaceId;if(id){moved.spaceId=id;addedSpace.add(occKey(id,k));}
   lastDemand=dk(l);lastRoom=id;next.push(moved);
  }
  const candidate=planStats(s,[...best.lessons.filter(l=>!left.has(l.id)),...next],best.score);
  // Em modo estrito, não cria novas aulas fora dos blocos.
  // Para uma grade antiga já fragmentada, permite somente reparos
  // que não aumentem a fragmentação de nenhum vínculo curricular.
  if(strictBlocks&&[...candidate.mismatches].some(([k,n])=>n>(best.mismatches.get(k)||0)))return false;
  const oldIntervalIssues=new Set(best.intervalIssues.map(x=>x.key));
  if(candidate.intervalIssues.some(x=>!oldIntervalIssues.has(x.key)))return false;
  if(comparePlans(candidate,best)>=0)return false;
  best=candidate;rebuild();return true;
 }
 function blockers(d,p){
  const first=[indexes.teacher.get(occKey(d.teacherId,p.k)),indexes.clazz.get(occKey(d.classId,p.k))].filter(Boolean);
  for(const k of pauseNeighbors(p.k)){const l=indexes.clazz.get(occKey(d.classId,k));if(l&&dk(l)!==d.key)first.push(l);}
  const choices=[];
  for(const room of p.roomChoices){const list=[...first];if(room){const other=indexes.room.get(occKey(room,p.k));if(other)list.push(other);}
   const unique=[...new Map(list.map(l=>[l.id,l])).values()];
   if(unique.length<=1&&!unique.some(l=>fixedIds.has(l.id)))choices.push(unique);
  }
  return choices.sort((a,b)=>a.length-b.length);
 }
 // A busca estrita tenta encaixar o bloco todo, inclusive
 // completando uma aula preservada ao lado. Se houver conflito,
 // desloca um bloco móvel inteiro, nunca fragmenta para ganhar carga.
 async function repairStrict(d,repairDeadline){
  const left=d.workload-(indexes.actual.get(d.key)||0),cap=limits.get(d.teacherId)-(indexes.load.get(d.teacherId)||0),maxSize=Math.min(MAX_PREFERRED_BLOCK,left,cap);
  const cellMap=byDemand.get(d.key).cellMap;
  const sizes=best.mismatches.has(d.key)?Array.from({length:maxSize},(_,i)=>maxSize-i):[...new Set(preferredBlocks(d.workload))].filter(n=>n<=maxSize).sort((a,b)=>b-a);
  for(const size of sizes){
   for(const p of d.cells){
    if(!alive()||now()>=repairDeadline)return 0;
    const group=[];let k=p.k;
    for(let n=0;n<size;n++){
     const q=cellMap.get(k);if(!q)break;
     group.push(q);k=nextKey(k);
    }
    if(group.length!==size)continue;
    // Cada célula pode estar livre ou disputar um único ocupante.
    const choices=group.map(q=>blockers(d,q));if(choices.some(list=>!list.length))continue;
    const combinations=new Map();
    function collect(i,ids){
     if(i===choices.length){combinations.set([...ids].sort().join("|"),new Set(ids));return;}
     for(const candidate of choices[i]){
      const merged=new Set([...ids,...candidate.map(l=>l.id)]);
      // Limite de conflitos: no máximo as aulas de um bloco.
      if(merged.size<=MAX_PREFERRED_BLOCK)collect(i+1,merged);
     }
    }
    // Evita multiplicar alternativas de salas equivalentes.
    for(let i=0;i<choices.length;i++)choices[i]=[...new Map(choices[i].map(x=>[x.map(l=>l.id).join("|"),x])).values()].slice(0,8);
    collect(0,new Set());
    const pending=group.map(q=>({lesson:{id:crypto.randomUUID(),classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId},k:q.k}));
    for(const conflicts of [...combinations.values()].sort((a,b)=>a.size-b.size)){
     if(!alive()||now()>=repairDeadline)return 0;
     if(!conflicts.size){if(propose(pending,[]))return size;continue;}
     const moving=groups.find(g=>[...conflicts].every(id=>g.some(l=>l.id===id)));if(!moving)continue;
     const other=byDemand.get(dk(moving[0]));
     for(const dest of other.cells){
      if(!alive()||now()>=repairDeadline)return 0;
      const move=relocate(moving,dest.k);if(!move)continue;
      if(propose([...pending,...move],moving.map(l=>l.id)))return size;
     }
    }
    if(now()-lastYield>22){await new Promise(r=>setTimeout(r,0));lastYield=now();}
   }
  }
  return 0;
 }
 // Usar parte do refinamento para completar a carga por deslocamento.
 let passes=0;const repairDeadline=now()+Math.max(0,(deadline-now())*.55);
 while(alive()&&now()<repairDeadline&&passes++<3){
  let changed=false;
  const pending=demands.filter(d=>(indexes.actual.get(d.key)||0)<d.workload&&(indexes.load.get(d.teacherId)||0)<limits.get(d.teacherId)).sort((a,b)=>a.cells.length-b.cells.length);
  for(const d of pending){
   while(alive()&&now()<repairDeadline&&(indexes.actual.get(d.key)||0)<d.workload&&(indexes.load.get(d.teacherId)||0)<limits.get(d.teacherId)){
    if(strictBlocks){
     const added=await repairStrict(d,repairDeadline);
     if(!added)break;
     repairs+=added;changed=true;onProgress(best.lessons.length,"repair");continue;
    }
    let placed=false;
    const full={id:crypto.randomUUID(),classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId};
    for(const p of d.cells){
     if(!alive()||now()>=repairDeadline)break;
     for(const conflict of blockers(d,p)){
      if(!conflict.length){if(propose([{lesson:full,k:p.k}],[])){placed=true;break;}continue;}
      const l=conflict[0],other=byDemand.get(dk(l));
      if(!other)continue;
      for(const dest of other.cells){
       if(!alive()||now()>=repairDeadline)break;
       if(dest.k===key(l))continue;
       if(propose([{lesson:full,k:p.k},{lesson:l,k:dest.k}],[l.id])){placed=true;break;}
      }
      if(placed)break;
     }
     if(placed)break;
     if(now()-lastYield>22){await new Promise(r=>setTimeout(r,0));lastYield=now();}
    }
    if(!placed)break;repairs++;changed=true;onProgress(best.lessons.length,"repair");
   }
  }
  if(!changed)break;
 }
 // Melhora qualidade de posição sem reduzir nenhuma carga nem quebrar
 // a composição preferencial. Uma troca simultânea libera os dois blocos.
 function relocate(group,startKey){
  const d=byDemand.get(dk(group[0]));if(!d)return null;
  const moves=[];let k=startKey;
  for(let i=0;i<group.length;i++){
   const p=d.cellMap.get(k);if(!p)return null;
   moves.push({lesson:group[i],k:p.k});k=nextKey(k);
  }
  return moves;
 }
 let trials=0,withoutProgress=0;
 while(alive()&&groups.length&&trials++<Math.min(5000,Math.max(350,best.lessons.length*12))&&withoutProgress<Math.max(220,groups.length*5)){
  const group=sample(groups),d=byDemand.get(dk(group[0]));let moved=false;
  // Além de blocos completos, tenta uma aula móvel isolada para
  // reparar fragmentação. A comparação impede piorar os blocos.
  const a=group.length>1&&trials%5===0?[sample(group)]:group;
  const target=d?.cells.length?sample(d.cells):null;
  if(target&&key(a[0])!==target.k){const moves=relocate(a,target.k);if(moves&&propose(moves,a.map(l=>l.id)))moved=true;}
  if(!moved&&groups.length>1&&trials%2===0){
   const b=sample(groups);
   if(b!==group&&a.length===b.length&&!a.some(l=>b.some(x=>x.id===l.id))){
    const m1=relocate(a,key(b[0])),m2=relocate(b,key(a[0]));
    if(m1&&m2&&propose([...m1,...m2],[...a,...b].map(l=>l.id)))moved=true;
   }
  }
  if(moved){improvements++;withoutProgress=0;}else withoutProgress++;
  if(now()-lastYield>22){await new Promise(r=>setTimeout(r,0));lastYield=now();}
 }
 return {best,examined,repairs,improvements};
}

const rngSeed=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
export async function generatePlan(s,{preserve=true,optimizeExisting=false,strictBlocks=true,attempts=32,maxMs=5000,onProgress=()=>{},cancelled=()=>false}={}){
 if(!Array.isArray(s.curriculum))throw new Error("Defina e confirme a distribuição de aulas por turma antes de gerar.");
 const rows=s.curriculum;
 if(optimizeExisting)preserve=false;
 if(!rows.length)throw new Error("Cadastre ao menos uma distribuição de aulas.");
 const inputErrors=inspectCurriculum(s,rows);if(inputErrors.length)throw new Error(inputErrors.join("\n"));
 const fixed=preserve?structuredClone(s.lessons):[];
 const fixedErrors=hardIssues(s,fixed,rows,{requireCurriculum:true,allowMissingSpaces:true});
 if(fixedErrors.length)throw new Error("As aulas atuais têm inconsistências. Corrija-as ou escolha Regerar toda a grade.\n"+fixedErrors.slice(0,12).map(x=>x.message).join("\n"));
 if(preserve)allocateFixedSpaces(s,fixed,rows);
 const before=planStats(s,s.lessons);
 const original=optimizeExisting?structuredClone(s.lessons):[];
 if(optimizeExisting){
  const problems=hardIssues(s,original,rows,{requireCurriculum:true,allowMissingSpaces:true});
  if(problems.length)throw new Error("A grade atual tem inconsistências. Corrija-as ou utilize Regerar toda a grade.\n"+problems.slice(0,12).map(x=>x.message).join("\n"));
  allocateFixedSpaces(s,original,rows);
 }
 const minimum=optimizeExisting?demandCounts(original):new Map();
 const cells=[];for(let day=0;day<s.days.length;day++)for(let slot=0;slot<s.slots.length;slot++)if(!s.slots[slot].break)cells.push({day,slot,k:day*s.slots.length+slot});
 const teachers=new Map(s.teachers.map(t=>[t.id,t])),classes=new Map(s.classes.map(c=>[c.id,c]));
 const demands=rows.map(r=>{
  const c=classes.get(r.classId),rule=spaceRule(s,c,r);
  const teacherCells=cells.filter(p=>eligible(c,teachers.get(r.teacherId),p.day,p.slot,s));
  const availableCells=teacherCells.map(p=>({...p,roomChoices:spaceChoices(s,c,r,p.day,p.slot)})).filter(p=>p.roomChoices.length>0);
  return {...r,workload:Number(r.workload),key:lessonKey(r.classId,r.subjectId,r.teacherId),target:countRuns(preferredBlocks(r.workload)),cells:availableCells,teacherCells:teacherCells.length,requiresRoom:rule.mode!=="none"};
 });
 const total=demands.reduce((a,r)=>a+r.workload,0),fixedCounts=new Map();
 for(const l of fixed){const k=lessonKey(l.classId,l.subjectId,l.teacherId);fixedCounts.set(k,(fixedCounts.get(k)||0)+1);}
 const slotCount=s.slots.length;
 const {prevKey,nextKey,pauseNeighbors}=blockCalendar(s);
 const now=()=>performance.now(),start=now(),deadline=start+Math.max(0,maxMs),greedyDeadline=start+Math.max(0,maxMs)*.73;
 let best=planStats(s,optimizeExisting?original:fixed,Infinity),usedAttempts=0;
 const ranks=shiftRanks(s);
 const run=async(attempt,runDeadline)=>{
  const random=rngSeed((attempt+1)*81771+total);
  // O modo estrito só aceita blocos previstos. Tentativas unitárias
  // existem exclusivamente após autorização explícita de flexibilidade.
  const blockMode=strictBlocks||attempt%4!==1;
  const lessons=structuredClone(fixed),tBusy=new Map(),cBusy=new Map(),tLoad=new Map(),dayCount=new Map(),classDay=new Map(),dBusy=new Map(),spaceBusy=new Map(),dRoom=new Map(),teacherSpan=new Map(),classSpan=new Map();
  const addBusy=(map,id,k)=>{if(!map.has(id))map.set(id,new Set());map.get(id).add(k);};
  const use=l=>{
   const k=l.day*slotCount+l.slot,dk=lessonKey(l.classId,l.subjectId,l.teacherId);
   addBusy(tBusy,l.teacherId,k);addBusy(cBusy,l.classId,k);addBusy(dBusy,dk,k);
   if(l.spaceId){addBusy(spaceBusy,l.spaceId,k);dRoom.set(dk,l.spaceId);}
   const pos=ranks[l.slot];if(pos){addSpan(teacherSpan,spanKey(l.teacherId,l.day,pos.shift),pos.rank);addSpan(classSpan,spanKey(l.classId,l.day,pos.shift),pos.rank);}
   tLoad.set(l.teacherId,(tLoad.get(l.teacherId)||0)+1);
   const dd=JSON.stringify([dk,l.day]),cd=JSON.stringify([l.classId,l.day]);
   dayCount.set(dd,(dayCount.get(dd)||0)+1);classDay.set(cd,(classDay.get(cd)||0)+1);
  };
  fixed.forEach(use);
  const freeRooms=p=>p.roomChoices.filter(id=>id===null||!spaceBusy.get(id)?.has(p.k));
  const open=(d,p)=>!tBusy.get(d.teacherId)?.has(p.k)&&!cBusy.get(d.classId)?.has(p.k)&&freeRooms(p).length>0&&pauseNeighbors(p.k).every(k=>!cBusy.get(d.classId)?.has(k)||dBusy.get(d.key)?.has(k));
  function roomsForGroup(group,d){
   if(!d.requiresRoom)return {ids:group.map(()=>null),changes:0};
   const lists=group.map(freeRooms),common=lists[0].filter(id=>lists.every(list=>list.includes(id))),preferred=dRoom.get(d.key);
   const pick=list=>{
    if(preferred&&list.includes(preferred))return preferred;
    // Capacity/type ordering is retained on first attempt; later searches explore alternatives.
    return list[attempt&&list.length>1?Math.floor(random()*Math.min(3,list.length)):0];
   };
   if(common.length){const id=pick(common);return {ids:group.map(()=>id),changes:0};}
   const ids=[];for(const list of lists){const last=ids.at(-1);ids.push(last&&list.includes(last)?last:pick(list));}
   return {ids,changes:ids.filter((id,i)=>i>0&&id!==ids[i-1]).length};
  }
  const limits=new Map(s.teachers.map(t=>[t.id,teacherLimit(t)]));
  const jobs=demands.map(d=>({d,remaining:d.workload-(fixedCounts.get(d.key)||0),noise:random(),blocked:false}));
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
   const long=size=>size>MAX_PREFERRED_BLOCK?size:0;
   return {matchGain:matchedLessons(after,target)-matchedBefore,
    groupGain:grouped(merged)-grouped(left)-grouped(right),
    longGain:long(merged)-long(left)-long(right)};
  }
  function gapDelta(map,id,p,size){
   const pos=ranks[p.slot],span=map.get(spanKey(id,p.day,pos.shift));
   if(!span)return 0;
   return Math.max(0,Math.max(span.max,pos.rank+size-1)-Math.min(span.min,pos.rank)+1-span.count-size)-spanGaps(span);
  }
  let score=0,lastYield=now();
  while(!cancelled()&&now()<runDeadline){
   if(now()-lastYield>22){await new Promise(r=>setTimeout(r,0));lastYield=now();if(cancelled()||now()>=runDeadline)break;}
   let chosen=null,options=[],rank=Infinity;
   for(const j of jobs){
    if(j.blocked||j.remaining<=0||(tLoad.get(j.d.teacherId)||0)>=limits.get(j.d.teacherId))continue;
    const opts=j.d.cells.filter(p=>open(j.d,p));if(!opts.length)continue;
    const roomFlex=j.d.requiresRoom?Math.min(3,opts.reduce((n,p)=>n+freeRooms(p).length,0)/opts.length)-1:0;
    let viable=opts.length;
    if(strictBlocks){
     const used=dBusy.get(j.d.key)||new Set(),counts=liveCounts(used),matchedBefore=matchedLessons(counts,j.d.target);
     const keys=new Set(opts.map(p=>p.k)),limit=Math.min(MAX_PREFERRED_BLOCK,j.remaining,limits.get(j.d.teacherId)-(tLoad.get(j.d.teacherId)||0));
     viable=0;
     for(const p of opts){let end=p.k;
      for(let n=1;n<=limit;n++){
       if(n>1){end=nextKey(end);if(end<0||!keys.has(end))break;}
       if(blockGain(used,p,{k:end},n,counts,j.d.target,matchedBefore).matchGain>=n)viable++;
      }
     }
     // Ao adicionar outras disciplinas, vagas só diminuem; a busca local
     // poderá reabrir oportunidades realocando blocos inteiros.
     if(!viable){j.blocked=true;continue;}
    }
    const weight=viable/j.remaining+roomFlex*.18+(attempt?j.noise*.7:0);
    if(weight<rank){chosen=j;options=opts;rank=weight;}
   }
   if(!chosen)break;
   const d=chosen.d,used=dBusy.get(d.key)||new Set(),byKey=new Map(options.map(p=>[p.k,p]));
   const remainingCapacity=limits.get(d.teacherId)-(tLoad.get(d.teacherId)||0);
   const candidates=[],counts=liveCounts(used),matchedBefore=matchedLessons(counts,d.target);
   // Considera blocos de 2/3/4 ou carga unitária, inclusive ao
   // lado de aulas preservadas. Os limites são verificados antes de alocar.
   for(const p of options){
    const group=[p];
    const maxSize=blockMode?Math.min(MAX_PREFERRED_BLOCK,chosen.remaining,remainingCapacity):1;
    for(let n=1;n<=maxSize;n++){
     if(n>1){const q=byKey.get(nextKey(group[group.length-1].k));if(!q)break;group.push(q);}
     const gain=blockGain(used,p,group[group.length-1],n,counts,d.target,matchedBefore);
     if(strictBlocks&&gain.matchGain<n)continue;
     candidates.push({cells:[...group],rooms:roomsForGroup(group,d),...gain});
    }
   }
   // No modo flexível, prioriza a composição prescrita, com
   // alternativas de 1 a 4 apenas se a flexibilidade foi autorizada.
   if(!candidates.length){chosen.blocked=true;continue;}
   let pool=candidates;
   if(blockMode&&!strictBlocks){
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
    const gaps=gapDelta(teacherSpan,d.teacherId,p,size)+gapDelta(classSpan,d.classId,p,size);
    // Prioriza fechar os dois lados da pausa no mesmo vínculo.
    const groupKeys=new Set(candidate.cells.map(q=>q.k));
    const unfinishedPause=candidate.cells.reduce((sum,q)=>sum+pauseNeighbors(q.k).filter(k=>!groupKeys.has(k)&&!cBusy.get(d.classId)?.has(k)).length,0);
    const val=unfinishedPause*(attempt%3===0?12:attempt%3===1?6:18)+sameDay*8+classOnDay*.6+p.slot*.08-size*.5-blockBonus+candidate.rooms.changes*5+gaps*(attempt%3===0?7:attempt%3===1?14:3)+
      (attempt?random()*2:p.day*.02);
    if(val<cost){cost=val;selected=candidate;}
   }
   for(const [i,p] of selected.cells.entries()){
    const l={id:crypto.randomUUID(),classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,day:p.day,slot:p.slot};
    if(selected.rooms.ids[i])l.spaceId=selected.rooms.ids[i];
    lessons.push(l);use(l);chosen.remaining--;
   }
   score+=cost;
  }
  return planStats(s,lessons,score);
 };
 for(let attempt=0;attempt<attempts&&!cancelled()&&now()<greedyDeadline;attempt++){
  const remaining=greedyDeadline-now(),runDeadline=attempt===0&&attempts>1?now()+remaining*.7:greedyDeadline;
  const result=await run(attempt,runDeadline);usedAttempts++;
  const comparison=comparePlans(result,best);
  if(keepsCoverage(result.lessons,minimum)&&(comparison<0||comparison===0&&!optimizeExisting&&result.score<best.score))best=result;
  onProgress(best.lessons.length,total,usedAttempts,"search");
  // Não desperdiça todo o tempo em tentativas idênticas quando a
  // cobertura e a composição já são ideais; reserva busca local.
  if(usedAttempts>=3&&best.lessons.length===total&&best.preferredMatched===total&&!best.intervalIssues.length&&best.teacherGaps+best.classGaps===0&&best.spaceChanges===0)break;
  await new Promise(r=>setTimeout(r,0));
 }
 if(cancelled())return null;
 const fixedIds=new Set(fixed.map(l=>l.id));
 onProgress(best.lessons.length,total,usedAttempts,"refine");
 const refined=await refinePlan(s,best,demands,fixedIds,deadline,cancelled,(allocated,stage)=>onProgress(allocated,total,usedAttempts,stage),strictBlocks);
 if(cancelled())return null;
 best=refined.best;
 if(optimizeExisting)best={...best,lessons:preserveExistingIds(s.lessons,best.lessons)};
 onProgress(best.lessons.length,total,usedAttempts,"done");
 const actual=new Map(),teacherCounts=new Map();
 for(const l of best.lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);actual.set(k,(actual.get(k)||0)+1);teacherCounts.set(l.teacherId,(teacherCounts.get(l.teacherId)||0)+1);}
 const pending=demands.map(d=>{
  const placed=actual.get(d.key)||0,missing=d.workload-placed;
  let reason="Horários restantes disputados pela turma ou pelo professor. Revise a disponibilidade ou tente novamente.";
  if(!d.teacherCells)reason="Nenhum período compatível com o turno e a disponibilidade docente.";
  else if(!d.cells.length&&d.requiresRoom)reason="Nenhum espaço ativo, disponível e compatível com o tipo, capacidade e horário exigidos.";
  else if((teacherCounts.get(d.teacherId)||0)>=teacherLimit(teachers.get(d.teacherId)))reason="Limite de carga semanal do professor atingido.";
  else if(d.requiresRoom&&d.cells.length)reason="Horários ou espaços compatíveis disputados pelas turmas/professores. Revise as reservas e disponibilidade.";
  else if(d.cells.length<d.workload)reason="Quantidade de períodos compatíveis inferior à carga prevista.";
  if(strictBlocks&&d.teacherCells&&d.cells.length&&((teacherCounts.get(d.teacherId)||0)<teacherLimit(teachers.get(d.teacherId))))reason="Não foi encontrado um bloco consecutivo compatível com as restrições. Mantida a prioridade dos blocos.";
  if(strictBlocks&&d.teacherCells&&d.cells.length&&reason.startsWith("Não foi encontrado"))reason+=" Aulas antes e depois do intervalo não podem ter disciplinas ou docentes diferentes.";
  return {...d,cells:undefined,target:undefined,placed,missing,reason};
 }).filter(d=>d.missing>0);
 const errors=hardIssues(s,best.lessons,rows,{requireCurriculum:true});
 if(errors.length)throw new Error("A proposta não passou na verificação de segurança acadêmica: "+errors[0].message);
 const existingById=new Map(s.lessons.map(l=>[l.id,l]));
 const unchanged=optimizeExisting?best.lessons.filter(l=>{const old=existingById.get(l.id);return old&&old.day===l.day&&old.slot===l.slot&&(old.spaceId||"")===(l.spaceId||"");}).length:fixed.length;
 const metrics=p=>({allocated:p.lessons.length,preferredMatched:p.preferredMatched,singleLessons:p.singleLessons,teacherGaps:p.teacherGaps,classGaps:p.classGaps,teacherDays:p.teacherDays,classDaySpread:p.classDaySpread,spaceChanges:p.spaceChanges});
 const noImprovement=optimizeExisting&&comparePlans(best,before)>=0&&!hardIssues(s,s.lessons,rows,{requireCurriculum:true}).length;
 const runs=currentRunLengths(s,best.lessons);
 const blockViolations=demands.filter(d=>best.mismatches.has(d.key)).map(d=>({classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,workload:d.workload,expected:preferredBlocks(d.workload),found:[...(runs.get(d.key)||[])].sort((a,b)=>a-b),unmatched:best.mismatches.get(d.key)}));
 const strictBlocked=strictBlocks&&blockViolations.length>0;
 return {lessons:best.lessons,total,allocated:best.lessons.length,withSpace:best.lessons.filter(l=>l.spaceId).length,spaceChanges:best.spaceChanges,pending,retained:unchanged,attempts:usedAttempts,complete:best.lessons.length===total,pairs:best.pairs,triples:best.triples,quadruples:best.quadruples,pairedLessons:best.pairedLessons,tripledLessons:best.tripledLessons,quadrupledLessons:best.quadrupledLessons,singleLessons:best.singleLessons,longRuns:best.longRuns,longLessons:best.longLessons,preferredMatched:best.preferredMatched,
  quality:{before:metrics(before),after:metrics(best)},optimization:{examined:refined.examined,repaired:refined.repairs,improvements:refined.improvements},noImprovement,strictBlocks,strictBlocked,blockViolations,intervalViolations:best.intervalIssues,intervalBlocked:best.intervalIssues.length>0};
}
