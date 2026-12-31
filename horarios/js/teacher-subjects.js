// V22: associação pedagógica por ID, independente de turmas ou cargas.
export const catalogNorm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const asList=v=>Array.isArray(v)?v:[];
const unique=v=>[...new Set(v)];
const sortName=(a,b)=>String(a.name||"").localeCompare(String(b.name||""),"pt-BR",{sensitivity:"base"})||String(a.id).localeCompare(String(b.id));
/** Lista em uma célula: | é separador explícito prioritário; sem ele, vírgula,
 * ponto e vírgula, ou quebra de linha. Aspas duplas protegem um nome inteiro.
 * Mantém campos vazios para alinhamento opcional das abreviaturas. */
export function splitCatalogList(value){
 const raw=String(value??"").trim();
 if(!raw)return [];
 let inQuotes=false,hasPipe=false;
 for(let i=0;i<raw.length;i++){
  if(raw[i]==='"'){if(inQuotes&&raw[i+1]==='"'){i++;continue;}inQuotes=!inQuotes;}
  else if(raw[i]==="|"&&!inQuotes)hasPipe=true;
 }
 if(inQuotes)throw Error("aspas não encerradas na lista de disciplinas/siglas.");
 const parts=[];let field="",q=false,closed=false;
 const isSeparator=c=>c==="|"||(c==="\n"||c==="\r")||(!hasPipe&&(c===","||c===";"));
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(q){
   if(c==='"'){if(raw[i+1]==='"'){field+='"';i++;}else{q=false;closed=true;}}
   else field+=c;
  }else if(isSeparator(c)){
   if(c==="\r"&&raw[i+1]==="\n")i++;
   parts.push(field.trim());field="";closed=false;
  }else if(c==='"'&&!field.trim()&&!closed){field="";q=true;}
  else if(closed){if(!/\s/.test(c))throw Error("lista de disciplinas/siglas com aspas inválidas.");}
  else field+=c;
 }
 if(q)throw Error("aspas não encerradas na lista de disciplinas/siglas.");
 parts.push(field.trim());
 return parts;
}
export function legacySubjectIds(s,t){
 const raw=typeof t?.subjects==="string"?t.subjects:"";
 if(!raw.trim())return [];
 // Uma correspondência exata evita separar um nome de disciplina que contém vírgula.
 const exact=asList(s.subjects).filter(sub=>catalogNorm(sub.name)===catalogNorm(raw));
 if(exact.length===1)return [exact[0].id];
 let names=[];try{names=splitCatalogList(raw).filter(Boolean);}catch{return [];}
 return unique(names.flatMap(n=>{
  const matches=asList(s.subjects).filter(sub=>catalogNorm(sub.name)===catalogNorm(n));
  return matches.length===1?[matches[0].id]:[];
 }));
}
export function linkedSubjectIds(s,t){
 const ids=Array.isArray(t?.subjectIds)?t.subjectIds.filter(id=>typeof id==="string"):legacySubjectIds(s,t);
 const valid=new Set(asList(s.subjects).map(sub=>sub.id));
 return unique(ids.filter(id=>valid.has(id)));
}
export function linkTeacherSubject(s,t,id){
 if(!asList(s.subjects).some(sub=>sub.id===id))throw Error("Disciplina não encontrada para associação.");
 // Não altera campos legados ou referências não relacionadas ao novo vínculo.
 const ids=Array.isArray(t.subjectIds)?unique(t.subjectIds.filter(v=>typeof v==="string")):linkedSubjectIds(s,t);
 const added=!ids.includes(id);
 if(added)ids.push(id);
 // Consolida a representação por ID mesmo se o vínculo já era reconhecido pelo texto legado.
 if(!Array.isArray(t.subjectIds)||added)t.subjectIds=ids;
 return added;
}
export function associatedSubjects(s,t){
 const ids=new Set(linkedSubjectIds(s,t));
 return asList(s.subjects).filter(sub=>ids.has(sub.id)).sort(sortName);
}
export function associatedTeachers(s,sub){
 return asList(s.teachers).filter(t=>linkedSubjectIds(s,t).includes(sub?.id)).sort(sortName);
}
export function teacherLabel(s,t){
 const homonym=asList(s.teachers).some(other=>other.id!==t.id&&catalogNorm(other.name)===catalogNorm(t.name));
 return homonym&&t.registration?String(t.name)+" — "+t.registration:String(t.name||"");
}
export function subjectLabel(sub){return String(sub?.name||"")+(sub?.code?" ("+sub.code+")":"");}
// Sugestão: inclui vínculos explícitos e experiência já registrada no período.
// Não restringe o planejamento nem modifica a distribuição curricular.
export function suggestedSubjectIds(s,t){
 if(!t)return [];
 const ids=linkedSubjectIds(s,t);
 return unique([...ids,...asList(s.subjects).filter(sub=>sub.teacherId===t.id).map(sub=>sub.id),
  ...asList(s.curriculum).filter(r=>r.teacherId===t.id).map(r=>r.subjectId),
  ...asList(s.lessons).filter(r=>r.teacherId===t.id).map(r=>r.subjectId)]);
}
function optionList(list,chosen,display,preferred,firstLabel,otherLabel){
 const selected=String(chosen??"");
 const options=arr=>arr.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===selected?' selected':'')+'>'+esc(display(x))+'</option>').join("");
 const first=list.filter(x=>preferred.has(x.id)),other=list.filter(x=>!preferred.has(x.id));
 return '<option value=""'+(!selected?' selected':'')+'>Selecione</option>'+
  (first.length?'<optgroup label="'+esc(firstLabel)+'">'+options(first)+'</optgroup>'+(other.length?'<optgroup label="'+esc(otherLabel)+'">'+options(other)+'</optgroup>':''):options(list));
}
export function subjectOptions(s,teacherId,selected){
 const t=asList(s.teachers).find(x=>x.id===teacherId);
 return optionList([...asList(s.subjects)].sort(sortName),selected,subjectLabel,new Set(suggestedSubjectIds(s,t)),"Disciplinas associadas / já atribuídas","Demais disciplinas");
}
export function teacherOptions(s,subjectId,selected){
 const preferred=new Set(asList(s.teachers).filter(t=>suggestedSubjectIds(s,t).includes(subjectId)).map(t=>t.id));
 return optionList([...asList(s.teachers)].sort(sortName),selected,t=>teacherLabel(s,t),preferred,"Professores associados / já atribuídos","Demais professores");
}
// Preserve a opção selecionada, inclusive quando não está entre as sugestões.
export function refreshSubjectTeacherOptions(s,teacher,subject){
 if(!teacher||!subject)return;
 const t=teacher.value,sub=subject.value;
 subject.innerHTML=subjectOptions(s,t,sub);
 teacher.innerHTML=teacherOptions(s,sub,t);
 subject.value=asList(s.subjects).some(x=>x.id===sub)?sub:"";
 teacher.value=asList(s.teachers).some(x=>x.id===t)?t:"";
}
export function associationFields(s,t={}){
 const selected=new Set(linkedSubjectIds(s,t)),items=[...asList(s.subjects)].sort(sortName);
 return '<div class="form-field" style="grid-column:1/-1"><label>Disciplinas associadas ao professor</label>'+
 (items.length?'<input id="teacherSubjectSearch" class="field" type="search" placeholder="Pesquisar disciplinas..." aria-label="Pesquisar disciplinas">'+
  '<div id="teacherSubjectChoices" class="planning-scroll" style="max-height:190px;overflow:auto;border:1px solid var(--line,#dce4ed);border-radius:8px;padding:8px">'+
  items.map(sub=>'<label class="inline-check" style="display:flex;align-items:center;gap:8px;padding:4px 0" data-teacher-subject-option><input type="checkbox" name="associatedSubjectIds" value="'+esc(sub.id)+'"'+(selected.has(sub.id)?' checked':'')+'> '+esc(subjectLabel(sub))+'</label>').join("")+'</div>'+
  '<small>Marque os componentes que o docente pode lecionar. Esta seleção não atribui turmas nem aulas.</small>':
  '<small>Cadastre as disciplinas primeiro ou use a importação de professores e disciplinas.</small>')+
 (!Array.isArray(t.subjectIds)&&typeof t.subjects==="string"&&t.subjects.trim()?'<small>Descrição anterior (preservada): '+esc(t.subjects)+'</small>':'')+'</div>';
}
export function associationSelection(s,form){
 const ids=unique(form.getAll("associatedSubjectIds").map(String));
 const known=new Set(asList(s.subjects).map(sub=>sub.id));
 if(ids.some(id=>!known.has(id)))throw Error("A seleção contém disciplina não cadastrada. Reabra a edição.");
 return ids;
}
export function unlinkDeletedSubject(s,id){
 for(const t of asList(s.teachers)){
  const had=linkedSubjectIds(s,t).includes(id);
  if(had||Array.isArray(t.subjectIds)&&t.subjectIds.includes(id)){
   const source=Array.isArray(t.subjectIds)?t.subjectIds:linkedSubjectIds(s,t);
   t.subjectIds=unique(source.filter(v=>v!==id));
  }
 }
}
