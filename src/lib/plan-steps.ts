// The plan steps (CORE-3083): one Python file, localized plan by plan. This
// file holds every step, its plan, its words and its timing; the component
// (src/components/PlanSteps.astro) lays the result out and the script
// (public/scripts/plan-steps.js) only moves between the frames built here.
//
// The steps show only what the product does today, on every plan. (The
// feature table holds its Community and Pro columns to that; its Team column
// lists what Team includes.) A step the product cannot do yet is in
// this file, behind a switch in PLAN_STEP_FLAGS that is off. With its switch
// off, nothing of that step reaches the page: no list entry, no words in the
// file, no terminal output.
//
// The words of the file come from src/lib/plan-steps-file.mjs, which says
// where each came from. What the published CLI printed for the file is in
// src/lib/plan-steps.recorded.json (npm run record:plan-steps), and
// plan-steps.test.ts holds the two together.
import { COMPARE, PACK_LANGUAGES, PLANS } from './pricing';
import { FILE_NAME, LINES, PACKAGE, TRACEBACK_LINES } from './plan-steps-file.mjs';

export type Category = 'kw' | 'bi' | 'ex' | 'ip' | 'dg' | 'nm' | 'cm' | 'ds' | 'rg' | 'pk';
export type PlanKey = 'community' | 'pro' | 'team';
export type Syntax = 'keyword' | 'fn' | 'param' | 'number' | 'string' | 'comment' | 'op' | 'plain';

/** The switches for what the product cannot do yet. */
export type FlagId = 'hindiErrorMessages' | 'tracebackFollowsNames' | 'packageVocabulary' | 'sharedCodeDictionary';
export type Flags = Readonly<Record<FlagId, boolean>>;

/**
 * What each switch waits on. A switch goes on when the feature works for a
 * customer on production, never before; plan-steps.test.ts pins them, so
 * turning one on is a deliberate edit in two files.
 */
export const NOT_LIVE: Readonly<Record<FlagId, { what: string; waitsOn: string }>> = {
  hindiErrorMessages: {
    what: 'Error messages in Hindi. Only the Spanish and Arabic packs carry error messages; a Hindi traceback is worded in English today.',
    waitsOn: 'CORE-3080',
  },
  tracebackFollowsNames: {
    what: 'The traceback names a function as the localized file shows it. It shows only inside the error steps.',
    waitsOn: 'CORE-3081',
  },
  packageVocabulary: {
    what: 'Localized names from public packages. Not released.',
    waitsOn: 'the release of package vocabulary',
  },
  sharedCodeDictionary: {
    what: 'A teammate opens the same file in another language, names included. The shared code dictionary is not released.',
    waitsOn: 'the release of the shared code dictionary',
  },
};

/** What /pricing shows today: nothing that is not live. */
export const PLAN_STEP_FLAGS: Flags = {
  hindiErrorMessages: false,
  tracebackFollowsNames: false,
  packageVocabulary: false,
  sharedCodeDictionary: false,
};

const planName = (id: (typeof PLANS)[number]['id']) => PLANS.find((plan) => plan.id === id)!.name;

/**
 * The three plan groups: the plan's name as the cards name it, its column of
 * the feature table, and the line beside its name. The lines are experimental
 * (7 Dec 2026), a way to say what each tier is for.
 */
export const PLAN_GROUPS: Readonly<Record<PlanKey, { name: string; column: string; line: string }>> = {
  community: { name: planName('free'), column: 'Community', line: 'Programming languages in your language' },
  pro: { name: planName('individual'), column: 'Pro', line: 'Your ideas in your language' },
  team: { name: planName('team'), column: 'Team', line: 'Your solutions in your language' },
};

const nativeName = (code: string) => {
  const language = PACK_LANGUAGES.find((entry) => entry.code === code);
  if (!language) throw new Error(`plan steps: no Legesher Language Pack for "${code}"`);
  return language.native;
};

/** The language of the example, and the one a teammate picks. Both have a Language Pack. */
export const LANGUAGES = {
  source: nativeName('en'),
  example: nativeName('hi'),
  teammate: nativeName('es'),
  /** The language menu of the teammate step, in the order it lists them. */
  menu: ['en', 'hi', 'es', 'fr', 'sw'].map(nativeName),
} as const;

