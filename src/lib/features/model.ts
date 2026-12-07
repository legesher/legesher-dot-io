// Everything a feature page renders, built from its content file (CORE-3092).
// src/components/feature/FeaturePage.astro only lays this out, so the guards
// in src/lib/features.test.ts can check what a visitor reads without a
// browser: the plan and the feature names against the plan steps and the
// feature table, and every localized word against the recording.
import { COMPARE, type Cell, type PackLanguage } from '../pricing';
import { PLAN_GROUPS, PLAN_STEP_FLAGS, STEPS, buildPlanSteps, type Category, type PlanKey, type StepDef, type Syntax } from '../plan-steps';
import { PACK_CATEGORIES } from './example-recording.mjs';
import { HAND_WRITTEN, HAND_WRITTEN_LANGUAGES, RECORDING, SOURCE_LANGUAGE, buildExample, isExampleToken, shownWord, type ExampleSegment } from './example';
import { FEATURE_CATALOG, FEATURE_PAGES, WORDS, contactSales } from './index';
import type { CallToAction, FeatureEntry, FeaturePage, Link } from './types';

/** The plans, lowest first: a plan includes what the plans before it include. */
export const PLAN_ORDER: readonly PlanKey[] = ['community', 'pro', 'team'];

/** The categories the Legesher Language Packs localize: the words the recording holds. */
export const RECORDED: readonly Category[] = PACK_CATEGORIES as Category[];

const step = (id: string): StepDef => {
  const found = STEPS.find((entry) => entry.id === id);
  if (!found) throw new Error(`feature pages: no plan step named "${id}"`);
  return found;
};
const live = (entry: StepDef) => !entry.needs || PLAN_STEP_FLAGS[entry.needs];
/** Whether a cell of the feature table includes its feature. A row with no cell for a column is a mistake, never a yes. */
const included = (cell: Cell | undefined) => {
  if (cell === undefined) throw new Error('feature pages: a row of the feature table has no cell for a plan column');
  return (typeof cell === 'object' ? cell.value : cell) !== false;
};

/** The catalog entry with a slug. */
export const entryOf = (slug: string): FeatureEntry => {
  const entry = FEATURE_CATALOG.find((candidate) => candidate.slug === slug);
  if (!entry) throw new Error(`feature pages: no catalog entry named "${slug}"`);
  return entry;
};

/** The plan an entry belongs to: the plan of its steps. */
export const planOf = (entry: FeatureEntry): PlanKey => {
  const plans = [...new Set(entry.steps.map((id) => step(id).plan))];
  if (plans.length !== 1 || !plans[0]) throw new Error(`feature pages: "${entry.slug}" must list steps of one plan, got ${plans.join(', ')}`);
  return plans[0];
};

/**
 * "5", "11 and 12", "7 to 9": an entry's feature numbers as a label. Three or
 * more read "first to last" only when no number between them is missing;
 * otherwise each is named ("1, 3 and 5").
 */
export const numbersOf = (entry: FeatureEntry): string => {
  const numbers = entry.steps.map((id) => step(id).feature!);
  const unbroken = numbers.every((number, at) => at === 0 || number === numbers[at - 1] + 1);
  if (numbers.length > 2 && unbroken) return `${numbers[0]} to ${numbers[numbers.length - 1]}`;
  if (numbers.length === 1) return String(numbers[0]);
  return `${numbers.slice(0, -1).join(', ')} and ${numbers[numbers.length - 1]}`;
};

/** The rows of the feature table an entry's steps show, with the group that holds each. */
export const rowsOf = (entry: FeatureEntry) =>
  entry.steps.map((id) => {
    const name = step(id).row;
    const group = COMPARE.groups.find((candidate) => candidate.rows.some((row) => row.feature === name));
    if (!group) throw new Error(`feature pages: step "${id}" names no row of COMPARE`);
    return { group: group.title, row: group.rows.find((row) => row.feature === name)! };
  });

/**
 * The plans whose column includes every row of an entry, as the feature table
 * has it today. A plan with no column in the table is an error, not a plan
 * that includes everything.
 */
export const plansIncluding = (entry: FeatureEntry, columns: readonly { name: string }[] = COMPARE.columns): PlanKey[] =>
  PLAN_ORDER.filter((plan) => {
    const column = columns.findIndex((candidate) => candidate.name === PLAN_GROUPS[plan].column);
    if (column < 0) throw new Error(`feature pages: the feature table has no column named "${PLAN_GROUPS[plan].column}"`);
    return rowsOf(entry).every(({ row }) => included(row.cells[column]));
  });

