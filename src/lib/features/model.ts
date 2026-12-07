// Everything a feature page renders, built from its content file (CORE-3092).
// src/components/feature/FeaturePage.astro only lays this out, so the guards
// in src/lib/features.test.ts can check what a visitor reads without a
// browser: the plan and the feature names against the plan steps and the
// feature table, and every localized word against the recording.
import { COMPARE, type Cell, type PackLanguage } from '../pricing';
import { PLAN_GROUPS, PLAN_STEP_FLAGS, STEPS, type Category, type PlanKey, type StepDef, type Syntax } from '../plan-steps';
import { PACK_CATEGORIES } from './example-recording.mjs';
import { RECORDING, SOURCE_LANGUAGE, buildExample, isExampleToken, type ExampleSegment } from './example';
import { FEATURE_CATALOG, FEATURE_PAGES } from './index';
import type { FeatureEntry, FeaturePage } from './types';

/** The plans, lowest first: a plan includes what the plans before it include. */
export const PLAN_ORDER: readonly PlanKey[] = ['community', 'pro', 'team'];

/**
 * The categories a view of the file can show: the words the recording holds
 * (what the Language Packs localize) and native digits, which the recording
 * runs. A page about any other category needs its words recorded first.
 */
export const VIEWABLE: readonly Category[] = [...(PACK_CATEGORIES as Category[]), 'dg'];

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

/** The address of an entry's page, when the page exists. */
export const hrefOf = (entry: FeatureEntry): string | undefined => (FEATURE_PAGES.some((page) => page.slug === entry.slug) ? `/features/${entry.slug}` : undefined);

export type ViewWord = { code: string; text: string; /** The plan changed this word, or will: it is tinted. */ marked: boolean };
export type ViewPlain = { syn: Syntax; text: string };
export type ViewToken = { syn: Syntax; category: Category; /** A word of this page's own features. */ own: boolean; words: readonly ViewWord[] };
export type ViewSegment = ViewPlain | ViewToken;
export const isViewToken = (segment: ViewSegment): segment is ViewToken => 'words' in segment;

export type PaneSegment = { syn: Syntax; text: string; /** A word of this page's features. */ own: boolean; /** A word the language changed: it is set apart, so it reads in its own direction. */ word: boolean };
export type Pane = { language: PackLanguage; kind: 'before' | 'after'; lines: readonly (readonly PaneSegment[])[] };