export type StepDef = {
  /** A fixed name for the step; a page that shows one step asks for it by this. */
  id: string;
  /** The feature's number, 1 to 12, shared with the other plan visuals. */
  feature?: number;
  plan?: PlanKey;
  /** The tokens of the file this step localizes. */
  category?: Category;
  title: string;
  desc: string;
  /** The row of the feature table (COMPARE) this step shows. */
  row?: string;
  /** Not live: the step shows only with this switch on. */
  needs?: FlagId;
  /** How long each phase of the step stays, in milliseconds. */
  waits: readonly number[];
  /** Other words or timing while a switch is on. */
  when?: readonly { flag: FlagId; title?: string; desc?: string; waits?: readonly number[] }[];
  /**
   * Where the words of the step come from: a run in plan-steps.recorded.json
   * (which names the command and the CLI version), text typed by hand that a
   * recorded run reads, or text written by hand for the example.
   */
  source: { kind: 'recorded' | 'typed' | 'written'; run?: string };
};

// A step shows what it will change, then changes it.
const SWAP = [1100, 2000] as const;

export const STEPS: readonly StepDef[] = [
  { id: 'english', title: 'Your file, in English', desc: `${FILE_NAME} as you wrote it`, waits: [2600], source: { kind: 'recorded', run: 'english' } },
  { id: 'keywords', feature: 1, plan: 'community', category: 'kw', title: 'Keywords', desc: 'from, import, class, def, if, raise, return', row: 'Keywords', waits: SWAP, source: { kind: 'recorded', run: 'localizeHindi' } },
  { id: 'built-in-functions', feature: 2, plan: 'community', category: 'bi', title: 'Built-in functions', desc: 'sum, round, print, classmethod', row: 'Built-in functions', waits: SWAP, source: { kind: 'recorded', run: 'localizeHindi' } },
  { id: 'exception-names', feature: 3, plan: 'community', category: 'ex', title: 'Exception names', desc: 'ValueError', row: 'Exception names', waits: SWAP, source: { kind: 'recorded', run: 'localizeHindi' } },
  { id: 'implicit-parameters', feature: 4, plan: 'community', category: 'ip', title: 'Implicit parameters (self and cls)', desc: 'self, cls', row: 'Implicit parameters (self and cls)', waits: SWAP, source: { kind: 'recorded', run: 'localizeHindi' } },
  { id: 'native-digits', feature: 5, plan: 'community', category: 'dg', title: 'Native digits', desc: '40, 60, 0.18, typed in Devanagari digits', row: 'Native digits', waits: SWAP, source: { kind: 'typed', run: 'hindi' } },
  {
    id: 'error-messages',
    feature: 6,
    plan: 'community',
    title: 'Error messages',
    desc: 'A mistake in your code, explained in your language',
    row: 'Error messages',
    needs: 'hindiErrorMessages',
    waits: [1600, 4500],
    source: { kind: 'written' },
  },
  {
    id: 'identifier-names',
    feature: 7,
    plan: 'pro',
    category: 'nm',
    title: 'Identifier names',
    desc: 'Invoice, total, prices, tax_rate and more',
    row: 'Identifier names',
    waits: SWAP,
    // With the error steps on, the open traceback follows the names.
    when: [{ flag: 'hindiErrorMessages', desc: 'Invoice, total, prices, tax_rate and more, in the terminal too', waits: [1100, 3400] }],
    source: { kind: 'written', run: 'hindi' },
  },
  { id: 'comments', feature: 8, plan: 'pro', category: 'cm', title: 'Comments', desc: '# add tax to the base amount', row: 'Comments', waits: SWAP, source: { kind: 'written', run: 'hindi' } },
  { id: 'docstrings', feature: 9, plan: 'pro', category: 'ds', title: 'Docstrings', desc: 'Return the total with tax.', row: 'Docstrings', waits: SWAP, source: { kind: 'written', run: 'hindi' } },
  {
    id: 'organization-registry',
    feature: 10,
    plan: 'team',
    category: 'rg',
    title: 'Organization registry configuration',
    desc: "Your organization's term for tax_rate: जीएसटी_दर, GST rate",
    row: 'Organization registry configuration',
    waits: SWAP,
    source: { kind: 'written', run: 'hindi' },
  },
  {
    id: 'package-vocabulary',
    feature: 11,
    plan: 'team',
    category: 'pk',
    title: 'Package vocabulary (Legesher Map)',
    desc: 'The Hugging Face Hub SDK: snapshot_download, repo_id',
    row: 'Package vocabulary',
    needs: 'packageVocabulary',
    // The words change, then a pointer rests on one and its original name shows.
    waits: [1100, 1400, 3400],
    source: { kind: 'written' },
  },
  {
    id: 'shared-code-dictionary',
    feature: 12,
    plan: 'team',
    title: 'Shared code dictionary (Legesher Map)',
    desc: `A teammate picks ${LANGUAGES.teammate}, and the same file opens in Spanish`,
    row: 'Shared code dictionary',
    needs: 'sharedCodeDictionary',
    // The language menu opens, the pointer picks, the file opens in Spanish.
    waits: [1100, 900, 4000],
    source: { kind: 'written' },
  },
  {
    id: 'run',
    // 8 Dec 2026: "Fix it and run" on every version, as the canvas has it.
    title: 'Fix it and run',
    desc: 'The same output as the English file',
    waits: [4500],
    when: [
      { flag: 'sharedCodeDictionary', desc: 'The same output in every language' },
    ],
    source: { kind: 'recorded', run: 'hindi' },
  },
];

