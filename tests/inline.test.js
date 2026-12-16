import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLabel, parseInline, renderInline } from '../js/lib/inline.js';

const r = (src, refs) => renderInline(src, refs);

test('plain text is escaped', () => {
  assert.equal(r('Tom & Jerry <3 "quotes"'), 'Tom &amp; Jerry &lt;3 &quot;quotes&quot;');
});

test('emphasis and strong emphasis', () => {
  assert.equal(r('*em* and _em_'), '<em>em</em> and <em>em</em>');
  assert.equal(r('**strong** and __strong__'), '<strong>strong</strong> and <strong>strong</strong>');
  assert.equal(r('***both***'), '<em><strong>both</strong></em>');
  assert.equal(r('**bold *nested* bold**'), '<strong>bold <em>nested</em> bold</strong>');
  assert.equal(r('*a **b** c*'), '<em>a <strong>b</strong> c</em>');
});

test('emphasis follows flanking rules', () => {
  assert.equal(r('snake_case_name'), 'snake_case_name');
  assert.equal(r('2 * 3 * 4'), '2 * 3 * 4');
  assert.equal(r('a * not em*'), 'a * not em*');
  assert.equal(r('in*word*emphasis'), 'in<em>word</em>emphasis');
  assert.equal(r('**unclosed'), '**unclosed');
  assert.equal(r('*(*foo*)*'), '<em>(<em>foo</em>)</em>');
});

test('strikethrough with ~~', () => {
  assert.equal(r('~~gone~~ stays'), '<del>gone</del> stays');
  assert.equal(r('~~~three~~~'), '~~~three~~~');
});

test('backslash escapes', () => {
  assert.equal(r('\\*literal\\* \\_too\\_'), '*literal* _too_');
  assert.equal(r('\\[not a link\\](x)'), '[not a link](x)');
  assert.equal(r('C:\\Users'), 'C:\\Users');
});

test('code spans keep their content literal', () => {
  assert.equal(r('use `npm test`'), 'use <code>npm test</code>');
  assert.equal(r('`` a ` b ``'), '<code>a ` b</code>');
  assert.equal(r('`*not em* <b>`'), '<code>*not em* &lt;b&gt;</code>');
  assert.equal(r('`unclosed'), '`unclosed');
  assert.equal(r('`line\nbreak`'), '<code>line break</code>');
});

test('inline links with titles and nested formatting', () => {
  assert.equal(r('[site](https://example.com)'), '<a href="https://example.com">site</a>');
  assert.equal(r('[site](https://example.com "Home")'), '<a href="https://example.com" title="Home">site</a>');
  assert.equal(r('[**bold** link](/a)'), '<a href="/a"><strong>bold</strong> link</a>');
  assert.equal(r('[a](<my file.md>)'), '<a href="my%20file.md">a</a>');
  assert.equal(r('[wiki](https://en.wikipedia.org/wiki/Foo_(bar))'), '<a href="https://en.wikipedia.org/wiki/Foo_(bar)">wiki</a>');
  assert.equal(r('[not a link] (x)'), '[not a link] (x)');
});

test('links cannot nest', () => {
  assert.equal(r('[outer [inner](/i)](/o)'), '[outer <a href="/i">inner</a>](/o)');
});

test('reference links: full, collapsed and shortcut', () => {
  const refs = new Map([['docs', { dest: 'https://example.com/docs', title: 'Docs' }]]);
  assert.equal(r('[read][Docs]', refs), '<a href="https://example.com/docs" title="Docs">read</a>');
  assert.equal(r('[docs][]', refs), '<a href="https://example.com/docs" title="Docs">docs</a>');
  assert.equal(r('[DOCS]', refs), '<a href="https://example.com/docs" title="Docs">DOCS</a>');
  assert.equal(r('[missing]', refs), '[missing]');
});

test('normalizeLabel collapses space and case', () => {
  assert.equal(normalizeLabel('  Foo   Bar\n Baz '), 'foo bar baz');
});

test('images use plain text alt', () => {
  assert.equal(
    r('![A *cat* photo](cat.png "Cat")'),
    '<img src="cat.png" alt="A cat photo" title="Cat" loading="lazy" />',
  );
  assert.equal(r('[![badge](b.svg)](https://x.dev)'), '<a href="https://x.dev"><img src="b.svg" alt="badge" loading="lazy" /></a>');
});

test('autolinks and bare URLs', () => {
  assert.equal(r('<https://example.com/a?b=1>'), '<a href="https://example.com/a?b=1">https://example.com/a?b=1</a>');
  assert.equal(r('<hello@example.com>'), '<a href="mailto:hello@example.com">hello@example.com</a>');
  assert.equal(r('Visit https://example.com.'), 'Visit <a href="https://example.com">https://example.com</a>.');
  assert.equal(r('(see www.example.com/x)'), '(see <a href="http://www.example.com/x">www.example.com/x</a>)');
  assert.equal(r('not a url: https://localhost'), 'not a url: https://localhost');
});

test('character references are decoded then escaped', () => {
  assert.equal(r('&copy; 2026 &amp; &lt;b&gt;'), '\u00a9 2026 &amp; &lt;b&gt;');
  assert.equal(r('&unknown;'), '&amp;unknown;');
});

test('line breaks: soft, two spaces and backslash', () => {
  assert.equal(r('one\ntwo'), 'one\ntwo');
  assert.equal(r('one  \ntwo'), 'one<br />\ntwo');
  assert.equal(r('one\\\ntwo'), 'one<br />\ntwo');
});

test('parseInline returns plain text alongside HTML', () => {
  assert.deepEqual(parseInline('Hello **big** `world`'), {
    html: 'Hello <strong>big</strong> <code>world</code>',
    plain: 'Hello big world',
  });
});
