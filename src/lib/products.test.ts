import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import * as cliSpec from '../../scripts/cli-sessions.spec.mjs';
import { stripTags } from './html-text';
import { PACK_LANGUAGES } from './pricing';
import { PRODUCTS } from './products';
import { SYNTAX_CLASSES, highlightLike } from './products/highlight';
import { TONE_CLASSES } from './products/tones';
import { showsRequests, type ProductPage, type Session, type TerminalPage, type TerminalStep } from './products/types';

// The product pages for tools run in a terminal show what the published CLI
// printed, recorded by scripts/record-cli-sessions.mjs. (The Legesher Bridge
// API's page shows recorded requests; src/lib/products-requests.test.ts holds
// it.) These guards keep four promises: every
// terminal shows a recorded session and only that; the recording matches what
// the recorder runs (its spec module), for the version it pins, with no trace
// of the throwaway folder; the example file is written in every language with
// a Language Pack, and every version ran to the same result; and the built
// page holds every session finished and readable and every version of the
// file, so a visitor with no script, or who asks for reduced motion, sees and
// hears all of it. The recorded output itself can only be checked by
// recording again.

type Mark = { tone: 'finding' | 'error'; match?: RegExp; from?: RegExp };
type Spec = {
  VERSION: string;
  FILE_NAME: string;
  FILE_LANGUAGE: string;
  NAMES: Record<string, [string, string, string]>;
  RESULT: string;
  SESSIONS: Record<string, { label: string; files?: Record<string, string | { language: string; source?: string; words?: [string, string][] }>; steps: { command: string; exit: number; mark?: Mark }[] }>;
  markedLines: (output: string, mark?: Mark) => number[];
};

// Each product page's recording spec, by slug. A new product page adds its
// recorder's spec module here.
const SPECS: Record<string, Spec> = {
  cli: cliSpec as unknown as Spec,
};

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');

// The pages whose windows replay a recording of the CLI.
const TERMINAL_PAGES = PRODUCTS.filter((product): product is TerminalPage => !showsRequests(product));

const terminalSteps = (product: TerminalPage) => product.steps.filter((step): step is TerminalStep => step.kind !== 'file');
const usedSessions = (product: TerminalPage) => [product.hero.session, ...terminalSteps(product).map((step) => step.session)];
// The kind of window each step shows, the hero's terminal first, in page order.
const usedKinds = (product: TerminalPage) => ['terminal', ...product.steps.map((step) => step.kind ?? 'terminal')];
const transcript = (session: Session) => session.steps.map((step) => `$ ${step.command}\n${step.output}`).join('\n');

// A letter of a script written right to left: Hebrew, Arabic, Syriac, Thaana,
// N'Ko and the rest of U+0590 to U+08FF, their presentation forms, and the
// right-to-left blocks beyond the first plane.
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;

const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');

describe('the product pages', () => {
  it('finds the CLI page among them', () => {
    expect(TERMINAL_PAGES.map((product) => product.slug)).toContain('cli');
  });
});

