import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EDUCATION_EXAMPLE, EDUCATION_FILES, SAMPLES } from './education-example';

// The program in the hero window of Legesher for Education (src/lib/education-example.ts), which the home page's
// editor draws (src/components/CodeEditor.astro) and public/scripts/code-morph.js turns from one language into the
// next. The script pairs each piece with the piece at the same place in the next version, so every version must have
// the same pieces on the same lines; and the page must show each program whole, in scripts with combining marks
// (vocalised Arabic, Devanagari) as much as in Latin.

/** The program as a learner would type it, from the sample's own words. */
const programOf = (s: (typeof SAMPLES)[number]) =>
  [`${s.ident} = ${s.fn.input}(${s.ask})`, '', `${s.kw.if} ${s.ident}:`, `    ${s.fn.print}(${s.hello} + ${s.ident})`, `${s.kw.else}:`, `    ${s.fn.print}(${s.fallback})`];
const textOf = (version: (typeof EDUCATION_EXAMPLE)[number]) => version.lines.map((line) => line.map((piece) => piece.text).join(''));
/** What a version is made of: each piece's kind, and its text where that is punctuation or space, which no language changes. */
const shapeOf = (version: (typeof EDUCATION_EXAMPLE)[number]) => version.lines.map((line) => line.map(({ syn, text }) => (/^[\s=+():]+$/.test(text) ? `${syn} ${JSON.stringify(text)}` : syn)));

describe('the education example', () => {
  it('has several versions, one for each sample, in the samples\u2019 order', () => {
    expect(EDUCATION_EXAMPLE.length).toBeGreaterThan(1);
    expect(EDUCATION_EXAMPLE.map((version) => version.code)).toEqual(SAMPLES.map((s) => s.code));
    expect(new Set(SAMPLES.map((s) => s.code)).size).toBe(SAMPLES.length);
  });

  it('has a script with combining marks among its languages, and one that reads right to left', () => {
    expect(EDUCATION_EXAMPLE.some((version) => /\p{M}/u.test(textOf(version).join('')))).toBe(true);
    expect(EDUCATION_EXAMPLE.some((version) => version.dir === 'rtl')).toBe(true);
  });

  describe.each(EDUCATION_EXAMPLE.map((version, index) => ({ version, index, code: version.code })))('in $code', ({ version, index }) => {
    it('has the same pieces on the same lines as every other version', () => {
      expect(shapeOf(version)).toEqual(shapeOf(EDUCATION_EXAMPLE[0]!));
    });

    it('reads, piece after piece, as the program its words make', () => {
      expect(textOf(version)).toEqual(programOf(SAMPLES[index]!));
      // Nothing is lost on the way: every mark that combines with a letter is still there.
      const marks = (text: string) => text.match(/\p{M}/gu) ?? [];
      expect(marks(textOf(version).join('\n'))).toEqual(marks(programOf(SAMPLES[index]!).join('\n')));
    });

    it('has a file name of its own, in its own words and with no language code on it', () => {
      const file = EDUCATION_FILES[index]!;
      expect(file).toMatch(/^[^\s./]+\.py$/u);
      expect(file).not.toMatch(new RegExp(`[_.-]${version.code}\\.py$`));
    });
  });

  it('has one file name for each version', () => {
    expect(EDUCATION_FILES).toHaveLength(EDUCATION_EXAMPLE.length);
  });
});

// ------------------------------------------------------------- the built page

const page = join(import.meta.dirname, '..', '..', '.vercel', 'output', 'static', 'for', 'education', 'index.html');
const html = existsSync(page) ? readFileSync(page, 'utf-8') : '';
const builtSuite = html || process.env.CI ? describe : describe.skip;

