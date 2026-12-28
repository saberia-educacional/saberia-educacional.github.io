// SABERIA V5.3.2: academic students are independent from Firebase Auth.
import {readXlsx,writeXlsx} from '../../avalia/js/xlsx-local.js?v=5.3.1';
import {fold,cleanEmail,validEmail,roleOf,resolvePrelink} from './invitations-model.js?v=5.3.1';
export const MAX_STUDENTS=500;
export const STUDENT_HEADERS=['Nome','E-mail','Perfil institucional','Período letivo','Turma'];
export const studentId=async email=>'acad_'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cleanEmail(email)))),b=>b.toString(16).padStart(2,'0')).join('');
export async function parseStudentFile(file){
 return readXlsx(await file.arrayBuffer(),globalThis.DOMParser,{sheetNames:['estudantes','alunos','convites','membros'],includeImages:false,maxRows:515,maxRowsMessage:'Use até 500 estudantes por planilha.',missingSheetMessage:'Não encontrei a aba Estudantes ou Convites.'});
}
const aliases={name:['nome','nome completo','nome do estudante','nome do aluno'],email:['e-mail','email','endereco de email','endereco de e-mail'],role:['perfil','perfil institucional'],period:['periodo','periodo letivo','id do periodo'],className:['turma','id da turma']};
export function validateStudents(book,{catalog=[],students=[],enrollments=[],members=[],defaultPeriod='',defaultClass='',email=''}={}){
 let header=null;const source=book.questions||[];
 for(const r of source.slice(0,12)){
  const map={};for(const [i,v] of r.cells.entries())for(const [k,n] of Object.entries(aliases))if(n.includes(fold(v))){if(Object.hasOwn(map,k))throw Error('Cabeçalho repetido: '+v);map[k]=i;}
  if(Object.hasOwn(map,'name')&&Object.hasOwn(map,'email')){if(r.errors?.length)throw Error('Cabeçalho inválido.');header={line:r.line,map};break;}
 }
 if(!header)throw Error('Informe as colunas Nome e E-mail.');
 const body=source.filter(r=>r.line>header.line);if(!body.length||body.length>MAX_STUDENTS)throw Error('Informe de 1 a 500 estudantes.');
 const byEmail=new Map(students.map(s=>[cleanEmail(s.email),s])),active=new Set(members.filter(m=>m.status==='ativo').map(m=>cleanEmail(m.userEmail))),byEnrollment=new Map(enrollments.map(e=>[e.periodId+'|'+e.studentUid,e])),seen=new Set(),seenNames=new Map();
 return body.map(r=>{
  const field=k=>String(r.cells[header.map[k]]??'').trim(),name=field('name'),address=cleanEmail(field('email')),role=field('role'),rawPeriod=field('period'),rawClass=field('className'),errors=[...(r.errors||[])];
  let enrollment=null,duplicate='';const existing=byEmail.get(address);
  if(!name||name.length>200)errors.push('Nome obrigatório, até 200 caracteres.');
  if(!validEmail(address)||address.includes('/'))errors.push('E-mail inválido.');
  if(address===cleanEmail(email))errors.push('E-mail do gestor não permitido.');
  if(role&&roleOf(role)!=='estudante')errors.push('Apenas estudantes podem ser cadastrados.');
  if(rawPeriod.length>200||rawClass.length>200)errors.push('Período ou turma excede 200 caracteres.');
  // Defaults never replace an explicit period or a class from the spreadsheet.
  const p=rawPeriod||defaultPeriod;
  const useDefault=!rawClass&&defaultClass&&(!rawPeriod||catalog.some(x=>x.id===defaultPeriod&&(x.id===rawPeriod||fold(x.name)===fold(rawPeriod))));
  try{enrollment=resolvePrelink(catalog,p,rawClass||(useDefault?defaultClass:''),'estudante',defaultPeriod);if(!enrollment)throw Error('Informe período e turma ou selecione os padrões.');}catch(e){errors.push(e.message);}
  if(existing&&existing.name!==name)errors.push('Já existe cadastro com este e-mail e outro nome. Confira a identidade.');
  if(!existing&&active.has(address))duplicate='Conta institucional ativa: use o vínculo acadêmico existente em Horários, sem duplicar.';
  const key=address+'|'+enrollment?.periodId;
  if(existing&&enrollment&&byEnrollment.has(enrollment.periodId+'|'+existing.studentId))duplicate='Estudante já vinculado neste período. Não será sobrescrito.';
  if(seen.has(key))duplicate='E-mail repetido no mesmo período da planilha.';
  if(seenNames.has(address)&&seenNames.get(address)!==name&&!duplicate)errors.push('Mesmo e-mail com nomes diferentes na planilha.');
  if(!errors.length&&!duplicate){seen.add(key);seenNames.set(address,name);}
  return {line:r.line,name,email:address,enrollment,errors,duplicate,state:errors.length?'inválido':duplicate?'duplicado':'válido',selected:!errors.length&&!duplicate};
 });
}
export async function studentTemplate(catalog){
 return writeXlsx([{name:'Estudantes',rows:[STUDENT_HEADERS],widths:[32,40,24,26,26],filter:true,freeze:true},{name:'Turmas',rows:[['Período letivo','ID do período','Turma','ID da turma'],...catalog.flatMap(p=>p.classes.map(c=>[p.name,p.id,c.name,c.id]))],widths:[26,30,32,30],freeze:true,filter:true},{name:'Instruções',rows:[['Cadastro acadêmico independente'],['Até 500 estudantes. Nome e e-mail obrigatórios (e-mail é identificador; não será enviado convite).'],['Perfil institucional pode ser Estudante ou vazio.'],['Período e turma: use a aba Turmas ou selecione padrões na interface.'],['Se houver e-mail já cadastrado, somente outro período poderá ser vinculado; não há sobrescrita automática.'],['Não use fórmulas, e-mails compartilhados ou dados pessoais desnecessários.']],widths:[100]}]);
}
export async function studentReport(rows){return writeXlsx([{name:'Relatório',rows:[['Linha','Nome','E-mail','Período','Turma','Situação','Detalhes'],...rows.map(r=>[r.line,r.name,r.email,r.enrollment?.periodName||'',r.enrollment?.className||'',r.state,r.outcome||[...r.errors,r.duplicate].filter(Boolean).join(' · ')])],widths:[10,30,40,25,30,24,65],filter:true,freeze:true}]);}
