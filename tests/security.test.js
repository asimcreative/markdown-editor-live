import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../js/lib/markdown.js';

/**
 * Checks that must hold for any output, whatever the input:
 * no script or other active elements, no event handler attributes,
 * and no href/src with a script-capable scheme.
 *
 * @param {string} html
 */
function assertSafe(html) {
  assert.doesNotMatch(html, /<\s*(script|iframe|object|embed|style|svg|math|form|link|meta|base)\b/i, html);
  assert.doesNotMatch(html, /<[a-z][^>]*\son[a-z]+\s*=/i, html);
  assert.doesNotMatch(html, /<[a-z][^>]*\s(?:href|src)\s*=\s*"\s*(?:javascript|vbscript|data:text)/i, html);
  // Only tags the renderer itself produces may appear.
  const tags = html.match(/<\/?([a-z0-9]+)/gi) ?? [];
  const allowed = new Set([
    'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'em', 'strong', 'del', 'code', 'pre', 'a', 'img', 'br', 'hr',
    'ul', 'ol', 'li', 'input', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div',
  ]);
  for (const tag of tags) {
    assert.ok(allowed.has(tag.replace(/[</]/g, '').toLowerCase()), `unexpected tag ${tag} in ${html}`);
  }
}

test('raw HTML is shown as text, never passed through', () => {
  assert.equal(render('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n');
  assert.equal(render('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>\n');
  assert.equal(
    render('<div>\n<iframe src="https://evil.example"></iframe>\n</div>'),
    '<p>&lt;div&gt;\n&lt;iframe src=&quot;https://evil.example&quot;&gt;&lt;/iframe&gt;\n&lt;/div&gt;</p>\n',
  );
});

test('javascript: links lose their href but keep their text', () => {
  assert.equal(render('[click](javascript:alert(1))'), '<p>click</p>\n');
  assert.equal(render('[click](JAVASCRIPT:alert(1))'), '<p>click</p>\n');
  assert.equal(render('[click](<java\tscript:alert(1)>)'), '<p>click</p>\n');
  assert.equal(render('[click](vbscript:msgbox(1))'), '<p>click</p>\n');
  assert.equal(render('[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)'), '<p>click</p>\n');
});

test('entity-encoded schemes are decoded before the check', () => {
  assert.equal(render('[x](javascript&#58;alert(1))'), '<p>x</p>\n');
  assert.equal(render('[x](&#106;avascript:alert(1))'), '<p>x</p>\n');
  assert.equal(render('[x](&#x6A;avascript&colon;alert(1))'), '<p>x</p>\n');
  assertSafe(render('[x](&#x6A;avascript&colon;alert(1))'));
});

test('reference definitions and autolinks are checked too', () => {
  assert.equal(render('[x]\n\n[x]: javascript:alert(1)'), '<p>x</p>\n');
  assert.equal(render('<javascript:alert(1)>'), '<p>javascript:alert(1)</p>\n');
});

test('unsafe image sources keep only the alt text', () => {
  assert.equal(render('![pic](javascript:alert(1))'), '<p>pic</p>\n');
  assert.equal(render('![pic](data:image/svg+xml;base64,PHN2Zz4=)'), '<p>pic</p>\n');
});

test('attribute values cannot break out of their quotes', () => {
  const titled = render('[x](https://a.example "\\" onmouseover=\\"alert(1)")');
  assert.equal(titled, '<p><a href="https://a.example" title="&quot; onmouseover=&quot;alert(1)">x</a></p>\n');

  const alt = render('![a" onerror="alert(1)](x.png)');
  assert.equal(alt, '<p><img src="x.png" alt="a&quot; onerror=&quot;alert(1)" loading="lazy" /></p>\n');

  const href = render('[x](https://a.example/"onclick="alert(1))');
  assert.equal(href, '<p><a href="https://a.example/&quot;onclick=&quot;alert(1)">x</a></p>\n');

  const lang = render('```js"onclick="alert(1)\nx\n```');
  assert.equal(lang, '<pre><code class="language-js&quot;onclick=&quot;alert(1)">x\n</code></pre>\n');

  const heading = render('# "><script>alert(1)</script>');
  assertSafe(heading);
  assert.match(heading, /^<h1 id="scriptalert1script">/);
});

test('content in every block type is escaped', () => {
  const sources = [
    '> <script>x</script>',
    '- <b onclick="x">item</b>',
    '| <img src=x onerror=y> | b |\n|---|---|\n| <svg onload=z> | c |',
    '    <script>indented</script>',
    '`<script>`',
    '**<script>**',
    'Setext <script>\n===',
  ];
  for (const src of sources) assertSafe(render(src));
});

test('randomized mixes of dangerous fragments stay safe', () => {
  const pieces = [
    '<script>', '</script>', '<img src=x onerror=alert(1)>', '[', ']', '(', ')', '![', 'javascript:',
    '"', "'", '<', '>', '&#58;', '&#x3C;', '`', '*', '_', '~~', '\n', '\n\n', '> ', '- ', '1. ', '| ',
    '|---|', '```', 'onload=', 'href=', '<a href="javascript:x">', 'data:text/html,', ' ', 'text',
    'https://ok.example', '\\', '#', '[x]: javascript:alert(1)\n', '<svg/onload=alert(1)>',
  ];
  let seed = 20261216;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed;
  };
  for (let run = 0; run < 1500; run += 1) {
    let src = '';
    const length = 4 + (next() % 30);
    for (let k = 0; k < length; k += 1) src += pieces[next() % pieces.length];
    assertSafe(render(src));
  }
});

test('deeply nested input does not exhaust the stack', () => {
  for (const src of ['> '.repeat(5000) + 'deep', '- '.repeat(3000) + 'deep', '1. '.repeat(3000) + 'deep']) {
    const html = render(src);
    assert.match(html, /deep/);
    assertSafe(html);
  }
});

test('pathological inline input renders quickly', () => {
  const inputs = ['*'.repeat(20000), '['.repeat(20000), 'a_'.repeat(20000), '**a'.repeat(10000), '<'.repeat(20000), '![['.repeat(5000), '`'.repeat(5000) + 'x',
    '*a'.repeat(10000), '~~a'.repeat(10000), '[a]('.repeat(5000), '[a](x "'.repeat(5000), '[a](x)'.repeat(5000)];
  for (const src of inputs) {
    const started = performance.now();
    render(src);
    assert.ok(performance.now() - started < 2000, `slow on ${JSON.stringify(src.slice(0, 8))}`);
  }
});
