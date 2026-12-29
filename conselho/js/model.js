export const VERSION='1.0';
export const KINDS=['settings','types','periods','roles','criteria','templates'];
export const CATALOGS=KINDS.slice(1);
export const TITLES={settings:'Regras gerais',types:'Tipos de conselho',periods:'Períodos avaliativos',roles:'Composição e funções',criteria:'Critérios pedagógicos',templates:'Modelos documentais'};
export const DESCRIPTIONS={
 settings:'Defina os parâmetros institucionais de organização, quórum e votação. Serão congelados na criação de cada conselho.',
 types:'Personalize as modalidades de reunião, sua natureza e a previsão de votação.',
 periods:'Organize as etapas de avaliação. Use o ano 0 para modelos reutilizáveis em qualquer ano letivo.',
 roles:'Defina as funções previstas na composição do conselho. As funções servirão de referência no vínculo de participantes da reunião.',
 criteria:'Defina o que deverá ser observado na avaliação da turma e dos estudantes durante o pré-conselho.',
 templates:'Cadastre modelos reutilizáveis de atas, pareceres, relatórios e adendos. Use {{dados_conselho}}, {{instituicao}}, {{titulo}} e {{data}} como campos variáveis.'
};
export const OPTIONS={
 documentType:{ata:'Ata',parecer:'Parecer',relatorio:'Relatório',adendo:'Adendo'},
 nature:{consultivo:'Consultiva',deliberativo:'Deliberativa',misto:'Consultiva e deliberativa'},
 periodType:{bimestre:'Bimestre',trimestre:'Trimestre',semestre:'Semestre',ano:'Ano',ciclo:'Ciclo',personalizado:'Personalizado'},
 segment:{docente:'Docentes',profissional:'Demais profissionais',estudante:'Estudantes',responsavel:'Pais ou responsáveis',outro:'Outros'},
 roleAccess:{coletivo:'Somente etapa coletiva',restrito:'Análise individual',conducao:'Condução'},
 vote:{nenhum:'Sem voto',todos:'Todos os tipos com votação',final:'Apenas conselho final',nao_final:'Apenas conselhos não finais'},
 target:{turma:'Turma',estudante:'Estudante',ambos:'Turma e estudante'},
 scale:{qualitativa:'Qualitativa (níveis)',numerica:'Escala de 1 a 5',percentual:'Percentual',texto:'Texto livre',binaria:'Sim / Não'},
 quorumMode:{nenhum:'Sem quórum obrigatório',total:'Total dos membros',grupos:'Docentes e demais profissionais'},
 quorumRule:{absoluta:'Maioria absoluta (metade inteira + 1)',percentual:'Percentual mínimo'},
 secondCall:{nao:'Não prevista',presentes:'Com presentes, conforme regulamento',reagendar:'Reagendar se não houver quórum'},
 voteMethod:{simples:'Maioria dos votos válidos',absoluta:'Maioria absoluta dos aptos',percentual:'Percentual dos aptos',consenso:'Unanimidade dos aptos'},
 tie:{nao_aprova:'Sem aprovação',nova_votacao:'Nova votação',presidencia:'Desempate pela presidência'},
};
export const defaults={
 settings:{regulationTitle:'',regulationNotes:'',meetingLimit:0,noticeDays:0,quorumMode:'nenhum',totalRule:'absoluta',totalPercent:50,teacherRule:'absoluta',teacherPercent:50,otherRule:'absoluta',otherPercent:50,secondCall:'nao',secondMinutes:0,voteMethod:'simples',votePercent:50,tie:'nao_aprova'},
 types:{name:'',description:'',nature:'consultivo',isFinal:false,voting:false,active:true},
 periods:{name:'',description:'',periodType:'personalizado',year:0,order:1,active:true},
 roles:{name:'',description:'',segment:'profissional',min:0,max:0,roleAccess:'coletivo',vote:'nenhum',active:true},
 criteria:{name:'',description:'',target:'ambos',scale:'qualitativa',required:false,active:true},
 templates:{name:'',description:'',documentType:'ata',body:'{{dados_conselho}}',active:true}
};
export const defaultFor=k=>structuredClone(defaults[k]);
const item=(k,name,extra={})=>({...defaultFor(k),name,...extra});
export const suggestions={
 types:[
  ['diagnostico',item('types','Diagnóstico',{description:'Identificar conhecimentos prévios, avanços e necessidades de aprendizagem.'})],
  ['periodico',item('types','Periódico',{description:'Acompanhar o processo de ensino-aprendizagem ao longo do período.'})],
  ['intermediario',item('types','Intermediário',{description:'Analisar resultados parciais e ajustar intervenções.'})],
  ['final',item('types','Final',{nature:'misto',isFinal:true,voting:true,description:'Avaliar a situação acadêmica ao fim da etapa, conforme o regulamento.'})],
  ['extraordinario',item('types','Extraordinário',{description:'Discutir situações específicas que exigem atenção.'})]
 ],
 periods:[
  ['primeiro',item('periods','1º período avaliativo',{order:1})],
  ['segundo',item('periods','2º período avaliativo',{order:2})]
 ],
 roles:[
  ['presidencia',item('roles','Presidência',{min:1,max:1,roleAccess:'conducao',description:'Coordenar os trabalhos e assegurar o cumprimento da pauta.'})],
  ['secretaria',item('roles','Secretaria',{min:1,max:1,roleAccess:'conducao',description:'Registrar as discussões e os encaminhamentos.'})],
  ['docente',item('roles','Docente',{segment:'docente',min:1,roleAccess:'restrito',vote:'todos',description:'Analisar evidências de aprendizagem e propor intervenções.'})],
  ['coordenacao',item('roles','Coordenação',{roleAccess:'restrito',description:'Apoiar o acompanhamento acadêmico e os encaminhamentos.'})],
  ['pedagogica',item('roles','Equipe pedagógica',{roleAccess:'restrito',description:'Apoiar a avaliação e o acompanhamento pedagógico.'})],
  ['assistencia',item('roles','Assistência estudantil',{roleAccess:'restrito',description:'Contribuir com ações de permanência e apoio.'})],
  ['inclusao',item('roles','Equipe de inclusão',{roleAccess:'restrito',description:'Apoiar a acessibilidade e as estratégias inclusivas.'})],
  ['estudante',item('roles','Representante estudantil',{segment:'estudante',description:'Apresentar as considerações coletivas da turma.'})],
  ['familia',item('roles','Representante de responsáveis',{segment:'responsavel',description:'Contribuir com perspectivas e propostas de apoio.'})]
 ],
 templates:[
  ['ata',item('templates','Ata de Conselho',{documentType:'ata',body:'ATA — {{titulo}}\nInstituição: {{instituicao}}\nData: {{data}}\n\n{{dados_conselho}}'})],
  ['parecer',item('templates','Parecer pedagógico',{documentType:'parecer',body:'PARECER — {{titulo}}\n\n{{dados_conselho}}\n\nFundamentação e revisão da equipe: [completar]'})],
  ['relatorio',item('templates','Relatório de reunião',{documentType:'relatorio',body:'RELATÓRIO — {{titulo}}\n\n{{dados_conselho}}'})]
 ],
 criteria:[
  ['aprendizagem',item('criteria','Aprendizagem',{description:'Domínio dos conhecimentos e desenvolvimento de competências.'})],
  ['participacao',item('criteria','Participação',{description:'Envolvimento nas atividades escolares e nas propostas pedagógicas.'})],
  ['assiduidade',item('criteria','Assiduidade',{description:'Frequência e pontualidade, contextualizadas.'})],
  ['organizacao',item('criteria','Organização',{description:'Realização de atividades e organização dos estudos.'})],
  ['convivencia',item('criteria','Convivência',{description:'Respeito nas relações e participação no ambiente coletivo.'})],
  ['evolucao',item('criteria','Evolução',{description:'Progressos ao longo do período e evidências qualitativas.'})],
  ['recuperacao',item('criteria','Recuperação',{description:'Participação e progresso nas atividades de recuperação.'})],
  ['intervencao',item('criteria','Necessidade de apoio',{description:'Barreiras observadas e necessidade de intervenção pedagógica.',scale:'texto'})]
 ]
};
const fail=m=>{throw new Error(m)};
const txt=(v,max,label,required=false)=>{if(typeof v!=='string')fail(label+' inválido.');const r=v.trim();if(r.length>max||(required&&!r))fail(label+': '+(required?'preencha de 1 a ':'máximo de ')+max+' caracteres.');return r;};
const integer=(v,min,max,label)=>{if(!Number.isInteger(v)||v<min||v>max)fail(label+': informe um inteiro entre '+min+' e '+max+'.');return v;};
const choice=(v,key)=>{if(!Object.hasOwn(OPTIONS[key],v))fail('Opção inválida: '+key+'.');return v;};
const bool=(v,label)=>{if(typeof v!=='boolean')fail(label+' inválido.');return v;};
export function validId(v){return typeof v==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(v)}
export function validateKind(k,id){if(!KINDS.includes(k)||!validId(id)||(k==='settings'?id!=='general':id==='general'))fail('Registro de configuração inválido.');}
export function normalize(k,d){
 if(!KINDS.includes(k)||!d||typeof d!=='object'||Array.isArray(d))fail('Configuração inválida.');
 if(k==='settings'){
  return {regulationTitle:txt(d.regulationTitle,140,'Regulamento'),regulationNotes:txt(d.regulationNotes,2000,'Orientações'),
   meetingLimit:integer(d.meetingLimit,0,99,'Limite de reuniões ordinárias'),noticeDays:integer(d.noticeDays,0,365,'Antecedência'),
   quorumMode:choice(d.quorumMode,'quorumMode'),totalRule:choice(d.totalRule,'quorumRule'),totalPercent:integer(d.totalPercent,1,100,'Quórum total'),
   teacherRule:choice(d.teacherRule,'quorumRule'),teacherPercent:integer(d.teacherPercent,1,100,'Quórum docente'),
   otherRule:choice(d.otherRule,'quorumRule'),otherPercent:integer(d.otherPercent,1,100,'Quórum demais profissionais'),
   secondCall:choice(d.secondCall,'secondCall'),secondMinutes:integer(d.secondMinutes,0,1440,'Intervalo de segunda chamada'),
   voteMethod:choice(d.voteMethod,'voteMethod'),votePercent:integer(d.votePercent,1,100,'Percentual de votos'),tie:choice(d.tie,'tie')};
 }
 const base={name:txt(d.name,100,'Nome',true),description:txt(d.description,1000,'Descrição'),active:bool(d.active,'Situação')};
 if(k==='types')return {...base,nature:choice(d.nature,'nature'),isFinal:bool(d.isFinal,'Conselho final'),voting:bool(d.voting,'Votação')};
 if(k==='periods'){const year=integer(d.year,0,2200,'Ano letivo');if(year!==0&&year<1900)fail('Ano letivo: use 0 ou um ano de 1900 a 2200.');return {...base,periodType:choice(d.periodType,'periodType'),year,order:integer(d.order,1,99,'Ordem')};}
 if(k==='roles'){const min=integer(d.min,0,999,'Mínimo'),max=integer(d.max,0,999,'Máximo');if(max&&max<min)fail('O máximo deve ser maior ou igual ao mínimo, ou 0 (sem limite).');return {...base,segment:choice(d.segment,'segment'),min,max,roleAccess:choice(d.roleAccess,'roleAccess'),vote:choice(d.vote,'vote')};}
 if(k==='templates')return {...base,documentType:choice(d.documentType,'documentType'),body:txt(d.body,20000,'Modelo',true)};
 return {...base,target:choice(d.target,'target'),scale:choice(d.scale,'scale'),required:bool(d.required,'Obrigatoriedade')};
}
export function createId(){return 'cc_'+crypto.randomUUID().replaceAll('-','')}
export function readRecord(k,id,raw,i){
 validateKind(k,id);
 if(!raw||raw.institutionId!==i||raw.kind!==k||raw.entryId!==id||!Number.isInteger(raw.version)||raw.version<1||raw.version>999999999)fail('Registro incompatível. Não será sobrescrito.');
 return {...raw,data:normalize(k,raw.data),id};
}
export function threshold(n,rule,pct=50){
 if(!Number.isInteger(n)||n<0)fail('Quantidade inválida.');
 if(n===0)return 0;return rule==='absoluta'?Math.floor(n/2)+1:Math.ceil(n*pct/100);
}
export function quorumPreview(d,{total=10,teachers=6,others=4}={}){
 const s=normalize('settings',d);
 return s.quorumMode==='nenhum'?[]:s.quorumMode==='total'?[['Membros',total,threshold(total,s.totalRule,s.totalPercent)]]:[['Docentes',teachers,threshold(teachers,s.teacherRule,s.teacherPercent)],['Demais profissionais',others,threshold(others,s.otherRule,s.otherPercent)]];
}
export const roleLabel={admin:'Administrador geral',manager:'Administrador institucional',reader:'Professor / profissional',representative:'Representante vinculado'};
export const nameKey=s=>s.trim().normalize('NFKC').toLocaleLowerCase('pt-BR');
