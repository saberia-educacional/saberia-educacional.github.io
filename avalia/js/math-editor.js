// V5.1 — a reusable formatting toolbar and equation composer.
// Source strings are kept in the original textarea fields, not in HTML.
import {esc} from './model.js?v=2.0';
import {hasRich,renderContent,texMathML} from './math-content.js?v=5.1';
const $=id=>document.getElementById(id);
export const SYMBOLS=[
 ['Constantes e operações','π √ ∞ ± ∓ × ÷ · ∑ ∏ ∫ ∂ ∇ ∆ ° %'.split(' ')],
 ['Relações e conjuntos','≠ ≈ ≤ ≥ ≡ ∈ ∉ ⊂ ⊆ ⊃ ⊇ ∪ ∩ ∅ ∀ ∃ ∧ ∨ ¬ ∥ ⊥'.split(' ')],
 ['Alfabeto grego',Array.from('αβγδεζηθικλμνξοπρστυφχψωΓΔΘΛΞΠΣΦΨΩ')],
 ['Setas e outros','→ ← ↔ ⇒ ⇔ ↑ ↓ ↦ ⇌ → ∠ ℕ ℤ ℚ ℝ ℂ ℓ µ Ω Å'.split(' ')],
 ['Sobrescritos',Array.from('⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ')],
 ['Subscritos',Array.from('₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜₓ')]
];
export const TEMPLATES=[
 ['Fração',String.raw`\frac{a}{b}`],['Potência',String.raw`x^{2}`],['Índice',String.raw`a_{n}`],['Raiz quadrada',String.raw`\sqrt{x}`],['Raiz n-ésima',String.raw`\sqrt[3]{x}`],['Somatório',String.raw`\sum_{i=1}^{n} i`],['Integral',String.raw`\int_{a}^{b} f(x)\,dx`],['Limite',String.raw`\lim_{x\to 0}\frac{\sin x}{x}`],['Matriz 2 × 2',String.raw`\begin{pmatrix}a&b\\c&d\end{pmatrix}`],['Sistema',String.raw`\left\{\begin{aligned}x+y&=3\\x-y&=1\end{aligned}\right.`],['Vetor',String.raw`\vec{v}`],['Combinação',String.raw`\binom{n}{k}`],['Fórmula química',String.raw`\mathrm{H}_{2}\mathrm{O}`],['Função por partes',String.raw`f(x)=\begin{cases}x^2&x\geq0\\-x&x<0\end{cases}`]
];
const FORMATS=[['b','B','Negrito','texto'],['i','I','Itálico','texto'],['u','U','Sublinhado','texto'],['sup','x²','Sobrescrito','2'],['sub','x₂','Subscrito','1']];
export const symbolOptions=()=>'<option value="">Símbolos</option>'+SYMBOLS.map(([g,syms])=>'<optgroup label="'+esc(g)+'">'+[...new Set(syms)].map(s=>'<option value="'+esc(s)+'">'+esc(s)+'</option>').join('')+'</optgroup>').join('');
const limitOf=el=>el.maxLength>0?el.maxLength:5000;
// Exported pure helpers simplify boundary/selection tests.
export function replaceRange(value,start,end,insert,maxLength){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>value.length)throw Error('Seleção inválida.');
 const next=value.slice(0,start)+insert+value.slice(end);
 if(next.length>maxLength)throw Error('O conteúdo ultrapassa o limite de '+maxLength+' caracteres deste campo.');
 return {value:next,start,end:start+insert.length};
}
export function formatRange(value,start,end,key,maxLength){
 const f=FORMATS.find(x=>x[0]===key);if(!f)throw Error('Formatação inválida.');
 const open='[['+key+']]',close='[[/'+key+']]',body=value.slice(start,end)||f[3],res=replaceRange(value,start,end,open+body+close,maxLength);
 return {...res,selectStart:start+open.length,selectEnd:start+open.length+body.length};
}
export function findEquation(value,start,end){
 const rx=/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g;
 for(const m of value.matchAll(rx)){
  const a=m.index,b=a+m[0].length;
  if(start>=a&&end<=b&&(start!==end||start>a&&start<b))return {start:a,end:b,tex:m[1]??m[2],display:m[2]!==undefined};
 }
 return {start,end,tex:value.slice(start,end),display:false};
}
export function mountMathEditor(form,questionDialog){
 const dialog=$('mathComposer'),tex=$('mathTex'),display=$('mathDisplay'),preview=$('mathComposerPreview'),message=$('mathComposerMessage'),insert=$('mathInsert'),targetLabel=$('mathTargetLabel'),symbolSelect=$('mathComposerSymbols');
 const fields=Array.from(form.querySelectorAll('textarea[data-math]'));
 const widgets=new Map();let target=null,start=0,end=0;
 function update(el){
  const w=widgets.get(el);if(!w)return;
  const visible=!el.disabled&&hasRich(el.value);
  w.preview.hidden=!visible;
  if(visible){const r=renderContent(el.value);w.previewBody.innerHTML=r.html;w.issue.hidden=!r.issues.length;w.issue.textContent=r.issues.length?'Confira: '+r.issues[0]:'';}
  else{w.previewBody.replaceChildren();w.issue.textContent='';}
  for(const b of w.toolbar.querySelectorAll('button,select'))b.disabled=el.disabled;
 }
 function set(el,result,focus=true,a=result.end,b=result.end){
  el.value=result.value;
  if(focus){el.focus();el.setSelectionRange(a,b);}
  el.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function addPlain(el,str){
  try{const r=replaceRange(el.value,el.selectionStart??el.value.length,el.selectionEnd??el.value.length,str,limitOf(el));set(el,r);}
  catch(e){const w=widgets.get(el);w.local.textContent=e.message;w.local.hidden=false;}
 }
 function changeFormat(el,key){
  try{const r=formatRange(el.value,el.selectionStart??el.value.length,el.selectionEnd??el.value.length,key,limitOf(el));set(el,r,true,r.selectStart,r.selectEnd);}
  catch(e){const w=widgets.get(el);w.local.textContent=e.message;w.local.hidden=false;}
 }
 function updateComposer(){
  message.textContent='';insert.disabled=true;
  if(!target||target.disabled||!questionDialog.open)return;
  try{
   const val=tex.value.trim();if(val.includes('\\)')||val.includes('\\]')||val.includes('\\(')||val.includes('\\['))throw Error('Digite apenas a expressão, sem os delimitadores externos de equação.');
   const h=texMathML(val,display.checked);
   preview.innerHTML=h;insert.disabled=false;
  }catch(e){preview.textContent='';message.textContent=e.message;}
 }
 function open(el){
  if(el.disabled||!questionDialog.open||dialog.open)return;
  const r=findEquation(el.value,el.selectionStart??el.value.length,el.selectionEnd??el.value.length);
  target=el;start=r.start;end=r.end;tex.value=r.tex;display.checked=r.display;targetLabel.textContent=el.dataset.math;updateComposer();dialog.showModal();tex.focus();tex.setSelectionRange(0,tex.value.length);
 }
 for(const el of fields){
  const toolbar=document.createElement('div');toolbar.className='math-toolbar';toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Formatação de '+el.dataset.math);
  toolbar.innerHTML=FORMATS.map(([id,label,title])=>'<button type="button" data-math-format="'+id+'" class="math-tool math-'+id+'" aria-label="'+title+'" title="'+title+'">'+esc(label)+'</button>').join('')+'<button type="button" class="math-tool" data-math-symbol="π" aria-label="Inserir pi" title="Inserir π">π</button><select class="math-symbols" aria-label="Inserir símbolo especial">'+symbolOptions()+'</select><button type="button" class="math-equation-btn" data-math-equation title="Editor de equações">∑ Inserir equação</button>';
  el.before(toolbar);
  const local=document.createElement('p');local.className='math-field-warning';local.hidden=true;el.after(local);
  const p=document.createElement('div');p.className='math-field-preview';p.hidden=true;p.innerHTML='<span class="math-preview-label">Prévia formatada</span><div class="math-preview-body"></div><p class="math-preview-issue" hidden></p>';local.after(p);
  const w={toolbar,preview:p,previewBody:p.querySelector('.math-preview-body'),issue:p.querySelector('.math-preview-issue'),local};widgets.set(el,w);
  // Preserve selection while clicking a formatting button; keyboard
  // activation and native select navigation remain available.
  toolbar.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();});
  toolbar.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b||b.disabled||el.disabled)return;local.hidden=true;local.textContent='';
   if(b.hasAttribute('data-math-equation'))open(el);
   else if(b.dataset.mathFormat)changeFormat(el,b.dataset.mathFormat);
   else if(b.dataset.mathSymbol)addPlain(el,b.dataset.mathSymbol);
  });
  toolbar.querySelector('select').addEventListener('change',e=>{const s=e.target.value;e.target.value='';if(s&&!el.disabled)addPlain(el,s);});
  el.addEventListener('input',()=>{local.hidden=true;local.textContent='';update(el);});
  update(el);
 }
 $('mathTemplates').innerHTML=TEMPLATES.map(([n,t],i)=>'<button type="button" class="btn small secondary" data-math-template="'+i+'">'+esc(n)+'</button>').join('');
 symbolSelect.innerHTML=symbolOptions();
 function addToTex(s){
  try{const r=replaceRange(tex.value,tex.selectionStart??tex.value.length,tex.selectionEnd??tex.value.length,s,2000);tex.value=r.value;tex.focus();tex.setSelectionRange(r.start,r.end);updateComposer();}
  catch(e){message.textContent=e.message;}
 }
 $('mathTemplates').addEventListener('click',e=>{const b=e.target.closest('[data-math-template]');if(b){const t=TEMPLATES[Number(b.dataset.mathTemplate)];if(t)addToTex(t[1]);}});
 symbolSelect.addEventListener('change',()=>{const s=symbolSelect.value;symbolSelect.value='';if(s)addToTex(s);});
 tex.addEventListener('input',updateComposer);display.addEventListener('change',updateComposer);
 $('mathCancel').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{target=null;tex.value='';preview.replaceChildren();message.textContent='';});
 insert.onclick=()=>{
  if(!target||target.disabled||!questionDialog.open||!dialog.open)return;
  const el=target,val=tex.value.trim();
  try{
   if(val.includes('\\)')||val.includes('\\]')||val.includes('\\(')||val.includes('\\['))throw Error('Remova os delimitadores externos da equação.');
   texMathML(val,display.checked);
   const wrapped=display.checked?'\\['+val+'\\]':'\\('+val+'\\)';
   const r=replaceRange(el.value,start,end,wrapped,limitOf(el));
   dialog.close();set(el,r);
  }catch(e){message.textContent=e.message;}
 };
 function sync(){for(const el of fields)update(el);}
 function reset(){if(dialog.open)dialog.close();target=null;for(const w of widgets.values()){w.local.hidden=true;w.local.textContent='';}sync();}
 function validate(original=null){
  for(const el of fields){
   if(el.disabled||!hasRich(el.value))continue;
   const existing=el.name?original?.[el.name]:original?.options?.[Number(el.id.replace('qOption',''))];
   if(existing===el.value)continue;
   const r=renderContent(el.value);
   if(r.issues.length){el.focus();throw Error(el.dataset.math+': '+r.issues[0]);}
  }
 }
 return {sync,reset,validate};
}
