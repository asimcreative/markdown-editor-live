import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../js/lib/markdown.js';

const md = (src, options) => render(src, { headingIds: false, ...options });

test('tight bullet list', () => {
  assert.equal(md('- one\n- two'), '<ul>\n<li>one</li>\n<li>two</li>\n</ul>\n');
  assert.equal(md('* star\n* list'), '<ul>\n<li>star</li>\n<li>list</li>\n</ul>\n');
});

test('changing the bullet character starts a new list', () => {
  assert.equal(md('- a\n+ b'), '<ul>\n<li>a</li>\n</ul>\n<ul>\n<li>b</li>\n</ul>\n');
});

test('ordered lists keep their start number', () => {
  assert.equal(md('1. one\n2. two'), '<ol>\n<li>one</li>\n<li>two</li>\n</ol>\n');
  assert.equal(md('7) seven\n8) eight'), '<ol start="7">\n<li>seven</li>\n<li>eight</li>\n</ol>\n');
});

test('a blank line between items makes the list loose', () => {
  assert.equal(md('- a\n\n- b'), '<ul>\n<li>\n<p>a</p>\n</li>\n<li>\n<p>b</p>\n</li>\n</ul>\n');
  assert.equal(md('- a\n\n  second para'), '<ul>\n<li>\n<p>a</p>\n<p>second para</p>\n</li>\n</ul>\n');
});

test('an empty item followed by a blank line does not split the list', () => {
  assert.equal(
    md('1. one\n2.\n\n3. three'),
    '<ol>\n<li>\n<p>one</p>\n</li>\n<li>\n</li>\n<li>\n<p>three</p>\n</li>\n</ol>\n',
  );
  // CommonMark example 315.
  assert.equal(md('* a\n*\n\n* c').match(/<ul>/g).length, 1);
  assert.equal(md('- a\n-\n\ntext'), '<ul>\n<li>a</li>\n<li></li>\n</ul>\n<p>text</p>\n');
});

test('nested lists by indentation', () => {
  assert.equal(
    md('- a\n  - b\n    - c\n- d'),
    '<ul>\n<li>a\n<ul>\n<li>b\n<ul>\n<li>c</li>\n</ul>\n</li>\n</ul>\n</li>\n<li>d</li>\n</ul>\n',
  );
  assert.equal(
    md('1. step\n   - detail\n2. next'),
    '<ol>\n<li>step\n<ul>\n<li>detail</li>\n</ul>\n</li>\n<li>next</li>\n</ol>\n',
  );
});

test('nested list with a tab indent', () => {
  assert.equal(md('- a\n\t- b'), '<ul>\n<li>a\n<ul>\n<li>b</li>\n</ul>\n</li>\n</ul>\n');
});

test('task list items', () => {
  assert.equal(
    md('- [ ] todo\n- [x] done\n- [X] also done\n- plain'),
    '<ul class="contains-task-list">\n' +
      '<li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox" disabled /> todo</li>\n' +
      '<li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox" disabled checked /> done</li>\n' +
      '<li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox" disabled checked /> also done</li>\n' +
      '<li>plain</li>\n</ul>\n',
  );
  assert.equal(md('- [ ]'), '<ul>\n<li>[ ]</li>\n</ul>\n');
  assert.equal(
    md('- [x] loose\n\n- [ ] task'),
    '<ul class="contains-task-list">\n' +
      '<li class="task-list-item">\n<p><input type="checkbox" class="task-list-item-checkbox" disabled checked /> loose</p>\n</li>\n' +
      '<li class="task-list-item">\n<p><input type="checkbox" class="task-list-item-checkbox" disabled /> task</p>\n</li>\n</ul>\n',
  );
});

test('list items can hold code, quotes and headings', () => {
  assert.equal(md('- ```js\n  x()\n  ```'), '<ul>\n<li>\n<pre><code class="language-js">x()\n</code></pre>\n</li>\n</ul>\n');
  assert.equal(md('- > quoted'), '<ul>\n<li>\n<blockquote>\n<p>quoted</p>\n</blockquote>\n</li>\n</ul>\n');
});

test('lazy continuation lines join the item paragraph', () => {
  assert.equal(md('- first\nlazy'), '<ul>\n<li>first\nlazy</li>\n</ul>\n');
});

test('text after a heading or code block in an item is not part of the item', () => {
  assert.equal(md('- # Title\ntext', { headingIds: false }), '<ul>\n<li>\n<h1>Title</h1>\n</li>\n</ul>\n<p>text</p>\n');
  assert.equal(md('- ```\n  code\n  ```\ntext'), '<ul>\n<li>\n<pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>text</p>\n');
});

test('only ordered lists starting at 1 interrupt a paragraph', () => {
  assert.equal(md('The year\n2026. was good'), '<p>The year\n2026. was good</p>\n');
  assert.equal(md('Steps:\n1. go'), '<p>Steps:</p>\n<ol>\n<li>go</li>\n</ol>\n');
  assert.equal(md('Items:\n- a'), '<p>Items:</p>\n<ul>\n<li>a</li>\n</ul>\n');
});

test('a thematic break wins over a list item', () => {
  assert.equal(md('- a\n* * *'), '<ul>\n<li>a</li>\n</ul>\n<hr />\n');
});

test('list items get data-line for scroll sync', () => {
  assert.equal(md('- a\n- b', { sourceLines: true }), '<ul data-line="0">\n<li data-line="0">a</li>\n<li data-line="1">b</li>\n</ul>\n');
});
