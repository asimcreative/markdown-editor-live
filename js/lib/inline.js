/**
 * Inline Markdown: code spans, emphasis, strikethrough, links, images,
 * autolinks, character references and line breaks.
 *
 * The parser follows the CommonMark approach: it scans once, collecting
 * text nodes plus a stack of `*`, `_` and `~` delimiter runs and `[` / `![`
 * brackets, then resolves emphasis with the "process emphasis" procedure.
 *
 * Raw HTML is never passed through: `<div>` in the source is text and comes
 * out as `&lt;div&gt;`. Link and image URLs go through sanitizeUrl().
 */

import { ASCII_PUNCT, decodeEntities, escapeHtml, matchEntity, sanitizeUrl, unescapeMarkdown } from './escape.js';

/**
 * @typedef {{ type: 'text', value: string }} TextNode
 * @typedef {{ type: 'html', value: string, plain: string }} HtmlNode
 * @typedef {{ type: 'delim', char: string, count: number, orig: number, canOpen: boolean, canClose: boolean }} DelimNode
 * @typedef {TextNode | HtmlNode | DelimNode} Node
 * @typedef {{ node: TextNode, image: boolean, active: boolean, delimBottom: number, start: number }} Bracket
 * @typedef {{ dest: string, title: string | null }} LinkRef
 * @typedef {Map<string, LinkRef>} RefMap
 */

const WHITESPACE = /\s/;
const PUNCTUATION = /[\p{P}\p{S}]/u;
const URI_AUTOLINK = /^<([a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*)>/;
const EMAIL_AUTOLINK =
  /^<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/;
const BARE_URL = /^(?:https?:\/\/|www\.)[\w-]+(?:\.[\w-]+)+[^\s<]*/i;

/**
 * Normalize a link label for reference matching: trim, collapse
 * whitespace and compare case-insensitively.
 *
 * @param {string} label
 */
export function normalizeLabel(label) {
  return label.trim().replace(/\s+/g, ' ').toUpperCase().toLowerCase();
}

/** @param {string} value @param {string} [plain] @returns {HtmlNode} */
function html(value, plain = '') {
  return { type: 'html', value, plain };
}

/** @param {Node[]} nodes */
function renderNodes(nodes) {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') out += escapeHtml(node.value);
    else if (node.type === 'html') out += node.value;
    else out += node.char.repeat(node.count);
  }
  return out;
}

/** @param {Node[]} nodes */
function plainNodes(nodes) {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') out += node.value;
    else if (node.type === 'html') out += node.plain;
    else out += node.char.repeat(node.count);
  }
  return out;
}

/**
 * Resolve emphasis between the delimiters in `delims` from index `bottom`.
 * Inserts <em>/<strong>/<del> tags into `nodes` next to the matched runs.
 *
 * @param {Node[]} nodes
 * @param {DelimNode[]} delims
 * @param {number} bottom
 */
function processEmphasis(nodes, delims, bottom) {
  const list = delims.slice(bottom);
  /** @type {Record<string, DelimNode | null>} */
  const openersBottom = {};
  let ci = 0;

  while (ci < list.length) {
    const closer = list[ci];
    if (!closer.canClose || closer.count === 0) {
      ci += 1;
      continue;
    }

    const key = `${closer.char}${closer.canOpen ? 1 : 0}${closer.orig % 3}`;
    const floorNode = openersBottom[key];
    const floor = floorNode ? list.indexOf(floorNode) : -1;

    let oi = ci - 1;
    /** @type {DelimNode | null} */
    let opener = null;
    for (; oi > floor; oi -= 1) {
      const candidate = list[oi];
      if (candidate.char !== closer.char || !candidate.canOpen || candidate.count === 0) continue;
      if (closer.char === '~') {
        if (candidate.count === closer.count) {
          opener = candidate;
          break;
        }
        continue;
      }
      const oddMatch =
        (candidate.canClose || closer.canOpen) &&
        (candidate.orig + closer.orig) % 3 === 0 &&
        !(candidate.orig % 3 === 0 && closer.orig % 3 === 0);
      if (!oddMatch) {
        opener = candidate;
        break;
      }
    }

    if (opener) {
      let use;
      let tag;
      if (closer.char === '~') {
        use = closer.count;
        tag = 'del';
      } else {
        use = closer.count >= 2 && opener.count >= 2 ? 2 : 1;
        tag = use === 2 ? 'strong' : 'em';
      }
      opener.count -= use;
      closer.count -= use;
      nodes.splice(nodes.indexOf(opener) + 1, 0, html(`<${tag}>`));
      nodes.splice(nodes.indexOf(closer), 0, html(`</${tag}>`));

      // Delimiters between the pair can no longer match anything.
      list.splice(oi + 1, ci - oi - 1);
      ci = oi + 1;
      if (opener.count === 0) {
        list.splice(oi, 1);
        ci -= 1;
      }
      if (closer.count === 0) list.splice(ci, 1);
    } else {
      openersBottom[key] = ci > 0 ? list[ci - 1] : null;
      if (!closer.canOpen) list.splice(ci, 1);
      else ci += 1;
    }
  }
}

