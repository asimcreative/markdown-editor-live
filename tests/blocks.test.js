import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, render, slugify, toLines } from '../js/lib/markdown.js';

const md = (src, options) => render(src, options);

test('toLines normalizes line endings, BOM and leading tabs', () => {
  assert.deepEqual(toLines('\uFEFFa\r\nb\rc\n\td'), [
    { t: 'a', n: 0 },
    { t: 'b', n: 1 },
    { t: 'c', n: 2 },
    { t: '    d', n: 3 },
  ]);
});

test('ATX headings, closing hashes and ids', () => {
  assert.equal(md('# Hello *world*'), '<h1 id="hello-world">Hello <em>world</em></h1>\n');
  assert.equal(md('### Title ###'), '<h3 id="title">Title</h3>\n');
  assert.equal(md('#5 not a heading'), '<p>#5 not a heading</p>\n');
  assert.equal(md('####### seven'), '<p>####### seven</p>\n');
  assert.equal(md('# A\n# A', { idPrefix: 'md-' }), '<h1 id="md-a">A</h1>\n<h1 id="md-a-1">A</h1>\n');
  assert.equal(md('## Plain', { headingIds: false }), '<h2>Plain</h2>\n');
});

test('heading ids stay unique when a heading text looks like a numbered id', () => {
  assert.equal(
    md('# Intro\n# Intro\n# Intro 1'),
    '<h1 id="intro">Intro</h1>\n<h1 id="intro-1">Intro</h1>\n<h1 id="intro-1-1">Intro 1</h1>\n'
  );
  assert.equal(
    md('# Intro 1\n# Intro\n# Intro'),
    '<h1 id="intro-1">Intro 1</h1>\n<h1 id="intro">Intro</h1>\n<h1 id="intro-2">Intro</h1>\n'
  );
});

test('setext headings', () => {
  assert.equal(md('Title\n=====', { headingIds: false }), '<h1>Title</h1>\n');
  assert.equal(md('Sub\n---', { headingIds: false }), '<h2>Sub</h2>\n');
});

test('slugify keeps letters and digits from any script', () => {
  assert.equal(slugify('Hello, World! 2026'), 'hello-world-2026');
  assert.equal(slugify('Café déjà vu'), 'cafe-deja-vu');
  assert.equal(slugify('اردو متن'), 'اردو-متن');
  assert.equal(slugify('!!!'), 'section');
});

test('paragraphs join lines and break on blank lines', () => {
  assert.equal(md('one\ntwo\n\nthree'), '<p>one\ntwo</p>\n<p>three</p>\n');
  assert.equal(md('  indented start'), '<p>indented start</p>\n');
  assert.equal(md('trailing  '), '<p>trailing</p>\n');
});

test('thematic breaks', () => {
  assert.equal(md('***'), '<hr />\n');
  assert.equal(md('- - -'), '<hr />\n');
  assert.equal(md('___'), '<hr />\n');
  assert.equal(md('text\n\n---'), '<p>text</p>\n<hr />\n');
});

test('fenced code blocks keep content and set the language class', () => {
  assert.equal(
    md('```js\nconst a = 1 < 2 && "x";\n```'),
    '<pre><code class="language-js">const a = 1 &lt; 2 &amp;&amp; &quot;x&quot;;\n</code></pre>\n',
  );
  assert.equal(md('~~~\n*raw*\n~~~'), '<pre><code>*raw*\n</code></pre>\n');
  assert.equal(md('````\n```\nnested\n```\n````'), '<pre><code>```\nnested\n```\n</code></pre>\n');
  assert.equal(md('```\nunclosed'), '<pre><code>unclosed\n</code></pre>\n');
  assert.equal(md('  ```\n  indented\n    more\n  ```'), '<pre><code>indented\n  more\n</code></pre>\n');
  assert.equal(md('``` python extra words\nx\n```'), '<pre><code class="language-python">x\n</code></pre>\n');
});

test('indented code blocks', () => {
  assert.equal(md('    let x = 1;\n\n    x++;\n\n'), '<pre><code>let x = 1;\n\nx++;\n</code></pre>\n');
  assert.equal(md('para\n    not code'), '<p>para\nnot code</p>\n');
});

test('block quotes nest and allow lazy continuation', () => {
  assert.equal(md('> quote\n> more'), '<blockquote>\n<p>quote\nmore</p>\n</blockquote>\n');
  assert.equal(md('> quote\nlazy'), '<blockquote>\n<p>quote\nlazy</p>\n</blockquote>\n');
  assert.equal(
    md('> outer\n>> inner'),
    '<blockquote>\n<p>outer</p>\n<blockquote>\n<p>inner</p>\n</blockquote>\n</blockquote>\n',
  );
  assert.equal(md('> # Head', { headingIds: false }), '<blockquote>\n<h1>Head</h1>\n</blockquote>\n');
});

test('only an open paragraph continues lazily out of a block quote', () => {
  const quote = (html) => `<blockquote>\n${html}\n</blockquote>\n`;
  assert.equal(md('> # Note\ntext', { headingIds: false }), `${quote('<h1>Note</h1>')}<p>text</p>\n`);
  assert.equal(md('> a\n> ---\ntext', { headingIds: false }), `${quote('<h2>a</h2>')}<p>text</p>\n`);
  assert.equal(md('> ***\ntext'), `${quote('<hr />')}<p>text</p>\n`);
  assert.equal(md('> ```\n> code\n> ```\ntext'), `${quote('<pre><code>code\n</code></pre>')}<p>text</p>\n`);
  assert.equal(md('> ~~~\ntext'), `${quote('<pre><code></code></pre>')}<p>text</p>\n`);
  assert.equal(md('>     code\ntext'), `${quote('<pre><code>code\n</code></pre>')}<p>text</p>\n`);
  // Through nested containers, a paragraph still goes on.
  assert.equal(md('> - item\nlazy'), quote('<ul>\n<li>item\nlazy</li>\n</ul>'));
});

test('link reference definitions are collected and removed', () => {
  const src = 'See [the docs].\n\n[the docs]: https://example.com/docs "Docs"';
  assert.equal(md(src), '<p>See <a href="https://example.com/docs" title="Docs">the docs</a>.</p>\n');
  const { refs } = parse('[a]: /one\n[A]: /two');
  assert.deepEqual(refs.get('a'), { dest: '/one', title: null });
});

test('sourceLines adds data-line attributes with zero-based line numbers', () => {
  assert.equal(
    md('# T\n\npara\n\n---', { sourceLines: true, headingIds: false }),
    '<h1 data-line="0">T</h1>\n<p data-line="2">para</p>\n<hr data-line="4" />\n',
  );
});

test('empty input renders nothing', () => {
  assert.equal(md(''), '');
  assert.equal(md('\n\n  \n'), '');
  assert.equal(md(undefined), '');
});
