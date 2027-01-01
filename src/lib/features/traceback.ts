// A recorded traceback, line by line, as a terminal that plays nothing shows
// it. Every word comes from the recording
// (src/lib/features/example.recorded.json); this file only cuts each line
// into pieces and says which pieces to set apart and which to mark.
//
// A traceback is Python's: an opening line, then for each frame a line that
// names the file, the line number and the function, the line of code it
// quotes (and, from plain Python, carets under it), and last the exception
// and its message (parseTraceback in example-recording.mjs). A pack that
// carries error messages words the opening line, the frame lines and the
// message; the code is the file as it ran.
//
// Reading direction. The terminal reads left to right, like code. In a frame
// line and a line of code, each right-to-left word, and each right-to-left mark
// of punctuation, is an isolate of its own, so it keeps its place and the
// punctuation round it stays where the line puts it. The opening line and the
// message are sentences: in a right-to-left language the whole line after its
// indentation is one isolate read right to left, its closing punctuation
// inside it, so the sentence reads in its own order and no mark jumps to its
// other end.
//
// Marks. Comparing a line with the same line of another run (the English run
// beside a localized one, and every localized run beside the English one), a
// word the other line does not hold is a localized part. In the opening line, the
// frame lines and the message they are marked; in a line of code they are set
// apart and not marked, since they are the file as it was written.
import { parseTraceback } from './example-recording.mjs';
import type { RecordedRun } from './example';

/** A piece of a right-to-left sentence: its text, and whether it is a localized part. */
export type TermPart = { text: string; marked: boolean };
/**
 * A piece of a line a terminal printed. `word` sets it apart in an isolate of its own; `marked` is a part the
 * view is about; `sentence` is a right-to-left sentence, the rest of its line, in one isolate read right to
 * left, with its parts inside.
 */
export type TermSegment = { text: string; word: boolean; marked?: boolean; sentence?: readonly TermPart[] };
export type TermLine = readonly TermSegment[];

/** Letters of the scripts that read right to left (Hebrew, Arabic, Syriac, Thaana, NKo and their forms). */
export const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;

/** A line as tokens: words (letters, marks, digits and underscores), runs of spaces, and single other characters. */
const tokensOf = (line: string): string[] => [...(line.match(/[\p{L}\p{M}\p{N}_]+|\s+|[^\p{L}\p{M}\p{N}_\s]/gu) ?? [])];
const isWord = (token: string) => /^[\p{L}\p{M}\p{N}_]+$/u.test(token);

/** The lines of a traceback that a pack words or the file holds, without the carets plain Python draws under code. */
const worded = (run: RecordedRun) => parseTraceback(run.output).lines.filter((line) => line.kind !== 'caret');

/**
 * A recorded traceback as terminal lines. `others` are the runs it is compared with, line for line: a word
 * of this run that is not in a line of some other run is a localized part. With `marks`, the localized parts
 * of the opening line, the frame lines and the message are marked. `failing` is the line of code where the
 * run stopped: the last frame's.
 */
export function tracebackView(run: RecordedRun, others: readonly RecordedRun[], { marks }: { marks: boolean }): { lines: TermLine[]; failing: number } {
  const traceback = parseTraceback(run.output);
  const own = worded(run);
  const compared = others.map(worded);
  for (const other of compared) {
    if (other.map((line) => line.kind).join(' ') !== own.map((line) => line.kind).join(' ')) throw new Error('feature tracebacks: two runs to compare print their tracebacks in different shapes');
  }
  let at = -1;
  const lines = traceback.lines.map((line): TermLine => {
    if (line.kind === 'caret') return [{ text: line.text, word: false }];
    at += 1;
    const tokens = tokensOf(line.text);
    const held = compared.map((other) => new Set(tokensOf(other[at].text)));
    // A word, or a right-to-left mark, is a localized part when the same line of some other run does not hold it.
    const changed = tokens.map((token) => (isWord(token) || RIGHT_TO_LEFT.test(token)) && held.some((other) => !other.has(token)));
    const sentence = line.kind === 'head' || line.kind === 'message';
    const mark = marks && line.kind !== 'source';
    if (sentence && RIGHT_TO_LEFT.test(line.text)) {
      const indent = line.text.match(/^\s*/)![0];
      const parts: TermPart[] = [];
      tokens.forEach((token, i) => {
        if (i === 0 && token === indent && indent) return;
        // Spaces between two localized words belong to the part they join.
        const next = tokens.findIndex((other, k) => k > i && !/^\s+$/.test(other));
        const between = /^\s+$/.test(token) && i > 0 && changed[i - 1] && next > -1 && changed[next];
        const marked = mark && (changed[i] || between);
        const last = parts[parts.length - 1];
        if (last && last.marked === marked) parts[parts.length - 1] = { text: last.text + token, marked };
        else parts.push({ text: token, marked });
      });
      return [...(indent ? [{ text: indent, word: false }] : []), { text: line.text.slice(indent.length), word: true, sentence: parts }];
    }
    const segments: TermSegment[] = [];
    tokens.forEach((token, i) => {
      const apart = changed[i] || RIGHT_TO_LEFT.test(token);
      const last = segments[segments.length - 1];
      if (!apart && last && !last.word) segments[segments.length - 1] = { text: last.text + token, word: false };
      else segments.push(apart ? { text: token, word: true, marked: mark && changed[i] } : { text: token, word: false });
    });
    // Spaces between two marked words are marked too, so a localized phrase reads as one part. They stay
    // outside the isolates: each word keeps an isolate of its own.
    return segments.map((segment, i) => (!segment.word && /^\s+$/.test(segment.text) && segments[i - 1]?.marked && segments[i + 1]?.marked ? { ...segment, marked: true } : segment));
  });
  const failing = traceback.lines.map((line) => line.kind).lastIndexOf('source');
  return { lines, failing };
}
