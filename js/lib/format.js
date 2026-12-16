/**
 * Text operations behind the toolbar and keyboard shortcuts. Each takes the
 * textarea state ({ value, start, end }) and returns the new state, so they
 * can be tested without a DOM.
 */

/** @typedef {{ value: string, start: number, end: number }} EditState */

/**
 * Wrap the selection in inline markers, or remove them if already there.
 * With no selection, inserts a placeholder and selects it.
 *
 * @param {EditState} state
 * @param {string} open
 * @param {string} [placeholder]
 * @param {string} [close]
 * @returns {EditState}
 */
export function toggleWrap(state, open, placeholder = 'text', close = open) {
  const { value } = state;
  let { start, end } = state;

  // Keep surrounding spaces outside the markers: "**word **" does not render.
  while (start < end && /\s/.test(value[start])) start += 1;
  while (end > start && /\s/.test(value[end - 1])) end -= 1;

  const selected = value.slice(start, end);

  // Markers just outside the selection: unwrap.
  if (value.slice(start - open.length, start) === open && value.slice(end, end + close.length) === close) {
    // "*" inside "**": only unwrap when the run is exactly this marker.
    const outerOpen = value[start - open.length - 1];
    const outerClose = value[end + close.length];
    const sameRun = open.length === 1 && (outerOpen === open || outerClose === close);
    if (!sameRun || open === '`') {
      return {
        value: value.slice(0, start - open.length) + selected + value.slice(end + close.length),
        start: start - open.length,
        end: end - open.length,
      };
    }
  }

  // Markers inside the selection: unwrap.
  if (selected.length >= open.length + close.length && selected.startsWith(open) && selected.endsWith(close)) {
    const inner = selected.slice(open.length, selected.length - close.length);
    return { value: value.slice(0, start) + inner + value.slice(end), start, end: start + inner.length };
  }

  const inner = selected || placeholder;
  return {
    value: value.slice(0, start) + open + inner + close + value.slice(end),
    start: start + open.length,
    end: start + open.length + inner.length,
  };
}

/**
 * Find the full lines touched by the selection.
 *
 * @param {EditState} state
 */
function lineRange({ value, start, end }) {
  const from = value.lastIndexOf('\n', start - 1) + 1;
  const stop = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const next = value.indexOf('\n', stop);
  return { from, to: next === -1 ? value.length : next };
}

const LIST_MARKER = /^(\s*)(?:[-*+] \[[ xX]\] |[-*+] |\d{1,9}[.)] )/;
const PATTERNS = {
  quote: /^( {0,3})> ?/,
  bullet: /^(\s*)[-*+] (?!\[[ xX]\] )/,
  ordered: /^(\s*)\d{1,9}[.)] /,
  task: /^(\s*)[-*+] \[[ xX]\] /,
};

/**
 * Toggle a line prefix on every selected line: quote, bullet, ordered or
 * task list. Switching between list types replaces the old marker.
 *
 * @param {EditState} state
 * @param {'quote' | 'bullet' | 'ordered' | 'task'} kind
 * @returns {EditState}
 */
export function toggleLinePrefix(state, kind) {
  const { from, to } = lineRange(state);
  const lines = state.value.slice(from, to).split('\n');
  const content = lines.filter((line) => line.trim() !== '');
  const pattern = PATTERNS[kind];
  const allHave = content.length > 0 && content.every((line) => pattern.test(line));

  let number = 0;
  const changed = lines.map((line) => {
    if (allHave) return line.replace(pattern, '$1');
    if (line.trim() === '' && lines.length > 1) return line;
    if (kind === 'quote') return `> ${line}`;
    const indent = /^\s*/.exec(line)?.[0] ?? '';
    const body = line.replace(LIST_MARKER, '$1').slice(indent.length);
    number += 1;
    const marker = kind === 'bullet' ? '- ' : kind === 'task' ? '- [ ] ' : `${number}. `;
    return indent + marker + body;
  });

  const block = changed.join('\n');
  const value = state.value.slice(0, from) + block + state.value.slice(to);
  if (state.start === state.end && lines.length === 1) {
    const cursor = from + block.length;
    return { value, start: cursor, end: cursor };
  }
  return { value, start: from, end: from + block.length };
}

/**
 * Cycle the heading level of the current line(s): none -> H1 -> H2 -> H3 -> none.
 *
 * @param {EditState} state
 * @returns {EditState}
 */
