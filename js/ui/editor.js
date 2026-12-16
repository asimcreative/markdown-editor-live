import {
  TABLE_TEMPLATE,
  continueList,
  cycleHeading,
  diffRange,
  insertBlock,
  insertCodeBlock,
  insertLink,
  toggleLinePrefix,
  toggleWrap,
} from '../lib/format.js';

/** @typedef {import('../lib/format.js').EditState} EditState */

/** @type {Record<string, (state: EditState) => EditState>} */
const ACTIONS = {
  bold: (s) => toggleWrap(s, '**', 'bold text'),
  italic: (s) => toggleWrap(s, '_', 'italic text'),
  strike: (s) => toggleWrap(s, '~~', 'struck text'),
  code: (s) => toggleWrap(s, '`', 'code'),
  heading: (s) => cycleHeading(s),
  quote: (s) => toggleLinePrefix(s, 'quote'),
  bullet: (s) => toggleLinePrefix(s, 'bullet'),
  ordered: (s) => toggleLinePrefix(s, 'ordered'),
  task: (s) => toggleLinePrefix(s, 'task'),
  codeblock: (s) => insertCodeBlock(s),
  link: (s) => insertLink(s),
  image: (s) => insertLink(s, { image: true }),
  table: (s) => insertBlock(s, TABLE_TEMPLATE, [2, 8]),
  hr: (s) => insertBlock(s, '---'),
};

/** Ctrl/Cmd + key shortcuts. */
const SHORTCUTS = { b: 'bold', i: 'italic', k: 'link', e: 'code', h: 'heading' };

/**
 * Apply a new state to the textarea as one replacement. Using
 * execCommand('insertText') keeps the browser's undo history intact;
 * setRangeText is the fallback where that is not supported.
 *
 * @param {HTMLTextAreaElement} area
 * @param {EditState} next
 */
export function applyState(area, next) {
  const { from, to, text } = diffRange(area.value, next.value);
  area.focus();
  if (from !== to || text) {
    area.setSelectionRange(from, to);
    let done = false;
    try {
      done = document.execCommand('insertText', false, text);
    } catch {
      done = false;
    }
    if (!done || area.value !== next.value) {
      area.value = next.value;
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  area.setSelectionRange(next.start, next.end);
}

/** @param {HTMLTextAreaElement} area */
function stateOf(area) {
  return { value: area.value, start: area.selectionStart, end: area.selectionEnd };
}

/**
 * Wire the formatting toolbar and keyboard shortcuts to the textarea.
 * The toolbar follows the ARIA toolbar pattern: one Tab stop, arrow keys
 * move between buttons.
 *
 * @param {HTMLTextAreaElement} area
 * @param {HTMLElement} toolbar
 */
export function initEditor(area, toolbar) {
  /** @param {string} name */
  const run = (name) => {
    const action = ACTIONS[name];
    if (action) applyState(area, action(stateOf(area)));
  };

  // Keep the textarea selection when a toolbar button is clicked.
  toolbar.addEventListener('mousedown', (event) => {
    if (/** @type {HTMLElement} */ (event.target).closest('.tool')) event.preventDefault();
  });

  toolbar.addEventListener('click', (event) => {
    const button = /** @type {HTMLElement} */ (event.target).closest('.tool');
    if (button instanceof HTMLElement && button.dataset.action) run(button.dataset.action);
  });

  const tools = /** @type {HTMLButtonElement[]} */ ([...toolbar.querySelectorAll('.tool')]);
  tools.forEach((tool, k) => {
    tool.tabIndex = k === 0 ? 0 : -1;
  });

  toolbar.addEventListener('keydown', (event) => {
    const index = tools.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    if (index === -1) return;
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tools.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tools.length) % tools.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tools.length - 1;
    if (next === -1) return;
    event.preventDefault();
    tools[index].tabIndex = -1;
    tools[next].tabIndex = 0;
    tools[next].focus();
  });

  area.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const mod = event.ctrlKey || event.metaKey;

    if (mod && !event.altKey && !event.shiftKey) {
      const name = SHORTCUTS[/** @type {keyof typeof SHORTCUTS} */ (event.key.toLowerCase())];
      if (name) {
        event.preventDefault();
        run(name);
        return;
      }
    }

    if (event.key === 'Enter' && !mod && !event.shiftKey && !event.altKey) {
      const next = continueList(stateOf(area));
      if (next) {
        event.preventDefault();
        applyState(area, next);
      }
    }
  });
}
