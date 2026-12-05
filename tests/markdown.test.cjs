// Regression tests for existing notes, removed blocks, and Markdown export.
// These exercise the real model code; browser interactions are tested separately.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../panel.js'), 'utf8');
const boot = source.lastIndexOf('(async()=>{try{const local=journal()');
assert.ok(boot > 0, 'Locate initialization before loading model functions');
const nodes = new Map();
const context = vm.createContext({
  document: {
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, {addEventListener() {}, classList: {toggle() {}}});
      return nodes.get(selector);
    },
    addEventListener() {},
  },
  window: {addEventListener() {}},
  crypto,
  console,
});
vm.runInContext(source.slice(0, boot), context);
const json = value => JSON.parse(JSON.stringify(value));

test('ordinary notes retain title, body, collapse state, and chosen colors', () => {
  const raw = {cards: [{id: 'note', title: 'Recovery', text: 'Prima riga\n\nSeconda riga', collapsed: true,
    accent: '#ffffff', ink: '#123456', font: 'Courier New', bold: true}]};
  const before = JSON.stringify(raw);
  const note = context.clean(raw).cards[0];
  assert.equal(note.title, 'Recovery');
  assert.equal(note.text, raw.cards[0].text);
  assert.equal(note.collapsed, true);
  assert.equal(note.accent, '#ffffff');
  assert.equal(note.ink, '#123456');
  assert.equal(note.font, 'Courier New');
  assert.equal(note.bold, true);
  assert.equal(Object.hasOwn(note, 'blocks'), false);
  assert.equal(JSON.stringify(raw), before, 'Migration must not mutate the source backup');
});

test('legacy code and completed tasks remain visible as ordinary note text', () => {
  const raw = {version: 1, cards: [{id: 'old', title: 'Progetto', text: 'Appunti', blocks: [
    {id: 'code', type: 'code', language: 'python', text: 'print("ciao")\n'},
    {id: 'tasks', type: 'checklist', items: [
      {id: 'done', text: 'Scaricare il file', done: true},
      {id: 'todo', text: 'Leggere\nREADME', done: false},
    ]},
  ]}]};
  const note = context.clean(raw).cards[0];
  assert.equal(note.text, 'Appunti\n\n```python\nprint("ciao")\n```\n\n- [x] Scaricare il file\n- [ ] Leggere README');
  assert.equal(Object.hasOwn(note, 'blocks'), false);
  assert.equal(context.allMarkdown([note]), '> [!note]+ Progetto\n> Appunti\n>\n> ```python\n> print("ciao")\n> ```\n>\n> - [x] Scaricare il file\n> - [ ] Leggere README\n');
});

test('migration is idempotent after saving and reopening a JSON backup', () => {
  const first = context.clean({cards: [{id: 'one', text: 'Nota', blocks: [
    {type: 'code', language: 'bash', text: 'printf "ok"'},
    {type: 'checklist', items: [{text: 'Completato', done: true}]},
  ]}]});
  const second = context.clean(json(first));
  const third = context.clean(json(second));
  assert.deepEqual(json(second), json(first));
  assert.deepEqual(json(third), json(first));
});

test('code containing Markdown fences, HTML, and Unicode is preserved without evaluation', () => {
  const script = '<script>globalThis.executed = true</script>\n```\nCaffè ☕';
  const note = context.clean({cards: [{id: 'safe', blocks: [
    {type: 'code', language: 'html', text: script},
  ]}]}).cards[0];
  assert.equal(note.text, '````html\n' + script + '\n````');
  assert.equal(context.executed, undefined);
});

test('pre-block backups and empty legacy checklists do not gain blank content', () => {
  const result = context.clean({cards: [
    {id: 'v1', title: 'Originale', text: 'Senza blocchi'},
    {id: 'empty', text: '', blocks: [{type: 'checklist', items: []}]},
  ]});
  assert.equal(result.cards[0].text, 'Senza blocchi');
  assert.equal(result.cards[1].text, '');
  assert.equal(context.allMarkdown([]), '');
});

test('invalid optional formatting falls back and duplicate IDs are repaired', () => {
  const result = context.clean({defaults: {accent: '#ffffff', ink: '#abcdef'}, cards: [
    {id: 'same', accent: 'bad', ink: 'transparent', font: 'missing'},
    {id: 'same', text: 'Seconda'},
  ]});
  assert.equal(result.cards[0].accent, '#ffffff');
  assert.equal(result.cards[0].ink, '#abcdef');
  assert.equal(result.cards[0].font, 'System');
  assert.notEqual(result.cards[1].id, 'same');
  assert.equal(new Set(result.cards.map(card => card.id)).size, 2);
  assert.throws(() => context.clean({cards: [null]}));
});

test('Markdown follows current callout order and keeps collapsed callouts', () => {
  const cards = context.clean({cards: [
    {id: 'b', title: 'Seconda', text: 'B', collapsed: true},
    {id: 'a', title: 'Prima', text: 'A', collapsed: false},
  ]}).cards;
  assert.equal(context.allMarkdown(cards), '> [!note]- Seconda\n> B\n\n> [!note]+ Prima\n> A\n');
});

test('custom title colors survive reopening and explicit automatic mode overrides a default', () => {
  const first = context.clean({defaults: {titleInk: '#123456'}, cards: [
    {id: 'custom', titleInk: '#abcdef'},
    {id: 'auto', titleInk: null},
  ]});
  assert.equal(first.defaults.titleInk, '#123456');
  assert.equal(first.cards[0].titleInk, '#abcdef');
  assert.equal(first.cards[1].titleInk, null);
  const restored = context.clean(json(first));
  assert.equal(restored.defaults.titleInk, '#123456');
  assert.equal(restored.cards[0].titleInk, '#abcdef');
  assert.equal(restored.cards[1].titleInk, null);
  const legacy = context.clean({cards: [{id: 'old'}]});
  assert.equal(legacy.cards[0].titleInk, null);
});
