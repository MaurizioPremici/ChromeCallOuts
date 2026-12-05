'use strict';
const KEY='obsidianStyleNotes.v1';
const FONTS=[['System','-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'],['Helvetica Neue','"Helvetica Neue",Helvetica,Arial,sans-serif'],['Arial','Arial,sans-serif'],['Avenir','Avenir,"Avenir Next",sans-serif'],['Verdana','Verdana,sans-serif'],['Trebuchet MS','"Trebuchet MS",sans-serif'],['Georgia','Georgia,serif'],['Times New Roman','"Times New Roman",serif'],['Menlo','Menlo,Consolas,monospace'],['Courier New','"Courier New",monospace']];
const $=s=>document.querySelector(s), notes=$('#notes'), status=$('#status');
let model=null, sequence=0, pending=Promise.resolve(), ready=false;
let dragState=null, dragFrame=0;
const color=(v,f)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:f;
const font=v=>FONTS.some(f=>f[0]===v)?v:'System';
const str=v=>typeof v==='string'?v:'';
const uid=()=>crypto.randomUUID();
const defaults={accent:'#36cbd0',ink:'#f3f4f6',titleInk:null,font:'System',bold:false};
function normalizeBlocks(value){
 if(!Array.isArray(value))return [];
 const used=new Set();
 const idFor=v=>{let id=typeof v==='string'&&v.length>0&&v.length<100&&!used.has(v)?v:uid();used.add(id);return id};
 return value.filter(b=>b&&typeof b==='object'&&(b.type==='code'||b.type==='checklist')).map(b=>{
  const id=idFor(b.id);
  if(b.type==='code')return {id,type:'code',language:str(b.language).trim().replace(/[^a-zA-Z0-9_+#.-]/g,''),text:str(b.text)};
  return {id,type:'checklist',items:(Array.isArray(b.items)?b.items:[]).filter(t=>t&&typeof t==='object').map(t=>({id:idFor(t.id),text:str(t.text).replace(/[\r\n]+/g,' '),done:!!t.done}))};
 });
}
function codeMarkdown(b){
 const text=b.text.replace(/\r\n?/g,'\n');
 let max=2;
 for(const match of text.matchAll(/`+/g))max=Math.max(max,match[0].length);
 const fence='`'.repeat(max+1);
 return fence+b.language+'\n'+text+(text.endsWith('\n')?'':'\n')+fence;
}
// Keep old code/checklist content as editable text when opening a pre-1.3 backup.
function noteText(c){
 const sections=[];
 if(str(c.text))sections.push(c.text);
 for(const b of normalizeBlocks(c.blocks)){
  if(b.type==='code')sections.push(codeMarkdown(b));
  else if(b.items.length)sections.push(b.items.map(t=>'- ['+(t.done?'x':' ')+'] '+t.text).join('\n'));
 }
 return sections.join('\n\n');
}
function cardMarkdown(c){
 const title=c.title.replace(/[\r\n]+/g,' ').trim()||'Nota';
 const text=noteText(c).replace(/\r\n?/g,'\n');
 return '> [!note]'+(c.collapsed?'-':'+')+' '+title+(text?'\n'+text.split('\n').map(l=>l?'> '+l:'>').join('\n'):'');
}
function allMarkdown(cards){return cards.map(cardMarkdown).join('\n\n')+(cards.length?'\n':'')}
async function copyText(text,button){
 if(button.dataset.copyBusy)return;
 button.dataset.copyBusy='1';
 const label=button.textContent;
 try{
  await navigator.clipboard.writeText(text);
  button.textContent='Copiato ✓';
 }catch{
  const temp=document.createElement('textarea');temp.value=text;temp.style.position='fixed';temp.style.opacity='0';document.body.append(temp);temp.select();
  let ok=false;try{ok=document.execCommand('copy')}catch{}finally{temp.remove()}
  button.textContent=ok?'Copiato ✓':'Copia non riuscita';
 }
 setTimeout(()=>{button.textContent=label;delete button.dataset.copyBusy},1300);
}
// Use the more legible foreground on the exact, opaque header color.
function contrastText(hex){
 const luminance=value=>{
  const rgb=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255)
   .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
 };
 const light=luminance(hex), dark=luminance('#101012');
 return (light+0.05)/(dark+0.05)>=1.05/(light+0.05)?'#101012':'#ffffff';
}
// beforeId is an insertion anchor; null means the end of the list.
function moveCard(cards,id,beforeId){
 const from=cards.findIndex(c=>c.id===id);
 if(from<0||id===beforeId)return false;
 let to=beforeId===null?cards.length:cards.findIndex(c=>c.id===beforeId);
 if(to<0)return false;
 if(from<to)to--;
 if(from===to)return false;
 const [card]=cards.splice(from,1);
 cards.splice(to,0,card);
 return true;
}
function clean(raw){
 if(!raw||!Array.isArray(raw.cards))throw Error('Formato note non valido');
 const d=raw.defaults||{};
 const prefs={accent:color(d.accent,defaults.accent),ink:color(d.ink,defaults.ink),titleInk:color(d.titleInk,null),font:font(d.font),bold:!!d.bold};
 const ids=new Set();
 const cards=raw.cards.map(c=>{if(!c||typeof c!=='object')throw Error('Callout non valido');let id=typeof c.id==='string'&&c.id.length<100&&c.id&&!ids.has(c.id)?c.id:uid();ids.add(id);return{id,title:str(c.title),text:noteText(c),collapsed:!!c.collapsed,accent:color(c.accent,prefs.accent),ink:color(c.ink,prefs.ink),titleInk:c.titleInk===null?null:color(c.titleInk,prefs.titleInk),font:font(c.font),bold:!!c.bold}});
 return{version:2,rev:Number.isSafeInteger(raw.rev)&&raw.rev>=0?raw.rev:0,defaults:prefs,cards};
}
function needsMigration(raw){return !!raw&&(raw.version!==2||(Array.isArray(raw.cards)&&raw.cards.some(c=>Array.isArray(c?.blocks)&&c.blocks.length>0)))}
function journal(){try{const v=localStorage.getItem(KEY);return v?clean(JSON.parse(v)):null}catch{return null}}
function setStatus(message,error=false){status.textContent=message;status.classList.toggle('error',error)}
function save(){
 const latest=journal();model.rev=Math.max(Date.now(),model.rev+1,(latest?.rev||0)+1);
 const snapshot=structuredClone(model), ticket=++sequence;
 let journalOK=false;try{localStorage.setItem(KEY,JSON.stringify(snapshot));journalOK=true}catch{}
 setStatus(journalOK?'Salvataggio locale…':'Salvataggio…');
 // Dispatch every change immediately; the synchronous journal protects edits if the panel closes.
 const write=chrome.storage.local.set({[KEY]:snapshot});
 pending=Promise.allSettled([pending,write]).then(results=>{if(ticket!==sequence)return;const ok=results[1].status==='fulfilled';setStatus(ok?'Salvato automaticamente':journalOK?'Salvato in locale · backup non riuscito':'Errore di salvataggio · esporta backup',!ok)});
}
function mutate(fn){if(!ready)return;const latest=journal();if(latest&&latest.rev>model.rev)model=latest;fn(model);save()}
function fillSelect(select,value){select.replaceChildren(...FONTS.map(([name,css])=>{const o=document.createElement('option');o.value=name;o.textContent=name;o.style.fontFamily=css;return o}));select.value=value}
function sizeText(t){if(!t.offsetWidth)return;t.style.height='auto';t.style.height=Math.max(70,t.scrollHeight)+'px'}
function titlePrefs(){$('#defaultTitle').value=model.defaults.titleInk??contrastText(model.defaults.accent);$('#defaultTitleAuto').disabled=model.defaults.titleInk===null}
function prefs(){titlePrefs();fillSelect($('#font'),model.defaults.font);$('#defaultText').value=model.defaults.ink;$('#defaultColor').value=model.defaults.accent;$('#defaultBold').checked=model.defaults.bold}
function updateStyles(el,c){el.style.setProperty('--accent',c.accent);el.style.setProperty('--heading-ink',contrastText(c.accent));el.style.setProperty('--title-ink',c.titleInk??contrastText(c.accent));el.style.setProperty('--ink',c.ink);el.style.setProperty('--face',FONTS.find(f=>f[0]===c.font)[1]);el.style.setProperty('--weight',c.bold?'700':'400')}
function updateCard(id,patch){mutate(m=>{const c=m.cards.find(x=>x.id===id);if(c)Object.assign(c,patch)})}
function moveNote(id,beforeId,focusSelector='.drag-handle'){
 let changed=false;
 mutate(m=>{changed=moveCard(m.cards,id,beforeId)});
 if(!changed)return false;
 render();
 const el=Array.from(notes.children).find(card=>card.dataset.id===id);
 const button=el?.querySelector(focusSelector);
 (button&&!button.disabled?button:el?.querySelector('.drag-handle'))?.focus({preventScroll:true});
 el?.scrollIntoView({block:'nearest'});
 const index=model.cards.findIndex(c=>c.id===id);
 $('#reorder-status').textContent=(model.cards[index].title||'Nota')+' · posizione '+(index+1)+' di '+model.cards.length;
 return true;
}
function moveBy(id,direction,focusSelector){
 const index=model.cards.findIndex(c=>c.id===id);
 if(index<0||index+direction<0||index+direction>=model.cards.length)return;
 const beforeId=direction<0?model.cards[index-1].id:model.cards[index+2]?.id??null;
 moveNote(id,beforeId,focusSelector);
}
function clearDropMarker(){
 notes.querySelectorAll('.drop-before,.drop-after').forEach(el=>el.classList.remove('drop-before','drop-after'));
}
function markDrop(clientY){
 const candidates=Array.from(notes.children).filter(el=>el.dataset.id!==dragState.id);
 const before=candidates.find(el=>{
  const rect=el.getBoundingClientRect();
  return clientY<rect.top+rect.height/2;
 });
 dragState.beforeId=before?.dataset.id??null;
 clearDropMarker();
 if(before)before.classList.add('drop-before');
 else candidates.at(-1)?.classList.add('drop-after');
}
function autoScrollDrag(){
 if(!dragState)return;
 const top=$('header').getBoundingClientRect().bottom+48;
 const bottom=window.innerHeight-64;
 const y=dragState.y;
 const speed=y<top?-Math.min(18,Math.max(2,(top-y)/4)):y>bottom?Math.min(18,Math.max(2,(y-bottom)/4)):0;
 if(speed){window.scrollBy(0,speed);markDrop(y)}
 dragFrame=requestAnimationFrame(autoScrollDrag);
}
function finishDrag(){
 if(dragFrame)cancelAnimationFrame(dragFrame);
 dragFrame=0;
 dragState=null;
 document.body.classList.remove('reordering');
 notes.querySelectorAll('.dragging').forEach(el=>el.classList.remove('dragging'));
 clearDropMarker();
}
function wireDrag(handle,el,id){
 handle.addEventListener('dragstart',e=>{
  if(!ready||model.cards.length<2||!e.dataTransfer){e.preventDefault();return}
  dragState={id,beforeId:null,y:e.clientY};
  e.dataTransfer.effectAllowed='move';
  e.dataTransfer.setData('application/x-chromecallouts-id',id);
  const rect=el.getBoundingClientRect();
  e.dataTransfer.setDragImage(el,e.clientX-rect.left,e.clientY-rect.top);
  document.body.classList.add('reordering');
  requestAnimationFrame(()=>{if(dragState?.id===id)el.classList.add('dragging')});
  dragFrame=requestAnimationFrame(autoScrollDrag);
 });
 handle.addEventListener('dragend',finishDrag);
 handle.addEventListener('keydown',e=>{
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){
   e.preventDefault();moveBy(id,e.key==='ArrowUp'?-1:1);
  }else if(e.key==='Home'||e.key==='End'){
   e.preventDefault();moveNote(id,e.key==='Home'?model.cards[0]?.id:null);
  }
 });
}
window.addEventListener('dragover',e=>{
 if(!dragState)return;
 e.preventDefault();
 if(e.dataTransfer)e.dataTransfer.dropEffect='move';
 dragState.y=e.clientY;
 markDrop(e.clientY);
});
window.addEventListener('drop',e=>{
 if(!dragState)return;
 e.preventDefault();
 markDrop(e.clientY);
 const {id,beforeId}=dragState;
 finishDrag();
 moveNote(id,beforeId);
});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&dragState)finishDrag()});
window.addEventListener('pagehide',()=>{if(dragState)finishDrag()});