export type FeatureModel = {
  page: FeaturePage;
  entry: FeatureEntry;
  plan: { key: PlanKey; name: string };
  /** The group of the feature table the page's rows sit in. */
  group: string;
  /** The ids the hero's plan steps are mounted with. */
  only: readonly string[];
  fileName: string;
  languages: readonly PackLanguage[];
  shown: PackLanguage;
  features: readonly { n: number; id: string; title: string; category: Category; terms: readonly { written: string; words: readonly ViewWord[] }[] }[];
  /** The plan's other feature groups. One with words in the view lights them; one with a page links to it. */
  also: readonly { numbers: string; name: string; text: string; category?: Category; href?: string }[];
  find: { lines: readonly (readonly ViewSegment[])[]; /** A language of the page shows the file's numbers typed in its own digits. */ typedDigits: boolean };
  compare: { before: Pane; after: readonly Pane[] };
  plans: readonly { key: PlanKey; name: string; included: boolean }[];
  /** The recorded run the page ends on: the command, and the file it printed, word by word. */
  terminal?: { language: PackLanguage; command: string; output: string; lines: readonly (readonly { text: string; /** A word the command localized. */ word: boolean }[])[] };
  more: readonly { numbers: string; plan: PlanKey; label: string; name: string; text: string; href?: string }[];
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
  const offAir = steps.filter((entry) => !live(entry));
  if (offAir.length) throw new Error(`feature pages: "${page.slug}" is about a step that is not live: ${offAir.map((entry) => entry.id).join(', ')}`);
  const unviewable = steps.filter((entry) => !entry.category || !VIEWABLE.includes(entry.category));
  if (unviewable.length) throw new Error(`feature pages: no recorded words for ${unviewable.map((entry) => entry.id).join(', ')}`);

  const rows = rowsOf(entry);
  const groups = [...new Set(rows.map(({ group }) => group))];
  if (groups.length !== 1) throw new Error(`feature pages: the rows of "${page.slug}" sit in more than one group of the feature table`);

  const example = buildExample(page.languages);
  const shown = example.languages.find((language) => language.code === page.shown);
  if (!shown) throw new Error(`feature pages: "${page.shown}" is not one of the languages of "${page.slug}"`);

  const own = steps.map((entry) => entry.category!);
  // What the plan localizes today, on this page or another: the plan's live steps and those of the plans before it.
  const upTo = PLAN_ORDER.slice(0, PLAN_ORDER.indexOf(plan) + 1);
  const inView = STEPS.filter((entry) => entry.plan && upTo.includes(entry.plan) && live(entry) && entry.category && VIEWABLE.includes(entry.category)).map((entry) => entry.category!);

  const viewed = (segment: ExampleSegment): ViewSegment => {
    if (!isExampleToken(segment)) return segment;
    const category = segment.cats.find((candidate) => inView.includes(candidate));
    // A word the plan does not localize reads as written, in every language.
    if (!category) return { syn: segment.syn, text: segment.printed[SOURCE_LANGUAGE] };
    const isOwn = own.includes(category);
    return {
      syn: segment.syn,
      category,
      own: isOwn,
      words: example.languages.map(({ code }) => ({
        code,
        text: segment.typed[code],
        // A word of the page is marked in every language, English too: it is what the page is about.
        // Another feature's word is marked only where the language changes it.
        marked: isOwn || segment.typed[code] !== segment.printed[SOURCE_LANGUAGE],
      })),
    };
  };
  const findLines = run(example.lines, page.find.lines).map((line) => line.map(viewed));
  const tokens = findLines.flat().filter(isViewToken);

  const pane = (language: PackLanguage): Pane => ({
    language,
    kind: language.code === SOURCE_LANGUAGE ? 'before' : 'after',
    lines: dedent(
      run(example.lines, page.compare.lines).map((line) =>
        line.map(
          (segment): PaneSegment =>
            isExampleToken(segment)
              ? {
                  syn: segment.syn,
                  text: segment.printed[language.code],
                  own: segment.cats.some((category) => own.includes(category)),
                  word: segment.printed[language.code] !== segment.printed[SOURCE_LANGUAGE],
                }
              : { ...segment, own: false, word: false },
        ),
      ),
    ),
  });

  const others = FEATURE_CATALOG.filter((candidate) => candidate.slug !== entry.slug);
  const lit = (candidate: FeatureEntry): Category | undefined => {
    const categories = candidate.steps.map(step).filter(live).map((entry) => entry.category);
    return categories.length === 1 && categories[0] && tokens.some((token) => token.category === categories[0]) ? categories[0] : undefined;
  };

  const terminalLanguage = page.cta.kind === 'command' ? page.cta.terminal.language : undefined;
  const terminalRun = terminalLanguage ? RECORDING.languages[terminalLanguage]?.localize : undefined;
  if (terminalLanguage && (!terminalRun || !example.languages.some((language) => language.code === terminalLanguage))) {
    throw new Error(`feature pages: the terminal of "${page.slug}" needs a recorded language of the page, got "${terminalLanguage}"`);
  }

  return {
    page,
    entry,
    plan: { key: plan, name: PLAN_GROUPS[plan].name },
    group: groups[0],
    only: [page.opening, ...entry.steps],
    fileName: example.fileName,
    languages: example.languages,
    shown,
    features: steps.map((entry, at) => ({
      n: entry.feature!,
      id: entry.id,
      // The feature's name is its row of the feature table, word for word.
      title: rows[at].row.feature,
      category: entry.category!,
      // The feature's words in the lines on show, each once, in the order they appear.
      terms: [...new Map(tokens.filter((token) => token.category === entry.category).map((token) => [token.words[0].text, token])).values()].map((token) => ({
        written: token.words[0].text,
        words: token.words.slice(1),
      })),
    })),
    also: others
      .filter((candidate) => planOf(candidate) === plan)
      .map((candidate) => ({ numbers: numbersOf(candidate), name: candidate.name, text: candidate.text, category: lit(candidate), href: hrefOf(candidate) })),
    find: { lines: findLines, typedDigits: tokens.some((token) => token.category === 'dg' && token.words.some((word) => word.text !== token.words[0].text)) },
    compare: { before: pane(example.languages[0]), after: example.languages.slice(1).map(pane) },
    plans: PLAN_ORDER.map((key) => ({ key, name: PLAN_GROUPS[key].name, included: page.plans.includedIn.includes(key) })),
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
    })),
  };
}
