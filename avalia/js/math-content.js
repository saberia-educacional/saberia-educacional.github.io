// Avalia+ V5.1 — local, allowlisted TeX subset -> native MathML.
// User data is always escaped; no HTML, scripts, URLs, eval or external APIs.
import {esc} from './model.js?v=2.0';
const letters={
 alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',varepsilon:'ϵ',zeta:'ζ',eta:'η',theta:'θ',vartheta:'ϑ',iota:'ι',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',omicron:'ο',pi:'π',varpi:'ϖ',rho:'ρ',varrho:'ϱ',sigma:'σ',varsigma:'ς',tau:'τ',upsilon:'υ',phi:'φ',varphi:'ϕ',chi:'χ',psi:'ψ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',Xi:'Ξ',Pi:'Π',Sigma:'Σ',Upsilon:'Υ',Phi:'Φ',Psi:'Ψ',Omega:'Ω',infty:'∞',ell:'ℓ',hbar:'ℏ',imath:'ı',jmath:'ȷ',partial:'∂',nabla:'∇',Re:'ℜ',Im:'ℑ',emptyset:'∅',varnothing:'∅',aleph:'ℵ'
};
const operators={times:'×',div:'÷',cdot:'⋅',ast:'∗',star:'⋆',pm:'±',mp:'∓',le:'≤',leq:'≤',ge:'≥',geq:'≥',ne:'≠',neq:'≠',approx:'≈',sim:'∼',simeq:'≃',cong:'≅',equiv:'≡',propto:'∝',ll:'≪',gg:'≫',in:'∈',notin:'∉',ni:'∋',subset:'⊂',subseteq:'⊆',supset:'⊃',supseteq:'⊇',cup:'∪',cap:'∩',setminus:'∖',land:'∧',lor:'∨',wedge:'∧',vee:'∨',neg:'¬',forall:'∀',exists:'∃',nexists:'∄',to:'→',rightarrow:'→',leftarrow:'←',leftrightarrow:'↔',Rightarrow:'⇒',Leftarrow:'⇐',Leftrightarrow:'⇔',mapsto:'↦',uparrow:'↑',downarrow:'↓',longrightarrow:'⟶',circ:'∘',bullet:'•',oplus:'⊕',otimes:'⊗',perp:'⊥',parallel:'∥',angle:'∠',degree:'°',ldots:'…',cdots:'⋯',dots:'…',vdots:'⋮',ddots:'⋱',therefore:'∴',because:'∵',colon:':',mid:'∣',vert:'|',Vert:'‖',lvert:'|',rvert:'|',lVert:'‖',rVert:'‖',langle:'⟨',rangle:'⟩',lceil:'⌈',rceil:'⌉',lfloor:'⌊',rfloor:'⌋',lbrace:'{',rbrace:'}',checkmark:'✓'};
const large={sum:'∑',prod:'∏',coprod:'∐',bigcup:'⋃',bigcap:'⋂',bigvee:'⋁',bigwedge:'⋀'};
const integrals={int:'∫',iint:'∬',iiint:'∭',oint:'∮'};
const functions=new Set(['sin','sen','cos','tan','tg','cot','sec','csc','arcsin','arccos','arctan','sinh','cosh','tanh','log','ln','exp','lim','limsup','liminf','max','min','sup','inf','det','dim','ker','gcd','mod','arg','Pr']);
const limits=new Set(['lim','limsup','liminf','max','min','sup','inf']);
const fonts={mathrm:'normal',textrm:'normal',mathbf:'bold',textbf:'bold',mathit:'italic',textit:'italic',mathsf:'sans-serif',mathtt:'monospace',mathbb:'double-struck',mathcal:'script',mathfrak:'fraktur',boldsymbol:'bold-italic'};
const accents={vec:'→',hat:'^',widehat:'^',bar:'¯',overline:'¯',tilde:'~',widetilde:'~',dot:'˙',ddot:'¨',overbrace:'⏞',underbrace:'⏟',underline:'_'};
const matrixKinds={matrix:['',''],pmatrix:['(',')'],bmatrix:['[',']'],Bmatrix:['{','}'],vmatrix:['|','|'],Vmatrix:['‖','‖'],cases:['{',''],aligned:['',''],gathered:['','']};
const spacing={',':'.167em',':':'.222em',';':'.278em','!':'-.167em',' ':'0.333em',quad:'1em',qquad:'2em',enspace:'.5em',thinspace:'.167em'};
const has=(o,k)=>Object.hasOwn(o,k);
const node=(tag,body,attrs='')=>'<'+tag+(attrs?' '+attrs:'')+'>'+body+'</'+tag+'>';
const mi=(s,a='')=>node('mi',esc(s),a),mo=(s,a='')=>node('mo',esc(s),a),mn=s=>node('mn',esc(s)),mt=s=>node('mtext',esc(s));
const row=s=>node('mrow',s);
const delim=(s)=>s?mo(s,'stretchy="true" fence="true"'):'';
const fail=s=>{throw Error(s);};
class Parser{
 constructor(s){this.s=s;this.i=0;this.depth=0;this.ops=0;}
 ws(){while(/\s/.test(this.s[this.i]||'')&&this.i<this.s.length)this.i++;}
 tick(){if(++this.ops>3500)fail('Expressão muito complexa. Divida-a em partes.');}
 nest(fn){if(++this.depth>28)fail('Há muitos grupos aninhados.');try{return fn();}finally{this.depth--;}}
 starts(s){return this.s.startsWith(s,this.i);}
 cmdIs(c){return this.starts('\\'+c)&&!/[A-Za-z]/.test(this.s[this.i+c.length+1]||'');}
 cmd(){if(this.s[this.i++]!=='\\')fail('Comando inválido.');const m=this.s.slice(this.i).match(/^[A-Za-z]+/);if(m){this.i+=m[0].length;return m[0];}if(this.i>=this.s.length)fail('Comando incompleto.');return this.s[this.i++];}
 take(c){this.ws();if(this.s[this.i]!==c)fail('Esperado "'+c+'".');this.i++;}
 group(){this.take('{');return this.nest(()=>{const h=this.seq(()=>this.s[this.i]==='}');this.take('}');return row(h);});}
 arg(){this.ws();if(this.i>=this.s.length||'}&_^'.includes(this.s[this.i]))fail('Falta um argumento da equação.');if(this.s[this.i]==='{')return this.group();if(/[0-9]/.test(this.s[this.i]))return mn(this.s[this.i++]);return this.nest(()=>this.atom().h);}
 scriptArg(){return this.arg();}
 seq(stop=()=>false){
  let out='';
  for(;;){this.ws();if(this.i>=this.s.length||stop())break;this.tick();
   const a=this.atom();let sub=null,sup=null;
   for(;;){this.ws();let d=this.s[this.i];if(d!=='_'&&d!=='^'&&d!=="'")break;this.i++;if(d==="'"){let primes='′';while(this.s[this.i]==="'"){primes+='′';this.i++;}if(sup!==null)fail('Sobrescrito duplicado. Use chaves.');sup=mo(primes);continue;}
    if(d==='_'){if(sub!==null)fail('Subscrito duplicado. Use chaves.');sub=this.scriptArg();}
    else{if(sup!==null)fail('Sobrescrito duplicado. Use chaves.');sup=this.scriptArg();}
   }
   if(sub!==null&&sup!==null)out+=node(a.limit?'munderover':'msubsup',a.h+sub+sup);
   else if(sub!==null)out+=node(a.limit?'munder':'msub',a.h+sub);
   else if(sup!==null)out+=node(a.limit?'mover':'msup',a.h+sup);
   else out+=a.h;
  }
  return out;
 }
 readDelim(){this.ws();if(this.i>=this.s.length)fail('Falta delimitador.');if(this.s[this.i]==='\\'){const c=this.cmd();if(c==='{'||c==='}'||c==='|')return c==='|'?'‖':c;if(has(operators,c)&&['vert','Vert','lvert','rvert','lVert','rVert','langle','rangle','lceil','rceil','lfloor','rfloor','lbrace','rbrace'].includes(c))return operators[c];fail('Delimitador não reconhecido.');}const c=this.s[this.i++];if(c==='.')return '';if(!'()[]|{}'.includes(c))fail('Delimitador inválido.');return c;}
 matrix(kind){
  if(!has(matrixKinds,kind))fail('Ambiente não suportado: '+kind+'.');
  return this.nest(()=>{let rows=[],cells=[];while(true){this.ws();const cell=this.seq(()=>this.s[this.i]==='&'||this.starts('\\\\')||this.cmdIs('end'));cells.push(node('mtd',row(cell)));
   this.ws();if(this.s[this.i]==='&'){this.i++;if(cells.length>=10)fail('Limite de 10 colunas.');continue;}
   rows.push(cells);cells=[];if(rows.length>12)fail('Limite de 12 linhas.');
   if(this.starts('\\\\')){this.i+=2;this.ws();if(this.cmdIs('end')){this.cmd();if(this.rawGroup()!==kind)fail('Ambiente de fechamento incorreto.');break;}continue;}
   if(this.cmdIs('end')){this.cmd();if(this.rawGroup()!==kind)fail('Ambiente de fechamento incorreto.');break;}
   fail('Finalize o ambiente com \\end{'+kind+'}.');
  }
  if(!['aligned','gathered','cases'].includes(kind)&&new Set(rows.map(x=>x.length)).size!==1)fail('Todas as linhas da matriz devem ter a mesma quantidade de colunas.');
  const [l,r]=matrixKinds[kind];const align=kind==='cases'?'left':kind==='aligned'?'right left':'center';
  return row(delim(l)+node('mtable',rows.map(c=>node('mtr',c.join(''))).join(''),'columnalign="'+align+'"')+delim(r));});
 }
 atom(){
  this.ws();if(this.i>=this.s.length)fail('Expressão incompleta.');this.tick();const c=this.s[this.i];
  if(c==='{')return {h:this.group()};
  if(c==='}'||c==='&'||c==='^'||c==='_')fail('Símbolo fora de posição: '+c+'.');
  if(c!=='\\'){
   const a=Array.from(this.s.slice(this.i))[0];this.i+=a.length;
   if(/[0-9]/.test(a)){const m=this.s.slice(this.i).match(/^[0-9]*(?:\.[0-9]+)?/);this.i+=m[0].length;return {h:mn(a+m[0])};}
   if(/\p{L}/u.test(a))return {h:mi(a)};
   if(/^[+\-−=<>*/|:;,.!?()[\]×÷±≠≤≥≈∈∉∪∩→↔∞∑∫√°′]$/u.test(a))return {h:mo(a==='-'?'−':a,'stretchy="false"')};
   return {h:mt(a)};
  }
  const k=this.cmd();
  if(has(letters,k))return {h:mi(letters[k])};
  if(has(operators,k))return {h:mo(operators[k])};
  if(has(large,k))return {h:mo(large[k],'largeop="true" movablelimits="true"'),limit:true};
  if(has(integrals,k))return {h:mo(integrals[k],'largeop="true"')};
  if(functions.has(k))return {h:limits.has(k)?mo(k,'movablelimits="true"'):mi(k,'mathvariant="normal"'),limit:limits.has(k)};
  if(has(spacing,k))return {h:'<mspace width="'+spacing[k]+'"/>'};
  if(['{','}','%','$','#','_','&','|'].includes(k))return {h:mo(k==='|'?'‖':k)};
  if(['frac','dfrac','tfrac'].includes(k)){const a=this.arg(),b=this.arg();return {h:node('mfrac',a+b,k==='dfrac'?'displaystyle="true"':k==='tfrac'?'displaystyle="false"':'')};}
  if(k==='binom'){const a=this.arg(),b=this.arg();return {h:row(delim('(')+node('mfrac',a+b,'linethickness="0"')+delim(')'))};}
  if(k==='sqrt'){this.ws();let idx=null;if(this.s[this.i]==='['){this.i++;idx=this.nest(()=>{const x=row(this.seq(()=>this.s[this.i]===']'));this.take(']');return x;});}const base=this.arg();return {h:idx===null?node('msqrt',base):node('mroot',base+idx)};}
  if(['text','mbox','operatorname'].includes(k)){const v=this.rawGroup().replace(/\\([{}%$#_&])/g,'$1');return {h:k==='operatorname'?mi(v,'mathvariant="normal"'):mt(v)};}
  if(has(fonts,k))return {h:node('mstyle',this.arg(),'mathvariant="'+fonts[k]+'"')};
  if(has(accents,k)){const base=this.arg(),under=['underbrace','underline'].includes(k);return {h:node(under?'munder':'mover',base+mo(accents[k],'stretchy="true"'),under?'accentunder="true"':'accent="true"')};}
  if(k==='overset'||k==='underset'){const a=this.arg(),b=this.arg();return {h:node(k==='overset'?'mover':'munder',b+a)};}
  if(k==='left'){const l=this.readDelim();return {h:this.nest(()=>{const inner=this.seq(()=>this.cmdIs('right'));if(!this.cmdIs('right'))fail('Falta \\right para fechar \\left.');this.cmd();return row(delim(l)+inner+delim(this.readDelim()));})};}
  if(k==='middle')return {h:delim(this.readDelim())};
  if(k==='begin')return {h:this.matrix(this.rawGroup())};
  if(k==='displaystyle'||k==='textstyle'){return {h:node('mstyle',this.arg(),'displaystyle="'+(k==='displaystyle'?'true':'false')+'"')};}
  if(k==='not'){this.ws();const a=this.atom();return {h:node('menclose',a.h,'notation="updiagonalstrike"')};}
  fail('Comando não suportado: \\'+k+'. Utilize um modelo do editor.');
 }
}
// Braces inside \\text{...} or environment names are read as plain text,
// never interpreted as HTML or attributes.
Parser.prototype.rawGroup=function(){
 this.take('{');let level=1,out='';
 while(this.i<this.s.length){
  const c=this.s[this.i++];
  if(c==='\\'&&this.i<this.s.length){out+=c+this.s[this.i++];continue;}
  if(c==='{'){level++;if(level>28)fail('Há muitos grupos aninhados.');}
  if(c==='}'){level--;if(level===0)return out;}
  out+=c;
 }
 fail('Falta fechar uma chave }.');
};
export function texMathML(tex,display=false){
 const s=String(tex??'').trim();
 if(!s)fail('Digite uma equação.');
 if(s.length>2000)fail('Limite de 2.000 caracteres por equação.');
 const p=new Parser(s),body=p.seq();
 if(p.i!==s.length)fail('Expressão incompleta.');
 return '<math xmlns="http://www.w3.org/1998/Math/MathML"'+(display?' display="block"':'')+'>'+row(body)+'</math>';
}
const TAGS={b:'strong',i:'em',u:'u',sup:'sup',sub:'sub'};
export const hasRich=s=>/\\[([]|\[\[(?:b|i|u|sup|sub)\]\]/.test(String(s??''));
const plain=s=>esc(s).replace(/\r?\n/g,'<br>');
// Source remains ordinary Firestore strings. Only explicit delimiters are
// recognized; plain dollar signs, normal brackets, and literal HTML are safe.
export function renderContent(value,opts={}){
 const s=String(value??''),limit=Math.min(opts.limit??s.length,s.length),issues=[];
 let pos=0,truncated=false;
 function content(stop='',depth=0){
  let out='';
  while(pos<s.length){
   if(stop&&s.startsWith(stop,pos)){pos+=stop.length;return {out,closed:true};}
   if(pos>=limit){truncated=true;return {out,closed:false};}
   if(s.startsWith('\\(',pos)||s.startsWith('\\[',pos)){
    const display=s[pos+1]==='[',endToken=display?'\\]':'\\)',end=s.indexOf(endToken,pos+2);
    if(end<0){issues.push('Equação sem delimitador de fechamento '+endToken+'.');out+=plain(s.slice(pos,limit));pos=limit;break;}
    if(end+2>limit){pos=limit;truncated=true;break;}
    const raw=s.slice(pos+2,end);try{out+='<span class="'+(display?'math-display':'math-inline')+'">'+texMathML(raw,display)+'</span>';}catch(e){issues.push(e.message);out+='<span class="math-invalid">'+plain(s.slice(pos,end+2))+'</span>';}
    pos=end+2;continue;
   }
   const m=s.slice(pos).match(/^\[\[(b|i|u|sup|sub)\]\]/);
   if(m&&depth<10){
    const start=pos,tag=TAGS[m[1]],close='[[/'+m[1]+']]';
    if(s.indexOf(close,pos+m[0].length)<0){issues.push('Formatação incompleta: '+m[0]+'.');out+=plain(m[0]);pos+=m[0].length;continue;}
    pos+=m[0].length;const child=content(close,depth+1);
    if(!child.closed&&!truncated){out+=plain(s.slice(start,pos));issues.push('Formatação incompleta.');}
    else out+=node(tag,child.out);
    if(truncated)break;continue;
   }
   if(m&&depth>=10){issues.push('Há muitas formatações aninhadas.');}
   let end=pos+1;
   while(end<limit&&!s.startsWith('\\(',end)&&!s.startsWith('\\[',end)&&!s.startsWith('[[',end))end++;
   out+=plain(s.slice(pos,end));pos=end;
  }
  return {out,closed:!stop};
 }
 const result=content();
 return {html:result.out+(truncated&&pos< s.length?'…':''),issues};
}
export const contentHTML=(s,limit)=>renderContent(s,limit===undefined?{}:{limit}).html;
export const mathCSS=`
.math-inline{display:inline-block;vertical-align:middle;max-width:100%;font-weight:400}.math-display{display:block;margin:.35em 0;text-align:center;max-width:100%;font-weight:400}.math-inline math,.math-display math{font-size:1.07em;max-width:100%;font-family:"Cambria Math","STIX Two Math","Latin Modern Math",math,serif}.math-invalid{color:#9e3442;overflow-wrap:anywhere;white-space:pre-wrap}.math-omitted{color:inherit}sup,sub{line-height:0}.math-display math{margin-inline:auto}
`;
