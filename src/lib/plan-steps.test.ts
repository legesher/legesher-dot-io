import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { stripTags } from './html-text';
import { COMPARE, PLANS, type Cell } from './pricing';
import { CONTROLS, DESCRIPTION, LANGUAGES, NOT_LIVE, PLAN_GROUPS, PLAN_STEP_FLAGS, STEPS, buildPlanSteps, isSaid, isToken, rowOf, type FlagId, type Flags, type PlanStepsModel } from './plan-steps';
import { FILE_NAME, LINES, fileText } from './plan-steps-file.mjs';
import recorded from './plan-steps.recorded.json';
import { PACKAGES, VERSION } from './features/example-recording.mjs';

// Guards for the plan steps on /pricing (CORE-3083, CORE-3084). The steps say
// which plan localizes what, so they are held to three things: the feature
// table (a step and its row agree on the name and the plan), the switches (a
// step the product cannot do yet never reaches the page), and what the
// published CLI printed for the example file.

const root = join(import.meta.dirname, '..', '..');
const FLAG_IDS = Object.keys(NOT_LIVE) as FlagId[];
const ALL_ON = Object.fromEntries(FLAG_IDS.map((id) => [id, true])) as Flags;
const ALL_OFF = Object.fromEntries(FLAG_IDS.map((id) => [id, false])) as Flags;
const without = (off: FlagId): Flags => ({ ...ALL_ON, [off]: false });

const featureSteps = STEPS.filter((step) => step.feature !== undefined);
const included = (cell: Cell) => (typeof cell === 'object' ? cell.value : cell) !== false;
const columnOf = (name: string) => COMPARE.columns.findIndex((column) => column.name === name);

type FileToken = { en: string; hi: string; es: string; reg?: string; cats: string[]; mistake?: boolean; hover?: boolean };
const fileTokens = (LINES as unknown[][]).flat().filter((segment): segment is FileToken => typeof segment === 'object' && segment !== null && 'cats' in segment);

/** The categories the Language Packs localize: the steps whose words are the CLI's own. */
const PACKS = STEPS.filter((step) => step.category && step.source.run === 'localizeHindi').map((step) => step.category!);

/** The categories a set of switches lets the steps localize, in step order. */
const categoriesOf = (flags: Flags) => STEPS.filter((step) => step.category && (!step.needs || flags[step.needs])).map((step) => step.category!);

