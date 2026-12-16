import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countWords, documentStats, formatReadingTime, plural, stripMarkdown } from '../js/lib/stats.js';

test('countWords ignores Markdown syntax', () => {
  assert.equal(countWords('# Hello world'), 2);
  assert.equal(countWords('**bold** and _italic_'), 3);
  assert.equal(countWords('- [x] buy milk\n- [ ] call home'), 4);
  assert.equal(countWords('[read the docs](https://example.com/very/long/url)'), 3);
  assert.equal(countWords('![a cat](cat.png)'), 2);
  assert.equal(countWords('---\n***\n| --- | :-: |'), 0);
  assert.equal(countWords('```js\nconst x = 1;\n```'), 3);
});

test('countWords keeps contractions, versions and hyphenated words together', () => {
  assert.equal(countWords("don't stop"), 2);
  assert.equal(countWords('node v22.1 is well-known'), 4);
  assert.equal(countWords('snake_case word'), 2);
});

test('countWords handles non-Latin scripts', () => {
  assert.equal(countWords('یہ اردو ہے'), 3);
  assert.equal(countWords('日本語'), 3);
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t '), 0);
});

test('stripMarkdown removes reference definitions', () => {
  assert.equal(stripMarkdown('[docs]: https://example.com').trim(), '');
});

test('documentStats counts characters, lines and reading time', () => {
  const stats = documentStats('Hello world\r\nsecond line');
  assert.equal(stats.words, 4);
  assert.equal(stats.characters, 23);
  assert.equal(stats.charactersNoSpaces, 20);
  assert.equal(stats.lines, 2);
  assert.equal(stats.minutes, 1);

  assert.equal(documentStats('').lines, 0);
  assert.equal(documentStats('').minutes, 0);
  assert.equal(documentStats('word '.repeat(900)).minutes, 4);
  assert.equal(documentStats('\u{1F600}').characters, 1);
});

test('formatReadingTime and plural', () => {
  assert.equal(formatReadingTime(0), 'No reading time');
  assert.equal(formatReadingTime(3), '3 min read');
  assert.equal(plural(1, 'word'), '1 word');
  assert.equal(plural(1200, 'word'), '1,200 words');
  assert.equal(plural(2, 'entry', 'entries'), '2 entries');
});
