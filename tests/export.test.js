import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStandaloneHtml, fileBaseName, titleFromMarkdown } from '../js/lib/export.js';
import { PREVIEW_CSS } from '../js/lib/preview-css.js';

test('titleFromMarkdown uses the first heading as plain text', () => {
  assert.equal(titleFromMarkdown('intro\n\n## My *Great* `Doc`\n\n# Later'), 'My Great Doc');
  assert.equal(titleFromMarkdown('Setext Title\n============'), 'Setext Title');
  assert.equal(titleFromMarkdown('> # Quoted heading'), 'Quoted heading');
  assert.equal(titleFromMarkdown('no headings here'), 'Untitled document');
  assert.equal(titleFromMarkdown('', 'Notes'), 'Notes');
});

test('fileBaseName makes safe file names', () => {
  assert.equal(fileBaseName('My Great Doc!'), 'my-great-doc');
  assert.equal(fileBaseName('Café: déjà vu / 2026'), 'cafe-deja-vu-2026');
  assert.equal(fileBaseName('اردو'), 'document');
  assert.equal(fileBaseName('a'.repeat(100)).length, 60);
  assert.equal(fileBaseName(''), 'document');
});

test('buildStandaloneHtml is a complete page with inline styles only', () => {
  const html = buildStandaloneHtml('# Hello\n\nSome **text**.');
  assert.match(html, /^<!doctype html>\n<html lang="en">/);
  assert.match(html, /<title>Hello<\/title>/);
  assert.match(html, /<h1 id="hello">Hello<\/h1>/);
  assert.match(html, /<p>Some <strong>text<\/strong>.<\/p>/);
  assert.ok(html.includes(PREVIEW_CSS.trim()));
  assert.doesNotMatch(html, /<link\b|<script\b|@import|url\(/i);
  assert.doesNotMatch(html, /data-line=/);
});

test('buildStandaloneHtml blocks scripts with a Content-Security-Policy', () => {
  const html = buildStandaloneHtml('x');
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none';[^"]*">/);
});

test('buildStandaloneHtml escapes the title and honours the theme', () => {
  const html = buildStandaloneHtml('text', { title: '</title><script>alert(1)</script>', theme: 'dark' });
  assert.match(html, /<title>&lt;\/title&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/title>/);
  assert.match(html, /<body class="md-body" data-theme="dark">/);
  assert.match(html, /<meta name="color-scheme" content="dark">/);

  assert.match(buildStandaloneHtml('x', { theme: /** @type {any} */ ('bogus') }), /data-theme="auto"/);
});