describe('the plan steps and the feature table', () => {
  it('numbers the features 1 to 12, in order, each step under its own name', () => {
    expect(featureSteps.map((step) => step.feature)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(new Set(STEPS.map((step) => step.id)).size).toBe(STEPS.length);
    // The file in English opens the steps and the run closes them; neither is a feature.
    expect(STEPS[0].feature).toBeUndefined();
    expect(STEPS[STEPS.length - 1].feature).toBeUndefined();
  });

  it('names each plan group as the plan cards do, with a column of the feature table', () => {
    expect(Object.values(PLAN_GROUPS).map((group) => group.name)).toEqual(PLANS.map((plan) => plan.name));
    expect(Object.values(PLAN_GROUPS).map((group) => group.column)).toEqual(COMPARE.columns.map((column) => column.name));
  });

  // A step belongs to the first plan that includes its row: the plans below
  // it do not have the feature, and the plans above it do.
  it.each(featureSteps.map((step) => [step.id, step] as const))('%s: its row of the feature table, in its plan column', (_id, step) => {
    const row = rowOf(step);
    expect(row, `no row named "${step.row}" in COMPARE`).toBeDefined();
    const column = columnOf(PLAN_GROUPS[step.plan!].column);
    expect(column, step.plan).toBeGreaterThan(-1);
    expect(row!.cells.map(included), `${step.title}: ${COMPARE.columns.map((c) => c.name).join(', ')}`).toEqual(COMPARE.columns.map((_, i) => i >= column));
  });

  it.each(featureSteps.map((step) => [step.id, step] as const))('%s: named with the words of its row', (_id, step) => {
    const row = rowOf(step)!;
    expect([row.feature, `${row.feature} (${row.note})`]).toContain(step.title);
  });

  it('lists the rows of each table group in the order of the steps', () => {
    const number = new Map(featureSteps.map((step) => [step.row, step.feature!]));
    for (const group of COMPARE.groups) {
      const numbers = group.rows.map((row) => number.get(row.feature)).filter((n): n is number => n !== undefined);
      expect(numbers, group.title).toEqual([...numbers].sort((a, b) => a - b));
    }
    // Every step's row sits in one of the two localization groups.
    const localization = COMPARE.groups.filter((group) => /localization$/.test(group.title)).flatMap((group) => group.rows.map((row) => row.feature));
    expect(featureSteps.map((step) => step.row).filter((row) => !localization.includes(row!))).toEqual([]);
  });

  it.each(PACKS.map((category) => [category, STEPS.find((step) => step.category === category)!] as const))(
    '%s: the step lists the words of the file it localizes',
    (category, step) => {
      const inFile = new Set(fileTokens.filter((token) => token.cats.includes(category)).map((token) => token.en));
      expect(new Set(step.desc.split(', '))).toEqual(inFile);
    },
  );
});

describe('the words a step names', () => {
  it("names the organization's own term, and the package's names, as the file holds them", () => {
    const registry = fileTokens.find((token) => token.reg)!;
    const step = STEPS.find((entry) => entry.category === 'rg')!;
    expect(step.desc).toContain(registry.reg);
    expect(step.desc).toContain(registry.en);
    const packages = STEPS.find((entry) => entry.category === 'pk')!;
    for (const name of new Set(fileTokens.filter((token) => token.cats.includes('pk')).map((token) => token.en))) expect(packages.desc).toContain(name);
  });
});

describe('steps that are not live', () => {
  // A switch goes on the day its feature works for a customer on production.
  // Turning one on is a decision, made here as well as in plan-steps.ts.
  it('ships with every switch off', () => {
    expect(PLAN_STEP_FLAGS).toEqual(ALL_OFF);
    expect(Object.keys(PLAN_STEP_FLAGS).sort()).toEqual([...FLAG_IDS].sort());
  });

  it('gives every switch a reason and what it waits on', () => {
    for (const id of FLAG_IDS) {
      expect(NOT_LIVE[id].what.length, id).toBeGreaterThan(20);
      expect(NOT_LIVE[id].waitsOn.length, id).toBeGreaterThan(5);
    }
    // Every step held back names a switch that exists.
    expect(STEPS.filter((step) => step.needs && !FLAG_IDS.includes(step.needs)).map((step) => step.id)).toEqual([]);
  });

  /** Everything a visitor could be shown, as one string: the model the component renders from. */
  const shown = (model: PlanStepsModel) => JSON.stringify(model);

  // What each switch alone brings to the page, taken from the data it guards.
  // A word of the file is looked for whole, as the model holds it, so a short
  // Spanish word ("si") is never mistaken for part of another.
  const whole = (word: string) => JSON.stringify(word);
  const brings: Record<FlagId, { steps: string[]; words: string[] }> = {
    hindiErrorMessages: {
      steps: ['error-messages'],
      // The words of the Hindi traceback, and the title that goes with the mistake.
      words: ['ट्रेसबैक', 'त्रुटिप्रकार', 'पंक्ति', 'errcmd', '"mistake"'],
    },
    tracebackFollowsNames: { steps: [], words: [] },
    packageVocabulary: {
      steps: ['package-vocabulary'],
      words: [...fileTokens.filter((token) => token.cats.includes('pk')).map((token) => whole(token.hi)), 'On hover', '"hover":true'],
    },
    sharedCodeDictionary: {
      steps: ['shared-code-dictionary'],
      words: [...new Set(fileTokens.filter((token) => token.es !== token.en && !token.cats.includes('pk')).map((token) => whole(token.es))), LANGUAGES.teammate, 'Your teammate', '--lang es', '"es"'],
    },
  };

  it('knows words to look for, for every switch that holds a step back', () => {
    for (const id of FLAG_IDS) {
      expect(brings[id].steps, id).toEqual(STEPS.filter((step) => step.needs === id).map((step) => step.id));
      // With the switch on, its words are there to be found.
      for (const word of brings[id].words) expect(shown(buildPlanSteps(ALL_ON)), `${id}: ${word}`).toContain(word);
    }
  });

  // A switch that brings no words of its own (it changes one word inside the
  // error steps) has its own test below.
  it.each(FLAG_IDS.filter((id) => brings[id].words.length > 0))('%s off: its step and its words never render, whatever the other switches', (id) => {
    expect(brings[id].steps.length, id).toBeGreaterThan(0);
    for (const flags of [without(id), ALL_OFF]) {
      const model = buildPlanSteps(flags);
      for (const step of brings[id].steps) expect(model.steps.map((s) => s.id)).not.toContain(step);
      for (const word of brings[id].words) expect(shown(model), `${id}: ${word}`).not.toContain(word);
    }
  });

  it('names the function as written in a traceback until tracebacks follow the names', () => {
    const frameName = (flags: Flags) => buildPlanSteps(flags).terminal.error!.lines.filter((line) => line.tone === 'frame')[1].parts[1];
    expect(frameName(without('tracebackFollowsNames'))).toBe('total');
    expect(isToken(frameName(ALL_ON))).toBe(true);
  });

  it('shows no error scene, hover card or language menu with the switches off', () => {
    const model = buildPlanSteps(ALL_OFF);
    expect(model.terminal.error).toBeUndefined();
    expect(model.hoverCard).toBeUndefined();
    expect(model.menu).toBeUndefined();
    expect(model.frames.filter((frame) => frame.err || frame.hover || frame.menu || frame.view)).toEqual([]);
    expect(new Set(model.frames.map((frame) => frame.term))).toEqual(new Set(['base', 'base run']));
    expect(new Set(model.frames.map((frame) => frame.lang))).toEqual(new Set([LANGUAGES.source, LANGUAGES.example]));
  });

  it('numbers the steps it shows from 0, with no gap where a step is held back', () => {
    for (const flags of [ALL_OFF, ALL_ON, ...FLAG_IDS.map(without)]) {
      const model = buildPlanSteps(flags);
      expect(model.steps.map((step) => step.n)).toEqual(model.steps.map((_, i) => i));
      expect(model.steps.length).toBe(STEPS.filter((step) => !step.needs || flags[step.needs]).length);
    }
  });
});

describe('the frames', () => {
  it.each([
    ['as shipped', PLAN_STEP_FLAGS],
    ['with every switch on', ALL_ON],
  ])('%s: marks only the step being shown, in its plan colour, and localizes in step order', (_name, flags) => {
    const model = buildPlanSteps(flags);
    const defs = new Map(STEPS.map((step) => [step.id, step]));
    let before: string[] = [];
    for (const frame of model.frames) {
      const step = defs.get(model.steps[frame.step].id)!;
      // One category at most is marked, and it is the current step's.
      expect(frame.cur.split(' ').filter(Boolean).length).toBeLessThanOrEqual(1);
      if (step.category) expect(frame.cur).toBe(step.category);
      expect(frame.plan).toBe(step.plan ?? '');
      // Nothing localized is ever taken back, and only this step's category joins.
      const on = frame.on.split(' ').filter(Boolean);
      expect(on.slice(0, before.length)).toEqual(before);
      expect(on.slice(before.length).every((category) => category === step.category)).toBe(true);
      before = on;
      expect(frame.wait).toBeGreaterThanOrEqual(900);
    }
    expect(before).toEqual(categoriesOf(flags));
    // Every step has a frame, in order, and the loop comes back to the first.
    expect([...new Set(model.frames.map((frame) => frame.step))]).toEqual(model.steps.map((step) => step.index));
    expect(model.frames[0]).toMatchObject({ step: 0, on: '', cur: '', lang: LANGUAGES.source, term: 'base' });
  });

  it('shows one feature alone, on the file as the steps before it leave it', () => {
    const model = buildPlanSteps(PLAN_STEP_FLAGS, { only: ['identifier-names'] });
    expect(model.steps.map((step) => [step.id, step.index])).toEqual([['identifier-names', 0]]);
    expect(model.groups.map((group) => group.plan)).toEqual(['pro']);
    expect(model.frames.map((frame) => [frame.step, frame.on, frame.cur])).toEqual([
      [0, 'kw bi ex ip dg', 'nm'],
      [0, 'kw bi ex ip dg nm', 'nm'],
    ]);
    // A step that is not live cannot be asked for by name.
    expect(() => buildPlanSteps(PLAN_STEP_FLAGS, { only: ['package-vocabulary'] })).toThrow(/package-vocabulary/);
    expect(() => buildPlanSteps(PLAN_STEP_FLAGS, { only: [] })).toThrow(/names no step/);
    // A step asked for twice is shown once.
    expect(buildPlanSteps(PLAN_STEP_FLAGS, { only: ['comments', 'comments'] }).steps.map((step) => step.id)).toEqual(['comments']);
  });

  // The steps behind the switches, frame by frame, as the design of record plays them.
  it('plays the steps behind the switches in their phases', () => {
    const model = buildPlanSteps(ALL_ON);
    const of = (id: string) => model.frames.filter((frame) => model.steps[frame.step].id === id);
    // The command first, then its traceback; the mistake stays in the file until the run.
    expect(of('error-messages').map((frame) => frame.term)).toEqual(['errcmd', 'errcmd err']);
    const errorSteps = ['error-messages', 'identifier-names', 'comments', 'docstrings', 'organization-registry', 'package-vocabulary', 'shared-code-dictionary'];
    expect([...new Set(model.frames.filter((frame) => frame.err).map((frame) => model.steps[frame.step].id))]).toEqual(errorSteps);
    expect(model.frames.filter((frame) => frame.err && !frame.term.includes('errcmd'))).toEqual([]);
    // The package names change, then the pointer rests on one.
    expect(of('package-vocabulary').map((frame) => [frame.on.includes('pk'), frame.hover])).toEqual([[false, false], [true, false], [true, true]]);
    expect(model.frames.filter((frame) => frame.hover).length).toBe(1);
    // The menu opens, the pointer picks, the file opens in Spanish with its names marked.
    expect(of('shared-code-dictionary').map((frame) => [frame.menu, frame.view, frame.cur, frame.lang])).toEqual([
      ['open', '', '', LANGUAGES.example],
      ['pick', '', '', LANGUAGES.example],
      ['', 'es', 'nm', LANGUAGES.teammate],
    ]);
    expect(model.frames.filter((frame) => frame.menu || frame.view).every((frame) => ['shared-code-dictionary', 'run'].includes(model.steps[frame.step].id))).toBe(true);
    // The run: the mistake is gone, both languages run, the teammate's view stays.
    expect(of('run')).toMatchObject([{ term: 'base run', err: false, view: 'es', lang: LANGUAGES.teammate, label: 'Team · Your teammate', cur: '' }]);
    expect(model.terminal.run.map((run) => run.command)).toEqual([`legesher run ${FILE_NAME} --lang hi`, `legesher run ${FILE_NAME} --lang es`]);
    // The timings of the design of record: one loop is 54.4 seconds.
    expect(model.frames.reduce((sum, frame) => sum + frame.wait, 0)).toBe(54400);
  });
});

describe('the plan steps and the recorded CLI output', () => {
  const runs = recorded.runs;
  const model = buildPlanSteps(PLAN_STEP_FLAGS);

  it('records which CLI the words came from', () => {
    // The pinned CLI, and every Legesher package the run used at its pinned release, the Language Packs
    // among them (src/lib/features/example-recording.mjs pins them for both recorders).
    expect(recorded.recorded.cli).toBe(`legesher ${VERSION}`);
    expect(recorded.recorded.packages).toEqual({ legesher: VERSION, ...PACKAGES });
    expect(recorded.recorded.script).toBe('scripts/record-plan-steps.mjs');
    expect(existsSync(join(root, recorded.recorded.script))).toBe(true);
    // Every step says where its words come from; a run it names is in the recording.
    for (const step of STEPS) if (step.source.run) expect(Object.keys(runs), step.id).toContain(step.source.run);
    expect(STEPS.filter((step) => step.source.kind === 'recorded' && !step.source.run).map((step) => step.id)).toEqual([]);
    // A step that is not live has no recording to point to.
    expect(STEPS.filter((step) => step.needs && step.source.kind !== 'written').map((step) => step.id)).toEqual([]);
  });

  it('starts from the file the recording ran, with the output the terminal shows', () => {
    expect(fileText()).toBe(runs.english.file);
    expect(runs.english.command).toBe(model.terminal.base.command);
    expect(runs.english.output).toBe(model.terminal.base.output);
  });

  // Keywords, built-in functions, exception names and implicit parameters:
  // the file after those four steps is the file the CLI wrote, to the byte.
  it('localizes the four pack categories exactly as the CLI wrote them, in Hindi and in Spanish', () => {
    expect(fileText({ on: PACKS, view: 'hi' })).toBe(runs.localizeHindi.written);
    expect(fileText({ on: PACKS, view: 'es' })).toBe(runs.localizeSpanish.written);
    // Devanagari with combining marks: the words are the pack's own, not look-alikes.
    expect(runs.localizeHindi.written).toContain('परिभाषितकरना');
    expect(runs.localizeHindi.written.normalize('NFD')).toMatch(/़/);
  });

  it('ends on a file the CLI ran, native digits and names included, with the same output', () => {
    expect(fileText({ on: categoriesOf(PLAN_STEP_FLAGS), view: 'hi' })).toBe(runs.hindi.file);
    expect(runs.hindi.exit).toBe(0);
    expect(runs.hindi.file).toMatch(/[०-९]/);
    expect(model.terminal.run).toEqual([{ command: runs.hindi.command, output: runs.hindi.output }]);
    expect(runs.hindi.output).toBe(runs.english.output);
  });

  // The ledger for Hindi error messages: the recording shows how the CLI words
  // a Hindi traceback. While it is worded in English the switch stays off; a
  // recording that shows Hindi is what lets it go on, with the recorded words.
  it('keeps Hindi error messages off while the CLI words a Hindi traceback in English', () => {
    const wordedInEnglish = runs.hindiMistake.output.startsWith('Traceback (most recent call last):');
    expect(runs.hindiMistake.exit).toBe(1);
    // The exception's name is already Hindi; the sentence after it is not.
    expect(runs.hindiMistake.output).toMatch(/\nत्रुटिप्रकार: unsupported operand type/);
    if (wordedInEnglish) expect(PLAN_STEP_FLAGS.hindiErrorMessages, 'the published CLI has no Hindi error messages yet').toBe(false);
    // Once it is worded in Hindi, the error steps as they would ship say what the CLI printed, line for line.
    else expect(saidLines(buildPlanSteps({ ...PLAN_STEP_FLAGS, hindiErrorMessages: true }), 'hi')).toEqual(messageLines(runs.hindiMistake.output));
  });

  // What the recording shows of the other traceback switch: for a file that
  // holds the Hindi names itself, the CLI already names the function as the
  // file does. The switch stays for the case the recording cannot make, a
  // file whose names a model localized.
  it('records how the CLI names the function in a traceback of the Hindi file', () => {
    const name = fileTokens.find((token) => token.en === 'total')!.hi;
    expect(runs.hindiMistake.output).toMatch(new RegExp(`line 9, in ${name}\\n`));
  });

  /** A traceback's own lines (not the source lines it quotes), with the working folder taken out. */
  const messageLines = (output: string) =>
    output
      .split('\n')
      .filter((line) => !line.startsWith('    '))
      .map((line) => line.replace('~/demo/', ''));
  const saidLines = (built: PlanStepsModel, language: 'hi' | 'es') =>
    built.terminal
      .error!.lines.filter((line) => line.tone !== 'source')
      .map((line) => line.parts.map((part) => (typeof part === 'string' ? part : isSaid(part) ? part[language] : isToken(part) ? part[language] : part.text)).join(''));

  it('words the Spanish traceback as the CLI does', () => {
    expect(runs.spanishMistake.exit).toBe(1);
    expect(saidLines(buildPlanSteps(ALL_ON), 'es')).toEqual(messageLines(runs.spanishMistake.output));
    expect(runs.spanish.output).toBe(runs.english.output);
  });

  it('quotes the lines of the file a traceback of the mistake names', () => {
    const lines = fileText({ on: PACKS, view: 'es', mistake: true }).split('\n');
    const quoted = runs.spanishMistake.output.split('\n').filter((line) => line.startsWith('    ')).map((line) => line.trim());
    const numbers = [...runs.spanishMistake.output.matchAll(/línea (\d+)/g)].map(([, n]) => Number(n));
    expect(numbers.map((n) => lines[n - 1].trim())).toEqual(quoted);
    const built = buildPlanSteps(ALL_ON).terminal.error!.lines.filter((line) => line.tone === 'source');
    expect(built.map((line) => line.parts.map((part) => (typeof part === 'string' ? part : isToken(part) ? (part.mistake ? `"${part.en}"` : part.en) : 'text' in part ? part.text : '')).join(''))).toEqual(
      numbers.map((n) => `    ${fileText({ mistake: true }).split('\n')[n - 1].trim()}`),
    );
  });
});

describe('PlanSteps.astro', () => {
  const source = readFileSync(join(root, 'src', 'components', 'PlanSteps.astro'), 'utf-8');

  it.each([...new Set(STEPS.map((step) => step.category).filter(Boolean))])('%s: has a rule that marks the category, and one that shows its words', (category) => {
    expect(source).toContain(`[data-cur~='${category}'] [data-c~='${category}']`);
    expect(source).toContain(`[data-on~='${category}'] [data-c~='${category}'] > [data-v=`);
  });

  it('loads its script as a file and carries no inline style or handler', () => {
    expect(source).toMatch(/<script src="\/scripts\/plan-steps\.js" is:inline><\/script>/);
    const template = source.slice(source.indexOf('---', 3), source.indexOf('<style>'));
    expect(template).not.toMatch(/\sstyle=/);
    expect(template).not.toMatch(/\son[a-z]+=/);
    expect(existsSync(join(root, 'public', 'scripts', 'plan-steps.js'))).toBe(true);
  });

  it('stops every transition for a visitor who asks for reduced motion', () => {
    const transitions = [...source.matchAll(/\.(ps-[a-z-]+)[^{}]*\{[^}]*transition:/g)].map(([, name]) => name);
    const reduced = source.slice(source.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(transitions.length).toBeGreaterThan(0);
    // One rule inside the query names every class that moves, and turns its transition off.
    const rule = reduced.match(/\{\s*([^{}]*)\{\s*transition: none;\s*\}/)?.[1] ?? '';
    for (const name of new Set(transitions)) expect(rule, name).toContain(`.${name}`);
    // Nothing plays there, so the pause and the line under the step are not shown.
    const hidden = reduced.match(/([^{}]*)\{\s*display: none;\s*\}/)?.[1] ?? '';
    expect(hidden).toContain('.ps-toggle[data-ready]');
    expect(hidden).toContain('.ps-progress');
  });

  // 8 Dec 2026: no player controls. One pause, in the editor's title bar; the list is the way to move.
  it('has one control, the pause in the editor, and a line that stops when the steps stop', () => {
    const template = source.slice(source.indexOf('---', 3), source.indexOf('<style>'));
    expect(template.match(/<button\b/g)?.length).toBe(2);
    expect(template).not.toMatch(/data-steps-(?:previous|next|bar)\b/);
    const titleBar = template.slice(template.indexOf('data-steps-chrome'), template.indexOf('data-steps-file'));
    expect(titleBar).toContain('data-steps-toggle');
    expect(source).toMatch(/\[data-ready\] \.ps-step\[data-state='cur'\] \.ps-fill \{\s*animation: ps-fill var\(--ps-dur[^)]*\) linear var\(--ps-from[^)]*\) both;/);
    // The hold must outrank the rule that starts the line, whose shorthand sets the play state to
    // running: the same selector with [data-held] added, and later in the file.
    const starts = source.indexOf("[data-ready] .ps-step[data-state='cur'] .ps-fill {");
    const holds = source.indexOf("[data-ready][data-held] .ps-step[data-state='cur'] .ps-fill {\n    animation-play-state: paused;");
    expect(starts).toBeGreaterThan(-1);
    expect(holds).toBeGreaterThan(starts);
  });

  // The switches are one constant, pinned above. The component takes no
  // switches of its own, so no page can turn a step on for itself.
  it('takes its switches from PLAN_STEP_FLAGS alone, on every page that mounts it', () => {
    expect(source).toContain('buildPlanSteps(PLAN_STEP_FLAGS, { only })');
    expect(source.slice(source.indexOf('interface Props'), source.indexOf('}', source.indexOf('interface Props')))).not.toMatch(/flags/i);
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
    const mounts = walk(join(root, 'src'))
      .filter((file) => /\.(?:astro|mdx|tsx)$/.test(file))
      .flatMap((file) => [...readFileSync(file, 'utf-8').matchAll(/<PlanSteps\b[^>]*>/g)].map(([tag]) => ({ file: file.slice(root.length + 1), tag })));
    expect(mounts.map((mount) => mount.file)).toContain('src/pages/pricing.astro');
    expect(mounts.filter((mount) => /flags/.test(mount.tag))).toEqual([]);
  });
});

// The script, run against a stand-in page: the frames it applies, the timer it
// keeps, and the timer it never starts under reduced motion.
describe('plan-steps.js', () => {
  const source = readFileSync(join(root, 'public', 'scripts', 'plan-steps.js'), 'utf-8');
  const model = buildPlanSteps(ALL_ON);

  const element = (initial: Record<string, string> = {}) => {
    const attrs = new Map(Object.entries(initial));
    const listeners: Record<string, (() => void)[]> = {};
    return {
      textContent: '',
      offsetWidth: 0,
      style: { props: new Map<string, string>(), setProperty(name: string, value: string) { this.props.set(name, value); } },
      scrolled: [] as unknown[],
      hasAttribute: (name: string) => attrs.has(name),
      getAttribute: (name: string) => attrs.get(name) ?? null,
      setAttribute: (name: string, value: string) => void attrs.set(name, value),
      removeAttribute: (name: string) => void attrs.delete(name),
      addEventListener: (type: string, fn: () => void) => void (listeners[type] ??= []).push(fn),
      click: () => (listeners.click ?? []).forEach((fn) => fn()),
      scrollIntoView(options: unknown) {
        this.scrolled.push(options);
      },
    };
  };

  const page = ({ reduce = false, observer = true, stacked = false, frames = model.frames as readonly unknown[] | string } = {}) => {
    const buttons = model.steps.map((step) => element({ disabled: '', 'data-n': String(step.n), 'data-title': step.title, ...(step.plan ? { 'data-step-plan': step.plan } : {}) }));
    // The visitor's motion setting, which can change while the page is open.
    const motion = { matches: reduce, listeners: [] as (() => void)[], addEventListener: (_type: string, fn: () => void) => void motion.listeners.push(fn) };
    const setReduce = (value: boolean) => {
      motion.matches = value;
      motion.listeners.forEach((fn) => fn());
    };
    const parts: Record<string, ReturnType<typeof element>> = {
      '[data-steps-caption]': element(),
      '[data-steps-toggle]': element({ 'aria-pressed': 'false' }),
      '[data-steps-lang]': element(),
      '[data-steps-label]': element(),
      '[data-steps-caption-n]': element(),
      '[data-steps-caption-title]': element(),
      '[data-steps-editor]': element(),
    };
    const rootElement = {
      ...element({ 'data-frames': typeof frames === 'string' ? frames : JSON.stringify(frames) }),
      querySelector: (selector: string) => parts[selector] ?? null,
      querySelectorAll: (selector: string) => (selector === '[data-step-button]' ? buttons : []),
    };
    const timers: { id: number; fn: () => void; ms: number }[] = [];
    let started = 0;
    let seen: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
    const window: Record<string, unknown> = {
      matchMedia: (query: string) => (query.includes('reduced-motion') ? motion : { matches: stacked, addEventListener: () => {} }),
      setTimeout: (fn: () => void, ms: number) => {
        started += 1;
        timers.push({ id: started, fn, ms });
        return started;
      },
      clearTimeout: (id: number) => void timers.splice(0, timers.length, ...timers.filter((timer) => timer.id !== id)),
    };
    if (observer) {
      window.IntersectionObserver = class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          seen = callback;
        }
        observe() {}
      };
    }
    // A clock the test moves by hand.
    const clock = { now: 1_000_000 };
    const run = () =>
      runInNewContext(source, { window, Date: { now: () => clock.now }, document: { querySelectorAll: (selector: string) => (selector === '[data-plan-steps]' ? [rootElement] : []) } });
    run();
    return {
      root: rootElement,
      buttons,
      parts,
      timers,
      run,
      setReduce,
      clock,
      started: () => started,
      scrollTo: (isIntersecting: boolean) => seen?.([{ isIntersecting }]),
      /** Lets the waiting timer fire, as the clock would. */
      tick: () => timers.shift()?.fn(),
      state: () => ({ on: rootElement.getAttribute('data-on'), cur: rootElement.getAttribute('data-cur'), current: buttons.findIndex((button) => button.getAttribute('data-state') === 'cur') }),
    };
  };

  it('starts no timer for a visitor who asks for reduced motion, and the steps still answer a click', () => {
    const { root: rootElement, buttons, parts, started, scrollTo, state } = page({ reduce: true });
    scrollTo(true);
    expect(started()).toBe(0);
    // The list works: a picked step shows as it ends.
    expect(parts['[data-steps-caption]'].hasAttribute('data-ready')).toBe(true);
    const pickAt = model.steps.findIndex((step) => step.id === 'identifier-names');
    buttons[pickAt].click();
    expect(state()).toEqual({ on: 'kw bi ex ip dg nm', cur: 'nm', current: pickAt });
    expect(rootElement.getAttribute('data-mark')).toBe('pro');
    buttons[pickAt + 1].click();
    expect(state().current).toBe(pickAt + 1);
    buttons[pickAt - 1].click();
    expect(state().current).toBe(pickAt - 1);
    expect(rootElement.hasAttribute('data-held')).toBe(true);
    // Nor does the play button start one, pressed any number of times, on screen or off.
    for (let press = 0; press < 3; press += 1) parts['[data-steps-toggle]'].click();
    scrollTo(false);
    scrollTo(true);
    expect(started()).toBe(0);
    // Every step answers a click only once the script has run.
    expect(buttons.filter((button) => button.hasAttribute('disabled'))).toEqual([]);
  });

  it('stops the timer the moment a visitor turns reduced motion on, and plays again when they turn it off', () => {
    const { timers, setReduce, scrollTo, started, parts } = page();
    scrollTo(true);
    expect(timers.length).toBe(1);
    setReduce(true);
    expect(timers).toEqual([]);
    const before = started();
    parts['[data-steps-toggle]'].click();
    parts['[data-steps-toggle]'].click();
    scrollTo(true);
    expect(started()).toBe(before);
    setReduce(false);
    expect(timers.length).toBe(1);
  });

  it('waits until the editor is on screen, then plays each frame for its own time, in a loop', () => {
    const { timers, started, scrollTo, tick, state, root: rootElement } = page();
    expect(started()).toBe(0);
    scrollTo(true);
    expect(timers.map((timer) => timer.ms)).toEqual([model.frames[0].wait]);
    for (let i = 1; i < model.frames.length; i += 1) {
      tick();
      expect(state().current, `frame ${i}`).toBe(model.frames[i].step);
      expect(rootElement.getAttribute('data-on')).toBe(model.frames[i].on);
      expect(timers.map((timer) => timer.ms)).toEqual([model.frames[i].wait]);
    }
    tick();
    expect(state()).toEqual({ on: '', cur: '', current: 0 });
    // Off screen it stops; back on screen it goes on from where it was.
    scrollTo(false);
    expect(timers).toEqual([]);
    scrollTo(true);
    expect(timers.length).toBe(1);
  });

  it('applies everything a frame holds: the language, the plan, the terminal, the menu and the pointer', () => {
    const { root: rootElement, parts, buttons } = page();
    const hover = model.frames.findIndex((frame) => frame.hover);
    const stepOf = (index: number) => model.frames[index].step;
    // Picking a step shows its last frame.
    buttons[stepOf(hover)].click();
    expect(rootElement.hasAttribute('data-hover')).toBe(true);
    expect(rootElement.hasAttribute('data-err')).toBe(true);
    expect(rootElement.getAttribute('data-term')).toBe('errcmd err');
    expect(parts['[data-steps-lang]'].textContent).toBe(LANGUAGES.example);
    expect(parts['[data-steps-label]'].textContent).toBe('Team');
    expect(parts['[data-steps-caption-title]'].textContent).toBe(model.steps[stepOf(hover)].title);
    expect(parts['[data-steps-caption-n]'].getAttribute('data-step-plan')).toBe('team');
    expect(buttons[stepOf(hover)].getAttribute('aria-current')).toBe('step');
    buttons[buttons.length - 1].click();
    expect(rootElement.hasAttribute('data-hover')).toBe(false);
    expect(rootElement.hasAttribute('data-err')).toBe(false);
    expect(rootElement.getAttribute('data-view')).toBe('es');
    expect(parts['[data-steps-lang]'].textContent).toBe(LANGUAGES.teammate);
    expect(parts['[data-steps-caption-n]'].hasAttribute('data-step-plan')).toBe(false);
    expect(buttons.filter((button) => button.hasAttribute('aria-current')).length).toBe(1);
  });

  it('pauses on the button or on a picked step, and plays again on the button', () => {
    const { parts, buttons, timers, scrollTo, state } = page();
    const toggle = parts['[data-steps-toggle]'];
    scrollTo(true);
    toggle.click();
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(timers).toEqual([]);
    toggle.click();
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(timers.length).toBe(1);
    buttons[3].click();
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(timers).toEqual([]);
    expect(state().current).toBe(3);
    // Playing again goes on from the picked step.
    toggle.click();
    expect(timers.map((timer) => timer.ms)).toEqual([model.frames.filter((frame) => frame.step === 3).pop()!.wait]);
  });

  it('keeps the time left in the frame across a pause, so the line and the steps stay together', () => {
    const { parts, timers, scrollTo, clock, root: rootElement } = page();
    const toggle = parts['[data-steps-toggle]'];
    scrollTo(true);
    expect(rootElement.hasAttribute('data-held')).toBe(false);
    clock.now += 700;
    toggle.click();
    expect(rootElement.hasAttribute('data-held')).toBe(true);
    clock.now += 5000;
    toggle.click();
    expect(rootElement.hasAttribute('data-held')).toBe(false);
    expect(timers.map((timer) => timer.ms)).toEqual([model.frames[0].wait - 700]);
    // Off screen holds the line too.
    scrollTo(false);
    expect(rootElement.hasAttribute('data-held')).toBe(true);
  });

  // The line under each step: the step's own time, started from how far in the frame is.
  it("gives the line each step's time, and where in the step it starts", () => {
    const { root: rootElement, buttons, tick, scrollTo } = page();
    const timeOf = (step: number) => model.frames.filter((frame) => frame.step === step).reduce((sum, frame) => sum + frame.wait, 0);
    scrollTo(true);
    let last = -1;
    for (let i = 0; i < model.frames.length; i += 1) {
      const frame = model.frames[i];
      if (frame.step !== last) {
        // A step's first frame starts its line at the beginning.
        expect(rootElement.style.props.get('--ps-dur'), `frame ${i}`).toBe(`${timeOf(frame.step)}ms`);
        expect(rootElement.style.props.get('--ps-from'), `frame ${i}`).toBe('0ms');
        last = frame.step;
      }
      tick();
    }
    // A picked step shows its last frame, so its line starts where that frame begins.
    const step = model.frames.find((frame) => model.frames.filter((other) => other.step === frame.step).length > 1)!.step;
    const frames = model.frames.filter((frame) => frame.step === step);
    buttons[step].click();
    expect(rootElement.style.props.get('--ps-dur')).toBe(`${timeOf(step)}ms`);
    expect(rootElement.style.props.get('--ps-from')).toBe(`${-(timeOf(step) - frames[frames.length - 1].wait)}ms`);
  });

  it("brings the step's name and the editor back to the top when a step is picked from under them", () => {
    const narrow = page({ stacked: true });
    narrow.buttons[2].click();
    // The name of the step sits above the editor, so both come back into view.
    expect(narrow.parts['[data-steps-caption]'].scrolled).toEqual([{ block: 'start', behavior: 'smooth' }]);
    expect(narrow.parts['[data-steps-editor]'].scrolled).toEqual([]);
    const still = page({ stacked: true, reduce: true });
    still.buttons[2].click();
    expect(still.parts['[data-steps-caption]'].scrolled).toEqual([{ block: 'start', behavior: 'auto' }]);
    const wide = page();
    wide.buttons[2].click();
    expect(wide.parts['[data-steps-caption]'].scrolled).toEqual([]);
  });

  it('plays where the browser cannot say what is on screen, runs once, and leaves a page without frames alone', () => {
    const old = page({ observer: false });
    expect(old.timers.length).toBe(1);
    old.run();
    expect(old.timers.length).toBe(1);
    // Frames it cannot play leave the page as built: nothing readied, no step switched on, no timer.
    for (const frames of ['', '[]', 'not json', 'null', '{}', '[null]', '[{}]', JSON.stringify([{ ...model.frames[0], wait: 0 }])]) {
      const empty = page({ frames, observer: false });
      expect(empty.started(), frames).toBe(0);
      expect(empty.root.hasAttribute('data-ready'), frames).toBe(false);
      expect(empty.root.getAttribute('data-on'), frames).toBeNull();
      expect(empty.buttons.every((button) => button.hasAttribute('disabled')), frames).toBe(true);
    }
  });
});