/** Words a segment of the file can carry. `es` and `mistake` are present only while their switch is on. */
export type Token = { en: string; hi: string; es?: string; reg?: string; cats: readonly Category[]; syn: Syntax; mistake?: boolean; hover?: boolean };
export type Plain = { text: string; syn: Syntax };
export type Segment = string | Plain | Token;

/** A span of terminal text in the example's language, and in the teammate's once that switch is on. */
export type Said = { hi: string; es?: string };
export type TerminalPart = Said | Segment;

export const isToken = (part: TerminalPart): part is Token => typeof part === 'object' && 'cats' in part;
export const isSaid = (part: TerminalPart): part is Said => typeof part === 'object' && !('cats' in part) && !('text' in part);

/** One moment of the animation: everything the page shows, as the script applies it. */
export type Frame = {
  /** Which step of the list is current. */
  step: number;
  /** The categories localized so far, and the one being shown. */
  on: string;
  cur: string;
  /** The plan whose colour marks the words being shown. */
  plan: PlanKey | '';
  /** The terminal blocks in view: base, run, errcmd, err. */
  term: string;
  /** 'es' once the teammate has opened the file. */
  view: '' | 'es';
  /** The mistake is in the file. */
  err: boolean;
  /** The pointer rests on a package name. */
  hover: boolean;
  /** The language menu: closed, open, or open with the pointer on the teammate's language. */
  menu: '' | 'open' | 'pick';
  /** The language and the plan named in the editor's title bar. */
  lang: string;
  label: string;
  wait: number;
};

export type StepView = { index: number; id: string; n: number; feature?: number; plan?: PlanKey; title: string; desc: string };

export type PlanStepsModel = {
  fileName: string;
  steps: readonly StepView[];
  /** The list as it is laid out: the opening step, a group per plan, the closing step. */
  groups: readonly { plan?: PlanKey; steps: readonly StepView[] }[];
  lines: readonly (readonly Segment[])[];
  frames: readonly Frame[];
  terminal: {
    base: { command: string; output: string };
    run: readonly { command: string; output: string }[];
    same: string;
    error?: { command: readonly TerminalPart[]; lines: readonly { tone: 'head' | 'frame' | 'source' | 'message'; parts: readonly TerminalPart[] }[] };
  };
  menu?: { languages: readonly string[]; checked: string; pick: string };
  hoverCard?: { label: string; localized: string; original: string; note: string };
};

/** The section's heading and lead on /pricing. */
export const INTRO = {
  // 8 Dec 2026: the heading and lead in the decided words.
  heading: 'See the feature in action',
  lead: 'See how Legesher transforms the same Python file into your language and how each plan enhances the experience of building in your language.',
} as const;

