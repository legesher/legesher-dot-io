import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { FEATURE_CATALOG, FEATURE_PAGES, OVERVIEW, WORDS } from './features';
import { NATIVE_DIGITS, PACK_CATEGORIES, RECORDED_LANGUAGES, VERSION, localizeCommand, localizedFile, packWords, runCommand, typedDigits } from './features/example-recording.mjs';
import { RECORDING, SOURCE_LANGUAGE, buildExample, isExampleToken, printedFile } from './features/example';
import { PLAN_ORDER, VIEWABLE, buildFeaturePage, entryOf, hrefOf, isViewToken, numbersOf, planOf, plansIncluding, rowsOf, type FeatureModel, type Pane, type ViewSegment } from './features/model';
import type { FeaturePage } from './features/types';
import { stripHtmlComments, stripTags } from './html-text';
import { LINKS } from './links';
import { COMPARE, PACK_LANGUAGES, PLANS } from './pricing';
import { LANGUAGES, PLAN_GROUPS, PLAN_STEP_FLAGS, STEPS, buildPlanSteps } from './plan-steps';
import { FILE_NAME, LINES, fileText } from './plan-steps-file.mjs';
import planStepsRecording from './plan-steps.recorded.json';

// Guards for the feature pages (CORE-3092). A feature page says which plan
// localizes what, in several languages, so it is held to four things: the
// plan steps and the feature table (a page names its features, its numbers
// and its plans as they do), the recording of the published CLI (every
// localized word on the page is a word the CLI printed), the registry (a name
// is a link only when its page exists), and the page as built (whole without
// a script, readable right to left, inside the Content Security Policy).

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');

const pages = FEATURE_PAGES.map((page) => [page.slug, page] as const);
const featureSteps = STEPS.filter((step) => step.feature !== undefined);
const stepOf = (id: string) => STEPS.find((step) => step.id === id)!;
const text = (line: readonly { text: string }[]) => line.map((segment) => segment.text).join('');
/** The lines of a file, without the line break that ends it. */
const linesOf = (file: string) => file.replace(/\n$/, '').split('\n');
/** A run of lines, counted from 1, with the indentation they share taken off. */
const excerpt = (file: string, [from, to]: readonly [number, number], dedent = false) => {
  const lines = linesOf(file).slice(from - 1, to);
  const shared = Math.min(...lines.filter(Boolean).map((line) => line.match(/^ */)![0].length));
  return dedent ? lines.map((line) => line.slice(shared)) : lines;
};
/** The file a visitor reads in a language: with native digits typed where the recording ran them, as printed elsewhere. */
const viewedFile = (code: string) => (code === SOURCE_LANGUAGE ? fileText() : (RECORDING.languages[code].digits?.file ?? printedFile(code)));
const printed = (code: string) => (code === SOURCE_LANGUAGE ? fileText() : printedFile(code));
/** A line of the hover view as it reads in one language. */
const viewLine = (line: readonly ViewSegment[], code: string) => line.map((segment) => (isViewToken(segment) ? segment.words.find((word) => word.code === code)!.text : segment.text)).join('');