builtSuite('the built education page (needs npm run build)', () => {
  // The hero is the first section of the page.
  const hero = html.slice(html.indexOf('<main'), html.indexOf('</section>', html.indexOf('<main')));
  const tags = (within: string, attribute: string) => within.match(new RegExp(`<[^>]*\\s${attribute}(?=[\\s=>])[^>]*>`, 'g')) ?? [];
  const has = (tag: string, attribute: string) => new RegExp(`\\s${attribute}(?=[\\s=>])`).test(tag);
  const unescaped = (text: string) =>
    text
      .replace(/<[^>]*>/g, '')
      .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  /** Each version of the code as the page holds it: its opening tag, and its lines as text. */
  const versions = () => {
    const starts = [...hero.matchAll(/<[^>]*\sdata-cycle-item(?=[\s=>])[^>]*>/g)];
    return starts.map((match, at) => {
      const inside = hero.slice(match.index, starts[at + 1]?.index ?? hero.length);
      return { tag: match[0], lines: [...inside.matchAll(/<div class="line"[^>]*>([\s\S]*?)<\/div>/g)].map((line) => unescaped(line[1]!).replace(/^\n$/, '')) };
    });
  };

  it('has the home page\u2019s window in its hero, and not a window of its own', () => {
    expect(tags(hero, 'data-cycle')).toHaveLength(1);
    expect(tags(hero, 'data-cycle')[0]).toMatch(/class="(?:[^"]*\s)?editor(?:\s[^"]*)?"/);
    expect(tags(hero, 'data-rotator')).toEqual([]);
    expect(tags(hero, 'data-pane')).toEqual([]);
    expect(tags(hero, 'data-cycle-toggle')).toHaveLength(1);
    expect(html.match(/<script\b[^>]*\ssrc="\/scripts\/code-morph\.js"/g)).toHaveLength(1);
  });

  it('names the window with the languages it goes through', () => {
    const label = unescaped(/\saria-label="([^"]*)"/.exec(tags(hero, 'data-cycle')[0]!)![1]!);
    expect(label).toBe(`The same short Python program, which asks for your name and greets you, written in ${SAMPLES.map((s) => s.english).join(', ')}.`);
  });

  it('goes round every version, with no version it leaves behind and no command under the code', () => {
    expect(versions()).toHaveLength(EDUCATION_EXAMPLE.length);
    expect(tags(hero, 'data-cycle-once')).toEqual([]);
    expect(hero).not.toMatch(/class="(?:[^"]*\s)?win-cmd(?:\s[^"]*)?"/);
  });

  it('shows the first version whole without the script, and keeps the others out of sight and out of the keyboard\u2019s way', () => {
    const [first, ...others] = versions().map(({ tag }) => ({ on: has(tag, 'data-on'), hidden: has(tag, 'hidden'), inert: has(tag, 'inert') }));
    expect(first).toEqual({ on: true, hidden: false, inert: false });
    expect(others).toHaveLength(EDUCATION_EXAMPLE.length - 1);
    for (const other of others) expect(other).toEqual({ on: false, hidden: true, inert: true });
  });

  it.each(EDUCATION_EXAMPLE.map((version, index) => ({ code: version.code, index })))('holds the program in $code as its sample writes it', ({ code, index }) => {
    const built = versions()[index]!;
    expect(built.tag).toContain(` lang="${code}"`);
    expect(built.tag).toContain(` dir="${EDUCATION_EXAMPLE[index]!.dir}"`);
    expect(built.lines).toEqual(programOf(SAMPLES[index]!));
  });

  it('lets the dots go where the window is too narrow for the title bar, so the pause button stays inside it', () => {
    // The bar holds the dots, the file names' chip, the language's name and the button. The rule is in the editor's
    // own stylesheet, on a class that only a window with a file name for each version gives its dots.
    expect(hero).toMatch(/<span class="(?:[^"]*\s)?editor-dots(?:\s[^"]*)?"[^>]*aria-hidden="true"/);
    const editor = readFileSync(join(import.meta.dirname, '..', 'components', 'CodeEditor.astro'), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(editor).toMatch(/@container \(max-width: [\d.]+px\) \{\s*\.editor :global\(\.editor-dots\) \{\s*display: none;\s*\}\s*\}/);
    // The home page's window keeps its dots at every width: nothing in its body has the class.
    const home = readFileSync(join(page, '..', '..', '..', 'index.html'), 'utf-8').split('<body')[1]!;
    expect(home).toMatch(/\sdata-cycle(?=[\s=>])/);
    expect(home).not.toMatch(/editor-dots/);
  });

  it('stacks each version\u2019s file name and language name in the title bar, the first of each on show', () => {
    const names = [...hero.matchAll(/(<(bdi|span)\b[^>]*\sdata-cycle-name(?=[\s=>])[^>]*>)([^<]*)<\/\2>/g)].map((match) => ({ tag: match[1]!, text: unescaped(match[3]!) }));
    const count = EDUCATION_EXAMPLE.length;
    expect(names.map(({ text }) => text)).toEqual([...EDUCATION_FILES, ...SAMPLES.map((s) => s.name)]);
    expect(names.map(({ tag }) => has(tag, 'data-on'))).toEqual(names.map((_, at) => at % count === 0));
    // The file names are all in place, so their chip keeps one width; a language's name waits with its code.
    expect(names.slice(0, count).map(({ tag }) => has(tag, 'hidden'))).toEqual(Array.from({ length: count }, () => false));
    expect(names.slice(count).map(({ tag }) => has(tag, 'hidden'))).toEqual(Array.from({ length: count }, (_, at) => at > 0));
  });
});
