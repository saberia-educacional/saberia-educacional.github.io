// Importação local de planilhas — nenhum arquivo ou credencial é enviado
// a serviços externos. O app grava apenas o resultado revisado, via commit.
import {dayKey,SHIFT_LABELS,teacherLimit,teacherShifts,slotShift,eligible,hardIssues,lessonKey,effectiveCurriculum} from "./planner.js?v=19.3";
import {splitCatalogList,linkTeacherSubject,associatedSubjects,subjectLabel} from "./teacher-subjects.js?v=22";
const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
const clean=v=>String(v??"").trim();
export const WEEK=["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"];
export const HEADERS=["Nome","Matrícula","Disciplina","Abreviatura da disciplina","Aulas semanais por turma","Turmas","Carga máxima docente",...SHIFT_LABELS,...WEEK];
export const TEMPLATE_ROWS=[HEADERS,["Ana Martins","DOC001","Matemática","MAT","4","Turma A | Turma B","20","X","","","X","X","X","X","X","",""],["Ana Martins","DOC001","Estatística","EST","2","Turma A","20","X","","","X","X","X","X","X","",""],["Carlos Souza","DOC002","Português","PORT","3","Turma B","12","X","X","","X","","X","X","X","",""]];
// Duas modalidades: cadastro docente sem atribuições e importação tradicional.
export const IMPORT_MODES=["registry","assignments"];
const ASSIGNMENT_COLUMNS=["Aulas semanais por turma","Turmas"];
const REGISTRY_OPTIONAL_COLUMNS=["Disciplina","Abreviatura da disciplina",...ASSIGNMENT_COLUMNS];
export const REGISTRY_HEADERS=["Nome","Matrícula","Disciplinas","Abreviaturas das disciplinas","Carga máxima docente",...SHIFT_LABELS,...WEEK];
export const REGISTRY_TEMPLATE_ROWS=[REGISTRY_HEADERS,
 ["Ana Martins","DOC001","Matemática I, Matemática II","MAT I, MAT II","20","X","","","X","X","X","X","X","",""],
 ["Carlos Souza","DOC002","Matemática I | Estatística","MAT I | EST","12","X","X","","X","","X","X","X","",""]];
