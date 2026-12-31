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
function planStats(s,lessons,score=0){return {lessons,score,...blockStats(s,lessons),...qualityStats(s,lessons)};}
// Comparação lexicográfica: NUNCA sacrifica cobertura ou blocos
// preferenciais em troca de conveniência. Menos janelas e concentração
// diária são critérios secundários; menos dias docentes/deslocamentos
// desempata sem impor nenhuma nova restrição rígida.
const qualityRank=p=>[-p.lessons.length,-p.preferredMatched,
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
// V22.2: procura blocos inteiros (um por vínculo turma/disciplina).
// A busca usa domínios de inícios válidos, encaminhamento das restrições
// e retrocesso limitado, com reinícios diversificados. Não fragmenta uma
// disciplina para aumentar a cobertura, mesmo que strictBlocks=false
// seja passado por um consumidor antigo.
const rngSeed=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
export async function generatePlan(s,{preserve=true,optimizeExisting=false,attempts=128,maxMs=20000,onProgress=()=>{},cancelled=()=>false}={}){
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
 const total=demands.reduce((n,d)=>n+d.workload,0),mandatoryCount=demands.filter(d=>d.mandatory).length;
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
 function matchRooms(k,extra=null){
  const list=[...(tasksByCell.get(k)||[]),...(extra?[extra]:[])];
  if(!list.length)return new Map();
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
  for(const q of list)if(!match(q,new Set()))return null;
  return assigned;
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
 if(optimizeExisting&&!blockStats(s,original,rows).mismatches.size&&!hardIssues(s,original,rows,{requireCurriculum:true}).length){
  best=original;bestCount=original.length;bestStats=planStats(s,original);
 }else if(!mandatoryCount){
  best=fixed;bestCount=fixed.length;bestStats=planStats(s,fixed);
 }
 for(let attempt=0;attempt<Math.max(1,attempts)&&!cancelled()&&now()<deadline;attempt++){
  usedAttempts++;
  const random=rngSeed((attempt+1)*81771+total);
  const tBusy=new Map(baseTeacher),cBusy=new Map(baseClass),tLoad=new Map(baseLoad);
  tasksByCell.clear();
  const selected=[];
  let nodes=0,full=false;
  // Reinícios limitados: depois da primeira busca, variar o desempate
  // evita repetir os mesmos bloqueios. Orçamento total é compartilhado.
  const nodeLimit=Math.max(850,demands.length*(attempt===0?10:6));
  const runDeadline=Math.min(deadline,now()+Math.max(300,Math.min(3500,(deadline-now())*(attempt===0?.45:.25))));
  const noise=new Map(demands.map(d=>[d,random()]));
  const alive=()=>!cancelled()&&now()<runDeadline&&nodes<nodeLimit&&!full;
  function fits(d,o){
   return !(o.newMask&(tBusy.get(d.teacherId)||0n))&&!(o.newMask&(cBusy.get(d.classId)||0n))&&
    (tLoad.get(d.teacherId)||0)+d.need<=limits.get(d.teacherId)&&o.roomCells.every(q=>matchRooms(q.k,q)!==null);
  }
  function place(d,o){
   const t=tBusy.get(d.teacherId)||0n,c=cBusy.get(d.classId)||0n,n=tLoad.get(d.teacherId)||0;
   tBusy.set(d.teacherId,t|o.newMask);cBusy.set(d.classId,c|o.newMask);tLoad.set(d.teacherId,n+d.need);
   for(const q of o.roomCells){if(!tasksByCell.has(q.k))tasksByCell.set(q.k,[]);tasksByCell.get(q.k).push(q);}
   selected.push({d,o});
   return ()=>{selected.pop();for(const q of o.roomCells){const a=tasksByCell.get(q.k);a.pop();if(!a.length)tasksByCell.delete(q.k);}tBusy.set(d.teacherId,t);cBusy.set(d.classId,c);tLoad.set(d.teacherId,n);};
  }
  function record(allocated,required,leaf=false){
   if(required!==0||allocated<bestCount)return;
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
   const active=[];
   for(const d of remaining){
    const feasible=d.options.filter(o=>fits(d,o));
    if(!feasible.length){if(d.mandatory)return;continue;}
    active.push(d);bound+=d.need;
    // MRV: primeiro vínculos obrigatórios, depois o menor domínio.
    const weight=(d.mandatory?-1e6:0)+feasible.length-(d.workload*.001)+(attempt?noise.get(d)*.9:0);
    if(weight<rank){choice=d;options=feasible;rank=weight;}
   }
   if(!choice||bound<bestCount||(!optimizeExisting&&bound===bestCount))return;
   const rest=active.filter(d=>d!==choice);
   const ordered=options.map(o=>({o,score:o.pressure/(Math.max(1,choice.need))+(attempt?random()*(attempt%3===0?6:2):o.day*.001+o.slot*.0001)})).sort((a,b)=>a.score-b.score);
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
   const prior=bestSelection??demands.flatMap(d=>{
    const group=(best||[]).filter(l=>key(l)===d.key);
    if(group.length!==d.workload)return [];
    const positions=new Set(group.map(cellKey));
    const o=d.options.find(x=>x.group.every(q=>positions.has(q.k)));
    return o?[{d,o}]:[];
   });
   const assigned=new Set(prior.map(({d})=>d.i));
   const missing=demands.filter(d=>!assigned.has(d.i)&&d.options.length);
   if(missing.length){
    const affectedClasses=new Set(missing.map(d=>d.classId)),affectedTeachers=new Set(missing.map(d=>d.teacherId));
    // Algumas rodadas liberam outras turmas inteiras; outras liberam
    // as aulas dos docentes diretamente relacionados.
    for(const c of s.classes)if(random()<(attempt%3===0?.28:.11))affectedClasses.add(c.id);
    for(const item of prior){
     const {d,o}=item;
     if(affectedClasses.has(d.classId)||affectedTeachers.has(d.teacherId)||random()<(attempt%3===1?.16:.05))continue;
     if(!fits(d,o))continue;
     undos.push(place(d,o));locked.push(d.i);seededCount+=d.need;requiredLeft-=Number(d.mandatory);
    }
   }
  }
  const lockedSet=new Set(locked);
  await search(demands.filter(d=>!lockedSet.has(d.i)),seededCount,requiredLeft);
  for(const undo of undos.reverse())undo();
  onProgress(Math.max(0,bestCount),total,usedAttempts,"search");
  if(full&&(!optimizeExisting||attempt>=2))break;
  if(!optimizeExisting&&bestCount===total)break;
  if(!demands.some(d=>d.options.length))break;
  await new Promise(r=>setTimeout(r,0));
 }
 if(cancelled())return null;
 if(best===null&&bestSelection)best=materialize(bestSelection);
 if(!best)throw Error("Não foi encontrado um arranjo que preserve as aulas existentes em blocos completos. Escolha Regerar toda a grade para tentar outra distribuição.");
 if(optimizeExisting)best=preserveExistingIds(s.lessons,best);
 const errors=[...hardIssues(s,best,rows,{requireCurriculum:true}),...singleDayIssues(s,best)];
 if(errors.length)throw Error("A proposta não passou na verificação de segurança acadêmica: "+errors[0].message);
 const stats=planStats(s,best),actual=demandCounts(best),teacherCounts=new Map();
 for(const l of best)teacherCounts.set(l.teacherId,(teacherCounts.get(l.teacherId)||0)+1);
 const pending=demands.map(d=>{
  const placed=actual.get(d.key)||0,missing=d.workload-placed;
  let reason="Não foi encontrado um bloco inteiro disponível no mesmo dia. Horários disputados pela turma, professor ou espaço; revise a disponibilidade.";
  if(d.classMax<d.workload)reason="Carga de "+d.workload+" aula(s) não cabe em um dia da turma: maior sequência de "+d.classMax+" aula(s).";
  else if(teacherLimit(teachers.get(d.teacherId))<d.workload||(teacherCounts.get(d.teacherId)||0)+missing>limits.get(d.teacherId))reason="Limite de carga semanal do professor insuficiente para o bloco inteiro.";
  else if(d.teacherMax<d.workload)reason="Disponibilidade docente: maior sequência compatível em um dia é de "+d.teacherMax+" aula(s).";
  else if(d.roomMax<d.workload)reason="Espaços disponíveis não comportam o bloco inteiro no mesmo dia.";
  else if(!d.options.length)reason="Nenhum bloco inteiro disponível com as aulas preservadas e as demais restrições.";
  return {classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,workload:d.workload,placed,missing,reason};
 }).filter(d=>d.missing>0);
 const runs=currentRunLengths(s,best);
 const blockViolations=demands.filter(d=>stats.mismatches.has(d.key)).map(d=>({classId:d.classId,subjectId:d.subjectId,teacherId:d.teacherId,workload:d.workload,expected:[d.workload],found:(runs.get(d.key)||[]).slice(),unmatched:stats.mismatches.get(d.key)}));
 const existingById=new Map(s.lessons.map(l=>[l.id,l]));
 const retained=optimizeExisting?best.filter(l=>{const old=existingById.get(l.id);return old&&old.day===l.day&&old.slot===l.slot&&(old.spaceId||"")===(l.spaceId||"");}).length:fixed.length;
 const metrics=p=>({allocated:p.lessons.length,preferredMatched:p.preferredMatched,singleLessons:p.singleLessons,teacherGaps:p.teacherGaps,classGaps:p.classGaps,teacherDays:p.teacherDays,classDaySpread:p.classDaySpread,spaceChanges:p.spaceChanges});
 const noImprovement=optimizeExisting&&comparePlans(stats,before)>=0&&!before.mismatches.size&&!hardIssues(s,s.lessons,rows,{requireCurriculum:true}).length;
 onProgress(best.length,total,usedAttempts,"done");
 return {lessons:best,total,allocated:best.length,withSpace:best.filter(l=>l.spaceId).length,spaceChanges:stats.spaceChanges,pending,retained,attempts:usedAttempts,complete:best.length===total,
  pairs:stats.pairs,triples:stats.triples,quadruples:stats.quadruples,pairedLessons:stats.pairedLessons,tripledLessons:stats.tripledLessons,quadrupledLessons:stats.quadrupledLessons,singleLessons:stats.singleLessons,longRuns:stats.longRuns,longLessons:stats.longLessons,preferredMatched:stats.preferredMatched,
  quality:{before:metrics(before),after:metrics(stats)},optimization:{examined,repaired:0,improvements:0},noImprovement,strictBlocks:true,strictBlocked:blockViolations.length>0,blockViolations,intervalViolations:[],intervalBlocked:false};
}