/** What a screen reader hears in place of the moving editor. */
export const DESCRIPTION = `An animation of ${FILE_NAME} in a code editor. Each step in the list localizes one more part of the file into Hindi.`;

/** The one control (8 Dec 2026): a pause in the editor's title bar. The list of steps is the way to move between them. */
export const CONTROLS = { pause: 'Pause the animation' } as const;

const OUTPUT = '118.0';

const worded = (step: StepDef, flags: Flags) => {
  let { title, desc, waits } = step;
  for (const change of step.when ?? []) {
    if (!flags[change.flag]) continue;
    title = change.title ?? title;
    desc = change.desc ?? desc;
    waits = change.waits ?? waits;
  }
  return { title, desc, waits };
};

/** The file as the page may show it: what a switch holds back is taken out, not hidden. */
const linesFor = (flags: Flags): Segment[][] =>
  (LINES as readonly (readonly (string | Plain | (Token & { es: string }))[])[]).map((line) =>
    line.map((segment): Segment => {
      if (!isToken(segment)) return segment;
      if (segment.cats.includes('pk') && !flags.packageVocabulary) return { text: segment.en, syn: segment.syn };
      const { es, mistake, hover, ...token } = segment;
      return {
        ...token,
        ...(flags.sharedCodeDictionary ? { es } : {}),
        ...(mistake && flags.hindiErrorMessages ? { mistake } : {}),
        ...(hover ? { hover } : {}),
      };
    }),
  );

/**
 * Everything the component renders, for a set of switches. `only` keeps a
 * part of the steps, by id, for a page that shows one feature: the file
 * starts as the steps before it leave it.
 */