describe.each(TERMINAL_PAGES.map((product) => [product.slug, product] as const))('product page %s', (_, product) => {
  const { sessions, recorded, file } = product.recording;
  const spec = SPECS[product.slug];

  // The page shows every session but one: the home page's card has its own, so a change to the card
  // never changes the page.
  it('shows only recorded sessions, and every recorded session, the home page\'s card taking one of its own', () => {
    expect(usedSessions(product), 'the card\'s session is not on the page').not.toContain(product.card.session);
    const used = [...usedSessions(product), product.card.session];
    for (const id of used) expect(Object.keys(sessions), `session "${id}" is recorded`).toContain(id);
    expect(new Set(used).size, 'no session is shown twice').toBe(used.length);
    expect(Object.keys(sessions).sort()).toEqual([...used].sort());
  });

  it('shows the example file only when it was recorded', () => {
    const fileSteps = product.steps.filter((step) => step.kind === 'file').length;
    expect(fileSteps, 'at most one file window').toBeLessThanOrEqual(1);
    if (fileSteps) expect(file, 'the recording has the example file').toBeTruthy();
  });

  it('closes every backtick in a step\'s text, so code ends where it should', () => {
    for (const step of product.steps) {
      expect((step.text.match(/`/g) ?? []).length % 2, `"${step.title}"`).toBe(0);
    }
  });

  it('gives every session a description and at least one command', () => {
    for (const [id, session] of Object.entries(sessions)) {
      expect(session.label.trim(), `${id} has a description`).not.toBe('');
      expect(session.steps.length, `${id} has steps`).toBeGreaterThan(0);
      for (const step of session.steps) expect(step.command.trim(), `${id} step has a command`).not.toBe('');
    }
  });

  it('was recorded from the version the recorder pins, by the recorder', () => {
    expect(spec, `product "${product.slug}" has a recording spec`).toBeTruthy();
    expect(recorded.cli).toBe(`legesher ${spec.VERSION}`);
    expect(recorded.script).toBe('scripts/record-cli-sessions.mjs');
    expect(Object.keys(sessions), 'the same sessions as the spec, in order').toEqual(Object.keys(spec.SESSIONS));
    for (const [id, expected] of Object.entries(spec.SESSIONS)) {
      expect(sessions[id]?.label, `${id}: the spec's label`).toBe(expected.label);
      expect(
        sessions[id]?.steps.map((step) => [step.command, step.exit]),
        `${id}: the spec's commands, in order, with their exit statuses`,
      ).toEqual(expected.steps.map((step) => [step.command, step.exit]));
    }
  });

  it('marks the lines the spec picks, in its tone, and no others', () => {
    for (const [id, expected] of Object.entries(spec.SESSIONS)) {
      expected.steps.forEach((step, index) => {
        const got = sessions[id]?.steps[index];
        const where = `${id}: "${step.command}"`;
        expect(got?.tone, `${where}: tone`).toBe(step.mark?.tone);
        expect(got?.marked ?? [], `${where}: marked lines`).toEqual(spec.markedLines(got?.output ?? '', step.mark));
        if (step.mark) expect(got?.marked?.length ?? 0, `${where}: the mark picks a line`).toBeGreaterThan(0);
      });
    }
  });

  it('shows no trace of the throwaway folder it was recorded in', () => {
    const traces = /legesher-record-|\/var\/folders\/|\/tmp\//;
    for (const [id, session] of Object.entries(sessions)) {
      for (const step of session.steps) expect(step.output, `${id}: "${step.command}"`).not.toMatch(traces);
    }
    for (const [code, version] of Object.entries(file?.languages ?? {})) expect(version.text, `the ${code} file`).not.toMatch(traces);
  });

  // A terminal window draws every line left to right, as the CLI prints it,
  // so a right-to-left language would read out of order in one. The file
  // window sets each version in its own direction and is where those show.
  it('shows only left-to-right writing in a terminal', () => {
    for (const [id, session] of Object.entries(sessions)) {
      for (const step of session.steps) {
        expect(step.command, `${id}: the command "${step.command}"`).not.toMatch(RIGHT_TO_LEFT);
        expect(step.output, `${id}: what "${step.command}" printed`).not.toMatch(RIGHT_TO_LEFT);
      }
    }
    // The check can see such writing: the recorded files of the right-to-left packs are full of it.
    const rtl = PACK_LANGUAGES.filter((language) => language.dir === 'rtl').map((language) => language.code);
    expect(rtl.length, 'there are right-to-left Language Packs').toBeGreaterThan(0);
    for (const code of rtl) expect(file?.languages[code]?.text ?? '', `the ${code} file`).toMatch(RIGHT_TO_LEFT);
  });

  // A session can start with a file of its own, written in a language: the page prints it, and it must read
  // as its author wrote it, their own names and text included, not as the English it was drafted from.
  it('prints a file written in a language with its author\'s own words, not the English ones', () => {
    const whole = (word: string) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}\\p{N}_])`, 'u');
    const own = Object.entries(spec.SESSIONS).flatMap(([id, session]) =>
      Object.entries(session.files ?? {}).flatMap(([name, content]) => (typeof content !== 'string' && content.words ? [{ id, name, words: content.words }] : [])),
    );
    for (const { id, name, words } of own) {
      const printed = sessions[id]?.steps.find((step) => step.command === `cat ${name}`)?.output;
      expect(printed, `${id}: the session prints ${name}`).toBeTruthy();
      for (const [english, written] of words) {
        expect(printed, `${id}: ${name} has "${written}"`).toMatch(whole(written));
        expect(printed, `${id}: ${name} still has the English "${english}"`).not.toMatch(whole(english));
      }
    }
    if (product.slug === 'cli') expect(own.map((file) => file.id), 'the hero shows a file written in a language').toContain(product.hero.session);
  });

  // The home page's card: `legesher translate` changes keywords and built-in names and leaves an author's
  // own names and text as written, so the card's file has none. Every line it prints must differ from the
  // line it was given, or English would show in the file the card says is in another language.
  it('gives the home page\'s card one translate command, printed to the terminal, with no line left as it was given', () => {
    const card = sessions[product.card.session]!;
    const files = Object.entries(spec.SESSIONS[product.card.session]?.files ?? {});
    expect(files, 'one file').toHaveLength(1);
    const [name, source] = files[0]!;
    if (typeof source !== 'string') throw new Error(`${name} is not a file given as written`);
    expect(card.steps, 'one command').toHaveLength(1);
    const { command, output } = card.steps[0]!;
    expect(command).toMatch(new RegExp(`^legesher translate ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} --to [a-z-]+$`));
    const given = source.split('\n').filter((line) => line.trim());
    const printed = output.split('\n').filter((line) => line.trim());
    expect(printed.length, 'a line printed for each line given').toBe(given.length);
    expect(printed.length, 'three or four lines, so the window fits the card').toBeGreaterThanOrEqual(3);
    expect(printed.length, 'three or four lines, so the window fits the card').toBeLessThanOrEqual(4);
    given.forEach((line, at) => expect(printed[at], `line ${at + 1} of ${name} is printed as it was given`).not.toBe(line));
    // Nothing of the English file is left: each word it had is gone from the printed file.
    for (const word of new Set(source.match(/[A-Za-z_]{2,}/g))) expect(output, `${name} still has "${word}"`).not.toMatch(new RegExp(`\\b${word}\\b`));
  });

  it('installs over https from the published installer', () => {
    expect(product.install.command).toMatch(/^curl -LsSf https:\/\/raw\.githubusercontent\.com\/legesher\/legesher\/main\/install\/install\.sh \| sh$/);
  });
});

// The example file: one version per language with a Language Pack, read from
// the generated pack samples, each written with that language's names and
// run by the CLI to the same result.
describe.each(TERMINAL_PAGES.filter((product) => product.recording.file).map((product) => [product.slug, product] as const))(
  'the example file on product page %s',
  (_, product) => {
    const file = product.recording.file!;
    const spec = SPECS[product.slug];

    it('is the file the spec names, opening in the spec\'s language', () => {
      expect(file.name).toBe(spec.FILE_NAME);
      expect(file.language).toBe(spec.FILE_LANGUAGE);
    });

    // The page reads as one walk through: the file a visitor sees first is one a terminal on the page runs.
    it('opens in a language one of the page\'s terminals runs', () => {
      const commands = Object.values(product.recording.sessions).flatMap((session) => session.steps.map((step) => step.command));
      expect(commands.filter((command) => command.split(' ').includes(file.language) && command.startsWith('legesher run '))).not.toEqual([]);
    });

    it('is written in every language with a Language Pack, and no other', () => {
      expect(Object.keys(file.languages).sort()).toEqual(PACK_LANGUAGES.map((language) => language.code).sort());
    });

    it.each(PACK_LANGUAGES.map((language) => [language.english, language.code] as const))('%s: written with its names, and ran to the same result', (_, code) => {
      const version = file.languages[code];
      const [name, argument, label] = spec.NAMES[code] ?? [];
      expect(version, `the ${code} file is recorded`).toBeTruthy();
      expect(version.text, 'the function has its name').toContain(`${name}(${argument})`);
      expect(version.text, 'the label is the language\'s').toContain(JSON.stringify(label));
      expect(version.run, 'it printed the same result, then failed').toEqual({ exit: 1, result: `${label} ${spec.RESULT}` });
    });

    // Each version is coloured by lining it up with the English one. These
    // hold the colours to the spec's names, so a version that lines up wrongly
    // shows here by language.
    it.each(PACK_LANGUAGES.map((language) => [language.english, language.code] as const))('%s: coloured by lining up with the English version', (_, code) => {
      const text = file.languages[code]?.text ?? '';
      const parts = highlightLike(text, file.languages.en.text);
      const [name, argument, label] = spec.NAMES[code] ?? [];
      const roles = (word: string) => parts.filter((part) => part.text === word).map((part) => part.role);
      const count = (role: string) => parts.filter((part) => part.role === role).length;
      expect(parts.map((part) => part.text).join(''), 'the coloured parts are the whole file, unchanged').toBe(text);
      expect(roles(name), 'the function is coloured as a function where it is defined and called').toEqual(['fn', 'fn', 'fn']);
      expect(roles(argument), 'the argument is a parameter where it is defined, plain where it is used').toEqual(['param', 'plain', 'plain']);
      expect(roles(JSON.stringify(label)), 'the label is a string both times').toEqual(['string', 'string']);
      expect(
        { keyword: count('keyword'), fn: count('fn'), number: count('number'), op: count('op') },
        'def and return are keywords; sum, len and print are functions; three numbers; one operator',
      ).toEqual({ keyword: 2, fn: 7, number: 3, op: 1 });
    });
  },
);

describe('the colours a product page draws with', () => {
  it('colours code with the pricing page editor\'s syntax colours', () => {
    expect(SYNTAX_CLASSES).toEqual({
      keyword: 'text-syntax-keyword',
      fn: 'text-syntax-fn',
      param: 'text-syntax-param',
      number: 'text-syntax-brace',
      string: 'text-syntax-string',
      op: 'text-syntax-op',
    });
  });

  it('draws an error in red and highlights a guard finding', () => {
    expect(TONE_CLASSES.error.split(' '), 'an error is red').toContain('text-win-error');
    expect(TONE_CLASSES.finding.split(' '), 'a finding is highlighted').toContain('bg-win-find');
  });

  it('reads a word as Python reads a name, so a Catalan middle dot stays inside its word', () => {
    const coloured = highlightLike('defineix col·lecció(x):', 'def average(scores):')
      .filter((part) => part.role !== 'plain')
      .map((part) => [part.text, part.role]);
    expect(coloured).toEqual([
      ['defineix', 'keyword'],
      ['col·lecció', 'fn'],
      ['x', 'param'],
    ]);
  });

  it('refuses a version that does not line up with the English one, naming the token', () => {
    expect(() => highlightLike('تعريف ٩(س):', 'def x(c):'), 'a number where English has a name').toThrow('Token 3 ("٩") does not line up with "x"');
    expect(() => highlightLike('تعريف المتوسط (الدرجات):', 'def average(scores):'), 'an extra space').toThrow(/cannot be lined up/);
    expect(() => highlightLike('तय औसत(अंक);', 'def average(scores):'), 'a semicolon where English has a colon').toThrow('Token 7 (";") does not line up with ":"');
  });
});

// Combining marks, right-to-left letters and native digits must reach the
// page exactly as recorded. These are words the recording holds today; if a
// re-recording drops them, the page no longer shows what its steps say. A
// sample is in a session or, written `file:<code>`, in that language's file.
// Keyed by product, so a renamed session fails here instead of dropping out.
const SCRIPT_SAMPLES: Record<string, { where: string; text: string; what: string }[]> = {
  cli: [
    { where: 'file:ar', text: 'طَبْع', what: 'vocalised Arabic (fatha and sukun)' },
    { where: 'file:ar', text: '[٩٠، ٨٥، ٧٧]', what: 'Arabic-Indic digits with the Arabic comma' },
    { where: 'file:hi', text: '[९०, ८५, ७७]', what: 'Devanagari digits' },
    { where: 'file:hi', text: 'परिभाषितकरना', what: 'Devanagari with vowel signs' },
    { where: 'file:si', text: 'අර්ථදක්වන්න', what: 'Sinhala with virama' },
    { where: 'run', text: 'división por cero', what: 'the Spanish error message' },
    { where: 'run', text: 'शून्यविभाजनत्रुटि', what: 'the Hindi exception name' },
    { where: 'run', text: 'शून्य से भाग', what: 'the Hindi error message (Devanagari with vowel signs)' },
  ],
};

const recordedText = (product: TerminalPage, where: string) =>
  where.startsWith('file:')
    ? product.recording.file?.languages[where.slice(5)]?.text
    : product.recording.sessions[where] && transcript(product.recording.sessions[where]);

const built = (product: ProductPage) => join(output, 'products', product.slug, 'index.html');
const haveBuild = PRODUCTS.every((product) => existsSync(built(product)));
const builtSuite = haveBuild || process.env.CI ? describe : describe.skip;

builtSuite('each built product page holds its sessions finished and readable (needs npm run build)', () => {
  describe.each(TERMINAL_PAGES.map((product) => [product.slug, product] as const))('%s', (_, product) => {
    // Read only when the page was built: a skipped suite still collects. In CI
    // a missing page reads as empty, and the first check below fails by name.
    const html = existsSync(built(product)) ? readFileSync(built(product), 'utf-8') : '';
    const figures = [...html.matchAll(/<figure\b([^>]*\bdata-window="([a-z]+)"[^>]*)>([\s\S]*?)<\/figure>/g)].map((match) => ({
      attributes: match[1],
      kind: match[2],
      body: match[3],
    }));
    const kinds = usedKinds(product);
    const terminals = figures.filter((figure) => figure.kind === 'terminal');
    // A session the page names but the recording lacks fails above, by name;
    // here it stands in empty so the rest of the checks still run.
    const shown = usedSessions(product).map((id) => product.recording.sessions[id] ?? { label: `missing session ${id}`, steps: [] });

    it('renders one window per step and the hero, in order, each of its kind', () => {
      expect(figures.map((figure) => figure.kind)).toEqual(kinds);
    });

    it('lists the steps in order, each numbered for screen readers', () => {
      const rows = [...html.matchAll(/<li\b[^>]*data-step-row[^>]*>([\s\S]*?)<\/li>/g)].map((match) => decode(match[1]));
      expect(rows.length, 'one row per step').toBe(product.steps.length);
      product.steps.forEach((step, index) => {
        expect(rows[index], `step ${index + 1}`).toContain(`Step ${index + 1}: </span>${step.title}`);
      });
      expect(html, 'the steps are an ordered list').toMatch(/<ol\b[^>]*>\s*<li\b[^>]*data-step-row/);
      // The heading above the steps is the page's second level, and each step's title sits under it.
      expect(decode(html.match(/<h2\b[^>]*id="product-steps-heading"[^>]*>([^<]*)<\/h2>/)?.[1] ?? ''), 'the heading above the steps').toBe(product.stepsHeading);
      for (const row of rows) expect(row, 'each step title is a third-level heading').toMatch(/<h3\b[^>]*>.*Step \d+: <\/span>[^<]+<\/h3>/);
    });

    it.each(shown.map((session, index) => [session.label, index] as const))('terminal: %s', (_, index) => {
      const figure = terminals[index]?.body ?? '';
      const session = shown[index];

      const caption = decode(figure.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '');
      expect(caption, 'the caption describes the session').toContain(session.label);

      const pre = decode(figure.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)?.[1] ?? '');
      expect(pre, 'screen readers get the whole recorded session').toBe(transcript(session));

      // The whole opening tag, so a class written after data-output is seen too.
      const lines = [...figure.matchAll(/<div\b([^>]*\bdata-output\b[^>]*)>([\s\S]*?)<\/div>/g)];
      expect(lines.map((line) => decode(line[2])), 'the window shows every output line').toEqual(
        session.steps.flatMap((step) => step.output.split('\n')),
      );
      for (const [, attributes] of lines) {
        expect(attributes, 'a line is not hidden before the script runs').not.toMatch(/class="[^"]*\b(hidden|invisible)\b/);
        expect(attributes, 'a line reads left to right, as a terminal draws it').toContain('dir="ltr"');
      }
      const tones = session.steps.flatMap((step) => step.output.split('\n').map((__, line) => (step.marked?.includes(line) ? step.tone : undefined)));
      expect(
        lines.map((line) => line[1].match(/data-tone="([a-z]+)"/)?.[1]),
        'each marked line is marked with its tone, and no other line is',
      ).toEqual(tones);
      lines.forEach(([, attributes], line) => {
        const tone = tones[line];
        if (!tone) return;
        const classes = (attributes.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
        expect(classes, `output line ${line + 1} is drawn in the ${tone} colour`).toEqual(expect.arrayContaining(TONE_CLASSES[tone].split(' ')));
      });

      // A command is set out in pieces, an element for each argument (command-pieces.test.ts holds them): its text is the command.
      const commands = [...figure.matchAll(/data-command="([^"]*)"[^>]*>[\s\S]*?<span data-typed[^>]*>((?:<span class="win-arg"[^>]*>[^<]*<\/span>|[^<])*)<\/span>/g)];
      expect(commands.map((match) => decode(stripTags(match[2]))), 'each command is typed out in full').toEqual(session.steps.map((step) => step.command));

      expect(figure, 'each window has its pause button').toMatch(/<button\b[^>]*aria-label="Pause the animation: [^"]+"[^>]*data-replay-toggle/);

      // The moving copy is for the eye only; screen readers get the <pre>.
      const screen = figure.match(/<div\b([^>]*\bdata-replay-screen\b[^>]*)>/)?.[1] ?? '';
      expect(screen, 'the window has its screen').not.toBe('');
      expect(screen, 'screen readers skip the moving copy').toContain('aria-hidden="true"');
      // Before the script marks it as playing, the screen grows to hold the
      // whole session: no fixed height and nothing cut off.
      const classes = (screen.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
      expect(
        classes.filter((name) => /^(?:[a-z0-9]+:)*(?:h-|max-h-|overflow(?:-[xy])?-(?:hidden|clip|auto|scroll))/.test(name)),
        'only the playing state limits the height',
      ).toEqual([]);
    });

    const file = product.recording.file;
    const fileFigure = figures.find((figure) => figure.kind === 'file');
    if (file) {
      it('file window: every version, in its own language and direction, only the opening one shown', () => {
        const body = fileFigure?.body ?? '';
        expect(fileFigure?.attributes ?? '', 'screen readers read the file window').not.toContain('aria-hidden');
        expect(fileFigure?.attributes ?? '', 'the file window is the site\'s code window, in the page\'s theme').toMatch(/class="[^"]*\bbg-win\b/);
        expect(body, 'a file window does not move, so it has no pause button').not.toMatch(/data-replay-toggle/);
        const versions = [...body.matchAll(/<pre\b([^>]*\bdata-file-body="([a-z]+)"[^>]*)>([\s\S]*?)<\/pre>/g)].map((match) => ({
          attributes: match[1],
          code: match[2],
          html: match[3],
          text: decode(match[3].replace(/<\/?span\b[^>]*>/g, '')),
        }));
        expect(versions.map((version) => version.code), 'one version per language, in menu order').toEqual(PACK_LANGUAGES.map((language) => language.code));
        for (const version of versions) {
          const language = PACK_LANGUAGES.find((entry) => entry.code === version.code)!;
          const where = `the ${version.code} version`;
          expect(version.text, `${where} is the recorded file`).toBe(file.languages[version.code]?.text);
          const coloured = [...version.html.matchAll(/<span class="([^"]*)">([^<]*)<\/span>/g)].map(([, classes, text]) => [classes, decode(text)]);
          const expected = highlightLike(file.languages[version.code]?.text ?? '', file.languages.en.text)
            .filter((part) => part.role !== 'plain')
            .map((part) => [SYNTAX_CLASSES[part.role as keyof typeof SYNTAX_CLASSES], part.text]);
          expect(coloured, `${where} is coloured as lining it up with the English version says`).toEqual(expected);
          expect(version.attributes, `${where} reads in its language's direction`).toContain(`dir="${language.dir}"`);
          expect(version.attributes, `${where} carries its language tag`).toContain(`lang="${version.code}"`);
          expect(version.attributes, `${where} is read by screen readers when shown`).not.toContain('aria-hidden');
          expect(/\shidden\b/.test(version.attributes), `${where} is ${version.code === file.language ? 'shown' : 'hidden'} before the script runs`).toBe(
            version.code !== file.language,
          );
        }
      });

      it('file window: a tag names the opening language, and the menu offers every language', () => {
        const body = fileFigure?.body ?? '';
        const opening = PACK_LANGUAGES.find((language) => language.code === file.language)!;
        const tag = body.match(/<span\b([^>]*\bdata-file-tag\b[^>]*)>/)?.[1] ?? '';
        expect(tag, 'the window has a tag naming its language').not.toBe('');
        expect(tag, 'the tag hides once the menu shows').toMatch(/class="[^"]*\bdata-\[ready\]:hidden\b/);
        const name = decode(body.match(/<span\b[^>]*\bdata-file-tag-name\b[^>]*>([^<]*)<\/span>/)?.[1] ?? '');
        expect(name, 'the tag names the language in its own script').toBe(opening.native);
        const select = body.match(/<select\b([^>]*)>([\s\S]*?)<\/select>/);
        expect(select?.[1] ?? '', 'the menu shows only once the script can switch versions').toMatch(/class="[^"]*(?<![\w:-])hidden\b/);
        const id = select?.[1].match(/\bid="([^"]+)"/)?.[1];
        expect(body, 'the menu has a label').toMatch(new RegExp(`<label\\b[^>]*for="${id}"`));
        const options = [...(select?.[2] ?? '').matchAll(/<option\b([^>]*)>/g)].map((match) => match[1].match(/value="([a-z]+)"/)?.[1]);
        expect(options, 'one option per language, in order').toEqual(PACK_LANGUAGES.map((language) => language.code));
        expect(select?.[2] ?? '', 'the opening language is selected').toMatch(new RegExp(`<option\\b[^>]*value="${file.language}"[^>]*selected`));
      });
    }

    it.each(SCRIPT_SAMPLES[product.slug] ?? [])('keeps $what exactly ($text)', ({ where, text }) => {
      expect(recordedText(product, where), `"${where}" is recorded and holds it`).toContain(text);
      // Read as the page shows it: a coloured word is its own span, so inline
      // spans are dropped before looking.
      expect(decode(html.replace(/<\/?span\b[^>]*>/g, '')), 'the built page holds it unchanged').toContain(text);
    });
  });
});
