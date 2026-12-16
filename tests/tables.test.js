import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, splitTableRow } from '../js/lib/markdown.js';

const md = (src, options) => render(src, { headingIds: false, ...options });

test('splitTableRow handles optional outer pipes and escaped pipes', () => {
  assert.deepEqual(splitTableRow('| a | b |'), ['a', 'b']);
  assert.deepEqual(splitTableRow('a | b'), ['a', 'b']);
  assert.deepEqual(splitTableRow('| a \\| b | c |'), ['a | b', 'c']);
  assert.deepEqual(splitTableRow('| | x |'), ['', 'x']);
});

test('basic table with header and body', () => {
  assert.equal(
    md('| Name | Qty |\n| --- | --- |\n| Tea | 2 |'),
    '<div class="table-wrap"><table>\n<thead>\n<tr>\n<th>Name</th>\n<th>Qty</th>\n</tr>\n</thead>\n' +
      '<tbody>\n<tr>\n<td>Tea</td>\n<td>2</td>\n</tr>\n</tbody>\n</table></div>\n',
  );
});

test('column alignment from the delimiter row', () => {
  const html = md('| l | c | r | n |\n|:--|:-:|--:|---|\n| 1 | 2 | 3 | 4 |');
  assert.match(html, /<th style="text-align: left">l<\/th>/);
  assert.match(html, /<th style="text-align: center">c<\/th>/);
  assert.match(html, /<td style="text-align: right">3<\/td>/);
  assert.match(html, /<td>4<\/td>/);
});

test('short rows are padded and long rows are cut to the header width', () => {
  const html = md('| a | b |\n|---|---|\n| 1 |\n| 1 | 2 | 3 |');
  assert.equal((html.match(/<td>/g) ?? []).length, 4);
  assert.doesNotMatch(html, />3</);
});

test('cells support inline formatting and escaped pipes in code', () => {
  const html = md('| `a\\|b` | **bold** [link](/x) |\n|---|---|');
  assert.match(html, /<th><code>a\|b<\/code><\/th>/);
  assert.match(html, /<th><strong>bold<\/strong> <a href="\/x">link<\/a><\/th>/);
});

test('a header/delimiter cell count mismatch is not a table', () => {
  assert.equal(md('| a |\n|---|---|'), '<p>| a |\n|---|---|</p>\n');
});

test('a table ends at a blank line or another block', () => {
  const html = md('a | b\n-|-\nx | y\n\nafter\n\n| h |\n|---|\n| v |\n> quote');
  assert.match(html, /<\/table><\/div>\n<p>after<\/p>/);
  assert.match(html, /<td>v<\/td>\n<\/tr>\n<\/tbody>\n<\/table><\/div>\n<blockquote>/);
});

test('a table with only a header row has no tbody', () => {
  assert.doesNotMatch(md('| a |\n|---|'), /tbody/);
});
