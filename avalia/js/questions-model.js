// Banco de Questões V3.1 — normalized document payload and read-only helpers.
export const Q_TYPES={multipla:'Múltipla escolha',vf:'Verdadeiro/Falso',discursiva:'Discursiva'};
export const Q_DIFFICULTIES={facil:'Fácil',media:'Média',dificil:'Difícil'};
export const Q_VISIBILITY={pessoal:'Pessoal (privada)',institucional:'Institucional (compartilhada)'};
export const Q_MAX_IMAGE_BYTES=120000;
const imagePattern=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const safeQuestionImage=v=>typeof v==='string'&&v.length<=160100&&imagePattern.test(v)?v:'';
export const optionLetter=i=>String.fromCharCode(65+i);
export const cleanQuestionFilters=()=>({search:'',type:'',discipline:'',difficulty:'',visibility:'',mine:false,archived:false,sort:'recent'});
const fold=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const compare=(a,b)=>String(a).localeCompare(String(b),'pt-BR',{sensitivity:'base',numeric:true});
const text=(v,max,label,required=false)=>{
 const s=String(v??'').trim();
 if(required&&!s)throw Error('Preencha '+label+'.');
 if(s.length>max)throw Error(label+': limite de '+max+' caracteres.');
 return s;
};
export function normalizeQuestion(input){
 if(!Object.hasOwn(Q_TYPES,input.type))throw Error('Selecione um tipo de questão válido.');
 if(!Object.hasOwn(Q_DIFFICULTIES,input.difficulty))throw Error('Selecione a dificuldade.');
 if(!Object.hasOwn(Q_VISIBILITY,input.visibility))throw Error('Selecione a visibilidade.');
 const type=input.type,visibility=input.visibility;
 let options=[],correctIndex=-1,expectedAnswer='';
 if(type==='multipla'){
  if(!Array.isArray(input.options)||input.options.length<2||input.options.length>5)throw Error('Informe de 2 a 5 alternativas.');
  // O formulário roda no iframe, mas o Firebase roda na janela principal.
  // Array.map herdaria o Array do iframe, rejeitado pelo SDK. Array.from
  // constrói uma lista nativa do contexto que executa esta normalização.
  options=Array.from(input.options,(v,i)=>text(v,1000,'Alternativa '+optionLetter(i),true));
  if(new Set(options.map(v=>fold(v))).size!==options.length)throw Error('As alternativas devem ser distintas.');
 }else if(type==='vf')options=['Verdadeiro','Falso'];
 if(type!=='discursiva'){
  if(input.correctIndex===''||input.correctIndex==null)throw Error('Selecione o gabarito correto.');
  correctIndex=Number(input.correctIndex);
  if(!Number.isInteger(correctIndex)||correctIndex<0||correctIndex>=options.length)throw Error('Selecione um gabarito válido.');
 }else expectedAnswer=text(input.expectedAnswer,3000,'resposta esperada ou critérios de correção',true);
 const imageData=input.imageData||'';
 if(imageData&&!safeQuestionImage(imageData))throw Error('Imagem inválida ou muito grande. Utilize PNG, JPEG ou WebP com até 120 KB.');
 const imageAlt=imageData?text(input.imageAlt,300,'descrição da imagem',true):'';
 return {visibility,type,discipline:text(input.discipline,100,'disciplina/área',true),topic:text(input.topic,160,'conteúdo/assunto'),stage:text(input.stage,100,'etapa de ensino'),grade:text(input.grade,100,'ano/série/módulo'),difficulty:input.difficulty,skill:text(input.skill,300,'habilidade/competência'),keywords:text(input.keywords,240,'palavras-chave'),source:text(input.source,300,'fonte/referência'),statement:text(input.statement,5000,'enunciado',true),options,correctIndex,expectedAnswer,explanation:text(input.explanation,3000,'resolução/comentário'),imageData,imageAlt};
}
export function canManageQuestion(context,q,uid){
 return !!q&&q.institutionId===context?.id&&(q.createdBy===uid||(context.mode!=='teacher'&&q.visibility==='institucional'));
}
export function questionAnswer(q){
 if(q.type==='discursiva')return q.expectedAnswer||'';
 const option=q.options?.[q.correctIndex];
 return typeof option==='string'?(q.type==='multipla'?optionLetter(q.correctIndex)+') ':'')+option:'';
}
const updated=q=>Number(q.updatedAt?.seconds||0)*1000+Number(q.updatedAt?.nanoseconds||0)/1e6;
export function filterQuestions(records,f,uid){
 const search=fold(f.search).trim();
 return records.filter(q=>q.archived===!!f.archived&&(!f.type||q.type===f.type)&&(!f.discipline||fold(q.discipline)===fold(f.discipline))&&(!f.difficulty||q.difficulty===f.difficulty)&&(!f.visibility||q.visibility===f.visibility)&&(!f.mine||q.createdBy===uid)&&(!search||fold([q.statement,q.discipline,q.topic,q.stage,q.grade,q.skill,q.keywords,q.source,q.authorName,...(q.options||[])].join(' ')).includes(search))).sort((a,b)=>f.sort==='discipline'?compare(a.discipline,b.discipline)||compare(a.statement,b.statement):f.sort==='oldest'?updated(a)-updated(b)||compare(a.statement,b.statement):updated(b)-updated(a)||compare(a.statement,b.statement));
}
export function questionDisciplines(records){
 const m=new Map();for(const r of records)if(r.discipline&&!m.has(fold(r.discipline)))m.set(fold(r.discipline),r.discipline);
 return [...m.values()].sort(compare);
}
