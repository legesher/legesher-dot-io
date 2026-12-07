import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { FEATURE_CATALOG, FEATURE_PAGES, OVERVIEW, WORDS, contactSales } from './features';
import { NATIVE_DIGITS, PACK_CATEGORIES, RECORDED_LANGUAGES, VERSION, localizeCommand, localizedFile, packWords, runCommand, typedDigits } from './features/example-recording.mjs';
import { BAND_WORDS, buildDictionaryBand, type Band } from './features/entry-band';
import { HAND_WRITTEN, HAND_WRITTEN_LANGUAGES, RECORDING, SOURCE_LANGUAGE, buildExample, isExampleToken, printedFile, shownWord } from './features/example';
import { LEGESHER_MAP, MAP_WORDS } from './features/legesher-map';
import { buildMapViews } from './features/legesher-map-views';
import { PLAN_ORDER, RECORDED, buildFeaturePage, entryOf, hrefOf, notReleasedOf, isViewToken, numbersOf, planOf, plansIncluding, rowsOf, type FeatureModel, type Pane, type ViewSegment } from './features/model';
import type { FeaturePage } from './features/types';
import { stripHtmlComments, stripTags } from './html-text';
import { LINKS } from './links';
import { COMPARE, PACK_LANGUAGES, PLANS } from './pricing';
import { LANGUAGES, PLAN_GROUPS, PLAN_STEP_FLAGS, STEPS, buildPlanSteps, type Category } from './plan-steps';
import { FILE_NAME, LINES, PACKAGE, fileText, tokenText } from './plan-steps-file.mjs';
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
const printed = (code: string) => (code === SOURCE_LANGUAGE ? fileText() : printedFile(code));

type FileToken = { en: string; hi: string; es: string; reg?: string; cats: Category[] };
/** The tokens of a run of lines of the example file, as src/lib/plan-steps-file.mjs holds them. */
const fileTokens = ([from, to]: readonly [number, number]) =>
  (LINES as unknown[][])
    .slice(from - 1, to)
    .flat()
    .filter((segment): segment is FileToken => typeof segment === 'object' && segment !== null && 'cats' in segment);

/**
 * What a page's views must show, worked out here from the plan steps and the
 * two sources of words, never from the model under test.
 *
 * A page about what the packs localize is held to the recording: the file the
 * CLI printed, and the file it ran with native digits typed. A page that shows
 * your own code (names, comments, docstrings, the organization's term) is held
 * to the example file itself, src/lib/plan-steps-file.mjs, where those words
 * were written by hand: its own `fileText` says how the file reads once a set
 * of categories is localized. The words of the packs in that file are the
 * recording's, which plan-steps.test.ts and the recording guards below hold.
 */
const expectedOf = (page: FeaturePage) => {
  const steps = FEATURE_CATALOG.find((entry) => entry.slug === page.slug)!.steps.map(stepOf);
  const plan = steps[0].plan!;
  const upTo = PLAN_ORDER.slice(0, PLAN_ORDER.indexOf(plan) + 1);
  const isLive = (step: (typeof STEPS)[number]) => !step.needs || PLAN_STEP_FLAGS[step.needs];
  const own = steps.map((step) => step.category).filter((category): category is Category => category !== undefined);
  // What the plans up to the page's localize today, and the page's own words.
  const on = [...new Set([...STEPS.filter((step) => step.plan && upTo.includes(step.plan) && isLive(step) && step.category).map((step) => step.category!), ...own])];
  const packs = PACK_CATEGORIES as string[];
  const byHand = on.some((category) => !packs.includes(category) && category !== 'dg');
  const recordedOnly = own.every((category) => packs.includes(category));
  /** The whole file as the page's views show it in a language. */
  const viewed = (code: string) => (code === SOURCE_LANGUAGE ? fileText() : byHand ? (fileText({ on, view: code }) as string) : (RECORDING.languages[code].digits?.file ?? printedFile(code)));
  /** The whole file as the before and after shows it: what `legesher translate` prints for a page about pack words, the plan's view for the others. */
  const inPanes = (code: string) => (recordedOnly ? printed(code) : viewed(code));
  /** The word of a token of the example file in a language, in the page's views. */
  const wordOf = (token: FileToken, code: string) => (code === SOURCE_LANGUAGE ? token.en : (tokenText(token, { on, view: code }) as string));
  /** The word that stands for a word of the file as written; one word, or the test stops. */
  const standsFor = (code: string, lines: readonly [number, number], word: string) => {
    const found = byHand
      ? [...new Set(fileTokens(lines).filter((token) => token.en === word).map((token) => wordOf(token, code)))]
      : [...new Set(placed(fileText(), viewed(code), lines).filter((pair) => pair.written === word).map((pair) => pair.localized))];
    if (found.length !== 1) throw new Error(`"${word}" stands for ${found.length} words in ${code}: ${found.join(', ')}`);
    return found[0];
  };
  /** The words a language changed in a run of lines of the before and after, in the order they stand. */
  const changedInPanes = (code: string, lines: readonly [number, number]) =>
    byHand
      ? fileTokens(lines).map((token) => [token.en, wordOf(token, code)]).filter(([written, word]) => written !== word).map(([, word]) => word)
      : placed(fileText(), inPanes(code), lines).filter((pair) => pair.written !== pair.localized).map((pair) => pair.localized);
  /**
   * The words the before and after puts in an isolate of their own: each word of the page's
   * features, changed or not (a name may read the same in two languages), and each word the
   * language changed.
   */
  const setApartInPanes = (code: string, lines: readonly [number, number]) =>
    byHand
      ? fileTokens(lines).filter((token) => token.cats.some((category) => own.includes(category)) || wordOf(token, code) !== token.en).map((token) => wordOf(token, code))
      : changedInPanes(code, lines);
  return { steps, plan, own, on, byHand, viewed, inPanes, wordOf, standsFor, changedInPanes, setApartInPanes };
};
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
function placed(writtenFile: string, localizedFile: string, lines: readonly [number, number]) {
  const written = excerpt(writtenFile, lines);
  const localized = excerpt(localizedFile, lines);
  return written.flatMap((line, at) => {
    const from = wordsIn(line);
    const to = wordsIn(localized[at]);
    if (from.length !== to.length) throw new Error(`line ${lines[0] + at} has ${from.length} words as written and ${to.length} localized`);
    return from.map((word, i) => ({ written: word, localized: to[i] }));
  });
}
/** The words `legesher translate` changed in a run of lines of the recording, in the order they stand. */
const changedWords = (code: string, lines: readonly [number, number]) => placed(fileText(), printed(code), lines).filter((pair) => pair.written !== pair.localized).map((pair) => pair.localized);
/** The word that stands in the file the CLI printed where a word of the file as written stands. */
const standsForRecorded = (code: string, lines: readonly [number, number], word: string) => {
  const found = [...new Set(placed(fileText(), printed(code), lines).filter((pair) => pair.written === word).map((pair) => pair.localized))];
  if (found.length !== 1) throw new Error(`"${word}" stands for ${found.length} words in ${code}: ${found.join(', ')}`);
  return found[0];
};
const WHOLE_FILE: readonly [number, number] = [1, (LINES as unknown[]).length];

/**
 * Everything a page drawn as not released would say, with a name for each: its head, its hero,
 * each section, each card, each caption, and the words the template adds in that state. Gathered
 * from the model and the shared words, so a page that ships live can be checked in this state too.
 */
function shownWhenNotReleased(model: FeatureModel): [string, string][] {
  const { page } = model;
  const said: [string, string | undefined][] = [
    ['meta.title', model.meta.title],
    ['meta.description', model.meta.description],
    ['breadcrumb', model.entry.name],
    ['plan', `${model.plan.name} ${model.group}`],
    ['mark', WORDS.notReleased],
    ['headline', page.headline.join(' ')],
    ['lead', model.lead],
    ...model.actions.map((action, at): [string, string] => [`actions.${at}`, action.label]),
    ['hero.caption', model.hero.kind === 'file' ? model.hero.caption : undefined],
    // The file view and the list beside it, on a page that has them.
    ['find.heading', page.find?.heading],
    ['find.lead', page.find?.lead],
    ['find.caption', page.find ? model.find.caption : undefined],
    ['find.kept', page.find?.kept],
    ['switch', page.find ? WORDS.switchLabel : undefined],
    ['on this page', page.find ? WORDS.onThisPage : undefined],
    ...model.features.map((feature): [string, string] => [`feature ${feature.n}`, feature.title]),
    ['also in', page.find && model.also.length ? WORDS.alsoIn(model.plan.name) : undefined],
    ...(page.find ? model.also : []).flatMap((other): [string, string][] => [[`also ${other.name}`, `${other.name} ${other.text}`]]),
    ['byHand', model.byHand],
    ['compare.heading', page.compare?.heading],
    ['compare.lead', page.compare?.lead],
    ['before', page.compare ? WORDS.before : undefined],
    ...(model.compare?.after ?? []).map((pane): [string, string] => [`after ${pane.language.code}`, WORDS.after(pane.language.english)]),
    ['plans.heading', page.plans.heading],
    ['plans.text', model.plansText],
    ['plans.link', page.plans.link.label],
    ...model.plans.filter((plan) => plan.included).map((plan): [string, string] => [`part of ${plan.key}`, WORDS.partOf(plan.name)]),
    ['contact.heading', model.contact?.heading],
    ['contact.text', model.contact?.text],
    ['contact.link', model.contact?.link.label],
    ['contact.subject', model.contact && decodeURIComponent(model.contact.link.href.split('?subject=')[1] ?? '')],
    ['more', model.more.length ? WORDS.more : undefined],
    ...model.more.map((card): [string, string] => [`card ${card.name}`, `${card.label} ${card.name} ${card.text}`]),
  ];
  return said.filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '');
}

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
// Words that say a customer can use a feature. A page that is not released holds none of them.
// A list like this is a floor, not proof: it catches the words it names, and a sentence can still
// claim the same thing in other words. A person reads each not-released page before it ships.
const NOT_RELEASED_CLAIMS = /\b(?:available|now|today|included|ships? with|shipp(?:ed|ing)|comes? with|ready|launch(?:ed|es|ing)?|get(?:ting)? started|sign(?:ing)? up|install(?:s|ed|ing)?)\b/i;
// A command line: a prompt, or a command of the CLI or of a package installer.
const COMMAND_LINE = /(?:^|\s)\$ \S|\blegesher [a-z]+\b(?! Language| Map| CLI)|\bpip install\b|\buv (?:pip|tool|run)\b|\bpython \S+\.py\b|\bcurl \S/;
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

