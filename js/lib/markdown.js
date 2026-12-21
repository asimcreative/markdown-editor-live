/**
 * Block-level Markdown parser and HTML renderer.
 *
 * parse() turns source text into a small block tree (headings, paragraphs,
 * code, quotes, ...) and collects link reference definitions. render()
 * walks the tree and runs the inline parser over text content. Every node
 * remembers the source line it starts on so the preview can stay in sync
 * with the editor.
 *
 * No raw HTML is passed through: HTML-looking source is shown as text.
 */

import { decodeEntities, escapeHtml, unescapeMarkdown } from './escape.js';
import { normalizeLabel, parseInline } from './inline.js';

/**
 * @typedef {{ t: string, n: number }} Line
 * @typedef {import('./inline.js').RefMap} RefMap
 * @typedef {{ type: 'heading', level: number, text: string, line: number, end: number }} HeadingBlock
 * @typedef {{ type: 'paragraph', text: string, line: number, end: number }} ParagraphBlock
 * @typedef {{ type: 'hr', line: number, end: number }} HrBlock
 * @typedef {{ type: 'code', lang: string, text: string, line: number, end: number }} CodeBlock
 * @typedef {{ type: 'blockquote', children: Block[], line: number, end: number }} QuoteBlock
 * @typedef {{ task: boolean | null, children: Block[], line: number, end: number }} ListItem
 * @typedef {{ type: 'list', ordered: boolean, start: number, tight: boolean, items: ListItem[], line: number, end: number }} ListBlock
 * @typedef {'left' | 'center' | 'right' | null} Align
 * @typedef {{ type: 'table', align: Align[], head: string[], rows: string[][], line: number, end: number }} TableBlock
 * @typedef {HeadingBlock | ParagraphBlock | HrBlock | CodeBlock | QuoteBlock | ListBlock | TableBlock} Block
 */

