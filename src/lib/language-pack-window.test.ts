import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textOfHtml } from './html-text';
import packSampleData from './pack-samples.json';

// The window of every language with a Python pack (src/components/LanguagePackWindow.astro), as each built page that
// has it holds it. public/scripts/code-morph.js turns one language into the next there as it does in the hero's
// editor, and for that every version must have the same pieces on the same lines; the page must hold each program
// whole, in scripts with combining marks (Devanagari, Bengali, Thai, pointed and vocalised scripts) as much as in
// Latin; and the buttons under the window must each name the version they pick.

const samples = packSampleData.samples;
type Sample = (typeof samples)[number];
/** The program as a learner would type it, from the sample's own words. */
const programOf = ({ words: w }: Sample) => [
  `${w.for} n ${w.in} ${w.range}(1, 4):`,
  `    ${w.if} n % 2 == 0:`,
  `        ${w.print}(n, ${w.true})`,
  `    ${w.else}:`,
  `        ${w.print}(n, ${w.false})`,
];

describe('the pack samples', () => {
  it('include scripts whose letters carry combining marks, and languages that read right to left', () => {
    const marked = samples.filter((s) => /\p{M}/u.test(programOf(s).join('')));
    expect(marked.length).toBeGreaterThan(5);
    expect(marked.map((s) => s.code)).toEqual(expect.arrayContaining(['hi', 'bn', 'th']));
    expect(samples.filter((s) => s.dir === 'rtl').length).toBeGreaterThan(1);
  });
});

const output = join(import.meta.dirname, '..', '..', '.vercel', 'output', 'static');
const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
const built = existsSync(output) ? htmlFiles(output).map((path) => ({ page: relative(output, path), html: readFileSync(path, 'utf-8') })) : [];
const builtSuite = built.length > 0 || process.env.CI ? describe : describe.skip;

const tags = (within: string, attribute: string) => within.match(new RegExp(`<[^>]*\\s${attribute}(?=[\\s=>])[^>]*>`, 'g')) ?? [];
const has = (tag: string, attribute: string) => new RegExp(`\\s${attribute}(?=[\\s=>])`).test(tag);
const valueOf = (tag: string, attribute: string) => new RegExp(`\\s${attribute}="([^"]*)"`).exec(tag)?.[1];

