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
// V22.2: o intervalo pode ser atravessado por um bloco ou separar blocos distintos.
// Não se pode saltar uma aula letiva (ainda que ela esteja vazia).
export function adjacentSlots(s,a,b){
 const first=s.slots[a],second=s.slots[b];
 return Number.isInteger(a)&&Number.isInteger(b)&&b>a&&!!first&&!!second&&!first.break&&!second.break
   &&first.end<=second.start
   &&s.slots.slice(a+1,b).every(slot=>slot.break);
}
// Chaves de posições letivas consecutivas no mesmo dia. Turnos são validados por eligible().
// A pausa pode ser uma linha explícita de intervalo ou uma lacuna no relógio.
function blockCalendar(s){
 const N=s.slots.length,previous=Array(N).fill(-1),following=Array(N).fill(-1);
 let last=-1;
 for(let i=0;i<N;i++){
  if(s.slots[i].break)continue;
  if(last>=0&&adjacentSlots(s,last,i)){
   previous[i]=last;following[last]=i;
  }
  last=i;
 }
 const remap=(k,list)=>{if(!Number.isInteger(k)||k<0||!N)return -1;const i=list[k%N];return i>=0?k-k%N+i:-1;};
 return {prevKey:k=>remap(k,previous),nextKey:k=>remap(k,following)};
}
// Compatibilidade com consumidores anteriores: a troca de disciplina ou de
// professor ao redor da pausa não é conflito. Os períodos de intervalo
// continuam indisponíveis e as demais validações permanecem em hardIssues.
export function intervalIssues(){return [];}
// V22.2: toda a carga semanal de uma disciplina/turma é um único bloco.
export function preferredBlocks(workload){
 const n=Number(workload);
 return Number.isInteger(n)&&n>0?[n]:[];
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
 const targets=new Map(rows.map(r=>[lessonKey(r.classId,r.subjectId,r.teacherId),Number(r.workload)]));
 const byDemand=currentRunLengths(s,lessons);
 let pairs=0,triples=0,quadruples=0,singleLessons=0,longRuns=0,longLessons=0,preferredMatched=0;
 const mismatches=new Map();
 for(const [key,lengths] of byDemand){
  const matched=lengths.length===1&&lengths[0]===targets.get(key)?lengths[0]:0;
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
// Validação estrutural de rascunho: mesmo agrupamento por turma/disciplina,
 // independentemente do professor. Uma carga parcial em sequência continua
 // editável, mas não pode ser publicada até completar a distribuição.
export function singleDayIssues(s,lessons=s.lessons){
 const groups=new Map(),messages=[];
 for(const l of lessons){
  const k=JSON.stringify([l.classId,l.subjectId]);
  if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l);
 }
 for(const list of groups.values()){
  if(list.length<2)continue;
  const ordered=list.slice().sort((a,b)=>a.day-b.day||a.slot-b.slot);
  const first=ordered[0],sameDay=ordered.every(l=>l.day===first.day);
  const consecutive=sameDay&&ordered.slice(1).every((l,i)=>adjacentSlots(s,ordered[i].slot,l.slot));
  if(!consecutive){
   const c=s.classes.find(x=>x.id===first.classId)?.name||"Turma",sub=s.subjects.find(x=>x.id===first.subjectId)?.name||"Disciplina";
   messages.push({id:null,message:c+" — "+sub+": "+(sameDay?"aulas não consecutivas":"aulas distribuídas em mais de um dia")+". Concentre toda a carga em um único bloco."});
  }
 }
 return messages;
}
// V23.2: sequências prioritárias, não restrições de validade.
export const TRIPLE_DAY_PATTERNS=Object.freeze([[3,2,1],[3,1,2],[1,2,3],[2,1,3],[3,3]].map(Object.freeze));
function tripleRuleClasses(rows){
 const singles=new Set(rows.filter(r=>Number(r.workload)===1).map(r=>r.classId));
 return new Set(rows.filter(r=>Number(r.workload)===3&&singles.has(r.classId)).map(r=>r.classId));
}
export function tripleDayIssues(s,lessons=s.lessons,rows=Array.isArray(s.curriculum)?s.curriculum:[]){
 const affected=tripleRuleClasses(rows),triple=new Set(rows.filter(r=>Number(r.workload)===3).map(r=>JSON.stringify([r.classId,r.subjectId])));
 if(!affected.size)return [];
 const groups=new Map();
 for(const l of lessons){if(!affected.has(l.classId))continue;const k=JSON.stringify([l.classId,l.day]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l);}
 const issues=[];
 for(const list of groups.values()){
  if(!list.some(l=>triple.has(JSON.stringify([l.classId,l.subjectId]))))continue;
  const sorted=list.slice().sort((a,b)=>a.slot-b.slot),first=sorted[0],lengths=[];
  let subject=null;
  for(const l of sorted){
   const k=JSON.stringify([l.subjectId,l.teacherId]);
   if(k!==subject){lengths.push(1);subject=k;}else lengths[lengths.length-1]++;
  }
  const contiguous=sorted.slice(1).every((l,i)=>adjacentSlots(s,sorted[i].slot,l.slot));
  const valid=contiguous&&TRIPLE_DAY_PATTERNS.some(p=>p.length===lengths.length&&p.every((n,i)=>n===lengths[i]));
  if(!valid){
   const c=s.classes.find(x=>x.id===first.classId)?.name||"Turma",day=s.days[first.day]||"Dia inválido";
   issues.push({id:null,message:c+" — "+day+": preferência de composição do dia com bloco de três: combinações 3+2+1, 3+1+2, 1+2+3, 2+1+3 ou 3+3. Encontrado: "+lengths.join("+")+"."});
  }
 }
 return issues;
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
function preferenceStats(s,lessons,rows=s.curriculum||[]){
 const affected=tripleRuleClasses(rows),keys=new Set(rows.filter(r=>Number(r.workload)===3).map(r=>lessonKey(r.classId,r.subjectId,r.teacherId)));
 const applicable=new Set(lessons.filter(l=>affected.has(l.classId)&&keys.has(lessonKey(l.classId,l.subjectId,l.teacherId))).map(l=>JSON.stringify([l.classId,l.day]))).size;
 const deviationDays=tripleDayIssues(s,lessons,rows).length;
 return {preferredDays:applicable-deviationDays,deviationDays,applicableDays:applicable};
}
function planStats(s,lessons,score=0){return {lessons,score,...blockStats(s,lessons),...preferenceStats(s,lessons),...qualityStats(s,lessons)};}
// Comparação lexicográfica: NUNCA sacrifica cobertura ou blocos
// preferenciais em troca de conveniência. Menos janelas e concentração
// diária são critérios secundários; menos dias docentes/deslocamentos
// desempata sem impor nenhuma nova restrição rígida.
const qualityRank=p=>[-p.lessons.length,-p.preferredMatched,-p.preferredDays,p.deviationDays,
 p.teacherGaps+p.classGaps,p.classGaps,p.teacherGaps,p.classDaySpread,p.spaceChanges,p.teacherDays];
function comparePlans(a,b){
 const x=qualityRank(a),y=qualityRank(b);
 for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];
 return 0;
}
function demandCounts(lessons){
 const counts=new Map();for(const l of lessons){const k=lessonKey(l.classId,l.subjectId,l.teacherId);counts.set(k,(counts.get(k)||0)+1);}return counts;
}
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
// Verificação necessária, não suficiente: as aulas de cada recurso são
// emparelhadas com TODOS os períodos pertencentes a algum bloco válido.
// Mesmo permitindo fragmentação apenas neste teste matemático, se a
// capacidade for insuficiente, uma grade integral é impossível.
function capacityDiagnostics(demands,teachers,classes,subjects,limits,baseLoad,cellCount){
 const issues=[],byClass=new Map(),byTeacher=new Map(),subNames=new Map(subjects.map(x=>[x.id,x.name]));
 let minimumMissing=0;
 const exactDeadline=performance.now()+500;
 const add=(code,message,deficit)=>{
  issues.push({code,message,deficit});minimumMissing=Math.max(minimumMissing,deficit);
 };
 const missing=demands.filter(d=>!d.options.length);
 if(missing.length)minimumMissing=Math.max(minimumMissing,missing.reduce((n,d)=>n+d.need,0));
 for(const d of demands){
  if(!byClass.has(d.classId))byClass.set(d.classId,[]);byClass.get(d.classId).push(d);
  if(!byTeacher.has(d.teacherId))byTeacher.set(d.teacherId,[]);byTeacher.get(d.teacherId).push(d);
  d.union=[...new Set(d.options.flatMap(o=>o.newCells.map(q=>q.k)))];
  if(!d.options.length){
   const label=(classes.get(d.classId)?.name||"Turma")+" — "+(subNames.get(d.subjectId)||"Disciplina");
   add("no-block",label+": "+d.workload+" aula(s), nenhum bloco inteiro compatível.",d.need);
  }
 }
 function groupCheck(group,id,kind,label){
  const need=group.reduce((n,d)=>n+d.need,0);
  if(!need)return;
  if(kind==="teacher"){
   const cap=Math.max(0,limits.get(id)-(baseLoad.get(id)||0));
   if(need>cap)add("teacher-limit",label+": "+need+" aula(s) a alocar, mas o limite docente restante é "+cap+".",need-cap);
  }
  const tasks=[];
  for(const d of group)for(let i=0;i<Math.min(d.need,cellCount);i++)tasks.push(d.union);
  tasks.sort((a,b)=>a.length-b.length);
  const owner=new Int32Array(cellCount);owner.fill(-1);
  const seen=new Int32Array(cellCount);
  let serial=0,matched=0;
  function match(index){
   for(const k of tasks[index]){
    if(seen[k]===serial)continue;seen[k]=serial;
    if(owner[k]===-1||match(owner[k])){owner[k]=index;return true;}
   }
   return false;
  }
  for(let i=0;i<tasks.length;i++){serial++;if(match(i))matched++;}
  if(matched<need){add(kind+"-capacity",label+": "+need+" aula(s) a alocar, mas no máximo "+matched+" podem ocupar períodos compatíveis distintos (mesmo relaxando a continuidade apenas para esta verificação).",need-matched);return;}
  // Capacidade semanal pode estar cheia, mas a divisão em dias impedir
  // o encaixe dos blocos (p.ex. três duplas em dois dias de três aulas).
  // Só declara impossibilidade quando esgota esta busca independente.
  const active=group.filter(d=>d.need>0);
  if(active.length>24||performance.now()>=exactDeadline||!active.every(d=>d.options.length))return;
  const domains=active.map(d=>[...new Set(d.options.map(o=>o.newMask))]);
  const end=Math.min(exactDeadline,performance.now()+10),failed=new Set();let nodes=0,limited=false;
  function pack(rest,occupied){
   if(!rest.length)return true;
   if(++nodes>3500||performance.now()>=end){limited=true;return false;}
   const signature=rest.join(",")+":"+occupied.toString(36);
   if(failed.has(signature))return false;
   let chosen=-1,opts=null;
   for(const i of rest){
    const domain=domains[i].filter(mask=>!(mask&occupied));
    if(!domain.length){failed.add(signature);return false;}
    if(!opts||domain.length<opts.length){chosen=i;opts=domain;}
   }
   const remaining=rest.filter(i=>i!==chosen);
   for(const mask of opts){if(pack(remaining,occupied|mask))return true;if(limited)return false;}
   failed.add(signature);return false;
  }
  const possible=pack(domains.map((_,i)=>i),0n);
  if(!possible&&!limited)add(kind+"-packing",label+": os blocos inteiros não cabem nas janelas individuais disponíveis, mesmo sem disputar horários com os demais recursos.",1);
 }
 for(const [id,g] of byClass)groupCheck(g,id,"class",classes.get(id)?.name||"Turma");
 for(const [id,g] of byTeacher)groupCheck(g,id,"teacher",teachers.get(id)?.name||"Docente");
 return {issues,minimumMissing,singleBlocks:demands.filter(d=>d.workload===1).length,blocks:demands.length,candidatePositions:demands.reduce((n,d)=>n+d.options.length,0)};
}
// V23: procura blocos inteiros, com busca híbrida e diagnóstico de capacidade.
// A busca usa domínios de inícios válidos, encaminhamento das restrições
// e retrocesso limitado, com reinícios diversificados. Não fragmenta uma
// disciplina para aumentar a cobertura, mesmo que strictBlocks=false
// seja passado por um consumidor antigo.
const rngSeed=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
export async function generatePlan(s,options={}){
 const start=performance.now(),maxMs=options.maxMs??45000;
 // Primeiro tenta a preferência integral. A segunda fase nunca perde cobertura
 // por causa da composição de dias; a melhor proposta serve de semente.
 const affected=tripleRuleClasses(Array.isArray(s.curriculum)?s.curriculum:[]);
 let preferred=null,firstAttempts=0;
 if(affected.size&&maxMs>=300&&!options.cancelled?.()){
  try{
   preferred=await generatePlanInternal(s,{...options,enforcePatterns:true,maxMs:Math.min(50000,maxMs*.45),
    onProgress:(a,b,c,stage)=>options.onProgress?.(a,b,c,stage==="done"?"search":stage)});
   if(preferred===null)return null;
   firstAttempts=preferred.attempts;
   if(preferred.complete){preferred.diagnostics.elapsedMs=Math.round(performance.now()-start);return preferred;}
  }catch(e){if(options.cancelled?.())return null;/* incompatibilidade de preferência: tentar sem a restrição extra */}
 }
 const candidates=[preferred?.lessons,options.seedLessons].filter(Array.isArray);
 candidates.sort((a,b)=>comparePlans(planStats(s,a),planStats(s,b)));
 const result=await generatePlanInternal(s,{...options,enforcePatterns:false,maxMs:Math.max(0,maxMs-(performance.now()-start)),seedLessons:candidates[0]??null});
 if(result){result.attempts+=firstAttempts;result.diagnostics.elapsedMs=Math.round(performance.now()-start);}
 return result;
}
async function generatePlanInternal(s,{preserve=true,optimizeExisting=false,attempts=512,maxMs=45000,seed=0,seedLessons=null,onProgress=()=>{},cancelled=()=>false,enforcePatterns=false}={}){
 if(!Array.isArray(s.curriculum))throw Error("Defina e confirme a distribuição de aulas por turma antes de gerar.");
 const rows=s.curriculum;
 if(!rows.length)throw Error("Cadastre ao menos uma distribuição de aulas.");
 const inputErrors=inspectCurriculum(s,rows);if(inputErrors.length)throw Error(inputErrors.join("\n"));
 const now=()=>performance.now(),start=now(),deadline=start+Math.max(0,maxMs);
 if(optimizeExisting)preserve=false;
 const fixed=preserve?structuredClone(s.lessons):[],original=optimizeExisting?structuredClone(s.lessons):[];
 const source=preserve?fixed:original;
 const problems=hardIssues(s,source,rows,{requireCurriculum:true,allowMissingSpaces:true});
 if(problems.length)throw Error("As aulas atuais têm inconsistências. Corrija-as ou escolha Regerar toda a grade.\n"+problems.slice(0,12).map(x=>x.message).join("\n"));
 if(preserve)allocateFixedSpaces(s,fixed,rows);
 const minimum=optimizeExisting?demandCounts(original):new Map();
 const before=planStats(s,s.lessons);
 const N=s.slots.length,{nextKey}=blockCalendar(s),teachers=new Map(s.teachers.map(t=>[t.id,t])),classes=new Map(s.classes.map(c=>[c.id,c]));
 const bits=Array.from({length:N*s.days.length},(_,k)=>1n<<BigInt(k));
 const baseTeacher=new Map(),baseClass=new Map(),baseLoad=new Map(),baseRoom=new Map(),fixedByDemand=new Map();
 const key=l=>lessonKey(l.classId,l.subjectId,l.teacherId),cellKey=l=>l.day*N+l.slot;
 const addMask=(map,id,mask)=>map.set(id,(map.get(id)||0n)|mask);
 for(const l of fixed){
  const k=cellKey(l),dk=key(l);
  addMask(baseTeacher,l.teacherId,bits[k]);addMask(baseClass,l.classId,bits[k]);
  baseLoad.set(l.teacherId,(baseLoad.get(l.teacherId)||0)+1);
  if(l.spaceId){if(!baseRoom.has(k))baseRoom.set(k,new Set());baseRoom.get(k).add(l.spaceId);}
  if(!fixedByDemand.has(dk))fixedByDemand.set(dk,new Map());fixedByDemand.get(dk).set(k,l);
 }
 const cells=[];for(let day=0;day<s.days.length;day++)for(let slot=0;slot<N;slot++)if(!s.slots[slot].break)cells.push({day,slot,k:day*N+slot});
 // Comprimento máximo de uma sequência elegível dentro de um único dia.
 function maxRun(keys){
  let longest=0;
  for(const k of keys){let n=1;for(let q=nextKey(k);q>=0&&keys.has(q);q=nextKey(q))n++;if(n>longest)longest=n;}
  return longest;
 }
 const limits=new Map(s.teachers.map(t=>[t.id,teacherLimit(t)]));
 const demands=[];
 let setupYield=now();
 for(const [i,r] of rows.entries()){
  if(cancelled())return null;
  if(now()-setupYield>22){await new Promise(r=>setTimeout(r,0));setupYield=now();}
  const c=classes.get(r.classId),t=teachers.get(r.teacherId),dk=lessonKey(r.classId,r.subjectId,r.teacherId),workload=Number(r.workload);
  const retained=fixedByDemand.get(dk)||new Map(),need=workload-retained.size,mandatory=retained.size>0||minimum.has(dk);
  const classCells=cells.filter(p=>!String(c.shift||"").trim()||shiftName(c.shift)===slotShift(s.slots[p.slot]));
  const teacherCells=classCells.filter(p=>eligible(c,t,p.day,p.slot,s));
  const requireRoom=spaceRule(s,c,r).mode!=="none";
  const legalCells=new Map(teacherCells.map(p=>({...p,roomChoices:spaceChoices(s,c,r,p.day,p.slot)})).filter(p=>p.roomChoices.length).map(p=>[p.k,p]));
  const classMax=maxRun(new Set(classCells.map(p=>p.k))),teacherMax=maxRun(new Set(teacherCells.map(p=>p.k))),roomMax=maxRun(new Set(legalCells.keys()));
  const options=[];
  for(const p of legalCells.values()){
   const group=[];let k=p.k,mask=0n;
   for(let n=0;n<workload;n++){
    const q=legalCells.get(k);if(!q)break;group.push(q);mask|=bits[k];k=nextKey(k);
   }
   if(group.length!==workload||[...retained.keys()].some(q=>(mask&bits[q])===0n))continue;
   const ownMask=[...retained.keys()].reduce((m,k)=>m|bits[k],0n),newMask=mask&~ownMask;
   if((newMask&(baseTeacher.get(r.teacherId)||0n))||(newMask&(baseClass.get(r.classId)||0n)))continue;
   if((baseLoad.get(r.teacherId)||0)+need>limits.get(r.teacherId))continue;
   const newCells=group.filter(q=>!retained.has(q.k));
   const roomCells=newCells.filter(q=>q.roomChoices[0]!==null);
   if(roomCells.some(q=>q.roomChoices.every(id=>baseRoom.get(q.k)?.has(id))))continue;
   options.push({group,newMask,newCells,roomCells,day:p.day,slot:p.slot,pressure:0});
  }
  const d={...r,i,key:dk,workload,need,mandatory,retained,options,classMax,teacherMax,roomMax,requiresRoom:requireRoom};
  if(mandatory&&!options.length){
   const label=c.name+" — "+(s.subjects.find(x=>x.id===r.subjectId)?.name||"Disciplina");
   throw Error(label+": não é possível manter as aulas existentes e completar um único bloco de "+workload+" aula(s) no mesmo dia. Escolha Regerar toda a grade ou ajuste a carga/disponibilidade.");
  }
  demands.push(d);
 }
 // Combinações são montadas sobre opções de blocos já compatíveis com
 // horário, docentes e espaços. Uma disciplina nunca pode preencher
 // dois segmentos do mesmo dia.
 const patternClasses=tripleRuleClasses(rows),ruleDays=new Map(),patternFailures=[];
 const dkey=(classId,day)=>JSON.stringify([classId,day]);
 const shape=(length,slot)=>length+":"+slot;
 const groupsByClass=new Map();
 for(const d of demands){if(!groupsByClass.has(d.classId))groupsByClass.set(d.classId,[]);groupsByClass.get(d.classId).push(d);}
 // Enumerador pequeno (dois ou três segmentos): opções distintas por
 // vínculo, e todos os vínculos preservados do dia devem estar presentes.
 function enumerateTemplate(template,selected,domainMap,limit=Infinity){
  const used=new Set(selected.map(x=>x.d.i)),placed=new Map(selected.map(x=>[shape(x.d.workload,x.o.slot),x])),answers=[];
  if(placed.size!==selected.length)return answers;
  if(selected.some(x=>!template.shapes.has(shape(x.d.workload,x.o.slot))))return answers;
  const segments=template.segments.filter(seg=>!placed.has(seg.key)),stack=[];
  function fill(i){
   if(answers.length>=limit)return;
   if(i===segments.length){
    if([...template.fixed].every(id=>used.has(id)))answers.push(stack.slice());
    return;
   }
   const seg=segments[i];
   for(const item of seg.options){
    if(used.has(item.d.i))continue;
    if(domainMap&&!domainMap.get(item.d)?.has(item.o))continue;
    used.add(item.d.i);stack.push(item);fill(i+1);stack.pop();used.delete(item.d.i);
    if(answers.length>=limit)return;
   }
  }
  fill(0);return answers;
 }
 for(const classId of patternClasses){
  const group=groupsByClass.get(classId)||[],byShape=new Map();
  for(const d of group)for(const o of d.options){
   const k=o.day+":"+shape(d.workload,o.slot);
   if(!byShape.has(k))byShape.set(k,[]);
   byShape.get(k).push({d,o});o.patternMask=0n;
  }
  const c=classes.get(classId);
  for(let day=0;day<s.days.length;day++){
   if(cancelled())return null;
   const fixedIds=new Set(group.filter(d=>[...d.retained.values()].some(l=>l.day===day)).map(d=>d.i));
   const fixedTriple=group.some(d=>d.workload===3&&fixedIds.has(d.i));
   const templates=[];
   for(const startCell of cells.filter(p=>p.day===day)){
    const positions=[];let k=startCell.k;
    for(let i=0;i<6;i++){
     if(k<0||Math.floor(k/N)!==day||String(c.shift||"").trim()&&shiftName(c.shift)!==slotShift(s.slots[k%N]))break;
     positions.push(k%N);k=nextKey(k);
    }
    if(positions.length!==6)continue;
    for(const pattern of TRIPLE_DAY_PATTERNS){
     let offset=0;
     const segments=pattern.map(length=>{const slot=positions[offset],key=shape(length,slot);offset+=length;return {key,length,options:byShape.get(day+":"+key)||[]};});
     if(segments.some(seg=>!seg.options.length))continue;
     const template={segments,shapes:new Set(segments.map(seg=>seg.key)),fixed:fixedIds,bit:1n<<BigInt(templates.length)};
     if(!enumerateTemplate(template,[],null,1).length)continue;
     templates.push(template);
     for(const seg of segments)for(const {o} of seg.options)o.patternMask|=template.bit;
    }
   }
   ruleDays.set(dkey(classId,day),{classId,day,templates,fixedTriple,allMask:templates.reduce((mask,t)=>mask|t.bit,0n)});
   if(enforcePatterns&&fixedTriple&&!templates.length)throw Error(c.name+" — "+s.days[day]+": as aulas preservadas não permitem nenhuma das combinações de seis aulas com bloco de três. Escolha Regerar toda a grade.");
  }
  for(const d of group)if(enforcePatterns&&d.workload===3){
   const beforeCount=d.options.length;
   d.options=d.options.filter(o=>o.patternMask);
   if(beforeCount&&!d.options.length){
    d.patternNoOption=true;
    patternFailures.push(d);
   }
   if(d.mandatory&&!d.options.length)throw Error(c.name+": uma disciplina de três aulas já alocada não pode ser mantida/formar a combinação exigida. Escolha Regerar toda a grade.");
  }
 }
 // Estado incremental de cada dia. Uma turma sem a combinação ativada
 // conserva todos os comportamentos anteriores.
 function dayCandidate(state,d,o){
  if(!enforcePatterns||!patternClasses.has(d.classId))return true;
  const rule=ruleDays.get(dkey(d.classId,o.day)),prior=state.get(dkey(d.classId,o.day));
  const active=rule.fixedTriple||prior?.triple||d.workload===3;
  if(!active)return true;
  const mask=(prior?.mask??rule.allMask)&(o.patternMask??0n);
  return mask!==0n&&(prior?.sum||0)+d.workload<=6;
 }
 function dayPlace(state,d,o){
  if(!patternClasses.has(d.classId))return ()=>{};
  const k=dkey(d.classId,o.day),rule=ruleDays.get(k),prior=state.get(k);
  const item={d,o};
  state.set(k,{rule,mask:(prior?.mask??rule.allMask)&(o.patternMask??0n),sum:(prior?.sum||0)+d.workload,triple:!!(rule.fixedTriple||prior?.triple||d.workload===3),items:[...(prior?.items||[]),item]});
  return ()=>{if(prior)state.set(k,prior);else state.delete(k);};
 }
 const dayComplete=state=>!enforcePatterns||[...state.values()].every(v=>!v.triple||v.sum===6&&v.mask!==0n);
 function preferenceCost(state,d,o){
  if(enforcePatterns||!patternClasses.has(d.classId))return 0;
  const k=dkey(d.classId,o.day),rule=ruleDays.get(k),prior=state.get(k);
  const active=rule.fixedTriple||prior?.triple||d.workload===3;
  const mask=(prior?.mask??rule.allMask)&(o.patternMask??0n),n=(prior?.sum||0)+d.workload;
  if(!active)return mask?-.1:0;
  return mask&&n<=6?(n===6?-4:-1.25):3;
 }
 function inspectSelection(selection){
  const days=new Map(),bad=new Set();
  for(const {d,o} of selection){
   if(!dayCandidate(days,d,o))bad.add(dkey(d.classId,o.day));
   dayPlace(days,d,o);
  }
  for(const [k,v] of days)if(v.triple&&(v.sum!==6||!v.mask))bad.add(k);
  return {days,bad,valid:bad.size===0};
 }
 function dayCompletions(v,domainMap,limit=Infinity){
  const answers=[],seen=new Set();
  for(const t of v.rule.templates){
   if(!(t.bit&v.mask))continue;
   for(const list of enumerateTemplate(t,v.items,domainMap,limit)){
    const key=list.map(x=>x.d.i+":"+x.o.slot).sort().join(",");
    if(!seen.has(key)){seen.add(key);answers.push(list);if(answers.length>=limit)return answers;}
   }
  }
  return answers;
 }
 const total=demands.reduce((n,d)=>n+d.workload,0),mandatoryCount=demands.filter(d=>d.mandatory).length;
 const diagnostics=capacityDiagnostics(demands,teachers,classes,s.subjects,limits,baseLoad,bits.length);
 // Capacidade comprovável de espaços exclusivos. Agrupa os vínculos por
 // sala e compara a demanda com os períodos distintos disponíveis.
 // Não pressupõe que uma sala possa ser substituída sem autorização.
 const roomGroups=new Map(),roomOverloads=[];
 for(const d of demands){
  const rule=spaceRule(s,classes.get(d.classId),d);
  if(rule.mode!=="specific"||!d.need)continue;
  if(!roomGroups.has(rule.spaceId))roomGroups.set(rule.spaceId,[]);
  roomGroups.get(rule.spaceId).push(d);
 }
 for(const [roomId,group] of roomGroups){
  const room=spacesOf(s).find(x=>x.id===roomId);
  if(!room)continue;
  const partitions=[["",group],...SHIFT_LABELS.map(shift=>[shift,group.filter(d=>shiftName(classes.get(d.classId)?.shift)===shift)])];
  for(const [shift,subset] of partitions){
   if(!subset.length)continue;
   const need=subset.reduce((n,d)=>n+d.need,0);
   // Domínios sem a preferência de composição, mas com disponibilidade
   // da sala, professor e turma. A capacidade abaixo é um limite superior.
   const periods=cells.filter(p=>(!shift||slotShift(s.slots[p.slot])===shift)&&available(room,p.day,p.slot,s)&&!baseRoom.get(p.k)?.has(roomId));
   if(need>periods.length){
    const deficit=need-periods.length;
    roomOverloads.push({subset,deficit,shift});
    diagnostics.minimumMissing=Math.max(diagnostics.minimumMissing,deficit);
    const affectedNames=[...new Set(subset.map(d=>classes.get(d.classId)?.name||"Turma"))].join(", ");
    diagnostics.issues.push({code:"room-capacity",deficit,message:room.name+(shift?" — "+shift:" — semana")+": "+need+" aulas exigem este espaço específico, mas há apenas "+periods.length+" períodos livres. Excesso de "+deficit+" aula(s). Turmas: "+affectedNames+". Revise os espaços vinculados à distribuição curricular."});
   }
  }
 }
 for(const d of patternFailures){
  diagnostics.issues.unshift({code:"triple-day-pattern",message:(classes.get(d.classId)?.name||"Turma")+" — "+(s.subjects.find(x=>x.id===d.subjectId)?.name||"Disciplina")+": nenhuma combinação autorizada de seis aulas pode incluir este bloco de três.",deficit:d.need});
 }
 for(const classId of enforcePatterns?patternClasses:[]){
  const group=groupsByClass.get(classId)||[],triples=group.filter(d=>d.workload===3).length,hasPair=group.some(d=>d.workload===2);
  if(triples%2===1&&!hasPair){
   diagnostics.issues.unshift({code:"triple-day-parity",message:(classes.get(classId)?.name||"Turma")+": há "+triples+" disciplinas de três aulas e nenhuma de duas. Com as combinações permitidas, um número ímpar de blocos de três exige pelo menos um bloco de duas e um de uma.",deficit:3});
   diagnostics.minimumMissing=Math.max(diagnostics.minimumMissing,3);
  }
 }
 diagnostics.patternClasses=patternClasses.size;
 const searchCeiling=diagnostics.issues.length?Math.max(0,total-diagnostics.minimumMissing):total;
 // Pressão estática de cada recurso por período: preferir posições que
 // comprometam menos alternativas dos outros vínculos. A regra de bloco
 // e as restrições reais, e não esta pontuação, decidem a validade.
 const pressureT=new Map(),pressureC=new Map();
 const pressureArray=(m,id)=>{if(!m.has(id))m.set(id,new Float64Array(bits.length));return m.get(id);};
 for(const d of demands){
  const t=pressureArray(pressureT,d.teacherId),c=pressureArray(pressureC,d.classId),unit=1/Math.max(1,d.options.length);
  for(const o of d.options)for(const p of o.newCells){t[p.k]+=unit;c[p.k]+=unit;}
 }
 for(const d of demands){
  const t=pressureT.get(d.teacherId),c=pressureC.get(d.classId),self=new Float64Array(bits.length),unit=1/Math.max(1,d.options.length);
  for(const o of d.options)for(const p of o.newCells)self[p.k]+=2*unit;
  for(const o of d.options)o.pressure=o.newCells.reduce((n,p)=>n+t[p.k]+c[p.k]-self[p.k],0);
 }
 let best=null,bestCount=-1,bestSelection=null,bestStats=null,usedAttempts=0,examined=0,lastYield=now(),lastProgress=0;
 // O emparelhamento resolve as salas de todas as aulas simultâneas em
 // conjunto, para que uma escolha gulosa de sala não bloqueie um bloco.
 const tasksByCell=new Map();
 function matchRooms(k,extra=null,partial=false){
  const list=[...(tasksByCell.get(k)||[]),...(extra?[extra]:[])];
  if(!list.length)return partial?0:new Map();
  const busy=baseRoom.get(k)||new Set(),owner=new Map(),assigned=new Map();
  const choices=q=>q.roomChoices.filter(id=>!busy.has(id));
  list.sort((a,b)=>choices(a).length-choices(b).length);
  function match(q,seen){
   for(const id of choices(q)){
    if(seen.has(id))continue;seen.add(id);
    const old=owner.get(id);
    if(!old||match(old,seen)){owner.set(id,q);assigned.set(q,id);return true;}
   }
   return false;
  }
  let unmatched=0;
  for(const q of list)if(!match(q,new Set())){if(!partial)return null;unmatched++;}
  return partial?unmatched:assigned;
 }
 function materialize(selection){
  const oldTasks=new Map(tasksByCell);tasksByCell.clear();
  try{
   for(const {o} of selection)for(const q of o.roomCells){if(!tasksByCell.has(q.k))tasksByCell.set(q.k,[]);tasksByCell.get(q.k).push(q);}
   const rooms=new Map();
   for(const k of tasksByCell.keys()){const matched=matchRooms(k);if(!matched)throw Error("Falha ao reservar salas para a proposta.");for(const [q,id] of matched)rooms.set(q,id);}
   const lessons=structuredClone(fixed);
   for(const {d,o} of selection)for(const p of o.newCells){
    const l={id:crypto.randomUUID(),classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,day:p.day,slot:p.slot};
    if(rooms.has(p))l.spaceId=rooms.get(p);
    lessons.push(l);
   }
   return lessons;
  }finally{tasksByCell.clear();for(const [k,list] of oldTasks)tasksByCell.set(k,list);}
 }
 // Em otimização, nunca perde aulas de vínculos já existentes. Uma
 // grade antiga fragmentada só serve de referência, nunca de resultado.
 if(optimizeExisting&&!blockStats(s,original,rows).mismatches.size&&!hardIssues(s,original,rows,{requireCurriculum:true}).length&&(!enforcePatterns||!tripleDayIssues(s,original,rows).length)){
  best=original;bestCount=original.length;bestStats=planStats(s,original);
 }else if(!mandatoryCount){
  best=fixed;bestCount=fixed.length;bestStats=planStats(s,fixed);
 }
 function selectionFrom(lessons){
  const byKey=new Map();
  for(const l of lessons||[]){const k=key(l);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(l);}
  return demands.flatMap(d=>{
   const group=byKey.get(d.key)||[];
   if(group.length!==d.workload)return [];
   const positions=new Set(group.map(cellKey));
   const o=d.options.find(x=>x.group.every(q=>positions.has(q.k)));
   return o?[{d,o}]:[];
  });
 }
 if(Array.isArray(seedLessons)&&!hardIssues(s,seedLessons,rows,{requireCurriculum:true}).length&&!singleDayIssues(s,seedLessons).length&&(!enforcePatterns||!tripleDayIssues(s,seedLessons,rows).length)&&!blockStats(s,seedLessons,rows).mismatches.size){
  const prior=selectionFrom(seedLessons);
  if(prior.filter(x=>x.d.mandatory).length===mandatoryCount){
   try{
    const candidate=materialize(prior);
    if(candidate.length>bestCount&&!hardIssues(s,candidate,rows,{requireCurriculum:true}).length&&(!enforcePatterns||!tripleDayIssues(s,candidate,rows).length)){
     best=candidate;bestCount=candidate.length;bestSelection=prior;bestStats=planStats(s,best);
    }
   }catch{/* A semente é apenas uma sugestão; não substitui validação. */}
  }
 }
 let repairMoves=0,repairRuns=0;
 const baselineEnd=Math.min(deadline,start+Math.min(20000,Math.max(1000,maxMs*.65)));
 const priorSelection=()=>bestSelection??selectionFrom(best);
 // Busca temporária com todas as disciplinas. Usa conflitos somente como
 // função de custo interna; apenas uma seleção sem qualquer conflito é
 // promovida à proposta. A busca construtiva continua sendo a alternativa
 // segura, inclusive quando existem incompatibilidades comprovadas.
 async function conflictRepair(budget,round){
  if(diagnostics.issues.length||!demands.length||demands.some(d=>!d.options.length)||budget<30)return false;
  const until=Math.min(deadline,now()+budget),random=rngSeed(((round+17)*27644437+total+Number(seed||0))>>>0);
  const countsT=new Map(),countsC=new Map(),weightsT=new Map(),weightsC=new Map(),chosen=new Map();
  const arr=(m,id,weight=false)=>{if(!m.has(id)){const a=new Int32Array(bits.length);if(weight)a.fill(1);m.set(id,a);}return m.get(id);};
  const ct=d=>arr(countsT,d.teacherId),cc=d=>arr(countsC,d.classId);
  const wt=d=>arr(weightsT,d.teacherId,true),wc=d=>arr(weightsC,d.classId,true);
  let iteration=0,lastImprovement=0,bestCost=Infinity;
  let tabu=new Map();
  function change(d,o,delta){
   const t=ct(d),c=cc(d);
   for(const q of o.newCells){t[q.k]+=delta;c[q.k]+=delta;}
   for(const q of o.roomCells){
    if(delta>0){if(!tasksByCell.has(q.k))tasksByCell.set(q.k,[]);tasksByCell.get(q.k).push(q);}
    else{const list=tasksByCell.get(q.k);list.splice(list.indexOf(q),1);if(!list.length)tasksByCell.delete(q.k);}
   }
   if(delta>0)chosen.set(d,o);else chosen.delete(d);
  }
  function increment(d,o,weighted=true,baseDeficits=null){
   const t=ct(d),c=cc(d),a=wt(d),b=wc(d);
   let cost=0;
   for(const q of o.newCells)cost+=t[q.k]*(weighted?a[q.k]:1)+c[q.k]*(weighted?b[q.k]:1);
   for(const q of o.roomCells){
    const old=baseDeficits?.get(q.k)??matchRooms(q.k,null,true);
    cost+=(matchRooms(q.k,q,true)-old)*(weighted?3:1);
   }
   return cost;
  }
  function costAndBad(){
   let cost=0;const bad=[],roomDeficits=new Map();
   for(const [k] of tasksByCell){const n=matchRooms(k,null,true);if(n){roomDeficits.set(k,n);cost+=n;}}
   for(const arr of countsT.values())for(const n of arr)if(n>1)cost+=n*(n-1)/2;
   for(const arr of countsC.values())for(const n of arr)if(n>1)cost+=n*(n-1)/2;
   const invalid=enforcePatterns?inspectSelection([...chosen].map(([d,o])=>({d,o}))).bad:new Set();
   cost+=invalid.size*4;
   for(const [d,o] of chosen)if(o.newCells.some(q=>ct(d)[q.k]>1||cc(d)[q.k]>1)||o.roomCells.some(q=>roomDeficits.has(q.k))||invalid.has(dkey(d.classId,o.day)))bad.push(d);
   return {cost,bad};
  }
  const classGroups=new Map();
  for(const d of demands){if(!classGroups.has(d.classId))classGroups.set(d.classId,[]);classGroups.get(d.classId).push(d);}
  // Reempacotamento completo da turma. Com as demais turmas temporariamente
  // fixadas, a penalidade de cada opção é aditiva; as aulas de uma turma
  // nunca se sobrepõem durante este subproblema. Retrocesso e limite inferior
  // evitam ficar preso em disciplinas unitárias no final de um dia lotado.
  function repack(group,weighted=true,perturb=false,budgetNodes=1700){
   const previous=group.flatMap(d=>chosen.has(d)?[{d,o:chosen.get(d)}]:[]);
   for(const {d,o} of previous)change(d,o,-1);
   const scored=new Map(group.map(d=>[d,d.options.map(o=>({o,cost:increment(d,o,weighted)+(perturb?random()*.8:random()*.001)})).sort((a,b)=>a.cost-b.cost)]));
   let result=null,min=Infinity,nodes=0;
   if(previous.length===group.length){
    let mask=0n,ok=true,score=0;
    for(const {d,o} of previous){
     if(mask&o.newMask){ok=false;break;}
     mask|=o.newMask;score+=scored.get(d).find(v=>v.o===o).cost;
    }
    if(ok&&(!enforcePatterns||inspectSelection(previous).valid)){result=previous;min=score;}
   }
   const selected=[],localDays=new Map();
   function dfs(rest,mask,cost){
    if(++nodes>budgetNodes||now()>=until||cost>=min)return;
    if(!rest.length){if(dayComplete(localDays)){result=selected.slice();min=cost;}return;}
    let choice=null,opts=[],rank=Infinity,lower=cost;const available=new Map();
    for(const d of rest){
     const domain=scored.get(d).filter(v=>!(v.o.newMask&mask)&&dayCandidate(localDays,d,v.o));
     if(!domain.length)return;
     lower+=domain[0].cost;available.set(d,domain);
     const metric=domain.length*(d.workload===3&&patternClasses.has(d.classId)?.42:1)-d.workload*.012;
     if(metric<rank){choice=d;opts=domain;rank=metric;}
    }
    if(lower>=min)return;
    const opened=enforcePatterns?[...localDays.values()].filter(v=>v.triple&&v.sum<6):[];
    if(opened.length){
     const domainMap=new Map([...available].map(([d,opts])=>[d,new Set(opts.map(v=>v.o))]));
     let bundles=null;
     for(const v of opened){const options=dayCompletions(v,domainMap);if(!options.length)return;if(bundles===null||options.length<bundles.length)bundles=options;}
     const alternatives=bundles.map(list=>({list,value:list.reduce((n,{d,o})=>n+available.get(d).find(v=>v.o===o).cost,0)})).sort((a,b)=>a.value-b.value);
     for(const {list,value} of alternatives){
      if(nodes>budgetNodes||now()>=until||cost+value>=min)break;
      let nextMask=mask;const undos=[],used=new Set();
      for(const {d,o} of list){nextMask|=o.newMask;undos.push(dayPlace(localDays,d,o));selected.push({d,o});used.add(d);}
      dfs(rest.filter(d=>!used.has(d)),nextMask,cost+value);
      for(const undo of undos.reverse()){undo();selected.pop();}
     }
     return;
    }
    const remaining=rest.filter(d=>d!==choice);
    for(const {o,cost:value} of opts){
     if(nodes>budgetNodes||now()>=until||cost+value>=min)break;
     const undo=dayPlace(localDays,choice,o);selected.push({d:choice,o});dfs(remaining,mask|o.newMask,cost+value);selected.pop();undo();
     if(min<.001&&!perturb)break;
    }
   }
   dfs(group,0n,0);
   if(result){for(const {d,o} of result)change(d,o,1);return true;}
   for(const {d,o} of previous)change(d,o,1);
   return false;
  }
  function initialize(useSeed){
   tasksByCell.clear();countsT.clear();countsC.clear();weightsT.clear();weightsC.clear();chosen.clear();tabu.clear();
   const prior=useSeed?new Map(priorSelection().map(({d,o})=>[d,o])):new Map();
   const groups=[...classGroups.values()].map(group=>({group,rank:group.reduce((n,d)=>n+d.options.length,0)/group.length+random()*5})).sort((a,b)=>a.rank-b.rank);
   for(const {group} of groups){
    for(const d of group)if(prior.has(d))change(d,prior.get(d),1);
    if(repack(group,false,!useSeed,2800))continue;
    const order=group.filter(d=>!chosen.has(d)).sort((a,b)=>a.options.length-b.options.length);
    for(const d of order){
     let bestO=null,bestRank=Infinity;
     for(const o of d.options){const score=increment(d,o,false)+random()*.25+o.pressure*.015;if(score<bestRank){bestRank=score;bestO=o;}}
     change(d,bestO,1);
    }
   }
   lastImprovement=iteration;bestCost=Infinity;
  }
  repairRuns++;initialize(true);
  try{
   while(now()<until&&!cancelled()){
    if(now()-lastYield>22){onProgress(Math.max(0,bestCount),total,usedAttempts,"repair");await new Promise(r=>setTimeout(r,0));lastYield=now();}
    const {cost,bad}=costAndBad();repairMoves++;iteration++;
    if(!cost){
     const selection=[...chosen].map(([d,o])=>({d,o}));
     // A carga docente total já passou pelo teste de capacidade.
     // O emparelhamento de salas é confirmado novamente na materialização.
     const candidate=materialize(selection);
     if(candidate.length===total&&!hardIssues(s,candidate,rows,{requireCurriculum:true}).length&&!singleDayIssues(s,candidate).length&&(!enforcePatterns||!tripleDayIssues(s,candidate,rows).length)){
      best=candidate;bestCount=total;bestSelection=selection;bestStats=planStats(s,candidate);
      onProgress(total,total,usedAttempts,"repair");return true;
     }
     return false;
    }
    if(cost<bestCost){bestCost=cost;lastImprovement=iteration;}
    if(!bad.length)return false;
    // Se insistir na mesma vizinhança, penaliza colisões persistentes
    // e, depois, reinicia com outra combinação. Nenhuma penalidade
    // torna-se uma regra da grade.
    if(iteration-lastImprovement>0&&(iteration-lastImprovement)%100===0){
     for(const d of bad){const o=chosen.get(d);for(const q of o.newCells){if(ct(d)[q.k]>1)wt(d)[q.k]=Math.min(12,wt(d)[q.k]+1);if(cc(d)[q.k]>1)wc(d)[q.k]=Math.min(12,wc(d)[q.k]+1);}}
    }
    if(iteration-lastImprovement>Math.max(140,demands.length)){initialize(random()<.55);continue;}
    const selectedBad=bad[Math.floor(random()*bad.length)];
    if(iteration%3!==0||patternClasses.has(selectedBad.classId)){
     const d=selectedBad,group=classGroups.get(d.classId);
     repack(group,true,iteration%7===0,1500);continue;
    }
    // Aulas unitárias podem sair de um conflito com custo pequeno,
    // mas nunca se adia um bloco cuja janela é a única compatível.
    const movable=bad.filter(d=>d.options.length>1);
    if(!movable.length){initialize(false);continue;}
    let d=movable[Math.floor(random()*movable.length)];
    if(random()<.25){const singles=movable.filter(d=>d.workload===1);if(singles.length)d=singles[Math.floor(random()*singles.length)];}
    const old=chosen.get(d);
    change(d,old,-1);
    const baseDeficits=new Map();
    for(const o of d.options)for(const q of o.roomCells)if(!baseDeficits.has(q.k))baseDeficits.set(q.k,matchRooms(q.k,null,true));
    let next=old,min=increment(d,old,true,baseDeficits)+.18;
    const explore=random()<.035;
    if(explore)next=d.options[Math.floor(random()*d.options.length)];
    else for(const o of d.options){
     const forbidden=tabu.get(d)?.o===o&&tabu.get(d).until>iteration;
     const rank=increment(d,o,true,baseDeficits)+(forbidden?1.25:0)+random()*.17;
     if(rank<min){min=rank;next=o;}
    }
    change(d,next,1);
    if(next!==old)tabu.set(d,{o:old,until:iteration+5+Math.floor(random()*7)});
    if(now()-lastYield>22){onProgress(Math.max(0,bestCount),total,usedAttempts,"repair");await new Promise(r=>setTimeout(r,0));lastYield=now();}
   }
   return false;
  }finally{tasksByCell.clear();}
 }
 // Preenchimento em mosaico: se a carga de uma turma ocupa todos os
 // períodos, preenche a primeira célula livre com um bloco inteiro.
 // Isso reduz drasticamente as lacunas isoladas em grades 30/30.
 // Não fixa o arranjo de outras turmas: cada reinício muda a ordem.
 async function tiledPacking(budget){
  if(budget<30||optimizeExisting||demands.some(d=>d.mandatory&&!d.options.length))return;
  if(diagnostics.issues.some(x=>x.code!=="room-capacity"))return;
  const until=Math.min(deadline,now()+budget);
  // Quando uma sala tem déficit comprovado, procura uma proposta parcial
  // de cobertura máxima sem retirar nem alterar vínculos dos dados.
  const omitted=new Set();
  for(const overload of [...roomOverloads].sort((a,b)=>Number(!a.shift)-Number(!b.shift))){
   let deficit=overload.deficit-overload.subset.filter(d=>omitted.has(d)).reduce((n,d)=>n+d.need,0);
   const contribution=new Map();
   for(const d of overload.subset)contribution.set(d.classId,(contribution.get(d.classId)||0)+d.need);
   const pool=overload.subset.filter(d=>!d.mandatory&&!omitted.has(d));
   while(deficit>0&&pool.length){
    pool.sort((a,b)=>Math.abs(a.need-deficit)-Math.abs(b.need-deficit)||contribution.get(a.classId)-contribution.get(b.classId)||a.options.length-b.options.length);
    const d=pool.shift();omitted.add(d);deficit-=d.need;
   }
   if(deficit>0)return;
  }
  const grouped=[...groupsByClass.values()].map(g=>g.filter(d=>!omitted.has(d))).filter(g=>g.length);
  if(grouped.some(g=>g.some(d=>!d.options.length)))return;
  const target=total-[...omitted].reduce((n,d)=>n+d.need,0);
  if(target<bestCount)return;
  const tries=Math.min(80,Math.max(1,attempts));
  for(let round=0;round<tries&&now()<until&&!cancelled();round++){
   const random=rngSeed(((round+1)*758621+Number(seed||0)+total)>>>0);
   const tBusy=new Map(baseTeacher),cBusy=new Map(baseClass),tLoad=new Map(baseLoad),days=new Map(),selected=[];
   tasksByCell.clear();
   const order=grouped.map(g=>({g,rank:g.reduce((n,d)=>n+1/Math.max(1,d.options.length),0)+(round?random()*2:0)})).sort((a,b)=>b.rank-a.rank);
   const alive=()=>!cancelled()&&now()<until;
   const fits=(d,o)=>dayCandidate(days,d,o)&&!(o.newMask&(tBusy.get(d.teacherId)||0n))&&!(o.newMask&(cBusy.get(d.classId)||0n))&&(tLoad.get(d.teacherId)||0)+d.need<=limits.get(d.teacherId)&&o.roomCells.every(q=>matchRooms(q.k,q)!==null);
   function take(d,o){
    const t=tBusy.get(d.teacherId)||0n,c=cBusy.get(d.classId)||0n,n=tLoad.get(d.teacherId)||0;
    addMask(tBusy,d.teacherId,o.newMask);addMask(cBusy,d.classId,o.newMask);tLoad.set(d.teacherId,n+d.need);
    for(const q of o.roomCells){if(!tasksByCell.has(q.k))tasksByCell.set(q.k,[]);tasksByCell.get(q.k).push(q);}
    const undoDay=dayPlace(days,d,o);selected.push({d,o});
    return ()=>{selected.pop();undoDay();tBusy.set(d.teacherId,t);cBusy.set(d.classId,c);tLoad.set(d.teacherId,n);for(const q of o.roomCells){const a=tasksByCell.get(q.k);a.pop();if(!a.length)tasksByCell.delete(q.k);}};
   }
   let ok=true;
   for(const {g} of order){
    const cid=g[0].classId,c=classes.get(cid);
    const free=cells.filter(q=>(!String(c.shift||"").trim()||shiftName(c.shift)===slotShift(s.slots[q.slot]))&&!((baseClass.get(cid)||0n)&bits[q.k]));
    const exact=g.reduce((n,d)=>n+d.need,0)===free.length;
    let nodes=0;
    function dfs(rest){
     if(!alive()||++nodes>3500)return false;
     if(!rest.length)return dayComplete(days);
     // Vínculos de zero aulas novas (já preservados) devem ser registrados
     // também, para que a validação de preferências veja o bloco original.
     const zero=rest.find(d=>d.need===0);
     if(zero){for(const o of zero.options.filter(o=>fits(zero,o))){const undo=take(zero,o);if(dfs(rest.filter(d=>d!==zero)))return true;undo();}return false;}
     const domains=rest.map(d=>({d,os:d.options.filter(o=>fits(d,o))}));
     if(domains.some(x=>!x.os.length))return false;
     let choices=[];
     if(exact){
      const first=free.find(q=>!((cBusy.get(cid)||0n)&bits[q.k]));
      if(!first)return false;
      choices=domains.flatMap(({d,os})=>os.filter(o=>o.newMask&bits[first.k]).map(o=>({d,o,rank:o.pressure*.2+preferenceCost(days,d,o)+(round?random()*2:random()*.8)+.025*os.length})));
     }else{
      domains.sort((a,b)=>a.os.length-b.os.length||b.d.need-a.d.need);
      const {d,os}=domains[0];
      choices=os.map(o=>({d,o,rank:o.pressure*.2+preferenceCost(days,d,o)+random()*1.3+o.slot*.02}));
     }
     choices.sort((a,b)=>a.rank-b.rank);
     for(const {d,o} of choices){
      const undo=take(d,o);
      if(dfs(rest.filter(x=>x!==d)))return true;
      undo();if(!alive()||nodes>3500)break;
     }
     return false;
    }
    if(!dfs(g)){ok=false;break;}
    if(now()-lastYield>20){await new Promise(r=>setTimeout(r,0));lastYield=now();}
   }
   usedAttempts++;
   if(ok&&dayComplete(days)){
    const candidate=materialize(selected);
    if(candidate.length===target&&!hardIssues(s,candidate,rows,{requireCurriculum:true}).length&&!singleDayIssues(s,candidate).length&&(!enforcePatterns||!tripleDayIssues(s,candidate,rows).length)){
     const stats=planStats(s,candidate);
     if(candidate.length>bestCount||candidate.length===bestCount&&(!bestStats||comparePlans(stats,bestStats)<0)){
      best=candidate;bestStats=stats;bestCount=candidate.length;bestSelection=selected.slice();
      onProgress(bestCount,total,usedAttempts,"repair");
     }
     if(bestCount>=searchCeiling){tasksByCell.clear();return;}
    }
   }
   tasksByCell.clear();
   await new Promise(r=>setTimeout(r,0));
  }
 }
 if(!optimizeExisting&&bestCount<searchCeiling)await tiledPacking(Math.min(6000,Math.max(0,maxMs*.35)));
 for(let attempt=0;attempt<Math.max(1,attempts)&&!cancelled()&&now()<deadline;attempt++){
  if(bestCount>=searchCeiling&&!optimizeExisting)break;
  // Alterna busca exata limitada com busca por conflitos em grades densas.
  const baseline=attempt<128&&now()<baselineEnd;
  if(!baseline&&attempt>0&&attempt%4===0&&demands.length>=12&&!optimizeExisting&&!diagnostics.issues.length){
   const remaining=deadline-now();
   if(await conflictRepair(Math.min(remaining*.55,attempt===1?3500:5500),attempt))break;
   if(cancelled()||now()>=deadline)break;
  }
  usedAttempts++;
  const random=rngSeed(((attempt+1)*81771+total+Number(seed||0))>>>0);
  const tBusy=new Map(baseTeacher),cBusy=new Map(baseClass),tLoad=new Map(baseLoad);
  tasksByCell.clear();
  const selected=[],dayStates=new Map();
  let nodes=0,full=false;
  // Reinícios limitados: depois da primeira busca, variar o desempate
  // evita repetir os mesmos bloqueios. Orçamento total é compartilhado.
  const nodeLimit=baseline?Math.max(850,demands.length*(attempt===0?10:6)):Math.max(1250,demands.length*8);
  const phaseDeadline=baseline?baselineEnd:deadline;
  const runDeadline=Math.min(phaseDeadline,now()+Math.max(300,Math.min(3500,(phaseDeadline-now())*(attempt===0?.45:.25))));
  const noise=new Map(demands.map(d=>[d,random()]));
  const alive=()=>!cancelled()&&now()<runDeadline&&nodes<nodeLimit&&!full;
  function fits(d,o){
   return dayCandidate(dayStates,d,o)&&!(o.newMask&(tBusy.get(d.teacherId)||0n))&&!(o.newMask&(cBusy.get(d.classId)||0n))&&
    (tLoad.get(d.teacherId)||0)+d.need<=limits.get(d.teacherId)&&o.roomCells.every(q=>matchRooms(q.k,q)!==null);
  }
  function place(d,o){
   const t=tBusy.get(d.teacherId)||0n,c=cBusy.get(d.classId)||0n,n=tLoad.get(d.teacherId)||0;
   tBusy.set(d.teacherId,t|o.newMask);cBusy.set(d.classId,c|o.newMask);tLoad.set(d.teacherId,n+d.need);
   for(const q of o.roomCells){if(!tasksByCell.has(q.k))tasksByCell.set(q.k,[]);tasksByCell.get(q.k).push(q);}
   const undoDay=dayPlace(dayStates,d,o);selected.push({d,o});
   return ()=>{undoDay();selected.pop();for(const q of o.roomCells){const a=tasksByCell.get(q.k);a.pop();if(!a.length)tasksByCell.delete(q.k);}tBusy.set(d.teacherId,t);cBusy.set(d.classId,c);tLoad.set(d.teacherId,n);};
  }
  function record(allocated,required,leaf=false){
   if(required!==0||allocated<bestCount||!dayComplete(dayStates))return;
   if(allocated>bestCount){
    bestCount=allocated;bestSelection=selected.slice();best=null;bestStats=null;
    if(now()-lastProgress>90){onProgress(allocated,total,usedAttempts,"search");lastProgress=now();}
   }else if(leaf){
    const candidate=materialize(selected),stats=planStats(s,candidate);
    if(!bestStats){best=best??materialize(bestSelection);bestStats=planStats(s,best);}
    if(comparePlans(stats,bestStats)<0){best=candidate;bestStats=stats;bestSelection=null;}
   }
   if(allocated===total)full=true;
  }
  async function search(remaining,allocated,required){
   if(!alive())return;
   nodes++;examined++;
   record(allocated,required,remaining.length===0);
   if(full||!remaining.length)return;
   if(now()-lastYield>20){await new Promise(r=>setTimeout(r,0));lastYield=now();if(!alive())return;}
   let bound=allocated,choice=null,options=[],rank=Infinity;
   const active=[],domains=new Map();
   for(const d of remaining){
    const feasible=d.options.filter(o=>fits(d,o));
    if(!feasible.length){if(d.mandatory)return;continue;}
    active.push(d);domains.set(d,feasible);bound+=d.need;
    // MRV: primeiro vínculos obrigatórios, depois o menor domínio.
    const weight=(d.mandatory?-1e6:0)+feasible.length*(d.workload===3&&patternClasses.has(d.classId)?.42:1)-(d.workload*.001)+(attempt?noise.get(d)*.9:0);
    if(weight<rank){choice=d;options=feasible;rank=weight;}
   }
   if(!choice||bound<bestCount||(!optimizeExisting&&bound===bestCount))return;
   const opened=enforcePatterns?[...dayStates.values()].filter(v=>v.triple&&v.sum<6):[];
   if(opened.length){
    const domainMap=new Map([...domains].map(([d,opts])=>[d,new Set(opts)]));
    let bundles=null;
    for(const v of opened){
     const completions=dayCompletions(v,domainMap);
     if(!completions.length)return;
     if(bundles===null||completions.length<bundles.length)bundles=completions;
    }
    const alternatives=bundles.map(list=>({list,score:list.reduce((n,x)=>n+x.o.pressure/Math.max(1,x.d.need),0)+(attempt?random()*2:0)})).sort((a,b)=>a.score-b.score);
    for(const {list} of alternatives){
     if(!alive())return;
     const undo=[],used=new Set();let added=0,mandatory=0,ok=true;
     for(const {d,o} of list){
      if(!fits(d,o)){ok=false;break;}
      undo.push(place(d,o));used.add(d);added+=d.need;mandatory+=Number(d.mandatory);
     }
     if(ok)await search(active.filter(d=>!used.has(d)),allocated+added,required-mandatory);
     for(const fn of undo.reverse())fn();
     if(full)return;
    }
    return;
   }
   const rest=active.filter(d=>d!==choice);
   const neighbors=rest.filter(d=>d.classId===choice.classId||d.teacherId===choice.teacherId);
   function impact(o){
    let lost=0;
    for(const d of neighbors){
     const domain=domains.get(d);
     let n=0;for(const other of domain)if(other.newMask&o.newMask)n++;
     if(n===domain.length)lost+=12+d.need;
     else lost+=n/domain.length*(1+1/Math.sqrt(domain.length));
    }
    return lost;
   }
   const ordered=options.map(o=>({o,score:preferenceCost(dayStates,choice,o)+(baseline?o.pressure/(Math.max(1,choice.need))+(attempt?random()*(attempt%3===0?6:2):o.day*.001+o.slot*.0001):impact(o)*(attempt%4===0?1.5:.75)+o.pressure/(Math.max(1,choice.need))*.35+(attempt?random()*(attempt%3===0?4:1.25):o.day*.001+o.slot*.0001))})).sort((a,b)=>a.score-b.score);
   for(const {o} of ordered){
    if(!alive())return;
    const undo=place(choice,o);
    await search(rest,allocated+choice.need,required-Number(choice.mandatory));
    undo();
    if(full)return;
   }
   if(!choice.mandatory&&alive()&&bound-choice.need>=bestCount)await search(rest,allocated,required);
  }
  // Busca em vizinhanças grandes: quando já há uma boa grade parcial,
  // destrava turmas com pendências e docentes relacionados, preservando
  // temporariamente blocos distantes. Isto permite várias realocações
  // simultâneas sem reiniciar sempre do zero; é apenas uma estratégia
  // interna de busca, nunca uma restrição adicional do horário.
  let locked=[],seededCount=fixed.length,requiredLeft=mandatoryCount,undos=[];
  if(attempt>1&&attempt%4!==0&&bestCount>fixed.length){
   const prior=priorSelection(),assigned=new Set(prior.map(({d})=>d.i));
   const missing=demands.filter(d=>!assigned.has(d.i)&&d.options.length);
   if(missing.length){
    const targeted=!baseline&&attempt%3!==0;
    const target=targeted?missing[Math.floor(random()*missing.length)]:null;
    let forced=null,released=new Set();
    if(target){
     const targetLoad=(baseLoad.get(target.teacherId)||0)+target.need+prior.filter(x=>x.d.teacherId===target.teacherId).reduce((n,x)=>n+x.d.need,0);
     const conflictList=o=>prior.filter(({d,o:opt})=>
      ((d.teacherId===target.teacherId||d.classId===target.classId)&&Boolean(opt.newMask&o.newMask))||
      (o.roomCells.length&&opt.roomCells.some(a=>o.roomCells.some(b=>a.k===b.k&&a.roomChoices.some(id=>b.roomChoices.includes(id)))))||
      (d.teacherId===target.teacherId&&targetLoad>limits.get(d.teacherId))
     );
     const options=target.options.map(o=>{const blockers=conflictList(o);return {o,blockers,rank:blockers.length+blockers.reduce((n,x)=>n+x.d.need,0)*.1+random()*1.8};}).sort((a,b)=>a.rank-b.rank);
     forced=options[Math.floor(random()*Math.min(options.length,attempt%5===0?6:2))];
     released=new Set(forced.blockers.map(x=>x.d.i));
     const affectedClasses=new Set(forced.blockers.map(x=>x.d.classId)),affectedTeachers=new Set(forced.blockers.map(x=>x.d.teacherId));
     for(const item of prior){
      if(released.has(item.d.i)||((affectedClasses.has(item.d.classId)||affectedTeachers.has(item.d.teacherId))&&random()<.23)||random()<.035)continue;
      if(!fits(item.d,item.o))continue;
      undos.push(place(item.d,item.o));locked.push(item.d.i);seededCount+=item.d.need;requiredLeft-=Number(item.d.mandatory);
     }
     if(fits(target,forced.o)){
      undos.push(place(target,forced.o));locked.push(target.i);seededCount+=target.need;requiredLeft-=Number(target.mandatory);
     }
    }else{
     const affectedClasses=new Set(missing.map(d=>d.classId)),affectedTeachers=new Set(missing.map(d=>d.teacherId));
     for(const c of s.classes)if(random()<(baseline?(attempt%3===0?.28:.11):.20))affectedClasses.add(c.id);
     for(const item of prior){
      const {d,o}=item;
      if(affectedClasses.has(d.classId)||affectedTeachers.has(d.teacherId)||random()<(baseline?(attempt%3===1?.16:.05):.08))continue;
      if(!fits(d,o))continue;
      undos.push(place(d,o));locked.push(d.i);seededCount+=d.need;requiredLeft-=Number(d.mandatory);
     }
    }
   }
  }
  const lockedSet=new Set(locked);
  await search(demands.filter(d=>!lockedSet.has(d.i)),seededCount,requiredLeft);
  for(const undo of undos.reverse())undo();
  onProgress(Math.max(0,bestCount),total,usedAttempts,"search");
  if(full&&(!optimizeExisting||attempt>=2))break;
  if(!optimizeExisting&&bestCount>=searchCeiling)break;
  if(!demands.some(d=>d.options.length))break;
  await new Promise(r=>setTimeout(r,0));
 }
 if(cancelled())return null;
 if(best===null&&bestSelection)best=materialize(bestSelection);
 if(!best)throw Error("Não foi encontrado um arranjo que preserve as aulas existentes em blocos completos. Escolha Regerar toda a grade para tentar outra distribuição.");
 // Varredura de encaixe direto: nenhum bloco inteiro que couber nos
 // horários restantes pode ficar faltando apenas por encerramento da busca.
 let directAdded=0;
 if(!enforcePatterns&&best.length<total){
  const selection=selectionFrom(best),present=new Set(selection.map(x=>x.d.i));
  const tBusy=new Map(baseTeacher),cBusy=new Map(baseClass),tLoad=new Map(baseLoad),days=new Map();
  tasksByCell.clear();
  function placeDirect(d,o){
   addMask(tBusy,d.teacherId,o.newMask);addMask(cBusy,d.classId,o.newMask);
   tLoad.set(d.teacherId,(tLoad.get(d.teacherId)||0)+d.need);
   for(const q of o.roomCells){if(!tasksByCell.has(q.k))tasksByCell.set(q.k,[]);tasksByCell.get(q.k).push(q);}
   dayPlace(days,d,o);
  }
  for(const {d,o} of selection)placeDirect(d,o);
  if(fixed.length+selection.reduce((n,x)=>n+x.d.need,0)===best.length){
   for(;;){
    if(cancelled())return null;
    let chosen=null,options=[];
    for(const d of demands){
     if(present.has(d.i)||d.need<=0)continue;
     const feasible=d.options.filter(o=>!(o.newMask&(tBusy.get(d.teacherId)||0n))&&!(o.newMask&(cBusy.get(d.classId)||0n))&&(tLoad.get(d.teacherId)||0)+d.need<=limits.get(d.teacherId)&&o.roomCells.every(q=>matchRooms(q.k,q)!==null));
     if(feasible.length&&(!chosen||feasible.length<options.length||feasible.length===options.length&&d.need>chosen.need)){chosen=d;options=feasible;}
     if(now()-lastYield>20){await new Promise(r=>setTimeout(r,0));lastYield=now();if(cancelled())return null;}
    }
    if(!chosen)break;
    options.sort((a,b)=>preferenceCost(days,chosen,a)-preferenceCost(days,chosen,b)||a.pressure-b.pressure);
    const o=options[0];placeDirect(chosen,o);selection.push({d:chosen,o});present.add(chosen.i);directAdded+=chosen.need;
   }
   if(directAdded)best=preserveExistingIds(best,materialize(selection));
  }
  tasksByCell.clear();
 }
 if(optimizeExisting)best=preserveExistingIds(s.lessons,best);
 const errors=[...hardIssues(s,best,rows,{requireCurriculum:true}),...singleDayIssues(s,best),...(enforcePatterns?tripleDayIssues(s,best,rows):[])];
 if(errors.length)throw Error("A proposta não passou na verificação de segurança acadêmica: "+errors[0].message);
 const stats=planStats(s,best),actual=demandCounts(best),teacherCounts=new Map();
 for(const l of best)teacherCounts.set(l.teacherId,(teacherCounts.get(l.teacherId)||0)+1);
 // Auditoria por etapas da grade realmente exibida, não do domínio
 // inicial. Conta inícios de blocos, não períodos isolados.
 const finalClass=new Map(),finalTeacher=new Map(),finalRooms=new Map();
 for(const l of best){addMask(finalClass,l.classId,bits[cellKey(l)]);addMask(finalTeacher,l.teacherId,bits[cellKey(l)]);if(l.spaceId){const k=cellKey(l);if(!finalRooms.has(k))finalRooms.set(k,new Map());finalRooms.get(k).set(l.spaceId,l);}}
 const pending=demands.map(d=>{
  const placed=actual.get(d.key)||0,missing=d.workload-placed;
  if(missing<=0)return null;
  const c=classes.get(d.classId),t=teachers.get(d.teacherId);
  const audit={classFree:0,teacherAvailable:0,teacherFree:0,roomFree:0,directFeasible:0,teacherLoad:teacherCounts.get(d.teacherId)||0,teacherLimit:Number.isFinite(limits.get(d.teacherId))?limits.get(d.teacherId):null};
  const blockedRooms=new Set(),blockerClasses=new Set();
  for(const start of cells){
   const group=[];let k=start.k;
   for(let n=0;n<d.workload&&k>=0;n++,k=nextKey(k))group.push({day:Math.floor(k/N),slot:k%N,k});
   if(group.length!==d.workload||group.some(q=>String(c.shift||"").trim()&&shiftName(c.shift)!==slotShift(s.slots[q.slot])||(finalClass.get(d.classId)||0n)&bits[q.k]))continue;
   audit.classFree++;
   if(!group.every(q=>eligible(c,t,q.day,q.slot,s)))continue;
   audit.teacherAvailable++;
   if(group.some(q=>(finalTeacher.get(d.teacherId)||0n)&bits[q.k]))continue;
   audit.teacherFree++;
   let roomsOK=true;
   for(const q of group){
    const choices=spaceChoices(s,c,d,q.day,q.slot);
    if(!choices.some(id=>id===null||!finalRooms.get(q.k)?.has(id))){
     roomsOK=false;
     for(const id of choices){blockedRooms.add(id);const hit=finalRooms.get(q.k)?.get(id);if(hit)blockerClasses.add(hit.classId);}
    }
   }
   if(!roomsOK)continue;
   audit.roomFree++;
   if(audit.teacherLoad+missing<=limits.get(d.teacherId))audit.directFeasible++;
  }
  let reason="Não foi encontrado um bloco inteiro disponível no mesmo dia. Horários disputados pela turma, professor ou espaço; revise a disponibilidade.";
  if(d.classMax<d.workload)reason="Carga de "+d.workload+" aula(s) não cabe em um dia da turma: maior sequência de "+d.classMax+" aula(s).";
  else if(teacherLimit(teachers.get(d.teacherId))<d.workload||(teacherCounts.get(d.teacherId)||0)+missing>limits.get(d.teacherId))reason="Limite de carga semanal do professor insuficiente para o bloco inteiro.";
  else if(d.teacherMax<d.workload)reason="Disponibilidade docente: maior sequência compatível em um dia é de "+d.teacherMax+" aula(s).";
  else if(d.roomMax<d.workload)reason="Espaços disponíveis não comportam o bloco inteiro no mesmo dia.";
  else if(d.patternNoOption)reason="Não há combinação autorizada de seis aulas que inclua este bloco de três.";
  else if(audit.classFree===0)reason="Não existe bloco de "+d.workload+" períodos letivos consecutivos livres na turma.";
  else if(audit.teacherAvailable===0)reason="Há bloco livre na turma, mas a disponibilidade cadastrada do professor não cobre todo o bloco.";
  else if(audit.teacherFree===0)reason="Há bloco livre na turma, mas o professor tem outra aula nesses horários.";
  else if(audit.roomFree===0){
   const names=[...blockedRooms].map(id=>spacesOf(s).find(x=>x.id===id)?.name).filter(Boolean);
   const others=[...blockerClasses].map(id=>classes.get(id)?.name).filter(Boolean);
   reason="Turma e professor livres, mas "+(names.length?"o espaço "+names.join(", ")+" está ocupado"+(others.length?" por "+others.join(", "):""):"não há espaço compatível disponível")+" no bloco inteiro.";
  }else if(!d.options.length)reason="Nenhum bloco inteiro disponível com as aulas preservadas e as demais restrições.";
  else if(audit.directFeasible>0)reason=enforcePatterns?"Encaixe direto possível, adiado na fase de preferências.":"Há espaço aparentemente livre; verifique conflitos simultâneos e a regra de espaço.";

  if(roomOverloads.some(x=>x.subset.includes(d))&&audit.roomFree===0){const rule=spaceRule(s,c,d),room=spacesOf(s).find(x=>x.id===rule.spaceId);if(room)reason+=" A demanda pelo espaço "+room.name+" também excede sua capacidade (veja o diagnóstico).";}
  return {classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,workload:d.workload,placed,missing,reason,positions:d.options.length,audit};
 }).filter(Boolean);
 const runs=currentRunLengths(s,best);
 const blockViolations=demands.filter(d=>stats.mismatches.has(d.key)).map(d=>({classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,workload:d.workload,expected:[d.workload],found:(runs.get(d.key)||[]).slice(),unmatched:stats.mismatches.get(d.key)}));
 const existingById=new Map(s.lessons.map(l=>[l.id,l]));
 const retained=optimizeExisting?best.filter(l=>{const old=existingById.get(l.id);return old&&old.day===l.day&&old.slot===l.slot&&(old.spaceId||"")===(l.spaceId||"");}).length:fixed.length;
 const metrics=p=>({allocated:p.lessons.length,preferredMatched:p.preferredMatched,singleLessons:p.singleLessons,teacherGaps:p.teacherGaps,classGaps:p.classGaps,teacherDays:p.teacherDays,classDaySpread:p.classDaySpread,spaceChanges:p.spaceChanges});
 const noImprovement=optimizeExisting&&comparePlans(stats,before)>=0&&!before.mismatches.size&&(!enforcePatterns||!tripleDayIssues(s,s.lessons,rows).length)&&!hardIssues(s,s.lessons,rows,{requireCurriculum:true}).length;
 onProgress(best.length,total,usedAttempts,"done");
 return {lessons:best,total,allocated:best.length,withSpace:best.filter(l=>l.spaceId).length,spaceChanges:stats.spaceChanges,pending,retained,attempts:usedAttempts,complete:best.length===total,
  pairs:stats.pairs,triples:stats.triples,quadruples:stats.quadruples,pairedLessons:stats.pairedLessons,tripledLessons:stats.tripledLessons,quadrupledLessons:stats.quadrupledLessons,singleLessons:stats.singleLessons,longRuns:stats.longRuns,longLessons:stats.longLessons,preferredMatched:stats.preferredMatched,
  diagnostics:{...diagnostics,status:best.length===total?"complete":diagnostics.issues.length?"incompatible":"not-found",elapsedMs:Math.round(now()-start),repairMoves,repairRuns,directAdded,...preferenceStats(s,best,rows)},quality:{before:metrics(before),after:metrics(stats)},optimization:{examined,repaired:0,improvements:0},noImprovement,strictBlocks:true,strictBlocked:blockViolations.length>0,blockViolations,intervalViolations:[],intervalBlocked:false};
}

// Dados mínimos para reproduzir a geração fora da instituição. Somente
// campos autorizados; nenhum nome, e-mail, matrícula, ID institucional,
// identificador original ou documento de professor/aluno é copiado.
export function anonymizedPlanningDiagnostic(s,proposal=null,mode="replace"){
 const aliases=(list,prefix)=>new Map((list||[]).map((x,i)=>[x.id,prefix+String(i+1).padStart(3,"0")]));
 const ts=aliases(s.teachers,"P"),cs=aliases(s.classes,"T"),ss=aliases(s.subjects,"D"),rs=aliases(spacesOf(s),"E");
 const reference=(m,id)=>id?m.get(id)||"AUSENTE":"";
 const num=v=>{if(v===null||v===undefined||v==="")return "";const n=Number(v);return Number.isFinite(n)?n:"inválido";};
 const days=s.days.map((_,i)=>"Dia "+(i+1));
 const shift=v=>String(v??"").trim()?(shiftName(v)||"Inválido"):"";
 const privacyAvailability=x=>({
  shifts:teacherShifts(x).invalid.length?"Inválido":teacherShifts(x).allowed.join(", "),
  ...(Array.isArray(x.availableDays)?{availableDays:s.days.flatMap((d,i)=>dayAllowed(x,d)?[days[i]]:[])}:{}),
  unavailable:(Array.isArray(x.unavailable)?x.unavailable:[]).filter(u=>Number.isInteger(u.day)&&Number.isInteger(u.slot)&&u.day>=0&&u.day<s.days.length&&u.slot>=0&&u.slot<s.slots.length).map(u=>({day:u.day,slot:u.slot}))
 });
 const time=v=>typeof v==="string"&&/^\d{2}:\d{2}$/.test(v)?v:"00:00";
 const row=r=>({classId:reference(cs,r.classId),subjectId:reference(ss,r.subjectId),teacherId:reference(ts,r.teacherId),workload:num(r.workload),
  ...(r.spaceMode?{spaceMode:SPACE_MODES.includes(r.spaceMode)?r.spaceMode:"invalid"}:{}),
  ...(r.spaceId?{spaceId:reference(rs,r.spaceId)}:{})});
 const lesson=(l,i)=>({id:"A"+(i+1),classId:reference(cs,l.classId),subjectId:reference(ss,l.subjectId),teacherId:reference(ts,l.teacherId),day:num(l.day),slot:num(l.slot),...(l.spaceId?{spaceId:reference(rs,l.spaceId)}:{})});
 return {
  schema:"saberia-diagnostico-horarios-v23.2",mode:["preserve","optimize","replace"].includes(mode)?mode:"replace",
  data:{days,slots:s.slots.map((x,i)=>({name:"Período "+(i+1),start:time(x.start),end:time(x.end),break:Boolean(x.break),shift:shift(x.shift)})),
   teachers:s.teachers.map(x=>({id:ts.get(x.id),name:ts.get(x.id),workload:num(x.workload),...privacyAvailability(x)})),
   classes:s.classes.map(x=>({id:cs.get(x.id),name:cs.get(x.id),shift:shift(x.shift),students:num(x.students),...(x.homeSpaceId?{homeSpaceId:reference(rs,x.homeSpaceId)}:{})})),
   subjects:s.subjects.map(x=>({id:ss.get(x.id),name:ss.get(x.id)})),
   spaces:spacesOf(s).map(x=>({id:rs.get(x.id),name:rs.get(x.id),type:SPACE_TYPES.includes(x.type)?x.type:"Inválido",capacity:num(x.capacity),active:x.active!==false,...privacyAvailability(x)})),
   requireSpaces:s.requireSpaces===true,curriculum:Array.isArray(s.curriculum)?s.curriculum.map(row):null,lessons:s.lessons.map(lesson)},
  result:proposal?{total:proposal.total,allocated:proposal.allocated,attempts:proposal.attempts,complete:proposal.complete,
   diagnostics:proposal.diagnostics?{status:proposal.diagnostics.status,elapsedMs:proposal.diagnostics.elapsedMs,singleBlocks:proposal.diagnostics.singleBlocks,blocks:proposal.diagnostics.blocks,
    issues:proposal.diagnostics.issues.map(x=>({code:x.code,deficit:x.deficit}))}:null,
   pending:(proposal.pending||[]).map(x=>({classId:reference(cs,x.classId),subjectId:reference(ss,x.subjectId),teacherId:reference(ts,x.teacherId),workload:x.workload,placed:x.placed,missing:x.missing,positions:x.positions,...(x.audit?{audit:x.audit}:{})})),
   lessons:(proposal.lessons||[]).map(lesson)}:null
 };
}
