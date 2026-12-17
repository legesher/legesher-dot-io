import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import * as cliSpec from '../../scripts/cli-sessions.spec.mjs';
import * as mcpSpec from '../../scripts/mcp-sessions.spec.mjs';
import { PACK_LANGUAGES } from './pricing';
import { PRODUCTS } from './products';
import { SYNTAX_CLASSES, highlightJson, highlightLike } from './products/highlight';
import { SCREEN_MARKS, exchangeScreen, firstSentence, terminalScreen, type Screen } from './products/screen';
import { INDENT_CLASSES, LINE_CLASSES, TONE_CLASSES } from './products/tones';
import type { Exchange, ExchangeSession, ProductPage, Session } from './products/types';

// The product pages show what the published products did, recorded by a
// script per product (scripts/record-cli-sessions.mjs runs the CLI,
// scripts/record-mcp-sessions.mjs speaks to the MCP server). These guards keep
// four promises: every window shows a recording and only that; each recording
// matches what its recorder runs (its spec module), for the version it pins,
// with no trace of the throwaway folder; the example file is written in every
// language with a Language Pack, and every version ran to the same result;
// and the built page holds every session finished and readable, every version
// of the file and every client's config, so a visitor with no script, or who
// asks for reduced motion, sees and hears all of it. The recorded output
// itself can only be checked by recording again.

type Mark = { tone: 'finding' | 'error'; match?: RegExp; from?: RegExp };
type Spec = {
  VERSION: string;
  FILE_NAME: string;
  FILE_LANGUAGE: string;
  NAMES: Record<string, [string, string, string]>;
  RESULT: string;
  SESSIONS: Record<string, { label: string; steps: { command: string; exit: number; mark?: Mark }[] }>;
  markedLines: (output: string, mark?: Mark) => number[];
};

// Each terminal product page's recording spec, by slug.
const SPECS: Record<string, Spec> = {
  cli: cliSpec as unknown as Spec,
};

type Keep = Record<string, string[]>;
type ServerSpec = {
  PACKAGE: string;
  VERSION: string;
  SERVER_NAME: string;
  AVERAGE: string;
  OPENING_CLIENT: string;
  OPTIONAL_KEY: string;
  CLIENTS: { id: string; client: string; heading: string; file: string; entry: (config: unknown) => Record<string, unknown> }[];
  SESSIONS: Record<
    string,
    { label: string; exchanges: { method: string; params: Exchange['request']['params']; keep: Keep; includes?: string; returns?: Record<string, unknown> }[] }
  >;
  launchOf: (entry: Record<string, unknown>) => { command: string; args: string[] };
  kept: (result: unknown, keep: Keep) => Exchange['reply'];
  filled: (params: unknown, previousReply?: Exchange['reply']) => Exchange['request']['params'];
  withoutOptional: (block: string) => string;
  readmeSection: (readme: string, heading: string) => { file?: string; block?: string } | undefined;
};

// Each server product page's recording spec, by slug.
const SERVER_SPECS: Record<string, ServerSpec> = {
  mcp: mcpSpec as unknown as ServerSpec,
};

// What each product page was recorded from and by which script, and the
// command its hero shows. A new product page adds its row here, and its spec
// module above.
//
// `links` are the pages it links to outside the header and footer, in order.
// They are written out here, so a wrong address, or a link to a place the
// product is not listed, shows as a difference.
const RECORDERS: Record<string, { script: string; from: string; install: RegExp; links: string[] }> = {
  cli: {
    script: 'scripts/record-cli-sessions.mjs',
    from: `legesher ${cliSpec.VERSION}`,
    // Over https, from the published installer.
    install: /^curl -LsSf https:\/\/raw\.githubusercontent\.com\/legesher\/legesher\/main\/install\/install\.sh \| sh$/,
    links: ['https://pypi.org/project/legesher/', 'https://docs.legesher.io/', 'https://app.legesher.io/signup'],
  },
  mcp: {
    script: 'scripts/record-mcp-sessions.mjs',
    from: `${mcpSpec.PACKAGE} ${mcpSpec.VERSION}`,
    // The published package, run by uv, at whatever version PyPI serves.
    install: /^uvx legesher-mcp$/,
    links: ['https://pypi.org/project/legesher-mcp/', 'https://pypi.org/project/legesher-mcp/', 'https://app.legesher.io/signup'],
  },
};

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');

const sessionsOf = (product: ProductPage) => product.recording.sessions ?? {};
const exchangesOf = (product: ProductPage) => product.recording.exchanges ?? {};
// The moving windows a page shows, the hero's first, in page order: each a
// terminal session or an exchange with a server, by its id in the recording.
const movingWindows = (product: ProductPage) =>
  [product.hero, ...product.steps].flatMap((part) =>
    part.kind === 'file' || part.kind === 'config' ? [] : [{ kind: part.kind ?? ('terminal' as const), id: part.session }],
  );
const usedSessions = (product: ProductPage) => movingWindows(product).filter((shown) => shown.kind === 'terminal').map((shown) => shown.id);
const usedExchanges = (product: ProductPage) => movingWindows(product).filter((shown) => shown.kind === 'exchange').map((shown) => shown.id);
// The kind of window each step shows, the hero's first, in page order.
const usedKinds = (product: ProductPage) => [product.hero.kind ?? 'terminal', ...product.steps.map((step) => step.kind ?? 'terminal')];
// What a moving window shows, as the page works it out from the recording. A
// session the page names but the recording lacks fails by name in the checks
// below; here it stands in empty so the rest still run.
const screenOf = (product: ProductPage, shown: { kind: 'terminal' | 'exchange'; id: string }): Screen => {
  const missing = { label: `missing ${shown.kind} session ${shown.id}`, steps: [] };
  return shown.kind === 'exchange' ? exchangeScreen(exchangesOf(product)[shown.id] ?? missing) : terminalAsRecorded(sessionsOf(product)[shown.id] ?? missing);
};