/**
 * Skip spaces/tabs and at most one line ending.
 *
 * @param {string} src
 * @param {number} i
 */
function skipSpace(src, i) {
  let newline = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t') i += 1;
    else if (ch === '\n' && !newline) {
      newline = true;
      i += 1;
    } else break;
  }
  return i;
}

/**
 * Find the closing quote/paren of a link title starting at src[i].
 *
 * @param {string} src
 * @param {number} i
 * @returns {{ title: string, end: number } | null}
 */
function scanTitle(src, i) {
  const open = src[i];
  const close = open === '(' ? ')' : open;
  for (let k = i + 1; k < src.length; k += 1) {
    const ch = src[k];
    if (ch === '\\') {
      k += 1;
      continue;
    }
    if (open === '(' && ch === '(') return null;
    if (ch === close) return { title: src.slice(i + 1, k), end: k + 1 };
  }
  return null;
}

/**
 * Parse `(destination "title")` starting at the `(`.
 *
 * @param {string} src
 * @param {number} start
 * @returns {{ dest: string, title: string | null, end: number } | null}
 */
function parseInlineLink(src, start) {
  let i = skipSpace(src, start + 1);
  let dest = '';

  if (src[i] === '<') {
    let k = i + 1;
    for (; k < src.length; k += 1) {
      const ch = src[k];
      if (ch === '\\') {
        k += 1;
        continue;
      }
      if (ch === '\n' || ch === '<') return null;
      if (ch === '>') break;
    }
    if (src[k] !== '>') return null;
    dest = src.slice(i + 1, k);
    i = k + 1;
  } else {
    const from = i;
    let depth = 0;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '\\' && ASCII_PUNCT.test(src[i + 1] ?? '')) {
        i += 2;
        continue;
      }
      // eslint-disable-next-line no-control-regex
      if (/[\s\u0000-\u001f]/.test(ch)) break;
      if (ch === '(') depth += 1;
      if (ch === ')') {
        if (depth === 0) break;
        depth -= 1;
      }
      i += 1;
    }
    if (depth !== 0) return null;
    dest = src.slice(from, i);
  }

  const beforeTitle = i;
  i = skipSpace(src, i);
  /** @type {string | null} */
  let title = null;
  if (i > beforeTitle && (src[i] === '"' || src[i] === "'" || src[i] === '(')) {
    const scanned = scanTitle(src, i);
    if (!scanned) return null;
    title = scanned.title;
    i = skipSpace(src, scanned.end);
  }

  if (src[i] !== ')') return null;
  return {
    dest: decodeEntities(unescapeMarkdown(dest)),
    title: title === null ? null : decodeEntities(unescapeMarkdown(title)),
    end: i + 1,
  };
}

/**
 * Scan a `[label]` starting at the `[`.
 *
 * @param {string} src
 * @param {number} start
 * @returns {{ label: string, end: number } | null}
 */
function scanLabel(src, start) {
  for (let k = start + 1; k < src.length && k - start <= 1000; k += 1) {
    const ch = src[k];
    if (ch === '\\') {
      k += 1;
      continue;
    }
    if (ch === '[') return null;
    if (ch === ']') return { label: src.slice(start + 1, k), end: k + 1 };
  }
  return null;
}