builtSuite('the built pages with the window of every language (needs npm run build)', () => {
  const pages = built.filter(({ html }) => tags(html, 'data-cycle-pick').length > 0);

  it('include Legesher for Education', () => {
    expect(pages.map(({ page }) => page)).toContain('for/education/index.html');
  });

  it('have no window left that changes language some other way', () => {
    for (const { page, html } of built) {
      expect(tags(html, 'data-rotator'), page).toEqual([]);
      expect(tags(html, 'data-rotator-pill'), page).toEqual([]);
      expect(html, page).not.toMatch(/class="(?:[^"]*\s)?rotator-(?:pane|toggle)(?:\s[^"]*)?"/);
    }
  });

  describe.each(pages)('$page', ({ html }) => {
    const start = html.search(/<figure\b[^>]*\sdata-cycle(?=[\s=>])/);
    const figure = html.slice(start, html.indexOf('</figure>', start));
    const open = /^<figure\b[^>]*>/.exec(figure)![0];
    const id = valueOf(open, 'id');
    /** Each version of the code: its opening tag, and each line as its pieces. */
    const versions = () => {
      const starts = [...figure.matchAll(/<[^>]*\sdata-cycle-item(?=[\s=>])[^>]*>/g)];
      return starts.map((match, at) => {
        const inside = figure.slice(match.index, starts[at + 1]?.index ?? figure.length);
        const lines = [...inside.matchAll(/<div class="pack-line"[^>]*>([\s\S]*?)<\/div>/g)].map((line) => [...line[1]!.matchAll(/<span\b[^>]*>([^<]*)<\/span>/g)].map((piece) => textOfHtml(piece[1]!)));
        return { tag: match[0], block: /<div\b[^>]*\sdir="(ltr|rtl)"[^>]*>/.exec(inside.slice(match[0].length))?.[1], lines };
      });
    };
    /** The versions of a name in the title bar, in the order of the page: the languages' names, then the counts. */
    const names = () => {
      const starts = [...figure.matchAll(/<span\b[^>]*\sdata-cycle-name(?=[\s=>])[^>]*>/g)];
      const end = figure.search(/<button\b/);
      return starts.map((match, at) => ({ tag: match[0], text: textOfHtml(figure.slice(match.index, starts[at + 1]?.index ?? end)).replace(/\s+/g, ' ').trim() }));
    };

    it('is one window with an id, a pause button, and a version for each sample, in the samples\u2019 order', () => {
      expect(id).toBeTruthy();
      expect(html.match(new RegExp(`\\sid="${id}"`, 'g'))).toHaveLength(1);
      expect(tags(figure, 'data-cycle-toggle')).toHaveLength(1);
      expect(tags(figure, 'data-cycle-toggle')[0]).toContain(' aria-pressed="false"');
      expect(versions().map(({ tag }) => valueOf(tag, 'lang'))).toEqual(samples.map((s) => s.code));
      expect(tags(figure, 'data-cycle-once')).toEqual([]);
    });

    it('shows the first version whole without the script, with every other in place, out of sight and out of the keyboard\u2019s way', () => {
      // Every version is there from the start, so the window has the size of the largest and never changes it.
      for (const place of [versions(), names().slice(0, samples.length), names().slice(samples.length)]) {
        expect(place).toHaveLength(samples.length);
        expect(place.map(({ tag }) => ({ on: has(tag, 'data-on'), hidden: has(tag, 'hidden'), inert: has(tag, 'inert') }))).toEqual(samples.map((_, at) => ({ on: at === 0, hidden: false, inert: at > 0 })));
      }
    });

    it.each(samples.map((sample, index) => ({ code: sample.code, sample, index })))('holds the program in $code as its sample writes it, in the direction it reads', ({ sample, index }) => {
      const version = versions()[index]!;
      expect(valueOf(version.tag, 'dir')).toBe(sample.dir);
      expect(version.block).toBe(sample.dir);
      expect(version.lines.map((line) => line.join(''))).toEqual(programOf(sample));
    });

    it('has the same pieces on the same lines in every version, so each has a piece to turn into', () => {
      const shape = (lines: string[][]) => lines.map((line) => line.map((piece) => (/^[\s%=(),:n\d]+$/.test(piece) ? piece : 'word')));
      const first = shape(versions()[0]!.lines);
      // The words a language changes: for, in, range, if, print, true, else, print and false.
      expect(first.flat().filter((piece) => piece === 'word')).toHaveLength(9);
      for (const version of versions()) expect(shape(version.lines), valueOf(version.tag, 'lang')).toEqual(first);
    });

    it('names each version in the title bar, and counts it', () => {
      expect(names().slice(0, samples.length).map(({ text }) => text)).toEqual(samples.map((s) => `${s.name} ${s.english}`));
      expect(names().slice(samples.length).map(({ text }) => text)).toEqual(samples.map((_, at) => `${at + 1} / ${samples.length}`));
      expect(tags(figure, 'lang').filter((tag) => !has(tag, 'data-cycle-item')).map((tag) => valueOf(tag, 'lang'))).toEqual(samples.map((s) => s.code));
    });

    it('has a button for each version that names the window and the version\u2019s place, the first one pressed', () => {
      const buttons = tags(html, 'data-cycle-pick');
      expect(buttons.map((tag) => /^<(\w+)/.exec(tag)![1])).toEqual(samples.map(() => 'button'));
      expect(buttons.map((tag) => valueOf(tag, 'aria-controls'))).toEqual(samples.map(() => id));
      expect(buttons.map((tag) => valueOf(tag, 'data-index'))).toEqual(samples.map((_, at) => String(at)));
      expect(buttons.map((tag) => valueOf(tag, 'lang'))).toEqual(samples.map((s) => s.code));
      expect(buttons.map((tag) => valueOf(tag, 'aria-pressed'))).toEqual(samples.map((_, at) => (at === 0 ? 'true' : 'false')));
    });

    it('loads the script that changes it, once', () => {
      expect(html.match(/<script\b[^>]*\ssrc="\/scripts\/code-morph\.js"/g)).toHaveLength(1);
    });
  });
});
