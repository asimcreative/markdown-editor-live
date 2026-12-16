/**
 * Scroll sync between the editor and the preview.
 *
 * Each rendered block knows its source line. The UI measures where that
 * line sits in the editor and where the block sits in the preview, giving
 * pairs of offsets (anchors). Scrolling one pane maps its position to the
 * other by linear interpolation between the nearest anchors.
 */

/** @typedef {{ source: number, target: number }} Anchor */

/**
 * Sort anchors, drop any that would make the mapping go backwards, and add
 * the top and bottom of both panes as fixed end points.
 *
 * @param {Anchor[]} pairs
 * @param {number} sourceMax largest scrollTop of the source pane
 * @param {number} targetMax largest scrollTop of the target pane
 * @returns {Anchor[]}
 */
export function buildAnchors(pairs, sourceMax, targetMax) {
  const sorted = pairs
    .filter((a) => Number.isFinite(a.source) && Number.isFinite(a.target))
    .sort((a, b) => a.source - b.source || a.target - b.target);

  /** @type {Anchor[]} */
  const out = [{ source: 0, target: 0 }];
  for (const anchor of sorted) {
    const last = out[out.length - 1];
    if (anchor.source <= last.source || anchor.target < last.target) continue;
    if (anchor.source >= sourceMax || anchor.target > targetMax) continue;
    out.push(anchor);
  }
  const last = out[out.length - 1];
  if (sourceMax > last.source) out.push({ source: Math.max(sourceMax, 0), target: Math.max(targetMax, last.target) });
  return out;
}

/**
 * Map a source scroll position to a target position.
 *
 * @param {Anchor[]} anchors output of buildAnchors()
 * @param {number} y source scrollTop
 */
export function mapScroll(anchors, y) {
  if (anchors.length === 0) return 0;
  if (y <= anchors[0].source) return anchors[0].target;
  for (let k = 1; k < anchors.length; k += 1) {
    const a = anchors[k - 1];
    const b = anchors[k];
    if (y <= b.source) {
      const span = b.source - a.source;
      const t = span === 0 ? 0 : (y - a.source) / span;
      return a.target + t * (b.target - a.target);
    }
  }
  return anchors[anchors.length - 1].target;
}

/**
 * Swap source and target, for syncing in the other direction.
 *
 * @param {Anchor[]} anchors
 * @returns {Anchor[]}
 */
export function invertAnchors(anchors) {
  /** @type {Anchor[]} */
  const out = [];
  for (const { source, target } of anchors) {
    const last = out[out.length - 1];
    if (last && target <= last.source) continue;
    out.push({ source: target, target: source });
  }
  return out;
}
