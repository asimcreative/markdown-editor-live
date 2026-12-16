import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntities, escapeHtml, matchEntity, sanitizeUrl, unescapeMarkdown } from '../js/lib/escape.js';

test('escapeHtml escapes the five HTML special characters', () => {
  assert.equal(escapeHtml(`<a href="x" title='y'>Tom & Jerry</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;Tom &amp; Jerry&lt;/a&gt;');
  assert.equal(escapeHtml('&amp;'), '&amp;amp;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
});

test('unescapeMarkdown removes backslashes before ASCII punctuation only', () => {
  assert.equal(unescapeMarkdown('\\*not emphasis\\*'), '*not emphasis*');
  assert.equal(unescapeMarkdown('C:\\path\\file'), 'C:\\path\\file');
  assert.equal(unescapeMarkdown('\\\\'), '\\');
});

test('matchEntity decodes numeric and known named references', () => {
  assert.deepEqual(matchEntity('&copy; 2026'), { text: '\u00a9', length: 6 });
  assert.deepEqual(matchEntity('&#35;'), { text: '#', length: 5 });
  assert.deepEqual(matchEntity('&#x1F600;'), { text: '\u{1F600}', length: 9 });
  assert.deepEqual(matchEntity('&#0;'), { text: '\ufffd', length: 4 });
  assert.equal(matchEntity('&notanentity;'), null);
  assert.equal(matchEntity('& copy;'), null);
});

test('decodeEntities leaves unknown references alone', () => {
  assert.equal(decodeEntities('a &amp; b &bogus; &#65;'), 'a & b &bogus; A');
  assert.equal(decodeEntities('plain'), 'plain');
});

test('sanitizeUrl allows relative, http(s), mailto and tel links', () => {
  assert.equal(sanitizeUrl('https://example.com/a?b=1#c'), 'https://example.com/a?b=1#c');
  assert.equal(sanitizeUrl('http://example.com'), 'http://example.com');
  assert.equal(sanitizeUrl('mailto:hello@example.com'), 'mailto:hello@example.com');
  assert.equal(sanitizeUrl('tel:+923001234567'), 'tel:+923001234567');
  assert.equal(sanitizeUrl('/docs/intro'), '/docs/intro');
  assert.equal(sanitizeUrl('#section'), '#section');
  assert.equal(sanitizeUrl('./notes:draft.md'), './notes:draft.md');
  assert.equal(sanitizeUrl('my file.md'), 'my%20file.md');
  assert.equal(sanitizeUrl(''), '');
});

test('sanitizeUrl blocks script-capable schemes, including obfuscated ones', () => {
  assert.equal(sanitizeUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeUrl('JaVaScRiPt:alert(1)'), null);
  assert.equal(sanitizeUrl('  javascript:alert(1)'), null);
  assert.equal(sanitizeUrl('java\tscript:alert(1)'), null);
  assert.equal(sanitizeUrl('java\nscript:alert(1)'), null);
  assert.equal(sanitizeUrl('\u0001javascript:alert(1)'), null);
  assert.equal(sanitizeUrl('vbscript:msgbox(1)'), null);
  assert.equal(sanitizeUrl('data:text/html;base64,PHNjcmlwdD4='), null);
  assert.equal(sanitizeUrl('file:///etc/passwd'), null);
});

test('sanitizeUrl for images allows only http(s), relative and raster data URLs', () => {
  assert.equal(sanitizeUrl('https://example.com/a.png', { image: true }), 'https://example.com/a.png');
  assert.equal(sanitizeUrl('img/a.png', { image: true }), 'img/a.png');
  assert.equal(sanitizeUrl('data:image/png;base64,iVBORw0KGgo=', { image: true }), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(sanitizeUrl('data:image/svg+xml;base64,PHN2Zz4=', { image: true }), null);
  assert.equal(sanitizeUrl('javascript:alert(1)', { image: true }), null);
  assert.equal(sanitizeUrl('mailto:a@b.c', { image: true }), null);
});