/** The words of a line of code, in order: whatever stands between its spaces and its punctuation. */
const wordsIn = (line: string) => line.split(/[\s()[\]:,.@="'<>*+#]+/).filter(Boolean);
/**
 * A run of lines of the recording, read by position: each word of the file as
 * written beside the word that stands in its place in the file the CLI
 * printed for a language. This reads the two recorded files only, never the
 * model, so it can tell a word paired with the wrong neighbour.
 */
const placed = (code: string, lines: readonly [number, number]) => {
  const written = excerpt(fileText(), lines);
  const localized = excerpt(printed(code), lines);
  return written.flatMap((line, at) => {
    const from = wordsIn(line);
    const to = wordsIn(localized[at]);
    if (from.length !== to.length) throw new Error(`line ${lines[0] + at} has ${from.length} words as written and ${to.length} in ${code}`);
    return from.map((word, i) => ({ written: word, localized: to[i] }));
  });
};
/** The word that stands in a language's file wherever a word of the file as written stands; one word, or the test stops. */
const standsFor = (code: string, lines: readonly [number, number], word: string) => {
  const found = [...new Set(placed(code, lines).filter((pair) => pair.written === word).map((pair) => pair.localized))];
  if (found.length !== 1) throw new Error(`"${word}" stands for ${found.length} words in ${code}: ${found.join(', ')}`);
  return found[0];
};
/** The words a language changed in a run of lines, in the order they stand. */
const changedWords = (code: string, lines: readonly [number, number]) => placed(code, lines).filter((pair) => pair.written !== pair.localized).map((pair) => pair.localized);
const WHOLE_FILE: readonly [number, number] = [1, (LINES as unknown[]).length];

/** Every string a content file holds, with the path to it. */
const strings = (value: unknown, path = ''): [string, string][] =>
  typeof value === 'string' ? [[path, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, inner]) => strings(inner, path ? `${path}.${key}` : key)) : [];

// Letters with marks that must reach a visitor exactly as the CLI printed
// them. Each is a word the recording holds today; if a new recording words it
// differently, the entry fails by name and is replaced with the new word.
const SCRIPT_SAMPLES: { code: string; word: string; what: string }[] = [
  { code: 'hi', word: 'परिभाषितकरना', what: 'Devanagari with vowel signs' },
  { code: 'hi', word: 'ग़लतमान', what: 'Devanagari with a nukta' },
  { code: 'hi', word: 'क्लासविथमेथड', what: 'Devanagari with a virama conjunct' },
  { code: 'hi', word: 'स्वयंवर्ग', what: 'Devanagari with an anusvara and a repha' },
  { code: 'ar', word: 'إذا', what: 'Arabic with a hamza under the alif' },
  { code: 'ar', word: 'خطأالقيمة', what: 'Arabic with a hamza on the alif' },
  { code: 'ar', word: 'الطريقة_التصنيفية', what: 'two Arabic words joined by an underscore' },
  { code: 'am', word: 'የእሴትስህተት', what: 'Ethiopic syllables' },
  { code: 'am', word: 'ክፍልራስ', what: 'Ethiopic syllables' },
];
const DEVANAGARI = /[\u0900-\u097F]/;
const ARABIC = /[\u0600-\u06FF]/;
const ETHIOPIC = /[\u1200-\u137F]/;
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

describe('the feature catalog', () => {
  it('covers every numbered plan step once, in the order of the steps', () => {
    expect(FEATURE_CATALOG.flatMap((entry) => entry.steps)).toEqual(featureSteps.map((step) => step.id));
  });

  it('gives every group its own address', () => {
    const slugs = FEATURE_CATALOG.map((entry) => entry.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
  });

  it.each(FEATURE_CATALOG.map((entry) => [entry.slug, entry] as const))('%s: its steps share a plan, and each shows a row of the feature table', (_slug, entry) => {
    expect(PLAN_ORDER).toContain(planOf(entry));
    expect(rowsOf(entry).map(({ row }) => row.feature)).toEqual(entry.steps.map((id) => stepOf(id).row));
    expect(numbersOf(entry)).toMatch(/^\d+(?:(?:, \d+)* and \d+| to \d+)?$/);
    expect(entry.name.trim()).not.toBe('');
    expect(entry.text.trim()).toMatch(/\.$/);
  });

  // The plan a group belongs to is the first whose column includes its rows.
  it.each(FEATURE_CATALOG.map((entry) => [entry.slug, entry] as const))('%s: belongs to the first plan that includes it', (_slug, entry) => {
    expect(plansIncluding(entry)[0]).toBe(planOf(entry));
  });
});

describe('the labels and plans a group is given', () => {
  const group = (...steps: string[]) => ({ slug: 'probe', name: 'Probe', steps, text: 'A group made for this test.' });
  const numbered = (...numbers: number[]) => group(...numbers.map((n) => featureSteps.find((step) => step.feature === n)!.id));

  it('writes "first to last" only for numbers with none missing between them', () => {
    expect(numbersOf(numbered(5))).toBe('5');
    expect(numbersOf(numbered(11, 12))).toBe('11 and 12');
    expect(numbersOf(numbered(7, 8, 9))).toBe('7 to 9');
    // A gap: every number is named, so the label never claims the ones between.
    expect(numbersOf(numbered(1, 3))).toBe('1 and 3');
    expect(numbersOf(numbered(1, 3, 5))).toBe('1, 3 and 5');
    expect(numbersOf(numbered(1, 2, 4))).toBe('1, 2 and 4');
  });

  it('refuses a plan that has no column in the feature table, instead of counting it as included', () => {
    const entry = FEATURE_CATALOG[0];
    expect(plansIncluding(entry, COMPARE.columns)).toEqual(plansIncluding(entry));
    for (const missing of PLAN_ORDER) {
      const without = COMPARE.columns.filter((column) => column.name !== PLAN_GROUPS[missing].column);
      expect(() => plansIncluding(entry, without), missing).toThrow(new RegExp(`no column named "${PLAN_GROUPS[missing].column}"`));
    }
    // A table whose columns are in another order than its cells has no cell where the plan looks.
    expect(() => plansIncluding(entry, [...COMPARE.columns.map(() => ({ name: 'Other' })), ...COMPARE.columns])).toThrow(/no cell for a plan column/);
  });
});

describe('the registry of feature pages', () => {
  it('holds each page once, under a catalog address', () => {
    const slugs = FEATURE_PAGES.map((page) => page.slug);
    expect(slugs.length).toBeGreaterThan(0);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(FEATURE_CATALOG.map((entry) => entry.slug), slug).toContain(slug);
  });

  // The pages directory and the registry are the same list: a page file that
  // is not registered escapes these guards, and a registered page with no
  // file would be linked to and not exist.
  it('matches the page files under src/pages/features', () => {
    const files = readdirSync(join(root, 'src', 'pages', 'features'))
      .filter((name) => name.endsWith('.astro'))
      .map((name) => name.replace(/\.astro$/, ''));
    expect(files.sort()).toEqual(FEATURE_PAGES.map((page) => page.slug).sort());
  });

  it('links a group only when its page is registered', () => {
    for (const entry of FEATURE_CATALOG) {
      const registered = FEATURE_PAGES.some((page) => page.slug === entry.slug);
      expect(hrefOf(entry), entry.slug).toBe(registered ? `/features/${entry.slug}` : undefined);
    }
  });

  it('names the overview in plain text until the overview exists', () => {
    const built = ['features/index.html', 'features.html'].some((path) => existsSync(join(output, path)));
    const source = existsSync(join(root, 'src', 'pages', 'features', 'index.astro')) || existsSync(join(root, 'src', 'pages', 'features.astro'));
    if (!source && !built) expect(OVERVIEW.href).toBeUndefined();
    else expect(OVERVIEW.href).toBe('/features');
  });
});

describe.each(pages)('feature page %s', (_slug, page) => {
  const model = buildFeaturePage(page);
  const entry = entryOf(page.slug);

  it('names its features as the plan steps and the feature table do, with their numbers', () => {
    expect(model.features.map((feature) => feature.id)).toEqual(entry.steps);
    const rows = COMPARE.groups.flatMap((group) => group.rows.map((row) => row.feature));
    for (const feature of model.features) {
      const step = stepOf(feature.id);
      expect(feature.n, feature.id).toBe(step.feature);
      expect(feature.title, feature.id).toBe(step.row);
      expect(rows, `"${feature.title}" is a row of COMPARE, word for word`).toContain(feature.title);
      expect(feature.category, feature.id).toBe(step.category);
    }
  });

  it('labels itself with its plan and the group of the feature table its rows sit in', () => {
    expect(model.plan.key).toBe(planOf(entry));
    expect(model.plan.name).toBe(PLANS[PLAN_ORDER.indexOf(model.plan.key)].name);
    const group = COMPARE.groups.find((candidate) => candidate.title === model.group)!;
    expect(group, model.group).toBeDefined();
    for (const feature of model.features) expect(group.rows.map((row) => row.feature), feature.title).toContain(feature.title);
  });

  it('says a plan includes the features exactly where the feature table checks every one of their rows', () => {
    expect([...page.plans.includedIn]).toEqual(plansIncluding(entry));
    expect(model.plans.map((plan) => [plan.key, plan.name])).toEqual(PLAN_ORDER.map((key) => [key, PLAN_GROUPS[key].name]));
    expect(model.plans.filter((plan) => plan.included).map((plan) => plan.key)).toEqual(plansIncluding(entry));
    // One sentence about plans stands for every feature of the page, so their rows must agree.
    const cells = rowsOf(entry).map(({ row }) => JSON.stringify(row.cells.map((cell) => (typeof cell === 'object' ? cell.value : cell) !== false)));
    expect(new Set(cells).size, 'every row of the page is included in the same plans').toBe(1);
  });

  it('mounts the plan steps with its own steps, which are live and keep their numbers', () => {
    expect(model.only).toEqual([page.opening, ...entry.steps]);
    const mounted = buildPlanSteps(PLAN_STEP_FLAGS, { only: model.only });
    expect(mounted.steps.map((step) => step.id)).toEqual(model.only);
    // The opening step is the file as written, and the features follow it with no step between.
    expect(STEPS.findIndex((step) => step.id === page.opening)).toBe(0);
    expect(mounted.steps.map((step) => step.n)).toEqual(model.only.map((id) => buildPlanSteps(PLAN_STEP_FLAGS).steps.find((step) => step.id === id)!.n));
    expect(mounted.steps.slice(1).map((step) => step.feature)).toEqual(model.features.map((feature) => feature.n));
  });

  it('opens in the language the plan steps play, and lists only recorded languages', () => {
    expect(page.languages[0]).toBe(SOURCE_LANGUAGE);
    expect(new Set(page.languages).size).toBe(page.languages.length);
    for (const code of page.languages.slice(1)) expect(Object.keys(RECORDING.languages), code).toContain(code);
    expect(model.languages.map((language) => language.code)).toEqual([...page.languages]);
    expect(model.shown.native).toBe(LANGUAGES.example);
    expect(page.languages).toContain(page.shown);
  });

  // The hover view, language by language, is a run of lines of a file the CLI
  // printed, or ran with native digits typed. Nothing else is in it.
  it.each(page.languages.map((code) => [code]))('finds its words in %s exactly as the recording holds the file', (code) => {
    expect(model.find.lines.map((line) => viewLine(line, code))).toEqual(excerpt(viewedFile(code), page.find.lines));
  });

  it.each(page.languages.map((code) => [code]))('shows the before and after in %s exactly as the CLI printed it', (code) => {
    const pane = [model.compare.before, ...model.compare.after].find((candidate) => candidate.language.code === code)!;
    expect(pane.lines.map(text)).toEqual(excerpt(printed(code), page.compare.lines, true));
    expect(pane.kind).toBe(code === SOURCE_LANGUAGE ? 'before' : 'after');
  });

  // Each word a language changed is set apart (it reads in its own direction), and nothing else is.
  it.each(page.languages.slice(1).map((code) => [code]))('sets apart in the %s pane exactly the words the language changed', (code) => {
    const pane = model.compare.after.find((candidate) => candidate.language.code === code)!;
    expect(pane.lines.flat().filter((segment) => segment.word).map((segment) => segment.text)).toEqual(changedWords(code, page.compare.lines));
    expect(changedWords(code, page.compare.lines).length).toBeGreaterThan(0);
    expect(model.compare.before.lines.flat().filter((segment) => segment.word)).toEqual([]);
  });

  it('shows one pane for the file as written and one for every other language, in order', () => {
    expect(model.compare.before.language.code).toBe(SOURCE_LANGUAGE);
    expect(model.compare.after.map((pane) => pane.language.code)).toEqual(page.languages.slice(1));
  });

  it('marks the words of its own features, and another feature only where the language changes the word', () => {
    const tokens = model.find.lines.flat().filter(isViewToken);
    const own = new Set(model.features.map((feature) => feature.category));
    expect(tokens.filter((token) => token.own).length).toBeGreaterThan(0);
    for (const token of tokens) {
      expect(token.own, token.words[0].text).toBe(own.has(token.category));
      for (const word of token.words) {
        const changed = word.text !== token.words[0].text;
        expect(word.marked, `${token.words[0].text} in ${word.code}`).toBe(token.own || changed);
      }
    }
    // Native digits: marked where the recording ran the file with them typed, and nowhere else.
    const digits = tokens.filter((token) => token.category === 'dg');
    for (const token of digits) {
      for (const word of token.words) expect(word.marked, `${token.words[0].text} in ${word.code}`).toBe(word.code in NATIVE_DIGITS);
    }
    // In the before and after, a word is marked exactly when it is a word of the page's features.
    const example = buildExample(page.languages);
    const ownWords = (code: string) =>
      example.lines
        .slice(page.compare.lines[0] - 1, page.compare.lines[1])
        .flat()
        .filter(isExampleToken)
        .filter((token) => token.cats.some((category) => own.has(category)))
        .map((token) => token.printed[code]);
    for (const pane of [model.compare.before, ...model.compare.after] as Pane[]) {
      expect(pane.lines.flat().filter((segment) => segment.own).map((segment) => segment.text), pane.language.code).toEqual(ownWords(pane.language.code));
    }
  });

  // Native digits are typed by the author. The caption a screen reader hears says so wherever a
  // language of the page shows them, and never says a plan localizes them.
  it('tells a screen reader that native digits are typed, where the file shows them', () => {
    const digits = model.find.lines.flat().filter(isViewToken).filter((token) => token.category === 'dg');
    const typed = digits.length > 0 && page.languages.some((code) => code in NATIVE_DIGITS);
    expect(model.find.typedDigits).toBe(typed);
    const caption = WORDS.findCaption(model.fileName, model.plan.name, model.find.typedDigits);
    expect(caption.includes("typed in the script's own digits")).toBe(typed);
    expect(caption).toContain(`the words ${model.plan.name} localizes marked`);
    expect(caption).not.toMatch(/localizes it\b/);
  });

  it('lists under each feature the words of the lines on show, in every language, as recorded', () => {
    const example = buildExample(page.languages);
    const shown = example.lines.slice(page.find.lines[0] - 1, page.find.lines[1]).flat().filter(isExampleToken);
    for (const feature of model.features) {
      const expected = [...new Set(shown.filter((token) => token.cats.includes(feature.category)).map((token) => token.printed[SOURCE_LANGUAGE]))];
      expect(feature.terms.map((term) => term.written), feature.title).toEqual(expected);
      expect(feature.terms.length, feature.title).toBeGreaterThan(0);
      for (const term of feature.terms) {
        expect(term.words.map((word) => word.code)).toEqual(page.languages.slice(1));
        for (const word of term.words) {
          // The word that stands in that language's recorded file exactly where this English word stands.
          expect(word.text, `${term.written} in ${word.code}`).toBe(standsFor(word.code, page.find.lines, term.written));
          expect(word.text, `${term.written} in ${word.code}`).not.toBe(term.written);
        }
      }
    }
  });

  it('names the other groups of its plan beside the file, and every other group under the page', () => {
    const others = FEATURE_CATALOG.filter((candidate) => candidate.slug !== page.slug);
    expect(model.more.map((card) => card.name)).toEqual(others.map((candidate) => candidate.name));
    expect(model.also.map((other) => other.name)).toEqual(others.filter((candidate) => planOf(candidate) === model.plan.key).map((candidate) => candidate.name));
    for (const card of model.more) {
      const candidate = others.find((other) => other.name === card.name)!;
      expect(card.href, card.name).toBe(hrefOf(candidate));
      expect(card.label, card.name).toBe(PLAN_GROUPS[planOf(candidate)].column);
      expect(card.numbers, card.name).toBe(numbersOf(candidate));
    }
    // A group marks words in the file only when its one step is live and the file on show has such words.
    for (const other of model.also) {
      const steps = others.find((candidate) => candidate.name === other.name)!.steps.map(stepOf);
      const live = steps.filter((step) => !step.needs || PLAN_STEP_FLAGS[step.needs]);
      if (other.category) {
        expect(live.map((step) => step.category), other.name).toEqual([other.category]);
        expect(VIEWABLE, other.name).toContain(other.category);
      }
    }
  });

  if (page.cta.kind === 'command') {
    const cta = page.cta;
    it('ends on a command the recording ran, with all of what it printed', () => {
      const run = RECORDING.languages[cta.terminal.language].localize;
      expect(model.terminal!.command).toBe(run.command);
      expect(model.terminal!.command).toBe(localizeCommand(cta.terminal.language));
      expect(model.terminal!.lines.map(text).join('\n')).toBe(run.output);
      expect(run.exit).toBe(0);
      // The words it sets apart are exactly the ones the command changed, in the order they stand, and no other.
      const marked = model.terminal!.lines.flat().filter((segment) => segment.word).map((segment) => segment.text);
      expect(marked).toEqual(changedWords(cta.terminal.language, WHOLE_FILE));
      expect(marked.length).toBeGreaterThan(0);
      expect(page.languages).toContain(cta.terminal.language);
    });
  }

  it('points only at its own sections, the built site and the links in src/lib/links.ts', () => {
    const template = readFileSync(join(root, 'src', 'components', 'feature', 'FeaturePage.astro'), 'utf-8');
    const links = strings(page).filter(([path]) => path.endsWith('.href'));
    expect(links.length).toBeGreaterThan(2);
    for (const [path, href] of links) {
      if (href.startsWith('#')) expect(template, `${path}: ${href}`).toContain(`id="${href.slice(1)}"`);
      else if (href.startsWith('/')) expect(href, path).toMatch(/^\/[a-z-]+(?:\/[a-z-]+)*(?:#[a-z-]+)?$/);
      else expect(Object.values(LINKS).some((link) => href === link || href.startsWith(`${link}?`)), `${path}: ${href} is in LINKS`).toBe(true);
    }
  });

  // The site says "localization". "translate" is the CLI's own command and
  // appears only where the page shows that command.
  it.each(strings(page).filter(([path]) => !path.endsWith('.href')))('%s follows the copy rules', (path, value) => {
    expect(value, 'no em dash or en dash').not.toMatch(/[\u2014\u2013]/);
    expect(value, 'no exclamation mark').not.toContain('!');
    expect(value, 'localization, never translation').not.toMatch(/translat/i);
    expect(value).not.toMatch(/\b(?:plainly|deliberately|seamless|robust|unlock|effortless)/i);
    // Sentence case, as the plan steps' heading on /pricing: not every word starts with a capital.
    if (/heading$/.test(path) && value.includes(' ')) expect(value.split(' ').slice(1).some((word) => /^[a-z]/.test(word)), 'a heading is in sentence case').toBe(true);
  });

  it('writes its headline as one sentence in sentence case, a line to each entry', () => {
    const sentence = page.headline.join(' ');
    expect(page.headline.length).toBeGreaterThan(0);
    for (const line of page.headline) expect(line.trim(), 'a line has words and no space at its ends').toBe(line);
    for (const line of page.headline) expect(line).not.toBe('');
    expect(sentence).toMatch(/^[A-Z]/);
    expect(sentence.split(' ').slice(1).some((word) => /^[a-z]/.test(word)), 'not every word starts with a capital').toBe(true);
  });
});

// The words every feature page shares are held to the same rules as a page's own. A function is
// called with plain stand-ins, so what it adds round them is read too.
describe('the words every feature page shares', () => {
  const shared = Object.entries(WORDS).flatMap(([key, value]): [string, string][] => {
    if (typeof value === 'string') return [[key, value]];
    const fn = value as (...parts: (string | boolean)[]) => string;
    return [true, false].map((flag, at): [string, string] => [`${key} (${at})`, fn(...Array.from({ length: fn.length }, (_, i) => (i === fn.length - 1 && key === 'findCaption' ? flag : 'x')))]);
  });

  it('reads every one of them', () => {
    expect(shared.length).toBeGreaterThanOrEqual(Object.keys(WORDS).length);
    expect([...strings(OVERVIEW)].length).toBeGreaterThan(1);
  });

  it.each([...shared, ...strings(OVERVIEW).filter(([path]) => path !== 'href')])('%s follows the copy rules', (_key, value) => {
    expect(value.trim()).not.toBe('');
    expect(value, 'no em dash or en dash').not.toMatch(/[\u2014\u2013]/);
    expect(value, 'no exclamation mark').not.toContain('!');
    expect(value, 'localization, never translation').not.toMatch(/translat/i);
    expect(value).not.toMatch(/\b(?:plainly|deliberately|seamless|robust|unlock|effortless)/i);
  });
});

describe('the recording of the example file', () => {
  const languages = RECORDING.languages;

  it('was made from the pinned CLI by the recording script, with the plan steps recording', () => {
    expect(RECORDING.recorded.cli).toBe(`legesher ${VERSION}`);
    expect(RECORDING.recorded.script).toBe('scripts/record-feature-example.mjs');
    expect(existsSync(join(root, RECORDING.recorded.script))).toBe(true);
    expect(readFileSync(join(root, 'package.json'), 'utf-8')).toContain(`"record:features": "node ${RECORDING.recorded.script}"`);
    // The hero plays the plan steps' recording beside these words: both come from one CLI.
    expect(RECORDING.recorded.cli).toBe(planStepsRecording.recorded.cli);
  });

  // Two recorders, one CLI: the plan steps' recorder cannot be imported (importing it records), so its pin is read.
  it('pins the same CLI version in both recording scripts', () => {
    const planSteps = readFileSync(join(root, 'scripts', 'record-plan-steps.mjs'), 'utf-8').match(/^export const VERSION = '([^']+)';$/m)?.[1];
    expect(planSteps, 'scripts/record-plan-steps.mjs exports VERSION').toBeDefined();
    expect(VERSION).toBe(planSteps);
    expect(readFileSync(join(root, 'scripts', 'record-feature-example.mjs'), 'utf-8')).toMatch(/import \{[^}]*\bVERSION\b[^}]*\} from '\.\.\/src\/lib\/features\/example-recording\.mjs';/);
  });

  it('holds the languages the recorder is asked for, and no other', () => {
    expect(Object.keys(languages)).toEqual(RECORDED_LANGUAGES);
    for (const code of RECORDED_LANGUAGES) expect(PACK_LANGUAGES.map((language) => language.code), code).toContain(code);
    expect(Object.keys(languages).filter((code) => languages[code].digits)).toEqual(Object.keys(NATIVE_DIGITS));
  });

  it.each(RECORDED_LANGUAGES.map((code: string) => [code]))('%s: the command, run on the file as written, printed the file with only its pack words changed', (code) => {
    const { localize } = languages[code];
    expect(localize.command).toBe(localizeCommand(code));
    expect(localize.exit).toBe(0);
    expect(localize.file).toBe(fileText());
    expect(localize.file).toBe(planStepsRecording.runs.english.file);
    // Every pack word changed, and nothing else did: the aligner throws on any other difference.
    const words = (packWords(`${localize.output}\n`) as (string | undefined)[][]).flat().filter((word): word is string => word !== undefined);
    const tokens = (LINES as unknown[][]).flat().filter((segment): segment is { en: string; cats: string[] } => typeof segment === 'object' && segment !== null && 'cats' in segment);
    const inPacks = tokens.filter((token) => token.cats.some((category) => PACK_CATEGORIES.includes(category)));
    expect(words.length).toBe(inPacks.length);
    expect(words.filter((word, i) => word === inPacks[i].en), 'a pack word left in English').toEqual([]);
    expect(localizedFile(`${localize.output}\n`, code)).toBe(`${localize.output}\n`);
  });

  it('shows no trace of the throwaway folder it was recorded in', () => {
    for (const [code, language] of Object.entries(languages)) {
      for (const run of [language.localize, language.digits]) {
        if (run) expect(run.output, `${code}: ${run.command}`).not.toMatch(/legesher-record-|\/var\/folders\/|\/tmp\//);
      }
    }
  });

  // Where the plan steps hold the same language, the two recordings agree, so
  // the hero and the rest of the page never show two words for one thing.
  it('agrees with the plan steps recording in Hindi and in Spanish', () => {
    expect(`${languages.hi.localize.output}\n`).toBe(planStepsRecording.runs.localizeHindi.written);
    expect(`${languages.es.localize.output}\n`).toBe(planStepsRecording.runs.localizeSpanish.written);
  });

  it.each(Object.keys(NATIVE_DIGITS).map((code) => [code]))('%s: the file with its numbers typed in native digits runs, with the output of the file as written', (code) => {
    const { localize, digits } = languages[code];
    expect(digits!.command).toBe(runCommand(code));
    expect(digits!.exit).toBe(0);
    expect(digits!.output).toBe(planStepsRecording.runs.english.output);
    expect(digits!.file).toBe(localizedFile(`${localize.output}\n`, code, { digits: true }));
    // Every number is typed in the script's digits, and none is left in ASCII.
    const numbers = (LINES as unknown[][]).flat().filter((segment): segment is { en: string; cats: string[] } => typeof segment === 'object' && segment !== null && 'cats' in segment && (segment as { cats: string[] }).cats.includes('dg'));
    expect(numbers.length).toBeGreaterThan(0);
    for (const number of numbers) {
      expect(typedDigits(number.en, code), number.en).not.toBe(number.en);
      expect(digits!.file).toContain(typedDigits(number.en, code));
    }
    expect(digits!.file.replace(/"[^"\n]*"/g, '')).not.toMatch(/[0-9]/);
  });

  it('types Hindi numbers in Devanagari digits and Arabic numbers in Arabic-Indic digits, as the plan steps do', () => {
    expect(typedDigits('40', 'hi')).toBe('४०');
    expect(typedDigits('0.18', 'hi')).toBe('०.१८');
    expect(typedDigits('60', 'ar')).toBe('٦٠');
    expect(typedDigits('0.18', 'ar')).toBe('٠.١٨');
    // A language with no digits of its own in the recording keeps them as written.
    expect(typedDigits('40', 'am')).toBe('40');
    expect(typedDigits('40', 'es')).toBe('40');
    const hindi = (LINES as unknown[][]).flat().filter((segment): segment is { en: string; hi: string; cats: string[] } => typeof segment === 'object' && segment !== null && 'cats' in segment && (segment as { cats: string[] }).cats.includes('dg'));
    for (const number of hindi) expect(typedDigits(number.en, 'hi'), number.en).toBe(number.hi);
  });

  it.each(SCRIPT_SAMPLES)('holds $what exactly ($word)', ({ code, word }) => {
    // A whole word of the file the CLI printed, code point for code point.
    expect(printedFile(code).split(/[\s()[\]:,.@="'<>*+#]+/), code).toContain(word);
  });

  it('holds each script it claims: Devanagari, Arabic with its marks, Ethiopic', () => {
    expect(printedFile('hi')).toMatch(DEVANAGARI);
    expect(printedFile('hi').normalize('NFD')).toMatch(/\u093C/);
    expect(printedFile('ar')).toMatch(ARABIC);
    // Vocalised Arabic: the fatha and the sukun of the pack's word for print.
    expect(printedFile('ar')).toMatch(/\u0637\u064E\u0628\u0652\u0639/);
    expect(printedFile('am')).toMatch(ETHIOPIC);
    expect(languages.ar.digits!.file).toMatch(/[\u0660-\u0669]/);
    expect(languages.hi.digits!.file).toMatch(/[\u0966-\u096F]/);
  });

  it('refuses output that changes anything but a pack word', () => {
    const good = `${languages.ar.localize.output}\n`;
    expect(() => packWords(good)).not.toThrow();
    expect(() => packWords(good.replace('Invoice', 'فاتورة'))).toThrow(/line 3/);
    expect(() => packWords(good.replace('# add tax to the base amount', '# أضف الضريبة'))).toThrow(/line 8/);
    expect(() => packWords(good.replace(/\n[^\n]*\n$/, '\n'))).toThrow(/printed 16 lines/);
    expect(() => printedFile('fr')).toThrow(/not recorded/);
    expect(() => buildExample(['hi', 'en'])).toThrow(/first language/);
  });
});

describe('FeaturePage.astro', () => {
  const source = readFileSync(join(root, 'src', 'components', 'feature', 'FeaturePage.astro'), 'utf-8');
  const template = source.slice(source.indexOf('---', 3), source.indexOf('<style>'));
  const styles = source.slice(source.indexOf('<style>'));
  const planSteps = readFileSync(join(root, 'src', 'components', 'PlanSteps.astro'), 'utf-8');

  it('loads its script as a file and carries no inline style or handler', () => {
    expect(template).toMatch(/<script src="\/scripts\/feature-page\.js" is:inline><\/script>/);
    expect(template.match(/<script\b/g)?.length).toBe(1);
    expect(template).not.toMatch(/\sstyle=/);
    // An attribute that starts with "on" is a handler; the plan steps' `only` is not one.
    expect(template).not.toMatch(/\son(?!ly=)[a-z]+=/);
    expect(existsSync(join(root, 'public', 'scripts', 'feature-page.js'))).toBe(true);
  });

  it('mounts the plan steps component itself, with the steps of the page and no switches', () => {
    const mounts = [...template.matchAll(/<PlanSteps\b[^>]*>/g)].map(([tag]) => tag);
    expect(mounts).toEqual(['<PlanSteps only={model.only} />']);
    expect(source).toContain("import PlanSteps from '@/components/PlanSteps.astro';");
  });

  // The hero places the plan steps' parts by these names. If the component
  // renames one, the hero would fall back to the component's own layout
  // without a word; this fails instead.
  it.each(['data-plan-steps', 'data-steps-bar', 'data-steps-list', 'data-steps-editor', 'data-steps-group'])('places the plan steps by %s, which the component still carries', (name) => {
    expect(styles).toContain(`:global([${name}])`);
    expect(planSteps).toMatch(new RegExp(`\\s${name}[\\s=>]`));
  });

  // The stylesheet without its comments, and its one block for pointers that can rest on things.
  const css = styles.replace(/\/\*[\s\S]*?\*\//g, '');
  /** The body of the first block that opens with `at`, brace for brace, and the stylesheet without that block. */
  const block = (at: string) => {
    const start = css.indexOf(`${at} {`);
    if (start < 0) return { inside: '', outside: css };
    let depth = 0;
    let end = css.indexOf('{', start);
    const open = end;
    do {
      if (css[end] === '{') depth += 1;
      if (css[end] === '}') depth -= 1;
      end += 1;
    } while (depth > 0 && end < css.length);
    return { inside: css.slice(open + 1, end - 1), outside: css.slice(0, start) + css.slice(end) };
  };
  const pointer = block('@media (hover: hover)');
  const touch = block('@media not all and (hover: hover)');
  /** Every rule as its selectors, split at the commas that are not inside brackets. */
  const rules = [...css.matchAll(/([^{}@]+)\{[^{}]*\}/g)].map(([, selectors]) => {
    const parts: string[] = [];
    let depth = 0;
    let current = '';
    for (const char of selectors.trim()) {
      if (char === '(' || char === '[') depth += 1;
      if (char === ')' || char === ']') depth -= 1;
      if (char === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
      } else current += char;
    }
    return [...parts, current.trim()].filter(Boolean);
  });

  // On a touch screen :hover stays on the last thing tapped. A :hover that marked a feature there
  // would keep a held feature marked after the second tap let go of it.
  it('asks about :hover only where a pointer can rest on things', () => {
    expect(css.match(/@media \(hover: hover\) \{/g)?.length, 'one block for such pointers').toBe(1);
    expect(pointer.inside).toMatch(/\[data-feature[^\]]*\]:hover/);
    expect(pointer.outside.match(/[^{};]*:hover[^{]*/g) ?? [], 'a :hover outside @media (hover: hover)').toEqual([]);
    // The classes of the template name no hover on a feature either: Tailwind's hover: is not gated.
    for (const [, classes] of template.matchAll(/const entry =\s*'([^']*)'/g)) expect(classes).not.toMatch(/hover:/);
  });

  // At rest the page's own words are solid. With :hover out of reach on a touch screen, the rule
  // is written once for each kind of pointer; a page with only one would show no solid word on the other.
  it('shows the page\'s own words solid at rest, for a pointer that can rest and for one that cannot', () => {
    const atRest = (arms: string) => `[data-feature-find]:not(:has([data-feature]:is(${arms}))) .fp-t[data-own] > [data-m]`;
    expect(touch.inside).toContain(atRest(":focus-visible, [aria-pressed='true']"));
    expect(pointer.inside).toContain(atRest(":hover, :focus-visible, [aria-pressed='true']"));
    expect(touch.inside).not.toMatch(/:hover/);
  });

  // A category with no rule would leave its words tinted when its feature is focused, held or pointed at.
  it.each([...new Set(STEPS.map((step) => step.category).filter(Boolean))])('%s: has the rules that mark the words of a feature focused or held, and of one pointed at', (category) => {
    expect(pointer.outside).toContain(`[data-feature-find]:has([data-feature='${category}']:is(:focus-visible, [aria-pressed='true'])) .fp-t[data-f='${category}'] > [data-m]`);
    expect(pointer.inside).toContain(`[data-feature-find]:has([data-feature='${category}']:hover) .fp-t[data-f='${category}'] > [data-m]`);
  });

  // A browser that does not know :has() drops the whole rule a :has() selector is listed in.
  // A selector that needs no :has() must not be lost with it.
  it('never lists a selector that needs :has() with one that does not', () => {
    expect(rules.length).toBeGreaterThan(20);
    expect(rules.some((selectors) => selectors.some((selector) => selector.includes(':has(')))).toBe(true);
    const mixed = rules.filter((selectors) => selectors.some((selector) => selector.includes(':has(')) && selectors.some((selector) => !selector.includes(':has(')));
    expect(mixed.map((selectors) => selectors.join(', '))).toEqual([]);
    // The colours that must survive: the after panes' words and the numbers on the cards.
    for (const name of ['.fp-now', '.fp-sw-solid']) expect(rules.filter((selectors) => selectors.includes(name)).length, name).toBeGreaterThan(0);
  });

  it.each(PLAN_ORDER.map((plan) => [plan]))('%s: has its colour', (plan) => {
    expect(styles).toMatch(new RegExp(`\\.fp-plan\\[data-plan='${plan}'\\] \\{\\s*--fp-plan: var\\(--brand-[a-z-]+\\);`));
  });

  it('stops every transition for a visitor who asks for reduced motion, and starts no animation', () => {
    const transitions = [...styles.matchAll(/(?:^|\})\s*([^{}]+)\{[^}]*transition:/g)].flatMap(([, selectors]) => [...selectors.matchAll(/\.(fp-[a-z-]+)(?:\s*>\s*\[data-m\])?\s*(?:,|$)/g)].map(([, name]) => name));
    const reduced = styles.slice(styles.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(transitions.length).toBeGreaterThan(3);
    const rule = reduced.match(/\{\s*([^{}]*)\{\s*transition: none;\s*\}/)?.[1] ?? '';
    for (const name of new Set(transitions)) expect(rule, name).toContain(`.${name}`);
    expect(styles).not.toMatch(/animation|@keyframes/);
    for (const classes of template.match(/transition-[a-z]+ [^'"`]*/g) ?? []) expect(classes, 'a Tailwind transition is switched off under reduced motion').toContain('motion-reduce:transition-none');
  });

  it('reads code left to right, in boxes that scroll sideways and can be reached from the keyboard', () => {
    const scrollers = [...template.matchAll(/<div class="fp-mono fp-code[^>]*>/g)].map(([tag]) => tag);
    expect(scrollers.length).toBe(3);
    for (const tag of scrollers) {
      expect(tag).toContain('dir="ltr"');
      // A box that scrolls sideways can be reached and scrolled from the keyboard.
      expect(tag).toContain('overflow-x-auto');
      expect(tag).toContain('tabindex="0"');
      expect(tag).toMatch(/aria-label=/);
    }
  });
});

// The script, run against a stand-in page: the language it shows, the option
// it presses, and the feature a tap holds.
describe('feature-page.js', () => {
  const source = readFileSync(join(root, 'public', 'scripts', 'feature-page.js'), 'utf-8');

  const element = (initial: Record<string, string> = {}) => {
    const attrs = new Map(Object.entries(initial));
    const listeners: Record<string, (() => void)[]> = {};
    return {
      hasAttribute: (name: string) => attrs.has(name),
      getAttribute: (name: string) => attrs.get(name) ?? null,
      setAttribute: (name: string, value: string) => void attrs.set(name, value),
      removeAttribute: (name: string) => void attrs.delete(name),
      addEventListener: (type: string, fn: () => void) => void (listeners[type] ??= []).push(fn),
      click: () => (listeners.click ?? []).forEach((fn) => fn()),
      /** What a browser does when the pointer comes to rest on the element, or focus moves to it. */
      fire: (type: 'mouseenter' | 'focus') => (listeners[type] ?? []).forEach((fn) => fn()),
    };
  };

  const stand = (page: FeaturePage) => {
    const model = buildFeaturePage(page);
    const codes = model.languages.map((language) => language.code);
    const options = codes.map((code) => element({ 'data-lang-option': code, 'aria-pressed': code === model.shown.code ? 'true' : 'false' }));
    // Three words in every language, built as the page builds them: all but the opening language hidden.
    const words = [0, 1, 2].flatMap(() => codes.map((code) => element({ 'data-l': code, ...(code === model.shown.code ? {} : { hidden: '' }) })));
    const features = model.features.map((feature) => element({ 'data-feature': feature.category }));
    // A feature group with a page of its own is a link in the list: it marks its words and cannot be held.
    const link = element({ 'data-feature': 'dg', href: '/features/native-digits' });
    const bar = element();
    const rootElement = {
      ...element({ 'data-lang': model.shown.code }),
      querySelector: (selector: string) => (selector === '[data-lang-switch]' ? bar : null),
      querySelectorAll: (selector: string) => ({ '[data-lang-option]': options, '[data-l]': words, 'button[data-feature]': features, '[data-feature]': [...features, link] })[selector] ?? [],
    };
    const timers: unknown[] = [];
    const window = { setTimeout: (fn: unknown) => timers.push(fn), setInterval: (fn: unknown) => timers.push(fn), requestAnimationFrame: (fn: unknown) => timers.push(fn) };
    const run = () => runInNewContext(source, { window, ...window, document: { querySelectorAll: (selector: string) => (selector === '[data-feature-find]' ? [rootElement] : []) } });
    run();
    const visible = () => [...new Set(words.filter((word) => !word.hasAttribute('hidden')).map((word) => word.getAttribute('data-l')))];
    const pressed = () => options.filter((option) => option.getAttribute('aria-pressed') === 'true').map((option) => option.getAttribute('data-lang-option'));
    const held = () => features.map((feature) => feature.getAttribute('aria-pressed'));
    return { model, codes, options, words, features, link, bar, root: rootElement, timers, run, visible, pressed, held };
  };

  describe.each(pages)('%s', (_slug, page) => {
    it('leaves the opening language on show, and brings the switch into sight', () => {
      const dom = stand(page);
      expect(dom.visible()).toEqual([dom.model.shown.code]);
      expect(dom.pressed()).toEqual([dom.model.shown.code]);
      expect(dom.bar.hasAttribute('data-ready')).toBe(true);
      expect(dom.root.hasAttribute('data-ready')).toBe(true);
    });

    it.each(page.languages.map((code) => [code]))('shows %s alone when it is picked, and presses its option alone', (code) => {
      const dom = stand(page);
      dom.options[dom.codes.indexOf(code)].click();
      expect(dom.visible()).toEqual([code]);
      expect(dom.words.filter((word) => word.getAttribute('data-l') !== code).every((word) => word.hasAttribute('hidden'))).toBe(true);
      expect(dom.pressed()).toEqual([code]);
      expect(dom.root.getAttribute('data-lang')).toBe(code);
    });

    it('holds a tapped feature, one at a time, and lets go on a second tap', () => {
      const dom = stand(page);
      const held = dom.held;
      expect(held()).toEqual(dom.features.map(() => 'false'));
      dom.features[0].click();
      expect(held()).toEqual(dom.features.map((_, i) => (i === 0 ? 'true' : 'false')));
      dom.features[dom.features.length - 1].click();
      expect(held()).toEqual(dom.features.map((_, i) => (i === dom.features.length - 1 ? 'true' : 'false')));
      dom.features[dom.features.length - 1].click();
      expect(held()).toEqual(dom.features.map(() => 'false'));
    });

    // One feature is marked at a time: a held feature is let go when the pointer comes to rest on
    // another, or focus moves to another, and kept when either comes back to itself.
    it.each([['mouseenter'], ['focus']] as const)('lets go of a held feature on %s of another, and keeps it on its own', (type) => {
      const dom = stand(page);
      const none = dom.features.map(() => 'false');
      const first = dom.features.map((_, i) => (i === 0 ? 'true' : 'false'));
      dom.features[0].click();
      dom.features[0].fire(type);
      expect(dom.held()).toEqual(first);
      dom.features[dom.features.length - 1].fire(type);
      expect(dom.held()).toEqual(none);
      // A link in the list marks its words too, so it lets go of a held feature the same way.
      dom.features[0].click();
      expect(dom.held()).toEqual(first);
      dom.link.fire(type);
      expect(dom.held()).toEqual(none);
      expect(dom.link.hasAttribute('aria-pressed'), 'a link is never held').toBe(false);
    });

    it('starts no timer', () => {
      const dom = stand(page);
      dom.options[0].click();
      dom.features[0].click();
      expect(dom.timers).toEqual([]);
      expect(source).not.toMatch(/setTimeout|setInterval|requestAnimationFrame|fetch\(|XMLHttpRequest/);
    });

    // Loaded twice, the script must not wire the page twice: two listeners on a feature would
    // hold it and let go of it in one tap.
    it('wires the page once, however often it runs', () => {
      const dom = stand(page);
      // A second run: with two listeners, this tap would hold the feature and let go of it at once.
      dom.run();
      dom.features[0].click();
      expect(dom.held()).toEqual(dom.features.map((_, i) => (i === 0 ? 'true' : 'false')));
      // A third: with three, the tap that lets go would hold it again.
      dom.run();
      dom.features[0].click();
      expect(dom.held()).toEqual(dom.features.map(() => 'false'));
      dom.options[1].click();
      expect(dom.pressed()).toEqual([dom.codes[1]]);
      expect(dom.visible()).toEqual([dom.codes[1]]);
    });
  });
});

// The built pages. CI builds before it tests; locally run `npm run build` first.
const builtPath = (page: FeaturePage) => [`features/${page.slug}/index.html`, `features/${page.slug}.html`].map((path) => join(output, path)).find(existsSync);
const haveBuild = FEATURE_PAGES.every((page) => builtPath(page));
const builtSuite = haveBuild || process.env.CI ? describe : describe.skip;

/**
 * Replaces every match, repeating until nothing changes, as html-text.ts does,
 * so taking one match out cannot join its neighbours into a new one. The
 * input is this site's own build output.
 */
const swapAll = (html: string, pattern: RegExp, replacement = '') => {
  let previous: string;
  do {
    previous = html;
    html = html.replace(pattern, replacement);
  } while (html !== previous);
  return html;
};
/** A <bdi> and the one word in it, whole. */
const ISOLATE = /<bdi\b[^>]*>[^<]*<\/bdi>/g;

const decode = (value: string) =>
  value
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

builtSuite('each built feature page (needs npm run build)', () => {
  describe.each(pages)('%s', (_slug, page) => {
    const model: FeatureModel = buildFeaturePage(page);
    // Read only when the page was built: a skipped suite still collects. In CI
    // a missing page reads as empty, and the first check below fails by name.
    const path = builtPath(page);
    const html = path ? stripHtmlComments(readFileSync(path, 'utf-8')) : '';
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    // The plan steps' own markup runs from its root to its script; plan-steps.test.ts guards what is in it.
    const mountStart = main.search(/<div\b[^>]*data-plan-steps/);
    const mountEnd = main.indexOf('/scripts/plan-steps.js');
    const mount = main.slice(mountStart, mountEnd);
    const own = main.slice(0, mountStart) + main.slice(mountEnd);
    const figures = [...own.matchAll(/<figure\b([^>]*)>([\s\S]*?)<\/figure>/g)].map(([, attributes, inner]) => ({ kind: attributes.match(/data-code-view="([a-z]+)"/)?.[1] ?? '', pane: attributes.match(/data-pane="([a-z]+)"/)?.[1], inner }));
    const linesIn = (inner: string) => [...inner.matchAll(/<div\b[^>]*data-line[^>]*>([\s\S]*?)<\/div>/g)].map(([, line]) => line);
    /** A line as a visitor reads it with one language on show. */
    // The words of the other languages are taken out whole, then the tags.
    const read = (line: string, code?: string) => decode(stripTags(code ? swapAll(line, new RegExp(`<bdi\\b[^>]*data-l="(?!${code}")[a-z]+"[^>]*>[^<]*</bdi>`, 'g')) : line));
    const section = (name: string) => {
      const start = own.search(new RegExp(`<section\\b[^>]*${name}`));
      const end = own.indexOf('</section>', start);
      return start < 0 ? '' : own.slice(start, end);
    };

    it('is built at its address, with one main and its headline', () => {
      expect(path, `features/${page.slug} is built`).toBeDefined();
      expect(main).toContain(`data-feature-page="${page.slug}"`);
      expect(main).toContain(`data-plan="${model.plan.key}"`);
      // One sentence to a screen reader, and one line of the page to each line of the headline.
      const h1 = main.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '';
      expect(decode(stripTags(h1))).toBe(page.headline.join(' '));
      expect([...h1.matchAll(/<span\b[^>]*class="block"[^>]*>([^<]*)<\/span>/g)].map(([, line]) => decode(line))).toEqual([...page.headline]);
      expect(html.match(/<h1\b/g)?.length).toBe(1);
      expect(decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '')).toBe(page.meta.title);
    });

    it('carries no inline style or handler, and loads its script as a file after the content', () => {
      expect(main).not.toMatch(/\sstyle="/);
      expect(main).not.toMatch(/\son[a-z]+="/);
      const after = html.slice(html.indexOf('</main>'));
      expect(after).toMatch(/<script src="\/scripts\/feature-page\.js"><\/script>/);
      expect(own.match(/<script\b/g) ?? []).toEqual([]);
    });

    it('mounts the plan steps once, with the steps of the page', () => {
      expect(main.match(/<div\b[^>]*data-plan-steps/g)?.length).toBe(1);
      const buttons = [...mount.matchAll(/<button\b[^>]*data-step-button="([^"]+)"[^>]*>/g)].map(([tag, id]) => ({ id, n: tag.match(/data-n="(\d+)"/)?.[1] }));
      const steps = buildPlanSteps(PLAN_STEP_FLAGS, { only: model.only }).steps;
      expect(buttons).toEqual(steps.map((step) => ({ id: step.id, n: String(step.n) })));
      expect(JSON.parse(decode(mount.match(/data-frames="([^"]*)"/)?.[1] ?? '[]'))).toEqual(buildPlanSteps(PLAN_STEP_FLAGS, { only: model.only }).frames);
    });

    it('names its plan, its group of the feature table and its place among the features', () => {
      const label = decode(stripTags(own.match(/<p\b[^>]*data-plan-label[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '')).replace(/\s+/g, ' ').trim();
      expect(label).toBe(`${model.plan.name} · ${model.group}`);
      const crumbs = [...(own.match(/<nav\b[^>]*data-breadcrumb[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '').matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)];
      expect(crumbs.filter(([, attributes]) => !attributes.includes('aria-hidden')).map(([, , inner]) => decode(stripTags(inner)).trim())).toEqual([OVERVIEW.name, model.entry.name]);
      // The overview is a link only when it has an address.
      expect(/<a\b/.test(crumbs[0][2])).toBe(OVERVIEW.href !== undefined);
      expect(crumbs[crumbs.length - 1][1]).toContain('aria-current="page"');
    });

    // What a visitor with no script sees: the opening language, and no switch that would do nothing.
    it('shows the opening language, and only it, before any script runs', () => {
      const words = [...own.matchAll(/<bdi\b([^>]*)data-l="([a-z]+)"([^>]*)>/g)].map(([, before, code, after]) => ({ code, hidden: /\shidden\b/.test(before + after) }));
      expect(words.length).toBeGreaterThan(model.languages.length * 10);
      expect(words.filter((word) => word.hidden !== (word.code !== model.shown.code))).toEqual([]);
      expect(new Set(words.map((word) => word.code))).toEqual(new Set(model.languages.map((language) => language.code)));
      const find = section('data-feature-find');
      expect(find.match(/<section\b[^>]*>/)![0]).toContain(`data-lang="${model.shown.code}"`);
      expect(find.match(/<div\b[^>]*data-lang-switch[^>]*>/)?.[0] ?? '').toMatch(/class="invisible [^"]*data-\[ready\]:visible/);
    });

    it('offers each language of the page once, by its own name, as a button', () => {
      const find = section('data-feature-find');
      const bar = find.match(/<div\b[^>]*data-lang-switch[^>]*>([\s\S]*?)<\/div>/);
      expect(bar?.[0]).toContain(`aria-label="${WORDS.switchLabel}"`);
      expect(bar?.[0]).toContain('role="group"');
      const options = [...(bar?.[1] ?? '').matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attributes, inner]) => ({
        code: attributes.match(/data-lang-option="([a-z]+)"/)?.[1],
        lang: attributes.match(/\slang="([a-z]+)"/)?.[1],
        pressed: attributes.match(/aria-pressed="(true|false)"/)?.[1],
        type: attributes.match(/type="([a-z]+)"/)?.[1],
        name: decode(inner).trim(),
      }));
      expect(options).toEqual(model.languages.map((language) => ({ code: language.code, lang: language.code, pressed: language.code === model.shown.code ? 'true' : 'false', type: 'button', name: language.native })));
    });

    it.each(page.languages.map((code) => [code]))('holds the file in %s, line for line, as the recording does', (code) => {
      const find = figures.find((figure) => figure.kind === 'find')!;
      expect(linesIn(find.inner).map((line) => read(line, code))).toEqual(excerpt(viewedFile(code), page.find.lines));
      const pane = figures.find((figure) => figure.pane === code)!;
      expect(pane.kind).toBe(code === SOURCE_LANGUAGE ? 'before' : 'after');
      expect(linesIn(pane.inner).map((line) => read(line))).toEqual(excerpt(printed(code), page.compare.lines, true));
      const language = model.languages.find((candidate) => candidate.code === code)!;
      expect(decode(stripTags(pane.inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? ''))).toBe(code === SOURCE_LANGUAGE ? WORDS.before : WORDS.after(language.english));
      expect(decode(stripTags(pane.inner))).toContain(`${FILE_NAME} · ${language.native}`);
    });

    it('marks in the file the words the model marks, feature by feature', () => {
      const find = figures.find((figure) => figure.kind === 'find')!;
      const tokens = [...find.inner.matchAll(/<span\b([^>]*)data-f="([a-z]+)"([^>]*)>((?:<bdi\b[^>]*>[^<]*<\/bdi>)+)<\/span>/g)].map(([, before, category, after, inner]) => ({
        category,
        own: /\sdata-own\b/.test(before + after),
        words: [...inner.matchAll(/<bdi\b([^>]*)>([^<]*)<\/bdi>/g)].map(([, attributes, word]) => ({ code: attributes.match(/data-l="([a-z]+)"/)![1], text: decode(word), marked: /\sdata-m\b/.test(attributes) })),
      }));
      const expected = model.find.lines.flat().filter(isViewToken).map((token) => ({ category: token.category, own: token.own, words: token.words.map((word) => ({ code: word.code, text: word.text, marked: word.marked })) }));
      expect(tokens).toEqual(expected);
    });

    it('lists each feature as a button with its number, its row of the feature table and its words', () => {
      const breakdown = own.slice(own.search(/<div\b[^>]*data-breakdown/), own.search(/<p\b[^>]*data-kept/));
      const buttons = [...breakdown.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attributes, inner]) => ({
        type: attributes.match(/type="([a-z]+)"/)?.[1],
        category: attributes.match(/data-feature="([a-z]+)"/)?.[1],
        own: /\sdata-own\b/.test(attributes),
        n: decode(stripTags(inner.match(/<span class="fp-sw"[^>]*>([^<]*)<\/span>/)?.[1] ?? '')),
        title: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')),
        terms: [...inner.matchAll(/data-term="([^"]*)"/g)].map(([, term]) => decode(term)),
      }));
      const lit = model.also.filter((other) => other.category && !other.href);
      expect(buttons).toEqual([
        ...model.features.map((feature) => ({ type: 'button', category: feature.category, own: true, n: String(feature.n), title: feature.title, terms: feature.terms.map((term) => term.written) })),
        ...lit.map((other) => ({ type: 'button', category: other.category, own: false, n: other.numbers, title: other.name, terms: [] })),
      ]);
      // Under each feature, every English word sits beside the word that stands in its place in each
      // language's recorded file: a list shifted by one word would still name recorded words.
      const pairs = [...breakdown.matchAll(/<span\b[^>]*data-term="([^"]*)"[^>]*>((?:<bdi\b[^>]*>[^<]*<\/bdi>)*)<\/span>\s*<span\b[^>]*>([^<]*)<\/span>/g)].map(([, term, inner, beside]) => ({
        term: decode(term),
        beside: decode(beside),
        words: [...inner.matchAll(/<bdi\b[^>]*data-l="([a-z]+)"[^>]*>([^<]*)<\/bdi>/g)].map(([, code, word]) => [code, decode(word)]),
      }));
      expect(pairs.length).toBe(model.features.reduce((sum, feature) => sum + feature.terms.length, 0));
      expect(pairs).toEqual(pairs.map(({ term }) => ({ term, beside: term, words: page.languages.slice(1).map((code) => [code, standsFor(code, page.find.lines, term)]) })));
      // The plan's other groups: a link only where the page exists.
      const also = [...breakdown.matchAll(/<(a|button|div)\b([^>]*)data-also[^>]*>([\s\S]*?)<\/\1>/g)].map(([, tag, attributes, inner]) => ({ tag, href: attributes.match(/href="([^"]*)"/)?.[1], name: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')) }));
      expect(also).toEqual(model.also.map((other) => ({ tag: other.href ? 'a' : other.category ? 'button' : 'div', href: other.href, name: other.name })));
      expect(decode(stripTags(own.match(/<p\b[^>]*data-kept[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ''))).toBe(page.find.kept);
    });

    it('gives every code view a caption, hides none from a screen reader, and reads each left to right', () => {
      expect(figures.map((figure) => figure.kind)).toEqual(['find', 'before', ...model.compare.after.map(() => 'after'), ...(model.terminal ? ['terminal'] : [])]);
      for (const figure of figures) {
        expect(decode(stripTags(figure.inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '')).trim().length, figure.kind).toBeGreaterThan(5);
        expect(figure.inner, figure.kind).not.toContain('aria-hidden="true" data-code');
        const scroller = figure.inner.match(/<div\b[^>]*data-code[^>]*>/)?.[0] ?? '';
        expect(scroller, figure.kind).toContain('dir="ltr"');
        expect(scroller, figure.kind).not.toContain('aria-hidden');
        expect(scroller, figure.kind).toContain('tabindex="0"');
      }
      expect(decode(stripTags(figures[0].inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)![1]))).toBe(WORDS.findCaption(model.fileName, model.plan.name, model.find.typedDigits));
    });

    // Code reads left to right. A right-to-left word outside an isolate would
    // pull the punctuation beside it to its other side.
    it('keeps every right-to-left word in the code inside its own isolate', () => {
      const code = figures.map((figure) => figure.inner.slice(figure.inner.search(/<div\b[^>]*data-code/))).join('');
      expect(code).toMatch(RTL);
      const outside = swapAll(code, ISOLATE);
      expect(outside.match(RTL), 'right-to-left text outside a <bdi>').toBeNull();
      // One word to an isolate: two words in one would swap places.
      const isolates = [...code.matchAll(/<bdi\b[^>]*>([^<]*)<\/bdi>/g)].map(([, word]) => decode(word));
      expect(isolates.filter((word) => /\s/.test(word))).toEqual([]);
      // The list beside the file sets each localized word apart too.
      const terms = swapAll(own.slice(own.search(/<div\b[^>]*data-breakdown/), own.search(/<p\b[^>]*data-kept/)), ISOLATE);
      expect(terms.match(RTL)).toBeNull();
    });

    // In the after panes and the terminal, the words in isolates are exactly the words the language
    // changed, in the order they stand in the recorded file.
    it.each(page.languages.slice(1).map((code) => [code]))('sets apart in %s exactly the words the language changed', (code) => {
      const isolated = (inner: string) => [...inner.slice(inner.search(/<div\b[^>]*data-code/)).matchAll(/<bdi\b[^>]*>([^<]*)<\/bdi>/g)].map(([, word]) => decode(word));
      expect(isolated(figures.find((figure) => figure.pane === code)!.inner)).toEqual(changedWords(code, page.compare.lines));
      if (model.terminal?.language.code === code) expect(isolated(figures.find((figure) => figure.kind === 'terminal')!.inner)).toEqual(changedWords(code, WHOLE_FILE));
    });

    it.each(SCRIPT_SAMPLES.filter((sample) => page.languages.includes(sample.code)))('carries $what unchanged ($word)', ({ code, word }) => {
      // On the page wherever the recording holds it in the lines on show.
      const shown = [...excerpt(viewedFile(code), page.find.lines), ...(model.terminal?.language.code === code ? linesOf(printed(code)) : [])].join('\n');
      expect(shown, `${word} is in the lines the page shows`).toContain(word);
      expect(decode(own)).toContain(`>${word}</bdi>`);
    });

    // Nothing in another script reaches the page from anywhere but the
    // recording: every run of letters outside ASCII is a run the CLI printed,
    // a number an author types in native digits, or a language's own name.
    //
    // This covers everything outside the plan steps mount, and only that. The
    // mount is the plan steps component's own markup, held by
    // plan-steps.test.ts; the ledger after this test says what it still carries.
    const runs = (value: string) => value.match(/[^\x00-\x7F]+/g) ?? [];
    const recordedRuns = new Set([
      ...Object.values(RECORDING.languages).flatMap((language) => [...runs(language.localize.output), ...runs(language.digits?.file ?? '')]),
      ...PACK_LANGUAGES.flatMap((language) => runs(language.native)),
      '\u00B7',
    ]);

    it('holds no word outside ASCII that the recording does not hold, outside the plan steps mount', () => {
      const known = recordedRuns;
      // A word in each language sits tag to tag, so a tag reads as a break between words.
      const found = runs(decode(swapAll(own, /<[^>]*>/g, ' ')));
      expect(found.some((run) => DEVANAGARI.test(run))).toBe(true);
      expect(found.some((run) => ARABIC.test(run))).toBe(page.languages.includes('ar'));
      expect(found.some((run) => ETHIOPIC.test(run))).toBe(page.languages.includes('am'));
      expect([...new Set(found.filter((run) => !known.has(run)))]).toEqual([]);
    });

    // The ledger for the exception. The plan steps component builds the whole
    // example file whatever steps it is mounted with (it leaves a step's words
    // out by switch, not by `only`), so the mount on this page holds the Hindi
    // of steps the page does not show: the names, the comment, the docstring
    // and the organization term written by hand for the Pro and Team steps.
    // Each sits in an element that never shows here, and none is a word of the
    // recording. The component is not this change's to edit. When
    // buildPlanSteps leaves out what `only` leaves out, this passes, the ledger
    // fails, and it becomes a plain test (CORE-3100; see CLAUDE.md).
    it.fails('holds no word outside ASCII that the recording does not hold, inside the plan steps mount (ledger: CORE-3100, plan-steps.ts builds what `only` leaves out)', () => {
      const inMount = runs(decode(swapAll(mount.slice(mount.indexOf('>') + 1), /<[^>]*>/g, ' ')));
      expect([...new Set(inMount.filter((run) => !recordedRuns.has(run)))]).toEqual([]);
    });

    if (page.cta.kind === 'command') {
      it('shows the command and everything it printed, nothing cut off', () => {
        const terminal = figures.find((figure) => figure.kind === 'terminal')!;
        const command = terminal.inner.match(/<div\b[^>]*data-command[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '';
        expect(decode(stripTags(command))).toBe(`$ ${model.terminal!.command}`);
        expect(linesIn(terminal.inner).map((line) => read(line)).join('\n')).toBe(model.terminal!.output);
        const scroller = terminal.inner.match(/<div\b[^>]*data-code[^>]*>/)![0];
        const classes = (scroller.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
        expect(classes.filter((name) => /^(?:[a-z0-9]+:)*(?:h-|max-h-|overflow-y-|overflow-(?:hidden|clip))/.test(name)), 'the terminal grows to hold the whole run').toEqual([]);
        expect(decode(stripTags(terminal.inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)![1]))).toBe(WORDS.terminalCaption(model.terminal!.command, model.fileName, model.terminal!.language.english));
      });
    }

    it('says which plans include the features, as the feature table does', () => {
      const cards = [...section('data-feature-plans').matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)].map(([, attributes, inner]) => ({
        key: attributes.match(/data-plan="([a-z]+)"/)?.[1],
        included: attributes.match(/data-included="(true|false)"/)?.[1] === 'true',
        name: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')),
        says: decode(stripTags(swapAll(inner, /<strong\b[^>]*>[\s\S]*?<\/strong>/g))).trim(),
      }));
      const entry = entryOf(page.slug);
      expect(cards).toEqual(
        PLAN_ORDER.map((key) => {
          const included = plansIncluding(entry).includes(key);
          return { key, included, name: PLAN_GROUPS[key].name, says: included ? WORDS.included : WORDS.notIncluded };
        }),
      );
    });

    it('names every other feature group, and links one only where its page is built', () => {
      const cards = [...section('data-feature-more').matchAll(/<li\b([^>]*)data-more-card[^>]*>([\s\S]*?)<\/li>/g)].map(([, attributes, inner]) => ({
        plan: attributes.match(/data-plan="([a-z]+)"/)?.[1],
        href: inner.match(/<a\b[^>]*href="([^"]*)"/)?.[1],
        name: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')),
        numbers: decode(stripTags(inner.match(/<span class="fp-sw fp-sw-solid"[^>]*>([^<]*)<\/span>/)?.[1] ?? '')),
      }));
      expect(cards).toEqual(model.more.map((card) => ({ plan: card.plan, href: card.href, name: card.name, numbers: card.numbers })));
      for (const card of cards) {
        if (card.href) expect([`${card.href.slice(1)}/index.html`, `${card.href.slice(1)}.html`].some((file) => existsSync(join(output, file))), card.href).toBe(true);
      }
      expect(section('data-feature-more').includes(`>${OVERVIEW.more}`)).toBe(OVERVIEW.href !== undefined);
    });

    // Only true, only live: a link goes to a section of this page, a page the
    // build produced (and a place on it that exists), or an address in LINKS.
    it('links only to places that exist', () => {
      const hrefs = [...own.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map(([, href]) => decode(href));
      expect(hrefs.length).toBeGreaterThan(3);
      const ids = (page: string) => new Set([...page.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));
      for (const href of hrefs) {
        if (href.startsWith('#')) {
          expect(ids(html), href).toContain(href.slice(1));
        } else if (href.startsWith('/')) {
          const [route, fragment] = href.split('#');
          const file = [`${route.slice(1)}/index.html`, `${route.slice(1)}.html`].map((candidate) => join(output, candidate)).find(existsSync);
          expect(file, `${href} is a built page`).toBeDefined();
          if (fragment && file) expect(ids(readFileSync(file, 'utf-8')), href).toContain(fragment);
        } else {
          expect(Object.values(LINKS).some((link) => href === link || href.startsWith(`${link}?`)), `${href} is in LINKS`).toBe(true);
        }
      }
    });

    it('says "localization" in its own words, and "translate" only as the command', () => {
      const prose = decode(stripTags(own)).replace(/\s+/g, ' ');
      const command = model.terminal?.command ?? '';
      const withoutCommand = command ? prose.split(command).join('') : prose;
      expect(withoutCommand).not.toMatch(/translat/i);
      expect(prose).not.toMatch(/[\u2014\u2013]/);
      expect(prose.replace(/"""[^"]*"""/g, '')).not.toContain('!');
    });
  });
});
