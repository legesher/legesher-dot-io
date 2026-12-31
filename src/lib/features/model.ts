// What the plans block shows (src/components/features/PlansBlock.astro, on the home page), and the picture that
// closes /features: the example file on each
// plan in each of the page's languages, the recorded error the terminal shows,
// and the words each feature localizes. The Language Packs' words come from the
// recording of the published CLI (example.recorded.json); the words a model
// writes for your own code are the example's hand-written ones (example.ts).
import { PLAN_GROUPS, STEPS, type Category, type PlanKey, type Syntax } from '../plan-steps';
import { PACK_LANGUAGES, type PackLanguage } from '../pricing';
import { HAND_WRITTEN_LANGUAGES, RECORDING, SOURCE_LANGUAGE, buildExample, isExampleToken, shownWord } from './example';
import { PACK_CATEGORIES, RECORDED_LANGUAGES, parseTraceback } from './example-recording.mjs';
import { tracebackView, type TermLine, type TermPart, type TermSegment } from './traceback';
import { FEATURE_GROUPS, type FeatureGroup } from './index';

export { FEATURE_GROUPS };
export type { TermLine };

/** The plans, lowest first: a plan includes what the plans before it include. */
export const PLAN_ORDER: readonly PlanKey[] = ['community', 'pro', 'team'];

/** The categories the Language Packs localize: the words the recording holds. */
const RECORDED: readonly Category[] = PACK_CATEGORIES as Category[];

/** The page's languages: the file as written, then every recorded language. */
export const PAGE_LANGUAGES: readonly string[] = [SOURCE_LANGUAGE, ...(RECORDED_LANGUAGES as readonly string[])];

/** The language the page opens in: the plan steps' own. */
export const OPENING_LANGUAGE = 'hi';

/** The languages whose recording ran the file with its numbers typed in the script's own digits. */
export const DIGIT_LANGUAGES: readonly string[] = (RECORDED_LANGUAGES as readonly string[]).filter((code) => RECORDING.languages[code]?.digits !== undefined);

export const languageOf = (code: string): PackLanguage => PACK_LANGUAGES.find((entry) => entry.code === code)!;
export const LANGUAGES = PAGE_LANGUAGES.map(languageOf);
export const FILE = buildExample([SOURCE_LANGUAGE]).fileName;

const idx = (plan: PlanKey) => PLAN_ORDER.indexOf(plan);
const stepByCategory = (category: Category) => STEPS.find((step) => step.category === category)!;

export const groupOfCategory = (category: Category): FeatureGroup => FEATURE_GROUPS.find((group) => group.steps.some((id) => STEPS.find((step) => step.id === id)?.category === category))!;
export const planOfGroup = (group: FeatureGroup): PlanKey => STEPS.find((step) => step.id === group.steps[0])!.plan!;
export const groupBySlug = (slug: string) => FEATURE_GROUPS.find((group) => group.slug === slug)!;
export const groupsOfPlan = (plan: PlanKey) => FEATURE_GROUPS.filter((group) => planOfGroup(group) === plan);

export const PLANS = PLAN_ORDER.map((key) => ({
  key,
  name: PLAN_GROUPS[key].name,
  line: PLAN_GROUPS[key].line,
}));
export const planName = (key: PlanKey) => PLAN_GROUPS[key].name;

/** The categories localized on a plan: its own and every plan's below it. */
export const onAt = (plan: PlanKey): Category[] => STEPS.filter((step) => step.category && step.plan && idx(step.plan) <= idx(plan)).map((step) => step.category!);

/** A piece of a line. A token has the group and plan that localize it; `state` says what it shows. */
export type Seg = {
  syn: Syntax;
  text: string;
  /** Set on a token a plan localizes. */
  token?: {
    written: string;
    /** The word as written, as this view prints it (with the quotes of the error run). */
    en: string;
    cat: Category;
    group: string;
    plan: PlanKey;
    /**
     * on: included and shown localized (or the word in English); missing: included, but the example has no
     * word in this language; later: not on this plan yet.
     */
    state: 'on' | 'missing' | 'later';
  };
};