/** Whether an entry's page says its features are not released. A group with no page yet is a live feature. */
export const notReleasedOf = (entry: FeatureEntry): boolean => FEATURE_PAGES.find((page) => page.slug === entry.slug)?.availability === 'not-released';

/** The address of an entry's page, when the page exists. */
export const hrefOf = (entry: FeatureEntry): string | undefined => (FEATURE_PAGES.some((page) => page.slug === entry.slug) ? `/features/${entry.slug}` : undefined);

export type ViewWord = { code: string; text: string; /** The plan changed this word, or will: it is tinted. */ marked: boolean };
export type ViewPlain = { syn: Syntax; text: string };
export type ViewToken = { syn: Syntax; category: Category; /** A word of this page's own features. */ own: boolean; words: readonly ViewWord[] };
export type ViewSegment = ViewPlain | ViewToken;
export const isViewToken = (segment: ViewSegment): segment is ViewToken => 'words' in segment;

export type PaneSegment = { syn: Syntax; text: string; /** A word of this page's features. */ own: boolean; /** A word the language changed: it is set apart, so it reads in its own direction. */ word: boolean };
export type Pane = { language: PackLanguage; kind: 'before' | 'after'; lines: readonly (readonly PaneSegment[])[] };

/** A piece of a line of code in a view that plays nothing. `word` sets a localized word apart; `marked` is a word the view is about. */
export type CodeSegment = { syn: Syntax; text: string; word: boolean; marked: boolean };

/**
 * What the hero shows beside the words. A live page mounts the plan steps
 * with `only`; `numbered` says whether the numbers the plan steps give those
 * steps are the page's feature numbers (they differ while a step before them
 * is behind a switch). A page that is not released mounts nothing: its hero
 * shows the page's own file, in the language the page opens in, or a picture
 * of the page's own.
 */
export type Hero =
  | { kind: 'steps'; only: readonly string[]; numbered: boolean }
  | { kind: 'file'; language: PackLanguage; lines: readonly (readonly CodeSegment[])[]; caption: string }
  /** A picture of the page's own, passed to the template's `hero` slot. */
  | { kind: 'view' };

export type FeatureModel = {
  page: FeaturePage;
  entry: FeatureEntry;
  /** The words of the page's state: nothing here comes from the other state. */
  meta: { title: string; description: string };
  lead: string;
  plansText: string;
  plan: { key: PlanKey; name: string };
  /** The group of the feature table the page's rows sit in. */
  group: string;
  /** A customer can use the page's features today. */
  released: boolean;
  hero: Hero;
  fileName: string;
  languages: readonly PackLanguage[];
  shown: PackLanguage;
  /** The categories the page's views show localized: what the plans up to the page's localize today, and the page's own. */
  on: readonly Category[];
  /** A feature's category is the words of the file it localizes. One that is not a kind of word (a file opened in another language) has none. */
  features: readonly { n: number; id: string; title: string; category?: Category; terms: readonly { written: string; words: readonly ViewWord[] }[] }[];
  /** The plan's other feature groups. One with words in the view lights them; one with a page links to it; one whose page is not released says so. */
  also: readonly { numbers: string; name: string; text: string; category?: Category; href?: string; notReleased: boolean }[];
  find: {
    lines: readonly (readonly ViewSegment[])[];
    /** A language of the page shows the file's numbers typed in its own digits. */
    typedDigits: boolean;
    /** What a screen reader hears before the file, in the words of the page's state. */
    caption: string;
  };
  compare?: { before: Pane; after: readonly Pane[] };
  /** The sentence the page says once about example words written by hand, when its views show any. */
  byHand?: string;
  /**
   * The plans, each with whether it includes the features. `note` quotes
   * another row of the feature table that gives a plan a part of them.
   */
  plans: readonly { key: PlanKey; name: string; included: boolean; note?: { feature: string; scope: string; detail: string } }[];
  /** The buttons under the lead: a live page's two, or Contact Sales alone. */
  actions: readonly Link[];
  /** How a live page ends. */
  cta?: CallToAction;
  /** How a page that is not released ends: the one action, and the words round it. */
  contact?: { link: Link; heading: string; text: string };
  /** The recorded run a live page ends on: the command, and the file it printed, word by word. */
  terminal?: { language: PackLanguage; command: string; output: string; lines: readonly (readonly { text: string; /** A word the command localized. */ word: boolean }[])[] };
  /** Every other feature group, as a card. One whose page is not released carries the mark, wherever it is shown. */
  more: readonly { numbers: string; plan: PlanKey; label: string; name: string; text: string; href?: string; notReleased: boolean }[];
};