export function buildPlanSteps(flags: Flags = PLAN_STEP_FLAGS, options: { only?: readonly string[] } = {}): PlanStepsModel {
  const included = STEPS.filter((step) => !step.needs || flags[step.needs]);
  const at = (id: string) => included.findIndex((step) => step.id === id);
  const errorsFrom = at('error-messages');
  const teammateFrom = at('shared-code-dictionary');
  const run = at('run');
  const lines = linesFor(flags);

  const frames: (Frame & { id: string })[] = [];
  included.forEach((step, i) => {
    const { waits } = worded(step, flags);
    waits.forEach((wait, phase) => {
      const on = included.filter((other, j) => other.category && (j < i || (j === i && phase >= 1))).map((other) => other.category);
      const teammate = teammateFrom > -1 && (i > teammateFrom || (i === teammateFrom && phase === 2));
      const inError = errorsFrom > -1 && i >= errorsFrom && i < run;
      const plan = included.slice(0, i + 1).reduce<PlanKey | ''>((last, earlier) => earlier.plan ?? last, '');
      const label = plan && PLAN_GROUPS[plan].column;
      frames.push({
        id: step.id,
        step: i,
        on: on.join(' '),
        // The teammate step marks the names, once the file has opened in Spanish.
        cur: i === teammateFrom ? (phase === 2 ? 'nm' : '') : (step.category ?? ''),
        plan: step.plan ?? '',
        term: inError ? (i === errorsFrom && phase === 0 ? 'errcmd' : 'errcmd err') : i === run ? 'base run' : 'base',
        view: teammate ? 'es' : '',
        err: inError,
        hover: step.id === 'package-vocabulary' && phase === 2,
        menu: i === teammateFrom && phase < 2 ? (phase === 1 ? 'pick' : 'open') : '',
        lang: i === 0 ? LANGUAGES.source : teammate ? LANGUAGES.teammate : LANGUAGES.example,
        label: teammateFrom > -1 && i >= teammateFrom ? `${label} · Your teammate` : label,
        wait,
      });
    });
  });

  const all: StepView[] = included.map((step, index) => {
    const { title, desc } = worded(step, flags);
    return { index, id: step.id, n: index, feature: step.feature, plan: step.plan, title, desc };
  });

  // One feature's page: keep its steps and their frames. A step keeps its number in the
  // whole list; its place among the kept steps is counted from the first kept.
  const asked = options.only ? [...new Set(options.only)] : undefined;
  const kept = asked ? all.filter((step) => asked.includes(step.id)) : all;
  if (asked) {
    const unknown = asked.filter((id) => !kept.some((step) => step.id === id));
    if (unknown.length) throw new Error(`plan steps: no live step named ${unknown.join(', ')}`);
    if (!kept.length) throw new Error('plan steps: `only` names no step');
  }
  const position = new Map(kept.map((step, index) => [step.index, index]));
  const steps = kept.map((step) => ({ ...step, index: position.get(step.index)! }));
  const shown = frames.filter((frame) => position.has(frame.step)).map(({ id: _id, ...frame }) => ({ ...frame, step: position.get(frame.step)! }));

  const groups: { plan?: PlanKey; steps: StepView[] }[] = [];
  for (const step of steps) {
    const last = groups[groups.length - 1];
    if (last && last.plan === step.plan && step.plan) last.steps.push(step);
    else groups.push({ plan: step.plan, steps: [step] });
  }

  const total = lines.flat().find((segment) => isToken(segment) && segment.en === 'total') as Token;
  const frameLine = (line: number, where: Segment): TerminalPart[] => [
    { hi: `  फ़ाइल "${FILE_NAME}", पंक्ति ${line}, `, es: `  Archivo "${FILE_NAME}", línea ${line}, en ` },
    where,
    { hi: ' में', es: '' },
  ];
  // A traceback quotes a line without its indentation.
  const dedent = (line: readonly Segment[]) => (typeof line[0] === 'string' && line[0].trim() === '' ? line.slice(1) : line);
  const said = (part: TerminalPart): TerminalPart => (isSaid(part) && !flags.sharedCodeDictionary ? { hi: part.hi } : part);
  const error = flags.hindiErrorMessages
    ? {
        command: [`legesher run ${FILE_NAME} --lang `, { hi: 'hi', es: 'es' }].map(said),
        lines: (
          [
            { tone: 'head', parts: [{ hi: 'ट्रेसबैक (सबसे हाल की कॉल सबसे अंत में):', es: 'Rastreo (llamada más reciente al final):' }] },
            { tone: 'frame', parts: frameLine(TRACEBACK_LINES.call, '<module>') },
            { tone: 'source', parts: ['    ', ...dedent(lines[TRACEBACK_LINES.call - 1])] },
            { tone: 'frame', parts: frameLine(TRACEBACK_LINES.sum, flags.tracebackFollowsNames ? total : total.en) },
            { tone: 'source', parts: ['    ', ...dedent(lines[TRACEBACK_LINES.sum - 1])] },
            {
              tone: 'message',
              parts: [{ hi: "त्रुटिप्रकार: + के लिए असमर्थित ऑपरेंड प्रकार: 'int' और 'str'", es: "errordetipo: tipo(s) de operando no soportado(s) para +: 'int' y 'str'" }],
            },
          ] as const
        ).map((line) => ({ tone: line.tone, parts: line.parts.map(said) })),
      }
    : undefined;

  const hovered = lines.flat().find((segment) => isToken(segment) && segment.hover) as Token | undefined;

  return {
    fileName: FILE_NAME,
    steps,
    groups,
    lines,
    frames: shown,
    terminal: {
      base: { command: `python ${FILE_NAME}`, output: OUTPUT },
      run: [
        { command: `legesher run ${FILE_NAME} --lang hi`, output: OUTPUT },
        ...(flags.sharedCodeDictionary ? [{ command: `legesher run ${FILE_NAME} --lang es`, output: OUTPUT }] : []),
      ],
      same: 'Same output',
      error,
    },
    menu: flags.sharedCodeDictionary ? { languages: LANGUAGES.menu, checked: LANGUAGES.example, pick: LANGUAGES.teammate } : undefined,
    hoverCard: hovered
      ? { label: 'On hover', localized: hovered.hi, original: `${PACKAGE.module}.${hovered.en}`, note: 'The original name is always one hover away.' }
      : undefined,
  };
}

/** The row of the feature table a step shows, with its group and its cells. */
export const rowOf = (step: StepDef) => COMPARE.groups.flatMap((group) => group.rows).find((row) => row.feature === step.row);