const example = buildExample(PAGE_LANGUAGES);

const localizes = (category: Category, code: string, hand: readonly string[]) => {
  if (code === SOURCE_LANGUAGE) return true;
  if (RECORDED.includes(category)) return true;
  if (category === 'dg') return DIGIT_LANGUAGES.includes(code);
  return hand.includes(code);
};

/** The example file on a plan, in a language. `mistake` puts in the quotes of the error run. */
export function fileAt(plan: PlanKey, code: string, { mistake = false, only }: { mistake?: boolean; only?: readonly Category[] } = {}): Seg[][] {
  const on = only ? [...only] : onAt(plan);
  // Every language the example was written in; a word whose only example is the organization's term reads as
  // written until the registry is on (checked word by word below).
  const hand = HAND_WRITTEN_LANGUAGES;
  const showable = on.filter((category) => localizes(category, code, hand));
  return example.lines.map((line) =>
    line.map((segment): Seg => {
      if (!isExampleToken(segment)) return { syn: segment.syn, text: segment.text };
      const written = segment.printed[SOURCE_LANGUAGE];
      const category = on.includes('rg') && segment.cats.includes('rg') ? 'rg' : segment.cats.find((candidate) => on.includes(candidate));
      const isMistake = mistake && (segment.file as { mistake?: boolean }).mistake === true;
      if (!category) {
        // Not on this plan: the word as written, with the plan where it starts.
        const first = segment.cats[0];
        const token = { written, en: isMistake ? `"${written}"` : written, cat: first, group: groupOfCategory(first).slug, plan: stepByCategory(first).plan!, state: 'later' as const };
        return isMistake ? { syn: 'string', text: `"${written}"`, token } : { syn: segment.syn, text: written, token };
      }
      const borrowed = category !== 'rg' && segment.cats.includes('rg') && code !== SOURCE_LANGUAGE && showable.includes(category) && shownWord(segment, code, showable) === shownWord(segment, code, [...showable, 'rg']);
      const shows = showable.includes(category) && !borrowed;
      const text = shows ? shownWord(segment, code, showable) : written;
      const token = { written, en: isMistake ? `"${written}"` : written, cat: category, group: groupOfCategory(category).slug, plan: stepByCategory(category).plan!, state: shows ? ('on' as const) : ('missing' as const) };
      return isMistake ? { syn: 'string', text: `"${text}"`, token } : { syn: segment.syn, text, token };
    }),
  );
}

/**
 * The sign-up picture at the end of the page: the class and its total method (lines 3 to 10 of the file) on Pro,
 * the first plan where every word of them is localized, in English and then in each other language in turn.
 */
export const PICTURE_PLAN: PlanKey = 'pro';
export const PICTURE_LINES: readonly number[] = [2, 3, 4, 5, 6, 7, 8, 9];
export const PICTURE_LANGUAGES: readonly string[] = [SOURCE_LANGUAGE, ...PAGE_LANGUAGES.filter((code) => code !== SOURCE_LANGUAGE)];

/** The teammate of the share view: Spanish, or Hindi when the visitor reads Spanish. */
export const teammateOf = (code: string) => (code === 'es' ? 'hi' : 'es');

/** The elements of a plan: its plan steps that are features, in order, with the group each belongs to. */
export const elementsOf = (plan: PlanKey) =>
  FEATURE_GROUPS.filter((group) => planOfGroup(group) === plan).map((group) => ({
    group,
    elements: group.steps.map((id) => {
      const step = STEPS.find((entry) => entry.id === id)!;
      return { id, title: step.title.replace(/ \(Legesher Map\)$/, ''), category: step.category };
    }),
  }));

export type WordPair = { from: string; to: string };

/**
 * The words of one element in the file, as a plan shows them in a language: as written, and as shown. A word the
 * example has no hand-written version of in the language is left out (model.test.ts holds every page language to
 * having them all).
 */
