/**
 * Builders for the downloads: a standalone HTML page with its own CSS and
 * file names derived from the document title.
 */

import { escapeHtml } from './escape.js';
import { parseInline } from './inline.js';
import { parse, render } from './markdown.js';
import { PREVIEW_CSS } from './preview-css.js';

/**
 * Title for exports: the text of the first heading, else a fallback.
 *
 * @param {string} source
 * @param {string} [fallback]
 */
export function titleFromMarkdown(source, fallback = 'Untitled document') {
  const { blocks, refs } = parse(source);
  /** @type {import('./markdown.js').Block[]} */
  const queue = [...blocks];
  while (queue.length) {
    const block = /** @type {import('./markdown.js').Block} */ (queue.shift());
    if (block.type === 'heading') {
      const plain = parseInline(block.text, refs).plain.replace(/\s+/g, ' ').trim();
      if (plain) return plain;
    }
    if (block.type === 'blockquote') queue.unshift(...block.children);
  }
  return fallback;
}

/**
 * A safe, readable file name (without extension) for a title.
 *
 * @param {string} title
 */
export function fileBaseName(title) {
  const base = String(title ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return base || 'document';
}

/**
 * @typedef {object} ExportOptions
 * @property {string} [title] page title; defaults to the first heading
 * @property {'light' | 'dark' | 'auto'} [theme] color theme of the page
 */

/**
 * Build a complete HTML document for the Markdown source. The page has no
 * external references: styles are inline and a Content-Security-Policy
 * blocks scripts, so the file is safe to open or share as is.
 *
 * @param {string} source
 * @param {ExportOptions} [options]
 */
export function buildStandaloneHtml(source, options = {}) {
  const title = options.title ?? titleFromMarkdown(source);
  const theme = options.theme === 'light' || options.theme === 'dark' ? options.theme : 'auto';
  const body = render(source, { sourceLines: false, headingIds: true });

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src http: https: data:; style-src 'unsafe-inline'">
<meta name="color-scheme" content="${theme === 'auto' ? 'light dark' : theme}">
<title>${escapeHtml(title)}</title>
<style>
html, body { margin: 0; }
body.md-body { min-height: 100vh; }
.md-doc { max-width: 760px; margin: 0 auto; padding: 48px 24px 72px; }
@media (max-width: 600px) { .md-doc { padding: 28px 16px 48px; } }
@media print { .md-doc { max-width: none; padding: 0; } .md-body pre { white-space: pre-wrap; } }
${PREVIEW_CSS.trim()}
</style>
</head>
<body class="md-body" data-theme="${theme}">
<main class="md-doc">
${body}</main>
</body>
</html>
`;
}
