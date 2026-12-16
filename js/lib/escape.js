/**
 * Escaping and URL safety helpers shared by the renderer and the exporter.
 * Everything that ends up in HTML goes through one of these functions.
 */

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escape text for use in element content or a quoted attribute value.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[/** @type {keyof typeof HTML_ESCAPES} */ (ch)]);
}

/** ASCII punctuation that a backslash can escape (CommonMark 2.4). */
export const ASCII_PUNCT = /[!-/:-@[-`{-~]/;

/**
 * Remove backslash escapes in front of ASCII punctuation.
 *
 * @param {string} value
 */
export function unescapeMarkdown(value) {
  return value.replace(/\\([!-/:-@[-`{-~])/g, '$1');
}

/**
 * A small set of named character references. Anything not listed stays as
 * literal text (and is then escaped), which is always safe.
 */
const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  colon: ':',
  nbsp: '\u00a0',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
  hellip: '\u2026',
  mdash: '\u2014',
  ndash: '\u2013',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  laquo: '\u00ab',
  raquo: '\u00bb',
  larr: '\u2190',
  rarr: '\u2192',
  uarr: '\u2191',
  darr: '\u2193',
  harr: '\u2194',
  deg: '\u00b0',
  times: '\u00d7',
  divide: '\u00f7',
  plusmn: '\u00b1',
  middot: '\u00b7',
  bull: '\u2022',
  sect: '\u00a7',
  para: '\u00b6',
  euro: '\u20ac',
  pound: '\u00a3',
  yen: '\u00a5',
  cent: '\u00a2',
  check: '\u2713',
  hearts: '\u2665',
  star: '\u2606',
};

const ENTITY_RE = /^&(?:#([0-9]{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/;

/**
 * Try to decode a character reference at the start of `input`.
 * Returns the decoded text and how many characters were consumed, or null.
 *
 * @param {string} input
 * @returns {{ text: string, length: number } | null}
 */
export function matchEntity(input) {
  const m = ENTITY_RE.exec(input);
  if (!m) return null;

  if (m[1] !== undefined || m[2] !== undefined) {
    const code = m[1] !== undefined ? parseInt(m[1], 10) : parseInt(/** @type {string} */ (m[2]), 16);
    const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
    return { text: valid ? String.fromCodePoint(code) : '\ufffd', length: m[0].length };
  }

  const named = NAMED_ENTITIES[/** @type {keyof typeof NAMED_ENTITIES} */ (m[3])];
  return named === undefined ? null : { text: named, length: m[0].length };
}

/**
 * Decode every character reference that matchEntity understands.
 *
 * @param {string} value
 */
export function decodeEntities(value) {
  if (!value.includes('&')) return value;
  let out = '';
  let i = 0;
  while (i < value.length) {
    if (value[i] === '&') {
      const hit = matchEntity(value.slice(i));
      if (hit) {
        out += hit.text;
        i += hit.length;
        continue;
      }
    }
    out += value[i];
    i += 1;
  }
  return out;
}

const LINK_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);
const IMAGE_SCHEMES = new Set(['http', 'https']);
const SAFE_DATA_IMAGE = /^data:image\/(?:png|gif|jpe?g|webp|avif|bmp);base64,/;

/**
 * Decide whether a link or image destination is safe to put in an href/src.
 *
 * Relative URLs and http(s), mailto and tel are allowed for links. Images
 * allow http(s) and base64 raster data URLs (never SVG, which can carry
 * script). Everything else, including javascript:, vbscript: and data:
 * links, returns null so the caller can drop the link and keep the text.
 *
 * The scheme check ignores whitespace and control characters, because
 * browsers strip those while parsing (`java\tscript:` still runs).
 *
 * @param {unknown} raw
 * @param {{ image?: boolean }} [options]
 * @returns {string | null}
 */
export function sanitizeUrl(raw, { image = false } = {}) {
  const url = String(raw ?? '').trim();
  // eslint-disable-next-line no-control-regex
  const probe = url.replace(/[\u0000- \u007f-\u009f]/g, '').toLowerCase();
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(probe);

  if (scheme) {
    const name = scheme[1];
    if (image) {
      if (!IMAGE_SCHEMES.has(name) && !(name === 'data' && SAFE_DATA_IMAGE.test(probe))) return null;
    } else if (!LINK_SCHEMES.has(name)) {
      return null;
    }
  }

  return url.replace(/ /g, '%20');
}
