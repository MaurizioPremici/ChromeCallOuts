// Tests for ordering semantics and readable solid-color headings.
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
const ids = cards => cards.map(card => card.id);
const makeCards = () => ['a', 'b', 'c', 'd', 'e'].map(id => ({id, text: 'Note ' + id, collapsed: id === 'c'}));

test('the last callout can be moved directly into third place', () => {
  const cards = makeCards();
  assert.equal(context.moveCard(cards, 'e', 'c'), true);
  assert.deepEqual(ids(cards), ['a', 'b', 'e', 'c', 'd']);
});

test('the first callout can be moved directly to the end', () => {
  const cards = makeCards();
  assert.equal(context.moveCard(cards, 'a', null), true);
  assert.deepEqual(ids(cards), ['b', 'c', 'd', 'e', 'a']);
});

test('downward moves target the intended gap after removing the source', () => {
  const cards = makeCards();
  assert.equal(context.moveCard(cards, 'a', 'd'), true);
  assert.deepEqual(ids(cards), ['b', 'c', 'a', 'd', 'e']);
});

test('reordering preserves the same objects, text, colors, and collapse states', () => {
  const cards = makeCards();
  cards[2].accent = '#ffffff';
  const references = new Map(cards.map(card => [card.id, card]));
  const original = JSON.stringify([...cards].sort((a, b) => a.id.localeCompare(b.id)));
  assert.equal(context.moveCard(cards, 'c', 'a'), true);
  assert.deepEqual(ids(cards), ['c', 'a', 'b', 'd', 'e']);
  for (const card of cards) assert.equal(card, references.get(card.id));
  assert.equal(JSON.stringify([...cards].sort((a, b) => a.id.localeCompare(b.id))), original);
});

test('self-drop, adjacent no-op, last-to-end, and invalid IDs leave order intact', () => {
  for (const [id, before] of [['c', 'c'], ['b', 'c'], ['e', null], ['missing', 'c'], ['a', 'missing']]) {
    const cards = makeCards();
    assert.equal(context.moveCard(cards, id, before), false, JSON.stringify([id, before]));
    assert.deepEqual(ids(cards), ['a', 'b', 'c', 'd', 'e']);
  }
});

test('zero or one callout is a safe no-op', () => {
  const empty = [];
  const single = [{id: 'one', text: 'Only note'}];
  assert.equal(context.moveCard(empty, 'one', null), false);
  assert.equal(context.moveCard(single, 'one', null), false);
  assert.deepEqual(single, [{id: 'one', text: 'Only note'}]);
});

test('a saved reordered model retains its order after normalization', () => {
  const cards = makeCards();
  context.moveCard(cards, 'e', 'c');
  context.moveCard(cards, 'a', null);
  const restored = context.clean(JSON.parse(JSON.stringify({cards})));
  assert.deepEqual(Array.from(restored.cards, card => card.id), ['b', 'e', 'c', 'd', 'a']);
});

test('white and bright headings use dark text; dark headings use white', () => {
  for (const hex of ['#ffffff', '#FFFFFF', '#ffff00', '#36cbd0']) {
    assert.equal(context.contrastText(hex), '#101012', hex);
  }
  for (const hex of ['#000000', '#101012', '#161321', '#0000ff']) {
    assert.equal(context.contrastText(hex), '#ffffff', hex);
  }
});

