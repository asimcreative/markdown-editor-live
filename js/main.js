import { buildStandaloneHtml, fileBaseName, titleFromMarkdown } from './lib/export.js';
import { render } from './lib/markdown.js';
import { PREVIEW_CSS } from './lib/preview-css.js';
import { SAMPLE } from './lib/sample.js';
import { documentStats, formatReadingTime, plural } from './lib/stats.js';
import { describeSave, loadDraft, saveDraft, trackUnsaved } from './lib/storage.js';
import { announce, copyText, debounce, downloadText, toast } from './ui/dom.js';
import { applyState, initEditor } from './ui/editor.js';
import { initPreviewTheme, initViewSwitch } from './ui/options.js';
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

const previewTheme = initPreviewTheme(
  /** @type {HTMLButtonElement | null} */ (document.getElementById('preview-theme')),
  preview,
);

initTheme(/** @type {HTMLButtonElement | null} */ (document.getElementById('theme-toggle')), (theme) => {
  previewTheme.setPageTheme(theme);
});

const VIEW_NAMES = { split: 'Editor and preview side by side', write: 'Editor only', preview: 'Preview only' };
initViewSwitch(
  /** @type {HTMLElement} */ (document.querySelector('.view-switch')),
  /** @type {HTMLElement} */ (document.getElementById('panes')),
  (view) => {
    sync.refresh();
    announce(VIEW_NAMES[/** @type {keyof typeof VIEW_NAMES} */ (view)] ?? '');
  },
);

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
const updateLater = debounce(updatePreview, 160);

// Small documents render on the next frame; long ones wait for a short
// pause in typing so the editor stays responsive.
function scheduleUpdate() {
  cancelAnimationFrame(frame);
  if (source.value.length > 40_000) updateLater();
  else frame = requestAnimationFrame(updatePreview);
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

function writeDraft() {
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

const autosave = trackUnsaved(writeDraft);
const saveSoon = debounce(autosave.save, 600);
setInterval(showSaveState, 15_000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') autosave.flush();
});

source.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (autosave.save()) toast('Draft saved in this browser');
    else toast('Could not save here. Download a .md copy instead.', 'error');
  }
});

document.getElementById('reset-sample')?.addEventListener('click', () => {
  applyState(source, { value: SAMPLE, start: 0, end: 0 });
  source.scrollTop = 0;
  toast('Sample loaded. Press Ctrl+Z to get your text back.');
});

/* ---------- Export and import ---------- */

/** Current preview theme for the exported page. */
function exportTheme() {
  return /** @type {'light' | 'dark' | 'auto'} */ (preview.dataset.exportTheme || 'auto');
}

document.getElementById('download-md')?.addEventListener('click', () => {
  const name = `${fileBaseName(titleFromMarkdown(source.value))}.md`;
  const text = source.value.endsWith('\n') ? source.value : `${source.value}\n`;
  downloadText(name, text, 'text/markdown;charset=utf-8');
  toast(`Downloaded ${name}`);
});

document.getElementById('download-html')?.addEventListener('click', () => {
  const name = `${fileBaseName(titleFromMarkdown(source.value))}.html`;
  downloadText(name, buildStandaloneHtml(source.value, { theme: exportTheme() }), 'text/html;charset=utf-8');
  toast(`Downloaded ${name}`);
});

document.getElementById('copy-html')?.addEventListener('click', async () => {
  const ok = await copyText(render(source.value));
  toast(ok ? 'HTML copied to the clipboard' : 'Copy failed. Select the preview and copy it instead.', ok ? 'ok' : 'error');
});

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** @param {File} file */
async function openFile(file) {
  if (file.size > MAX_FILE_BYTES) {
    toast('That file is larger than 5 MB. Open a smaller Markdown file.', 'error');
    return;
  }
  if (file.type && !/^text\/|markdown/.test(file.type) && !/\.(md|markdown|mdown|txt)$/i.test(file.name)) {
    toast('Open a Markdown or plain text file.', 'error');
    return;
  }
  const text = await file.text();
  applyState(source, { value: text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), start: 0, end: 0 });
  source.scrollTop = 0;
  toast(`Opened ${file.name}. Ctrl+Z brings back your previous text.`);
}

const fileInput = /** @type {HTMLInputElement | null} */ (document.getElementById('open-file'));
fileInput?.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) openFile(file);
  fileInput.value = '';
});

source.addEventListener('dragover', (event) => {
  if (event.dataTransfer?.types.includes('Files')) {
    event.preventDefault();
    source.classList.add('is-dragover');
  }
});
source.addEventListener('dragleave', () => source.classList.remove('is-dragover'));
source.addEventListener('drop', (event) => {
  const file = event.dataTransfer?.files?.[0];
  source.classList.remove('is-dragover');
  if (!file) return;
  event.preventDefault();
  openFile(file);
});

/* ---------- Preview links ---------- */

// In-page links jump within the preview; other links open in a new tab so
// the editor never navigates away from your draft.
preview.addEventListener('click', (event) => {
  const link = /** @type {HTMLElement} */ (event.target).closest('a[href]');
  if (!(link instanceof HTMLAnchorElement)) return;
  const href = link.getAttribute('href') ?? '';
  event.preventDefault();
  if (href.startsWith('#')) {
    const id = `md-${decodeURIComponent(href.slice(1))}`;
    const target = [...preview.querySelectorAll('[id]')].find((el) => el.id === id);
    if (target) {
      target.scrollIntoView({ block: 'start' });
      announce(`Jumped to ${target.textContent}`);
    }
    return;
  }
  window.open(link.href, '_blank', 'noopener,noreferrer');
});

source.addEventListener('input', () => {
  scheduleUpdate();
  autosave.edited();
  saveSoon();
});
initEditor(source, /** @type {HTMLElement} */ (document.getElementById('toolbar')));

const draft = loadDraft(storage());
source.value = draft ? draft.text : SAMPLE;
lastSaved = draft ? draft.savedAt : 0;
showSaveState();
updatePreview();
