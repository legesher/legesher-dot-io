// The example file of /features: the plan steps' own
// invoice.py (src/lib/plan-steps-file.mjs), read in more languages than the
// steps play. This file says which languages are recorded and how a word of
// the published CLI's output is matched back to its place in the file.
//
// Nothing here holds a localized word. The words are in
// src/lib/features/example.recorded.json, which scripts/record-feature-example.mjs
// writes by running the published CLI (npm run record:features).
//
// Plain .mjs (not .ts) so the recording script can import it too.
import { FILE_NAME, LINES, TRACEBACK_LINES } from '../plan-steps-file.mjs';

/**
 * The published CLI both recordings are made from: this one and the plan steps' own
 * (scripts/record-plan-steps.mjs), which play the same file. Raise it at each release, then run both recorders.
 */
export const VERSION = '0.28.3';
export const PYTHON = '3.12';
/**
 * The packages the CLI brings with it, among them the Language Packs (legesher-i18n), at the releases both
 * recordings are made from. The CLI accepts any release of them below 1.0, so without a pin a later run would
 * take newer pack words without the recording saying so. Raise them with VERSION.
 */
export const PACKAGES = { 'legesher-core': '0.31.1', 'legesher-i18n': '0.31.1', 'legesher-runtime': '0.1.0' };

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
/** How the file as written runs: plain Python. */
export const englishRunCommand = `python ${FILE_NAME}`;

/**
 * Where the recording says each run was made. The runs are made in a throwaway
 * folder, whose absolute path a traceback prints; the recording shows it as
 * this short, stable path instead, as the CLI page's recording does.
 */
export const SHOWN_FOLDER = '~/demo';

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

/**
 * The file with the mistake of the error steps in it, as src/lib/plan-steps-file.mjs
 * marks it (`mistake`: the number 60 given as the string "60"): in English with
 * `printed` left out, or in a language as `legesher translate` printed it, with
 * its numbers typed in the script's own digits where NATIVE_DIGITS has them, as
 * the editor beside the error shows it. Nothing else is typed again: the quotes
 * go round the token the example file marks.
 */
export function mistakeFile(printed, code) {
  const segments = printed === undefined ? LINES.map((line) => line.map(written)) : localizedSegments(printed, code, { digits: true });
  return `${LINES.map((line, at) => line.map((segment, i) => (isToken(segment) && segment.mistake ? `"${segments[at][i]}"` : segments[at][i])).join('')).join('\n')}\n`;
}

/**
 * A traceback as Python prints it, line by line: the line that opens it, then
 * for each frame the line that names the file, the line number and the
 * function, the line of code it quotes, and (from plain Python) the line of
 * carets under it; and last the exception's name and its message. Each line
 * keeps its text exactly; `message` is the last line after the exception's
 * name. Throws for anything else.
 *
 * @param {string} output
 * @returns {{
 *   lines: { kind: 'head' | 'frame' | 'source' | 'caret' | 'message'; text: string }[];
 *   frames: { file: string; line: number; name: string; source: string }[];
 *   exception: string;
 *   message: string;
 * }}
 */
export function parseTraceback(output) {
  const lines = output.split('\n');
  if (lines.length < 4) throw new Error(`feature example: a traceback has an opening line, a frame and a message; got ${lines.length} lines`);
  const kinds = lines.map((line, at) => {
    if (at === 0) return /^\S/.test(line) ? 'head' : undefined;
    if (at === lines.length - 1) return /^\S[^:]*: \S/.test(line) ? 'message' : undefined;
    if (/^ {2}\S/.test(line)) return 'frame';
    if (/^ {4}\s*[\^~]+\s*$/.test(line)) return 'caret';
    if (/^ {4}\S/.test(line)) return 'source';
    return undefined;
  });
  const bad = kinds.findIndex((kind) => kind === undefined);
  if (bad > -1) throw new Error(`feature example: line ${bad + 1} of the traceback is not one Python prints: ${lines[bad]}`);
  const frames = [];
  kinds.forEach((kind, at) => {
    if (kind !== 'frame') return;
    // The file in quotes, then the first number after it, then the function last.
    const match = /^ {2}\S+ "([^"]+)"\D*?(\d+)\D.* (\S+)$/u.exec(lines[at]);
    if (!match || kinds[at + 1] !== 'source') throw new Error(`feature example: frame line ${at + 1} names no file, line and function, or quotes no code: ${lines[at]}`);
    frames.push({ file: match[1], line: Number(match[2]), name: match[3], source: lines[at + 1].trim() });
  });
  const last = lines[lines.length - 1];
  const colon = last.indexOf(': ');
  return { lines: lines.map((text, at) => ({ kind: kinds[at], text })), frames, exception: last.slice(0, colon), message: last.slice(colon + 2) };
}

/**
 * Stops a recording whose run of the file with its mistake did not fail the
 * way the error steps say it does: with exit code 1 and a traceback through
 * the two lines TRACEBACK_LINES names (the call, then the sum that adds a
 * number and a string), each quoting the file that ran, in the folder the
 * recording shows, and a message about the operand types int and str.
 */
export function checkMistake({ file, output, exit }) {
  if (exit !== 1) throw new Error(`feature example: the file with its mistake exited ${exit}, not 1:\n${output}`);
  const traceback = parseTraceback(output);
  const quoted = file.replace(/\n$/, '').split('\n');
  const expected = [TRACEBACK_LINES.call, TRACEBACK_LINES.sum];
  const got = traceback.frames.map((frame) => frame.line);
  if (got.join(',') !== expected.join(',')) throw new Error(`feature example: the traceback runs through lines ${got.join(', ')}, not ${expected.join(', ')}:\n${output}`);
  for (const frame of traceback.frames) {
    if (frame.file !== `${SHOWN_FOLDER}/${FILE_NAME}`) throw new Error(`feature example: the traceback names ${frame.file}, not ${SHOWN_FOLDER}/${FILE_NAME}`);
    if (frame.source !== quoted[frame.line - 1].trim()) throw new Error(`feature example: line ${frame.line} of the traceback quotes "${frame.source}", not the file that ran`);
  }
  if (!/^.+$/u.test(traceback.exception) || !/'int'/.test(traceback.message) || !/'str'/.test(traceback.message) || !/\+/.test(traceback.message)) {
    throw new Error(`feature example: the traceback ends on something other than adding an int and a str:\n${output}`);
  }
  return traceback;
}
