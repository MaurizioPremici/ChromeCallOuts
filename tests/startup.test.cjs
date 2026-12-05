// Exercise the actual asynchronous startup, with only DOM rendering stubbed.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const test = require('node:test');

const KEY = 'obsidianStyleNotes.v1';
const source = fs.readFileSync(path.join(__dirname, '../panel.js'), 'utf8');
const boot = source.lastIndexOf('(async()=>{try{const local=journal()');
assert.ok(boot > 0, 'Locate the real startup IIFE');

function instance(local, remote, holdRead = false) {
  let journal = local ? JSON.stringify(local) : null;
  let stored = structuredClone(remote);
  let releaseRead;
  const writes = [], errors = [], nodes = new Map();
  const context = vm.createContext({
    document: {
      querySelector(selector) {
        if (!nodes.has(selector)) nodes.set(selector, {addEventListener() {}, classList: {toggle() {}}});
        return nodes.get(selector);
      },
    },
    window: {addEventListener() {}},
    localStorage: {
      getItem() { return journal; },
      setItem(key, value) { assert.equal(key, KEY); journal = value; },
    },
    chrome: {storage: {local: {
      get(key) {
        assert.equal(key, KEY);
        // Snapshot when the read starts; another panel can save before it resolves.
        const snapshot = {[KEY]: structuredClone(stored)};
        return holdRead ? new Promise(resolve => { releaseRead = () => resolve(snapshot); }) : Promise.resolve(snapshot);
      },
      set(value) {
        stored = structuredClone(value[KEY]);
        writes.push(stored);
        return Promise.resolve();
      },
    }}},
    crypto,
    structuredClone,
    console: {error(error) { errors.push(String(error)); }},
  });
  vm.runInContext(source.slice(0, boot) + '\nrender=()=>{};prefs=()=>{};', context);
  return {
    writes,
    errors,
    open() { return vm.runInContext(source.slice(boot), context); },
    async settled(opening) { await opening; await vm.runInContext('pending', context); },
    releaseRead() { releaseRead(); },
    otherPanelSave(value) { journal = JSON.stringify(value); stored = structuredClone(value); },
    saved() { return structuredClone(stored); },
    journal() { return JSON.parse(journal); },
  };
}

test('startup migration preserves a newer journal written during the asynchronous read', async () => {
  const old = {version: 1, rev: 10, defaults: {}, cards: [{id: 'one', title: 'Nota', text: 'Old text'}]};
  const fresh = {version: 2, rev: 20, defaults: {titleInk: null}, cards: [
    {id: 'one', title: 'Nota', text: 'New edit from another panel', titleInk: '#abcdef'},
  ]};
  const app = instance(old, old, true);
  const opening = app.open();
  app.otherPanelSave(fresh);
  app.releaseRead();
  await app.settled(opening);
  assert.deepEqual(app.errors, []);
  assert.equal(app.writes.length, 1);
  assert.equal(app.saved().cards[0].text, fresh.cards[0].text);
  assert.equal(app.journal().cards[0].text, fresh.cards[0].text);
  assert.equal(app.saved().cards[0].titleInk, '#abcdef');
  assert.ok(app.saved().rev > fresh.rev);
});

test('legacy startup persists schema 2 once and reopening does not duplicate content', async () => {
  const old = {version: 1, rev: 10, defaults: {}, cards: [{id: 'old', title: 'Recovery', text: 'Appunti', blocks: [
    {type: 'code', language: 'bash', text: 'pwd'},
    {type: 'checklist', items: [{text: 'Backup', done: true}]},
  ]}]};
  const original = JSON.stringify(old);
  const first = instance(old, old);
  await first.settled(first.open());
  assert.deepEqual(first.errors, []);
  assert.equal(first.writes.length, 1);
  const expectedText = 'Appunti\n\n```bash\npwd\n```\n\n- [x] Backup';
  assert.equal(first.saved().version, 2);
  assert.equal(first.saved().cards[0].text, expectedText);
  assert.equal(Object.hasOwn(first.saved().cards[0], 'blocks'), false);
  assert.deepEqual(first.journal(), first.saved());
  assert.equal(JSON.stringify(old), original);

  const reopened = instance(first.journal(), first.saved());
  await reopened.settled(reopened.open());
  assert.deepEqual(reopened.errors, []);
  assert.equal(reopened.writes.length, 0);
  assert.equal(reopened.journal().cards[0].text, expectedText);
  assert.deepEqual(reopened.journal(), first.journal());
});