function render(){
 const openOptions=new Set(Array.from(notes.children).filter(el=>!el.querySelector('.options').hidden).map(el=>el.dataset.id));
 if(dragState)finishDrag();
 notes.replaceChildren();$('#empty').hidden=model.cards.length!==0;
 model.cards.forEach((c,i)=>{
  const el=$('#card').content.firstElementChild.cloneNode(true), q=s=>el.querySelector(s);
  const title=q('.title'), body=q('.body'), t=q('.text'), toggle=q('.toggle'), more=q('.more'), opt=q('.options');
  el.dataset.id=c.id;
  title.value=c.title;t.value=c.text;updateStyles(el,c);
  opt.hidden=!openOptions.has(c.id);
  more.setAttribute('aria-expanded',String(!opt.hidden));
  const collapse=val=>{body.hidden=val;el.classList.toggle('collapsed',val);toggle.setAttribute('aria-expanded',String(!val));if(!val)sizeText(t)};
  title.addEventListener('input',()=>updateCard(c.id,{title:title.value}));
  t.addEventListener('input',()=>{updateCard(c.id,{text:t.value});sizeText(t)});
  toggle.onclick=()=>{const v=!body.hidden;updateCard(c.id,{collapsed:v});collapse(v)};
  more.onclick=()=>{opt.hidden=!opt.hidden;more.setAttribute('aria-expanded',String(!opt.hidden))};
  const syncTitle=()=>{const actual=model.cards.find(x=>x.id===c.id);if(actual){q('.title-ink').value=actual.titleInk??contrastText(actual.accent);q('.title-auto').disabled=actual.titleInk===null}};
  const style=(key,value)=>{updateCard(c.id,{[key]:value});const actual=model.cards.find(x=>x.id===c.id);if(actual)updateStyles(el,actual);syncTitle();sizeText(t)};
  syncTitle();
  q('.title-ink').oninput=e=>style('titleInk',e.target.value);
  q('.title-auto').onclick=()=>style('titleInk',null);
  q('.accent').value=c.accent;q('.ink').value=c.ink;q('.bold').checked=c.bold;fillSelect(q('.face'),c.font);
  q('.accent').oninput=e=>style('accent',e.target.value);
  q('.ink').oninput=e=>style('ink',e.target.value);
  q('.bold').onchange=e=>style('bold',e.target.checked);
  q('.face').onchange=e=>style('font',e.target.value);
  q('.up').disabled=i===0;q('.down').disabled=i===model.cards.length-1;
  q('.up').onclick=()=>moveBy(c.id,-1,'.up');q('.down').onclick=()=>moveBy(c.id,1,'.down');
  q('.delete').onclick=()=>{if(confirm('Eliminare questo callout?')){mutate(m=>{m.cards=m.cards.filter(x=>x.id!==c.id)});render()}};
  wireDrag(q('.drag-handle'),el,c.id);
  notes.append(el);collapse(c.collapsed);
 });
}
$('#add').onclick=()=>{const id=uid();mutate(m=>m.cards.push({id,title:'',text:'',collapsed:false,...m.defaults}));render();notes.lastElementChild?.querySelector('.title').focus()};
$('#copy-all').onclick=()=>{if(ready)copyText(allMarkdown(model.cards),$('#copy-all'))};
$('#settings').onclick=()=>{const p=$('#preferences');p.hidden=!p.hidden;$('#settings').setAttribute('aria-expanded',String(!p.hidden))};
$('#font').onchange=e=>mutate(m=>m.defaults.font=e.target.value);$('#defaultText').oninput=e=>mutate(m=>m.defaults.ink=e.target.value);$('#defaultColor').oninput=e=>{mutate(m=>m.defaults.accent=e.target.value);titlePrefs()};$('#defaultBold').onchange=e=>mutate(m=>m.defaults.bold=e.target.checked);
$('#defaultTitle').oninput=e=>{mutate(m=>m.defaults.titleInk=e.target.value);titlePrefs()};
$('#defaultTitleAuto').onclick=()=>{mutate(m=>m.defaults.titleInk=null);titlePrefs()};
$('#export').onclick=()=>{if(!model)return;const u=URL.createObjectURL(new Blob([JSON.stringify(model,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='notes-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$('#import').onclick=()=>$('#file').click();$('#file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const incoming=clean(JSON.parse(await file.text()));if(confirm('Sostituire tutte le note con questo backup?')){mutate(m=>{m.defaults=incoming.defaults;m.cards=incoming.cards});prefs();render()}}catch(err){alert('Backup non valido: '+err.message)}finally{e.target.value=''}};
window.addEventListener('resize',()=>notes.querySelectorAll('.text').forEach(sizeText));
window.addEventListener('storage',e=>{if(e.key!==KEY||!ready)return;const latest=journal();if(latest&&latest.rev>model.rev){model=latest;prefs();render();setStatus('Salvato automaticamente')}});
(async()=>{try{const local=journal();
 let remote=null, upgrade=false;
 try{upgrade=needsMigration(JSON.parse(localStorage.getItem(KEY)||'null'))}catch{}
 try{
  const data=await chrome.storage.local.get(KEY);
  if(data[KEY]){upgrade=upgrade||needsMigration(data[KEY]);remote=clean(data[KEY])}
 }catch(e){if(!local)throw e}
 // Another panel may have saved while the asynchronous storage read was pending.
 const currentLocal=journal();
 const latestLocal=currentLocal&&(!local||currentLocal.rev>=local.rev)?currentLocal:local;
 model=latestLocal&&(!remote||latestLocal.rev>=remote.rev)?latestLocal:remote;
 const recover=!!latestLocal&&(!remote||latestLocal.rev>remote.rev);
 if(!model)model={version:2,rev:0,defaults:{...defaults},cards:[{id:uid(),title:'Prima nota',text:'',collapsed:false,...defaults}]};
 ready=true;$('#add').disabled=false;$('#copy-all').disabled=false;prefs();render();
 if(upgrade||recover||(!latestLocal&&!remote))save();
 else{try{localStorage.setItem(KEY,JSON.stringify(model))}catch{}setStatus('Salvato automaticamente')}
}catch(e){setStatus('Errore di caricamento',true);console.error(e)}})();
