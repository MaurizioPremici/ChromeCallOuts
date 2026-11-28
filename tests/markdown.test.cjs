// Pure tests for migration and Markdown (no browser dependency)
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../panel.js'),'utf8');
const context=vm.createContext({document:{querySelector(){return {}}},crypto:require('node:crypto'),console});
vm.runInContext(src.slice(0,src.indexOf('function clean(raw)')),context);
const run=s=>vm.runInContext(s,context);
assert.equal(run('normalizeBlocks(undefined).length'),0);
assert.equal(run("normalizeBlocks([{type:'code',text:'abc'}])[0].text"),'abc');
assert.equal(run("codeMarkdown({language:'bash',text:'ls'})"),'\x60\x60\x60bash\nls\n\x60\x60\x60');
assert.equal(run("cardMarkdown({title:'A',text:'B',collapsed:true,blocks:[]})"),'> [!note]- A\n> B');
assert.ok(run("cardMarkdown({title:'A',text:'',blocks:[{type:'checklist',items:[{text:'X',done:true}]}]})").includes('> - [x] X'));
console.log('5 Markdown smoke assertions passed');
