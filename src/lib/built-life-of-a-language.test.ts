import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import registry from './language-registry.json';
import packSampleData from './pack-samples.json';
import { en } from './life-of-a-language/copy';
import { stepOfStatus, stepState } from './life-of-a-language/path';
import { LINKS } from './links';

// What the build made of /life-of-a-language, read from the built HTML: the
// page a visitor gets before any script runs. Every expected value comes from
// the registry, the pack samples or the copy.
//
// CI builds before it tests; locally the suite skips, by name, until
// `npm run build` has run.

const root = join(import.meta.dirname, '..', '..');
const page = join(root, '.vercel', 'output', 'static', 'life-of-a-language', 'index.html');
const built = existsSync(page);
const suite = built || process.env.CI ? describe : describe.skip;
const html = built ? readFileSync(page, 'utf-8') : '';

// The language the page shows before any script runs, as the build wrote it.
const defaultCode = html.match(/\sdata-default="([^"]+)"/)?.[1] ?? '';
const followed = registry.languages.find((l) => l.code === defaultCode);
const sample = packSampleData.samples.find((s) => s.code === defaultCode);
const here = followed ? stepOfStatus(en.stages, followed.status) : 0;

/** The opening tag of each step, in page order. */
const stepTags = [...html.matchAll(/<li\b[^>]*class="[^"]*\blol-stage\b[^"]*"[^>]*>/g)].map((m) => m[0]);
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

// The page's own part, between the shared header and the shared footer.
const main = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? '';
/** Every link in the page's own part: where it goes and the words it shows. */
const links = [...main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
  href: attr(`<a${m[1]}>`, 'href') ?? '',
  text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
}));
/** The built HTML of one step, from its opening tag to the next step's. */
const stepHtml = (id: string) => {
  const starts = stepTags.map((tag) => html.indexOf(tag));
  const i = en.stages.findIndex((s) => s.id === id);
  return i < 0 || starts[i] < 0 ? '' : html.slice(starts[i], starts[i + 1] ?? html.indexOf('</ol>', starts[i]));
};
const CONTRIBUTION_REPO = 'https://github.com/legesher/in-your-language/';
/** A number, in digits or words, of people, requests or reviews. */
const COUNT =
  /\b(?:\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|(?:dozens|hundreds|thousands)\s+of)\s+(?:[a-z]+\s+){0,2}(?:people|persons|speakers|requests|reviews|reviewers|contributors|votes|endorsements)\b/gi;