/** @param {string} url */
function trimBareUrl(url) {
  let out = url.replace(/[?!.,:*_~'"]+$/, '');
  while (out.endsWith(')')) {
    const opens = out.split('(').length - 1;
    const closes = out.split(')').length - 1;
    if (closes <= opens) break;
    out = out.slice(0, -1).replace(/[?!.,:*_~'"]+$/, '');
  }
  return out;
}

/**
 * @param {string} href
 * @param {string} label
 * @param {string | null} [title]
 */
function anchor(href, label, title = null) {
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
  return `<a href="${escapeHtml(href)}"${titleAttr}>${label}</a>`;
}

/**
 * Parse inline Markdown and return both HTML and a plain-text version
 * (used for image alt text and heading ids).
 *
 * @param {string} src
 * @param {RefMap} [refs]
 * @returns {{ html: string, plain: string }}
 */
export function parseInline(src, refs = new Map()) {
  /** @type {Node[]} */
  const nodes = [];
  /** @type {DelimNode[]} */
  const delims = [];
  /** @type {Bracket[]} */
  const brackets = [];
  let text = '';

  const flush = () => {
    if (text) {
      nodes.push({ type: 'text', value: text });
      text = '';
    }
  };

  let i = 0;
  while (i < src.length) {
    const ch = src[i];

    if (ch === '\\') {
      const next = src[i + 1];
      if (next === '\n') {
        flush();
        nodes.push(html('<br />\n', '\n'));
        i += 2;
        while (src[i] === ' ' || src[i] === '\t') i += 1;
        continue;
      }
      if (next !== undefined && ASCII_PUNCT.test(next)) {
        text += next;
        i += 2;
        continue;
      }
      text += ch;
      i += 1;
      continue;
    }

    if (ch === '`') {
      let n = 0;
      while (src[i + n] === '`') n += 1;
      let k = i + n;
      let close = -1;
      while (k < src.length) {
        if (src[k] !== '`') {
          k += 1;
          continue;
        }
        let m = 0;
        while (src[k + m] === '`') m += 1;
        if (m === n) {
          close = k;
          break;
        }
        k += m;
      }
      if (close === -1) {
        text += '`'.repeat(n);
        i += n;
        continue;
      }
      let code = src.slice(i + n, close).replace(/\n/g, ' ');
      if (code.length > 1 && code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '') {
        code = code.slice(1, -1);
      }
      flush();
      nodes.push(html(`<code>${escapeHtml(code)}</code>`, code));
      i = close + n;
      continue;
    }

    if (ch === '*' || ch === '_' || ch === '~') {
      let j = i;
      while (src[j] === ch) j += 1;
      const count = j - i;
      if (ch === '~' && count > 2) {
        text += src.slice(i, j);
        i = j;
        continue;
      }
      const before = i === 0 ? '\n' : src[i - 1];
      const after = j >= src.length ? '\n' : src[j];
      const beforeSpace = WHITESPACE.test(before);
      const afterSpace = WHITESPACE.test(after);
      const beforePunct = PUNCTUATION.test(before);
      const afterPunct = PUNCTUATION.test(after);
      const left = !afterSpace && (!afterPunct || beforeSpace || beforePunct);
      const right = !beforeSpace && (!beforePunct || afterSpace || afterPunct);
      let canOpen = left;
      let canClose = right;
      if (ch === '_') {
        canOpen = left && (!right || beforePunct);
        canClose = right && (!left || afterPunct);
      }
      flush();
      /** @type {DelimNode} */
      const node = { type: 'delim', char: ch, count, orig: count, canOpen, canClose };
      nodes.push(node);
      delims.push(node);
      i = j;
      continue;
    }

    if (ch === '[' || (ch === '!' && src[i + 1] === '[')) {
      const image = ch === '!';
      flush();
      /** @type {TextNode} */
      const node = { type: 'text', value: image ? '![' : '[' };
      nodes.push(node);
      const start = i + (image ? 2 : 1);
      brackets.push({ node, image, active: true, delimBottom: delims.length, start });
      i = start;
      continue;
    }

    if (ch === ']') {
      const bracket = brackets.pop();
      if (!bracket || !bracket.active) {
        text += ']';
        i += 1;
        continue;
      }

      /** @type {{ dest: string, title: string | null } | null} */
      let target = null;
      let end = i + 1;

      if (src[i + 1] === '(') {
        const inline = parseInlineLink(src, i + 1);
        if (inline) {
          target = inline;
          end = inline.end;
        }
      }

      if (!target) {
        const innerText = src.slice(bracket.start, i);
        let label = innerText;
        let labelEnd = i + 1;
        if (src[i + 1] === '[') {
          const scanned = scanLabel(src, i + 1);
          if (scanned) {
            labelEnd = scanned.end;
            if (scanned.label.trim() !== '') label = scanned.label;
          }
        }
        const ref = label.trim() === '' ? undefined : refs.get(normalizeLabel(label));
        if (ref) {
          target = ref;
          end = labelEnd;
        }
      }

      if (!target) {
        text += ']';
        i += 1;
        continue;
      }

      flush();
      processEmphasis(nodes, delims, bracket.delimBottom);
      delims.length = bracket.delimBottom;
      const index = nodes.indexOf(bracket.node);
      const children = nodes.splice(index + 1);
      nodes.splice(index, 1);
      const plain = plainNodes(children);

      if (bracket.image) {
        const srcUrl = sanitizeUrl(target.dest, { image: true });
        if (srcUrl === null) {
          nodes.push({ type: 'text', value: plain });
        } else {
          const titleAttr = target.title ? ` title="${escapeHtml(target.title)}"` : '';
          nodes.push(html(`<img src="${escapeHtml(srcUrl)}" alt="${escapeHtml(plain)}"${titleAttr} loading="lazy" />`, plain));
        }
      } else {
        const href = sanitizeUrl(target.dest);
        const inner = renderNodes(children);
        nodes.push(html(href === null ? inner : anchor(href, inner, target.title), plain));
        // Links cannot contain other links.
        for (const open of brackets) {
          if (!open.image) open.active = false;
        }
      }
      i = end;
      continue;
    }

    if (ch === '<') {
      const rest = src.slice(i);
      const uri = URI_AUTOLINK.exec(rest);
      const email = uri ? null : EMAIL_AUTOLINK.exec(rest);
      const match = uri ?? email;
      if (match) {
        const href = uri ? sanitizeUrl(match[1]) : `mailto:${match[1]}`;
        flush();
        nodes.push(html(href === null ? escapeHtml(match[1]) : anchor(href, escapeHtml(match[1])), match[1]));
        i += match[0].length;
        continue;
      }
      text += ch;
      i += 1;
      continue;
    }

    if (ch === '&') {
      const entity = matchEntity(src.slice(i));
      if (entity) {
        text += entity.text;
        i += entity.length;
        continue;
      }
      text += ch;
      i += 1;
      continue;
    }

    if (ch === '\n') {
      const hard = / {2,}$/.test(text);
      text = text.replace(/[ \t]+$/, '');
      flush();
      nodes.push(hard ? html('<br />\n', '\n') : html('\n', ' '));
      i += 1;
      while (src[i] === ' ' || src[i] === '\t') i += 1;
      continue;
    }

    if ((ch === 'h' || ch === 'H' || ch === 'w' || ch === 'W') && (i === 0 || /[\s(*_~]/.test(src[i - 1]))) {
      const insideLink = brackets.some((b) => !b.image && b.active);
      const match = insideLink ? null : BARE_URL.exec(src.slice(i));
      if (match) {
        const url = trimBareUrl(match[0]);
        const href = /^www\./i.test(url) ? `http://${url}` : url;
        flush();
        nodes.push(html(anchor(href, escapeHtml(url)), url));
        i += url.length;
        continue;
      }
    }

    text += ch;
    i += 1;
  }

  flush();
  processEmphasis(nodes, delims, 0);
  return { html: renderNodes(nodes), plain: plainNodes(nodes) };
}

/**
 * Convenience wrapper that returns only the HTML.
 *
 * @param {string} src
 * @param {RefMap} [refs]
 */
export function renderInline(src, refs) {
  return parseInline(src, refs).html;
}