/**
 * Removes every match, repeating until nothing changes, as html-text.ts does,
 * so removing one match cannot join its neighbours into a new one. The input
 * is this site's own build output.
 */
const dropAll = (html: string, pattern: RegExp) => {
  let previous: string;
  do {
    previous = html;
    html = html.replace(pattern, '');
  } while (html !== previous);
  return html;
};

/**
 * Every Hindi or Spanish word, step title and label that one switch alone
 * brings to the steps as shipped. A switch that changes nothing by itself
 * (the traceback's function name, which shows only inside the error steps)
 * brings none.
 */
const wordsOf = (id: FlagId) => {
  const withIt = JSON.stringify(buildPlanSteps({ ...PLAN_STEP_FLAGS, [id]: true }));
  const withoutIt = JSON.stringify(buildPlanSteps(PLAN_STEP_FLAGS));
  return new Set(
    [...withIt.matchAll(/"(?:hi|es|reg|title|desc|localized|note|lang|label)":"((?:[^"\\]|\\.)+)"/g)]
      .map(([, word]) => JSON.parse(`"${word}"`) as string)
      .filter((word) => word.trim().length > 2 && !withoutIt.includes(JSON.stringify(word).slice(1, -1))),
  );
};

describe('the words a switch brings', () => {
  it('finds words for every switch that holds a step back', () => {
    for (const id of FLAG_IDS) if (STEPS.some((step) => step.needs === id)) expect(wordsOf(id).size, id).toBeGreaterThan(0);
  });
});

