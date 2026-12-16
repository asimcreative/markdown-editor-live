/**
 * Word, character and reading-time counts for the status bar.
 */

/** Average adult silent reading speed, words per minute. */
export const WORDS_PER_MINUTE = 225;

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const WORD = /[\p{L}\p{N}\p{M}]+(?:['\u2019._-][\p{L}\p{N}\p{M}]+)*/gu;

/**
 * Strip Markdown syntax that should not count as words: fence lines,
 * link and image URLs, reference definitions, list and quote markers.
 *
 * @param {string} source
 */
export function stripMarkdown(source) {
  return String(source ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/^ {0,3}(`{3,}|~{3,}).*$/gm, ' ')
    .replace(/^ {0,3}\[[^\]]+\]:\s*\S+.*$/gm, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<(?:https?:|mailto:)[^>]*>/g, ' ')
    .replace(/^ {0,3}(?:#{1,6}|>|[-+*]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm, '')
    .replace(/^ {0,3}([-*_=|:])(?:[ \t]*[-*_=|:]){2,}[ \t]*$/gm, ' ')
    .replace(/(^|[^\p{L}\p{N}])_+|_+(?=[^\p{L}\p{N}]|$)/gmu, '$1 ')
    .replace(/[*~`#|>]/g, ' ');
}

/**
 * Count words. Runs of letters/digits are words (with inner apostrophes,
 * dots, hyphens and underscores); each CJK character counts as one word.
 *
 * @param {string} source
 */
export function countWords(source) {
  const text = stripMarkdown(source);
  let count = 0;
  for (const match of text.matchAll(WORD)) {
    const cjk = Array.from(match[0]).filter((ch) => CJK.test(ch)).length;
    if (cjk === 0) count += 1;
    else {
      count += cjk;
      // Latin letters mixed in with CJK still count once per run.
      if (Array.from(match[0]).some((ch) => !CJK.test(ch))) count += 1;
    }
  }
  return count;
}

/**
 * @param {string} source
 * @returns {{ words: number, characters: number, charactersNoSpaces: number, lines: number, minutes: number }}
 */
export function documentStats(source) {
  const text = String(source ?? '').replace(/\r\n?/g, '\n');
  const chars = Array.from(text);
  const words = countWords(text);
  return {
    words,
    characters: chars.length,
    charactersNoSpaces: chars.filter((ch) => !/\s/.test(ch)).length,
    lines: text === '' ? 0 : text.split('\n').length,
    minutes: words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
  };
}

/**
 * Human label for reading time.
 *
 * @param {number} minutes
 */
export function formatReadingTime(minutes) {
  if (minutes <= 0) return 'No reading time';
  return `${minutes} min read`;
}

/**
 * @param {number} value
 * @param {string} singular
 * @param {string} [plural]
 */
export function plural(value, singular, plural = `${singular}s`) {
  return `${value.toLocaleString('en-US')} ${value === 1 ? singular : plural}`;
}