export function importTemplate(mode){
 if(mode==="registry")return {headers:REGISTRY_HEADERS,example:REGISTRY_TEMPLATE_ROWS,suffix:"cadastro-disciplinas"};
 if(mode==="assignments")return {headers:HEADERS,example:TEMPLATE_ROWS,suffix:"atribuicoes"};
 throw Error("Selecione uma modalidade válida.");
}
export function csvEncode(rows){
 return "\uFEFF"+rows.map(r=>r.map(v=>{let t=String(v??"");if(/^[\t\r\n ]*[=+\-@]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';}).join(";")).join("\r\n");
}
export function parseCSV(text){
 text=String(text).replace(/^\uFEFF/,"");
 let counts={";":0,",":0,"\t":0},quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){i++;continue;}quoted=!quoted;}
  else if(!quoted&&(c==="\r"||c==="\n"))break;
  else if(!quoted&&c in counts)counts[c]++;
 }
 const delim=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0],rows=[];
 let field="",row=[],q=false,closed=false;
 const push=()=>{row.push(field);field="";closed=false;if(row.length>100)throw Error("Planilha com colunas demais.");};
 const flush=()=>{push();rows.push(row);row=[];if(rows.length>2001)throw Error("Limite de 2.000 linhas por importação.");};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{q=false;closed=true;}}else field+=c;}
  else if(c===delim)push();
  else if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;flush();}
  else if(c==='"'&&!field&&!closed)q=true;
  else if(closed&&!/\s/.test(c))throw Error("CSV com aspas ou separador inválido.");
  else if(!closed)field+=c;
  if(field.length>12000)throw Error("Célula muito longa.");
 }
 if(q)throw Error("CSV com campo entre aspas não encerrado.");
 if(row.length||field.length)flush();
 return rows;
}
const MAX_XML=12*1024*1024,MAX_FILE=8*1024*1024;
const utf8=new TextDecoder("utf-8",{fatal:true});
// Leitor ZIP restrito a XML do Excel (.xlsx), sem execução de macros/fórmulas.
function zipReader(buffer){
 const bytes=new Uint8Array(buffer),d=new DataView(buffer);
 let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(d.getUint32(i,true)===0x06054b50&&i+22+d.getUint16(i+20,true)===bytes.length){end=i;break;}
 if(end<0)throw Error("Arquivo Excel inválido (ZIP incompleto).");
 const count=d.getUint16(end+10,true),size=d.getUint32(end+12,true),base=d.getUint32(end+16,true);
 if(count>2000||base+size>end||d.getUint16(end+4,true)||d.getUint16(end+6,true))throw Error("Estrutura Excel não suportada.");
 let pos=base;const members=new Map();
 for(let i=0;i<count;i++){
  if(pos+46>bytes.length||d.getUint32(pos,true)!==0x02014b50)throw Error("Diretório ZIP inválido.");
  const flags=d.getUint16(pos+8,true),method=d.getUint16(pos+10,true),compressed=d.getUint32(pos+20,true),uncompressed=d.getUint32(pos+24,true),nl=d.getUint16(pos+28,true),ex=d.getUint16(pos+30,true),comment=d.getUint16(pos+32,true),offset=d.getUint32(pos+42,true);
  if(pos+46+nl+ex+comment>base+size)throw Error("Diretório ZIP truncado.");
  const name=utf8.decode(bytes.subarray(pos+46,pos+46+nl));if(members.has(name))throw Error("Nome ZIP duplicado.");
  members.set(name,{flags,method,compressed,uncompressed,offset});pos+=46+nl+ex+comment;
 }
 async function xml(name,optional=false){
  const f=members.get(name);if(!f){if(optional)return null;throw Error("Arquivo Excel sem "+name+".");}
  if((f.flags&1)||![0,8].includes(f.method)||f.uncompressed>MAX_XML||f.compressed>MAX_FILE||f.offset+30>bytes.length||d.getUint32(f.offset,true)!==0x04034b50)throw Error("Conteúdo Excel protegido ou muito grande.");
  const start=f.offset+30+d.getUint16(f.offset+26,true)+d.getUint16(f.offset+28,true);
  if(start+f.compressed>bytes.length)throw Error("Arquivo Excel truncado.");
  let output=bytes.subarray(start,start+f.compressed);
  if(f.method===8){
   if(typeof DecompressionStream==="undefined")throw Error("Seu navegador não permite abrir XLSX. Salve a planilha como CSV.");
   const reader=new Blob([output]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
   const chunks=[];let len=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>MAX_XML||len>f.uncompressed)throw Error("Conteúdo Excel excede o limite.");chunks.push(value);}}
   finally{await reader.cancel().catch(()=>{});}
   output=new Uint8Array(len);let i=0;for(const c of chunks){output.set(c,i);i+=c.length;}
  }
  if(output.length!==f.uncompressed)throw Error("Tamanho inválido no arquivo Excel.");
  const value=utf8.decode(output);
  if(/<!DOCTYPE|<!ENTITY/i.test(value))throw Error("XML não suportado.");
  return value;
 }
 return {xml};
}
const local=(dom,name)=>Array.from(dom.getElementsByTagNameNS("*",name));
function xmlDOM(text){
 const doc=new DOMParser().parseFromString(text,"application/xml");
 if(local(doc,"parsererror").length)throw Error("XML do Excel inválido.");
 return doc;
}
function cellIndex(ref){const m=/^([A-Z]+)\d+$/.exec(ref||"");if(!m)return -1;let n=0;for(const c of m[1])n=n*26+c.charCodeAt(0)-64;return n-1;}
function sheetPath(target){
 const p=target.startsWith("/")?target.slice(1):"xl/"+target;
 if(!/^xl\/[a-zA-Z0-9_./-]+\.xml$/.test(p)||p.split("/").includes(".."))throw Error("Planilha Excel externa ou não suportada.");
 return p;
}
export async function parseXLSX(buffer,parseXML=xmlDOM){
 const z=zipReader(buffer),workbook=parseXML(await z.xml("xl/workbook.xml")),rel=parseXML(await z.xml("xl/_rels/workbook.xml.rels"));
 const sheet=local(workbook,"sheet")[0];if(!sheet)throw Error("Nenhuma aba encontrada.");
 const id=sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||sheet.getAttribute("r:id");
 const relationship=local(rel,"Relationship").find(x=>x.getAttribute("Id")===id);
 if(!relationship||relationship.getAttribute("TargetMode")==="External")throw Error("Aba Excel inválida.");
 const sheetDoc=parseXML(await z.xml(sheetPath(relationship.getAttribute("Target"))));
 const sharedXML=await z.xml("xl/sharedStrings.xml",true),shared=sharedXML?local(parseXML(sharedXML),"si").map(x=>local(x,"t").map(t=>t.textContent).join("")):[];
 const rows=[];let previous=0;
 for(const row of local(sheetDoc,"row")){
  const n=Number(row.getAttribute("r")||previous+1);
  if(!Number.isInteger(n)||n<=previous||n>2001)throw Error("Limite de 2.000 linhas por importação.");
  while(rows.length<n-1)rows.push([]);
  const values=[];let fallback=0;
  for(const cell of local(row,"c")){
   const ref=cell.getAttribute("r");let index=ref?cellIndex(ref):fallback;fallback=index+1;
   if(index<0||index>=100)throw Error("Planilha com colunas demais.");
   if(local(cell,"f").length)throw Error("A planilha contém fórmulas. Cole os valores antes de importar.");
   const type=cell.getAttribute("t"),valueNode=local(cell,"v")[0],raw=valueNode?.textContent||"";
   if(type==="s"&&!valueNode){values[index]="";}
   else if(type==="s"){const idx=Number(raw);if(!Number.isInteger(idx)||idx<0||idx>=shared.length)throw Error("Texto compartilhado inválido.");values[index]=shared[idx];}
   else if(type==="inlineStr")values[index]=local(cell,"t").map(t=>t.textContent).join("");
   else if(type==="e")throw Error("Célula com erro do Excel.");
   else values[index]=raw;
   if(String(values[index]).length>12000)throw Error("Célula muito longa.");
  }
  rows.push(Array.from({length:values.length},(_,i)=>values[i]??""));previous=n;
 }
 return rows;
}
export async function readTeacherFile(file){
 if(!file||file.size>MAX_FILE)throw Error("Selecione um arquivo de até 8 MB.");
 const bytes=await file.arrayBuffer();
 if(/\.xlsx$/i.test(file.name))return parseXLSX(bytes);
 if(!/\.(csv|tsv|txt)$/i.test(file.name))throw Error("Use .xlsx ou .csv (arquivos .xls antigos devem ser convertidos).");
 let text;try{text=utf8.decode(bytes);}catch{text=new TextDecoder("windows-1252").decode(bytes);}
 return parseCSV(text);
}
const aliases={
 "Nome":["nome","professor","nome do professor","nome completo"],
 "Matrícula":["matricula","identificacao","registro"],
 "Disciplina":["disciplina","disciplinas","componente curricular","componentes curriculares"],
 "Abreviatura da disciplina":["abreviatura da disciplina","abreviaturas das disciplinas","abreviaturas","abreviatura","siglas das disciplinas","sigla da disciplina","siglas","sigla","codigo da disciplina"],
 "Aulas semanais por turma":["aulas semanais por turma","aulas semanais","carga horaria da disciplina","carga semanal da disciplina","carga horaria"],
 "Turmas":["turmas","turma","turmas que ministra aula"],
 "Carga máxima docente":["carga maxima docente","carga maxima semanal","carga docente semanal"],
 "Matutino":["matutino","manha"],"Vespertino":["vespertino","tarde"],"Noturno":["noturno","noite"],
 ...Object.fromEntries(WEEK.map(d=>[d,[norm(d),norm(d)+"-feira",norm(d)+" feira"]]))
};
function parseRows(rows,mode="assignments"){
 const registry=mode==="registry";
 if(!rows.length)throw Error("A planilha está vazia.");
 const header=rows[0].map(norm),cols=new Map();
 for(const h of HEADERS){
  const positions=header.map((v,i)=>aliases[h].includes(v)?i:-1).filter(i=>i>=0);
  if(positions.length>1)throw Error("Coluna duplicada: "+h+".");
  if(positions.length)cols.set(h,positions[0]);else if(!["Matrícula","Carga máxima docente","Abreviatura da disciplina",...(registry?REGISTRY_OPTIONAL_COLUMNS:[])].includes(h))throw Error("Coluna obrigatória ausente: "+h+". Baixe o modelo.");
 }
 const results=[],errors=[];
 for(let index=1;index<rows.length;index++){
  const cells=rows[index];if(!cells.some(x=>clean(x)))continue;
  const get=h=>clean(cells[cols.get(h)]);
  const at="Linha "+(index+1)+": ";
  const name=get("Nome"),registration=get("Matrícula"),subject=get("Disciplina"),code=get("Abreviatura da disciplina"),rawLoad=get("Aulas semanais por turma"),load=Number(rawLoad);
  const classes=[...new Set(get("Turmas").split(/\|/).map(clean).filter(Boolean))];
  const limitRaw=get("Carga máxima docente"),limit=limitRaw===""?null:Number(limitRaw);
  const checked=h=>{const v=norm(get(h));if(v!==""&&v!=="x")errors.push(at+h+" deve conter X ou ficar em branco.");return v==="x";};
  const shifts=SHIFT_LABELS.filter(checked),days=WEEK.filter(checked).map(dayKey);
  if(!name)errors.push(at+"informe o nome do professor.");
  if(!registry&&(!subject||!classes.length))errors.push(at+"informe disciplina e turmas (ou selecione Cadastro de professores e disciplinas se ainda não definiu as atribuições).");
  if(name.length>150||registration.length>80||(!registry&&(subject.length>150||classes.some(c=>c.length>150))))errors.push(at+"nome, matrícula, turma ou disciplina muito longo.");
  if(!registry&&code.length>30)errors.push(at+"abreviatura da disciplina deve conter até 30 caracteres.");
  if(!registry&&(!/^\d+$/.test(rawLoad)||!Number.isInteger(load)||load<1||load>100))errors.push(at+"aulas semanais por turma deve ser inteiro de 1 a 100.");
  if(limitRaw!==""&&(!/^\d+$/.test(limitRaw)||!Number.isInteger(limit)||limit<0||limit>1000))errors.push(at+"carga máxima deve ser inteiro de 0 a 1000 ou vazia.");
  if(!shifts.length||!days.length)errors.push(at+"marque pelo menos um turno e um dia com X.");
  let disciplines=[];
  if(registry){
   try{
    const names=splitCatalogList(subject),codes=splitCatalogList(code);
    if(names.length>100)throw Error("informe no máximo 100 disciplinas por linha.");
    if(names.some(n=>!n))throw Error("lista de disciplinas contém um item vazio; confira os separadores.");
    if(names.some(n=>n.length>150))throw Error("cada nome de disciplina deve ter até 150 caracteres.");
    if(codes.some(c=>c.length>30))throw Error("cada abreviatura deve ter até 30 caracteres.");
    if(code&&codes.length!==names.length)throw Error("quando informar siglas, use a mesma quantidade e ordem das disciplinas. Deixe toda a célula vazia se não as informou, ou use separadores | com posições vazias.");
    disciplines=names.map((name,i)=>({name,code:codes[i]||""}));
   }catch(error){errors.push(at+error.message);}
  }
  results.push({line:index+1,name,registration,subject,code,classes,load,limit,shifts,days,disciplines,ignoredAssignments:registry&&ASSIGNMENT_COLUMNS.some(h=>get(h)!=="")});
 }
 if(!results.length)errors.push("Nenhuma linha de cadastro preenchida.");
 return {results,errors};
}
const COLORS=["#dce8ff","#d8f4ed","#f9e2b9","#f4d8e9","#e4dfff","#d6ecec","#f5e6b9","#efdce0"];
// A matrícula é o identificador primário. Homônimos com identificadores
// distintos são mantidos separados e destacados na prévia, nunca mesclados.
export function prepareRegistryImport(s,rows){
 const {results,errors}=parseRows(rows,"registry"),warnings=[];
 if(errors.length)return {mode:"registry",errors,warnings,summary:[],rows:[]};
 const next=structuredClone(s);
 const initial=new Map(s.teachers.map(t=>[t.id,t])),seen=new Map(),newIds=new Set();
 const newSubjects=new Set(),existingSubjects=new Set(),changedSubjects=new Set(),newLinks=new Set(),seenLinks=new Set();
 // Associação aditiva: preserva disciplinas já vinculadas, mesmo em arquivo parcial.
 const associate=(r,t)=>{
  const at="Linha "+r.line+": ";
  for(const entry of r.disciplines){
   const matches=next.subjects.filter(sub=>norm(sub.name)===norm(entry.name));
   if(matches.length>1){errors.push(at+"disciplina ambígua: "+entry.name+". Revise os cadastros existentes.");continue;}
   let sub=matches[0];
   if(!sub){
    sub={id:crypto.randomUUID(),name:entry.name,code:entry.code,workload:"",teacherId:"",color:COLORS[next.subjects.length%COLORS.length]};
    next.subjects.push(sub);newSubjects.add(sub.id);
   }else if(!newSubjects.has(sub.id))existingSubjects.add(sub.id);
   if(entry.code){
    if(clean(sub.code)&&norm(sub.code)!==norm(entry.code)){
     errors.push(at+"abreviatura conflitante para "+sub.name+": "+sub.code+" / "+entry.code+".");continue;
    }
    if(!clean(sub.code)){sub.code=entry.code;if(!newSubjects.has(sub.id))changedSubjects.add(sub.id);}
   }
   const pair=JSON.stringify([t.id,sub.id]);
   if(!seenLinks.has(pair)){
    if(linkTeacherSubject(next,t,sub.id))newLinks.add(pair);
    seenLinks.add(pair);
   }
  }
 };
 const dates=r=>JSON.stringify([r.shifts,r.days]);
 const ignored=results.filter(r=>r.ignoredAssignments).length;
 if(ignored)warnings.push(ignored+" linha(s) contêm dados de turmas ou aulas por turma. Esses campos são ignorados nesta modalidade; as atribuições permanecem para a distribuição curricular.");
 for(const r of results){
  const at="Linha "+r.line+": ",named=next.teachers.filter(t=>norm(t.name)===norm(r.name));
  let matches=r.registration?next.teachers.filter(t=>norm(t.registration)===norm(r.registration)):[];
  if(matches.length>1){errors.push(at+"matrícula duplicada nos cadastros; revise os registros.");continue;}
  if(matches.length&&norm(matches[0].name)!==norm(r.name)){errors.push(at+"matrícula pertence a outro nome cadastrado.");continue;}
  if(!matches.length){
   if(!r.registration){
    if(named.length>1){errors.push(at+"nome ambíguo; informe a matrícula do professor.");continue;}
    matches=named;
   }else if(named.length===1&&!clean(named[0].registration)){
    // Completa um único cadastro legado sem matrícula.
    matches=named;
   }else if(named.length&&named.some(t=>!clean(t.registration))){
    errors.push(at+"há homônimos sem identificação inequívoca; corrija as matrículas no cadastro antes de importar.");continue;
   }else if(named.length){
    warnings.push(at+r.name+" possui outro cadastro com matrícula diferente. Serão mantidos docentes separados por matrícula; confira se são pessoas distintas.");
   }
  }
  let t=matches[0];
  if(!t){
   t={id:crypto.randomUUID(),name:r.name,registration:r.registration,workload:r.limit??"",shifts:r.shifts.join(", "),availableDays:r.days,unavailable:[]};
   next.teachers.push(t);newIds.add(t.id);
  }
  const previous=seen.get(t.id);
  if(previous){
   if(dates(previous)!==dates(r)||(previous.limit!==null&&r.limit!==null&&previous.limit!==r.limit)||
     (previous.registration&&r.registration&&norm(previous.registration)!==norm(r.registration))){
    errors.push(at+"dados de disponibilidade, matrícula ou carga máxima incompatíveis com a linha "+previous.line+".");continue;
   }
   if(previous.limit===null&&r.limit!==null){previous.limit=r.limit;t.workload=r.limit;}
   if(!previous.registration&&r.registration){previous.registration=r.registration;t.registration=r.registration;}
   warnings.push(at+"mesmo docente da linha "+previous.line+"; cadastro e disciplinas consolidados sem duplicação.");
   associate(r,t);
   continue;
  }
  seen.set(t.id,{...r});
  t.shifts=r.shifts.join(", ");t.availableDays=r.days;
  if(r.limit!==null)t.workload=r.limit;
  if(r.registration&&!t.registration)t.registration=r.registration;
  if(!r.days.some(d=>next.days.some(x=>dayKey(x)===d)))warnings.push(at+"nenhum dia desse professor consta no calendário atual.");
  associate(r,t);
 }
 const existingRows=effectiveCurriculum(next),planRows=[];
 let inserted=0,updated=0,unchanged=0;
 for(const [id,r] of seen){
  const t=next.teachers.find(t=>t.id===id);
  let change="Mantido";
  if(newIds.has(id)){inserted++;change="Novo";}
  else if(JSON.stringify(initial.get(id))!==JSON.stringify(t)){updated++;change="Atualizado";}
  else unchanged++;
  const total=existingRows.filter(x=>x.teacherId===id).reduce((a,x)=>a+Number(x.workload||0),0);
  if(total>teacherLimit(t))warnings.push(t.name+": "+total+" aulas previstas excedem o limite semanal informado ("+teacherLimit(t)+").");
  planRows.push({name:t.name,registration:t.registration||"",limit:t.workload??"",disciplines:associatedSubjects(next,t).map(subjectLabel).join(" | "),shifts:t.shifts,days:WEEK.filter(d=>r.days.includes(dayKey(d))).join(", "),change});
 }
 if(next.lessons.length&&hardIssues(next,next.lessons,existingRows,{requireCurriculum:true}).length)warnings.push("Há apontamentos nas aulas já alocadas considerando os novos cadastros. A grade será mantida; revise a disponibilidade e os horários após importar.");
 if(new TextEncoder().encode(JSON.stringify(next)).length>800000)errors.push("Os dados resultantes excederiam o limite conservador de tamanho desta versão. Divida a importação.");
 return {mode:"registry",errors:[...new Set(errors)],warnings:[...new Set(warnings)],
  summary:[["Linhas preenchidas",results.length],["Professores novos",inserted],["Professores atualizados",updated],["Professores mantidos",unchanged],["Disciplinas novas",newSubjects.size],["Disciplinas existentes",existingSubjects.size],["Siglas preenchidas",changedSubjects.size],["Novas associações",newLinks.size],["Associações mantidas",seenLinks.size-newLinks.size]],
  rows:planRows,...(!errors.length?{state:next}:{})};
}
export function prepareImport(s,rows,mode="assignments"){
 if(mode==="registry")return prepareRegistryImport(s,rows);
 if(mode!=="assignments")throw Error("Selecione uma modalidade válida.");

 const {results,errors}=parseRows(rows);const warnings=[];
 if(errors.length)return {mode:"assignments",errors,warnings,summary:[],rows:[]};
 const next=structuredClone(s);next.curriculum=Array.isArray(next.curriculum)?next.curriculum:[];
 const teachers=new Map(),newTeachers=new Set(),changedTeachers=new Set(),newSubjects=new Set(),changedSubjects=new Set(),seenRows=new Map(),planRows=[];
 const unique=(arr,name)=>arr.filter(x=>norm(x.name)===norm(name));
 const signature=r=>JSON.stringify([r.shifts,r.days]);
 let inserted=0,updated=0,unchanged=0;
 for(const r of results){
  const at="Linha "+r.line+": ";
  let matches=r.registration?next.teachers.filter(t=>norm(t.registration)===norm(r.registration)):[];
  if(matches.length>1){errors.push(at+"matrícula duplicada nos cadastros.");continue;}
  if(matches.length&&norm(matches[0].name)!==norm(r.name)){errors.push(at+"matrícula pertence a outro nome cadastrado.");continue;}
  if(!matches.length){
   const byName=unique(next.teachers,r.name);
   if(byName.length>1){errors.push(at+"professores homônimos; informe uma matrícula já cadastrada.");continue;}
   if(byName.length&&r.registration&&byName[0].registration&&norm(byName[0].registration)!==norm(r.registration)){
    errors.push(at+"nome já cadastrado com outra matrícula; revise o arquivo.");continue;
   }
   matches=byName;
  }
  let t=matches[0];
  if(!t){t={id:crypto.randomUUID(),name:r.name,registration:r.registration,workload:r.limit??"",shifts:r.shifts.join(", "),availableDays:r.days,unavailable:[]};next.teachers.push(t);newTeachers.add(t.id);}
  if(teachers.has(t.id)){
   const prev=teachers.get(t.id);
   if(signature(prev)!==signature(r)||(prev.limit!==null&&r.limit!==null&&prev.limit!==r.limit)||(prev.registration&&r.registration&&norm(prev.registration)!==norm(r.registration))){errors.push(at+"o professor possui disponibilidade, matrícula ou limite diferentes em outra linha.");continue;}
   if(prev.limit===null&&r.limit!==null){prev.limit=r.limit;t.workload=r.limit;}
   if(!prev.registration&&r.registration){prev.registration=r.registration;t.registration=r.registration;}
  }else{
   teachers.set(t.id,{...r});
   const before=JSON.stringify(t);
   t.shifts=r.shifts.join(", ");t.availableDays=r.days;
   if(r.limit!==null)t.workload=r.limit;
   if(r.registration&&!t.registration)t.registration=r.registration;
   if(before!==JSON.stringify(t)&&!newTeachers.has(t.id))changedTeachers.add(t.id);
  }
  if(!r.days.some(d=>next.days.some(x=>dayKey(x)===d)))warnings.push(at+"nenhum dia desse professor consta no calendário atual.");
  if(r.subject.includes(","))warnings.push(at+"o conteúdo de Disciplina será tratado como uma única disciplina. Se houver várias, use uma linha por disciplina.");
  let subjects=unique(next.subjects,r.subject);
  if(subjects.length>1){errors.push(at+"disciplinas homônimas. Revise o cadastro.");continue;}
  if(!subjects.length){const sub={id:crypto.randomUUID(),name:r.subject,code:r.code,workload:"",teacherId:"",color:COLORS[next.subjects.length%COLORS.length]};next.subjects.push(sub);newSubjects.add(sub.id);subjects=[sub];}
  const sub=subjects[0];
  if(r.code){
   if(clean(sub.code)&&norm(sub.code)!==norm(r.code)){errors.push(at+"abreviatura conflitante para "+sub.name+": "+sub.code+" / "+r.code+". Revise a planilha ou o cadastro da disciplina.");continue;}
   if(!clean(sub.code)){sub.code=r.code;if(!newSubjects.has(sub.id))changedSubjects.add(sub.id);}
  }
  for(const name of r.classes){
   const classes=unique(next.classes,name);if(classes.length!==1){errors.push(at+(classes.length?"turma ambígua: ":"turma não cadastrada: ")+name+".");continue;}
   const c=classes[0],key=JSON.stringify([c.id,sub.id]);
   const candidate={classId:c.id,subjectId:sub.id,teacherId:t.id,workload:r.load};
   if(seenRows.has(key)){
    const prev=seenRows.get(key);
    if(prev.teacherId!==t.id||prev.workload!==r.load)errors.push(at+"distribuição repetida com professor ou carga diferente: "+name+" / "+sub.name+".");
    continue;
   }
   seenRows.set(key,candidate);
   const current=next.curriculum.filter(x=>x.classId===c.id&&x.subjectId===sub.id);
   if(current.length>1){errors.push(at+"cadastro curricular duplicado para "+name+" / "+sub.name+".");continue;}
   if(current[0]&&current[0].teacherId!==t.id&&current[0].teacherId){errors.push(at+"a distribuição "+name+" / "+sub.name+" já pertence a outro professor. Altere manualmente antes de importar.");continue;}
   let change="Novo";
   if(current[0]){
    if(current[0].teacherId===t.id&&Number(current[0].workload)===r.load){unchanged++;change="Mantido";}
    else{Object.assign(current[0],candidate);updated++;change="Atualizado";}
   }else{next.curriculum.push(candidate);inserted++;}
   linkTeacherSubject(next,t,sub.id);
   planRows.push({name:t.name,subject:sub.name,subjectCode:sub.code||"",group:c.name,load:r.load,shifts:r.shifts.join(", "),days:r.days.join(", "),change});
   let count=0;for(let day=0;day<next.days.length;day++)for(let slot=0;slot<next.slots.length;slot++)if(eligible(c,t,day,slot,next))count++;
   if(count<r.load)warnings.push(at+c.name+" / "+sub.name+": apenas "+count+" período(s) compatível(is) com o calendário e a disponibilidade informada, para "+r.load+" aulas previstas.");
  }
 }
 // Disciplinas novas com padrão único podem preencher os campos de sugestão;
 // a distribuição explícita por turma é sempre a autoridade.
 for(const sub of next.subjects.filter(x=>newSubjects.has(x.id))){
  const rs=next.curriculum.filter(r=>r.subjectId===sub.id),loads=new Set(rs.map(r=>r.workload)),ts=new Set(rs.map(r=>r.teacherId));
  if(loads.size===1)sub.workload=[...loads][0];if(ts.size===1)sub.teacherId=[...ts][0];
 }
 for(const uid of teachers.keys()){
  const t=next.teachers.find(x=>x.id===uid);const total=next.curriculum.filter(r=>r.teacherId===uid).reduce((a,r)=>a+Number(r.workload||0),0);
  if(total>teacherLimit(t))warnings.push(t.name+": "+total+" aulas previstas excedem o limite semanal informado ("+teacherLimit(t)+").");
 }
 if(next.lessons.length){
  const problem=hardIssues(next,next.lessons,next.curriculum,{requireCurriculum:true});
  if(problem.length)warnings.push("Existem "+problem.length+" apontamento(s) nas aulas atuais após a importação. A grade existente será preservada; revise ou gere uma nova proposta.");
 }
 for(const t of next.teachers){
  if(teachers.has(t.id)&&!newTeachers.has(t.id)&&JSON.stringify(t)!==JSON.stringify(s.teachers.find(x=>x.id===t.id)))changedTeachers.add(t.id);
 }
 if(new TextEncoder().encode(JSON.stringify(next)).length>800000)errors.push("Os dados resultantes excederiam o limite conservador de tamanho desta versão. Reduza o conjunto de cadastros antes de importar.");
 const summary=[["Professores novos",newTeachers.size],["Professores atualizados",changedTeachers.size],["Disciplinas novas",newSubjects.size],["Siglas preenchidas",changedSubjects.size],["Distribuições novas",inserted],["Distribuições atualizadas",updated],["Distribuições mantidas",unchanged]];
 for(const row of planRows)row.subjectCode=next.subjects.find(x=>norm(x.name)===norm(row.subject))?.code||"";
 return {mode:"assignments",errors:[...new Set(errors)],warnings:[...new Set(warnings)],summary,rows:planRows,...(!errors.length?{state:next}:{})};
}