// The built page. CI builds before it tests; locally run `npm run build` first.
const output = join(root, '.vercel', 'output', 'static');
const builtPage = ['pricing/index.html', 'pricing.html'].map((path) => join(output, path)).find(existsSync);
const suite = builtPage || process.env.CI ? describe : describe.skip;

suite('the plan steps on the built /pricing page (needs npm run build)', () => {
  const html = builtPage ? readFileSync(builtPage, 'utf-8') : '';
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const section = main.slice(main.lastIndexOf('<section', main.indexOf('id="plan-steps"')), main.lastIndexOf('<section', main.indexOf('id="lead-in"')));
  const decode = (text: string) =>
    text
      .replace(/&#39;|&#x27;|&apos;/g, "'")
      .replace(/&quot;|&#34;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  const model = buildPlanSteps(PLAN_STEP_FLAGS);

  it('sits between the plans and the lead-in', () => {
    const order = ['id="plans"', 'data-price-terms', 'id="plan-steps"', 'data-plan-steps', 'id="lead-in"', 'id="features"'].map((mark) => main.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(section).toContain('data-plan-steps');
  });

  it('carries the frames the script plays, and loads the script as a file', () => {
    const frames = section.match(/data-frames="([^"]*)"/)?.[1];
    expect(JSON.parse(decode(frames ?? ''))).toEqual(model.frames);
    expect(section).toMatch(/<script src="\/scripts\/plan-steps\.js"><\/script>/);
    expect(section.match(/<script\b/g)?.length).toBe(1);
    expect(section).not.toMatch(/\sstyle="/);
  });

  it('lists the steps the switches allow, in order, as buttons', () => {
    const buttons = [...section.matchAll(/<button\b[^>]*data-step-button="([^"]+)"[^>]*>/g)].map(([tag, id]) => ({ id, title: decode(tag.match(/data-title="([^"]*)"/)?.[1] ?? ''), n: tag.match(/data-n="(\d+)"/)?.[1] }));
    expect(buttons).toEqual(model.steps.map((step) => ({ id: step.id, title: step.title, n: String(step.n) })));
    expect([...section.matchAll(/data-steps-group="([a-z]+)"/g)].map(([, plan]) => plan)).toEqual(model.groups.filter((group) => group.plan).map((group) => group.plan));
  });

  // The file on the page, read as a visitor's browser lays it out before any
  // step: the English form of every word, with the file's own spaces.
  it('shows the file as the CLI ran it, space for space', () => {
    const lines = [...section.matchAll(/<span\b[^>]*data-line[^>]*>([\s\S]*?)<\/span><\/div>/g)].map(([, inner]) =>
      // The forms a browser hides before any step are taken out whole, then the tags.
      decode(stripTags(dropAll(dropAll(inner, /<span\b[^>]*class="[^"]*ps-q[^"]*"[^>]*>[^<]*<\/span>/g), /<span\b[^>]*data-v="(?:hi|reg|es)"[^>]*>[^<]*<\/span>/g))),
    );
    expect(`${lines.join('\n')}\n`).toBe(recorded.runs.english.file);
    expect(section).toContain(`>${FILE_NAME}<`);
  });

  it('switches the step buttons off until the script runs, and names what a screen reader gets', () => {
    const buttons = [...section.matchAll(/<button\b[^>]*data-step-button[^>]*>/g)].map(([tag]) => tag);
    expect(buttons.length).toBe(model.steps.length);
    expect(buttons.filter((tag) => !/\sdisabled\b/.test(tag))).toEqual([]);
    expect(buttons.filter((tag) => /aria-current="step"/.test(tag)).length).toBe(1);
    // The moving editor and terminal are silent; the description stands in for them.
    const figure = section.slice(section.indexOf('<figure'), section.indexOf('</figure>'));
    expect(decode(figure.match(/<figcaption\b[^>]*class="sr-only"[^>]*>([^<]*)<\/figcaption>/)?.[1] ?? '')).toBe(DESCRIPTION);
    const silent = ['data-steps-chrome', 'data-steps-file'].map((mark) => figure.match(new RegExp(`<div\\b[^>]*${mark}[^>]*>`))?.[0] ?? '');
    silent.push(figure.match(/<div\b[^>]*class="[^"]*ps-terminal[^"]*"[^>]*>/)?.[0] ?? '');
    if (model.menu) silent.push(figure.match(/<div\b[^>]*class="[^"]*ps-menu[^"]*"[^>]*>/)?.[0] ?? '');
    expect(silent.filter((tag) => !/aria-hidden="true"/.test(tag))).toEqual([]);
    // The one control, in the editor's title bar and outside everything silent: named, pressed when paused.
    const controls = [...figure.matchAll(/<button\b[^>]*>/g)].map(([tag]) => tag);
    expect(controls.length).toBe(1);
    expect(controls[0]).toContain('data-steps-toggle');
    expect(controls[0]).toContain(`aria-label="${CONTROLS.pause}"`);
    expect(controls[0]).toContain('aria-pressed="false"');
    expect(controls[0]).toMatch(/class="ps-toggle\b/);
    // Between the silent title bar's opening tag and the pause, the title bar has closed.
    const between = figure.slice(figure.indexOf('data-steps-chrome'), figure.indexOf('data-steps-toggle'));
    expect(between.match(/<\/div>/g)?.length ?? 0, 'the pause sits after the silent title bar closes').toBe((between.match(/<div\b/g)?.length ?? 0) + 1);
    expect(section).not.toMatch(/data-steps-(?:previous|next|bar)\b/);
    // On a narrow screen the step's name sits above the editor, silent and hidden until the script runs.
    const caption = section.match(/<p\b[^>]*data-steps-caption[^>]*>/)?.[0] ?? '';
    expect(caption).toMatch(/class="invisible [^"]*data-\[ready\]:visible[^"]*lg:hidden/);
    expect(caption).toContain('aria-hidden="true"');
    // Each step carries its line, silent.
    expect([...section.matchAll(/<span\b[^>]*class="ps-progress"[^>]*aria-hidden="true"/g)].length).toBe(model.steps.length);
  });

  it.each(FLAG_IDS.filter((id) => !PLAN_STEP_FLAGS[id] && wordsOf(id).size > 0))('%s is off: the page holds none of its words', (id) => {
    const page = decode(section);
    for (const word of wordsOf(id)) expect(page, `${id}: ${word}`).not.toContain(word);
  });

  // Any page may mount the steps. Wherever they are built, the same holds.
  it('holds no words of a switch that is off, on every built page that mounts the steps', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
    const pages = walk(output).filter((file) => file.endsWith('.html') && readFileSync(file, 'utf-8').includes('data-plan-steps'));
    expect(pages.map((file) => file.slice(output.length + 1))).toContain(builtPage!.slice(output.length + 1));
    const words = FLAG_IDS.filter((id) => !PLAN_STEP_FLAGS[id]).flatMap((id) => [...wordsOf(id)].map((word) => [id, word] as const));
    for (const file of pages) {
      const page = readFileSync(file, 'utf-8');
      // Each mount runs from its root to the script that follows it.
      const mounts = page.split(/(?=<div\b[^>]*data-plan-steps)/).slice(1).map((rest) => decode(rest.slice(0, rest.indexOf('/scripts/plan-steps.js'))));
      expect(mounts.length, file).toBeGreaterThan(0);
      for (const mount of mounts) for (const [id, word] of words) expect(mount, `${file.slice(output.length + 1)}: ${id}: ${word}`).not.toContain(word);
    }
  });
});
