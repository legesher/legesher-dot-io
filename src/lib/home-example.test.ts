import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { COMMAS, DIGITS, ENGLISH, FILE_NAME, LANGUAGES, LINES, PACKAGES, VERSION, WORDS, draftText, fileText, localizeCommand, outputOf, piecesOf, runCommand } from './home-example-file.mjs';
import { COMMAND, EXAMPLE, RECORDING, type Piece } from './home-example';
import { stripTags } from './html-text';

// The home page's editor shows a program and the command that runs it. These hold it to the recording of the published
// Legesher (npm run record:home), to being localized to the last word, and to the shape public/scripts/code-morph.js
// needs to turn one language into the next.

const root = join(import.meta.dirname, '..', '..');
const CODES = ['en', ...LANGUAGES];
type TemplatePiece = string | { pack?: string; own?: string; typed?: string; text?: string; syn?: string };
const template = LINES as TemplatePiece[][];
const joined = (lines: Piece[][]) => `${lines.map((line) => line.map((piece) => piece.text).join('')).join('\n')}\n`;
const [english, ...localized] = EXAMPLE;
const version = (code: string) => EXAMPLE.find((entry) => entry.code === code)!;
const recording = (code: string) => RECORDING.versions[code]!;
const ownWords = (code: string): Record<string, string> => (code === 'en' ? ENGLISH : WORDS[code as keyof typeof WORDS]);
/** The numbers in a text, in whichever digits it is written. */
const numbers = (text: string) =>
  [...text.matchAll(/\p{Nd}+/gu)].map((match) =>
    Number([...match[0]].map((digit) => (/\d/.test(digit) ? digit : Object.values(DIGITS).map((digits) => [...digits].indexOf(digit)).find((at) => at >= 0))).join('')),
  );

describe('the recording of the home page file', () => {
  it('is of the pinned release', () => {
    expect(RECORDING.recorded.cli).toBe(`legesher ${VERSION}`);
    expect(RECORDING.recorded.packages).toEqual({ legesher: VERSION, ...PACKAGES });
    expect(Object.keys(RECORDING.versions)).toEqual(CODES);
    // A change to the file's lines needs a new recording.
    expect(recording('en').file).toBe(draftText('en'));
  });

  it.each(CODES)('%s: the command the page shows ran the file, and it printed its own words', (code) => {
    expect(recording(code).run).toEqual({ command: runCommand(code), output: outputOf(code), exit: 0 });
  });

  it.each(LANGUAGES)("%s: Python's words in it are the ones the CLI wrote", (code) => {
    const { localize, file } = recording(code);
    expect(localize).toMatchObject({ command: localizeCommand(code), exit: 0 });
    expect(file).toBe(fileText(localize!.output, code));
  });
});