const RE_HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const RE_ATX = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/;
const RE_SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;
const RE_FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const RE_QUOTE = /^ {0,3}> ?(.*)$/;
const RE_LIST = /^( {0,3})([-+*]|(\d{1,9})([.)]))(?=[ \t]|$)/;
const RE_TASK = /^\[([ xX])\][ \t]+(?=\S)/;
const RE_REF_DEF =
  /^ {0,3}\[((?:[^\\[\]]|\\.){1,999})\]:[ \t]*\n?[ \t]*(<[^<>\n]*>|\S+)(?:(?:[ \t]+|[ \t]*\n[ \t]*)("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?[ \t]*(?:\n|$)/;

/** @param {string} t */
const isBlank = (t) => /^[ \t]*$/.test(t);

/** @param {string} t */
const indentOf = (t) => /^ */.exec(t)?.[0].length ?? 0;

/**
 * Expand tabs in leading whitespace to spaces (tab stops of 4).
 *
 * @param {string} line
 */
function expandLeadingTabs(line) {
  const lead = /^[ \t]*/.exec(line)?.[0] ?? '';
  if (!lead.includes('\t')) return line;
  let col = 0;
  for (const ch of lead) col = ch === '\t' ? col + 4 - (col % 4) : col + 1;
  return ' '.repeat(col) + line.slice(lead.length);
}

/**
 * Split source into numbered lines. Handles CRLF, CR and a BOM.
 *
 * @param {string} source
 * @returns {Line[]}
 */
export function toLines(source) {
  return String(source ?? '')
    .replace(/^\ufeff/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '\ufffd')
    .split('\n')
    .map((t, n) => ({ t: expandLeadingTabs(t), n }));
}

/**
 * Match a list item marker. Returns the content indent (marker width plus
 * the spaces after it), the marker type and the first line of content.
 *
 * @param {string} t
 */
function matchListItem(t) {
  const m = RE_LIST.exec(t);
  if (!m) return null;
  let rest = t.slice(m[0].length);
  if (rest.startsWith('\t')) rest = ' '.repeat(4 - (m[0].length % 4)) + rest.slice(1);
  const spaces = indentOf(rest);
  let pad;
  if (isBlank(rest)) {
    pad = 1;
    rest = '';
  } else if (spaces >= 5) {
    // Content starts with indented code: only one space belongs to the marker.
    pad = 1;
    rest = rest.slice(1);
  } else {
    pad = spaces;
    rest = rest.slice(spaces);
  }
  const ordered = m[3] !== undefined;
  return {
    indent: m[0].length + pad,
    ordered,
    marker: ordered ? m[4] : m[2],
    start: ordered ? parseInt(m[3], 10) : 1,
    first: rest,
  };
}

/**
 * Split a table row on unescaped pipes. Leading and trailing pipes are
 * optional. Escaped pipes (\|) become a literal | in the cell, also
 * inside code spans, as in GFM.
 *
 * @param {string} row
 * @returns {string[]}
 */
export function splitTableRow(row) {
  let s = row.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cell = '';
  for (let k = 0; k < s.length; k += 1) {
    const ch = s[k];
    if (ch === '\\' && s[k + 1] === '|') {
      cell += '|';
      k += 1;
    } else if (ch === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/**
 * Parse a GFM delimiter row (`| :--- | :---: | ---: |`) into alignments.
 *
 * @param {string} row
 * @returns {Align[] | null}
 */
function parseDelimiterRow(row) {
  if (!row.includes('|') && !row.includes(':')) return null;
  if (indentOf(row) >= 4) return null;
  const cells = splitTableRow(row);
  /** @type {Align[]} */
  const align = [];
  for (const cell of cells) {
    if (!/^:?-+:?$/.test(cell)) return null;
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    align.push(left && right ? 'center' : right ? 'right' : left ? 'left' : null);
  }
  return align;
}

/**
 * Does this line start a block that ends a running paragraph?
 *
 * @param {string} t
 */
function interruptsParagraph(t) {
  if (isBlank(t)) return true;
  if (RE_ATX.test(t) || RE_HR.test(t) || RE_QUOTE.test(t)) return true;
  const fence = RE_FENCE.exec(t);
  if (fence && !(fence[2][0] === '`' && fence[3].includes('`'))) return true;
  // Only non-empty bullet items and ordered items starting at 1 can interrupt.
  const item = matchListItem(t);
  return Boolean(item && item.first !== '' && (!item.ordered || item.start === 1));
}

/**
 * Follows the lines of a quote or list item and tells whether the last one
 * leaves a paragraph open, looking through nested quotes and list items.
 * Only an open paragraph can go on lazily, that is without the `>` or the
 * indent: text after a heading, a rule or a code block starts a new block
 * outside the container. The lines are only looked at when asked, because
 * most quotes and lists have no lazy lines at all.
 */
class OpenParagraph {
  #open = false;

  #seen = 0;

  /** @type {RegExp | null} closes the fenced code block we are in */
  #closer = null;

  /** @param {Line[]} lines the content so far, without the container's own markers */
  isOpenAfter(lines) {
    for (; this.#seen < lines.length; this.#seen += 1) this.#add(lines[this.#seen].t);
    return this.#open;
  }

  /** @param {string} t */
  #add(t) {
    let rest = t;
    if (this.#closer) {
      for (let depth = 0; depth <= MAX_NESTING && RE_QUOTE.test(rest); depth += 1) rest = rest.replace(RE_QUOTE, '$1');
      if (this.#closer.test(rest)) this.#closer = null;
      this.#open = false;
      return;
    }
    if (!this.#open && indentOf(rest) >= 4) return;
    for (let depth = 0; depth <= MAX_NESTING; depth += 1) {
      const quote = RE_QUOTE.exec(rest);
      const item = quote || RE_HR.test(rest) ? null : matchListItem(rest);
      if (!quote && !item) break;
      this.#open = false;
      rest = quote ? expandLeadingTabs(quote[1]) : (item?.first ?? '');
    }
    const fence = RE_FENCE.exec(rest);
    if (fence && !(fence[2][0] === '`' && fence[3].includes('`'))) {
      this.#closer = new RegExp(`^ *${fence[2][0]}{${fence[2].length},}[ \\t]*$`);
      this.#open = false;
      return;
    }
    const heading = RE_ATX.test(rest) || (this.#open && RE_SETEXT.test(rest));
    this.#open = !isBlank(rest) && !heading && !RE_HR.test(rest) && (this.#open || indentOf(rest) < 4);
  }
}

/**
 * Pull link reference definitions off the front of a paragraph.
 *
 * @param {string} text
 * @param {RefMap} refs
 * @returns {string} what is left of the paragraph
 */
function extractRefDefs(text, refs) {
  let rest = text;
  for (;;) {
    const m = RE_REF_DEF.exec(rest);
    if (!m || m[1].trim() === '') break;
    const key = normalizeLabel(m[1]);
    let dest = m[2];
    if (dest.startsWith('<')) dest = dest.slice(1, -1);
    const title = m[3] ? m[3].slice(1, -1) : null;
    if (!refs.has(key)) {
      refs.set(key, {
        dest: decodeEntities(unescapeMarkdown(dest)),
        title: title === null ? null : decodeEntities(unescapeMarkdown(title)),
      });
    }
    rest = rest.slice(m[0].length);
  }
  return rest;
}

/**
 * Quotes and lists nested deeper than this are kept as plain text. Real
 * documents never get close, and it stops crafted input such as thousands
 * of `>` characters from exhausting the call stack.
 */
export const MAX_NESTING = 32;

/**
 * Parse a run of lines into blocks.
 *
 * @param {Line[]} lines
 * @param {RefMap} refs
 * @param {number} [depth]
 * @returns {Block[]}
 */
function parseBlocks(lines, refs, depth = 0) {
  /** @type {Block[]} */
  const out = [];

  if (depth > MAX_NESTING) {
    const text = lines.map((line) => line.t.trim()).filter(Boolean).join('\n');
    if (text) out.push({ type: 'paragraph', text, line: lines[0].n, end: lines[lines.length - 1].n });
    return out;
  }

  let i = 0;

  while (i < lines.length) {
    const { t, n } = lines[i];

    if (isBlank(t)) {
      i += 1;
      continue;
    }

    // Indented code block.
    if (indentOf(t) >= 4) {
      const start = i;
      let last = i;
      while (i < lines.length && (isBlank(lines[i].t) || indentOf(lines[i].t) >= 4)) {
        if (!isBlank(lines[i].t)) last = i;
        i += 1;
      }
      const body = lines.slice(start, last + 1).map((line) => line.t.slice(4));
      i = last + 1;
      out.push({ type: 'code', lang: '', text: `${body.join('\n')}\n`, line: n, end: lines[last].n });
      continue;
    }

    // Fenced code block.
    const fence = RE_FENCE.exec(t);
    if (fence && !(fence[2][0] === '`' && fence[3].includes('`'))) {
      const indent = fence[1].length;
      const marker = fence[2];
      const lang = unescapeMarkdown(decodeEntities(fence[3].trim().split(/\s+/)[0] ?? ''));
      const closer = new RegExp(`^ {0,3}${marker[0] === '`' ? '`' : '~'}{${marker.length},}[ \\t]*$`);
      const body = [];
      let end = n;
      i += 1;
      while (i < lines.length) {
        const line = lines[i];
        end = line.n;
        i += 1;
        if (closer.test(line.t)) break;
        const strip = Math.min(indent, indentOf(line.t));
        body.push(line.t.slice(strip));
      }
      out.push({ type: 'code', lang, text: body.length ? `${body.join('\n')}\n` : '', line: n, end });
      continue;
    }

    // ATX heading.
    const atx = RE_ATX.exec(t);
    if (atx) {
      const text = atx[2]
        .replace(/(?:^|[ \t]+)#+[ \t]*$/, '')
        .trim();
      out.push({ type: 'heading', level: atx[1].length, text, line: n, end: n });
      i += 1;
      continue;
    }

    // Thematic break.
    if (RE_HR.test(t)) {
      out.push({ type: 'hr', line: n, end: n });
      i += 1;
      continue;
    }

    // Block quote, with lazy paragraph continuation.
    if (RE_QUOTE.test(t)) {
      /** @type {Line[]} */
      const inner = [];
      const paragraph = new OpenParagraph();
      while (i < lines.length) {
        const line = lines[i];
        const quoted = RE_QUOTE.exec(line.t);
        if (quoted) {
          inner.push({ t: expandLeadingTabs(quoted[1]), n: line.n });
          i += 1;
          continue;
        }
        if (!interruptsParagraph(line.t) && paragraph.isOpenAfter(inner)) {
          inner.push(line);
          i += 1;
          continue;
        }
        break;
      }
      out.push({ type: 'blockquote', children: parseBlocks(inner, refs, depth + 1), line: n, end: inner[inner.length - 1].n });
      continue;
    }

    // List: consecutive items with the same marker type.
    const first = matchListItem(t);
    if (first) {
      /** @type {ListBlock} */
      const list = { type: 'list', ordered: first.ordered, start: first.start, tight: true, items: [], line: n, end: n };
      let blankBefore = false;

      while (i < lines.length) {
        const head = lines[i];
        const item = matchListItem(head.t);
        if (!item || item.ordered !== first.ordered || item.marker !== first.marker || RE_HR.test(head.t)) break;
        if (list.items.length && blankBefore) list.tight = false;

        /** @type {Line[]} */
        const itemLines = [{ t: item.first, n: head.n }];
        const paragraph = new OpenParagraph();
        i += 1;
        while (i < lines.length) {
          const line = lines[i];
          if (isBlank(line.t)) {
            // An item that starts empty ends at the first blank line.
            if (item.first === '' && itemLines.length === 1) break;
            itemLines.push({ t: '', n: line.n });
            i += 1;
            continue;
          }
          if (indentOf(line.t) >= item.indent) {
            itemLines.push({ t: line.t.slice(item.indent), n: line.n });
            i += 1;
            continue;
          }
          if (!matchListItem(line.t) && !interruptsParagraph(line.t) && paragraph.isOpenAfter(itemLines)) {
            itemLines.push(line);
            i += 1;
            continue;
          }
          break;
        }

        blankBefore = false;
        while (itemLines.length > 1 && isBlank(itemLines[itemLines.length - 1].t)) {
          itemLines.pop();
          blankBefore = true;
        }
        // Step over the blank lines after an empty item, so the next item
        // joins this list instead of starting a new one at its own number.
        while (i < lines.length && isBlank(lines[i].t)) {
          blankBefore = true;
          i += 1;
        }

        /** @type {boolean | null} */
        let task = null;
        const box = RE_TASK.exec(itemLines[0].t);
        if (box) {
          task = box[1] !== ' ';
          itemLines[0] = { t: itemLines[0].t.slice(box[0].length), n: itemLines[0].n };
        }

        const children = parseBlocks(itemLines, refs, depth + 1);
        for (let k = 1; k < children.length; k += 1) {
          if (children[k].line - children[k - 1].end > 1) list.tight = false;
        }
        const end = itemLines[itemLines.length - 1].n;
        list.items.push({ task, children, line: head.n, end });
        list.end = end;
      }

      out.push(list);
      continue;
    }

    // GFM table: a header row, then a delimiter row with the same cell count.
    if (t.includes('|') && i + 1 < lines.length) {
      const align = parseDelimiterRow(lines[i + 1].t);
      const head = splitTableRow(t);
      if (align && align.length === head.length) {
        const rows = [];
        let end = lines[i + 1].n;
        i += 2;
        while (i < lines.length && !interruptsParagraph(lines[i].t)) {
          const cells = splitTableRow(lines[i].t);
          rows.push(head.map((_, k) => cells[k] ?? ''));
          end = lines[i].n;
          i += 1;
        }
        out.push({ type: 'table', align, head, rows, line: n, end });
        continue;
      }
    }

    // Paragraph, possibly turned into a setext heading.
    const para = [t.replace(/^[ \t]+/, '')];
    let end = n;
    /** @type {number} */
    let setext = 0;
    i += 1;
    while (i < lines.length) {
      const line = lines[i];
      const underline = RE_SETEXT.exec(line.t);
      if (underline) {
        setext = underline[1][0] === '=' ? 1 : 2;
        end = line.n;
        i += 1;
        break;
      }
      if (interruptsParagraph(line.t)) break;
      para.push(line.t.replace(/^[ \t]+/, ''));
      end = line.n;
      i += 1;
    }

    const rest = extractRefDefs(para.join('\n'), refs);
    if (rest.trim() === '') continue;
    const text = rest.replace(/[ \t]+$/, '');
    out.push(setext ? { type: 'heading', level: setext, text, line: n, end } : { type: 'paragraph', text, line: n, end });
  }

  return out;
}

/**
 * Parse Markdown source into a block tree and reference map.
 *
 * @param {string} source
 * @returns {{ blocks: Block[], refs: RefMap }}
 */
export function parse(source) {
  /** @type {RefMap} */
  const refs = new Map();
  const blocks = parseBlocks(toLines(source), refs);
  return { blocks, refs };
}

/**
 * Turn heading text into an id: lower case, letters, digits and hyphens.
 *
 * @param {string} text
 */
export function slugify(text) {
  const value = String(text).toLowerCase();
  // Fast path for plain ASCII headings, which are the common case.
  if (/^[\x20-\x7e]*$/.test(value)) {
    return (
      value
        .replace(/[^a-z0-9\s_-]/g, '')
        .trim()
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'section'
    );
  }
  return (
    String(text)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .trim()
      .replace(/[\s_]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section'
  );
}

/**
 * @typedef {object} RenderOptions
 * @property {boolean} [sourceLines] add data-line attributes for scroll sync
 * @property {boolean} [headingIds] add id attributes to headings (default true)
 * @property {string} [idPrefix] prefix for heading ids, to avoid clashing with page ids
 */

/**
 * @param {Block[]} blocks
 * @param {RefMap} refs
 * @param {Required<RenderOptions>} options
 * @param {Map<string, number>} ids
 * @returns {string}
 */
function renderBlocks(blocks, refs, options, ids) {
  /** @param {{ line: number }} block */
  const lineAttr = (block) => (options.sourceLines ? ` data-line="${block.line}"` : '');
  let out = '';

  for (const block of blocks) {
    switch (block.type) {
      case 'heading': {
        const { html, plain } = parseInline(block.text, refs);
        let idAttr = '';
        if (options.headingIds) {
          // Count up past ids that are already used, including ones an
          // earlier heading got from its own text ("Intro 1" -> "intro-1").
          const base = slugify(plain);
          let seen = ids.get(base) ?? 0;
          let id = seen ? `${base}-${seen}` : base;
          while (seen && ids.has(id)) {
            seen += 1;
            id = `${base}-${seen}`;
          }
          ids.set(base, seen + 1);
          if (id !== base) ids.set(id, (ids.get(id) ?? 0) + 1);
          idAttr = ` id="${escapeHtml(options.idPrefix + id)}"`;
        }
        out += `<h${block.level}${idAttr}${lineAttr(block)}>${html}</h${block.level}>\n`;
        break;
      }
      case 'paragraph':
        out += `<p${lineAttr(block)}>${parseInline(block.text, refs).html}</p>\n`;
        break;
      case 'hr':
        out += `<hr${lineAttr(block)} />\n`;
        break;
      case 'code': {
        const cls = block.lang ? ` class="language-${escapeHtml(block.lang)}"` : '';
        out += `<pre${lineAttr(block)}><code${cls}>${escapeHtml(block.text)}</code></pre>\n`;
        break;
      }
      case 'list': {
        const tag = block.ordered ? 'ol' : 'ul';
        const startAttr = block.ordered && block.start !== 1 ? ` start="${block.start}"` : '';
        const taskClass = block.items.some((item) => item.task !== null) ? ' class="contains-task-list"' : '';
        out += `<${tag}${startAttr}${taskClass}${lineAttr(block)}>\n`;
        for (const item of block.items) {
          const box =
            item.task === null
              ? ''
              : `<input type="checkbox" class="task-list-item-checkbox" disabled${item.task ? ' checked' : ''} /> `;
          const liClass = item.task === null ? '' : ' class="task-list-item"';
          let inner = '';
          if (block.tight) {
            item.children.forEach((child, k) => {
              if (child.type === 'paragraph') {
                inner += parseInline(child.text, refs).html;
                if (k < item.children.length - 1) inner += '\n';
              } else {
                if (k === 0) inner += '\n';
                inner += renderBlocks([child], refs, options, ids);
              }
            });
            inner = box + inner;
          } else {
            inner = renderBlocks(item.children, refs, options, ids);
            inner = box && inner.startsWith('<p') ? inner.replace(/^<p([^>]*)>/, `<p$1>${box}`) : box + inner;
            inner = `\n${inner}`;
          }
          out += `<li${liClass}${lineAttr(item)}>${inner}</li>\n`;
        }
        out += `</${tag}>\n`;
        break;
      }
      case 'table': {
        /** @param {number} k */
        const alignAttr = (k) => (block.align[k] ? ` style="text-align: ${block.align[k]}"` : '');
        out += `<div class="table-wrap"${lineAttr(block)}><table>\n<thead>\n<tr>\n`;
        block.head.forEach((cell, k) => {
          out += `<th${alignAttr(k)}>${parseInline(cell, refs).html}</th>\n`;
        });
        out += '</tr>\n</thead>\n';
        if (block.rows.length) {
          out += '<tbody>\n';
          for (const row of block.rows) {
            out += '<tr>\n';
            row.forEach((cell, k) => {
              out += `<td${alignAttr(k)}>${parseInline(cell, refs).html}</td>\n`;
            });
            out += '</tr>\n';
          }
          out += '</tbody>\n';
        }
        out += '</table></div>\n';
        break;
      }
      case 'blockquote':
        out += `<blockquote${lineAttr(block)}>\n${renderBlocks(block.children, refs, options, ids)}</blockquote>\n`;
        break;
      default:
        break;
    }
  }

  return out;
}

/**
 * Render Markdown to an HTML string.
 *
 * @param {string} source
 * @param {RenderOptions} [options]
 */
export function render(source, options = {}) {
  const { blocks, refs } = parse(source);
  /** @type {Required<RenderOptions>} */
  const opts = { sourceLines: false, headingIds: true, idPrefix: '', ...options };
  return renderBlocks(blocks, refs, opts, new Map());
}
