'use strict';
const KEY='obsidianStyleNotes.v1';
const FONTS=[['System','-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'],['Helvetica Neue','"Helvetica Neue",Helvetica,Arial,sans-serif'],['Arial','Arial,sans-serif'],['Avenir','Avenir,"Avenir Next",sans-serif'],['Verdana','Verdana,sans-serif'],['Trebuchet MS','"Trebuchet MS",sans-serif'],['Georgia','Georgia,serif'],['Times New Roman','"Times New Roman",serif'],['Menlo','Menlo,Consolas,monospace'],['Courier New','"Courier New",monospace']];
const $=s=>document.querySelector(s), notes=$('#notes'), status=$('#status');
let model=null, sequence=0, pending=Promise.resolve(), ready=false;
const color=(v,f)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:f;
const font=v=>FONTS.some(f=>f[0]===v)?v:'System';
const str=v=>typeof v==='string'?v:'';
const uid=()=>crypto.randomUUID();
const defaults={accent:'#36cbd0',ink:'#f3f4f6',font:'System',bold:false};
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
function cardMarkdown(c){
 const title=c.title.replace(/[\r\n]+/g,' ').trim()||'Nota';
 const sections=[];
 if(c.text)sections.push(c.text.replace(/\r\n?/g,'\n'));
 for(const b of c.blocks||[]){
  if(b.type==='code')sections.push(codeMarkdown(b));
  else if(b.type==='checklist'&&b.items.length)sections.push(b.items.map(t=>'- ['+(t.done?'x':' ')+'] '+t.text.replace(/[\r\n]+/g,' ')).join('\n'));
 }
 return '> [!note]'+(c.collapsed?'-':'+')+' '+title+(sections.length?'\n'+sections.join('\n\n').split('\n').map(l=>l?'> '+l:'>').join('\n'):'');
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
function getCard(id){return model.cards.find(c=>c.id===id)}
function editBlock(cardId,blockId,fn){
 mutate(m=>{const b=m.cards.find(c=>c.id===cardId)?.blocks?.find(x=>x.id===blockId);if(b)fn(b)});
}
function renderBlocks(container,cardId){
 container.replaceChildren();
 const card=getCard(cardId);
 if(!card)return;
 for(const b of card.blocks||[]){
  const block=document.createElement('section');block.className='note-block';block.dataset.blockId=b.id;
  const bar=document.createElement('div');bar.className='block-bar';block.append(bar);
  const title=document.createElement('span');title.textContent=b.type==='code'?'⌘ Codice':'☑ Checklist';bar.append(title);
  const button=(label,fn)=>{const x=document.createElement('button');x.type='button';x.textContent=label;x.onclick=fn;return x};
  if(b.type==='code'){
   const lang=document.createElement('input');lang.className='language';lang.placeholder='bash / python';lang.setAttribute('aria-label','Linguaggio del codice');lang.value=b.language;lang.oninput=()=>{const v=lang.value.replace(/[^a-zA-Z0-9_+#.-]/g,'');lang.value=v;editBlock(cardId,b.id,x=>x.language=v)};bar.append(lang);
   const copy=button('Copia',()=>{const current=getCard(cardId)?.blocks?.find(x=>x.id===b.id);if(current)copyText(current.text,copy)});bar.append(copy);
   const input=document.createElement('textarea');input.className='code-input';input.spellcheck=false;input.placeholder='Incolla o scrivi il codice…';input.setAttribute('aria-label','Codice');input.value=b.text;input.oninput=()=>{editBlock(cardId,b.id,x=>x.text=input.value);sizeText(input)};block.append(input);
  }else{
   const count=document.createElement('span');count.className='task-count';bar.append(count);
   const refreshCount=()=>{const items=getCard(cardId)?.blocks?.find(x=>x.id===b.id)?.items||[];count.textContent=items.filter(t=>t.done).length+'/'+items.length};
   refreshCount();
   for(const task of b.items){
    const row=document.createElement('div');row.className='task-row';
    const check=document.createElement('input');check.type='checkbox';check.checked=task.done;check.setAttribute('aria-label','Completa attività');
    const input=document.createElement('input');input.type='text';input.className='task-text';input.value=task.text;input.placeholder='Attività…';input.setAttribute('aria-label','Testo attività');
    row.classList.toggle('done',task.done);
    check.onchange=()=>{editBlock(cardId,b.id,x=>{const t=x.items.find(y=>y.id===task.id);if(t)t.done=check.checked});row.classList.toggle('done',check.checked);refreshCount()};
    input.oninput=()=>editBlock(cardId,b.id,x=>{const t=x.items.find(y=>y.id===task.id);if(t)t.text=input.value});
    const del=button('×',()=>{editBlock(cardId,b.id,x=>x.items=x.items.filter(t=>t.id!==task.id));renderBlocks(container,cardId)});del.setAttribute('aria-label','Elimina attività');row.append(check,input,del);block.append(row);
   }
   const add=button('+ Attività',()=>{editBlock(cardId,b.id,x=>x.items.push({id:uid(),text:'',done:false}));renderBlocks(container,cardId);const current=[...container.children].find(x=>x.dataset.blockId===b.id);const fields=current?.querySelectorAll('.task-text');if(fields?.length)fields[fields.length-1].focus()});block.append(add);
  }
  const remove=button('×',()=>{if(confirm('Eliminare questo blocco?')){mutate(m=>{const c=m.cards.find(x=>x.id===cardId);if(c)c.blocks=c.blocks.filter(x=>x.id!==b.id)});renderBlocks(container,cardId)}});remove.setAttribute('aria-label','Elimina blocco');bar.append(remove);
  container.append(block);block.querySelectorAll('textarea').forEach(sizeText);
 }
}
function addBlock(cardId,type,container){
 const id=uid();
 mutate(m=>{const c=m.cards.find(x=>x.id===cardId);if(c){c.blocks??=[];c.blocks.push(type==='code'?{id,type,language:'',text:''}:{id,type,items:[{id:uid(),text:'',done:false}]})}});
 renderBlocks(container,cardId);
 const newBlock=[...container.children].find(x=>x.dataset.blockId===id);
 newBlock?.querySelector(type==='code'?'.code-input':'.task-text')?.focus();
}
function clean(raw){
 if(!raw||!Array.isArray(raw.cards))throw Error('Formato note non valido');
 const d=raw.defaults||{};
 const prefs={accent:color(d.accent,defaults.accent),ink:color(d.ink,defaults.ink),font:font(d.font),bold:!!d.bold};
 const ids=new Set();
 const cards=raw.cards.map(c=>{if(!c||typeof c!=='object')throw Error('Callout non valido');let id=typeof c.id==='string'&&c.id.length<100&&c.id&&!ids.has(c.id)?c.id:uid();ids.add(id);return{id,title:str(c.title),text:str(c.text),blocks:normalizeBlocks(c.blocks),collapsed:!!c.collapsed,accent:color(c.accent,prefs.accent),ink:color(c.ink,prefs.ink),font:font(c.font),bold:!!c.bold}});
 return{version:1,rev:Number.isSafeInteger(raw.rev)&&raw.rev>=0?raw.rev:0,defaults:prefs,cards};
}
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
function prefs(){fillSelect($('#font'),model.defaults.font);$('#defaultText').value=model.defaults.ink;$('#defaultColor').value=model.defaults.accent;$('#defaultBold').checked=model.defaults.bold}
function updateStyles(el,c){el.style.setProperty('--accent',c.accent);el.style.setProperty('--ink',c.ink);el.style.setProperty('--face',FONTS.find(f=>f[0]===c.font)[1]);el.style.setProperty('--weight',c.bold?'700':'400')}
function updateCard(id,patch){mutate(m=>{const c=m.cards.find(x=>x.id===id);if(c)Object.assign(c,patch)})}
function render(){
 notes.replaceChildren();$('#empty').hidden=model.cards.length!==0;
 model.cards.forEach((c,i)=>{
 const el=$('#card').content.firstElementChild.cloneNode(true), q=s=>el.querySelector(s), title=q('.title'), body=q('.body'), t=q('.text'), toggle=q('.toggle'), more=q('.more'), opt=q('.options');el.dataset.id=c.id;
 title.value=c.title;t.value=c.text;updateStyles(el,c);
 const collapse=val=>{body.hidden=val;el.classList.toggle('collapsed',val);toggle.setAttribute('aria-expanded',String(!val));if(!val){sizeText(t);el.querySelectorAll('.code-input').forEach(sizeText)}};
 title.addEventListener('input',()=>updateCard(c.id,{title:title.value}));t.addEventListener('input',()=>{updateCard(c.id,{text:t.value});sizeText(t)});
 toggle.onclick=()=>{const v=!body.hidden;updateCard(c.id,{collapsed:v});collapse(v)};
 more.onclick=()=>{opt.hidden=!opt.hidden;more.setAttribute('aria-expanded',String(!opt.hidden))};
 const style=(key,value)=>{updateCard(c.id,{[key]:value});const actual=model.cards.find(x=>x.id===c.id);if(actual)updateStyles(el,actual);sizeText(t)};
 q('.accent').value=c.accent;q('.ink').value=c.ink;q('.bold').checked=c.bold;fillSelect(q('.face'),c.font);
 q('.accent').oninput=e=>style('accent',e.target.value);q('.ink').oninput=e=>style('ink',e.target.value);q('.bold').onchange=e=>style('bold',e.target.checked);q('.face').onchange=e=>style('font',e.target.value);
 q('.up').disabled=i===0;q('.down').disabled=i===model.cards.length-1;
 function move(delta){mutate(m=>{const j=m.cards.findIndex(x=>x.id===c.id);if(j>=0&&j+delta>=0&&j+delta<m.cards.length)[m.cards[j],m.cards[j+delta]]=[m.cards[j+delta],m.cards[j]]});render()}
 q('.up').onclick=()=>move(-1);q('.down').onclick=()=>move(1);q('.delete').onclick=()=>{if(confirm('Eliminare questo callout?')){mutate(m=>{m.cards=m.cards.filter(x=>x.id!==c.id)});render()}};
 const blocks=q('.blocks');q('.add-code').onclick=()=>addBlock(c.id,'code',blocks);q('.add-checklist').onclick=()=>addBlock(c.id,'checklist',blocks);notes.append(el);renderBlocks(blocks,c.id);collapse(c.collapsed);
 });
}
$('#add').onclick=()=>{const id=uid();mutate(m=>m.cards.push({id,title:'',text:'',blocks:[],collapsed:false,...m.defaults}));render();notes.lastElementChild?.querySelector('.title').focus()};
$('#copy-all').onclick=()=>{if(ready)copyText(allMarkdown(model.cards),$('#copy-all'))};
$('#settings').onclick=()=>{const p=$('#preferences');p.hidden=!p.hidden;$('#settings').setAttribute('aria-expanded',String(!p.hidden))};
$('#font').onchange=e=>mutate(m=>m.defaults.font=e.target.value);$('#defaultText').oninput=e=>mutate(m=>m.defaults.ink=e.target.value);$('#defaultColor').oninput=e=>mutate(m=>m.defaults.accent=e.target.value);$('#defaultBold').onchange=e=>mutate(m=>m.defaults.bold=e.target.checked);
$('#export').onclick=()=>{if(!model)return;const u=URL.createObjectURL(new Blob([JSON.stringify(model,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='notes-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$('#import').onclick=()=>$('#file').click();$('#file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const incoming=clean(JSON.parse(await file.text()));if(confirm('Sostituire tutte le note con questo backup?')){mutate(m=>{m.defaults=incoming.defaults;m.cards=incoming.cards});prefs();render()}}catch(err){alert('Backup non valido: '+err.message)}finally{e.target.value=''}};
window.addEventListener('resize',()=>notes.querySelectorAll('.text,.code-input').forEach(sizeText));
window.addEventListener('storage',e=>{if(e.key!==KEY||!ready)return;const latest=journal();if(latest&&latest.rev>model.rev){model=latest;prefs();render();setStatus('Salvato automaticamente')}});
(async()=>{try{const local=journal();let remote=null;try{const data=await chrome.storage.local.get(KEY);if(data[KEY])remote=clean(data[KEY])}catch(e){if(!local)throw e};model=local&&(!remote||local.rev>=remote.rev)?local:remote;const recover=!!local&&(!remote||local.rev>remote.rev);if(!model)model={version:1,rev:0,defaults:{...defaults},cards:[{id:uid(),title:'Prima nota',text:'',blocks:[],collapsed:false,...defaults}]};ready=true;$('#add').disabled=false;$('#copy-all').disabled=false;prefs();render();if(recover||(!local&&!remote))save();else{try{localStorage.setItem(KEY,JSON.stringify(model))}catch{}setStatus('Salvato automaticamente')}}catch(e){setStatus('Errore di caricamento',true);console.error(e)}})();
