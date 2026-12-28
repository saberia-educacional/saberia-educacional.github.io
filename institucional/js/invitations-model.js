// SABERIA Institucional V5.3.1 — validate a spreadsheet before any write.
import {readXlsx,writeXlsx} from '../../avalia/js/xlsx-local.js?v=5.3.1';
export const MAX_ROWS=250;
export const HEADERS=['Nome','E-mail','Perfil institucional','Período letivo','Turma'];
export const ROLES={professor:'Professor',estudante:'Estudante',responsavel:'Responsável',profissional:'Profissional'};
export const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
const aliases={
 name:['nome','nome completo','nome do membro'],
 email:['e-mail','email','endereco de e-mail','endereco de email'],
 role:['perfil','perfil institucional','funcao','papel'],
 period:['periodo','periodo letivo','id do periodo'],
 className:['turma','id da turma']
};
export const cleanEmail=s=>String(s??'').trim().toLowerCase();
export const validEmail=s=>typeof s==='string'&&s.length<=160&&/^[^\s@<>(),;:\[\]"]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(s);
export function roleOf(s){const f=fold(s);const roles={professor:'professor','professor / educador':'professor',estudante:'estudante',aluno:'estudante',aluna:'estudante',responsavel:'responsavel','familiar / responsavel':'responsavel',profissional:'profissional'};return Object.hasOwn(roles,f)?roles[f]:'';}
const clean=(s)=>String(s??'').trim();
export function catalogFrom(periods){
 return periods.filter(p=>p.status==='aberto').map(p=>({id:p.id,name:p.name,classes:Array.from(p.classes||[],(c,index)=>({id:c?.id,name:c?.name,index})).filter(c=>typeof c.id==='string'&&c.id.length>0&&c.id.length<=160&&!c.id.includes('/')&&typeof c.name==='string'&&c.name.trim()&&c.name.length<=200)})).filter(p=>typeof p.id==='string'&&p.id.length<=102&&/^p_[a-z0-9_]+$/.test(p.id)&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=80).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
const matches=(items,v)=>{const exact=items.filter(x=>x.id===v);return exact.length?exact:items.filter(x=>fold(x.name)===fold(v));};
export function resolvePrelink(catalog,period,className,role,defaultPeriod=''){
 if(!className&&!period)return null;
 if(role!=='estudante')throw Error('Pré-vínculo de turma permitido somente para Estudante.');
 if(!className)throw Error('Informe a turma ou deixe período e turma vazios.');
 const periodValue=period||defaultPeriod||(catalog.length===1?catalog[0].id:'');
 if(!periodValue)throw Error('Informe o período letivo ou selecione o período padrão.');
 const periods=matches(catalog,periodValue);
 if(periods.length!==1)throw Error(periods.length?'Período ambíguo. Use o ID da aba Turmas.':'Período letivo não encontrado ou encerrado.');
 const p=periods[0],cs=matches(p.classes,className);
 if(cs.length!==1)throw Error(cs.length?'Turma ambígua. Use o ID da turma.':'Turma não encontrada no período selecionado.');
 const c=cs[0];return {periodId:p.id,periodName:p.name,classId:c.id,className:c.name,classIndex:c.index};
}
export async function parseInvitationFile(file){return readXlsx(await file.arrayBuffer(),globalThis.DOMParser,{sheetNames:['convites','membros'],includeImages:false,maxRows:265,maxRowsMessage:'Use até 250 membros por planilha.',missingSheetMessage:'Não encontrei a aba Convites. Utilize a planilha-modelo.'});}
export function validateInvitations(book,{catalog=[],members=[],invitations=[],email='',defaultPeriod=''}={}){
 const rows=book.questions||[];let header=null;
 for(const r of rows.slice(0,12)){const map={};for(const [i,v] of r.cells.entries()){for(const [key,names] of Object.entries(aliases))if(names.includes(fold(v))){if(Object.hasOwn(map,key))throw Error('Cabeçalho repetido: '+v+'.');map[key]=i;}}
 if(Object.hasOwn(map,'email')&&Object.hasOwn(map,'role')){header={line:r.line,map};if(r.errors?.length)throw Error('Cabeçalho inválido.');break;}}
 if(!header)throw Error('Cabeçalhos E-mail e Perfil institucional não encontrados. Use a planilha-modelo.');
 const body=rows.filter(r=>r.line>header.line);if(!body.length)throw Error('Nenhum convite preenchido.');if(body.length>MAX_ROWS)throw Error('Limite de 250 membros por planilha.');
 const active=new Set(members.filter(m=>m.status==='ativo').map(m=>cleanEmail(m.userEmail))),pending=new Set(invitations.filter(i=>i.status==='pendente').map(i=>cleanEmail(i.email))),seen=new Set();
 return body.map(r=>{
  const get=k=>clean(r.cells[header.map[k]]),name=get('name'),address=cleanEmail(get('email')),role=roleOf(get('role')),period=get('period'),className=get('className');
  const errors=Array.from(r.errors||[]);let prelink=null,duplicate='';
  if(name.length>100)errors.push('Nome com mais de 100 caracteres.');
  if(!validEmail(address))errors.push('E-mail inválido.');
  if(address===cleanEmail(email))errors.push('O gestor não pode convidar a própria conta.');
  if(!role)errors.push('Perfil institucional inválido.');
  if(period.length>200||className.length>200)errors.push('Período ou turma excede 200 caracteres.');
  if(role){try{prelink=resolvePrelink(catalog,period,className,role,defaultPeriod);}catch(e){errors.push(e.message);}}
  if(validEmail(address)){
   if(active.has(address))duplicate='Já possui vínculo institucional ativo.';
   else if(pending.has(address))duplicate='Já possui convite pendente.';
   else if(seen.has(address))duplicate='E-mail repetido na planilha.';
   if(!errors.length&&!duplicate)seen.add(address);
  }
  return {line:r.line,name,email:address,role,period,className,prelink,errors,duplicate,selected:!errors.length&&!duplicate,state:errors.length?'inválido':duplicate?'duplicado':'válido'};
 });
}
export async function invitationTemplate(catalog){
 const guide=[['Instruções'],['Preencha a aba Convites (até 250 membros).'],['Nome é opcional; a conta do destinatário define o nome oficial.'],['E-mail e perfil institucional são obrigatórios. Perfis: Professor, Estudante, Responsável, Profissional.'],['Período letivo e Turma são opcionais e aceitos somente para Estudante. Copie os nomes/IDs da aba Turmas.'],['Para evitar ambiguidades, use os IDs quando houver nomes repetidos.'],['O vínculo com a turma só é criado após a aceitação do convite e aprovação da conta.'],['Não use fórmulas do Excel nem dados de menores além do necessário.']];
 const classes=[['Período letivo','ID do período','Turma','ID da turma'],...catalog.flatMap(p=>p.classes.map(c=>[p.name,p.id,c.name,c.id]))];
 return writeXlsx([{name:'Convites',rows:[HEADERS],widths:[30,40,24,26,26],filter:true,freeze:true},{name:'Turmas',rows:classes,widths:[28,28,30,30],freeze:true,filter:true},{name:'Instruções',rows:guide,widths:[100]}]);
}
export async function invitationReport(rows){
 return writeXlsx([{name:'Relatório',rows:[['Linha','Nome','E-mail','Perfil','Período','Turma','Situação','Detalhes'],...rows.map(r=>[r.line,r.name,r.email,ROLES[r.role]||r.role,r.prelink?.periodName||r.period,r.prelink?.className||r.className,r.state,r.outcome||[...r.errors,r.duplicate].filter(Boolean).join(' | ')])],widths:[10,26,38,20,23,23,23,65],filter:true,freeze:true}]);
}
