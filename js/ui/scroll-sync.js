import { buildAnchors, invertAnchors, mapScroll } from '../lib/scroll.js';

/** @typedef {import('../lib/scroll.js').Anchor} Anchor */

/**
 * Keep the editor and preview scrolled to the same part of the document.
 *
 * Rendered blocks carry data-line attributes. A hidden mirror of the
 * textarea (same width and font) tells us how far down each source line
 * sits once soft wrapping is applied; pairing that with each block's
 * offset in the preview gives the anchors for scroll mapping. Only the
 * pane the visitor is using drives the other one, so the two never fight.
 *
 * @param {HTMLTextAreaElement} area
 * @param {HTMLElement} preview
 * @param {HTMLInputElement | null} toggle
 */
export function initScrollSync(area, preview, toggle) {
  const mirror = document.createElement('div');
  mirror.className = 'measure';
  mirror.setAttribute('aria-hidden', 'true');
  document.body.append(mirror);

  let dirty = true;
  /** @type {Anchor[]} */
  let forward = [];
  /** @type {Anchor[]} */
  let backward = [];
  /** @type {HTMLElement} */
  let active = area;

  const enabled = () => !toggle || toggle.checked;

  function measure() {
    dirty = false;
    const style = getComputedStyle(area);
    const copy = /** @type {const} */ ([
      'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'wordSpacing',
      'tabSize', 'paddingTop', 'paddingLeft', 'paddingRight', 'boxSizing',
    ]);
    for (const prop of copy) mirror.style[prop] = style[prop];
    mirror.style.width = `${area.clientWidth}px`;

    const fragment = document.createDocumentFragment();
    /** @type {HTMLDivElement[]} */
    const rows = [];
    for (const line of area.value.split('\n')) {
      const row = document.createElement('div');
      row.textContent = line || '\u200b';
      rows.push(row);
      fragment.append(row);
    }
    mirror.replaceChildren(fragment);

    const sourcePad = parseFloat(style.paddingTop) || 0;
    const targetPad = parseFloat(getComputedStyle(preview).paddingTop) || 0;
    const previewTop = preview.getBoundingClientRect().top - preview.scrollTop;

    /** @type {Anchor[]} */
    const pairs = [];
    for (const el of preview.querySelectorAll('[data-line]')) {
      const row = rows[Number(/** @type {HTMLElement} */ (el).dataset.line)];
      if (!row) continue;
      pairs.push({
        source: row.offsetTop - sourcePad,
        target: el.getBoundingClientRect().top - previewTop - targetPad,
      });
    }
    mirror.replaceChildren();

    forward = buildAnchors(pairs, area.scrollHeight - area.clientHeight, preview.scrollHeight - preview.clientHeight);
    backward = invertAnchors(forward);
  }

  /** @param {HTMLElement} from @param {HTMLElement} to @param {() => Anchor[]} anchors */
  function follow(from, to, anchors) {
    if (!enabled() || active !== from) return;
    if (dirty) measure();
    const target = Math.round(mapScroll(anchors(), from.scrollTop));
    if (Math.abs(to.scrollTop - target) > 1) to.scrollTop = target;
  }

  for (const pane of [area, preview]) {
    for (const type of ['pointerenter', 'pointerdown', 'focusin', 'wheel', 'touchstart', 'keydown']) {
      pane.addEventListener(type, () => {
        active = pane;
      }, { passive: true });
    }
  }

  area.addEventListener('scroll', () => follow(area, preview, () => forward), { passive: true });
  preview.addEventListener('scroll', () => follow(preview, area, () => backward), { passive: true });

  const invalidate = () => {
    dirty = true;
  };
  new ResizeObserver(invalidate).observe(area);
  new ResizeObserver(invalidate).observe(preview);
  // Images change the preview height once they load.
  preview.addEventListener('load', invalidate, true);

  toggle?.addEventListener('change', () => {
    if (toggle.checked) {
      active = area;
      dirty = true;
      follow(area, preview, () => forward);
    }
  });

  return {
    /** Call after the preview content changes. */
    refresh() {
      dirty = true;
      if (active === area) follow(area, preview, () => forward);
    },
  };
}