describe('the file the editor shows', () => {
  it('opens in English, then plays every recorded language', () => {
    expect(EXAMPLE.map((entry) => entry.code)).toEqual(CODES);
  });

  it.each(CODES)('%s: is the file that was run, character for character', (code) => {
    expect(joined(version(code).lines)).toBe(recording(code).file);
  });

  it('stands over the command that ran it', () => {
    for (const { code } of EXAMPLE) expect(COMMAND + code).toBe(recording(code).run.command);
  });

  it.each(LANGUAGES)('%s: has no word left in English', (code) => {
    const { lines } = version(code);
    template.forEach((line, at) =>
      line.forEach((piece, i) => {
        if (typeof piece !== 'string' && piece.pack) expect(lines[at]![i]!.text, `"${piece.pack}"`).not.toBe(piece.pack);
      }),
    );
    // Spanish shares its letters with English, and spells the two people's names as English does.
    const kept = Object.keys(ENGLISH).filter((key) => ownWords(code)[key] === ownWords('en')[key]);
    expect(kept).toEqual(code === 'es' ? ['amina', 'diego'] : []);
    if (code !== 'es') expect(joined(lines).match(/[A-Za-z]+/g)).toBeNull();
  });

  it.each(LANGUAGES)("%s: has every number of the English file, in the language's own digits where it has them", (code) => {
    expect(numbers(joined(version(code).lines))).toEqual(numbers(joined(english!.lines)));
    if (code in DIGITS) expect(joined(version(code).lines)).not.toMatch(/[0-9]/);
    if (code in COMMAS) expect(joined(version(code).lines)).not.toContain(',');
  });

  it('counts right: the places, the two people added and the sum in the comment', () => {
    const digits = english!.lines.flat().filter((piece) => piece.syn === 'number').map((piece) => Number(piece.text));
    expect(digits).toEqual([12, 0, 1]);
    const added = english!.lines.filter((line) => line.map((piece) => piece.text).join('').startsWith(`${ENGLISH.ourTeam}.${ENGLISH.add}(`)).length;
    expect(numbers(ENGLISH.comment)).toEqual([12, added, 12 - added]);
    // The team in the file speaks the languages the window goes through.
    expect(numbers(ENGLISH.teamDoc)).toEqual([12, LANGUAGES.length]);
    for (const code of CODES) expect(numbers(recording(code).run.output), code).toEqual([12 - added]);
  });

  it('knows the digits by their order, zero to nine', () => {
    for (const [code, digits] of Object.entries(DIGITS)) {
      expect(digits, code).toMatch(/^\p{Nd}{10}$/u);
      [...digits].forEach((digit, i) => expect(digit.codePointAt(0)! - digits.codePointAt(0)!, `${code} ${i}`).toBe(i));
    }
  });

  it.each(CODES)('%s: gives each name a word of its own', (code) => {
    const words = Object.values(ownWords(code));
    expect(new Set(words).size).toBe(words.length);
    expect(Object.keys(ownWords(code))).toEqual(Object.keys(ENGLISH));
  });

  // Python reads a name in its NFKC form, and Legesher's guard refuses invisible characters.
  it.each(LANGUAGES)('%s: is written in the form Python reads, with nothing invisible in it', (code) => {
    const { file } = recording(code);
    for (const [name] of file.matchAll(/[\p{L}\p{M}\p{N}_]+/gu)) expect(name.normalize('NFKC'), name).toBe(name);
    expect(file).not.toMatch(/\p{Cf}/u);
  });

  // code-morph.js turns each piece of a line into the piece at the same place in the next language.
  it('has the same pieces on the same lines in every version', () => {
    const shape = (lines: Piece[][]) => lines.map((line) => line.map((piece) => piece.syn));
    for (const { code, lines } of localized) expect(shape(lines), code).toEqual(shape(english!.lines));
  });

  // The longest line of each version, in letters: a sign that sits on a letter takes no room of its own. All of them
  // fit the smallest phone's window (320px). Only the browser knows how wide a script's letters are, so look at a
  // longer line there before raising its number here.
  const LONGEST: Record<string, number> = { en: 35, es: 35, hi: 38, ar: 30, zh: 22, te: 31, am: 26 };
  it.each(CODES)('%s: has no line longer than the ones that fit a phone', (code) => {
    const letters = joined(version(code).lines).split('\n').map((line) => line.replace(/\p{Mn}/gu, '').length);
    expect(Math.max(...letters)).toBeLessThanOrEqual(LONGEST[code]!);
    // CodeEditor.astro works out the smallest text size from the Latin letters, which are all of one width.
    if (code === 'en') expect(Math.max(...letters)).toBe(35);
  });

  it('keeps its spaces, over a command that wraps where the window is too narrow for it', () => {
    const style = readFileSync(join(root, 'src', 'components', 'CodeEditor.astro'), 'utf-8').split('<style>')[1]!.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (selector: string) => style.split(`\n  ${selector} {`)[1]?.split('}')[0];
    expect(rule('.line')).toMatch(/white-space: pre;/);
    expect(rule('.editor .win-cmd')).toMatch(/width: auto;\s+white-space: pre-wrap;/);
    expect(rule('.editor .win-cmd > *')).toMatch(/display: inline;/);
  });

  it('refuses a text that is not the file', () => {
    const text = recording('hi').localize!.output;
    expect(() => piecesOf(text.replace('नाम', 'शब्द'), 'hi')).toThrow(/line 8 in hi/);
    expect(() => piecesOf(text.replace('= 12', '= 2'), 'hi')).toThrow(/line 6 in hi/);
    expect(() => piecesOf(`${text}\n${text}`, 'hi')).toThrow(/36 lines, not 18/);
  });
});

// ------------------------------------------------------------ the built page

const page = join(root, '.vercel', 'output', 'static', 'index.html');
const builtSuite = existsSync(page) || process.env.CI ? describe : describe.skip;

