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
function clean(raw){
 if(!raw||!Array.isArray(raw.cards))throw Error('Formato note non valido');
 const d=raw.defaults||{};
 const prefs={accent:color(d.accent,defaults.accent),ink:color(d.ink,defaults.ink),font:font(d.font),bold:!!d.bold};
 const ids=new Set();
 const cards=raw.cards.map(c=>{if(!c||typeof c!=='object')throw Error('Callout non valido');let id=typeof c.id==='string'&&c.id.length<100&&c.id&&!ids.has(c.id)?c.id:uid();ids.add(id);return{id,title:str(c.title),text:str(c.text),collapsed:!!c.collapsed,accent:color(c.accent,prefs.accent),ink:color(c.ink,prefs.ink),font:font(c.font),bold:!!c.bold}});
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
 const collapse=val=>{body.hidden=val;el.classList.toggle('collapsed',val);toggle.setAttribute('aria-expanded',String(!val));if(!val)sizeText(t)};
 title.addEventListener('input',()=>updateCard(c.id,{title:title.value}));t.addEventListener('input',()=>{updateCard(c.id,{text:t.value});sizeText(t)});
 toggle.onclick=()=>{const v=!body.hidden;updateCard(c.id,{collapsed:v});collapse(v)};
 more.onclick=()=>{opt.hidden=!opt.hidden;more.setAttribute('aria-expanded',String(!opt.hidden))};
 const style=(key,value)=>{updateCard(c.id,{[key]:value});const actual=model.cards.find(x=>x.id===c.id);if(actual)updateStyles(el,actual);sizeText(t)};
 q('.accent').value=c.accent;q('.ink').value=c.ink;q('.bold').checked=c.bold;fillSelect(q('.face'),c.font);
 q('.accent').oninput=e=>style('accent',e.target.value);q('.ink').oninput=e=>style('ink',e.target.value);q('.bold').onchange=e=>style('bold',e.target.checked);q('.face').onchange=e=>style('font',e.target.value);
 q('.up').disabled=i===0;q('.down').disabled=i===model.cards.length-1;
 function move(delta){mutate(m=>{const j=m.cards.findIndex(x=>x.id===c.id);if(j>=0&&j+delta>=0&&j+delta<m.cards.length)[m.cards[j],m.cards[j+delta]]=[m.cards[j+delta],m.cards[j]]});render()}
 q('.up').onclick=()=>move(-1);q('.down').onclick=()=>move(1);q('.delete').onclick=()=>{if(confirm('Eliminare questo callout?')){mutate(m=>{m.cards=m.cards.filter(x=>x.id!==c.id)});render()}};
 notes.append(el);collapse(c.collapsed);
 });
}
$('#add').onclick=()=>{const id=uid();mutate(m=>m.cards.push({id,title:'',text:'',collapsed:false,...m.defaults}));render();notes.lastElementChild?.querySelector('.title').focus()};
$('#settings').onclick=()=>{const p=$('#preferences');p.hidden=!p.hidden;$('#settings').setAttribute('aria-expanded',String(!p.hidden))};
$('#font').onchange=e=>mutate(m=>m.defaults.font=e.target.value);$('#defaultText').oninput=e=>mutate(m=>m.defaults.ink=e.target.value);$('#defaultColor').oninput=e=>mutate(m=>m.defaults.accent=e.target.value);$('#defaultBold').onchange=e=>mutate(m=>m.defaults.bold=e.target.checked);
$('#export').onclick=()=>{if(!model)return;const u=URL.createObjectURL(new Blob([JSON.stringify(model,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='notes-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$('#import').onclick=()=>$('#file').click();$('#file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const incoming=clean(JSON.parse(await file.text()));if(confirm('Sostituire tutte le note con questo backup?')){mutate(m=>{m.defaults=incoming.defaults;m.cards=incoming.cards});prefs();render()}}catch(err){alert('Backup non valido: '+err.message)}finally{e.target.value=''}};
window.addEventListener('resize',()=>notes.querySelectorAll('.text').forEach(sizeText));
window.addEventListener('storage',e=>{if(e.key!==KEY||!ready)return;const latest=journal();if(latest&&latest.rev>model.rev){model=latest;prefs();render();setStatus('Salvato automaticamente')}});
(async()=>{try{const local=journal();let remote=null;try{const data=await chrome.storage.local.get(KEY);if(data[KEY])remote=clean(data[KEY])}catch(e){if(!local)throw e};model=local&&(!remote||local.rev>=remote.rev)?local:remote;const recover=!!local&&(!remote||local.rev>remote.rev);if(!model)model={version:1,rev:0,defaults:{...defaults},cards:[{id:uid(),title:'Prima nota',text:'',collapsed:false,...defaults}]};ready=true;$('#add').disabled=false;prefs();render();if(recover||(!local&&!remote))save();else{try{localStorage.setItem(KEY,JSON.stringify(model))}catch{}setStatus('Salvato automaticamente')}}catch(e){setStatus('Errore di caricamento',true);console.error(e)}})();
