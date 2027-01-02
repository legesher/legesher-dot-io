import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EDUCATION_EXAMPLE, EDUCATION_FILES, SAMPLES } from './education-example';
import { stripHtmlComments, textOfHtml } from './html-text';

// The program in the hero window of Legesher for Education (src/lib/education-example.ts), which the page's own editor
// draws (src/components/EducationEditor.astro) and public/scripts/code-morph.js turns from one language into the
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

const SRC = join(import.meta.dirname, '..');
const read = (...path: string[]) => readFileSync(join(SRC, ...path), 'utf-8');
const uncommented = (text: string) => stripHtmlComments(text.replace(/\/\*[\s\S]*?\*\//g, '')).replace(/^\s*\/\/.*$/gm, '');

describe('the education hero\u2019s window in its column', () => {
  const source = uncommented(read('pages', 'for', 'education.astro'));

  it('fills the column beside the headline: the box around it sets no width, for any language', () => {
    expect(source.match(/<EducationEditor\b/g)).toHaveLength(1);
    expect(source).toMatch(/<div class="md:w-1\/2 w-full">\s*<div class="relative">(?:\s*<div class="absolute [^"]*"><\/div>)*\s*<EducationEditor \/>\s*<\/div>\s*<\/div>/);
    expect(source.slice(source.lastIndexOf('<style>'))).not.toMatch(/max-width|hero-window/);
  });

  it('is as tall as the program and no taller: the editor sets no height but a line\u2019s own, in every language the same', () => {
    const editor = uncommented(read('components', 'EducationEditor.astro'));
    const heights = [...editor.slice(editor.lastIndexOf('<style>')).matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap(([, selector, body]) => (body!.match(/(?<![\w-])(?:(?:min|max)-)?(?:height|block-size):[^;]*/g) ?? []).map((rule: string) => `${selector!.trim()} { ${rule} }`));
    // An empty line of the program is as tall as a line of text. Nothing else has a height of its own.
    expect(heights).toEqual(['.line { min-height: 1lh }']);
    expect(new Set(EDUCATION_EXAMPLE.map((version) => version.lines.length)).size).toBe(1);
  });
});

// The home page's editor (src/components/CodeEditor.astro) is the home page's alone. A second page that drew it would
// share its stylesheet, which changes how the home page is served it; a prop for another page's example would put
// that page's needs into the home page's markup. So this page has an editor of its own, and these hold the two apart.
describe('the home page\u2019s editor and the education page\u2019s', () => {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
  const templates = walk(SRC).filter((file) => file.endsWith('.astro'));
  /** The templates a template draws, whether it names them from src (@/) or from its own folder. */
  const drawnBy = (file: string) =>
    [...readFileSync(file, 'utf-8').matchAll(/\bfrom\s+['"]([^'"]+\.astro)['"]/g)].map((match) => (match[1]!.startsWith('@/') ? join(SRC, match[1]!.slice(2)) : join(dirname(file), match[1]!)));
  /** Every template a page is made of, itself included. */
  const madeOf = (file: string, seen = new Set<string>()): Set<string> => {
    if (seen.has(file)) return seen;
    seen.add(file);
    drawnBy(file).forEach((one) => madeOf(one, seen));
    return seen;
  };
  const pagesWith = (component: string) =>
    templates.filter((file) => file.startsWith(join(SRC, 'pages'))).filter((file) => madeOf(file).has(join(SRC, 'components', component))).map((file) => relative(SRC, file)).sort();

  it('are each drawn by one page: the home page\u2019s by the home page, this one by Legesher for Education', () => {
    for (const file of templates) for (const one of drawnBy(file)) expect(existsSync(one), `${relative(SRC, file)} draws ${relative(SRC, one)}`).toBe(true);
    expect(pagesWith('CodeEditor.astro')).toEqual([join('pages', 'index.astro')]);
    expect(pagesWith('EducationEditor.astro')).toEqual([join('pages', 'for', 'education.astro')]);
  });

  it('leave the home page\u2019s editor with nothing a page can pass it, and without the early start', () => {
    const home = uncommented(read('components', 'CodeEditor.astro'));
    expect(home).not.toMatch(/Astro\.props|\bProps\b/);
    expect(home).not.toMatch(/data-cycle-early/);
    expect(home).not.toMatch(/education/i);
    // Only the education page's editor asks for it, once.
    expect(uncommented(read('components', 'EducationEditor.astro')).match(/\sdata-cycle-early(?=[\s=>])/g)).toHaveLength(1);
    expect(templates.filter((file) => /\sdata-cycle-early(?=[\s=>])/.test(uncommented(readFileSync(file, 'utf-8')))).map((file) => relative(SRC, file))).toEqual([join('components', 'EducationEditor.astro')]);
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
  const unescaped = textOfHtml;
  /** Each version of the code as the page holds it: its opening tag, and its lines as text. */
  const versions = () => {
    const starts = [...hero.matchAll(/<[^>]*\sdata-cycle-item(?=[\s=>])[^>]*>/g)];
    return starts.map((match, at) => {
      const inside = hero.slice(match.index, starts[at + 1]?.index ?? hero.length);
      return { tag: match[0], lines: [...inside.matchAll(/<div class="line"[^>]*>([\s\S]*?)<\/div>/g)].map((line) => unescaped(line[1]!).replace(/^\n$/, '')) };
    });
  };

  it('has one window in its hero, an editor as the home page\u2019s is, which asks for the early start', () => {
    expect(tags(hero, 'data-cycle')).toHaveLength(1);
    expect(tags(hero, 'data-cycle')[0]).toMatch(/class="(?:[^"]*\s)?editor(?:\s[^"]*)?"/);
    expect(has(tags(hero, 'data-cycle')[0]!, 'data-cycle-early')).toBe(true);
    expect(tags(html, 'data-cycle-early')).toHaveLength(1);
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
    // The bar holds the dots, the file names' chip, the language's name and the button. The rule is in this editor's
    // own stylesheet, on a class that only its dots have.
    expect(hero).toMatch(/<span class="(?:[^"]*\s)?editor-dots(?:\s[^"]*)?"[^>]*aria-hidden="true"/);
    const editor = uncommented(read('components', 'EducationEditor.astro'));
    expect(editor).toMatch(/@container \(max-width: [\d.]+px\) \{\s*\.editor :global\(\.editor-dots\) \{\s*display: none;\s*\}\s*\}/);
    // The home page's window keeps its dots at every width: nothing in its body has the class.
    const home = readFileSync(join(page, '..', '..', '..', 'index.html'), 'utf-8').split('<body')[1]!;
    expect(home).toMatch(/\sdata-cycle(?=[\s=>])/);
    expect(home).not.toMatch(/editor-dots/);
  });

  it('shares no styles with the home page\u2019s editor: neither page carries the other editor\u2019s scope', () => {
    // Astro marks what a template draws with a scope of its own, which that template's styles are written for.
    const scopeOf = (within: string) => /\sdata-astro-cid-(\w+)/.exec(tags(within, 'data-cycle').find((tag) => /class="(?:[^"]*\s)?editor(?:\s[^"]*)?"/.test(tag))!)![1]!;
    const home = readFileSync(join(page, '..', '..', '..', 'index.html'), 'utf-8');
    expect(scopeOf(hero)).not.toBe(scopeOf(home));
    expect(html).not.toContain(`data-astro-cid-${scopeOf(home)}`);
    expect(home).not.toContain(`data-astro-cid-${scopeOf(hero)}`);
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
