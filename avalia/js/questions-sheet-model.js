// Avalia+ V5.2 — tabular contract, normalization, validation, and round-trip.
import {normalizeQuestion,Q_TYPES,Q_DIFFICULTIES,Q_VISIBILITY,safeQuestionImage,optionLetter} from './questions-model.js?v=3.1';
import {renderContent} from './math-content.js?v=5.1';
export const SHEET_MAX_ROWS=250;
export const COLUMNS=[
 ['type','Tipo',21],['discipline','Disciplina',23],['statement','Enunciado',58],
 ['option0','Alternativa A',28],['option1','Alternativa B',28],['option2','Alternativa C',28],['option3','Alternativa D',28],['option4','Alternativa E',28],['answer','Gabarito',14],
 ['expectedAnswer','Resposta esperada / critérios',54],['explanation','Resolução / comentário',50],['difficulty','Dificuldade',16],['topic','Conteúdo / assunto',25],['stage','Etapa de ensino',21],['grade','Ano / série / módulo',22],['skill','Habilidade / competência',32],['keywords','Palavras-chave',24],['source','Fonte / referência',39],['visibility','Visibilidade',19],['originalAuthor','Autor(a) original',25],['originalStatus','Situação original',18],['imageKey','Chave da imagem',20],['imageAlt','Descrição da imagem',34]
];
export const HEADERS=COLUMNS.map(c=>c[1]);
export const IMAGE_HEADERS=['Chave da imagem',...Array.from({length:6},(_,i)=>'Dados '+(i+1))];
const clean=s=>String(s??'').trim();
const fold=s=>clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ');
const colKey=s=>fold(s).replace(/[()/_-]+/g,' ').replace(/\s+/g,' ').trim();
const aliases=new Map();
for(const [k,h] of COLUMNS){aliases.set(colKey(h),k);aliases.set(colKey(k),k);}
for(const [key,values] of Object.entries({
 type:['Tipo de questão'],discipline:['Disciplina / área','Disciplina/Área','Área'],statement:['Questão','Enunciado da questão','Pergunta'],answer:['Resposta correta','Gabarito correto','Letra correta'],
 expectedAnswer:['Resposta esperada','Critérios de correção','Resposta discursiva'],explanation:['Resolução','Comentário','Justificativa'],topic:['Conteúdo','Assunto'],stage:['Etapa'],grade:['Ano','Série','Ano / série'],skill:['Habilidade','Competência','BNCC','Habilidade BNCC'],keywords:['Palavras chave'],source:['Fonte','Referência'],originalAuthor:['Autor original','Autor(a)','Autoria original'],originalStatus:['Situação','Status'],imageAlt:['Descrição da figura'],imageKey:['Imagem (chave)']
})){for(const v of values)aliases.set(colKey(v),key);}
for(let i=0;i<5;i++)aliases.set(String.fromCharCode(97+i),'option'+i);
const typeValue=s=>{const v=colKey(s);if(['multipla','multipla escolha','objetiva','me'].includes(v))return 'multipla';if(['vf','v f','verdadeiro falso','verdadeiro ou falso','verdadeiro e falso'].includes(v))return 'vf';if(['discursiva','dissertativa','aberta'].includes(v))return 'discursiva';return '';};
const lookup=(o,k)=>Object.hasOwn(o,k)?o[k]:'';
const difficultyValue=s=>lookup({facil:'facil',media:'media',medio:'media',dificil:'dificil'},fold(s));
const visibilityValue=s=>lookup({pessoal:'pessoal',privada:'pessoal',privado:'pessoal',institucional:'institucional',compartilhada:'institucional',compartilhado:'institucional','pessoal (privada)':'pessoal','institucional (compartilhada)':'institucional'},fold(s));
const truthValue=s=>{const v=fold(s);return ['v','verdadeiro','true','a'].includes(v)?0:['f','falso','false','b'].includes(v)?1:null;};
const escaped=(s,i)=>{let n=0;for(let j=i-1;j>=0&&s[j]==='\\';j--)n++;return n%2!==0;};
// Convert common math delimiters only. Currency R$ and US$ remain ordinary
// text. A whole-cell bare TeX command can be imported as a formula. Existing
// explicit delimiters and formatting are preserved verbatim.
export function normalizeMathCell(value){
 const s=clean(value);let out='',i=0,converted=false;
 while(i<s.length){
  if(s.startsWith('\\(',i)||s.startsWith('\\[',i)){
   const end=s.indexOf(s[i+1]==='('? '\\)':'\\]',i+2);
   if(end<0){out+=s.slice(i);break;}out+=s.slice(i,end+2);i=end+2;continue;
  }
  if(s[i]==='$'&&!escaped(s,i)&&!/[\p{L}\p{N}]/u.test(s[i-1]||'')){
   const block=s[i+1]==='$',delim=block?'$$':'$',a=i+delim.length;
   let end=s.indexOf(delim,a);
   while(end>=0&&(escaped(s,end)||(!block&&s[end+1]==='$')))end=s.indexOf(delim,end+delim.length);
   if(end>=0){
    const body=s.slice(a,end);
    // A bare pair of currency values such as "$ 20 e $ 30" is not math.
    const currency=!block&&(/^\s/.test(body)||/[\p{N}]/u.test(s[end+1]||''));
    if(body.trim()&&(block||(!currency&&!body.includes('\n')))){
     out+=(block?'\\[':'\\(')+body+(block?'\\]':'\\)');i=end+delim.length;converted=true;continue;
    }
   }
  }
  out+=s[i++];
 }
 if(!converted&&!/\\[([]/.test(out)&&/^\\[A-Za-z]+/.test(out)){
  // Bare TeX is accepted only for an entire cell, rather than guesses
  // within mixed natural-language sentences. Invalid formulas are flagged.
  out='\\('+out+'\\)';converted=true;
 }
 const issues=[...renderContent(out).issues];
 const outside=out.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g,'');
 if(/\\(?:frac|dfrac|tfrac|sqrt|pi|alpha|beta|gamma|delta|Delta|theta|Theta|lambda|mu|sigma|Sigma|omega|Omega|times|div|cdot|leq|geq|neq|pm|sum|prod|int|lim|infty|sin|cos|tan|log|ln|left|right|text|mathrm|vec|overline|begin|end|mathbb|rightarrow)\b/.test(outside))
  issues.push('Comando LaTeX fora dos delimitadores. Use \\( ... \\) ou \\[ ... \\] no texto.');
 return {value:out,converted,issues};
}
function rowMap(row,mapping){
 const o={};for(const [col,key] of mapping)o[key]=row.cells[col]??'';return o;
}
export function findHeader(rows){
 for(const r of rows.slice(0,12)){
  const keys=Array.from(r.cells.entries(),([i,s])=>[i,aliases.get(colKey(s))]).filter(x=>x[1]);
  if(['type','discipline','statement'].every(k=>keys.some(x=>x[1]===k))){
   if(new Set(keys.map(x=>x[1])).size!==keys.length)throw Error('Cabeçalhos repetidos na linha '+r.line+'. Use uma coluna por campo.');
   return {line:r.line,mapping:keys};
  }
 }
 throw Error('Não encontrei os cabeçalhos Tipo, Disciplina e Enunciado nas primeiras 12 linhas. Use a planilha-modelo.');
}
export const fingerprint=q=>JSON.stringify([fold(q.type),fold(q.discipline),fold(q.statement)]);
export function parseImageRows(rows){
 const images=new Map();if(!rows?.length)return images;
 const head=rows.find(r=>r.cells.some(v=>colKey(v)===colKey('Chave da imagem'))&&r.cells.some(v=>colKey(v)==='dados 1'));
 if(!head)throw Error('A aba Imagens não contém os cabeçalhos do modelo exportado.');
 const keyCol=head.cells.findIndex(v=>colKey(v)===colKey('Chave da imagem')),cols=Array.from({length:6},(_,i)=>head.cells.findIndex(v=>colKey(v)==='dados '+(i+1)));
 for(const r of rows.filter(r=>r.line>head.line)){
  const key=clean(r.cells[keyCol]);if(!key&&!r.cells.some(v=>clean(v)))continue;
  if(!key||key.length>80||images.has(key))throw Error('Chave de imagem ausente ou repetida na linha '+r.line+' da aba Imagens.');
  if(r.errors?.length)throw Error('Aba Imagens, linha '+r.line+': '+r.errors.join(' '));
  const data=cols.map(i=>i>=0?clean(r.cells[i]):'').join('');
  if(!safeQuestionImage(data))throw Error('Imagem inválida ou excede 120 KB na linha '+r.line+' da aba Imagens.');
  images.set(key,data);
 }
 return images;
}
export function validateWorkbook(workbook,existing=[],currentAuthor=''){
 const rows=workbook.questions,header=findHeader(rows),imageMap=parseImageRows(workbook.images||[]);
 const content=rows.filter(r=>r.line>header.line&&(r.errors?.length||r.cells.some(v=>clean(v))));
 if(content.length>SHEET_MAX_ROWS)throw Error('A planilha contém '+content.length+' linhas preenchidas. Limite de '+SHEET_MAX_ROWS+' questões por importação.');
 if(!content.length)throw Error('A aba de questões está vazia. Preencha uma linha por questão.');
 const seen=new Map(),known=new Set(existing.map(fingerprint)),result=[];
 for(const r of content){
  const o=rowMap(r,header.mapping),errors=[...(r.errors||[])],warnings=[];let converted=0;
  const type=typeValue(o.type),difficulty=clean(o.difficulty)?difficultyValue(o.difficulty):'media',visibility=clean(o.visibility)?visibilityValue(o.visibility):'pessoal';
  if(!type)errors.push('Tipo inválido. Use Múltipla escolha, Verdadeiro/Falso ou Discursiva.');
  if(!difficulty)errors.push('Dificuldade inválida. Use Fácil, Média ou Difícil.');
  if(!visibility)errors.push('Visibilidade inválida. Use Pessoal ou Institucional.');
  const math=(v,label)=>{const a=normalizeMathCell(v);if(a.converted)converted++;for(const issue of a.issues)errors.push(label+': '+issue);return a.value;};
  const statement=math(o.statement,'Enunciado'),alternatives=Array.from({length:5},(_,i)=>math(o['option'+i],'Alternativa '+optionLetter(i))),expectedAnswer=math(o.expectedAnswer,'Resposta esperada'),explanation=math(o.explanation,'Resolução');
  let options=[],correctIndex='';
  if(type==='multipla'){
   const last=alternatives.findLastIndex(Boolean);options=alternatives.slice(0,last+1);
   if(options.length<2||options.some(v=>!v))errors.push('Informe de 2 a 5 alternativas consecutivas, sem lacunas.');
   const a=clean(o.answer).toUpperCase();correctIndex=/^[A-E]$/.test(a)?a.charCodeAt(0)-65:'';
   if(correctIndex===''||correctIndex>=options.length)errors.push('Gabarito inválido. Informe a letra de uma alternativa preenchida (A–E).');
   if(expectedAnswer)errors.push('Resposta esperada é exclusiva de discursivas; use Resolução / comentário para questões objetivas.');
  }else if(type==='vf'){
   if(alternatives.some(Boolean))errors.push('Deixe as colunas Alternativa A–E vazias para verdadeiro/falso.');
   const ans=truthValue(o.answer);correctIndex=ans===null?'':ans;
   if(ans===null)errors.push('Gabarito inválido. Use V/F ou Verdadeiro/Falso.');
   if(expectedAnswer)errors.push('Resposta esperada é exclusiva de discursivas.');
  }else if(type==='discursiva'){
   if(alternatives.some(Boolean)||clean(o.answer))errors.push('Para discursivas, deixe alternativas e gabarito vazios.');
   if(!expectedAnswer)errors.push('Informe resposta esperada / critérios de correção.');
  }
  let source=clean(o.source),author=clean(o.originalAuthor);
  if(author&&fold(author)!==fold(currentAuthor)){
   if(author.length>100)errors.push('Autor original excede 100 caracteres.');
   const attribution='Questão original de '+author;
   if(!source.includes(attribution)){source=source?source+' — '+attribution:attribution;}
   warnings.push('Autoria original será mantida na referência; o cadastro será uma nova questão de sua autoria.');
  }
  if(fold(o.originalStatus)==='arquivada')warnings.push('A questão anteriormente arquivada será cadastrada como ativa.');
  const imgKey=clean(o.imageKey),imageData=imgKey?imageMap.get(imgKey)||'':'',imageAlt=clean(o.imageAlt);
  if(imgKey&&!imageData)errors.push('Imagem referenciada não encontrada na aba Imagens.');
  if(!imgKey&&imageAlt)errors.push('Descrição de imagem sem chave; remova a descrição ou inclua os dados da imagem.');
  const candidate={type,discipline:clean(o.discipline),statement,options,correctIndex,expectedAnswer,explanation,difficulty,topic:clean(o.topic),stage:clean(o.stage),grade:clean(o.grade),skill:clean(o.skill),keywords:clean(o.keywords),source,visibility,imageData,imageAlt};
  let data=null;try{data=normalizeQuestion(candidate);}catch(e){if(!errors.includes(e.message))errors.push(e.message);}
  let duplicate=false;
  if(data){
   const fp=fingerprint(data),prior=seen.get(fp);
   if(known.has(fp)){duplicate=true;warnings.push('Enunciado semelhante já existe no banco acessível (incluindo arquivadas próprias).');}
   if(prior){duplicate=true;warnings.push('Enunciado repetido neste arquivo (linha '+prior+').');}
   if(!errors.length&&!seen.has(fp))seen.set(fp,r.line);
  }
  if(converted)warnings.push('Delimitadores LaTeX adaptados em '+converted+' campo(s).');
  result.push({line:r.line,data:errors.length?null:data,statement:statement||clean(o.statement),type,discipline:clean(o.discipline),errors,warnings,duplicate,selected:!!data&&!errors.length&&!duplicate,status:'pending'});
 }
 return result;
}
// Exports a reimportable workbook. Ownership/status are informational;
// photos live in a separate tab, encoded in 6 cells below Excel's cell limit.
export function exportQuestionRows(records){
 if(!records.length)throw Error('Nenhuma questão para exportar.');
 if(records.length>SHEET_MAX_ROWS)throw Error('Limite de '+SHEET_MAX_ROWS+' questões por arquivo. Refine os filtros para exportar em partes.');
 const rows=[HEADERS],images=[IMAGE_HEADERS];
 records.forEach((q,i)=>{
  const n=normalizeQuestion(q),key=n.imageData?'IMG-'+(i+1):'';
  if(key){const cells=[key];for(let j=0;j<6;j++)cells.push(n.imageData.slice(j*30000,(j+1)*30000));images.push(cells);}
  const obj={...n,type:Q_TYPES[n.type],difficulty:Q_DIFFICULTIES[n.difficulty],visibility:n.visibility==='institucional'?'Institucional':'Pessoal',
   answer:n.type==='multipla'?optionLetter(n.correctIndex):n.type==='vf'?(n.correctIndex===0?'V':'F'):'',
   originalAuthor:String(q.authorName||''),originalStatus:q.archived?'Arquivada':'Ativa',imageKey:key,imageAlt:n.imageAlt};
  for(let j=0;j<5;j++)obj['option'+j]=n.type==='multipla'?n.options[j]||'':'';
  rows.push(COLUMNS.map(c=>String(obj[c[0]]??'')));
 });
 return {rows,images:images.length>1?images:null};
}
