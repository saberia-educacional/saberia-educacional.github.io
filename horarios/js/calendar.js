// V17: calendário por data, independente da grade semanal e das revisões.
import {dayKey} from "./planner.js?v=10";
export const WEEK_KEYS=["domingo","segunda","terca","quarta","quinta","sexta","sabado"];
export const WEEK_LABELS=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
export const CALENDAR_KINDS={feriado:"Feriado",recesso:"Recesso",sem_aula:"Sem aulas",letivo:"Dia letivo especial"};
export function validCalendarDate(d){
 if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
 const v=new Date(d+"T12:00:00Z");return Number.isFinite(v.valueOf())&&v.toISOString().slice(0,10)===d;
}
export function calendarBounds(p){return validCalendarDate(p?.startDate)&&validCalendarDate(p?.endDate)&&p.startDate<=p.endDate;}
export function inCalendarPeriod(p,d){return validCalendarDate(d)&&(!p?.startDate||d>=p.startDate)&&(!p?.endDate||d<=p.endDate);}
export function calendarWeekKey(d){return validCalendarDate(d)?WEEK_KEYS[new Date(d+"T12:00:00Z").getUTCDay()]:"";}
export function normalizeCalendarInput(p,date,input,days){
 if(!calendarBounds(p))throw Error("Defina as datas de início e término do período letivo.");
 if(!inCalendarPeriod(p,date))throw Error("A data precisa estar dentro do período letivo.");
 const kind=String(input?.kind||""),label=String(input?.label||"").trim(),referenceDay=kind==="letivo"?dayKey(input?.referenceDay):"";
 if(!Object.hasOwn(CALENDAR_KINDS,kind))throw Error("Selecione um tipo de data.");
 if(!label||label.length>120)throw Error("Informe uma descrição pública de até 120 caracteres.");
 if(kind==="letivo"&&(!WEEK_KEYS.includes(referenceDay)||!days.some(d=>dayKey(d)===referenceDay)))throw Error("Selecione um dia de referência que exista na grade semanal.");
 return {kind,label,referenceDay};
}
export function validateCalendarRecord(record){
 return record&&Object.hasOwn(CALENDAR_KINDS,record.kind)&&typeof record.label==="string"&&record.label.length>0&&record.label.length<=120&&typeof record.referenceDay==="string"&&(record.kind==="letivo"?WEEK_KEYS.includes(record.referenceDay):record.referenceDay==="");
}
export function calendarMap(rows){
 const m=Object.create(null);
 for(const row of rows||[]){
  if(!validCalendarDate(row.date)||!validateCalendarRecord(row))throw Error("Calendário acadêmico com registro inválido.");
  m[row.date]={kind:row.kind,label:row.label,referenceDay:row.referenceDay};
 }
 return m;
}
export function withCalendar(s,exceptions){
 return {...s,calendarExceptions:exceptions||{}};
}
export function calendarDayIndex(s,date){
 const regular=calendarWeekKey(date);if(!regular)return -1;
 const item=s.calendarExceptions?.[date];
 if(item&&item.kind!=="letivo")return -1;
 const key=item?.kind==="letivo"?item.referenceDay:regular;
 return (s.days||[]).findIndex(d=>dayKey(d)===key);
}
export function calendarDayStatus(s,date,p){
 if(!calendarBounds(p))return {kind:"undefined",label:"Período sem datas definidas",index:-1};
 if(!inCalendarPeriod(p,date))return {kind:"outside",label:"Fora do período",index:-1};
 const item=s.calendarExceptions?.[date],index=calendarDayIndex(s,date);
 if(item)return {...item,index,title:CALENDAR_KINDS[item.kind],kind:item.kind};
 return {kind:index>=0?"regular":"none",index,label:index>=0?"Dia letivo regular":"Sem aulas regulares"};
}
export function monthShift(month,delta){
 if(!/^\d{4}-\d{2}$/.test(month))return "";
 const d=new Date(month+"-01T12:00:00Z");if(!Number.isFinite(d.valueOf()))return "";
 d.setUTCMonth(d.getUTCMonth()+delta);return d.toISOString().slice(0,7);
}
export function monthDates(month){
 if(!/^\d{4}-\d{2}$/.test(month))return [];
 const next=monthShift(month,1),result=[];
 for(let d=new Date(month+"-01T12:00:00Z");Number.isFinite(d.valueOf())&&d.toISOString().slice(0,7)===month&&d.toISOString().slice(0,7)!==next;d.setUTCDate(d.getUTCDate()+1))result.push(d.toISOString().slice(0,10));
 return result;
}
// Número de dias planejados (não frequência/execução). Limite conservador.
export function calendarStats(s,p){
 if(!calendarBounds(p))return null;
 const first=Date.parse(p.startDate+"T12:00:00Z"),last=Date.parse(p.endDate+"T12:00:00Z");
 if((last-first)/86400000>1500)return null;
 const out={regular:0,special:0,blocked:0,nonTeaching:0,invalid:0,total:0};
 for(let t=first;t<=last;t+=86400000){
  const d=new Date(t).toISOString().slice(0,10),v=calendarDayStatus(s,d,p);
  if(v.kind==="letivo"){if(v.index>=0){out.special++;out.total++;}else out.invalid++;}
  else if(v.kind==="regular"){out.regular++;out.total++;}
  else if(["feriado","recesso","sem_aula"].includes(v.kind))out.blocked++;
  else out.nonTeaching++;
 }
 return out;
}
export function calendarChangeConflict(events,date){
 return (events||[]).some(e=>e.sourceDate===date||e.targetDate===date);
}