describe('what the model refuses', () => {
  const live = FEATURE_PAGES.find((page) => page.availability === 'live')!;
  const offAir = FEATURE_CATALOG.find((entry) => entry.steps.some((id) => stepOf(id).needs && !PLAN_STEP_FLAGS[stepOf(id).needs!]))!;

  it('a live page about a step that is behind a switch', () => {
    expect(offAir, 'a group with a step that is not live').toBeDefined();
    expect(() => buildFeaturePage({ ...live, slug: offAir.slug })).toThrow(/is live but about a step that is not/);
  });

  // A page is drawn from the words of its state alone. Flipping a page to a state it has no words
  // for must stop the build, not fall back on the words of the other state.
  it('a page with no words for its state', () => {
    expect(() => buildFeaturePage({ ...live, live: undefined })).toThrow(/is live and has no `live` words/);
    expect(() => buildFeaturePage({ ...live, availability: 'not-released', notReleased: undefined })).toThrow(/is not released and has no `notReleased` words/);
    for (const page of FEATURE_PAGES) {
      const other = page.availability === 'live' ? 'not-released' : 'live';
      const has = other === 'live' ? page.live : page.notReleased;
      // A page about a step behind a switch is refused as live before its words are looked for.
      if (!has) expect(() => buildFeaturePage({ ...page, availability: other }), `${page.slug} as ${other}`).toThrow(/has no `(?:live|notReleased)` words|is live but about a step that is not/);
    }
  });

  // The plan steps play a step as if a customer could use it, and carry a terminal. A page that is
  // not released mounts none, whatever its content file asks for.
  it('a page that is not released and asks for the plan steps in its hero', () => {
    const withBoth = FEATURE_PAGES.filter((page) => page.notReleased);
    expect(withBoth.length).toBeGreaterThan(0);
    for (const page of withBoth) {
      const asked = { ...page, availability: 'not-released', notReleased: { ...page.notReleased!, hero: { kind: 'steps' } } } as unknown as FeaturePage;
      expect(() => buildFeaturePage(asked), page.slug).toThrow(/is not released and cannot mount the plan steps/);
      expect(buildFeaturePage({ ...page, availability: 'not-released' }).hero.kind, page.slug).not.toBe('steps');
    }
  });

  // The example file holds two words for a name the organization registry sets: the model's, and
  // the organization's own term. In Spanish it holds only the organization's. A page that is not
  // about the registry would show that term as if the model wrote it.
  it('a page that would show the organization registry\'s term as a word of its own features', () => {
    const named = FEATURE_PAGES.filter((page) => {
      const expected = expectedOf(page);
      return expected.own.includes('nm') && !expected.on.includes('rg');
    });
    expect(named.length, 'a page about names that is not about the registry').toBeGreaterThan(0);
    const registryNames = fileTokens(WHOLE_FILE).filter((token) => token.cats.includes('rg') && token.cats.includes('nm'));
    expect(registryNames.length).toBeGreaterThan(0);
    for (const page of named) {
      const { on } = expectedOf(page);
      // The languages in which the file has no word of the model's for such a name: its word is the registry's term.
      const termOnly = HAND_WRITTEN_LANGUAGES.filter((code) => registryNames.some((token) => tokenText(token, { on, view: code }) === tokenText(token, { on: [...on, 'rg'], view: code })));
      expect(termOnly, 'Spanish holds only the organization\'s term today').toContain('es');
      for (const code of termOnly) {
        expect(page.languages, `${page.slug} does not list ${code}`).not.toContain(code);
        expect(() => buildFeaturePage({ ...page, languages: [...page.languages, code] }), `${page.slug} with ${code}`).toThrow(/is the organization registry's term/);
      }
      // In Hindi the two words differ, in Devanagari, so the page can show the model's.
      const hindi = registryNames.map((token) => [tokenText(token, { on, view: 'hi' }), tokenText(token, { on: [...on, 'rg'], view: 'hi' })]);
      for (const [model, term] of hindi) {
        expect(model).toMatch(DEVANAGARI);
        expect(term).toMatch(DEVANAGARI);
        expect(model).not.toBe(term);
      }
    }
  });

  it('a page that shows words written by hand and does not say so', () => {
    const byHand = FEATURE_PAGES.filter((page) => expectedOf(page).byHand);
    for (const page of byHand) {
      const silent = page.availability === 'live' ? { ...page, live: { ...page.live!, byHand: undefined } } : { ...page, notReleased: { ...page.notReleased!, byHand: undefined } };
      expect(() => buildFeaturePage(silent), page.slug).toThrow(/written by hand and does not say so/);
      // A language the example file has no hand-written words in: no word is made up for it.
      expect(() => buildFeaturePage({ ...page, languages: [...page.languages, 'ar'] }), page.slug).toThrow(/has no word in "ar"/);
    }
    // The words themselves: a name has a word in Hindi and in Spanish, and in no other language.
    const example = buildExample(['en', 'hi', 'es', 'ar']);
    const name = example.lines.flat().filter(isExampleToken).find((token) => token.cats.includes('nm'))!;
    expect(shownWord(name, 'hi', ['nm'])).toMatch(DEVANAGARI);
    expect(shownWord(name, 'hi', ['nm'])).toBe(name.file.hi);
    expect(shownWord(name, 'es', ['nm'])).toBe(name.file.es);
    expect(shownWord(name, 'hi', ['kw'])).toBe(name.file.en);
    expect(() => shownWord(name, 'ar', ['nm'])).toThrow(/has no word in "ar"/);
  });

  // A page with no file view has pictures of its own, and no file for a hero to show.
  it('a page with no file view whose hero is the file, and a file view for a feature that is not a kind of word', () => {
    const pictured = FEATURE_PAGES.filter((page) => !page.find);
    expect(pictured.length, 'a page with no file view').toBeGreaterThan(0);
    for (const page of pictured) {
      expect(page.notReleased?.hero.kind, page.slug).toBe('view');
      expect(() => buildFeaturePage({ ...page, notReleased: { ...page.notReleased!, hero: { kind: 'file' } } }), page.slug).toThrow(/has no file view for its hero to show/);
      const model = buildFeaturePage(page);
      expect(model.find.lines).toEqual([]);
      expect(model.features.flatMap((feature) => feature.terms)).toEqual([]);
      // A feature that is not a kind of word (a file opened in another language) cannot be marked in a file view.
      const wordless = entryOf(page.slug).steps.map(stepOf).filter((step) => !step.category);
      if (wordless.length) expect(() => buildFeaturePage({ ...page, find: FEATURE_PAGES.find((other) => other.find)!.find }), page.slug).toThrow(/no words in the file for/);
    }
  });

  it('a row to quote that is not in the feature table, or that gives no plan a part of the feature', () => {
    expect(() => buildFeaturePage({ ...live, plans: { ...live.plans, alsoRow: 'No such row' } })).toThrow(/no row named "No such row"/);
    expect(() => buildFeaturePage({ ...live, plans: { ...live.plans, alsoRow: rowsOf(entryOf(live.slug))[0].row.feature } })).toThrow(/gives no plan below/);
  });
});

describe('the one action of a page that is not released', () => {
  // The pricing page builds its Team button with a helper it does not export. A feature page
  // builds the same address: a mail to the same place, with the subject in the query.
  it('is the pricing page\'s Contact Sales, with a subject of its own', () => {
    const team = PLANS.find((plan) => plan.id === 'team')!;
    const subject = decodeURIComponent(team.cta.href.split('?subject=')[1]);
    expect(contactSales(subject)).toEqual({ label: team.cta.label, href: team.cta.href });
    expect(contactSales('Organization registry for my team').href).toBe(`${LINKS.email}?subject=Organization%20registry%20for%20my%20team`);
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
  const expected = expectedOf(page);
  const cta = page.live?.cta;
  /** The step a live page's hero opens on before the page's own, where it has one, and the ids it mounts. */
  const opening = page.live?.hero.opening;
  const only = model.hero.kind === 'steps' ? model.hero.only : [];
  /** The file view, on a page that has one. A page with pictures of its own is held to the example file by the guards of those pictures. */
  const fileView = page.find;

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

  if (model.hero.kind === 'steps') {
    it('mounts the plan steps with its own steps, which are live and keep their numbers', () => {
      expect(only).toEqual([...(opening ? [opening] : []), ...entry.steps]);
      const mounted = buildPlanSteps(PLAN_STEP_FLAGS, { only });
      expect(mounted.steps.map((step) => step.id)).toEqual(only);
      // An opening step is the file as written, and nothing else.
      if (opening) expect(STEPS.findIndex((step) => step.id === opening)).toBe(0);
      expect(mounted.steps.map((step) => step.n)).toEqual(only.map((id) => buildPlanSteps(PLAN_STEP_FLAGS).steps.find((step) => step.id === id)!.n));
      expect(mounted.steps.filter((step) => step.feature !== undefined).map((step) => step.feature)).toEqual(model.features.map((feature) => feature.n));
    });
  }

  if (model.hero.kind === 'steps') {
    // The steps open on the file as the plans before the page's leave it: with the words of every
    // earlier step localized, and none of the page's own. A page that opens on the file as written
    // starts from nothing localized.
    it('opens its plan steps on the file as the plans before it leave it', () => {
      const first = buildPlanSteps(PLAN_STEP_FLAGS, { only }).frames[0];
      const before = opening ? [] : expected.on.filter((category) => !expected.own.includes(category) && STEPS.findIndex((step) => step.category === category) < STEPS.findIndex((step) => step.id === entry.steps[0]));
      expect(first.on.split(' ').filter(Boolean)).toEqual(before);
      expect(first.on.split(' ').filter((category) => expected.own.includes(category as Category))).toEqual([]);
    });
  }

  it('opens in the language the plan steps play, and lists only recorded languages', () => {
    expect(page.languages[0]).toBe(SOURCE_LANGUAGE);
    expect(new Set(page.languages).size).toBe(page.languages.length);
    for (const code of page.languages.slice(1)) expect(Object.keys(RECORDING.languages), code).toContain(code);
    expect(model.languages.map((language) => language.code)).toEqual([...page.languages]);
    expect(model.shown.native).toBe(LANGUAGES.example);
    expect(page.languages).toContain(page.shown);
  });

  if (fileView) {
    // The hover view, language by language, is a run of lines of a file the CLI
    // printed, or ran with native digits typed. Nothing else is in it.
    it.each(page.languages.map((code) => [code]))('finds its words in %s exactly as its source holds the file', (code) => {
      expect(model.find.lines.map((line) => viewLine(line, code))).toEqual(excerpt(expected.viewed(code), fileView.lines));
      expect([...model.on].sort()).toEqual([...expected.on].sort());
    });
  }

  // A word of your own code exists in the example in two languages only. A page that shows such
  // words lists no other language, says once that they were written by hand, and never shows one
  // that the example file does not hold.
  it('shows words written by hand only in the languages the example holds, and says so', () => {
    expect(expected.byHand).toBe(expected.on.some((category) => HAND_WRITTEN.includes(category)));
    if (!expected.byHand) {
      expect(model.byHand).toBeUndefined();
      return;
    }
    expect(page.languages.slice(1).filter((code) => !HAND_WRITTEN_LANGUAGES.includes(code))).toEqual([]);
    expect(model.byHand).toBe((model.released ? page.live : page.notReleased)!.byHand);
    expect(model.byHand).toMatch(/written by hand/);
    // A page with pictures of its own is held to the example file by the guards of those pictures.
    if (!fileView) return;
    // Each word of the lines on show that is not the recording's is the example file's own, token for token.
    const tokens = fileTokens(fileView.lines).filter((token) => token.cats.some((category) => HAND_WRITTEN.includes(category) && expected.on.includes(category)));
    expect(tokens.length).toBeGreaterThan(0);
    const viewTokens = model.find.lines.flat().filter(isViewToken).filter((token) => HAND_WRITTEN.includes(token.category));
    expect(viewTokens.map((token) => token.words.map((word) => word.text))).toEqual(tokens.map((token) => page.languages.map((code) => expected.wordOf(token, code))));
    // Hindi in Devanagari, as the file holds it: no word stands in for another.
    for (const token of viewTokens) expect(token.words.find((word) => word.code === 'hi')!.text).toMatch(DEVANAGARI);
  });

  // A name the organization registry sets is shown, on a page that is not about the registry, by
  // the word the model wrote for it, in every language of the page.
  it('shows no word of its own features by the organization registry\'s term', () => {
    if (expected.on.includes('rg')) return;
    const named = fileTokens(WHOLE_FILE).filter((token) => token.cats.includes('rg') && token.cats.some((category) => expected.own.includes(category)));
    for (const token of named) {
      for (const code of page.languages.slice(1)) {
        expect(expected.wordOf(token, code), `${token.en} in ${code}`).not.toBe(tokenText(token, { on: [...expected.on, 'rg'], view: code }));
      }
    }
    expect(named.length > 0).toBe(expected.own.includes('nm'));
  });

  if (page.compare) {
    const compare = page.compare;
    it.each(page.languages.map((code) => [code]))('shows the before and after in %s exactly as its source holds the file', (code) => {
      const pane = [model.compare!.before, ...model.compare!.after].find((candidate) => candidate.language.code === code)!;
      expect(pane.lines.map(text)).toEqual(excerpt(expected.inPanes(code), compare.lines, true));
      expect(pane.kind).toBe(code === SOURCE_LANGUAGE ? 'before' : 'after');
    });

    // Each word a language changed is set apart (it reads in its own direction), and nothing else is.
    it.each(page.languages.slice(1).map((code) => [code]))('sets apart in the %s pane exactly the words the language changed', (code) => {
      const pane = model.compare!.after.find((candidate) => candidate.language.code === code)!;
      expect(pane.lines.flat().filter((segment) => segment.word).map((segment) => segment.text)).toEqual(expected.changedInPanes(code, compare.lines));
      expect(expected.changedInPanes(code, compare.lines).length).toBeGreaterThan(0);
      expect(model.compare!.before.lines.flat().filter((segment) => segment.word)).toEqual([]);
    });

    it('shows one pane for the file as written and one for every other language, in order', () => {
      expect(model.compare!.before.language.code).toBe(SOURCE_LANGUAGE);
      expect(model.compare!.after.map((pane) => pane.language.code)).toEqual(page.languages.slice(1));
    });

    // In the before and after, a word is marked exactly when it is a word of the page's features.
    it('marks in the before and after exactly the words of its own features', () => {
      const ownWords = (code: string) => fileTokens(compare.lines).filter((token) => token.cats.some((category) => expected.own.includes(category))).map((token) => (expected.byHand ? expected.wordOf(token, code) : standsForRecorded(code, compare.lines, token.en)));
      for (const pane of [model.compare!.before, ...model.compare!.after] as Pane[]) {
        expect(pane.lines.flat().filter((segment) => segment.own).map((segment) => segment.text), pane.language.code).toEqual(ownWords(pane.language.code));
      }
    });
  }

  if (fileView) {
    // The page is about what its plan adds. Its own words are marked in every language; another
    // feature of the same plan only where the language changes its word; and what the plans before
    // it localize reads localized with no mark at all.
    it('marks the words of its own features, another feature of its plan only where the language changes the word, and no word of an earlier plan', () => {
      const tokens = model.find.lines.flat().filter(isViewToken);
      const own = new Set(model.features.map((feature) => feature.category));
      const planOfCategory = (category: Category) => STEPS.find((step) => step.category === category)!.plan;
      expect(tokens.filter((token) => token.own).length).toBeGreaterThan(0);
      for (const token of tokens) {
        expect(token.own, token.words[0].text).toBe(own.has(token.category));
        for (const word of token.words) {
          const changed = word.text !== token.words[0].text;
          const samePlan = planOfCategory(token.category) === model.plan.key;
          expect(word.marked, `${token.words[0].text} in ${word.code}`).toBe(token.own || (samePlan && changed));
        }
      }
      // Native digits: marked on a page of their own plan where the recording ran the file with them typed, and nowhere else.
      const digits = tokens.filter((token) => token.category === 'dg');
      for (const token of digits) {
        for (const word of token.words) expect(word.marked, `${token.words[0].text} in ${word.code}`).toBe(planOfCategory('dg') === model.plan.key && word.code in NATIVE_DIGITS);
      }
      // An earlier plan's words are on show, localized, and unmarked.
      const earlier = tokens.filter((token) => PLAN_ORDER.indexOf(planOfCategory(token.category)!) < PLAN_ORDER.indexOf(model.plan.key));
      expect(earlier.length > 0).toBe(model.plan.key !== PLAN_ORDER[0]);
      for (const token of earlier) expect(token.words.filter((word) => word.marked), token.words[0].text).toEqual([]);
      if (earlier.length) expect(earlier.some((token) => token.words.some((word) => word.text !== token.words[0].text))).toBe(true);
    });
  }

  if (fileView) {
    // Native digits are typed by the author. The caption a screen reader hears says so wherever a
    // language of the page shows them, and never says a plan localizes them.
    it('tells a screen reader that native digits are typed, where the file shows them', () => {
      const digits = model.find.lines.flat().filter(isViewToken).filter((token) => token.category === 'dg');
      const typed = digits.length > 0 && page.languages.some((code) => code in NATIVE_DIGITS);
      expect(model.find.typedDigits).toBe(typed);
      const caption = model.find.caption;
      expect(caption).toBe(WORDS.findCaption(model.fileName, model.plan.name, typed, model.released));
      expect(caption.includes("typed in the script's own digits")).toBe(typed);
      // A plan localizes on a live page. On one that is not released it will: the caption is in the future.
      expect(caption).toContain(model.released ? `the words ${model.plan.name} localizes marked` : `the words ${model.plan.name} will localize marked`);
      expect(/\blocalizes\b/.test(caption)).toBe(model.released);
      expect(caption).not.toMatch(/localizes it\b/);
    });
  }

  if (fileView) {
    it('lists under each feature the words of the lines on show, in every language, as recorded', () => {
      const example = buildExample(page.languages);
      const shown = example.lines.slice(fileView.lines[0] - 1, fileView.lines[1]).flat().filter(isExampleToken);
      for (const feature of model.features) {
          const written = [...new Set(shown.filter((token) => token.cats.includes(feature.category!)).map((token) => token.printed[SOURCE_LANGUAGE]))];
        expect(feature.terms.map((term) => term.written), feature.title).toEqual(written);
        expect(feature.terms.length, feature.title).toBeGreaterThan(0);
        for (const term of feature.terms) {
          expect(term.words.map((word) => word.code)).toEqual(page.languages.slice(1));
          for (const word of term.words) {
            // The word that stands in that language's recorded file exactly where this English word stands.
            expect(word.text, `${term.written} in ${word.code}`).toBe(expected.standsFor(word.code, fileView.lines, term.written));
            // The packs change every word of theirs. A name written by hand may read the same in two languages ("total" in Spanish).
            if (RECORDED.includes(feature.category!)) expect(word.text, `${term.written} in ${word.code}`).not.toBe(term.written);
          }
        }
      }
    });
  }

  it('names the other groups of its plan beside the file, and every other group under the page', () => {
    const others = FEATURE_CATALOG.filter((candidate) => candidate.slug !== page.slug);
    expect(model.more.map((card) => card.name)).toEqual(others.map((candidate) => candidate.name));
    expect(model.also.map((other) => other.name)).toEqual(others.filter((candidate) => planOf(candidate) === model.plan.key).map((candidate) => candidate.name));
    for (const card of model.more) {
      const candidate = others.find((other) => other.name === card.name)!;
      // A group whose page says it is not released carries the mark on every page that names it;
      // a group with no page yet is a live feature and carries none.
      const page = FEATURE_PAGES.find((registered) => registered.slug === candidate.slug);
      expect(card.notReleased, card.name).toBe(page?.availability === 'not-released');
      expect(card.notReleased, card.name).toBe(notReleasedOf(candidate));
      expect(model.also.find((other) => other.name === card.name)?.notReleased ?? card.notReleased, card.name).toBe(card.notReleased);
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
        expect([...RECORDED, 'dg'], other.name).toContain(other.category);
      }
    }
  });

  if (cta?.kind === 'command') {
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
    expect(links.length).toBeGreaterThan(0);
    for (const [path, href] of links) {
      // A section of the page: the built-page guard checks the section is there.
      if (href.startsWith('#')) expect(template, `${path}: ${href}`).toMatch(new RegExp(`id="${href.slice(1)}"|'${href.slice(1)}'`));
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

  // What a page offers follows from whether a customer can use its features, and every word it
  // shows comes from the words of its state.
  it('offers what its availability allows, in the words of its state', () => {
    expect(model.released).toBe(page.availability === 'live');
    const state = (model.released ? page.live : page.notReleased)!;
    expect(model.meta).toBe(state.meta);
    expect(model.lead).toBe(state.lead);
    expect(model.plansText).toBe(state.plansText);
    if (model.released) {
      expect(expected.steps.filter((step) => step.needs && !PLAN_STEP_FLAGS[step.needs]).map((step) => step.id), 'a live page is about live steps').toEqual([]);
      expect(model.hero.kind).toBe('steps');
      expect(model.actions).toEqual(page.live!.actions);
      expect(model.cta).toBe(page.live!.cta);
      expect(model.contact).toBeUndefined();
    } else {
      const asked = page.notReleased!.contact;
      expect(model.hero.kind).not.toBe('steps');
      expect(model.actions).toEqual([contactSales(asked.subject)]);
      expect(model.cta).toBeUndefined();
      expect(model.terminal).toBeUndefined();
      expect(model.contact).toEqual({ link: contactSales(asked.subject), heading: asked.heading, text: asked.text });
    }
  });

  if (model.hero.kind === 'steps') {
    const hero = model.hero;
    // The plan steps number a step by its place among the live steps. Where that is the page's
    // feature number the hero shows it; where it is not, the hero's badges show no digit, so the
    // page never gives one feature two numbers.
    it('knows whether the plan steps number its steps as the page numbers its features', () => {
      const mounted = buildPlanSteps(PLAN_STEP_FLAGS, { only: hero.only }).steps.filter((step) => step.feature !== undefined);
      expect(mounted.length).toBe(model.features.length);
      const agree = mounted.every((step, at) => step.n === model.features[at].n);
      expect(hero.numbered).toBe(agree);
      // They agree up to the first step behind a switch, and not after it.
      const firstOff = STEPS.findIndex((step) => step.needs && !PLAN_STEP_FLAGS[step.needs]);
      expect(agree).toBe(firstOff < 0 || expected.steps.every((step) => STEPS.indexOf(step) < firstOff));
    });
  }

  if (page.notReleased) {
    const asked = page.notReleased;
    // Drawn as not released, whatever state the page ships in. A page that ships live is not built
    // in this state, so everything its built page would say is gathered here from the model and the
    // shared words: the head, the hero, each section, each card, each caption and each link.
    const notReleased = buildFeaturePage({ ...page, availability: 'not-released' });
    const says = shownWhenNotReleased(notReleased);

    it('drawn as not released, is drawn from its not-released words and no other', () => {
      expect(notReleased.released).toBe(false);
      expect(notReleased.meta).toBe(asked.meta);
      expect(notReleased.lead).toBe(asked.lead);
      expect(notReleased.plansText).toBe(asked.plansText);
      expect(notReleased.byHand).toBe(expected.byHand ? asked.byHand : undefined);
      // No sentence of the live state is among what it says, where the two states differ.
      const liveOnly = page.live ? strings(page.live).filter(([path, value]) => !path.endsWith('.href') && !strings(asked).some(([, other]) => other === value)).map(([, value]) => value) : [];
      for (const sentence of liveOnly) expect(says.map(([, value]) => value), sentence).not.toContain(sentence);
      expect(says.length).toBeGreaterThan(15);
    });

    it('drawn as not released, plays nothing in its hero: the file itself, in the language it opens in', () => {
      const hero = notReleased.hero;
      expect(hero.kind).toBe(asked.hero.kind);
      expect(hero.kind).not.toBe('steps');
      // A picture of the page's own is held to the example file by the guards of that picture.
      if (hero.kind !== 'file' || !fileView) return;
      expect(hero.language.code).toBe(page.shown);
      expect(hero.lines.map((line) => line.map((segment) => segment.text).join(''))).toEqual(excerpt(expected.viewed(page.shown), fileView.lines));
      // The page's own words are marked, each a word of the example file, and a changed word is set apart.
      const tokens = fileTokens(fileView.lines);
      const own = tokens.filter((token) => token.cats.some((category) => expected.own.includes(category)));
      expect(hero.lines.flat().filter((segment) => segment.marked).map((segment) => segment.text)).toEqual(own.map((token) => expected.wordOf(token, page.shown)));
      expect(hero.lines.flat().filter((segment) => segment.word).map((segment) => segment.text)).toEqual(tokens.map((token) => [token.en, expected.wordOf(token, page.shown)]).filter(([written, word]) => written !== word).map(([, word]) => word));
      expect(hero.caption).toBe(WORDS.fileCaption(notReleased.fileName, hero.language.english, notReleased.plan.name));
    });

    it('drawn as not released, offers Contact Sales alone, by a mail that names the feature', () => {
      expect(notReleased.actions).toHaveLength(1);
      expect(notReleased.cta).toBeUndefined();
      expect(notReleased.terminal).toBeUndefined();
      const { link } = notReleased.contact!;
      expect(notReleased.actions[0]).toEqual(link);
      expect(link.label).toBe(PLANS.find((plan) => plan.id === 'team')!.cta.label);
      expect(link.href.startsWith(`${LINKS.email}?subject=`)).toBe(true);
      const subject = decodeURIComponent(link.href.slice(`${LINKS.email}?subject=`.length));
      expect(subject).toBe(asked.contact.subject);
      expect(subject.toLowerCase()).toContain(entry.name.toLowerCase());
      // The plans it belongs to are the feature table's, as on a live page.
      expect(notReleased.plans.filter((plan) => plan.included).map((plan) => plan.key)).toEqual(plansIncluding(entry));
      if (expected.byHand) {
        expect(notReleased.byHand).toMatch(/example of what the feature will show/);
        expect(notReleased.byHand).toMatch(/written by hand/);
      }
      // No link of the page goes to the app's sign-up: there is nothing to sign up for.
      const hrefs = [...notReleased.actions.map((action) => action.href), page.plans.link.href, ...notReleased.more.map((card) => card.href), ...notReleased.also.map((other) => other.href)].filter((href): href is string => href !== undefined);
      expect(hrefs.filter((href) => href.startsWith(LINKS.appSignup))).toEqual([]);
    });

    it.each(says)('drawn as not released, %s claims nothing a customer can do', (_path, value) => {
      expect(value).not.toMatch(NOT_RELEASED_CLAIMS);
      expect(value).not.toMatch(/\btry it\b/i);
      expect(value).not.toMatch(COMMAND_LINE);
    });
  }

  if (page.plans.alsoRow) {
    // A sentence under a plan that does not include the feature quotes another row of the feature
    // table, word for word: the row's name, what the plan's cell says, and the row's own detail.
    it('quotes the feature table under a plan that has a part of the feature', () => {
      const row = COMPARE.groups.flatMap((group) => group.rows).find((candidate) => candidate.feature === page.plans.alsoRow)!;
      expect(row, page.plans.alsoRow).toBeDefined();
      expect(rowsOf(entry).map((own) => own.row.feature)).not.toContain(row.feature);
      const notes = model.plans.filter((plan) => plan.note);
      expect(notes.length).toBeGreaterThan(0);
      for (const plan of model.plans) {
        const cell = row.cells[COMPARE.columns.findIndex((column) => column.name === PLAN_GROUPS[plan.key].column)];
        const value = typeof cell === 'object' ? cell.value : cell;
        // Only a plan that does not include the feature, and whose cell is words rather than a mark, is quoted.
        if (!plan.included && typeof value === 'string') expect(plan.note).toEqual({ feature: row.feature, scope: value, detail: row.detail });
        else expect(plan.note, plan.key).toBeUndefined();
      }
    });
  }

  it('writes its headline as one sentence in sentence case, a line to each entry', () => {
    const sentence = page.headline.join(' ');
    expect(page.headline.length).toBeGreaterThan(0);
    for (const line of page.headline) expect(line.trim(), 'a line has words and no space at its ends').toBe(line);
    for (const line of page.headline) expect(line).not.toBe('');
    expect(sentence).toMatch(/^[A-Z]/);
    expect(sentence.split(' ').slice(1).some((word) => /^[a-z]/.test(word)), 'not every word starts with a capital').toBe(true);
  });
});

// A page that holds the words of both states ships in one of them, and one word of its content
// file draws it in the other. The other state is never built, so it is drawn here from the model,
// both ways: as live, the page mounts the plan steps with its own steps, offers its two actions,
// ends on its call to action and says no sentence of its not-released words; as a page that ships
// live and is drawn as not released, it says no sentence of its live words. Enhanced mode is such
// a page: it ships not released and holds its live words.
describe('a page that holds the words of both states', () => {
  const both = FEATURE_PAGES.filter((page) => page.live && page.notReleased);
  // The state each such page ships in. A page goes live when its feature works for a customer on
  // production: change its `availability` and this pin together.
  const SHIPS: Record<string, FeaturePage['availability']> = { 'enhanced-mode': 'not-released' };

  it('has a page to stand on', () => {
    expect(both.length).toBeGreaterThan(0);
  });

  it('ships each one in the state pinned here', () => {
    expect(Object.fromEntries(both.map((page) => [page.slug, page.availability]))).toEqual(SHIPS);
  });

  describe.each(both.map((page) => [page.slug, page] as const))('%s', (_slug, page) => {
    const entry = entryOf(page.slug);
    const expected = expectedOf(page);
    const shipsLive: FeaturePage = { ...page, availability: 'live' };
    const live = buildFeaturePage(shipsLive);
    const notReleased = buildFeaturePage({ ...shipsLive, availability: 'not-released' });
    const { opening } = page.live!.hero;
    /** The sentences of one state that the other state does not share. */
    const sentencesOf = (words: object) => strings(words).filter(([path, value]) => !path.endsWith('.href') && value.includes(' ')).map(([, value]) => value);
    const liveOnly = sentencesOf(page.live!).filter((sentence) => !sentencesOf(page.notReleased!).includes(sentence));
    const notReleasedOnly = sentencesOf(page.notReleased!).filter((sentence) => !sentencesOf(page.live!).includes(sentence));
    /** Every word a model holds, but the content file it was built from. */
    const said = (model: FeatureModel) => strings({ ...model, page: undefined }).map(([, value]) => value);

    it('is drawn in each state from the words of that state, and says no sentence of the other', () => {
      expect(live.released).toBe(true);
      expect(notReleased.released).toBe(false);
      for (const [model, words] of [[live, page.live!], [notReleased, page.notReleased!]] as const) {
        expect(model.meta).toBe(words.meta);
        expect(model.lead).toBe(words.lead);
        expect(model.plansText).toBe(words.plansText);
        expect(model.byHand).toBe(expected.byHand ? words.byHand : undefined);
      }
      expect(liveOnly.length).toBeGreaterThan(3);
      expect(notReleasedOnly.length).toBeGreaterThan(3);
      for (const sentence of notReleasedOnly) expect(said(live), sentence).not.toContain(sentence);
      for (const sentence of liveOnly) expect(said(notReleased), sentence).not.toContain(sentence);
    });

    it('drawn as live, mounts the plan steps with its own steps, numbered as the page numbers them or not at all', () => {
      expect(live.hero.kind).toBe('steps');
      if (live.hero.kind !== 'steps') return;
      const { only, numbered } = live.hero;
      expect(only).toEqual([...(opening ? [opening] : []), ...entry.steps]);
      expect(expected.steps.filter((step) => step.needs && !PLAN_STEP_FLAGS[step.needs]), 'a live page is about live steps').toEqual([]);
      const mounted = buildPlanSteps(PLAN_STEP_FLAGS, { only });
      expect(mounted.steps.map((step) => step.id)).toEqual(only);
      expect(mounted.steps.map((step) => step.n)).toEqual(only.map((id) => buildPlanSteps(PLAN_STEP_FLAGS).steps.find((step) => step.id === id)!.n));
      const features = mounted.steps.filter((step) => step.feature !== undefined);
      expect(features.map((step) => step.feature)).toEqual(live.features.map((feature) => feature.n));
      // The plan steps number a step by its place among the live steps. They agree with the page's
      // feature numbers up to the first step behind a switch; after it, the hero shows no digit.
      const agree = features.every((step, at) => step.n === live.features[at].n);
      expect(numbered).toBe(agree);
      const firstOff = STEPS.findIndex((step) => step.needs && !PLAN_STEP_FLAGS[step.needs]);
      expect(agree).toBe(firstOff < 0 || expected.steps.every((step) => STEPS.indexOf(step) < firstOff));
      // It opens on the file as the plans before it leave it: every earlier step's words localized, none of its own.
      const before = opening ? [] : expected.on.filter((category) => !expected.own.includes(category) && STEPS.findIndex((step) => step.category === category) < STEPS.findIndex((step) => step.id === entry.steps[0]));
      expect(mounted.frames[0].on.split(' ').filter(Boolean)).toEqual(before);
    });

    it('drawn as live, offers its two actions and ends on its call to action', () => {
      expect(live.actions).toEqual(page.live!.actions);
      expect(live.cta).toBe(page.live!.cta);
      expect(live.contact).toBeUndefined();
      expect(live.terminal !== undefined).toBe(page.live!.cta.kind === 'command');
      expect(live.plans.filter((plan) => plan.included).map((plan) => plan.key)).toEqual(plansIncluding(entry));
      expect(live.find.caption).toBe(WORDS.findCaption(live.fileName, live.plan.name, live.find.typedDigits, true));
    });

    // The live words are not built while the page ships not released. Each link they hold must
    // still reach a page the build makes and a place on it, or an address in LINKS.
    const site = (route: string) => [`${route.slice(1)}/index.html`, `${route.slice(1)}.html`].map((file) => join(output, file)).find(existsSync);
    (site(`/features/${page.slug}`) || process.env.CI ? it : it.skip)('drawn as live, links only to places that exist (needs npm run build)', () => {
      const hrefs = strings(page.live).filter(([path]) => path.endsWith('.href')).map(([, href]) => href);
      expect(hrefs.length).toBeGreaterThan(1);
      for (const href of hrefs) {
        if (href.startsWith('#')) {
          expect(readFileSync(join(root, 'src', 'components', 'feature', 'FeaturePage.astro'), 'utf-8'), href).toMatch(new RegExp(`id="${href.slice(1)}"|'${href.slice(1)}'`));
        } else if (href.startsWith('/')) {
          const [route, fragment] = href.split('#');
          const file = site(route);
          expect(file, `${href} is a built page`).toBeDefined();
          if (fragment && file) expect(readFileSync(file, 'utf-8'), href).toMatch(new RegExp(`\\sid="${fragment}"`));
        } else {
          expect(Object.values(LINKS).some((link) => href === link || href.startsWith(`${link}?`)), `${href} is in LINKS`).toBe(true);
        }
      }
    });
  });
});

// The words every feature page shares are held to the same rules as a page's own. A function is
// called with plain stand-ins, so what it adds round them is read too.
describe('the words every feature page shares', () => {
  // A function is called twice, with each answer to the questions it asks, so both of its forms are read.
  const shared = Object.entries(WORDS).flatMap(([key, value]): [string, string][] => {
    if (typeof value === 'string') return [[key, value]];
    const fn = value as (...parts: (string | boolean)[]) => string;
    return [...new Set([true, false].map((flag) => fn('x', 'y', flag, flag)))].map((said, at): [string, string] => [`${key} (${at})`, said]);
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

  // The words the template adds on a page that is not released, and the captions in that state.
  it.each([
    ['notReleased', WORDS.notReleased],
    ['partOf', WORDS.partOf('x')],
    ['findCaption', WORDS.findCaption('x', 'y', true, false)],
    ['fileCaption', WORDS.fileCaption('x', 'y', 'z')],
  ])('%s, said on a page that is not released, claims nothing a customer can do', (_key, value) => {
    expect(value).not.toMatch(NOT_RELEASED_CLAIMS);
    expect(value).not.toMatch(/\blocalizes\b/);
  });
});

// No word in another script is typed into the feature pages' own files. A Hindi, Arabic or Amharic
// word reaches a page from the recording or from the example file, and from nowhere else; one typed
// into a sentence, a comment or a template would be a word no source holds and no guard compares.
describe('no letter outside ASCII is typed into the feature pages', () => {
  const folders: [string, RegExp][] = [
    [join('src', 'lib', 'features'), /\.(?:ts|mjs)$/],
    [join('src', 'components', 'feature'), /\.astro$/],
    [join('src', 'pages', 'features'), /\.astro$/],
  ];
  // The digits of each script the recording runs are data, not prose: they are how a number is typed.
  const DATA = new Set([join('src', 'lib', 'features', 'example-recording.mjs')]);
  const files = [...folders.flatMap(([folder, pattern]) => readdirSync(join(root, folder)).filter((name) => pattern.test(name)).map((name) => join(folder, name))), join('public', 'scripts', 'feature-page.js')];
  const LETTER = /(?![\x00-\x7F])[\p{L}\p{M}\p{N}]/u;

  it('finds the content files, the template and its partials', () => {
    expect(files).toContain(join('src', 'lib', 'features', 'index.ts'));
    expect(files).toContain(join('src', 'components', 'feature', 'FeaturePage.astro'));
    for (const page of FEATURE_PAGES) expect(files).toContain(join('src', 'lib', 'features', `${page.slug}.ts`));
    expect(LETTER.test('\u0915')).toBe(true);
    expect(LETTER.test('a \u00B7 b')).toBe(false);
  });

  it.each(files.filter((file) => !DATA.has(file)))('%s holds none', (file) => {
    const lines = readFileSync(join(root, file), 'utf-8').split('\n');
    expect(lines.map((line, at) => (LETTER.test(line) ? `${at + 1}: ${line.trim().slice(0, 60)}` : '')).filter(Boolean)).toEqual([]);
  });

  it.each([...DATA])('%s holds only the digits of the scripts the recording runs', (file) => {
    const typed = readFileSync(join(root, file), 'utf-8').match(/(?![\x00-\x7F])[\p{L}\p{M}\p{N}]/gu) ?? [];
    expect(typed.length).toBe(Object.keys(NATIVE_DIGITS).length * 10);
    expect(typed.every((char) => /\p{Nd}/u.test(char))).toBe(true);
    expect(typed.join('')).toBe(Object.values(NATIVE_DIGITS).join(''));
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
    expect(mounts).toEqual(['<PlanSteps only={hero.only} />']);
    expect(source).toContain("import PlanSteps from '@/components/PlanSteps.astro';");
  });

  // The hero places the plan steps' parts by these names. If the component
  // renames one, the hero would fall back to the component's own layout
  // without a word; this fails instead.
  it.each(['data-plan-steps', 'data-steps-bar', 'data-steps-list', 'data-steps-editor', 'data-steps-group'])('places the plan steps by %s, which the component still carries', (name) => {
    expect(styles).toContain(`:global([${name}])`);
    expect(planSteps).toMatch(new RegExp(`\\s${name}[\\s=>]`));
  });

  // Where the plan steps number a step otherwise than the page numbers its feature, the hero's
  // badges lose their digit, by the component's own class for a badge. A page that is not released
  // mounts nothing, so the template hides nothing of the component for it.
  it('takes the digits out of the hero\'s badges where they are not the feature numbers, by a class the component still carries', () => {
    expect(styles).toMatch(/\.fp-hero-unnumbered :global\(\.ps-num\) \{\s*font-size: 0;\s*\}/);
    expect(planSteps).toMatch(/<span class="ps-num"[^>]*aria-hidden="true"[^>]*>\{step\.n\}<\/span>/);
    expect(template).toContain("hero.kind === 'steps' && !hero.numbered && 'fp-hero-unnumbered'");
    expect(source).not.toMatch(/ps-terminal/);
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

  // A plan's colour, and how strong its tint is on a code window. A word tinted in the plan's
  // colour keeps its syntax colour, so the tint must leave every syntax colour readable, and the
  // solid mark must carry the dark ink on it. Worked out from the tokens in globals.css.
  it.each(PLAN_ORDER.map((plan) => [plan]))('%s: has its colour, and a tint every syntax colour reads on', (plan) => {
    const rule = styles.match(new RegExp(`\\.fp-plan\\[data-plan='${plan}'\\] \\{\\s*--fp-plan: var\\(--(brand-[a-z-]+)\\);\\s*--fp-tint: (0\\.\\d+);`));
    expect(rule, `the rule for ${plan}`).not.toBeNull();
    const globals = readFileSync(join(root, 'src', 'styles', 'globals.css'), 'utf-8');
    const token = (name: string) => {
      const value = globals.match(new RegExp(`--${name}: (\\d+) (\\d+) (\\d+);`));
      if (!value) throw new Error(`no token --${name} in globals.css`);
      return value.slice(1, 4).map(Number);
    };
    const luminance = (colour: number[]) => {
      const [r, g, b] = colour.map((channel) => (channel / 255 <= 0.03928 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (one: number[], other: number[]) => {
      const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    };
    const colour = token(rule![1]);
    const alpha = Number(rule![2]);
    // The tint lies on a code window (--band) and on the terminal (--band-deep).
    // The colours a word of code can take on these pages: the template's own list, and the plain code colour.
    const syntax = [...source.slice(source.indexOf('const SYNTAX = {'), source.indexOf('} as const;', source.indexOf('const SYNTAX = {'))).matchAll(/'text-((?:syntax|band)-[a-z]+)'/g)].map(([, name]) => name);
    expect(syntax.length).toBeGreaterThan(5);
    for (const ground of ['band', 'band-deep']) {
      const tint = token(ground).map((channel, i) => colour[i] * alpha + channel * (1 - alpha));
      for (const name of [...syntax, 'band-code']) expect(contrast(token(name), tint), `${name} on the ${plan} tint over --${ground}`).toBeGreaterThanOrEqual(4.5);
      // And the tint can be told from the window it lies on.
      expect(contrast(tint, token(ground)), `the ${plan} tint against --${ground}`).toBeGreaterThan(1.25);
    }
    expect(contrast(token('on-brand'), colour), `--on-brand on solid ${plan}`).toBeGreaterThanOrEqual(4.5);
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

// The template has partial components (a block of code that plays nothing, and more with later
// pages). What keeps the template inside the
// Content Security Policy, still under reduced motion and usable on a touch screen holds for each
// file in the folder, whichever page it draws.
describe('every component of the feature pages', () => {
  const folder = join(root, 'src', 'components', 'feature');
  const components = readdirSync(folder)
    .filter((name) => name.endsWith('.astro'))
    .map((name) => {
      const source = readFileSync(join(folder, name), 'utf-8');
      const styleAt = source.indexOf('<style>');
      const css = (styleAt < 0 ? '' : source.slice(styleAt)).replace(/\/\*[\s\S]*?\*\//g, '');
      return [name, { markup: source.slice(source.indexOf('---', 3), styleAt < 0 ? undefined : styleAt), css }] as const;
    });

  it('finds the template and its partials', () => {
    expect(components.map(([name]) => name)).toContain('FeaturePage.astro');
    expect(components.length).toBeGreaterThan(1);
  });

  it.each(components)('%s carries no inline style or handler, and only the template loads a script', (name, { markup }) => {
    expect(markup).not.toMatch(/\sstyle=/);
    expect(markup).not.toMatch(/\son(?!ly=)[a-z]+=/);
    expect((markup.match(/<script\b/g) ?? []).length).toBe(name === 'FeaturePage.astro' ? 1 : 0);
  });

  it.each(components)('%s asks about :hover only where a pointer can rest on things', (_name, { css }) => {
    let outside = css;
    for (let start = outside.indexOf('@media (hover: hover) {'); start > -1; start = outside.indexOf('@media (hover: hover) {')) {
      let depth = 0;
      let end = outside.indexOf('{', start);
      do {
        if (outside[end] === '{') depth += 1;
        if (outside[end] === '}') depth -= 1;
        end += 1;
      } while (depth > 0 && end < outside.length);
      outside = outside.slice(0, start) + outside.slice(end);
    }
    expect(outside.match(/[^{};]*:hover[^{]*/g) ?? []).toEqual([]);
  });

  it.each(components)('%s moves nothing a visitor who asks for reduced motion would see move', (_name, { css }) => {
    expect(css).not.toMatch(/animation|@keyframes/);
    const moving = [...css.matchAll(/(?:^|\})\s*([^{}]+)\{[^}]*transition:/g)].flatMap(([, selectors]) => [...selectors.matchAll(/\.([a-z]+-[a-z-]+)/g)].map(([, cls]) => cls));
    const reduced = css.includes('@media (prefers-reduced-motion: reduce)') ? css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)')) : '';
    for (const cls of new Set(moving)) expect(reduced, cls).toContain(`.${cls}`);
  });

  it.each(components)('%s never lists a selector that needs :has() with one that does not', (_name, { css }) => {
    const lists = [...css.matchAll(/([^{}@]+)\{[^{}]*\}/g)].map(([, selectors]) => {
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
    expect(lists.filter((selectors) => selectors.some((selector) => selector.includes(':has(')) && selectors.some((selector) => !selector.includes(':has('))).map((selectors) => selectors.join(', '))).toEqual([]);
  });
});

// A hero that plays nothing shows a band: one entry, and the line that uses it as two teammates
// read it (CORE-3096). It is held to the same single source as every other view, the example file.
const lineText = (segments: readonly { text: string }[]) => segments.map((segment) => segment.text).join('');
/** What a band must show, from the example file: its readers' lines, its marks and its terms. */
function expectBand(band: Band, page: FeaturePage, line: number, marked: (token: { en: string; cats: string[] }) => boolean) {
  const expected = expectedOf(page);
  const [reader, teammate] = [page.shown, page.languages.slice(1).find((code) => code !== page.shown)!];
  expect(band.readers.map((entry) => [entry.language.code, entry.who, entry.line])).toEqual([
    [reader, BAND_WORDS.you, line],
    [teammate, BAND_WORDS.teammate, line],
  ]);
  expect(band.readers[0].language.native).toBe(LANGUAGES.example);
  const tokens = fileTokens([line, line]);
  for (const entry of band.readers) {
    const code = entry.language.code;
    expect(lineText(entry.segments), code).toBe(excerpt(expected.viewed(code), [line, line], true)[0]);
    expect(entry.segments.filter((segment) => segment.marked).map((segment) => segment.text), code).toEqual(tokens.filter(marked).map((token) => expected.wordOf(token, code)));
    expect(entry.segments.filter((segment) => segment.word).map((segment) => segment.text), code).toEqual(tokens.map((token) => [token.en, expected.wordOf(token, code)]).filter(([written, word]) => written !== word).map(([, word]) => word));
  }
  expect(band.caption).toContain(`line ${line} of ${FILE_NAME}`);
}

describe('the entry band', () => {
  const words = BAND_WORDS.dictionary;
  // The pages whose hero is a picture and whose views show the registry's terms can show the band for a name.
  const pages = FEATURE_PAGES.filter((page) => page.notReleased?.hero.kind === 'view' && expectedOf(page).on.includes('rg'));

  it('has a page to stand on', () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it.each(pages.map((page) => [page.slug, page] as const))('%s: a name of your own code, the term that stands for it, and its line as two teammates read it', (_slug, page) => {
    const entry = entryOf(page.slug);
    const featureId = entry.steps[entry.steps.length - 1];
    const band = buildDictionaryBand(page, featureId);
    const expected = expectedOf(page);
    const token = fileTokens([words.line, words.line]).find((candidate) => candidate.en === words.name)!;
    expect(token, `${words.name} is on line ${words.line}`).toBeDefined();
    expect(token.cats).toContain('rg');
    expectBand(band, page, words.line, (candidate) => candidate.en === words.name);
    expect(band.feature).toEqual({ n: stepOf(featureId).feature, title: stepOf(featureId).row });
    expect(band.entry.name).toBe(token.en);
    expect(band.entry.groups).toHaveLength(1);
    expect(band.entry.groups[0].terms.map((term) => [term.language.code, term.term])).toEqual(page.languages.slice(1).map((code) => [code, expected.wordOf(token, code)]));
    // The note says the organization registry sets the term: in Hindi the term is the registry's, in Devanagari, not the model's word.
    expect(band.entry.note).toMatch(/organization registry sets the term/);
    expect(band.entry.groups[0].terms.find((term) => term.language.code === 'hi')!.term).toBe(token.reg);
    expect(token.reg).toMatch(DEVANAGARI);
    expect(token.reg).not.toBe(token.hi);
  });

  it('refuses a page whose views do not show the registry\'s terms, and a step that is not the page\'s', () => {
    const without = FEATURE_PAGES.find((page) => !expectedOf(page).on.includes('rg') && page.languages.length > 2);
    if (without) expect(() => buildDictionaryBand(without, entryOf(without.slug).steps[0])).toThrow(/does not show the organization registry's terms/);
    expect(() => buildDictionaryBand(pages[0], 'keywords')).toThrow(/is not a step of/);
  });

  const builtBands = pages.map((page) => [page.slug, page, [`features/${page.slug}/index.html`, `features/${page.slug}.html`].map((path) => join(output, path)).find(existsSync)] as const);
  (builtBands.every(([, , path]) => path) || process.env.CI ? describe : describe.skip)('on the built pages (needs npm run build)', () => {
    it.each(builtBands)('%s: draws the band as built, with its number, its feature, its readers and its terms', (_slug, page, path) => {
      const html = path ? stripHtmlComments(readFileSync(path, 'utf-8')) : '';
      const entry = entryOf(page.slug);
      const band = buildDictionaryBand(page, entry.steps[entry.steps.length - 1]);
      const figure = html.match(/<figure\b[^>]*data-band="dictionary"[^>]*>([\s\S]*?)<\/figure>/)?.[1] ?? '';
      const read = (pattern: RegExp) => [...figure.matchAll(pattern)].map(([, value]) => value.replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim());
      expect(read(/<span class="eb-n"[^>]*>([^<]*)<\/span>/g)).toEqual([String(band.feature.n)]);
      expect(read(/<span\b[^>]*data-band-feature[^>]*>([^<]*)<\/span>/g)).toEqual([band.feature.title]);
      expect(read(/<p\b[^>]*data-band-name[^>]*>([^<]*)<\/p>/g)).toEqual([band.entry.name]);
      expect(read(/<p\b[^>]*data-band-note[^>]*>([^<]*)<\/p>/g)).toEqual([band.entry.note]);
      expect([...figure.matchAll(/<div\b[^>]*data-band-term="([a-z]+)"[^>]*>[\s\S]*?<bdi\b[^>]*>([^<]*)<\/bdi>/g)].map(([, code, term]) => `${code}:${term}`)).toEqual(band.entry.groups.flatMap((group) => group.terms.map((term) => `${term.language.code}:${term.term}`)));
      expect([...figure.matchAll(/<span\b[^>]*data-band-who[^>]*>([\s\S]*?)<\/span>/g)].map(([, who]) => stripTags(who).trim())).toEqual(band.readers.map((reader) => reader.who));
      const blocks = codeBlocks(figure);
      expect(blocks.map((block) => [block.code, block.lines[0], block.text[0], block.marked.join(' ')])).toEqual(band.readers.map((reader) => [reader.language.code, reader.line, lineText(reader.segments), reader.segments.filter((segment) => segment.marked).map((segment) => segment.text).join(' ')]));
      expect(stripTags(figure.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '')).toBe(band.caption);
    });
  });

  // The words of a band describe an example on a page that is not released.
  const bandWords = Object.entries(JSON.parse(JSON.stringify(BAND_WORDS, (_key, value) => (typeof value === 'function' ? (value as (...parts: unknown[]) => string)('x', 'y', 1, ['a', 'b']) : value))) as Record<string, unknown>).flatMap(([key, value]) => strings(value, key));
  it.each(bandWords.filter(([, value]) => !/^\d+$/.test(value)))('%s follows the copy rules, and claims nothing a customer can do', (_path, value) => {
    expect(value.trim()).not.toBe('');
    expect(value, 'no em dash or en dash').not.toMatch(/[\u2014\u2013]/);
    expect(value, 'no exclamation mark').not.toContain('!');
    expect(value, 'localization, never translation').not.toMatch(/translat/i);
    expect(value).not.toMatch(NOT_RELEASED_CLAIMS);
    expect(value).not.toMatch(/\btry it\b/i);
  });
});

// The Legesher Map page (CORE-3097) has two pictures of its own in place of the plan steps and the
// file view. They are held to the same single source as every other view: the example file.
describe('the pictures of the Legesher Map page', () => {
  const page = LEGESHER_MAP;
  const views = buildMapViews();
  const expected = expectedOf(page);
  const words = MAP_WORDS.vocabulary;
  const packageTokens = fileTokens(WHOLE_FILE).filter((token) => token.cats.includes('pk'));
  const [dictionary, vocabulary] = views.bands;

  it('is the registered page, not released, and shows every word the example holds for its plan', () => {
    expect(FEATURE_PAGES).toContain(page);
    expect(page.availability).toBe('not-released');
    expect(page.live).toBeUndefined();
    expect(page.find).toBeUndefined();
    // The plan steps keep its steps behind switches that are off: it could not be drawn as live.
    expect(expected.steps.filter((step) => step.needs && !PLAN_STEP_FLAGS[step.needs]).length).toBeGreaterThan(0);
    // Its pictures localize everything the plans localize today, and the package's names.
    expect(expected.on).toContain('pk');
    expect(expected.on).toContain('rg');
    expect([...views.model.on].sort()).toEqual([...expected.on].sort());
    expect(views.reader.code).toBe(page.shown);
    expect(views.reader.native).toBe(LANGUAGES.example);
    expect(views.teammate.native).toBe(LANGUAGES.teammate);
    expect(views.fileName).toBe(FILE_NAME);
  });

  it('names its two features with their numbers and their rows of the feature table', () => {
    const numbered = (id: string) => ({ n: stepOf(id).feature, title: stepOf(id).row });
    expect(vocabulary.feature).toEqual(numbered('package-vocabulary'));
    expect(views.vocabulary.feature).toEqual(numbered('package-vocabulary'));
    expect(dictionary.feature).toEqual(numbered('shared-code-dictionary'));
    const rows = COMPARE.groups.flatMap((group) => group.rows.map((row) => row.feature));
    expect(rows).toContain(vocabulary.feature.title);
    expect(rows).toContain(dictionary.feature.title);
    expect(entryOf(page.slug).steps).toEqual(['package-vocabulary', 'shared-code-dictionary']);
  });

  // The band for your own code is the Organization registry page's band, built by the same
  // function from the same words: one place holds it for both pages.
  it('shows for your own code the band the Organization registry page shows', () => {
    expect(views.bands.map((band) => band.key)).toEqual(['dictionary', 'vocabulary']);
    expect(dictionary).toEqual(buildDictionaryBand(page, 'shared-code-dictionary'));
    const others = FEATURE_PAGES.filter((other) => other !== page && other.notReleased?.hero.kind === 'view' && expectedOf(other).on.includes('rg'));
    expect(others.length, 'another page that shows the band').toBeGreaterThan(0);
    for (const other of others) {
      const theirs = buildDictionaryBand(other, entryOf(other.slug).steps[0]);
      expect({ ...theirs, feature: dictionary.feature, caption: dictionary.caption }, other.slug).toEqual(dictionary);
    }
    expectBand(dictionary, page, BAND_WORDS.dictionary.line, (token) => token.en === BAND_WORDS.dictionary.name);
  });

  it('vocabulary: lists each name of the package in the file once, as the example file holds it, beside the line that calls it', () => {
    expect(views.vocabulary.module).toBe(PACKAGE.module);
    expect(views.vocabulary.packageName).toBe(PACKAGE.name);
    const names = [...new Map(packageTokens.map((token) => [token.en, token])).values()];
    expect(names.length).toBeGreaterThan(1);
    expect(views.vocabulary.rows.map((row) => [row.written, ...row.terms.map((term) => `${term.language.code}:${term.term}`)])).toEqual(names.map((token) => [token.en, ...page.languages.slice(1).map((code) => `${code}:${expected.wordOf(token, code)}`)]));
    for (const row of views.vocabulary.rows) {
      // A function by its place in the module, an argument by the function that takes it.
      expect(row.inPackage === `${PACKAGE.module}.${row.written}` || new RegExp(`^[a-z_]+\\(${row.written}=\\)$`).test(row.inPackage), row.inPackage).toBe(true);
      expect(row.terms.find((term) => term.language.code === 'hi')!.term).toMatch(DEVANAGARI);
    }
    // The band: the module, each name under the name the package gave it, and the line that calls the package.
    expectBand(vocabulary, page, words.line, (token) => token.cats.includes('pk'));
    expect(vocabulary.readers[0].segments.filter((segment) => segment.marked).length).toBeGreaterThan(0);
    expect(vocabulary.label).toBe(words.label);
    expect(vocabulary.entry.name).toBe(PACKAGE.module);
    expect(PACKAGE.name).toContain(vocabulary.entry.label);
    expect(vocabulary.entry.note).toBe(words.note);
    expect(vocabulary.entry.groups).toEqual(views.vocabulary.rows.map((row) => ({ heading: words.inPackage, written: row.written, terms: row.terms })));
  });

  it('packages: shows the whole file as written and in the reader\'s language, with the package\'s names marked', () => {
    const { before, after, hover } = views.packages;
    expect(before.language.code).toBe(SOURCE_LANGUAGE);
    expect(after.language.code).toBe(views.reader.code);
    expect(`${before.lines.map(lineText).join('\n')}\n`).toBe(fileText());
    expect(`${after.lines.map(lineText).join('\n')}\n`).toBe(expected.viewed(after.language.code));
    expect(before.lines.flat().filter((segment) => segment.marked).map((segment) => segment.text)).toEqual(packageTokens.map((token) => token.en));
    expect(after.lines.flat().filter((segment) => segment.marked).map((segment) => segment.text)).toEqual(packageTokens.map((token) => expected.wordOf(token, after.language.code)));
    expect(before.lines.flat().filter((segment) => segment.word)).toEqual([]);
    // What a hover will show: a localized name of the call, and the name the package gave it.
    const called = fileTokens([hover.line, hover.line]).filter((token) => token.cats.includes('pk'));
    expect(hover.line).toBe(words.line);
    expect(called.map((token) => expected.wordOf(token, after.language.code))).toContain(hover.localized);
    expect(hover.original).toBe(`${PACKAGE.module}.${called.find((token) => expected.wordOf(token, after.language.code) === hover.localized)!.en}`);
  });

  // The words of the pictures describe a feature that is not released, on a page about a map.
  const viewWords = Object.entries(JSON.parse(JSON.stringify(MAP_WORDS, (_key, value) => (typeof value === 'function' ? (value as (...parts: unknown[]) => string)('x', 'y', 1, ['a', 'b']) : value))) as Record<string, unknown>).flatMap(([key, value]) => strings(value, key));

  it.each(viewWords.filter(([, value]) => !/^\d+$/.test(value)))('%s follows the copy rules, and claims nothing a customer can do', (path, value) => {
    expect(value.trim()).not.toBe('');
    expect(value, 'no em dash or en dash').not.toMatch(/[\u2014\u2013]/);
    expect(value, 'no exclamation mark').not.toContain('!');
    expect(value, 'localization, never translation').not.toMatch(/translat/i);
    expect(value).not.toMatch(/\b(?:plainly|deliberately|seamless|robust|unlock|effortless)/i);
    expect(value).not.toMatch(NOT_RELEASED_CLAIMS);
    expect(value).not.toMatch(/\btry it\b/i);
    expect(value).not.toMatch(COMMAND_LINE);
    if (/heading$/.test(path) && value.includes(' ')) expect(value.split(' ').slice(1).some((word) => /^[a-z]/.test(word)), 'a heading is in sentence case').toBe(true);
  });

  // The feature is not released: a point says what will be so, never what is.
  it.each(MAP_WORDS.packages.points.map((point) => [point.title, point] as const))('"%s" is said in the future tense, title and text', (_title, point) => {
    expect(point.title).toMatch(/\bwill\b/);
    expect(point.text('x')).toMatch(/\bwill\b/);
  });

  // The built page: each code block of the two pictures, read back out of the HTML, is the example
  // file's own lines; and the two pictures sit where the page says they do.
  const builtMap = [`features/${page.slug}/index.html`, `features/${page.slug}.html`].map((path) => join(output, path)).find(existsSync);
  (builtMap || process.env.CI ? describe : describe.skip)('on the built page (needs npm run build)', () => {
    const html = builtMap ? stripHtmlComments(readFileSync(builtMap, 'utf-8')) : '';
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const blocks = codeBlocks(main);

    it('holds every code block of the pictures, line for line, as the example file reads', () => {
      // Two readers in each of the two bands, and the file as written and in the reader's language.
      expect(blocks.map((block) => `${block.code}:${block.lines.join('-')}`)).toEqual([
        ...[BAND_WORDS.dictionary.line, words.line].flatMap((line) => [views.reader.code, views.teammate.code].map((code) => `${code}:${line}-${line}`)),
        `${SOURCE_LANGUAGE}:1-${WHOLE_FILE[1]}`,
        `${views.reader.code}:1-${WHOLE_FILE[1]}`,
      ]);
      for (const block of blocks) {
        const alone = block.lines[0] === block.lines[1];
        expect(block.text, `${block.code}:${block.lines.join('-')}`).toEqual(excerpt(expected.viewed(block.code), block.lines, alone));
        expect(block.attributes).toContain('dir="ltr"');
        expect(block.attributes).toContain('tabindex="0"');
        expect(block.attributes).toMatch(/aria-label="[^"]+"/);
        // Each word the language changed is in an isolate of its own, and each marked word is one of them.
        const changed = fileTokens(block.lines).map((token) => [token, expected.wordOf(token, block.code)] as const);
        const marks = block.lines[0] === BAND_WORDS.dictionary.line && alone ? changed.filter(([token]) => token.en === BAND_WORDS.dictionary.name) : changed.filter(([token]) => token.cats.includes('pk'));
        expect(block.marked).toEqual(marks.map(([, word]) => word));
        expect(block.isolated).toEqual(changed.filter(([token, word]) => word !== token.en || marks.some(([marked]) => marked === token)).map(([, word]) => word));
      }
    });

    it('shows the first picture in the hero, says under it that the example was written by hand, and shows the second as a section before the plans', () => {
      const order = ['data-hero-view', 'data-map-entries', 'data-band="dictionary"', 'data-band="vocabulary"', 'data-by-hand', 'data-map-packages', 'data-map-vocabulary', 'data-map-points', 'data-feature-plans', 'data-feature-contact'].map((mark) => main.indexOf(mark));
      expect(order.every((at) => at > -1)).toBe(true);
      expect(order).toEqual([...order].sort((a, b) => a - b));
      expect(main).not.toMatch(/data-feature-find|data-plan-steps|data-lang-switch/);
      expect(decode(stripTags(main.match(/<h2\b[^>]*id="map-packages-heading"[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''))).toBe(MAP_WORDS.packages.heading);
      expect(decode(stripTags(main.match(/<p\b[^>]*data-map-lead[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ''))).toBe(MAP_WORDS.packages.lead(PACKAGE.name));
      // The section before the plans leaves the gap above them, so the plans block adds none of its own.
      const plansTag = main.match(/<section\b[^>]*id="plans"[^>]*>/)?.[0] ?? '';
      expect(plansTag).toContain('data-feature-plans');
      expect(plansTag).not.toMatch(/\bp[ty]-\d/);
      expect(main.match(/<section\b[^>]*data-map-packages[^>]*>/)?.[0] ?? '').toMatch(/class="[^"]*\bpy-16\b/);
    });

    it('draws the band for a package as built: its number, its feature, the module, each name and its words, and who reads each line', () => {
      const figure = main.match(/<figure\b[^>]*data-band="vocabulary"[^>]*>([\s\S]*?)<\/figure>/)?.[1] ?? '';
      const read = (pattern: RegExp) => [...figure.matchAll(pattern)].map(([, value]) => decode(value).trim());
      expect(read(/<span class="eb-n"[^>]*>([^<]*)<\/span>/g)).toEqual([String(vocabulary.feature.n)]);
      expect(read(/<span\b[^>]*data-band-feature[^>]*>([^<]*)<\/span>/g)).toEqual([vocabulary.feature.title]);
      expect(read(/<p\b[^>]*data-band-name[^>]*>([^<]*)<\/p>/g)).toEqual([PACKAGE.module]);
      expect(read(/<p\b[^>]*data-band-note[^>]*>([^<]*)<\/p>/g)).toEqual([words.note]);
      const groups = [...figure.matchAll(/<dl\b[^>]*data-band-group="([^"]*)"[^>]*>([\s\S]*?)<\/dl>/g)].map(([, written, inner]) => ({
        written: decode(written),
        heading: decode(stripTags(inner.match(/<dt\b[^>]*>([\s\S]*?)<\/dt>/)?.[1] ?? '')),
        shown: decode(stripTags(inner.match(/<dd\b[^>]*>([\s\S]*?)<\/dd>/)?.[1] ?? '')),
        terms: [...inner.matchAll(/<div\b[^>]*data-band-term="([a-z]+)"[^>]*>[\s\S]*?<bdi\b[^>]*>([^<]*)<\/bdi>/g)].map(([, code, term]) => `${code}:${decode(term)}`),
      }));
      expect(groups).toEqual(views.vocabulary.rows.map((row) => ({ written: row.written, heading: words.inPackage, shown: row.written, terms: row.terms.map((term) => `${term.language.code}:${term.term}`) })));
      expect([...figure.matchAll(/<span\b[^>]*data-band-who[^>]*>([\s\S]*?)<\/span>/g)].map(([, who]) => stripTags(who).trim())).toEqual([BAND_WORDS.you, BAND_WORDS.teammate]);
      expect(decode(stripTags(figure.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? ''))).toBe(vocabulary.caption);
      // The heading over a name stays on one line: in a narrow card the name moves under it whole.
      const headings = [...figure.matchAll(/<dt\b([^>]*)>([^<]*)<\/dt>/g)].filter(([, , said]) => decode(said) === words.inPackage);
      expect(headings).toHaveLength(views.vocabulary.rows.length);
      for (const [, attributes] of headings) expect(attributes).toMatch(/class="[^"]*\bwhitespace-nowrap\b/);
    });

    it('lists the package\'s vocabulary as a table, one row to a name, and what a hover will show', () => {
      const table = main.slice(main.indexOf('data-map-vocabulary'), main.indexOf('data-map-points'));
      const head = [...table.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map(([, cell]) => decode(cell));
      expect(head).toEqual([words.inPackage, MAP_WORDS.packages.written, ...views.vocabulary.rows[0].terms.map((term) => term.language.native)]);
      const rows = [...table.matchAll(/<tr\b[^>]*data-map-row="([^"]*)"[^>]*>([\s\S]*?)<\/tr>/g)].map(([, written, inner]) => [decode(written), ...[...inner.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, cell]) => decode(stripTags(cell)))]);
      expect(rows).toEqual(views.vocabulary.rows.map((row) => [row.written, row.inPackage, row.written, ...row.terms.map((term) => term.term)]));
      expect(table).toMatch(/<caption\b[^>]*>[^<]+<\/caption>/);
      expect(decode(stripTags(table))).toContain(views.vocabulary.feature.title);
      const hover = decode(stripTags(main.match(/<div\b[^>]*data-map-hover[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '')).replace(/\s+/g, ' ');
      expect(hover).toContain(`${views.packages.hover.localized} ${MAP_WORDS.packages.is} ${views.packages.hover.original}`);
      expect(hover).toContain(MAP_WORDS.packages.hover(views.packages.hover.line));
    });

    // A point about a feature that is not released starts with a dot. A check mark would read as done.
    it('draws its three points with their words, each after a dot and none after a check mark or any other drawing', () => {
      const list = main.match(/<ul\b[^>]*data-map-points[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? '';
      const points = [...list.matchAll(/<li\b[^>]*data-map-point[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => ({
        title: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')),
        text: decode(stripTags(inner.match(/<\/strong>\s*<span\b[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '')),
        dots: (inner.match(/<span class="mp-dot"[^>]*aria-hidden="true"[^>]*><\/span>/g) ?? []).length,
        drawn: (inner.match(/<svg\b|<img\b|<path\b/g) ?? []).length,
      }));
      expect(points).toEqual(MAP_WORDS.packages.points.map((point) => ({ title: point.title, text: point.text(PACKAGE.module), dots: 1, drawn: 0 })));
      expect(decode(stripTags(list))).not.toMatch(/[\u2713\u2714\u2705\u2611]/);
    });

    it('draws nothing that can be clicked in the pictures, and loads no script for them', () => {
      const pictures = main.slice(main.indexOf('data-hero-view'), main.indexOf('data-feature-plans'));
      expect(pictures.length).toBeGreaterThan(2000);
      expect(pictures.match(/<(?:button|a|input|select)\b/g) ?? []).toEqual([]);
      expect(pictures).not.toMatch(/<script\b|\sstyle="|\son[a-z]+="/);
    });
  });
});

// Nothing about a free map, anywhere. The map is a Team and Enterprise feature; no page, card or
// sentence says or suggests a part of it costs nothing. Like the list of claims, this list is a
// floor, not proof: it catches the words it names.
describe('nothing about a free map', () => {
  const FREE = /\bfree(?:ly|bie)?\b|\bcomplimentary\b|\bgratis\b|\b(?:zero|no|without) (?:cost|charge)\b|\bcosts? nothing\b|\bon (?:every|all|any) plans?\b|\bfor every plan\b/i;
  const map = FEATURE_CATALOG.find((entry) => entry.steps.some((id) => /Legesher Map/.test(stepOf(id).title)))!;
  /** Each place a text names the map, with the words round it. */
  const nearMap = (said: string) => said.split(' | ').flatMap((piece) => [...piece.matchAll(/\bmap\b/gi)].map((match) => piece.slice(Math.max(0, match.index - 160), match.index + 160)));

  it('finds the map in the catalog by its steps, and knows the words it looks for', () => {
    expect(map, 'the group whose steps the plan steps name "(Legesher Map)"').toBeDefined();
    expect(map.slug).toBe(LEGESHER_MAP.slug);
    for (const said of ['a free reader', 'The map is on every plan.', 'Complimentary for readers', 'at zero cost', 'at no charge', 'gratis', 'It costs nothing.', 'on all plans']) expect(FREE.test(said), said).toBe(true);
    expect(FREE.test('Your files will run anywhere')).toBe(false);
    expect(nearMap('The Legesher Map is here | a map | nothing')).toHaveLength(2);
  });

  it('says nothing of the kind in the catalog entry that every feature page shows as a card', () => {
    expect(`${map.name} ${map.text}`).not.toMatch(FREE);
  });

  const mapWords = [
    ...strings(LEGESHER_MAP).filter(([path]) => !path.endsWith('.href')),
    ...Object.entries(JSON.parse(JSON.stringify({ ...MAP_WORDS, band: BAND_WORDS }, (_key, value) => (typeof value === 'function' ? (value as (...parts: unknown[]) => string)('x', 'y', 1, ['a']) : value))) as Record<string, unknown>).flatMap(([key, value]) => strings(value, `pictures.${key}`)),
  ];
  it.each(mapWords)('says nothing of the kind in %s', (_path, value) => {
    expect(value).not.toMatch(FREE);
  });

  it('includes the map in Team and Enterprise only, as the feature table does', () => {
    expect(plansIncluding(map)).toEqual(['team']);
    expect([...LEGESHER_MAP.plans.includedIn]).toEqual(['team']);
  });

  const builtPages = FEATURE_PAGES.map((page) => [page.slug, [`features/${page.slug}/index.html`, `features/${page.slug}.html`].map((path) => join(output, path)).find(existsSync)] as const);
  const haveAll = builtPages.every(([, path]) => path);
  (haveAll || process.env.CI ? describe : describe.skip)('on the built pages (needs npm run build)', () => {
    // The whole built document: every word in it, in sight or not, its head (title, description,
    // the social tags), and each aria-label, title, alt and placeholder.
    it('the Legesher Map page holds no such word, in its words, its head or an attribute', () => {
      const path = builtPages.find(([slug]) => slug === LEGESHER_MAP.slug)![1];
      const said = everythingSaid(path ? stripHtmlComments(readFileSync(path, 'utf-8')) : '');
      expect(said.length).toBeGreaterThan(1000);
      expect(said).toContain(buildFeaturePage(LEGESHER_MAP).meta.description);
      expect(said.match(new RegExp(FREE.source, 'gi')) ?? []).toEqual([]);
    });

    // Every other feature page names the map: as a card under the page, and beside the file on a
    // page of its plan. A page about a feature of every plan may say so of its own feature, so
    // these pages are read where they name the map: the card and the list entry whole, with their
    // attributes, and the words round each place the document, its head or an attribute says "map".
    it.each(builtPages.filter(([slug]) => slug !== LEGESHER_MAP.slug))('%s: holds no such word where it names the map, in its words, its head or an attribute', (_slug, path) => {
      const html = path ? stripHtmlComments(readFileSync(path, 'utf-8')) : '';
      const cards = [...html.matchAll(/<li\b[^>]*data-more-card[^>]*>[\s\S]*?<\/li>/g), ...html.matchAll(/<(a|button|div)\b[^>]*data-also[^>]*>[\s\S]*?<\/\1>/g)].map(([card]) => everythingSaid(card)).filter((card) => card.includes(map.name));
      expect(cards.length, 'the page names the map').toBeGreaterThan(0);
      for (const card of cards) expect(card.match(FREE), card).toBeNull();
      const near = nearMap(everythingSaid(html));
      expect(near.length).toBeGreaterThanOrEqual(cards.length);
      for (const words of near) expect(words.match(FREE), words).toBeNull();
    });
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
    const features = model.features.map((feature) => element({ 'data-feature': feature.category! }));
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

  // The script works on the file view; a page without one gives it nothing to do.
  describe.each(pages.filter(([, page]) => page.find))('%s', (_slug, page) => {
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
      // A page with one feature has no other to tap: the second tap is on the same one.
      const last = dom.features.length - 1;
      if (last > 0) {
        dom.features[last].click();
        expect(held()).toEqual(dom.features.map((_, i) => (i === last ? 'true' : 'false')));
      }
      dom.features[last].click();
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
      // Another feature of the page, where it has one.
      if (dom.features.length > 1) {
        dom.features[dom.features.length - 1].fire(type);
        expect(dom.held()).toEqual(none);
        dom.features[0].click();
      }
      // A link in the list marks its words too, so it lets go of a held feature the same way.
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

/**
 * Everything a person can meet in a built page, as one text: the words of the
 * document (its title and every text node, in sight or not), and the
 * attributes that are read out or shown: the description and the social tags
 * in the head, and each aria-label, title, alt and placeholder. Scripts and
 * styles are not words, and the Content Security Policy is not prose.
 */
function everythingSaid(html: string): string {
  const words = swapAll(html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/g, ' '), /<[^>]*>/g, ' ');
  const head = [...html.matchAll(/<meta\b[^>]*\b(?:name|property)="[^"]*"[^>]*\bcontent="([^"]*)"/g)].map(([, content]) => content);
  const attributes = [...html.matchAll(/\s(?:aria-label|title|alt|placeholder)="([^"]*)"/g)].map(([, value]) => value);
  return [words, ...head, ...attributes]
    .join(' | ')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

/**
 * Every block of code that plays nothing in a stretch of a built page: the
 * language and lines it says it shows, and what it holds.
 */
function codeBlocks(html: string) {
  const unescape = (value: string) => value.replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return [...html.matchAll(/<div\b([^>]*)data-view-code="([a-z]+):(\d+)-(\d+)"([^>]*)>((?:\s*<div\b[^>]*data-line[^>]*>[\s\S]*?<\/div>)+)/g)].map(([, before, code, from, to, after, inner]) => ({
    code,
    lines: [Number(from), Number(to)] as const,
    attributes: before + after,
    text: [...inner.matchAll(/<div\b[^>]*data-line[^>]*>([\s\S]*?)<\/div>/g)].map(([, line]) => unescape(stripTags(line))),
    marked: [...inner.matchAll(/<bdi\b[^>]*data-marked[^>]*>([^<]*)<\/bdi>/g)].map(([, word]) => unescape(word)),
    isolated: [...inner.matchAll(/<bdi\b[^>]*>([^<]*)<\/bdi>/g)].map(([, word]) => unescape(word)),
  }));
}

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** The opening tags of the elements that enclose a place in a page, outermost first. */
function enclosing(html: string, at: number): string[] {
  const open: { name: string; tag: string }[] = [];
  for (const [tag, closing, name, , selfClosing] of html.slice(0, at).matchAll(/<(\/?)([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>/g)) {
    if (VOID_ELEMENTS.has(name.toLowerCase()) || selfClosing) continue;
    if (!closing) open.push({ name, tag });
    else {
      const from = open.map((element) => element.name).lastIndexOf(name);
      if (from > -1) open.length = from;
    }
  }
  return open.map((element) => element.tag);
}
/** Whether an opening tag takes its element out of sight, or out of a screen reader's reach: by a class, with or without a variant, or by an attribute. */
const hides = (tag: string) =>
  (tag.match(/\bclass="([^"]*)"/)?.[1] ?? '').split(/\s+/).some((name) => /^(?:[a-z0-9-]+:)*(?:hidden|sr-only|invisible|opacity-0|collapse)$/.test(name)) || /\s(?:hidden|inert)(?:[\s=>]|$)|aria-hidden="true"|\sstyle="/.test(tag);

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
    const expected = expectedOf(page);
    const cta = page.live?.cta;
    /** The file view, on a page that has one. */
    const fileView = page.find;
    // Read only when the page was built: a skipped suite still collects. In CI
    // a missing page reads as empty, and the first check below fails by name.
    const path = builtPath(page);
    const html = path ? stripHtmlComments(readFileSync(path, 'utf-8')) : '';
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    // The plan steps' own markup runs from its root to its script; plan-steps.test.ts guards what is in it.
    // A page that is not released has no mount: all of <main> is the page's own.
    const mountStart = main.search(/<div\b[^>]*data-plan-steps/);
    const mountEnd = main.indexOf('/scripts/plan-steps.js');
    const mounted = mountStart > -1 && mountEnd > mountStart;
    const mount = mounted ? main.slice(mountStart, mountEnd) : '';
    const own = mounted ? main.slice(0, mountStart) + main.slice(mountEnd) : main;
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

    /** The list beside the file, down to the end of its section. */
    const listBesideFile = () => {
      const find = section('data-feature-find');
      return find.slice(find.search(/<div\b[^>]*data-breakdown/));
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
      expect(decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '')).toBe(model.meta.title);
      expect(decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '')).toBe(model.meta.description);
    });

    it('carries no inline style or handler, and loads its script as a file after the content', () => {
      expect(main).not.toMatch(/\sstyle="/);
      expect(main).not.toMatch(/\son[a-z]+="/);
      const after = html.slice(html.indexOf('</main>'));
      expect(after).toMatch(/<script src="\/scripts\/feature-page\.js"><\/script>/);
      expect(own.match(/<script\b/g) ?? []).toEqual([]);
    });

    if (model.hero.kind === 'steps') {
      it('mounts the plan steps once, with the steps of the page', () => {
        expect(main.match(/<div\b[^>]*data-plan-steps/g)?.length).toBe(1);
        const buttons = [...mount.matchAll(/<button\b[^>]*data-step-button="([^"]+)"[^>]*>/g)].map(([tag, id]) => ({ id, n: tag.match(/data-n="(\d+)"/)?.[1] }));
        const only = model.hero.kind === 'steps' ? model.hero.only : [];
        const steps = buildPlanSteps(PLAN_STEP_FLAGS, { only }).steps;
        expect(buttons).toEqual(steps.map((step) => ({ id: step.id, n: String(step.n) })));
        expect(JSON.parse(decode(mount.match(/data-frames="([^"]*)"/)?.[1] ?? '[]'))).toEqual(buildPlanSteps(PLAN_STEP_FLAGS, { only }).frames);
      });
    }

    // The hero's badges show a digit only where the plan steps' number is the page's feature number.
    // A hero that plays nothing has no badges, and its grid says what it holds.
    it('shows a number in the hero\'s badges exactly where it is the feature\'s number', () => {
      const grid = main.match(/<div\b[^>]*data-hero="([a-z]+)"[^>]*>/);
      expect(grid?.[1]).toBe(model.hero.kind);
      const unnumbered = /class="[^"]*\bfp-hero-unnumbered\b/.test(grid?.[0] ?? '');
      expect(unnumbered).toBe(model.hero.kind === 'steps' && !model.hero.numbered);
      if (model.hero.kind !== 'steps') return;
      // The digits the component wrote, and the page's own feature numbers beside the file.
      const badges = [...mount.matchAll(/<button\b[^>]*data-step-button="([^"]+)"[^>]*data-n="(\d+)"/g)].map(([, id, n]) => [id, Number(n)] as const).filter(([id]) => model.features.some((feature) => feature.id === id));
      expect(badges.length).toBe(model.features.length);
      expect(badges.every(([id, n]) => model.features.find((feature) => feature.id === id)!.n === n)).toBe(!unnumbered);
      // The component hides its badges from a screen reader itself, so no reader hears a second number.
      expect([...mount.matchAll(/<span class="ps-num"([^>]*)>/g)].every(([, attributes]) => attributes.includes('aria-hidden="true"'))).toBe(true);
    });

    // A live page plays its steps; a page that is not released plays nothing.
    it('has a plan steps mount exactly when it is live', () => {
      expect(mounted).toBe(model.released);
      expect(mounted).toBe(model.hero.kind === 'steps');
      expect(/<div\b[^>]*data-hero-view/.test(own)).toBe(model.hero.kind === 'view');
      expect(/<figure\b[^>]*data-hero-file/.test(own)).toBe(model.hero.kind === 'file');
      if (!mounted) expect(html).not.toMatch(/data-plan-steps|plan-steps\.js|ps-terminal/);
    });

    it('names its plan, its group of the feature table and its place among the features', () => {
      const label = decode(stripTags(own.match(/<p\b[^>]*data-plan-label[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '')).replace(/\s+/g, ' ').trim();
      // A page that is not released says so in the same line, before anything else is read.
      expect(label).toBe(`${model.plan.name} · ${model.group}${model.released ? '' : ` ${WORDS.notReleased}`}`);
      expect(main.match(/<main\b[^>]*>/)![0]).toContain(`data-availability="${page.availability}"`);
      const crumbs = [...(own.match(/<nav\b[^>]*data-breadcrumb[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '').matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)];
      expect(crumbs.filter(([, attributes]) => !attributes.includes('aria-hidden')).map(([, , inner]) => decode(stripTags(inner)).trim())).toEqual([OVERVIEW.name, model.entry.name]);
      // The overview is a link only when it has an address.
      expect(/<a\b/.test(crumbs[0][2])).toBe(OVERVIEW.href !== undefined);
      expect(crumbs[crumbs.length - 1][1]).toContain('aria-current="page"');
    });

    if (fileView) {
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
    }

    if (fileView) {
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
    }

    if (fileView) {
      it.each(page.languages.map((code) => [code]))('holds the file in %s, line for line, as its source does', (code) => {
        const find = figures.find((figure) => figure.kind === 'find')!;
        expect(linesIn(find.inner).map((line) => read(line, code))).toEqual(excerpt(expected.viewed(code), fileView.lines));
        const pane = figures.find((figure) => figure.pane === code);
        expect(pane !== undefined, 'a pane for the language exactly when the page has a before and after').toBe(page.compare !== undefined);
        if (!pane || !page.compare) return;
        expect(pane.kind).toBe(code === SOURCE_LANGUAGE ? 'before' : 'after');
        expect(linesIn(pane.inner).map((line) => read(line))).toEqual(excerpt(expected.inPanes(code), page.compare.lines, true));
        const language = model.languages.find((candidate) => candidate.code === code)!;
        expect(decode(stripTags(pane.inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? ''))).toBe(code === SOURCE_LANGUAGE ? WORDS.before : WORDS.after(language.english));
        expect(decode(stripTags(pane.inner))).toContain(`${FILE_NAME} · ${language.native}`);
      });
    }

    if (fileView) {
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
    }

    if (fileView) {
      it('lists each feature as a button with its number, its row of the feature table and its words', () => {
        const breakdown = listBesideFile();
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
        expect(pairs).toEqual(pairs.map(({ term }) => ({ term, beside: term, words: page.languages.slice(1).map((code) => [code, expected.standsFor(code, fileView.lines, term)]) })));
        // The plan's other groups: a link only where the page exists.
        const also = [...breakdown.matchAll(/<(a|button|div)\b([^>]*)data-also[^>]*>([\s\S]*?)<\/\1>/g)].map(([, tag, attributes, inner]) => ({ tag, href: attributes.match(/href="([^"]*)"/)?.[1], name: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')) }));
        expect(also).toEqual(model.also.map((other) => ({ tag: other.href ? 'a' : other.category ? 'button' : 'div', href: other.href, name: other.name })));
        expect(decode(stripTags(own.match(/<p\b[^>]*data-kept[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ''))).toBe(fileView.kept ?? '');
      });
    }

    // Words written by hand are named as such once, beside the example, and nowhere on a page that shows none.
    it('says once that the example words were written by hand, where it shows any', () => {
      const byHand = [...own.matchAll(/<p\b[^>]*data-by-hand[^>]*>([\s\S]*?)<\/p>/g)].map(([, inner]) => decode(stripTags(inner)));
      expect(byHand).toEqual(model.byHand ? [model.byHand] : []);
      expect(decode(stripTags(own)).split('written by hand').length - 1).toBe(model.byHand ? model.byHand.split('written by hand').length - 1 : 0);
      if (!model.byHand) return;
      // Beside the file view where the page has one; under the hero's picture where it does not.
      const heroEnd = own.indexOf('</section>');
      expect(heroEnd).toBeGreaterThan(-1);
      const picture = own.search(/<div\b[^>]*data-hero-view/);
      const where = fileView ? section('data-feature-find') : picture > -1 ? own.slice(picture, heroEnd) : '';
      expect(where.includes('data-by-hand'), 'the sentence stands beside the example').toBe(true);
    });

    if (model.hero.kind !== 'steps') {
      // A hero that plays nothing: a picture. Every line of code in it is the example file's own,
      // as the page's views read it; nothing in it can be clicked; and it loads no script.
      it('shows in its hero only lines of the example file, in a picture with nothing to click', () => {
        const hero = own.slice(0, own.indexOf('</section>'));
        const blocks = codeBlocks(hero);
        expect(blocks.length).toBeGreaterThan(0);
        for (const block of blocks) {
          const alone = block.lines[0] === block.lines[1];
          expect(block.text, `${block.code}:${block.lines.join('-')}`).toEqual(excerpt(expected.viewed(block.code), block.lines, alone));
          expect(block.attributes).toContain('dir="ltr"');
          expect(block.attributes).toContain('tabindex="0"');
          expect(block.attributes).toMatch(/aria-label="[^"]+"/);
          // Each marked word is in an isolate, and so is each word the language changed.
          const changed = fileTokens(block.lines).map((token) => expected.wordOf(token, block.code)).filter((word, at) => word !== fileTokens(block.lines)[at].en);
          for (const word of [...changed, ...block.marked]) expect(block.isolated, word).toContain(word);
          expect(block.marked.length).toBeGreaterThan(0);
        }
        // The page's own file: the lines of the file view, in the language the page opens in, with the page's own words marked.
        if (model.hero.kind === 'file') {
          const { language, lines } = model.hero;
          expect(blocks.map((block) => [block.code, [...block.lines], block.text, block.marked])).toEqual([[language.code, [...fileView!.lines], lines.map(text), lines.flat().filter((segment) => segment.marked).map((segment) => segment.text)]]);
        }
        // The only things to click in the hero are its actions.
        const at = hero.search(/<(?:div\b[^>]*data-hero-view|figure\b[^>]*data-hero-file)/);
        expect(at, 'the hero holds its picture').toBeGreaterThan(-1);
        expect(hero.slice(at).match(/<(?:button|a|input|select)\b/g) ?? []).toEqual([]);
        expect(hero).not.toMatch(/<script\b/);
      });
    }

    if (!model.released) {
      // A page that is not released tells a visitor nothing they can do with the feature. These
      // read the whole built document: every word in it, in sight or not, the head (title,
      // description, the social tags), and each attribute a person can meet.
      const said = everythingSaid(html);

      it('mounts no plan steps, and holds no prompt and no command anywhere in its HTML', () => {
        expect(html).not.toMatch(/data-plan-steps|plan-steps\.js|data-steps-|ps-terminal/);
        expect(html).not.toMatch(/data-code-view="terminal"|data-command/);
        expect(section('data-feature-try')).toBe('');
        // A prompt is a dollar sign before a command. None is in the document, hidden or not.
        expect(said.match(/\$\s*\S+/g) ?? []).toEqual([]);
        expect(said).not.toMatch(COMMAND_LINE);
        expect(html).not.toContain(LINKS.cli);
      });

      it('holds no "Try It", in its words, its head or an attribute', () => {
        expect(said).not.toMatch(/\btry it\b/i);
        expect(html).not.toMatch(/href="#try"|id="try"/);
      });

      it('makes no claim that the feature can be used, in its words, its head or an attribute', () => {
        expect(said.length).toBeGreaterThan(500);
        expect(said).toContain(model.meta.description);
        expect(said.match(new RegExp(NOT_RELEASED_CLAIMS.source, 'gi')) ?? []).toEqual([]);
      });

      it('draws no check mark anywhere in its content', () => {
        // The two check marks the site draws, and the character.
        expect(main).not.toMatch(/d="M20 6 9 17l-5-5"|d="m7 12\.5 3\.2 3\.2L17 9"|data-check\b/);
        expect(said).not.toMatch(/[\u2713\u2714\u2705\u2611]/);
        // A plan's card holds words and nothing drawn (the arrow of the link beside them is no mark).
        for (const [card] of section('data-feature-plans').matchAll(/<li\b[^>]*data-part-of[^>]*>[\s\S]*?<\/li>/g)) expect(card).not.toMatch(/<svg\b/);
      });

      it('links to the app\'s sign-up nowhere, and offers no action but Contact Sales', () => {
        expect(html).not.toContain(LINKS.appSignup);
        const links = [...main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, inner]) => ({ href: decode(attributes.match(/href="([^"]*)"/)?.[1] ?? ''), button: /class="[^"]*inline-flex items-center justify-center/.test(attributes), label: decode(stripTags(inner)).trim() }));
        // Every button of the page is Contact Sales: under the lead, and where the page ends.
        const buttons = links.filter((link) => link.button);
        expect(buttons.map((link) => [link.label, link.href])).toEqual([
          [model.contact!.link.label, model.contact!.link.href],
          [model.contact!.link.label, model.contact!.link.href],
        ]);
        expect(main.match(/<button\b[^>]*>/g)?.every((tag) => /data-lang-option|data-feature/.test(tag)) ?? true, 'a button is a language or a feature of the file view').toBe(true);
        // Every other link is the comparison table or another feature page.
        const allowed = new Set([model.contact!.link.href, page.plans.link.href, ...model.more.map((card) => card.href), ...model.also.map((other) => other.href)].filter(Boolean));
        expect(links.map((link) => link.href).filter((href) => !allowed.has(href))).toEqual([]);
      });
    }

    // A group whose page is not released says so wherever a page names it: on its card under the
    // page, and beside the file on a page of its plan.
    it('marks every group that is not released, on its card and in the list beside the file', () => {
      const cards = [...section('data-feature-more').matchAll(/<li\b[^>]*data-more-card[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => ({
        name: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')),
        marks: [...inner.matchAll(/<span\b[^>]*data-card-not-released[^>]*>([^<]*)<\/span>/g)].map(([, mark]) => decode(mark)),
      }));
      expect(cards).toEqual(model.more.map((card) => ({ name: card.name, marks: card.notReleased ? [WORDS.notReleased] : [] })));
      // The list beside the file, on a page that has a file view.
      const beside = [...(fileView ? listBesideFile() : '').matchAll(/<(a|button|div)\b[^>]*data-also[^>]*>([\s\S]*?)<\/\1>/g)].map(([, , inner]) => ({
        name: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')),
        marks: [...inner.matchAll(/<span\b[^>]*data-card-not-released[^>]*>([^<]*)<\/span>/g)].map(([, mark]) => decode(mark)),
      }));
      expect(beside).toEqual((fileView ? model.also : []).map((other) => ({ name: other.name, marks: other.notReleased ? [WORDS.notReleased] : [] })));
    });

    if (model.byHand) {
      // The sentence that says the example was written by hand is there to be read. One that is
      // in the page and out of sight, or kept for screen readers alone, says it to no one.
      it('says in plain sight that the example words were written by hand', () => {
        const at = own.search(/<p\b[^>]*data-by-hand/);
        expect(at, 'the sentence is on the page').toBeGreaterThan(-1);
        const tag = own.slice(at, own.indexOf('>', at) + 1);
        expect(hides(tag), tag).toBe(false);
        const around = enclosing(own, at);
        expect(around.length).toBeGreaterThan(2);
        expect(around[0]).toMatch(/^<main\b/);
        expect(around.filter(hides)).toEqual([]);
        // The checks can tell: a hidden class, a variant of one, and the attribute.
        expect(hides('<p class="mx-3 sr-only" data-by-hand>')).toBe(true);
        expect(hides('<div class="lg:hidden">')).toBe(true);
        expect(hides('<div hidden>')).toBe(true);
        expect(hides('<p class="mx-3 text-sm" data-by-hand>')).toBe(false);
      });
    }

    it('gives every code view a caption, hides none from a screen reader, and reads each left to right', () => {
      // The template's own views, in order. A picture of the page's own ("view") is checked like the others below.
      expect(figures.length).toBeGreaterThan(0);
      expect(figures.map((figure) => figure.kind).filter((kind) => kind !== 'view')).toEqual([...(fileView ? ['find'] : []), ...(model.compare ? ['before', ...model.compare.after.map(() => 'after')] : []), ...(model.terminal ? ['terminal'] : [])]);
      for (const figure of figures) {
        expect(decode(stripTags(figure.inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '')).trim().length, figure.kind).toBeGreaterThan(5);
        expect(figure.inner, figure.kind).not.toContain('aria-hidden="true" data-code');
        const scroller = figure.inner.match(/<div\b[^>]*data-code[^>]*>/)?.[0] ?? '';
        expect(scroller, figure.kind).toContain('dir="ltr"');
        expect(scroller, figure.kind).not.toContain('aria-hidden');
        expect(scroller, figure.kind).toContain('tabindex="0"');
      }
      const caption = (inner: string) => decode(stripTags(inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? ''));
      if (fileView) expect(caption(figures.find((figure) => figure.kind === 'find')!.inner)).toBe(model.find.caption);
      // The page's own file in the hero tells a screen reader what it is: the file, its language and the plan.
      const heroFile = own.match(/<figure\b[^>]*data-hero-file[^>]*>([\s\S]*?)<\/figure>/)?.[1];
      expect(heroFile !== undefined).toBe(model.hero.kind === 'file');
      if (model.hero.kind === 'file') {
        expect(figures[0].inner).toBe(heroFile);
        expect(caption(heroFile!)).toBe(model.hero.caption);
      }
    });

    // Code reads left to right. A right-to-left word outside an isolate would
    // pull the punctuation beside it to its other side.
    it('keeps every right-to-left word in the code inside its own isolate', () => {
      const code = figures.map((figure) => figure.inner.slice(figure.inner.search(/<div\b[^>]*data-code/))).join('');
      // The check has something to bite on exactly when the page shows a right-to-left language.
      expect(RTL.test(code)).toBe(model.languages.some((language) => language.dir === 'rtl'));
      const outside = swapAll(code, ISOLATE);
      expect(outside.match(RTL), 'right-to-left text outside a <bdi>').toBeNull();
      // One right-to-left word to an isolate: two in one would swap places. (A comment written by
      // hand is one isolate of several words, in a language that reads left to right.)
      const isolates = [...code.matchAll(/<bdi\b[^>]*>([^<]*)<\/bdi>/g)].map(([, word]) => decode(word));
      expect(isolates.filter((word) => /\s/.test(word) && RTL.test(word))).toEqual([]);
      if (!expected.byHand) expect(isolates.filter((word) => /\s/.test(word))).toEqual([]);
      // The list beside the file sets each localized word apart too.
      const terms = swapAll(fileView ? listBesideFile() : '', ISOLATE);
      expect(terms.match(RTL)).toBeNull();
    });

    // In the after panes and the terminal, the words in isolates are exactly the words the language
    // changed, in the order they stand in the recorded file.
    it.each(page.languages.slice(1).map((code) => [code]))('sets apart in %s exactly the words the language changed', (code) => {
      const isolated = (inner: string) => [...inner.slice(inner.search(/<div\b[^>]*data-code/)).matchAll(/<bdi\b[^>]*>([^<]*)<\/bdi>/g)].map(([, word]) => decode(word));
      const pane = figures.find((figure) => figure.pane === code);
      if (page.compare) expect(isolated(pane!.inner)).toEqual(expected.setApartInPanes(code, page.compare.lines));
      else expect(pane).toBeUndefined();
      if (model.terminal?.language.code === code) expect(isolated(figures.find((figure) => figure.kind === 'terminal')!.inner)).toEqual(changedWords(code, WHOLE_FILE));
    });

    it.each(SCRIPT_SAMPLES.filter((sample) => page.languages.includes(sample.code)))('carries $what unchanged ($word)', ({ code, word }) => {
      // On the page wherever the recording holds it in the lines on show.
      const shown = [...excerpt(expected.viewed(code), fileView?.lines ?? WHOLE_FILE), ...(model.terminal?.language.code === code ? linesOf(printed(code)) : [])].join('\n');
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
      // A page that shows your own code also holds the example file's words for it, in the languages it lists.
      ...(expected.byHand ? page.languages.slice(1).flatMap((code) => runs(expected.viewed(code))) : []),
      ...PACK_LANGUAGES.flatMap((language) => runs(language.native)),
      '\u00B7',
    ]);

    it('holds no word outside ASCII that its sources do not hold, outside the plan steps mount', () => {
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
    // out by switch, not by `only`), so the mount on a page holds the Hindi of
    // steps the page does not show: for the first pages, the names, the
    // comment, the docstring or the organization term written by hand for the
    // Pro and Team steps. Each sits in an element that never shows there. The
    // component is not this change's to edit. When buildPlanSteps leaves out
    // what `only` leaves out, this passes, the ledger fails, and it becomes a
    // plain test (CORE-3100; see CLAUDE.md). A page whose views already show
    // every word the component builds has nothing left over, so there the
    // test is a plain one today.
    const builtWhatever = STEPS.filter((step) => step.category && (!step.needs || PLAN_STEP_FLAGS[step.needs])).map((step) => step.category!);
    const leftOver = builtWhatever.filter((category) => !expected.on.includes(category));
    const mountGuard = leftOver.length ? it.fails : it;
    if (model.hero.kind === 'steps') mountGuard(`holds no word outside ASCII that its sources do not hold, inside the plan steps mount${leftOver.length ? ' (ledger: CORE-3100, plan-steps.ts builds what `only` leaves out)' : ''}`, () => {
      const inMount = runs(decode(swapAll(mount.slice(mount.indexOf('>') + 1), /<[^>]*>/g, ' ')));
      expect(inMount.length).toBeGreaterThan(0);
      expect([...new Set(inMount.filter((run) => !recordedRuns.has(run)))]).toEqual([]);
    });

    if (cta?.kind === 'command') {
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
      const plans = section('data-feature-plans');
      const cards = [...plans.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)].map(([, attributes, inner]) => ({
        key: attributes.match(/data-plan="([a-z]+)"/)?.[1],
        included: attributes.match(/data-included="(true|false)"/)?.[1],
        name: decode(stripTags(inner.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/)?.[1] ?? '')),
        says: decode(stripTags(inner.match(/<span\b[^>]*class="[^"]*inline-flex[^"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '')).trim(),
        note: decode(stripTags(inner.match(/<span\b[^>]*data-plan-note[^>]*>([\s\S]*?)<\/span>\s*$/)?.[1] ?? '')).replace(/\s+/g, ' ').trim(),
        marks: (inner.match(/<svg\b/g) ?? []).length,
      }));
      const entry = entryOf(page.slug);
      const including = plansIncluding(entry);
      if (model.released) {
        expect(cards).toEqual(
          PLAN_ORDER.map((key) => {
            const included = including.includes(key);
            const note = model.plans.find((plan) => plan.key === key)!.note;
            return { key, included: String(included), name: PLAN_GROUPS[key].name, says: included ? WORDS.included : WORDS.notIncluded, note: note ? `${note.feature}: ${note.scope}. ${note.detail}` : '', marks: 1 };
          }),
        );
      } else {
        // Not released: only the plans the feature belongs to, in words, with no check mark and no "included".
        expect(cards).toEqual(including.map((key) => ({ key, included: undefined, name: WORDS.partOf(PLAN_GROUPS[key].name), says: '', note: '', marks: 0 })));
        expect(decode(stripTags(plans))).not.toMatch(NOT_RELEASED_CLAIMS);
      }
      expect(decode(stripTags(plans.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''))).toBe(page.plans.heading);
      expect(plans).toContain(`href="${page.plans.link.href}"`);
    });

    // What the page offers: the buttons under the lead and the section it ends on, by its state.
    it('offers the actions of its state under the lead, and ends on the section of its state', () => {
      // The hero is the first section of the page, whatever follows it.
      const heroEnd = own.indexOf('</section>');
      expect(heroEnd, 'the hero section ends').toBeGreaterThan(-1);
      const hero = own.slice(0, heroEnd);
      expect(hero).toContain('<h1');
      const heroActions = [...hero.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*data-hero-action[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, inner]) => ({ label: decode(stripTags(inner)).trim(), href: decode(href) }));
      expect(heroActions).toEqual(model.actions.map((action) => ({ label: action.label, href: action.href })));
      const marks = [...own.matchAll(/<(?:span|p)\b[^>]*data-not-released[^>]*>([^<]*)</g)].map(([, mark]) => decode(mark));
      const contact = section('data-feature-contact');
      const ending = section('data-feature-try');
      if (model.released) {
        expect(marks).toEqual([]);
        expect(contact).toBe('');
        expect(ending.match(/<section\b[^>]*>/)![0]).toContain(`data-feature-try="${model.cta!.kind}"`);
        expect(decode(stripTags(ending.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''))).toBe(model.cta!.heading);
        if (model.cta!.kind === 'account') {
          const actions = [...ending.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*data-cta-action[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, inner]) => ({ label: decode(stripTags(inner)).trim(), href: decode(href) }));
          expect(actions).toEqual(model.cta!.actions.map((action) => ({ label: action.label, href: action.href })));
          expect(decode(stripTags(ending))).toContain(model.cta!.text);
          // An account, not a command: the section holds no terminal.
          expect(ending).not.toMatch(/data-code|data-command/);
        }
      } else {
        // The mark stands beside the plan and again where the page ends, and Contact Sales is the only action.
        expect(marks).toEqual([WORDS.notReleased, WORDS.notReleased]);
        expect(ending).toBe('');
        expect(decode(stripTags(contact.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''))).toBe(model.contact!.heading);
        expect(decode(stripTags(contact))).toContain(model.contact!.text);
        const actions = [...contact.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, inner]) => ({ label: decode(stripTags(inner)).trim(), href: decode(href) }));
        expect(actions).toEqual([{ label: model.contact!.link.label, href: model.contact!.link.href }]);
      }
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
