import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TABLE_TEMPLATE,
  continueList,
  cycleHeading,
  diffRange,
  insertBlock,
  insertCodeBlock,
  insertLink,
  toggleLinePrefix,
  toggleWrap,
} from '../js/lib/format.js';

/** Build a state from text where ‹ and › mark the selection. */
function st(marked) {
  const start = marked.indexOf('‹');
  const end = marked.indexOf('›') - 1;
  return { value: marked.replace('‹', '').replace('›', ''), start, end };
}

/** Render a state back to the marked form. */
function show({ value, start, end }) {
  return `${value.slice(0, start)}‹${value.slice(start, end)}›${value.slice(end)}`;
}

test('toggleWrap wraps the selection and keeps it selected', () => {
  assert.equal(show(toggleWrap(st('a ‹word› b'), '**')), 'a **‹word›** b');
  assert.equal(show(toggleWrap(st('a ‹word ›b'), '**')), 'a **‹word›** b');
});

test('toggleWrap inserts a placeholder when nothing is selected', () => {
  assert.equal(show(toggleWrap(st('x ‹›y'), '**', 'bold text')), 'x **‹bold text›**y');
});

test('toggleWrap removes markers around or inside the selection', () => {
  assert.equal(show(toggleWrap(st('a **‹word›** b'), '**')), 'a ‹word› b');
  assert.equal(show(toggleWrap(st('a ‹**word**› b'), '**')), 'a ‹word› b');
  assert.equal(show(toggleWrap(st('a ~~‹gone›~~'), '~~')), 'a ‹gone›');
  assert.equal(show(toggleWrap(st('`‹code›`'), '`')), '‹code›');
});

test('italic inside bold adds a marker instead of breaking the bold', () => {
  assert.equal(show(toggleWrap(st('**‹word›**'), '*')), '***‹word›***');
  assert.equal(show(toggleWrap(st('say *‹hi›* now'), '*')), 'say ‹hi› now');
});

test('toggleLinePrefix adds and removes quote markers on each line', () => {
  assert.equal(show(toggleLinePrefix(st('‹one\ntwo›'), 'quote')), '‹> one\n> two›');
  assert.equal(show(toggleLinePrefix(st('‹> one\n> two›'), 'quote')), '‹one\ntwo›');
});

test('toggleLinePrefix numbers ordered lists and skips blank lines', () => {
  assert.equal(show(toggleLinePrefix(st('‹a\n\nb\nc›'), 'ordered')), '‹1. a\n\n2. b\n3. c›');
});

test('toggleLinePrefix switches between list types', () => {
  assert.equal(show(toggleLinePrefix(st('‹- a\n- b›'), 'task')), '‹- [ ] a\n- [ ] b›');
  assert.equal(show(toggleLinePrefix(st('‹- [ ] a\n- [x] b›'), 'bullet')), '‹- a\n- b›');
  assert.equal(show(toggleLinePrefix(st('‹1. a\n2. b›'), 'bullet')), '‹- a\n- b›');
  assert.equal(show(toggleLinePrefix(st('‹- a\n- b›'), 'bullet')), '‹a\nb›');
  assert.equal(show(toggleLinePrefix(st('  ‹- nested›'), 'ordered')), '‹  1. nested›');
});

test('toggleLinePrefix with a cursor keeps the cursor at the line end', () => {
  assert.equal(show(toggleLinePrefix(st('first\nsec‹›ond\nthird'), 'bullet')), 'first\n- second‹›\nthird');
});

test('cycleHeading goes none, H1, H2, H3, none', () => {
  let state = st('Ti‹›tle');
  state = cycleHeading(state);
  assert.equal(state.value, '# Title');
  state = cycleHeading(state);
  assert.equal(state.value, '## Title');
  state = cycleHeading(state);
  assert.equal(state.value, '### Title');
  state = cycleHeading(state);
  assert.equal(state.value, 'Title');
});

test('insertLink uses selected text as the label and selects the URL', () => {
  assert.equal(show(insertLink(st('see ‹docs› here'))), 'see [docs](‹https://›) here');
});

test('insertLink uses a selected URL as the destination', () => {
  assert.equal(show(insertLink(st('‹https://example.com›'))), '[‹link text›](https://example.com)');
  assert.equal(show(insertLink(st('‹›'), { image: true })), '![‹alt text›](https://)');
});

test('insertBlock puts blocks on their own paragraph', () => {
  assert.equal(show(insertBlock(st('para‹›'), '---')), 'para\n\n---‹›\n');
  assert.equal(show(insertBlock(st('para\n‹›\nnext'), '---')), 'para\n\n---‹›\n\nnext');
  assert.equal(show(insertBlock(st('‹›'), '---')), '---‹›\n');
});

test('insertCodeBlock fences the selection and selects its body', () => {
  assert.equal(show(insertCodeBlock(st('‹let x = 1;›'))), '```\n‹let x = 1;›\n```\n');
  assert.equal(show(insertCodeBlock(st('‹›'))), '```\n‹code›\n```\n');
});

test('TABLE_TEMPLATE is a valid two column table', () => {
  assert.equal(TABLE_TEMPLATE.split('\n').length, 3);
});

test('diffRange finds the smallest replacement', () => {
  assert.deepEqual(diffRange('hello world', 'hello **world**'), { from: 6, to: 11, text: '**world**' });
  assert.deepEqual(diffRange('abc', 'abc'), { from: 3, to: 3, text: '' });
  assert.deepEqual(diffRange('aaa', 'aaaa'), { from: 3, to: 3, text: 'a' });
  assert.deepEqual(diffRange('> a\n> b', 'a\nb'), { from: 0, to: 6, text: 'a\n' });
});

test('continueList starts the next item with the same marker', () => {
  assert.equal(show(continueList(st('- one‹›'))), '- one\n- ‹›');
  assert.equal(show(continueList(st('* one‹›'))), '* one\n* ‹›');
  assert.equal(show(continueList(st('  9. nine‹›'))), '  9. nine\n  10. ‹›');
  assert.equal(show(continueList(st('1) a‹›'))), '1) a\n2) ‹›');
  assert.equal(show(continueList(st('- [x] done‹›'))), '- [x] done\n- [ ] ‹›');
  assert.equal(show(continueList(st('> quote‹›'))), '> quote\n> ‹›');
});

test('continueList splits an item at the cursor', () => {
  assert.equal(show(continueList(st('- ab‹›cd'))), '- ab\n- ‹›cd');
});

test('continueList ends the list on an empty item', () => {
  assert.equal(show(continueList(st('- one\n- ‹›'))), '- one\n‹›');
  assert.equal(show(continueList(st('- one\n- [ ] ‹›\nnext'))), '- one\n‹›\nnext');
});

test('continueList ignores plain lines, selections and the marker itself', () => {
  assert.equal(continueList(st('plain‹›')), null);
  assert.equal(continueList(st('- ‹one›')), null);
  assert.equal(continueList(st('‹›- one')), null);
});
