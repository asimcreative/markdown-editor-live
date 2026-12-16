import { render } from './lib/markdown.js';
import { PREVIEW_CSS } from './lib/preview-css.js';
import { SAMPLE } from './lib/sample.js';
import { documentStats, formatReadingTime, plural } from './lib/stats.js';
import { describeSave, loadDraft, saveDraft } from './lib/storage.js';
import { debounce, toast } from './ui/dom.js';
import { applyState, initEditor } from './ui/editor.js';
import { initScrollSync } from './ui/scroll-sync.js';
import { initTheme } from './ui/theme.js';

const source = /** @type {HTMLTextAreaElement} */ (document.getElementById('source'));
const preview = /** @type {HTMLElement} */ (document.getElementById('preview'));
const stats = /** @type {HTMLElement} */ (document.getElementById('stats'));
const saveState = /** @type {HTMLElement} */ (document.getElementById('save-state'));

/** @returns {Storage | null} */
function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// The Markdown styles are shared with the HTML export, so they live in JS.
const style = document.createElement('style');
style.textContent = PREVIEW_CSS;
document.head.append(style);

const sync = initScrollSync(
  source,
  preview,
  /** @type {HTMLInputElement | null} */ (document.getElementById('sync-scroll')),
);

initTheme(/** @type {HTMLButtonElement | null} */ (document.getElementById('theme-toggle')), (theme) => {
  preview.dataset.theme = theme;
});

/** @param {string} name @param {string} text */
function setStat(name, text) {
  const el = stats.querySelector(`[data-stat="${name}"]`);
  if (el) el.textContent = text;
}

function updatePreview() {
  const text = source.value;
  // The renderer escapes all text and drops unsafe URLs, so its output is
  // safe to assign as HTML.
  const html = render(text, { sourceLines: true, idPrefix: 'md-' });
  preview.innerHTML = html || '<p class="empty-note">Nothing to preview yet. Start typing on the left.</p>';

  const s = documentStats(text);
  setStat('words', plural(s.words, 'word'));
  setStat('chars', plural(s.characters, 'character'));
  setStat('time', formatReadingTime(s.minutes));
  setStat('lines', plural(s.lines, 'line'));
  sync.refresh();
}

/** @type {number} */
let frame = 0;
function scheduleUpdate() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(updatePreview);
}

/* ---------- Autosave ---------- */

let lastSaved = 0;
let saveFailed = false;

function showSaveState() {
  const label = saveState.querySelector('span');
  if (!label) return;
  if (saveFailed) {
    saveState.dataset.state = 'error';
    label.textContent = 'Autosave unavailable: download a copy';
  } else {
    saveState.dataset.state = lastSaved ? 'saved' : '';
    label.textContent = describeSave(lastSaved);
  }
}

function saveNow() {
  const result = saveDraft(storage(), source.value);
  if (result.ok) {
    lastSaved = result.savedAt;
    saveFailed = false;
  } else {
    saveFailed = true;
  }
  showSaveState();
  return result.ok;
}

const saveSoon = debounce(saveNow, 600);
setInterval(showSaveState, 15_000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});

source.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (saveNow()) toast('Draft saved in this browser');
    else toast('Could not save here. Download a .md copy instead.', 'error');
  }
});

document.getElementById('reset-sample')?.addEventListener('click', () => {
  applyState(source, { value: SAMPLE, start: 0, end: 0 });
  source.scrollTop = 0;
  toast('Sample loaded. Press Ctrl+Z to get your text back.');
});

source.addEventListener('input', () => {
  scheduleUpdate();
  saveSoon();
});
initEditor(source, /** @type {HTMLElement} */ (document.getElementById('toolbar')));

const draft = loadDraft(storage());
source.value = draft ? draft.text : SAMPLE;
lastSaved = draft ? draft.savedAt : 0;
showSaveState();
updatePreview();