const run = <T,>(lines: readonly T[], [from, to]: readonly [number, number]) => {
  if (!(from >= 1 && to >= from && to <= lines.length)) throw new Error(`feature pages: lines ${from} to ${to} are not in a file of ${lines.length}`);
  return lines.slice(from - 1, to);
};

/** Takes the indentation every line shares off the front, so an excerpt starts at the margin. */
const dedent = (lines: readonly (readonly PaneSegment[])[]) => {
  const indent = (line: readonly PaneSegment[]) => line.map((segment) => segment.text).join('').match(/^ */)![0].length;
  const shared = Math.min(...lines.filter((line) => line.length).map(indent));
  return lines.map((line) => {
    let left = shared;
    return line
      .map((segment) => {
        const cut = Math.min(left, segment.text.match(/^ */)![0].length);
        left -= cut;
        return cut ? { ...segment, text: segment.text.slice(cut) } : segment;
      })
      .filter((segment) => segment.text !== '');
  });
};

export function buildFeaturePage(page: FeaturePage): FeatureModel {
  const entry = entryOf(page.slug);
  const plan = planOf(entry);
  const steps = entry.steps.map(step);
  const released = page.availability === 'live';

  // A live page is about steps the plan steps play today; a switch that is off is never claimed as live.
  const offAir = steps.filter((entry) => !live(entry));
  if (released && offAir.length) throw new Error(`feature pages: "${page.slug}" is live but about a step that is not: ${offAir.map((entry) => entry.id).join(', ')}`);
  // Each state has its own words, and a page is drawn from the words of its state alone.
  const state = released ? page.live : page.notReleased;
  if (!state) throw new Error(`feature pages: "${page.slug}" is ${released ? 'live and has no `live` words' : 'not released and has no `notReleased` words'}`);
  // A page that is not released plays nothing: the plan steps would show its step as if a customer could use it.
  if (!released && (state.hero as { kind: string }).kind === 'steps') throw new Error(`feature pages: "${page.slug}" is not released and cannot mount the plan steps`);
  // The hover view marks the words of each feature, so each of its features must be a kind of word.
  const uncategorized = steps.filter((entry) => !entry.category);
  if (page.find && uncategorized.length) throw new Error(`feature pages: no words in the file for ${uncategorized.map((entry) => entry.id).join(', ')}`);

  const rows = rowsOf(entry);
  const groups = [...new Set(rows.map(({ group }) => group))];
  if (groups.length !== 1) throw new Error(`feature pages: the rows of "${page.slug}" sit in more than one group of the feature table`);

  const example = buildExample(page.languages);
  const shown = example.languages.find((language) => language.code === page.shown);
  if (!shown) throw new Error(`feature pages: "${page.shown}" is not one of the languages of "${page.slug}"`);

  const own = steps.map((entry) => entry.category).filter((category): category is Category => category !== undefined);
  // What the page's views show localized: what the plans up to this one localize today, and the page's own words.
  const upTo = PLAN_ORDER.slice(0, PLAN_ORDER.indexOf(plan) + 1);
  const today = STEPS.filter((entry) => entry.plan && upTo.includes(entry.plan) && live(entry) && entry.category).map((entry) => entry.category!);
  const on = [...new Set([...today, ...own])];
  // The words this plan adds. The plans before it localize theirs without a mark: the page is about what this plan adds.
  const ofPlan = STEPS.filter((entry) => entry.plan === plan && entry.category).map((entry) => entry.category!);

  const viewed = (segment: ExampleSegment): ViewSegment => {
    if (!isExampleToken(segment)) return segment;
    const written = segment.printed[SOURCE_LANGUAGE];
    // A word with two categories (a name the organization registry sets) belongs to the page's own first.
    const category = segment.cats.find((candidate) => own.includes(candidate)) ?? segment.cats.find((candidate) => on.includes(candidate));
    // A word no plan up to this one localizes reads as written, in every language.
    if (!category) return { syn: segment.syn, text: written };
    const isOwn = own.includes(category);
    return {
      syn: segment.syn,
      category,
      own: isOwn,
      words: example.languages.map(({ code }) => {
        const text = shownWord(segment, code, on);
        // A word of the page is marked in every language, English too: it is what the page is about.
        // Another feature of the same plan is marked only where the language changes its word.
        return { code, text, marked: isOwn || (ofPlan.includes(category) && text !== written) };
      }),
    };
  };
  // A name the organization registry sets has two words: the model's, and the organization's own term. A page
  // that is not about the registry shows the model's word. Where the example holds only the registry's term for
  // a language, the page cannot show that language: it would pass the organization's term off as the model's.
  if (!on.includes('rg')) {
    for (const { code } of example.languages.slice(1)) {
      for (const token of example.lines.flat().filter(isExampleToken)) {
        if (!token.cats.includes('rg') || !token.cats.some((category) => own.includes(category))) continue;
        const word = shownWord(token, code, on);
        if (word === shownWord(token, code, [...on, 'rg'])) throw new Error(`feature pages: "${page.slug}" would show "${word}" in "${code}" as a word of its own features, and it is the organization registry's term`);
      }
    }
  }

  const findLines = page.find ? run(example.lines, page.find.lines).map((line) => line.map(viewed)) : [];
  const tokens = findLines.flat().filter(isViewToken);

  // The before and after of a page about pack words shows what `legesher translate` prints, numbers as typed.
  // A page about your own code shows the file as its plan shows it.
  const inPanes = own.every((category) => RECORDED.includes(category)) ? RECORDED : on;
  const pane = (language: PackLanguage): Pane => ({
    language,
    kind: language.code === SOURCE_LANGUAGE ? 'before' : 'after',
    lines: dedent(
      run(example.lines, page.compare!.lines).map((line) =>
        line.map((segment): PaneSegment => {
          if (!isExampleToken(segment)) return { ...segment, own: false, word: false };
          const text = shownWord(segment, language.code, inPanes);
          return { syn: segment.syn, text, own: segment.cats.some((category) => own.includes(category)), word: text !== segment.printed[SOURCE_LANGUAGE] };
        }),
      ),
    ),
  });

  // A page that shows words written by hand says so, once, in the sentence for its state, and
  // lists no language the example has no such words in: none is made up.
  const showsHandWritten = on.some((category) => HAND_WRITTEN.includes(category));
  const wordless = showsHandWritten ? page.languages.slice(1).filter((code) => !HAND_WRITTEN_LANGUAGES.includes(code)) : [];
  if (wordless.length) throw new Error(`feature pages: the example of "${page.slug}" has no word in "${wordless.join('", "')}" for the names, comments and docstrings it shows`);
  const byHand = showsHandWritten ? state.byHand : undefined;
  if (showsHandWritten && !byHand) throw new Error(`feature pages: "${page.slug}" shows example words written by hand and does not say so (${released ? 'live' : 'notReleased'}.byHand)`);

  const others = FEATURE_CATALOG.filter((candidate) => candidate.slug !== entry.slug);
  const lit = (candidate: FeatureEntry): Category | undefined => {
    const categories = candidate.steps.map(step).filter(live).map((entry) => entry.category);
    return categories.length === 1 && categories[0] && tokens.some((token) => token.category === categories[0] && token.words.some((word) => word.marked)) ? categories[0] : undefined;
  };

  // A row of the feature table that gives a plan below this one a part of the feature, quoted under that plan.
  const alsoRow = page.plans.alsoRow ? COMPARE.groups.flatMap((group) => group.rows).find((row) => row.feature === page.plans.alsoRow) : undefined;
  if (page.plans.alsoRow && !alsoRow) throw new Error(`feature pages: no row named "${page.plans.alsoRow}" in COMPARE`);
  const noteFor = (key: PlanKey) => {
    if (!alsoRow || page.plans.includedIn.includes(key)) return undefined;
    const cell = alsoRow.cells[COMPARE.columns.findIndex((column) => column.name === PLAN_GROUPS[key].column)];
    const value = typeof cell === 'object' ? cell.value : cell;
    return typeof value === 'string' ? { feature: alsoRow.feature, scope: value, detail: alsoRow.detail } : undefined;
  };
  const plans = PLAN_ORDER.map((key) => ({ key, name: PLAN_GROUPS[key].name, included: page.plans.includedIn.includes(key), note: noteFor(key) }));
  if (alsoRow && !plans.some((entry) => entry.note)) throw new Error(`feature pages: "${alsoRow.feature}" gives no plan below "${page.slug}" a part of it`);

  const cta = released ? page.live!.cta : undefined;
  const typedDigits = tokens.some((token) => token.category === 'dg' && token.words.some((word) => word.text !== token.words[0].text));

  // The hero. Live: the plan steps, with the page's steps. Not released: the page's own file, playing nothing,
  // or a picture of the page's own. A page with no file view has no file to show there.
  if (!released && page.notReleased!.hero.kind === 'file' && !page.find) throw new Error(`feature pages: "${page.slug}" has no file view for its hero to show`);
  const only = released ? [...(page.live!.hero.opening ? [page.live!.hero.opening] : []), ...entry.steps] : [];
  const hero: Hero = released
    ? {
        kind: 'steps',
        only,
        // The plan steps number a step by its place among the live steps; the page numbers a feature by its own number.
        numbered: buildPlanSteps(PLAN_STEP_FLAGS, { only }).steps.every((mounted) => mounted.feature === undefined || mounted.n === mounted.feature),
      }
    : page.notReleased!.hero.kind === 'view'
      ? { kind: 'view' }
      : {
        kind: 'file',
        language: shown,
        lines: findLines.map((line) =>
          line.map((segment): CodeSegment => {
            if (!isViewToken(segment)) return { syn: segment.syn, text: segment.text, word: false, marked: false };
            const text = segment.words.find((word) => word.code === shown.code)!.text;
            return { syn: segment.syn, text, word: text !== segment.words[0].text, marked: segment.own };
          }),
        ),
        caption: WORDS.fileCaption(example.fileName, shown.english, PLAN_GROUPS[plan].name),
      };
  const terminalLanguage = cta?.kind === 'command' ? cta.terminal.language : undefined;
  const terminalRun = terminalLanguage ? RECORDING.languages[terminalLanguage]?.localize : undefined;
  if (terminalLanguage && (!terminalRun || !example.languages.some((language) => language.code === terminalLanguage))) {
    throw new Error(`feature pages: the terminal of "${page.slug}" needs a recorded language of the page, got "${terminalLanguage}"`);
  }
  const asked = released ? undefined : page.notReleased!.contact;
  const contact = asked && { link: contactSales(asked.subject), heading: asked.heading, text: asked.text };

  return {
    page,
    entry,
    meta: state.meta,
    lead: state.lead,
    plansText: state.plansText,
    plan: { key: plan, name: PLAN_GROUPS[plan].name },
    group: groups[0],
    released,
    hero,
    fileName: example.fileName,
    languages: example.languages,
    shown,
    on,
    features: steps.map((entry, at) => ({
      n: entry.feature!,
      id: entry.id,
      // The feature's name is its row of the feature table, word for word.
      title: rows[at].row.feature,
      category: entry.category,
      // The feature's words in the lines on show, each once, in the order they appear.
      terms: [...new Map(tokens.filter((token) => entry.category !== undefined && token.category === entry.category).map((token) => [token.words[0].text, token])).values()].map((token) => ({
        written: token.words[0].text,
        words: token.words.slice(1),
      })),
    })),
    also: others
      .filter((candidate) => planOf(candidate) === plan)
      .map((candidate) => ({ numbers: numbersOf(candidate), name: candidate.name, text: candidate.text, category: lit(candidate), href: hrefOf(candidate), notReleased: notReleasedOf(candidate) })),
    find: { lines: findLines, typedDigits, caption: WORDS.findCaption(example.fileName, PLAN_GROUPS[plan].name, typedDigits, released) },
    compare: page.compare ? { before: pane(example.languages[0]), after: example.languages.slice(1).map(pane) } : undefined,
    byHand,
    plans,
    actions: released ? page.live!.actions : [contact!.link],
    cta,
    contact,
    terminal: terminalRun
      ? {
          language: example.languages.find((language) => language.code === terminalLanguage)!,
          command: terminalRun.command,
          output: terminalRun.output,
          lines: example.lines.map((line) =>
            line.map((segment) =>
              isExampleToken(segment)
                ? { text: segment.printed[terminalLanguage!], word: segment.printed[terminalLanguage!] !== segment.printed[SOURCE_LANGUAGE] }
                : { text: segment.text, word: false },
            ),
          ),
        }
      : undefined,
    more: others.map((candidate) => ({
      numbers: numbersOf(candidate),
      plan: planOf(candidate),
      label: PLAN_GROUPS[planOf(candidate)].column,
      name: candidate.name,
      text: candidate.text,
      href: hrefOf(candidate),
      notReleased: notReleasedOf(candidate),
    })),
  };
}