// A terminal session's screen, read straight from the recording and not
// through terminalScreen, which the page draws with: a fault there has to
// show as a difference, not change both sides. (An exchange is laid out, so
// its layout is held to written-out lines further down instead.)
const sessionText = (session: Session) => session.steps.map((step) => `$ ${step.command}\n${step.output}`).join('\n');
const terminalAsRecorded = (session: Session): Screen => ({
  kind: 'terminal',
  label: session.label,
  steps: session.steps.map((step) => ({
    command: step.command,
    lines: step.output.split('\n').map((text, line) => ({ text, tone: step.marked?.includes(line) ? step.tone : undefined })),
  })),
  transcript: sessionText(session),
});

const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');

describe.each(PRODUCTS.map((product) => [product.slug, product] as const))('product page %s', (_, product) => {
  const { recorded, file, configs } = product.recording;
  const sessions = sessionsOf(product);
  const exchanges = exchangesOf(product);
  const recorder = RECORDERS[product.slug];

  it.each([
    ['terminal sessions', usedSessions(product), sessions],
    ['exchanges with a server', usedExchanges(product), exchanges],
  ] as const)('shows only recorded %s, and every recorded one', (_, used, have) => {
    for (const id of used) expect(Object.keys(have), `"${id}" is recorded`).toContain(id);
    expect(new Set(used).size, 'none is shown twice').toBe(used.length);
    expect(Object.keys(have).sort()).toEqual([...used].sort());
  });

  it('shows something that was recorded', () => {
    expect(movingWindows(product).length, 'the hero and the steps show at least one recorded window').toBeGreaterThan(0);
  });

  it('shows the example file only when it was recorded', () => {
    const fileSteps = product.steps.filter((step) => step.kind === 'file').length;
    expect(fileSteps, 'at most one file window').toBeLessThanOrEqual(1);
    if (fileSteps) expect(file, 'the recording has the example file').toBeTruthy();
  });

  it('shows the client configs only when they were recorded', () => {
    const configSteps = product.steps.filter((step) => step.kind === 'config').length;
    expect(configSteps, 'at most one config window').toBeLessThanOrEqual(1);
    if (configSteps) expect(configs?.clients.length ?? 0, 'the recording has the client configs').toBeGreaterThan(0);
    else expect(configs, 'recorded configs are shown').toBeUndefined();
  });

  it('closes every backtick in a step\'s text, so code ends where it should', () => {
    for (const step of product.steps) {
      expect((step.text.match(/`/g) ?? []).length % 2, `"${step.title}"`).toBe(0);
    }
  });

  it('was recorded from the version its recorder pins, by its recorder', () => {
    expect(recorder, `product "${product.slug}" has a recorder`).toBeTruthy();
    expect(SPECS[product.slug] ?? SERVER_SPECS[product.slug], `product "${product.slug}" has a recording spec`).toBeTruthy();
    expect(recorded.cli ?? recorded.server, 'the recording names the version the spec pins').toBe(recorder.from);
    expect(product.recordedWith, 'the page says what it was recorded from').toBe(recorder.from);
    expect(recorded.script).toBe(recorder.script);
    expect(existsSync(join(root, recorder.script)), 'the recorder is in the repository').toBe(true);
  });

  it('shows the command its recorder checked', () => {
    expect(product.install.command).toMatch(recorder.install);
  });

  it('shows no trace of the throwaway folder it was recorded in', () => {
    const traces = /legesher-record-|\/var\/folders\/|\/tmp\//;
    for (const [id, session] of Object.entries(sessions)) {
      for (const step of session.steps) expect(step.output, `${id}: "${step.command}"`).not.toMatch(traces);
    }
    for (const [code, version] of Object.entries(file?.languages ?? {})) expect(version.text, `the ${code} file`).not.toMatch(traces);
    for (const [id, session] of Object.entries(exchanges)) expect(JSON.stringify(session), `the ${id} exchange`).not.toMatch(traces);
    for (const client of configs?.clients ?? []) expect(client.text, `the ${client.client} config`).not.toMatch(traces);
  });
});

// A character cut in half while a recorder read it is replaced by U+FFFD, and
// nothing else in a recording would say so.
it.each(PRODUCTS.map((product) => [product.slug, product] as const))('the %s recording holds no character that was lost while it was read', (_, product) => {
  expect(JSON.stringify(product.recording)).not.toContain(String.fromCodePoint(0xfffd));
});

// A page recorded from the CLI: its terminal sessions are the spec's.
describe.each(PRODUCTS.filter((product) => SPECS[product.slug]).map((product) => [product.slug, product] as const))('terminal product page %s', (_, product) => {
  const sessions = sessionsOf(product);
  const spec = SPECS[product.slug];

  it('gives every session a description and at least one command', () => {
    for (const [id, session] of Object.entries(sessions)) {
      expect(session.label.trim(), `${id} has a description`).not.toBe('');
      expect(session.steps.length, `${id} has steps`).toBeGreaterThan(0);
      for (const step of session.steps) expect(step.command.trim(), `${id} step has a command`).not.toBe('');
    }
  });

  it('recorded the sessions its spec names, with their commands and exit statuses', () => {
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
});

// A page recorded from a server: its client configs and its exchanges are the
// spec's, and the recording holds nothing the spec does not keep.
describe.each(PRODUCTS.filter((product) => SERVER_SPECS[product.slug]).map((product) => [product.slug, product] as const))('server product page %s', (_, product) => {
  const { recorded, configs } = product.recording;
  const exchanges = exchangesOf(product);
  const spec = SERVER_SPECS[product.slug];

  it('shows the clients its spec names, in order, opening on the spec\'s', () => {
    expect(configs?.clients.map(({ id, client, file }) => ({ id, client, file }))).toEqual(spec.CLIENTS.map(({ id, client, file }) => ({ id, client, file })));
    expect(configs?.opens).toBe(spec.OPENING_CLIENT);
  });

  it.each(spec.CLIENTS.map((client) => [client.client, client] as const))('%s: its config starts the server with the command the page shows', (_, client) => {
    const text = configs?.clients.find((entry) => entry.id === client.id)?.text ?? 'null';
    const config = JSON.parse(text);
    expect(config, 'the config was recorded').not.toBeNull();
    const { command, args } = spec.launchOf(client.entry(config));
    expect([command, ...args].join(' '), 'the command in the config is the one the recorder ran').toBe(recorded.command);
    expect(product.install.command, 'and the one the hero shows').toBe(recorded.command);
    expect(client.entry(config), `the optional "${spec.OPTIONAL_KEY}" entry is left out`).not.toHaveProperty(spec.OPTIONAL_KEY);
    expect(text, 'the layout is the README\'s, with the arguments on one line').toMatch(/"args": \["[^"\n]+"\]/);
  });

  it('recorded the exchanges its spec names, with their requests in order', () => {
    expect(Object.keys(exchanges), 'the same sessions as the spec, in order').toEqual(Object.keys(spec.SESSIONS));
    for (const [id, expected] of Object.entries(spec.SESSIONS)) {
      const steps = exchanges[id]?.steps ?? [];
      expect(exchanges[id]?.label, `${id}: the spec's label`).toBe(expected.label);
      expect(
        steps.map((step) => step.request),
        `${id}: the spec's requests, in order, each argument as the spec gives it or as the reply before it did`,
      ).toEqual(expected.exchanges.map((exchange, index) => ({ method: exchange.method, params: spec.filled(exchange.params, steps[index - 1]?.reply) })));
    }
  });

  it('keeps of each reply the fields its spec names, and nothing else', () => {
    for (const [id, expected] of Object.entries(spec.SESSIONS)) {
      expected.exchanges.forEach((exchange, index) => {
        const reply = exchanges[id]?.steps[index]?.reply ?? {};
        const where = `${id}: ${exchange.method} ${exchange.params.name ?? ''}`.trim();
        expect(spec.kept(reply, exchange.keep), `${where}: only the kept fields are recorded`).toEqual(reply);
        expect(reply.isError ?? false, `${where}: the server did not answer with an error`).toBe(false);
        for (const [key, fields] of Object.entries(exchange.keep)) {
          const items = [(reply as Record<string, unknown>)[key]].flat() as Record<string, unknown>[];
          expect(items.length, `${where}: the reply has ${key}`).toBeGreaterThan(0);
          for (const item of items) for (const field of fields) expect(item, `${where}: ${key}.${field}`).toHaveProperty(field);
        }
        if (exchange.includes) expect(JSON.stringify(reply), `${where}: holds what its step shows`).toContain(exchange.includes);
        for (const [field, value] of Object.entries(exchange.returns ?? {})) {
          expect(reply.structuredContent?.[field], `${where}: returns what its step says`).toBe(value);
        }
      });
    }
  });

  it('gives every exchange a description and at least one request', () => {
    for (const [id, session] of Object.entries(exchanges)) {
      expect(session.label.trim(), `${id} has a description`).not.toBe('');
      expect(session.steps.length, `${id} has requests`).toBeGreaterThan(0);
    }
  });

  it('says how many tools the server listed, from the recording', () => {
    const listed = Object.values(exchanges).flatMap((session) => session.steps.flatMap((step) => (step.reply.tools ? [step.reply.tools.length] : [])));
    expect(listed.length, 'one recorded list of tools').toBe(1);
    const said = product.steps.flatMap((step) => [...step.text.matchAll(/(\d+) tools/g)].map((match) => Number(match[1])));
    expect(said, 'a step says how many, and says the recorded number').toEqual(listed);
  });

  it('translates the file back to the one it started from, as its step says', () => {
    const steps = exchanges.use?.steps ?? [];
    expect(product.steps.some((step) => step.text.includes('byte for byte')), 'a step says the file comes back the same').toBe(true);
    expect(steps[0]?.request.params.arguments?.source, 'the file sent first is the example').toBe(spec.AVERAGE);
    expect(steps.at(-1)?.reply.structuredContent?.translated_source, 'the file returned last is the same file').toBe(spec.AVERAGE);
    expect(steps[0]?.reply.structuredContent?.translated_source, 'the translation between them is a different file').not.toBe(spec.AVERAGE);
  });
});

// How the recorder reads a client's config out of the package README.
describe('reading a client config from a README', () => {
  const { readmeSection, withoutOptional, OPTIONAL_KEY } = mcpSpec as unknown as ServerSpec;
  const readme = [
    '# a-package',
    '## Client configuration',
    '### First',
    '`first.json` (Settings, then `other.json`):',
    '```json',
    '{',
    '  "servers": {',
    '    "thing": {',
    '      "command": "run",',
    '      "args": ["thing"],',
    `      "${OPTIONAL_KEY}": { "LEVEL": "DEBUG" }`,
    '    }',
    '  }',
    '}',
    '```',
    '### Second',
    '`second.json`:',
    '```json',
    `{ "a": 1 }`,
    '```',
    '## Next',
    '```json',
    '{ "not": "a client" }',
    '```',
  ].join('\n');

  it('takes the first file name and the first JSON block under the heading, and stops at the next heading', () => {
    expect(readmeSection(readme, 'First')?.file).toBe('first.json');
    expect(JSON.parse(readmeSection(readme, 'First')?.block ?? 'null')).toHaveProperty('servers.thing.command', 'run');
    expect(readmeSection(readme, 'Second')).toEqual({ file: 'second.json', block: '{ "a": 1 }' });
    expect(readmeSection(readme, 'Third'), 'a client the README does not have').toBeUndefined();
  });

  it('takes the optional entry out and leaves the rest as the README wrote it', () => {
    const block = readmeSection(readme, 'First')?.block ?? '';
    const shown = withoutOptional(block);
    expect(shown).toBe(['{', '  "servers": {', '    "thing": {', '      "command": "run",', '      "args": ["thing"]', '    }', '  }', '}'].join('\n'));
    expect(JSON.parse(shown), 'still valid JSON').toEqual({ servers: { thing: { command: 'run', args: ['thing'] } } });
    const first = block.replace(/\n( *)"command": "run",/, `\n$1"${OPTIONAL_KEY}": {},\n$1"command": "run",`).replace(/,\n *"env": \{ "LEVEL": "DEBUG" \}/, '');
    expect(JSON.parse(withoutOptional(first)), 'an optional entry that is not last keeps the commas right').toEqual({ servers: { thing: { command: 'run', args: ['thing'] } } });
    expect(withoutOptional('{ "a": 1 }'), 'a config without the entry is unchanged').toBe('{ "a": 1 }');
  });
});

// How a terminal session is laid out as lines: as it was printed.
describe('laying out a terminal session', () => {
  const session: Session = {
    label: 'A file that runs, then one that fails',
    steps: [
      { command: 'run ก.py', output: 'ผลลัพธ์: 84\n\n  จบ', exit: 0 },
      { command: 'run ข.py', output: 'ไม่พบ\nที่นี่', exit: 1, tone: 'error', marked: [1] },
    ],
  };

  it('keeps every line as printed, blank ones too, and marks only the lines the recording marks', () => {
    expect(terminalScreen(session)).toEqual({
      kind: 'terminal',
      label: 'A file that runs, then one that fails',
      steps: [
        { command: 'run ก.py', lines: [{ text: 'ผลลัพธ์: 84' }, { text: '' }, { text: '  จบ' }] },
        { command: 'run ข.py', lines: [{ text: 'ไม่พบ' }, { text: 'ที่นี่', tone: 'error' }] },
      ],
      transcript: '$ run ก.py\nผลลัพธ์: 84\n\n  จบ\n$ run ข.py\nไม่พบ\nที่นี่',
    });
  });
});

// How an exchange with a server is laid out as lines. The scripts here carry
// combining marks, so a line that was cut or re-encoded shows.
describe('laying out an exchange with a server', () => {
  const thai = 'เครื่องมือ average(scores):\n    เครื่องสำคัญ scores\n';
  const session: ExchangeSession = {
    label: 'A translation into Thai, then a list of tools',
    steps: [
      {
        request: { method: 'tools/call', params: { name: 'translate_to_native', arguments: { target_lang: 'th', source: 'def average(scores):\n    return scores\n', verify: false } } },
        reply: { isError: false, structuredContent: { translated_source: thai, pivoted: false } },
      },
      {
        request: { method: 'tools/call', params: { name: 'translate_to_source', arguments: { source_lang: 'th', source: thai } } },
        reply: { structuredContent: { translated_source: 'def average(scores):\n    return scores\n' } },
      },
      {
        request: { method: 'tools/list', params: {} },
        reply: { tools: [{ name: 'one', description: 'Does\n   one thing.  And more.' }, { name: 'two', description: 'हिन्दी में समझाता है' }] },
      },
    ],
  };
  const screen = exchangeScreen(session);

  it('types the method and the tool, then sets out the arguments and the reply by name', () => {
    expect(screen.kind).toBe('exchange');
    expect(screen.steps.map((step) => step.command)).toEqual(['tools/call translate_to_native', 'tools/call translate_to_source', 'tools/list']);
    expect(screen.steps[0].lines).toEqual([
      { text: 'target_lang: "th"', kind: 'key', indent: 1 },
      { text: 'source:', kind: 'key', indent: 1 },
      { text: 'def average(scores):', kind: 'code', indent: 2, lang: 'en' },
      { text: '    return scores', kind: 'code', indent: 2, lang: 'en' },
      { text: 'verify: false', kind: 'key', indent: 1 },
      { text: 'translated_source:', kind: 'key', indent: undefined, reply: true },
      { text: 'เครื่องมือ average(scores):', kind: 'code', indent: 2, lang: 'th' },
      { text: '    เครื่องสำคัญ scores', kind: 'code', indent: 2, lang: 'th' },
      { text: 'pivoted: false', kind: 'key', indent: 1 },
    ]);
  });

  it('tags each file with the language it is written in, on the way in and on the way back', () => {
    const languages = (step: number) => screen.steps[step].lines.filter((line) => line.kind === 'code').map((line) => line.lang);
    expect(languages(0)).toEqual(['en', 'en', 'th', 'th']);
    expect(languages(1)).toEqual(['th', 'th', 'en', 'en']);
  });

  it('lists each tool by name with the first sentence of its description', () => {
    expect(screen.steps[2].lines).toEqual([
      { text: '2 tools', kind: 'key', indent: undefined, reply: true },
      { text: 'one', kind: 'name', indent: 1 },
      { text: 'Does one thing.', kind: 'note', indent: 2 },
      { text: 'two', kind: 'name', indent: 1 },
      { text: 'हिन्दी में समझाता है', kind: 'note', indent: 2 },
    ]);
    expect(firstSentence('Use v1.2 of it. Then stop.'), 'a point inside a word does not end the sentence').toBe('Use v1.2 of it.');
  });

  it('marks exactly one line of each reply as its first', () => {
    for (const step of screen.steps) expect(step.lines.filter((line) => line.reply).length).toBe(1);
  });

  it('reads the same screen to screen readers, with the request and the reply named', () => {
    expect(screen.transcript.split('\n').slice(0, 10)).toEqual([
      'Request: tools/call translate_to_native',
      '  target_lang: "th"',
      '  source:',
      '    def average(scores):',
      '        return scores',
      '  verify: false',
      'Reply: translated_source:',
      '    เครื่องมือ average(scores):',
      '        เครื่องสำคัญ scores',
      '  pivoted: false',
    ]);
    expect(screen.transcript).toContain('Request: tools/list\nReply: 2 tools\n  one\n    Does one thing.');
  });
});

// The example file: one version per language with a Language Pack, read from
// the generated pack samples, each written with that language's names and
// run by the CLI to the same result.
describe.each(PRODUCTS.filter((product) => product.recording.file).map((product) => [product.slug, product] as const))(
  'the example file on product page %s',
  (_, product) => {
    const file = product.recording.file!;
    const spec = SPECS[product.slug];

    it('is the file the spec names, opening in the spec\'s language', () => {
      expect(file.name).toBe(spec.FILE_NAME);
      expect(file.language).toBe(spec.FILE_LANGUAGE);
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

  it('colours a config file: names, strings, and braces and brackets', () => {
    const text = '{\n  "servers": {\n    "ชื่อ": ["a b", "{x}"],\n    "n": 1\n  }\n}';
    const parts = highlightJson(text);
    expect(parts.map((part) => part.text).join(''), 'the coloured parts are the whole file, unchanged').toBe(text);
    expect(parts.filter((part) => part.role !== 'plain').map((part) => [part.text, part.role])).toEqual([
      ['{', 'number'],
      ['"servers"', 'fn'],
      ['{', 'number'],
      ['"ชื่อ"', 'fn'],
      ['[', 'number'],
      ['"a b"', 'string'],
      ['"{x}"', 'string'],
      [']', 'number'],
      ['"n"', 'fn'],
      ['}', 'number'],
      ['}', 'number'],
    ]);
  });

  it('draws the lines of an exchange in the site\'s ink colours, set in by padding', () => {
    expect(LINE_CLASSES.code.split(' '), 'a line of code stands out').toContain('text-ink-emphasis');
    expect(LINE_CLASSES.key.split(' '), 'a field name is quiet').toContain('text-ink-subtle');
    expect(Object.values(INDENT_CLASSES), 'padding, so a wrapped line stays in').toEqual(['pl-[2ch]', 'pl-[4ch]']);
  });

  it('draws an error in red and highlights a guard finding', () => {
    expect(TONE_CLASSES.error.split(' '), 'an error is red').toContain('text-status-danger');
    expect(TONE_CLASSES.finding.split(' '), 'a finding is highlighted').toContain('bg-wash-yellow');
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
// sample is in a terminal session or, written `file:<code>`, in that
// language's file, or, written `exchange:<id>`, in that exchange with a server.
// Keyed by product, so a renamed session fails here instead of dropping out.
const SCRIPT_SAMPLES: Record<string, { where: string; text: string; what: string }[]> = {
  cli: [
    { where: 'file:ar', text: 'طَبْع', what: 'vocalised Arabic (fatha and sukun)' },
    { where: 'file:ar', text: '[٩٠، ٨٥، ٧٧]', what: 'Arabic-Indic digits with the Arabic comma' },
    { where: 'file:hi', text: '[९०, ८५, ७७]', what: 'Devanagari digits' },
    { where: 'file:hi', text: 'परिभाषितकरना', what: 'Devanagari with vowel signs' },
    { where: 'file:si', text: 'අර්ථදක්වන්න', what: 'Sinhala with virama' },
    { where: 'run', text: 'القسمة على صفر', what: 'the Arabic error message' },
    { where: 'run', text: 'शून्यविभाजनत्रुटि', what: 'the Hindi exception name' },
  ],
  mcp: [
    { where: 'exchange:hero', text: 'طَبْع', what: 'vocalised Arabic (fatha and sukun)' },
    { where: 'exchange:hero', text: 'إرجاع المجموع(scores) / الطول(scores)', what: 'a line of Arabic and English, in the order it was written' },
    { where: 'exchange:use', text: 'परिभाषितकरना', what: 'Devanagari with vowel signs' },
    { where: 'exchange:use', text: 'प्रिंटकरना("Average:", average([90, 85, 77]))', what: 'a line of Hindi and English' },
  ],
};

// Every piece of text inside a recorded value, one per line, as recorded: not
// as the page lays it out, so a layout that drops a mark shows as a difference.
const stringsIn = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(stringsIn) : [];

const recordedText = (product: ProductPage, where: string) => {
  if (where.startsWith('file:')) return product.recording.file?.languages[where.slice(5)]?.text;
  if (where.startsWith('exchange:')) return exchangesOf(product)[where.slice(9)] && stringsIn(exchangesOf(product)[where.slice(9)]).join('\n');
  return sessionsOf(product)[where] && sessionText(sessionsOf(product)[where]);
};

const built = (product: ProductPage) => join(output, 'products', product.slug, 'index.html');
const haveBuild = PRODUCTS.every((product) => existsSync(built(product)));
const builtSuite = haveBuild || process.env.CI ? describe : describe.skip;

builtSuite('each built product page holds its sessions finished and readable (needs npm run build)', () => {
  describe.each(PRODUCTS.map((product) => [product.slug, product] as const))('%s', (_, product) => {
    // Read only when the page was built: a skipped suite still collects. In CI
    // a missing page reads as empty, and the first check below fails by name.
    const html = existsSync(built(product)) ? readFileSync(built(product), 'utf-8') : '';
    const figures = [...html.matchAll(/<figure\b([^>]*\bdata-window="([a-z]+)"[^>]*)>([\s\S]*?)<\/figure>/g)].map((match) => ({
      attributes: match[1],
      kind: match[2],
      body: match[3],
    }));
    const kinds = usedKinds(product);
    const recorder = RECORDERS[product.slug];
    // The windows that move, in page order, and what each should show.
    const moving = figures.filter((figure) => figure.kind === 'terminal' || figure.kind === 'exchange');
    const shown = movingWindows(product).map((window) => screenOf(product, window));

    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? '';

    it('links only to the pages written down for it, in order', () => {
      const links = [...main.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((match) => decode(match[1]));
      expect(links).toEqual(recorder.links);
    });

    it('names no editor the site does not name, and no price', () => {
      const read = (part: string) => decode(part.replace(/<[^>]+>/g, ' '));
      // The page's own words, without its recorded windows: a command there
      // may hold a $ sign that is no price.
      const words = read(main.replace(/<figure\b[\s\S]*?<\/figure>/g, ' '));
      expect(words.trim(), 'the page has its words').not.toBe('');
      expect(read(main)).not.toMatch(/\b(?:Cursor|Windsurf|Devin|VSCodium)\b/);
      expect(words).not.toMatch(/[$€£]\s?\d|\b\d+ (?:dollars|USD)\b|\bUSD \d/);
      expect(words, 'nor a place the product would have to be listed').not.toMatch(/\b(?:registry|marketplace|directory)\b/i);
    });

    it('loads the scripts its windows need, and sets no inline style or handler', () => {
      const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="(\/scripts\/[^"]+)"/g)].map((match) => match[1]);
      expect(scripts).toEqual(expect.arrayContaining(['/scripts/terminal-replay.js', '/scripts/copy-command.js', '/scripts/file-language.js']));
      for (const script of scripts) expect(existsSync(join(output, script)), `${script} is served`).toBe(true);
      // The Content Security Policy refuses both.
      expect(main.match(/<[a-z][^>]*\s(?:style|on[a-z]+)=/gi) ?? []).toEqual([]);
    });

    // The menu of a file or config window, which the script shows.
    it.each(figures.filter((figure) => figure.kind === 'file' || figure.kind === 'config').map((figure) => [figure.kind, figure.body, figure.attributes] as const))(
      '%s window: its menu appears once the script is ready, says what it picks, and shows its focus',
      (_kind, body, window) => {
        const attributes = body.match(/<select\b([^>]*)>/)?.[1] ?? '';
        expect(window, 'the script finds the window').toMatch(/\sdata-file-window\b/);
        expect(attributes, 'and its menu').toMatch(/\sdata-file-language\b/);
        const classes = (attributes.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
        expect(classes, 'the script shows it').toContain('data-[ready]:block');
        expect(classes, 'it shows its focus').toEqual(expect.arrayContaining(['focus-visible:outline', 'focus-visible:outline-2']));
        const label = body.match(new RegExp(`<label\\b[^>]*for="${attributes.match(/\bid="([^"]+)"/)?.[1]}"[^>]*>([^<]*)</label>`))?.[1] ?? '';
        expect(decode(label).trim(), 'its label says what it picks').not.toBe('');
        for (const [, attribute] of body.matchAll(/<pre\b([^>]*)>/g)) {
          const own = (attribute.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
          expect(own.filter((name) => /^(?:[a-z0-9]+:)*(?:h-|max-h-|overflow(?:-[xy])?-(?:hidden|clip)|truncate|line-clamp)/.test(name)), 'no version is cut off').toEqual([]);
        }
      },
    );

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
    });

    it.each(shown.map((screen, index) => [screen.kind, screen.label, index] as const))('%s: %s', (_kind, _label, index) => {
      const figure = moving[index]?.body ?? '';
      const screen = shown[index];
      const expected = screen.steps.flatMap((step) => step.lines);
      expect(moving[index]?.kind, 'the window is of the kind its step names').toBe(screen.kind);

      const caption = decode(figure.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '');
      expect(caption, 'the caption describes the session').toContain(screen.label);
      expect(caption, 'and says what it was recorded from').toContain(`Recorded from ${product.recordedWith}.`);

      const pre = figure.match(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/);
      expect(decode(pre?.[2] ?? ''), 'screen readers get the whole recorded session').toBe(screen.transcript);
      expect(pre?.[1] ?? '', 'which is not hidden from them').not.toMatch(/aria-hidden|\shidden\b|class="[^"]*(?<![\w:-])hidden\b/);

      // The whole opening tag, so a class written after data-output is seen
      // too. A reply's first line opens with the reply mark, in its own span.
      const replyMark = new RegExp(`^<span\\b[^>]*>${SCREEN_MARKS.reply}</span>`);
      const lines = [...figure.matchAll(/<div\b([^>]*\bdata-output\b[^>]*)>([\s\S]*?)<\/div>/g)].map(([, attributes, inner]) => ({
        attributes,
        classes: (attributes.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/),
        reply: replyMark.test(inner),
        text: decode(inner.replace(replyMark, '')),
      }));
      expect(lines.map((line) => line.text), 'the window shows every line, unchanged').toEqual(expected.map((line) => line.text));
      for (const { attributes } of lines) {
        expect(attributes, 'a line is not hidden before the script runs').not.toMatch(/class="[^"]*\b(hidden|invisible)\b/);
        expect(attributes, 'a line reads left to right, as a terminal draws it').toContain('dir="ltr"');
      }
      expect(
        lines.map((line) => line.attributes.match(/data-tone="([a-z]+)"/)?.[1]),
        'each marked line is marked with its tone, and no other line is',
      ).toEqual(expected.map((line) => line.tone));
      expect(
        lines.map((line) => line.attributes.match(/data-kind="([a-z]+)"/)?.[1]),
        'each line of an exchange is marked with what it is, and no terminal line is',
      ).toEqual(expected.map((line) => line.kind));
      expect(lines.map((line) => line.reply), 'the reply mark opens each reply, and nothing else').toEqual(expected.map((line) => line.reply ?? false));
      expect(
        lines.map((line) => line.attributes.match(/\blang="([a-z-]+)"/)?.[1]),
        'a line of a file carries the language the file is written in',
      ).toEqual(expected.map((line) => line.lang));
      lines.forEach(({ classes }, line) => {
        const { tone, kind, indent } = expected[line];
        if (tone) expect(classes, `line ${line + 1} is drawn in the ${tone} colour`).toEqual(expect.arrayContaining(TONE_CLASSES[tone].split(' ')));
        if (kind) expect(classes, `line ${line + 1} is drawn as a ${kind}`).toEqual(expect.arrayContaining(LINE_CLASSES[kind].split(' ')));
        expect(
          classes.filter((name) => /^p[lse]-/.test(name)),
          `line ${line + 1} is set in ${indent ?? 0} steps`,
        ).toEqual(indent ? [INDENT_CLASSES[indent]] : []);
      });

      const commands = [...figure.matchAll(/data-command="([^"]*)"[^>]*><span\b[^>]*>([^<]*)<\/span><span\b[^>]*data-typed[^>]*>([\s\S]*?)<\/span>/g)];
      expect(commands.map((match) => decode(match[3])), 'each command is typed out in full').toEqual(screen.steps.map((step) => step.command));
      expect(commands.map((match) => decode(match[1])), 'and is in the attribute the script types from').toEqual(screen.steps.map((step) => step.command));
      const mark = screen.kind === 'exchange' ? SCREEN_MARKS.request : SCREEN_MARKS.terminal;
      expect(commands.map((match) => decode(match[2])), `each opens with the ${screen.kind} mark`).toEqual(screen.steps.map(() => mark));

      expect(figure, 'each window has its pause button').toMatch(/<button\b[^>]*aria-label="Pause the animation: [^"]+"[^>]*data-replay-toggle/);

      // The moving copy is for the eye only; screen readers get the <pre>.
      const moved = figure.match(/<div\b([^>]*\bdata-replay-screen\b[^>]*)>/)?.[1] ?? '';
      expect(moved, 'the window has its screen').not.toBe('');
      expect(moved, 'screen readers skip the moving copy').toContain('aria-hidden="true"');
      // Before the script marks it as playing, the screen grows to hold the
      // whole session: no fixed height and nothing cut off.
      const classes = (moved.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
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
        expect(fileFigure?.attributes ?? '', 'the file window is the site\'s code window, dark in both themes').toMatch(/class="[^"]*\bbg-band\b/);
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

    const configs = product.recording.configs;
    const configFigure = figures.find((figure) => figure.kind === 'config');
    if (configs) {
      const opening = configs.clients.find((client) => client.id === configs.opens);

      it('config window: every client\'s config as recorded, only the opening one shown', () => {
        const body = configFigure?.body ?? '';
        expect(opening, 'the window opens on a client it has').toBeTruthy();
        expect(configFigure?.attributes ?? '', 'screen readers read the config window').not.toContain('aria-hidden');
        expect(configFigure?.attributes ?? '', 'the config window is the site\'s code window, dark in both themes').toMatch(/class="[^"]*\bbg-band\b/);
        expect(body, 'a config window does not move, so it has no pause button').not.toMatch(/data-replay-toggle/);
        const caption = decode(body.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '');
        expect(caption, 'the caption says how many clients and what they were read from').toContain(`each of ${configs.clients.length} clients, from ${product.recordedWith}.`);
        const versions = [...body.matchAll(/<pre\b([^>]*\bdata-file-body="([a-z-]+)"[^>]*)>([\s\S]*?)<\/pre>/g)].map((match) => ({
          attributes: match[1],
          id: match[2],
          html: match[3],
          text: decode(match[3].replace(/<\/?span\b[^>]*>/g, '')),
        }));
        expect(versions.map((version) => version.id), 'one config per client, in menu order').toEqual(configs.clients.map((client) => client.id));
        for (const version of versions) {
          const client = configs.clients.find((entry) => entry.id === version.id)!;
          const where = `the ${client.client} config`;
          expect(version.text, `${where} is the recorded one`).toBe(client.text);
          const coloured = [...version.html.matchAll(/<span class="([^"]*)">([^<]*)<\/span>/g)].map(([, classes, text]) => [classes, decode(text)]);
          const expected = highlightJson(client.text)
            .filter((part) => part.role !== 'plain')
            .map((part) => [SYNTAX_CLASSES[part.role as keyof typeof SYNTAX_CLASSES], part.text]);
          expect(coloured, `${where} is coloured as a config file`).toEqual(expected);
          expect(version.attributes, `${where} reads left to right`).toContain('dir="ltr"');
          expect(version.attributes, `${where} is read by screen readers when shown`).not.toContain('aria-hidden');
          expect(/\shidden\b/.test(version.attributes), `${where} is ${version.id === configs.opens ? 'shown' : 'hidden'} before the script runs`).toBe(
            version.id !== configs.opens,
          );
        }
      });

      it('config window: each config under its own file name, a tag naming the opening client, and a menu of every client', () => {
        const body = configFigure?.body ?? '';
        const names = [...body.matchAll(/<span\b([^>]*\bdata-file-name="([a-z-]+)"[^>]*)>([^<]*)<\/span>/g)].map((match) => ({
          id: match[2],
          hidden: /\shidden\b/.test(match[1]),
          text: decode(match[3]),
        }));
        expect(names, 'one file name per client, only the opening client\'s shown').toEqual(
          configs.clients.map((client) => ({ id: client.id, hidden: client.id !== configs.opens, text: client.file })),
        );
        const bar = (body.match(/<span\b([^>]*\bdata-file-names\b[^>]*)>/)?.[1].match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
        expect(bar, 'the file name has a line of its own on a narrow screen').toEqual(expect.arrayContaining(['basis-full', 'order-last']));
        expect(bar.filter((name) => /truncate|text-ellipsis|overflow-hidden|line-clamp/.test(name)), 'the file name is never cut short').toEqual([]);
        const tag = body.match(/<span\b([^>]*\bdata-file-tag\b[^>]*)>([^<]*)<\/span>/);
        expect(tag?.[1] ?? '', 'the tag hides once the menu shows').toMatch(/class="[^"]*\bdata-\[ready\]:hidden\b/);
        expect(decode(tag?.[2] ?? ''), 'the tag names the opening client').toBe(opening?.client);
        const select = body.match(/<select\b([^>]*)>([\s\S]*?)<\/select>/);
        expect(select?.[1] ?? '', 'the menu shows only once the script can switch configs').toMatch(/class="[^"]*(?<![\w:-])hidden\b/);
        const id = select?.[1].match(/\bid="([^"]+)"/)?.[1];
        expect(body, 'the menu has a label').toMatch(new RegExp(`<label\\b[^>]*for="${id}"`));
        const options = [...(select?.[2] ?? '').matchAll(/<option\b([^>]*)>([^<]*)/g)].map((match) => [match[1].match(/value="([a-z-]+)"/)?.[1], decode(match[2])]);
        expect(options, 'one option per client, in order, by name').toEqual(configs.clients.map((client) => [client.id, client.client]));
        expect(select?.[2] ?? '', 'the opening client is selected').toMatch(new RegExp(`<option\\b[^>]*value="${configs.opens}"[^>]*selected`));
      });
    }

    it('shows the command it was recorded with in the copy box', () => {
      const command = decode(html.match(new RegExp(`<code\\b[^>]*id="install-${product.slug}"[^>]*>([^<]*)</code>`))?.[1] ?? '');
      expect(command).toBe(product.install.command);
      expect(html, 'the copy button copies that box').toMatch(new RegExp(`<button\\b[^>]*data-copy="install-${product.slug}"`));
    });

    it.each(SCRIPT_SAMPLES[product.slug] ?? [])('keeps $what exactly ($text)', ({ where, text }) => {
      expect(recordedText(product, where), `"${where}" is recorded and holds it`).toContain(text);
      // Read as the page shows it: a coloured word is its own span, so inline
      // spans are dropped before looking.
      expect(decode(html.replace(/<\/?span\b[^>]*>/g, '')), 'the built page holds it unchanged').toContain(text);
    });
  });
});

// The menu script, run against a stand-in window: it shows the version picked
// and, where each version has its own file name, that name with it.
describe('file-language.js', () => {
  const source = readFileSync(join(root, 'public', 'scripts', 'file-language.js'), 'utf-8');

  const part = (attribute: string, value: string, hidden: boolean) => ({ hidden, getAttribute: (name: string) => (name === attribute ? value : null) });
  const stage = ({ names = true, bodies = true } = {}) => {
    const ready = new Set<string>();
    const mark = (who: string) => ({ setAttribute: (name: string) => void (name === 'data-ready' && ready.add(who)) });
    let onChange = () => {};
    const menu = { value: 'one', addEventListener: (_type: string, fn: () => void) => void (onChange = fn), ...mark('menu') };
    const all: Record<string, unknown[]> = {
      '[data-file-body]': bodies ? [part('data-file-body', 'one', false), part('data-file-body', 'two', true), part('data-file-body', 'three', true)] : [],
      '[data-file-name]': names ? [part('data-file-name', 'one', false), part('data-file-name', 'two', true), part('data-file-name', 'three', true)] : [],
    };
    const one: Record<string, unknown> = { '[data-file-language]': menu, '[data-file-tag]': mark('tag') };
    const panel = { querySelector: (selector: string) => one[selector] ?? null, querySelectorAll: (selector: string) => all[selector] ?? [] };
    runInNewContext(source, { document: { querySelectorAll: (selector: string) => (selector === '[data-file-window]' ? [panel] : []) } });
    const shown = (selector: string) => (all[selector] as { hidden: boolean }[]).map((entry) => !entry.hidden);
    return {
      ready,
      shown,
      pick(value: string) {
        menu.value = value;
        onChange();
      },
    };
  };

  it('shows the version the window opens on, and swaps the tag for the menu', () => {
    const window = stage();
    expect(window.shown('[data-file-body]')).toEqual([true, false, false]);
    expect(window.shown('[data-file-name]')).toEqual([true, false, false]);
    expect([...window.ready].sort(), 'the menu shows and the tag hides').toEqual(['menu', 'tag']);
  });

  it('shows the version picked, under its own file name, and hides the others', () => {
    const window = stage();
    window.pick('three');
    expect(window.shown('[data-file-body]')).toEqual([false, false, true]);
    expect(window.shown('[data-file-name]')).toEqual([false, false, true]);
    window.pick('two');
    expect(window.shown('[data-file-body]')).toEqual([false, true, false]);
    expect(window.shown('[data-file-name]')).toEqual([false, true, false]);
  });

  it('works for a window whose versions share one file name', () => {
    const window = stage({ names: false });
    window.pick('two');
    expect(window.shown('[data-file-body]')).toEqual([false, true, false]);
  });

  it('leaves a window with no versions alone: the menu stays hidden', () => {
    expect([...stage({ bodies: false }).ready]).toEqual([]);
  });
});