export function wordsOf(category: Category, plan: PlanKey, code: string): WordPair[] {
  const seen = new Set<string>();
  const pairs: WordPair[] = [];
  for (const seg of fileAt(plan, code).flat()) {
    if (!seg.token || seg.token.cat !== category || seg.token.state !== 'on' || seen.has(seg.token.written)) continue;
    seen.add(seg.token.written);
    pairs.push({ from: seg.token.written, to: seg.text });
  }
  return pairs;
}

/**
 * Native digits in a language written with 0 to 9: the file's numbers as code written in a language with digits
 * of its own types them, and the 0 to 9 they convert to (the CLI reads native digits and writes 0 to 9). Empty
 * for a language that has digits of its own, which shows them in place.
 */
export function digitsInto(code: string) {
  if (DIGIT_LANGUAGES.includes(code)) return [];
  return DIGIT_LANGUAGES.map((from) => ({
    code: from,
    name: languageOf(from).english,
    pairs: wordsOf('dg', 'community', from).map((pair) => ({ from: pair.to, to: pair.from })),
  }));
}
export const digitsSentence = (code: string) => {
  const names = DIGIT_LANGUAGES.map((other) => languageOf(other).english);
  const either = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names.join('');
  return `${languageOf(code).english} writes numbers with 0 to 9. Code written in ${either} converts to them:`;
};

/** A piece of a terminal line, with the plan that adds it when one does (what Pro adds to an error). */
export type PlanPart = TermPart & { plan?: PlanKey };
export type PlanSegment = Omit<TermSegment, 'sentence'> & { plan?: PlanKey; sentence?: readonly PlanPart[] };
export type TraceLine = { kind: string; local?: readonly PlanSegment[]; en?: TermLine; src?: Seg[] };

/**
 * Python's type names in the language pack's words (the 3.10 packs, `int` and `str`), for the languages whose
 * packs carry error messages, on Pro (CORE-3098). Not built yet: the page shows it as an example.
 */
const TYPE_WORDS: Record<string, Record<string, string>> = {
  es: { int: 'entero', str: 'cadena' },
  ar: { int: 'العددالصحيح', str: 'سلسلةالأحرف' },
};

/** A language's own digits, from the example's 0 (CORE-2631 writes a traceback's line numbers in them, on Pro). */
const digitsOf = (code: string): ((text: string) => string) | undefined => {
  const zero = code === SOURCE_LANGUAGE ? undefined : wordsOf('dg', 'community', code).find((pair) => pair.from === '0')?.to;
  if (!zero) return undefined;
  const base = zero.codePointAt(0)!;
  return (text) => text.replace(/[0-9]/g, (digit) => String.fromCodePoint(base + Number(digit)));
};

type Swap = { pattern: RegExp; to: (found: string) => string };
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Text split where a swap matches: the matches replaced and tagged with the plan that adds them. */
function swapIn(text: string, swaps: readonly Swap[], plan: PlanKey): { text: string; plan?: PlanKey }[] {
  let pieces: { text: string; plan?: PlanKey }[] = [{ text }];
  for (const swap of swaps) {
    pieces = pieces.flatMap((piece) => {
      if (piece.plan) return [piece];
      const out: { text: string; plan?: PlanKey }[] = [];
      let last = 0;
      for (const found of piece.text.matchAll(swap.pattern)) {
        if (found.index! > last) out.push({ text: piece.text.slice(last, found.index) });
        out.push({ text: swap.to(found[0]), plan });
        last = found.index! + found[0].length;
      }
      if (last < piece.text.length) out.push({ text: piece.text.slice(last) });
      return out;
    });
  }
  return pieces;
}

/** A terminal line with the swaps a plan adds put in, each tagged with that plan. */
function withSwaps(line: TermLine, swaps: readonly Swap[], plan: PlanKey): PlanSegment[] {
  if (!swaps.length) return [...line];
  return line.flatMap((segment): PlanSegment[] => {
    if (segment.sentence) return [{ ...segment, sentence: segment.sentence.flatMap((part) => (part.marked ? [part] : swapIn(part.text, swaps, plan).map((piece) => ({ text: piece.text, marked: false, plan: piece.plan })))) }];
    if (segment.marked) return [segment];
    return swapIn(segment.text, swaps, plan).map((piece) => (piece.plan ? { text: piece.text, word: true, plan: piece.plan } : { text: piece.text, word: segment.word }));
  });
}

