import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAFT_KEY, clearDraft, describeSave, loadDraft, saveDraft, trackUnsaved } from '../js/lib/storage.js';

function memoryStorage() {
  /** @type {Map<string, string>} */
  const map = new Map();
  return {
    getItem: (/** @type {string} */ k) => (map.has(k) ? /** @type {string} */ (map.get(k)) : null),
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => void map.set(k, String(v)),
    removeItem: (/** @type {string} */ k) => void map.delete(k),
    map,
  };
}

function throwingStorage(name) {
  const fail = () => {
    const error = new Error('denied');
    error.name = name;
    throw error;
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

test('saveDraft and loadDraft round trip', () => {
  const storage = memoryStorage();
  assert.deepEqual(saveDraft(storage, '# Hi\n\nthere', 1000), { ok: true, savedAt: 1000 });
  assert.deepEqual(loadDraft(storage), { text: '# Hi\n\nthere', savedAt: 1000 });
  assert.ok(storage.map.has(DRAFT_KEY));
});

test('an empty string is a valid draft', () => {
  const storage = memoryStorage();
  saveDraft(storage, '', 5);
  assert.deepEqual(loadDraft(storage), { text: '', savedAt: 5 });
});

test('loadDraft returns null for missing or corrupt data', () => {
  const storage = memoryStorage();
  assert.equal(loadDraft(storage), null);
  storage.setItem(DRAFT_KEY, '{not json');
  assert.equal(loadDraft(storage), null);
  storage.setItem(DRAFT_KEY, JSON.stringify({ text: 42 }));
  assert.equal(loadDraft(storage), null);
  storage.setItem(DRAFT_KEY, JSON.stringify({ text: 'ok' }));
  assert.deepEqual(loadDraft(storage), { text: 'ok', savedAt: 0 });
  assert.equal(loadDraft(null), null);
});

test('storage errors are reported, not thrown', () => {
  assert.deepEqual(saveDraft(throwingStorage('QuotaExceededError'), 'x'), { ok: false, reason: 'quota' });
  assert.deepEqual(saveDraft(throwingStorage('SecurityError'), 'x'), { ok: false, reason: 'unavailable' });
  assert.deepEqual(saveDraft(null, 'x'), { ok: false, reason: 'unavailable' });
  assert.equal(loadDraft(throwingStorage('SecurityError')), null);
  assert.doesNotThrow(() => clearDraft(throwingStorage('SecurityError')));
});

test('clearDraft removes the draft', () => {
  const storage = memoryStorage();
  saveDraft(storage, 'x');
  clearDraft(storage);
  assert.equal(loadDraft(storage), null);
});

test('a tab without edits does not overwrite a newer draft when hidden', () => {
  const storage = memoryStorage();
  const olderTab = trackUnsaved(() => saveDraft(storage, 'old text').ok);
  saveDraft(storage, 'newer text from another tab');
  olderTab.flush();
  assert.equal(loadDraft(storage)?.text, 'newer text from another tab');
});

test('flush saves pending edits once, and again after a failed save', () => {
  let calls = 0;
  let works = false;
  const autosave = trackUnsaved(() => {
    calls += 1;
    return works;
  });
  autosave.edited();
  autosave.flush();
  works = true;
  autosave.flush();
  autosave.flush();
  assert.equal(calls, 2);
  assert.equal(autosave.save(), true, 'an explicit save always writes');
  assert.equal(calls, 3);
});

test('describeSave gives a relative time', () => {
  const now = 10_000_000;
  assert.equal(describeSave(0, now), 'Not saved yet');
  assert.equal(describeSave(now - 3_000, now), 'Saved just now');
  assert.equal(describeSave(now - 30_000, now), 'Saved 30 s ago');
  assert.equal(describeSave(now - 5 * 60_000, now), 'Saved 5 min ago');
  assert.match(describeSave(now - 3 * 3_600_000, now), /^Saved at \d{2}:\d{2}$/);
});