export function cycleHeading(state) {
  const { from, to } = lineRange(state);
  const lines = state.value.slice(from, to).split('\n');
  const changed = lines.map((line) => {
    if (line.trim() === '' && lines.length > 1) return line;
    const m = /^ {0,3}(#{1,6})[ \t]+/.exec(line);
    const level = m ? m[1].length : 0;
    const body = m ? line.slice(m[0].length) : line.replace(/^ {0,3}/, '');
    const next = level >= 3 ? 0 : level + 1;
    return next ? `${'#'.repeat(next)} ${body}` : body;
  });
  const block = changed.join('\n');
  const value = state.value.slice(0, from) + block + state.value.slice(to);
  const cursor = from + block.length;
  return lines.length === 1 ? { value, start: cursor, end: cursor } : { value, start: from, end: cursor };
}

/**
 * Insert a link (or image) around the selection. A selected URL becomes
 * the destination; other selected text becomes the label.
 *
 * @param {EditState} state
 * @param {{ image?: boolean }} [options]
 * @returns {EditState}
 */
export function insertLink(state, { image = false } = {}) {
  const { value, start, end } = state;
  const selected = value.slice(start, end).trim();
  const bang = image ? '!' : '';
  const before = value.slice(0, start);
  const after = value.slice(end);

  if (/^(?:https?:\/\/|mailto:|www\.)\S+$/i.test(selected)) {
    const label = image ? 'alt text' : 'link text';
    const text = `${bang}[${label}](${selected})`;
    const labelStart = start + bang.length + 1;
    return { value: before + text + after, start: labelStart, end: labelStart + label.length };
  }

  const label = selected || (image ? 'alt text' : 'link text');
  const url = 'https://';
  const text = `${bang}[${label}](${url})`;
  if (selected) {
    const urlStart = start + text.length - url.length - 1;
    return { value: before + text + after, start: urlStart, end: urlStart + url.length };
  }
  const labelStart = start + bang.length + 1;
  return { value: before + text + after, start: labelStart, end: labelStart + label.length };
}

/**
 * Insert a block (code fence, table, rule) on its own lines with a blank
 * line before and after. `select` is a [from, to] range inside `text` to
 * select afterwards.
 *
 * @param {EditState} state
 * @param {string} text
 * @param {[number, number]} [select]
 * @returns {EditState}
 */
export function insertBlock(state, text, select) {
  const { value, start, end } = state;
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const trail = after === '' ? '\n' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  const offset = start + lead.length;
  const range = select ?? [text.length, text.length];
  return {
    value: before + lead + text + trail + after,
    start: offset + range[0],
    end: offset + range[1],
  };
}

/**
 * Wrap the selection in a fenced code block, or insert an empty one.
 *
 * @param {EditState} state
 * @returns {EditState}
 */
export function insertCodeBlock(state) {
  const selected = state.value.slice(state.start, state.end).replace(/\n$/, '');
  const body = selected || 'code';
  const text = `\`\`\`\n${body}\n\`\`\``;
  return insertBlock(state, text, [4, 4 + body.length]);
}

export const TABLE_TEMPLATE = '| Column | Column |\n| ------ | ------ |\n| Cell   | Cell   |';

/**
 * Work out the smallest single replacement that turns `before` into
 * `after`, so the UI can apply it in a way that keeps the undo history.
 *
 * @param {string} before
 * @param {string} after
 * @returns {{ from: number, to: number, text: string }}
 */
export function diffRange(before, after) {
  let head = 0;
  const max = Math.min(before.length, after.length);
  while (head < max && before[head] === after[head]) head += 1;
  let tail = 0;
  while (
    tail < max - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail += 1;
  }
  return { from: head, to: before.length - tail, text: after.slice(head, after.length - tail) };
}

const CONTINUE = /^(\s*)(?:([-*+]) \[[ xX]\] |([-*+]) |(\d{1,9})([.)]) |> ?)/;

/**
 * Handle Enter inside a list item or quote: start the next item with the
 * same marker, or end the list when the current item is empty. Returns
 * null when Enter should behave normally.
 *
 * @param {EditState} state
 * @returns {EditState | null}
 */
export function continueList(state) {
  const { value, start, end } = state;
  if (start !== end) return null;
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const nextBreak = value.indexOf('\n', start);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const line = value.slice(lineStart, lineEnd);
  const m = CONTINUE.exec(line);
  if (!m || start < lineStart + m[0].length) return null;

  // Enter on an empty item ends the list.
  if (line.slice(m[0].length).trim() === '') {
    return { value: value.slice(0, lineStart) + value.slice(lineEnd), start: lineStart, end: lineStart };
  }

  const indent = m[1];
  let marker;
  if (m[2]) marker = `${m[2]} [ ] `;
  else if (m[3]) marker = `${m[3]} `;
  else if (m[4]) marker = `${Number(m[4]) + 1}${m[5]} `;
  else marker = '> ';

  const insert = `\n${indent}${marker}`;
  const cursor = start + insert.length;
  return { value: value.slice(0, start) + insert + value.slice(start), start: cursor, end: cursor };
}