/**
 * What Pro adds to an error: the line numbers in the language's digits (CORE-2631), where it
 * stopped named as the file names the function (CORE-3081), and Python's type names in the message in the pack's
 * words (CORE-3098, where the pack carries messages). None of it is built; the page shows it as an example.
 */
function proSwaps(code: string, kind: string): Swap[] {
  const swaps: Swap[] = [];
  if (kind === 'frame') {
    const digits = digitsOf(code);
    if (digits) swaps.push({ pattern: /[0-9]+/g, to: digits });
    for (const seg of fileAt('pro', code).flat()) {
      if (seg.token?.cat === 'nm' && seg.token.state === 'on' && seg.text !== seg.token.written) swaps.push({ pattern: new RegExp(`(?<=\\s)${escapeRe(seg.token.written)}(?=\\s*$)`, 'g'), to: () => seg.text });
    }
  }
  if (kind === 'message') {
    for (const [type, word] of Object.entries(TYPE_WORDS[code] ?? {})) swaps.push({ pattern: new RegExp(`(?<=')${type}(?=')`, 'g'), to: () => word });
  }
  return swaps;
}

/**
 * The recorded error on a plan. Its heading, frames and message are the recording's own, marked on Community
 * (where the packs localize them). The lines of code it quotes are the file's own lines as that plan shows them,
 * numbers in the script's own digits where the run typed them so: on Community exactly what the run printed
 * (checked), on Pro and Team with the plan's words in them, as a run of the localized file quotes it.
 */
export function traceAt(plan: PlanKey, code: string, { full = false }: { full?: boolean } = {}): { command: string; lines: TraceLine[]; failing: number } | undefined {
  const run = code === SOURCE_LANGUAGE ? RECORDING.english.mistake : RECORDING.languages[code]?.mistake;
  if (!run) return undefined;
  const view = tracebackView(run, code === SOURCE_LANGUAGE ? [] : [RECORDING.english.mistake], { marks: (plan === 'community' || full) && code !== SOURCE_LANGUAGE });
  const english = tracebackView(RECORDING.english.mistake, [], { marks: false });
  const englishKinds = parseTraceback(RECORDING.english.mistake.output).lines.map((line) => line.kind);
  const englishWorded = english.lines.filter((_, at) => englishKinds[at] !== 'caret');
  const parsed = parseTraceback(run.output);
  const file = fileAt(plan, code, { mistake: true });
  let frame = -1;
  let worded = -1;
  const lines = parsed.lines.map((line, at): TraceLine => {
    if (line.kind === 'caret') return { kind: 'caret', local: view.lines[at] };
    worded += 1;
    if (line.kind === 'frame') frame += 1;
    if (line.kind !== 'source') return { kind: line.kind, local: idx(plan) >= idx('pro') ? withSwaps(view.lines[at], proSwaps(code, line.kind), 'pro') : view.lines[at], en: englishWorded[worded] };
    const segs = [...file[parsed.frames[frame].line - 1]];
    if (segs[0] && !segs[0].token && /^\s+$/.test(segs[0].text)) segs.shift();
    const src: Seg[] = [{ syn: 'plain', text: '    ' }, ...segs];
    if (plan === 'community' && src.map((seg) => seg.text).join('') !== line.text) throw new Error(`features: the quoted line differs from the recording in ${code}: ${line.text}`);
    return { kind: 'source', src };
  });
  return { command: run.command, lines, failing: view.failing };
}

/** The words a plan adds to the lines an error quotes. */
export function traceWords(plan: PlanKey, code: string) {
  const trace = traceAt(plan, code);
  const seen = new Set<string>();
  const pairs: { from: string; to: string }[] = [];
  for (const line of trace?.lines ?? []) for (const seg of line.src ?? []) {
    if (!seg.token || seg.token.plan !== plan || seg.token.state !== 'on' || seen.has(seg.token.written)) continue;
    seen.add(seg.token.written);
    pairs.push({ from: seg.token.written, to: seg.text });
  }
  return pairs;
}

