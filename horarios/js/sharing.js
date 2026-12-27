// V18 — projeção explícita, sem dados de cadastros, disponibilidade ou diário.
export const SHARE_MODES=["restricted","public"];
export const MAX_SHARE_CLASSES=20;
export const validShareToken=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
export const safeShareLogo=v=>typeof v==="string"&&v.length<=180000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)?v:"";
const clean=(v,max)=>String(v??"").trim().slice(0,max);
const color=v=>/^#[a-f0-9]{6}$/i.test(String(v||""))?v:"#8ca7dd";
const emptyData=()=>({days:[],slots:[],classes:{}});
export function normalizeShareSelection(mode,input,official){
 if(!SHARE_MODES.includes(mode))throw Error("Modalidade inválida.");
 const classIds=[...new Set(Array.isArray(input?.classIds)?input.classIds.map(x=>String(x)):[])];
 if(!classIds.length||classIds.length>MAX_SHARE_CLASSES)throw Error("Selecione de 1 a "+MAX_SHARE_CLASSES+" turmas.");
 if(classIds.some(id=>!official?.classes?.some(c=>c.id===id)))throw Error("Uma turma não pertence à grade oficial vigente.");
 return {mode,classIds,showTeacherNames:input?.showTeacherNames===true};
}
function identity({institutionId,periodId,mode,revision,revisionId,institutionName,periodName,logoDataUrl},policy,active){
 return {institutionId:String(institutionId),periodId:String(periodId),mode,revision:Number(revision)||0,revisionId:String(revisionId||""),institutionName:active?clean(institutionName,160):"",periodName:active?String(periodName??"").slice(0,80):"",logoDataUrl:active?safeShareLogo(logoDataUrl):"",classIds:policy.classIds.slice(),showTeacherNames:policy.showTeacherNames===true,active};
}
export function suspendedShare(ctx,policy){
 return {...identity(ctx,policy,false),data:emptyData(),teacherNames:{}};
}
export function projectShare(ctx,policy,s){
 if(!SHARE_MODES.includes(ctx.mode)||!Array.isArray(policy.classIds)||policy.classIds.length>MAX_SHARE_CLASSES)throw Error("Configuração de compartilhamento inválida.");
 if(!Array.isArray(s.days)||!s.days.length||s.days.length>14||!Array.isArray(s.slots)||!s.slots.length||s.slots.length>72)throw Error("Grade extensa demais para compartilhar.");
 const teachers=new Map(s.teachers.map(t=>[t.id,t.name])),subjects=new Map(s.subjects.map(t=>[t.id,t]));
 const classes=Object.fromEntries(s.classes.filter(c=>policy.classIds.includes(c.id)).map(c=>[c.id,{name:clean(c.name,150),lessons:[]}]));
 const teacherNames={};let count=0;
 for(const l of s.lessons){
  if(!Object.hasOwn(classes,l.classId))continue;
  if(!Number.isInteger(l.day)||!Number.isInteger(l.slot)||!s.days[l.day]||!s.slots[l.slot]||s.slots[l.slot].break)continue;
  const sub=subjects.get(l.subjectId),key="l"+(++count);
  if(!sub)throw Error("Disciplina indisponível na revisão.");
  const lesson={key,day:l.day,slot:l.slot,subject:clean(sub.name,150),color:color(sub.color)};
  classes[l.classId].lessons.push(lesson);
  if(policy.showTeacherNames===true){const name=clean(teachers.get(l.teacherId),150);if(name)teacherNames[key]=name;}
 }
 const data={days:s.days.map(d=>clean(d,60)),slots:s.slots.map(slot=>({start:clean(slot.start,5),end:clean(slot.end,5),break:slot.break===true,name:clean(slot.name,60)})),classes};
 const result={...identity(ctx,policy,true),data,teacherNames};
 if(!count||count>2200||new TextEncoder().encode(JSON.stringify(result)).length>700000)throw Error("Não há aulas selecionadas ou a projeção excede o tamanho permitido.");
 return result;
}
// Quando uma nova revisão não comporta as seleções antigas, suspende a
// projeção ao invés de bloquear a publicação ou divulgar turmas novas.
export function refreshShareProjection(ctx,policy,s){
 try{return projectShare(ctx,policy,s);}catch(error){return suspendedShare(ctx,policy);}
}
export function validSharedRecord(r,mode){
 if(!r||r.active!==true||r.mode!==mode||!r.data||!SHARE_MODES.includes(mode)||typeof r.institutionName!=="string"||typeof r.periodName!=="string")return false;
 if(!Array.isArray(r.classIds)||r.classIds.length>MAX_SHARE_CLASSES||!Array.isArray(r.data.days)||!r.data.days.length||!Array.isArray(r.data.slots)||!r.data.slots.length||!r.data.classes||typeof r.data.classes!=="object"||Array.isArray(r.data.classes)||!r.teacherNames||typeof r.teacherNames!=="object"||Array.isArray(r.teacherNames))return false;
 if(!r.showTeacherNames&&Object.keys(r.teacherNames).length)return false;
 if(r.data.days.length>14||r.data.slots.length>72||Object.keys(r.data.classes).some(id=>!r.classIds.includes(id)))return false;
 if(r.data.days.some(x=>typeof x!=="string")||r.data.slots.some(x=>!x||typeof x.start!=="string"||typeof x.end!=="string"))return false;
 let n=0;for(const c of Object.values(r.data.classes)){
  if(!c||typeof c.name!=="string"||!Array.isArray(c.lessons))return false;
  for(const l of c.lessons){if(++n>2200||!l||typeof l.subject!=="string"||typeof l.key!=="string"||!Number.isInteger(l.day)||!Number.isInteger(l.slot)||l.day<0||l.slot<0||l.day>=r.data.days.length||l.slot>=r.data.slots.length)return false;}
 }
 return n>0;
}
export function shareUrl(base,mode,token){
 if(!validShareToken(token)||!SHARE_MODES.includes(mode))throw Error("Link indisponível.");
 const url=new URL(mode==="public"?"consulta.html":"../",base);
 url.search="";url.hash="";
 if(mode==="public")url.hash=token;
 else{url.searchParams.set("modulo","horarios");url.searchParams.set("compartilhado",token);}
 return url.href;
}