suite('the built life of a language page (needs npm run build)', () => {
  it('exists', () => {
    expect(built).toBe(true);
  });

  it('shows a default language that the registry lists and the pack samples carry', () => {
    expect(followed, `data-default="${defaultCode}"`).toBeDefined();
    expect(sample, `pack sample for ${defaultCode}`).toBeDefined();
  });

  it('leaves no placeholder unfilled', () => {
    expect(html).not.toContain('{lang}');
  });

  it('gives the number of languages with a pack from the registry', () => {
    expect(html).toContain(en.panels.experimental.packs(registry.languages.length));
  });

  it('shows the eight steps in the order of the copy', () => {
    expect(stepTags.map((tag) => attr(tag, 'id'))).toEqual(en.stages.map((s) => s.id));
  });

  it('places the default language at the step of its pack status', () => {
    expect(stepTags.map((tag) => attr(tag, 'data-state'))).toEqual(
      en.stages.map((_, i) => stepState(i + 1, here)),
    );
  });

  it('places it at the same step in the overview, and says "done" there in words', () => {
    const rail = [...html.matchAll(/<li\b[^>]*class="[^"]*\blol-rail-item\b[^"]*"[^>]*>[\s\S]*?<\/li>/g)].map((m) => m[0]);
    expect(rail.map((item) => attr(item.slice(0, item.indexOf('>') + 1), 'data-state'))).toEqual(
      en.stages.map((_, i) => stepState(i + 1, here)),
    );
    for (const item of rail) {
      expect(item).toMatch(new RegExp(`<span\\b[^>]*\\blol-rail-done\\b[^>]*>${en.rail.done}</span>`));
    }
  });

  it('writes the program in the default language’s tag and direction', () => {
    const program = html.match(/<pre\b[^>]*data-l-code[^>]*>/)?.[0] ?? '';
    expect(attr(program, 'lang')).toBe(followed?.tag);
    expect(attr(program, 'dir')).toBe(followed?.rtl ? 'rtl' : 'ltr');
    // A long line scrolls inside the program on a narrow phone, so a keyboard can reach it.
    expect(attr(program, 'tabindex')).toBe('0');
    const label = attr(program, 'aria-labelledby') ?? '-';
    expect(html).toMatch(new RegExp(`<figcaption\\b[^>]*\\sid="${label}"`));
  });

  it('names the default language in its own script', () => {
    expect(html).toContain(`<bdi data-l="native" lang="${followed?.tag}"`);
    expect(html).toContain(`>${sample?.name}</bdi>`);
  });

  it('links to the default language’s review file by its tag', () => {
    expect(html).toContain(`/reference/${followed?.tag}.md"`);
  });

  it('offers every registry language except the canonical one in the picker, once each', () => {
    const select = html.match(/<select\b[^>]*id="lol-picker"[\s\S]*?<\/select>/)?.[0] ?? '';
    const values = [...select.matchAll(/<option\b[^>]*value="([^"]+)"/g)].map((m) => m[1]);
    const expected = registry.languages.map((l) => l.code).filter((c) => c !== registry.canonical);
    expect(values.sort()).toEqual(expected.sort());
  });

  it('works without a script: the picker and its label are hidden, every step is open, no toggle shows', () => {
    const wrap = html.match(/<div\b[^>]*data-lol-picker-wrap[^>]*>/)?.[0] ?? '';
    expect(wrap).toMatch(/\shidden(\s|>|=)/);
    const block = html.match(/<div\b[^>]*data-lol-picker-wrap[^>]*>[\s\S]*?<\/select>/)?.[0] ?? '';
    expect(block, 'the label sits inside the hidden wrapper').toContain('<label for="lol-picker"');
    const bodies = [...html.matchAll(/<div\b[^>]*data-lol-body[^>]*>/g)].map((m) => m[0]);
    expect(bodies).toHaveLength(en.stages.length);
    for (const body of bodies) expect(body).not.toMatch(/\shidden(\s|>|=)/);
    const toggles = [...html.matchAll(/<button\b[^>]*data-lol-toggle[^>]*>/g)].map((m) => m[0]);
    expect(toggles).toHaveLength(en.stages.length);
    for (const toggle of toggles) expect(toggle).toMatch(/\shidden(\s|>|=)/);
  });

  it('carries no inline style attribute, which the Content Security Policy would refuse', () => {
    expect(html).not.toMatch(/<[^>]+\sstyle="/);
  });

  it('asks for a language in the account profile, never through a form on GitHub', () => {
    const asks = links.filter((l) => l.text === en.panels.askedFor.cta || l.text.startsWith(en.start.cards[0].cta));
    expect(asks.length).toBeGreaterThanOrEqual(2);
    for (const ask of asks) expect(ask.href, ask.text).toBe(LINKS.appLanguages);
    expect(links.filter((l) => /\/issues(\/|$|\?)/.test(l.href)).map((l) => l.href)).toEqual([]);
  });

  it('sends every GitHub link to the contribution repository under its present name', () => {
    const github = links.filter((l) => /^https:\/\/github\.com\//.test(l.href));
    expect(github.length).toBeGreaterThanOrEqual(3);
    expect(github.filter((l) => !l.href.startsWith(CONTRIBUTION_REPO)).map((l) => l.href)).toEqual([]);
    expect(html).not.toContain('legesher/language-packs');
  });

  it.each(['reviewed', 'official'] as const)('says beside the numbers of the %s step that they are a first version, with a link to the guide’s section', (id) => {
    const step = stepHtml(id);
    expect(step).not.toBe('');
    expect(step).toContain(en.panels[id].firstVersion);
    expect(step).toMatch(/href="https:\/\/github\.com\/legesher\/in-your-language\/blob\/main\/REVIEWING\.md#9-how-packs-become-official"/);
  });

  // The page has no source yet for how many people asked for a language or how
  // many reviews it has. So every number of people, requests or reviews on the
  // page is one the copy states in fixed words (the guide's thresholds), and
  // the template and the data add none. copy.test.ts holds where the copy may
  // state one.
  it('shows no count of people, requests or reviews that the copy does not state in fixed words', () => {
    // The page's script is a module the page loads by address, so the page's
    // own part holds no script text: every word between its tags is shown.
    const text = main.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const fixedWords = (value: unknown): string[] =>
      typeof value === 'string'
        ? [value]
        : Array.isArray(value)
          ? value.flatMap(fixedWords)
          : value && typeof value === 'object'
            ? Object.values(value).flatMap(fixedWords)
            : [];
    const stated = [
      ...fixedWords(en),
      ...[...en.panels.reviewed.rules, ...en.panels.official.rules].map(([n, label]) => `${n} ${label}`),
    ].map((words) => words.toLowerCase());
    const counts = text.match(COUNT) ?? [];
    expect(counts.length, 'the thresholds are on the page').toBeGreaterThanOrEqual(3);
    expect(counts.filter((count) => !stated.some((words) => words.includes(count.toLowerCase())))).toEqual([]);
  });
});
