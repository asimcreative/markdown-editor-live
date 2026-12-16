import { render } from './lib/markdown.js';
import { PREVIEW_CSS } from './lib/preview-css.js';
import { SAMPLE } from './lib/sample.js';
import { documentStats, formatReadingTime, plural } from './lib/stats.js';
import { initEditor } from './ui/editor.js';
import { initTheme } from './ui/theme.js';

const source = /** @type {HTMLTextAreaElement} */ (document.getElementById('source'));
const preview = /** @type {HTMLElement} */ (document.getElementById('preview'));
const stats = /** @type {HTMLElement} */ (document.getElementById('stats'));

// The Markdown styles are shared with the HTML export, so they live in JS.
const style = document.createElement('style');
style.textContent = PREVIEW_CSS;
document.head.append(style);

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
}

/** @type {number} */
let frame = 0;
function scheduleUpdate() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(updatePreview);
}

source.addEventListener('input', scheduleUpdate);
initEditor(source, /** @type {HTMLElement} */ (document.getElementById('toolbar')));

source.value = SAMPLE;
updatePreview();