builtSuite('the built home page (needs npm run build)', () => {
  const whole = existsSync(page) ? readFileSync(page, 'utf-8') : '';
  // The hero, which is the page down to the plans block: that block has windows of its own (features/model.test.ts).
  const PLANS = ' data-features ';
  const html = whole.slice(0, Math.max(0, whole.indexOf(PLANS)));
  const versions = (attribute: string) => [...html.matchAll(new RegExp(`<\\w+\\b[^>]*\\sdata-cycle-${attribute}\\b[^>]*>`, 'g'))].map((match) => match[0]);
  const has = (tag: string, attribute: string) => new RegExp(`\\s${attribute}(?=[\\s=>])`).test(tag);
  const ENTITIES: Record<string, string> = { '&quot;': '"', '&#34;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' };
  /** What a visitor can select in each of the page's lines: no $ and no "Run: ". */
  const selectable = (lines: RegExp) =>
    [...html.matchAll(lines)].map((match) =>
      stripTags(match[1]!.replace(/<span class="[^"]*\bselect-none\b[^"]*"[^>]*>[^<]*<\/span>/g, '')).replace(
        /&(?:quot|lt|gt|amp|#34|#39);/g,
        (entity) => ENTITIES[entity]!,
      ),
    );

  it('opens in English, with the others hidden, so the page opens without their fonts', () => {
    const items = versions('item');
    const names = versions('name');
    // The file, and the command under it.
    expect(items).toHaveLength(2 * EXAMPLE.length);
    // The language's name in the title bar.
    expect(names).toHaveLength(EXAMPLE.length);
    for (const tags of [items, names]) {
      tags.forEach((tag, i) => {
        const first = i % EXAMPLE.length === 0;
        expect(has(tag, 'data-on'), tag).toBe(first);
        expect(has(tag, 'hidden'), tag).toBe(!first);
      });
    }
    expect(items.map((tag) => has(tag, 'inert'))).toEqual(items.map((_, i) => i % EXAMPLE.length > 0));
    expect(items.map((tag) => has(tag, 'data-cycle-once'))).toEqual(items.map((_, i) => i === 0));
  });

  it('shows one window: the files that were run, line for line, each with the command that ran it', () => {
    expect(whole.indexOf(PLANS), 'the plans block, which ends the hero').toBeGreaterThan(-1);
    expect(html.match(/class="win-bar"/g)).toHaveLength(1);
    expect(html).toContain(`>${FILE_NAME}</span>`);
    expect(selectable(/<div class="line"[^>]*>([\s\S]*?)<\/div>/g).map((line) => line.trimEnd())).toEqual(CODES.flatMap((code) => recording(code).file.trimEnd().split('\n')));
    expect(selectable(/<div class="line win-cmd"[^>]*>([\s\S]*?)<\/div>/g)).toEqual(CODES.map((code) => recording(code).run.command));
  });

  it('says which language each version is in, sets it in its direction, and lets the keyboard scroll it', () => {
    versions('item').slice(0, EXAMPLE.length).forEach((tag, i) => {
      const { code, dir, english: name } = EXAMPLE[i]!;
      for (const attribute of [`lang="${code}"`, `dir="${dir}"`, 'tabindex="0"', 'role="group"', `aria-label="${FILE_NAME}, ${name}"`]) expect(tag, `${name}: ${attribute}`).toContain(` ${attribute}`);
    });
    expect([...html.matchAll(/<bdi\b[^>]*\slang="(\w+)"[^>]*\sdata-cycle-name\b[^>]*>([^<]*)<\/bdi>/g)].map((match) => [match[1], match[2]])).toEqual(EXAMPLE.map(({ code, native }) => [code, native]));
    // In a right-to-left file a string and a comment keep a direction of their own.
    const isolated = localized.filter(({ dir }) => dir === 'rtl').flatMap(({ lines }) => lines.flat().filter(({ syn }) => syn === 'string' || syn === 'comment'));
    expect(html.match(/<bdi class="text-(?:syntax-string|win-muted)"/g)).toHaveLength(isolated.length);
  });

  // On its way across the window a line stands past its edge. Cut off inside the box that scrolls, it opens no
  // scrollbar there, which would push the page down where scrollbars take up room. The box that cuts it off is as wide
  // as the longest line, or the end of a line would be out of reach where larger text makes it wider than the window.
  it('cuts off a line that crosses the window inside the box that scrolls', () => {
    const boxes = [...html.matchAll(/<div class="([^"]*)" dir="(\w+)"[^>]*\sdata-cycle-item\b[^>]*>\s*<div class="([^"]*)" dir="(\w+)"/g)];
    expect(boxes.map((match) => [match[2], match[4]])).toEqual(EXAMPLE.map(({ dir }) => [dir, dir]));
    for (const [, scrolls, , cuts] of boxes) {
      expect(scrolls!.split(' ')).toContain('overflow-x-auto');
      expect(cuts!.split(' ')).toEqual(expect.arrayContaining(['overflow-clip', 'w-max', 'min-w-full']));
    }
  });

  it('has a name, and one pause button with a name of its own', () => {
    const [cycle] = html.match(/<div\b[^>]*\sdata-cycle(?=[\s=>])[^>]*>/)!;
    expect(cycle).toContain(` role="group" aria-label="${FILE_NAME}, a Python program, and the command that runs it, in one language after another"`);
    const buttons = html.match(/<button\b[^>]*\sdata-cycle-toggle\b[^>]*>/g)!;
    expect(buttons).toHaveLength(1);
    // Hidden until the script can run it, which sets data-ready.
    for (const part of ['type="button"', 'aria-pressed="false"', 'aria-label="Pause the animation"', ' hidden ', 'data-[ready]:inline-flex']) expect(buttons[0]).toContain(part);
  });
});
