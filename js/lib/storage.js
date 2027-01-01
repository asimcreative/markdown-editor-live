/**
 * Draft persistence in localStorage. The storage object is passed in so
 * this can be tested with a fake and so private browsing modes (where
 * storage throws) fail softly.
 */

export const DRAFT_KEY = 'mel-draft';

/**
 * @typedef {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} StorageLike
 * @typedef {{ text: string, savedAt: number }} Draft
 */

/**
 * @param {StorageLike | null | undefined} storage
 * @returns {Draft | null}
 */
export function loadDraft(storage) {
  try {
    const raw = storage?.getItem(DRAFT_KEY);
    if (raw === null || raw === undefined) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.text !== 'string') return null;
    return { text: data.text, savedAt: Number.isFinite(data.savedAt) ? data.savedAt : 0 };
  } catch {
    return null;
  }
}

/**
 * @param {StorageLike | null | undefined} storage
 * @param {string} text
 * @param {number} [now]
 * @returns {{ ok: true, savedAt: number } | { ok: false, reason: 'quota' | 'unavailable' }}
 */
export function saveDraft(storage, text, now = Date.now()) {
  if (!storage) return { ok: false, reason: 'unavailable' };
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, text, savedAt: now }));
    return { ok: true, savedAt: now };
  } catch (error) {
    const name = /** @type {{ name?: string }} */ (error)?.name ?? '';
    const quota = name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
    return { ok: false, reason: quota ? 'quota' : 'unavailable' };
  }
}

/** @param {StorageLike | null | undefined} storage */
export function clearDraft(storage) {
  try {
    storage?.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

/**
 * Remember whether this page has edits that are not stored yet. All tabs
 * share one draft, so a tab that was only looked at must not write its older
 * text over what another tab saved when it is hidden or closed.
 *
 * @param {() => boolean} save Writes the draft; true when it worked.
 */
export function trackUnsaved(save) {
  let dirty = false;
  const saveNow = () => {
    const ok = save();
    dirty = !ok;
    return ok;
  };
  return {
    edited() {
      dirty = true;
    },
    save: saveNow,
    /** Save only if something was edited since the last successful save. */
    flush() {
      if (dirty) saveNow();
    },
  };
}

/**
 * Status bar text for the last save.
 *
 * @param {number} savedAt
 * @param {number} [now]
 */
export function describeSave(savedAt, now = Date.now()) {
  if (!savedAt) return 'Not saved yet';
  const seconds = Math.max(0, Math.round((now - savedAt) / 1000));
  if (seconds < 10) return 'Saved just now';
  if (seconds < 60) return `Saved ${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `Saved ${minutes} min ago`;
  const date = new Date(savedAt);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `Saved at ${hh}:${mm}`;
}
