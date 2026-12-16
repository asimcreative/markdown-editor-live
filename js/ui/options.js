/**
 * Preview theme (auto / light / dark) and layout (split / write / preview)
 * controls. Both choices are remembered on this device.
 */

/** @param {string} key */
function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** @param {string} key @param {string} value */
function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the choice lasts for this visit only.
  }
}

const THEMES = /** @type {const} */ (['auto', 'light', 'dark']);
const THEME_LABELS = { auto: 'Auto', light: 'Light', dark: 'Dark' };

/**
 * The preview can follow the page theme (auto) or be pinned to light or
 * dark, for example to check how an exported page will look. The chosen
 * mode is also what the HTML export uses.
 *
 * @param {HTMLButtonElement | null} button
 * @param {HTMLElement} preview
 */
export function initPreviewTheme(button, preview) {
  const saved = read('mel-preview-theme');
  /** @type {'auto' | 'light' | 'dark'} */
  let mode = saved === 'light' || saved === 'dark' ? saved : 'auto';
  /** @type {'light' | 'dark'} */
  let pageTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

  const apply = () => {
    preview.dataset.theme = mode === 'auto' ? pageTheme : mode;
    preview.dataset.exportTheme = mode;
    if (button) {
      const label = button.querySelector('span');
      if (label) label.textContent = THEME_LABELS[mode];
      button.setAttribute('aria-label', `Preview theme: ${THEME_LABELS[mode]}. Activate to change.`);
      button.title = mode === 'auto' ? 'Preview follows the page theme' : `Preview is always ${mode}`;
    }
  };

  button?.addEventListener('click', () => {
    mode = THEMES[(THEMES.indexOf(mode) + 1) % THEMES.length];
    write('mel-preview-theme', mode);
    apply();
  });

  apply();

  return {
    /** @param {'light' | 'dark'} theme */
    setPageTheme(theme) {
      pageTheme = theme;
      apply();
    },
  };
}

const VIEWS = ['split', 'write', 'preview'];

/**
 * Split / Write / Preview layout switch, built as an ARIA radio group:
 * arrow keys move and select, only the checked option is a Tab stop.
 *
 * @param {HTMLElement} group
 * @param {HTMLElement} panes
 * @param {(view: string) => void} [onChange]
 */
export function initViewSwitch(group, panes, onChange) {
  const options = /** @type {HTMLButtonElement[]} */ ([...group.querySelectorAll('[role="radio"]')]);

  /** @param {string} view @param {boolean} [focus] */
  const select = (view, focus = false) => {
    panes.dataset.view = view;
    for (const option of options) {
      const on = option.dataset.view === view;
      option.setAttribute('aria-checked', String(on));
      option.tabIndex = on ? 0 : -1;
      if (on && focus) option.focus();
    }
    onChange?.(view);
  };

  group.addEventListener('click', (event) => {
    const option = /** @type {HTMLElement} */ (event.target).closest('[role="radio"]');
    if (option instanceof HTMLElement && option.dataset.view) {
      write('mel-view', option.dataset.view);
      select(option.dataset.view);
    }
  });

  group.addEventListener('keydown', (event) => {
    const current = VIEWS.indexOf(panes.dataset.view ?? 'split');
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % VIEWS.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current - 1 + VIEWS.length) % VIEWS.length;
    if (next === -1) return;
    event.preventDefault();
    write('mel-view', VIEWS[next]);
    select(VIEWS[next], true);
  });

  const saved = read('mel-view');
  select(saved && VIEWS.includes(saved) ? saved : 'split');
}
