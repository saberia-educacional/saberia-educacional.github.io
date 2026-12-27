// V2: read-only management helpers. All records come from the authorized
// V1.5 bridge; no additional Firestore collection, write or permission.
import {STATUSES,SCOPES} from './model.js?v=2.0';
export const weekdays=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const pad=n=>String(n).padStart(2,'0');
export const todayISO=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
export const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export const dateBR=d=>validDate(d)?d.split('-').reverse().join('/'):'Não definida';
export const monthOf=d=>d.slice(0,7);
const utc=d=>new Date(d+'T00:00:00Z');
export function addDays(d,n){const x=utc(d);x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);}
export function shiftMonth(m,n){const x=utc(m+'-01');x.setUTCMonth(x.getUTCMonth()+n);return x.toISOString().slice(0,7);}
export function monthLabel(m){return new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(utc(m+'-01'));}
export function calendarCells(m){
 const start=m+'-01',first=addDays(start,-utc(start).getUTCDay());
 const last=addDays(shiftMonth(m,1)+'-01',-1);
 const end=addDays(last,6-utc(last).getUTCDay());
 const cells=[];for(let date=first;date<=end;date=addDays(date,1))cells.push({date,day:Number(date.slice(-2)),inMonth:monthOf(date)===m});
 return cells;
}
export const overdue=(r,today=todayISO())=>!r.archived&&r.status==='planejada'&&validDate(r.date)&&r.date<today;
export const cleanFilters=()=>({search:'',status:'',scope:'',year:'',archived:false,periodId:'',term:'',classKey:'',subjectKey:'',teacherKey:'',dateFrom:'',dateTo:'',overdue:false,sort:'recent'});
export const cleanAgenda=(today=todayISO())=>({month:monthOf(today),selected:today,periodId:'',classKey:'',status:''});
const fold=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const textSort=(a,b)=>String(a).localeCompare(String(b),'pt-BR',{numeric:true,sensitivity:'base'});
const academicKey=(r,t,kind)=>JSON.stringify([r.periodId,t[kind+'Id']]);
export function filterOptions(records){
 const periods=new Map(),terms=new Set(),classes=new Map(),subjects=new Map(),teachers=new Map();
 for(const r of records){
  if(r.periodId)periods.set(r.periodId,r.periodLabel);
  if(r.term)terms.add(r.term);
  for(const t of r.targets||[])for(const [map,kind] of [[classes,'class'],[subjects,'subject'],[teachers,'teacher']]){
   const key=academicKey(r,t,kind);
   map.set(key,{value:key,label:t[kind+'Name']+' · '+r.periodLabel});
  }
 }
 const sorted=map=>[...map.values()].sort((a,b)=>textSort(a.label,b.label));
 return {periods:sorted(new Map([...periods].map(([value,label])=>[value,{value,label}]))),terms:[...terms].sort(textSort).map(value=>({value,label:value})),classes:sorted(classes),subjects:sorted(subjects),teachers:sorted(teachers)};
}
export function includeRecord(r,f,today=todayISO()){
 if(r.archived!==Boolean(f.archived)||f.status&&r.status!==f.status||f.scope&&r.scope!==f.scope||f.year&&String(r.year)!==String(f.year)||f.periodId&&r.periodId!==f.periodId||f.term&&r.term!==f.term||f.overdue&&!overdue(r,today))return false;
 if((f.dateFrom||f.dateTo)&&(!validDate(r.date)||f.dateFrom&&r.date<f.dateFrom||f.dateTo&&r.date>f.dateTo))return false;
 if((f.classKey||f.subjectKey||f.teacherKey)&&!(r.targets||[]).some(t=>(!f.classKey||academicKey(r,t,'class')===f.classKey)&&(!f.subjectKey||academicKey(r,t,'subject')===f.subjectKey)&&(!f.teacherKey||academicKey(r,t,'teacher')===f.teacherKey)))return false;
 const q=fold(f.search).trim();
 if(q&&!fold([r.title,r.type,r.periodLabel,r.term,r.stage,r.grade,...(r.targets||[]).flatMap(t=>[t.className,t.subjectName,t.teacherName])].join(' ')).includes(q))return false;
 return true;
}
const timestamp=r=>Number(r.updatedAt?.seconds||0)*1000+Number(r.updatedAt?.nanoseconds||0)/1e6;
export function sortedRecords(records,f={},today=todayISO()){
 const rs=records.filter(r=>includeRecord(r,f,today));
 return rs.sort((a,b)=>{
  if(f.sort==='title')return textSort(a.title,b.title);
  if(f.sort==='date-asc'||f.sort==='date-desc'){
   if(!validDate(a.date)&&validDate(b.date))return 1;
   if(validDate(a.date)&&!validDate(b.date))return -1;
   return (f.sort==='date-desc'?-1:1)*String(a.date||'').localeCompare(String(b.date||''))||textSort(a.title,b.title);
  }
  return timestamp(b)-timestamp(a)||textSort(a.title,b.title);
 });
}
export function agendaRecords(records,a,today=todayISO()){return sortedRecords(records,{...cleanFilters(),periodId:a.periodId,classKey:a.classKey,status:a.status,sort:'date-asc'},today).filter(r=>validDate(r.date));}
export function byDate(records){const m=new Map();for(const r of records){if(!m.has(r.date))m.set(r.date,[]);m.get(r.date).push(r);}return m;}
// A coincidence is advisory, not a timetable collision. No times exist in V1.
export function coincidences(records){
 const groups=new Map(),byRecord=new Map(),byDay=new Map();
 for(const r of records){
  if(r.archived||!validDate(r.date)||!['planejada','aplicada'].includes(r.status))continue;
  const unique=new Map((r.targets||[]).map(t=>[t.classId,t.className]));
  for(const [classId,className] of unique){
   const k=JSON.stringify([r.periodId,r.date,classId]);
   if(!groups.has(k))groups.set(k,{date:r.date,className,records:[]});
   groups.get(k).records.push(r);
  }
 }
 for(const g of groups.values())if(g.records.length>1){
  if(!byDay.has(g.date))byDay.set(g.date,[]);
  byDay.get(g.date).push(g);
  for(const r of g.records){
   if(!byRecord.has(r.id))byRecord.set(r.id,[]);
   byRecord.get(r.id).push(g.className);
  }
 }
 return {byDay,byRecord};
}
const csvCell=v=>{
 let s=String(v??'');
 // Quoted formula-like text must not execute in common spreadsheets.
 if(/^[\s\uFEFF]*[=+\-@]/u.test(s)||/^[\t\r\n]/u.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
};
export function managementCSV(records,institution){
 const rows=[['Instituição','Título','Tipo','Abrangência','Ano letivo','Período letivo','Período avaliativo','Etapa','Ano/Série','Data de aplicação','Pontuação','Situação','Arquivada','Turmas / disciplinas / responsáveis'],
 ...records.map(r=>[institution,r.title,r.type,SCOPES[r.scope]||r.scope,r.year,r.periodLabel,r.term,r.stage,r.grade,validDate(r.date)?dateBR(r.date):'',Number(r.score).toLocaleString('pt-BR',{useGrouping:false,maximumFractionDigits:12}),STATUSES[r.status]||r.status,r.archived?'Sim':'Não',(r.targets||[]).map(t=>[t.className,t.subjectName,t.teacherName].join(' / ')).join(' | ')])];
 return '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
}
