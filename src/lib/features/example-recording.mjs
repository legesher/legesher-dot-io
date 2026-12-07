// The example file of the feature pages (CORE-3092): the plan steps' own
// invoice.py (src/lib/plan-steps-file.mjs), read in more languages than the
// steps play. This file says which languages are recorded and how a word of
// the published CLI's output is matched back to its place in the file.
//
// Nothing here holds a localized word. The words are in
// src/lib/features/example.recorded.json, which scripts/record-feature-example.mjs
// writes by running the published CLI (npm run record:features).
//
// Plain .mjs (not .ts) so the recording script can import it too.
import { FILE_NAME, LINES } from '../plan-steps-file.mjs';

/** The published CLI the recording is made from. Raise it with scripts/record-plan-steps.mjs, then record both. */
export const VERSION = '0.28.3';
export const PYTHON = '3.12';

/** The languages the recording localizes the file into. English is the file as written. */
export const RECORDED_LANGUAGES = ['hi', 'es', 'ar', 'am'];

/** The categories the Legesher Language Packs localize: the words `legesher translate` changes. */
export const PACK_CATEGORIES = ['kw', 'bi', 'ex', 'ip'];

/**
 * Scripts whose own digits the CLI reads, zero to nine. The CLI never writes
 * digits, so a file shows them only where its author typed them; the
 * recording runs the file with them typed, to prove it runs. A language that
 * is not here keeps the digits as written.
 */
export const NATIVE_DIGITS = { hi: '०१२३४५६७८९', ar: '٠١٢٣٤٥٦٧٨٩' };

export const localizeCommand = (code) => `legesher translate ${FILE_NAME} --to ${code}`;
export const runCommand = (code) => `legesher run ${FILE_NAME} --lang ${code}`;

const isToken = (segment) => typeof segment === 'object' && segment !== null && 'cats' in segment;
const inPacks = (segment) => isToken(segment) && segment.cats.some((category) => PACK_CATEGORIES.includes(category));
const written = (segment) => (typeof segment === 'string' ? segment : isToken(segment) ? segment.en : segment.text);
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A number as its author types it in a script with its own digits; unchanged elsewhere. */
export function typedDigits(text, code) {
  const digits = NATIVE_DIGITS[code];
  return digits ? text.replace(/[0-9]/g, (digit) => digits[Number(digit)]) : text;
}

/**
 * The words the CLI wrote, matched to the file: for each line, one entry per
 * segment, holding the printed word where the segment is a word the packs
 * localize and undefined elsewhere. Everything the packs do not localize must
 * be printed exactly as written, or this throws: the page never guesses.
 */
export function packWords(printed) {
  const lines = printed.replace(/\n+$/, '').split('\n');
  if (lines.length !== LINES.length) throw new Error(`feature example: the CLI printed ${lines.length} lines for a file of ${LINES.length}`);
  return LINES.map((line, at) => {
    const pattern = new RegExp(`^${line.map((segment) => (inPacks(segment) ? '(\\S+?)' : escaped(written(segment)))).join('')}$`, 'u');
    const match = pattern.exec(lines[at]);
    if (!match) throw new Error(`feature example: line ${at + 1} is not the file with its pack words changed: ${lines[at]}`);
    let group = 0;
    return line.map((segment) => (inPacks(segment) ? match[++group] : undefined));
  });
}

/**
 * The file in a language, segment by segment: the CLI's words for what the
 * packs localize, and everything else as written. With `digits`, numbers are
 * typed in the script's own digits where NATIVE_DIGITS has them.
 */
export function localizedSegments(printed, code, { digits = false } = {}) {
  const words = packWords(printed);
  return LINES.map((line, at) =>
    line.map((segment, i) => {
      if (words[at][i] !== undefined) return words[at][i];
      if (digits && isToken(segment) && segment.cats.includes('dg')) return typedDigits(segment.en, code);
      return written(segment);
    }),
  );
}

/** The same, as the text of a file. */
export function localizedFile(printed, code, options) {
  return `${localizedSegments(printed, code, options).map((line) => line.join('')).join('\n')}\n`;
}
