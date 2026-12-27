// V15: solicitação docente e notificações derivadas de dados autorizados.
import {prepareDailyEvent,dayFor,formatDate,TYPES,activeEvents,eventInfo,relevantEvent} from "./daily.js?v=17";
export const REQUEST_TYPES=["substituir","cancelar","remanejar","repor"];
export const STATUS={pendente:"Pendente",aprovada:"Aprovada",recusada:"Recusada",retirada:"Retirada pelo professor"};
export function prepareRequest(s,period,events,link,input,id){
 if(!link||link.kind!=="professor"||!link.targetId)throw Error("Seu vínculo acadêmico docente não está ativo.");
 if(!REQUEST_TYPES.includes(input.type))throw Error("Tipo de solicitação inválido.");
 const sourceIndex=s.lessons.findIndex(l=>l.id===input.sourceLessonId&&l.day===dayFor(s,input.sourceDate)&&l.teacherId===link.targetId);
 if(sourceIndex<0)throw Error("Solicite alterações apenas das suas próprias aulas oficiais.");
 const proposal=prepareDailyEvent(s,null,period,events,input,id,{publicPreview:true});
 return {sourceIndex,proposal};
}
export function approvedRequestEvent(s,draft,period,events,r,link){
 if(r.status!=="pendente")throw Error("A solicitação já foi analisada.");
 if(period.revisionId!==r.revisionId||period.status!=="aberto"||period.publicationStatus!=="publicado")throw Error("A publicação mudou ou o período foi encerrado. Recuse a solicitação e peça um novo envio.");
 const source=s.lessons[r.sourceIndex];
 if(!link||link.kind!=="professor"||link.targetId!==r.teacherId||link.membershipId!==r.membershipId||
  !source||source.id!==r.proposal.sourceLessonId||source.teacherId!==r.teacherId||source.day!==dayFor(s,r.proposal.sourceDate))throw Error("O vínculo docente ou a aula original não está mais válido.");
 const event=prepareDailyEvent(s,draft,period,events,r.proposal,r.proposal.id);
 const keys=["id","type","sourceDate","sourceLessonId","targetDate","slot","teacherId","spaceId","reason","ref"];
 if(keys.some(k=>event[k]!==r.proposal[k]))throw Error("A ocorrência original mudou desde a solicitação. Recuse e solicite novo envio.");
 return event;
}
export function requestNotice(r,role,inst){
 if(role==="gestor"&&r.status==="pendente")return {id:"request_"+r.id+"_pendente",kind:"request",title:"Nova solicitação docente",body:(r.requesterName||"Professor")+" · "+(TYPES[r.proposal.type]||"Alteração")+" · "+formatDate(r.proposal.sourceDate),institutionId:r.institutionId,periodId:r.periodId,institution:inst,view:"requests",date:r.createdAt,requestId:r.id};
 if(role==="professor"&&["aprovada","recusada"].includes(r.status))return {id:"request_"+r.id+"_"+r.status,kind:"request",title:"Solicitação "+r.status,body:(TYPES[r.proposal.type]||"Alteração")+" · "+formatDate(r.proposal.sourceDate)+(r.decisionReason?" · "+r.decisionReason:""),institutionId:r.institutionId,periodId:r.periodId,institution:inst,view:"requests",date:r.decisionAt,requestId:r.id};
 return null;
}
export function dailyNotices(s,events,targets,ctx){
 if(!Array.isArray(events)||!targets.length)return [];
 return [...activeEvents(events),...events.filter(e=>e.type==="revogar")].filter(e=>targets.some(t=>relevantEvent(s,e,t.mode,t.id))).map(e=>{
  const info=eventInfo(s,e);if(!info)return null;
  const student=targets.find(t=>t.student&&relevantEvent(s,e,t.mode,t.id))?.student;
  const body=[info.className,info.subjectName,formatDate(e.sourceDate),e.targetDate!==e.sourceDate?"→ "+formatDate(e.targetDate):"",e.reason].filter(Boolean).join(" · ");
  return {id:"daily_"+e.id,kind:"daily",title:TYPES[e.type]+" de aula",body,institutionId:ctx.institutionId,periodId:ctx.periodId,institution:ctx.institution,view:"personal",date:e.targetDate,day:e.targetDate,student};
 }).filter(Boolean);
}
export function noticeTime(v){try{if(v?.toMillis)return v.toMillis();if(v?.seconds!==undefined)return v.seconds*1000;if(typeof v==="string")return Date.parse(v)||0;return 0;}catch{return 0;}}
export function mergeNotices(items,readIds){
 const map=new Map();
 for(const n of items)if(n?.id)map.set(n.id,{...n,read:readIds.has(n.id)});
 return [...map.values()].sort((a,b)=>Number(a.read)-Number(b.read)||noticeTime(b.date)-noticeTime(a.date)||a.id.localeCompare(b.id));
}
