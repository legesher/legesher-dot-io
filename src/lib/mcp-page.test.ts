import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as spec from '../../scripts/mcp-sessions.spec.mjs';
import { stripTags } from './html-text';
import { LINKS } from './links';
import { PACK_LANGUAGES } from './pricing';
import { CHATS, SESSIONS, checkOf, conversationIn, replyParts, type Call, type Conversation, type Scene } from './products/conversation';
import { linesOf } from './products/highlight';
import { CONVERSATIONS, MCP, vscodeInstallLink } from './products/mcp';
import { TONE_CLASSES } from './products/tones';

// /products/mcp shows real conversations with an AI assistant that has the
// Legesher MCP server, and the programs in them run by the published CLI.
// These guards keep four promises. The recordings are what the recorders
// make from their spec (scripts/mcp-sessions.spec.mjs): its languages, its
// prompts, its versions, no trace of the machine they ran on. What the page
// says about a recording is true of it: each "Legesher" line describes the
// answer the server gave, each excerpt is a paragraph of the reply, each
// program is the one in the reply and ran as shown. The install button opens
// VS Code on the setup the package's README gives. And the built page holds
// every conversation finished and readable, so a visitor with no script, a
// narrow screen or reduced motion sees and hears all of it. What an assistant
// says can only be checked by recording again (`npm run record:mcp-chats`);
// `npm run record:mcp` asks the server every request again and fails when an
// answer differs.

type Client = { id: string; client: string; file?: string; command?: boolean };
const LANGUAGES = spec.LANGUAGES as string[];
const PROMPTS = spec.PROMPTS as Record<string, { ask: string; fix: string }>;
const BROKEN = spec.BROKEN as Record<string, string>;
const EXCERPTS = spec.EXCERPTS as Record<string, { ask: string | null; fix: string | null }>;
const CLIENTS = spec.CLIENTS as Client[];
const FILES = spec.FILES as { ask: string; fix: string };

const root = join(import.meta.dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf-8');
const languageOf = (code: string) => PACK_LANGUAGES.find((language) => language.code === code)!;
const each = LANGUAGES.map((code) => [languageOf(code)?.english ?? code, code] as const);
const scenes = (conversation: Conversation): [string, Scene][] => [
  ['asking for a program', conversation.ask],
  ['asking about an error', conversation.fix],
];
// A sentence the page writes, without the backticks that mark its words of code.
const plain = (text: string) => text.replaceAll('`', '');
const said = (scene: Scene) => scene.excerpt.map((part) => part.text).join('');

describe('the conversations /products/mcp shows', () => {
  it('are recorded in the languages the spec lists, and no other', () => {
    expect(Object.keys(CHATS.chats)).toEqual(LANGUAGES);
    expect(Object.keys(SESSIONS.programs)).toEqual(LANGUAGES);
    expect(CONVERSATIONS.map((conversation) => conversation.language.code)).toEqual(LANGUAGES);
  });

  it('were recorded with the assistant, the server and the CLI the spec pins', () => {
    expect(CHATS.recorded.assistant).toBe(spec.ASSISTANT);
    expect(CHATS.recorded.server).toBe(`${spec.PACKAGE} ${spec.VERSION}`);
    expect(SESSIONS.recorded.server).toBe(`${spec.PACKAGE} ${spec.VERSION}`);
    expect(SESSIONS.recorded.cli).toBe(`legesher ${spec.CLI_VERSION}`);
    expect(SESSIONS.recorded.command).toBe(`uvx ${spec.PACKAGE}`);
  });

  it('show no trace of the machine they were recorded on, and no character lost in recording', () => {
    for (const [name, recording] of [['mcp-chats.json', CHATS], ['mcp-sessions.json', SESSIONS]] as const) {
      const text = JSON.stringify(recording);
      expect(text, `${name} names a folder on the recording machine`).not.toMatch(/\/Users\/|\/home\/|\/private\/|\/var\/folders|\/tmp\//);
      expect(text, `${name} holds a replacement character`).not.toContain(String.fromCodePoint(0xfffd));
    }
  });

  describe.each(each)('%s', (_, code) => {
    const chats = CHATS.chats[code];
    const programs = SESSIONS.programs[code];
    const conversation = CONVERSATIONS.find((entry) => entry.language.code === code)!;

    it('opens with the spec\'s request, and asks about the error the CLI printed', () => {
      expect(chats.ask.prompt).toBe(PROMPTS[code].ask);
      expect(programs.broken.code).toBe(BROKEN[code]);
      expect(programs.broken.exit, 'the program the person asks about fails').not.toBe(0);
      expect(chats.fix.prompt).toBe(spec.fixPrompt(code, programs.broken.output));
    });

    it('runs the program in each reply, under the spec\'s file names', () => {
      expect(programs.ask.code.trimEnd()).toBe(spec.codeIn(chats.ask.reply).trimEnd());
      expect(programs.fix.code.trimEnd()).toBe(spec.codeIn(chats.fix.reply).trimEnd());
      expect([programs.ask.file, programs.broken.file, programs.fix.file]).toEqual([FILES.ask, FILES.fix, FILES.fix]);
      for (const program of [programs.ask, programs.broken, programs.fix]) {
        expect(program.command).toBe(`legesher run ${program.file} --lang ${code}`);
        expect(program.output.trim(), `${program.file} printed something`).not.toBe('');
      }
      expect([programs.ask.exit, programs.fix.exit], 'the programs in the replies run').toEqual([0, 0]);
    });

    // An amount is a figure of two digits or more, or one with a decimal
    // point. A reply reasons with single digits ("0 / 0", "line 3") in words
    // of its own, and those are not held to the program.
    it('states no amount in a reply that its program does not hold or print', () => {
      for (const [chat, ran] of [[chats.ask, [programs.ask]], [chats.fix, [programs.broken, programs.fix]]] as const) {
        const known = ran.map((program) => `${program.code}\n${program.output}`).join('\n');
        const amounts = [...chat.reply.matchAll(/\d+[.,]\d+|\d{2,}/g)].map((match) => match[0]);
        for (const amount of amounts) expect(known, `the reply says ${amount}`).toContain(amount);
        if (ran[0] === programs.ask) expect(amounts.length, 'the first reply states amounts').toBeGreaterThan(2);
      }
    });

    it('used only the server\'s tools, and asked about code in this language', () => {
      for (const call of [...chats.ask.calls, ...chats.fix.calls]) {
        expect(['translate_to_native', 'translate_to_source', 'explain_in_language', 'lookup_keyword_mapping']).toContain(call.tool);
        const named = [call.arguments.target_lang, call.arguments.source_lang, call.arguments.explain_in, call.arguments.language].filter(Boolean);
        expect(named, `${call.tool} names ${code}`).toContain(code);
      }
    });

    it.each(scenes(conversation))('when %s, shows the person\'s words, a paragraph of the reply, and its program', (_, scene) => {
      const chat = scene === conversation.ask ? chats.ask : chats.fix;
      const program = scene === conversation.ask ? programs.ask : programs.fix;
      expect(chat.prompt.startsWith(scene.prompt), 'the words shown open the prompt').toBe(true);
      const heading = scene === conversation.ask ? EXCERPTS[code].ask : EXCERPTS[code].fix;
      expect(replyParts(spec.excerptOf(chat.reply, heading))).toEqual(scene.excerpt);
      expect(chat.reply.replace(/\*\*|`/g, ''), 'the excerpt is in the reply').toContain(said(scene));
      expect(scene.program.lines.map((line) => line.map((part) => part.text).join('')).join('\n')).toBe(program.code.trimEnd());
      expect(scene.program.lines.flat().some((part) => part.role === 'keyword'), 'the program is coloured').toBe(true);
      expect(scene.program.output.join('\n')).toBe(program.output);
      expect(scene.program.failed).toBe(false);
    });

    it('shows the failing program and its error as the person sent them', () => {
      const sent = conversation.fix.sent!;
      expect(`${sent.code}\n`).toBe(BROKEN[code]);
      expect(sent.output.join('\n')).toBe(programs.broken.output);
      expect(sent.failed).toBe(true);
      expect(conversation.ask.sent).toBeUndefined();
    });

    it('says of each answer from the server what that answer says', () => {
      for (const [chat, scene] of [[chats.ask, conversation.ask], [chats.fix, conversation.fix]] as const) {
        expect(scene.checks).toHaveLength(chat.calls.length);
        chat.calls.forEach((call, index) => {
          const check = scene.checks[index];
          const trip = call.answer.round_trip;
          if (trip) expect(check.ok, `${call.tool}: ${check.text}`).toBe(trip.round_trips);
          if (trip?.round_trips) expect(check.text).toContain('came back the same');
          if (trip && !trip.round_trips) {
            const { expected, actual } = trip.difference!;
            const [, name, python] = check.text.match(/^Name clash: `(.+?)` is already the \S+ word for Python's `(.+?)`\.$/)!;
            expect(expected, 'the name is in the line the person wrote').toContain(name);
            expect(actual, 'the Python word is in the line that came back').toContain(python);
            expect(actual).not.toContain(name);
          }
          if (call.tool === 'explain_in_language') expect(check.text).toContain(`each of the ${call.answer.constructs!.length} Python words`);
          if (call.tool === 'lookup_keyword_mapping') {
            for (const [, native, python] of check.text.matchAll(/`(.+?)` for (\w+)/g)) expect(call.answer.words![python]).toBe(native);
          }
        });
        expect(scene.checks.at(-1)!.ok, 'the exchange does not end on a failed check').toBe(true);
      }
    });

    it('names its own language, and no other, in every sentence about it', () => {
      const { english } = conversation.language;
      const others = LANGUAGES.map((other) => languageOf(other).english).filter((name) => name !== english);
      const sentences = [...conversation.moments.flatMap((moment) => [moment.title, moment.caption]), ...conversation.ask.checks.map((check) => check.text), ...conversation.fix.checks.map((check) => check.text)];
      for (const sentence of sentences) for (const other of others) expect(sentence, `a ${english} sentence names ${other}`).not.toContain(other);
      expect(conversation.moments[0].title).toBe(`Ask in ${english}`);
      for (const moment of conversation.moments) expect(moment.caption, `the "${moment.title}" caption names ${english}`).toContain(english);
      for (const [chat, scene] of [[chats.ask, conversation.ask], [chats.fix, conversation.fix]] as const) {
        chat.calls.forEach((call, index) => {
          const { text } = scene.checks[index];
          if (call.tool === 'translate_to_native' && call.answer.round_trip?.round_trips) expect(text).toBe(`Put the code into ${english} and back again. It came back the same.`);
          if (call.tool === 'translate_to_source' && call.answer.round_trip?.round_trips) expect(text).toBe("Put the code into Python's English words and back again. It came back the same.");
          if (call.tool === 'explain_in_language') expect(text).toContain(`Looked up the ${english} word for each of`);
          if (call.tool === 'lookup_keyword_mapping') expect(text).toContain(`Looked up Python's words in ${english}:`);
          if (call.tool !== 'explain_in_language' || index > 0 || !call.answer.valid) expect(text, 'only a first answer that says so is called valid').not.toContain('valid Python');
        });
      }
    });

    it('claims in its second moment only what an answer says', () => {
      const answers = chats.ask.calls.map((call) => call.answer);
      const caption = conversation.moments[1].caption;
      if (/valid Python/.test(caption)) expect(answers.some((answer) => answer.valid === true), 'an answer said the code is valid').toBe(true);
      if (/back|same|round/.test(caption)) expect(answers.some((answer) => answer.round_trip?.round_trips), 'an answer made the round trip').toBe(true);
      if (/checks again/.test(caption)) {
        const clashAt = answers.findIndex((answer) => answer.round_trip?.round_trips === false);
        expect(clashAt).toBeGreaterThanOrEqual(0);
        expect(answers.slice(clashAt + 1).some((answer) => answer.round_trip?.round_trips), 'the code was checked again after the clash, and passed').toBe(true);
      }
      if (/word for each Python word/.test(caption)) expect(chats.ask.calls.some((call) => call.tool === 'explain_in_language')).toBe(true);
    });

    it('names in its second moment what Legesher found', () => {
      const clash = conversation.ask.checks.find((check) => !check.ok);
      const caption = conversation.moments[1].caption;
      if (clash) expect(caption).toContain(clash.text.replace('Name clash: ', ''));
      else expect(caption).not.toContain('clash');
      expect(conversation.moments.map((moment) => moment.id)).toEqual(['ask', 'check', 'run', 'fix']);
      for (const moment of conversation.moments) expect(moment.caption.split('`').length % 2, `"${moment.caption}" closes every backtick`).toBe(1);
    });
  });

  it('refuses to describe an answer it has no words for', () => {
    const arabic = languageOf('ar');
    const call = (tool: string, answer: Call['answer']): Call => ({ tool, arguments: {}, answer });
    expect(() => checkOf(call('a_new_tool', {}), arabic, true)).toThrow(/a_new_tool/);
    const other = { round_trips: false, difference: { line: 1, layer: 'syntax', expected: 'a', actual: 'b' } };
    expect(() => checkOf(call('translate_to_native', { round_trip: other }), arabic, true)).toThrow(/syntax/);
    const clash = { round_trips: false, difference: { line: 2, layer: 'collision', expected: 'x = lista(y)', actual: 'x = list(y)' } };
    expect(checkOf(call('translate_to_native', { round_trip: clash }), languageOf('es'), true)).toEqual({ ok: false, text: 'Name clash: `lista` is already the Spanish word for Python\'s `list`.' });
    expect(() => conversationIn('xx', { ask: null, fix: null })).toThrow(/xx/);
  });

  it('reads bold and code in a reply, and nothing else, as marks', () => {
    expect(replyParts('**a** b `c` d')).toEqual([
      { text: 'a', kind: 'bold' },
      { text: ' b ', kind: 'text' },
      { text: 'c', kind: 'code' },
      { text: ' d', kind: 'text' },
    ]);
    for (const conversation of CONVERSATIONS) for (const [, scene] of scenes(conversation)) expect(said(scene), 'no mark is left in an excerpt').not.toMatch(/\*\*|`/);
  });
});

// Editors the site does not name, spelled from their letters so this file
// does not name them either.
// The first word of the recorded assistant's name: the page is about any AI assistant and says no such word.
const ASSISTANT_NAME = (spec.ASSISTANT as string).split(' ')[0].toLowerCase();
const UNNAMED = [[99, 117, 114, 115, 111, 114], [119, 105, 110, 100, 115, 117, 114, 102]].map((letters) => String.fromCodePoint(...letters));

describe('what /products/mcp says', () => {
  const sentences = [
    ...Object.values(MCP.meta),
    ...MCP.headline,
    MCP.lead,
    MCP.install.label,
    MCP.install.others.label,
    ...Object.values(MCP.window).flatMap((value) => (typeof value === 'string' ? [value] : Object.values(value))),
    MCP.why.heading,
    MCP.why.lead,
    ...MCP.why.items.flatMap((reason) => [reason.title, reason.text]),
    MCP.start.heading,
    MCP.start.text,
    MCP.start.copyLabel,
    MCP.start.or,
    MCP.start.account.label,
    ...CONVERSATIONS.flatMap((conversation) => [...conversation.moments.flatMap((moment) => [moment.title, moment.caption]), ...conversation.ask.checks.map((check) => check.text), ...conversation.fix.checks.map((check) => check.text)]),
  ];

  it.each(sentences.map((sentence) => [sentence]))('%s', (sentence) => {
    expect([0x2013, 0x2014].some((dash) => sentence.includes(String.fromCodePoint(dash))), 'no long dash').toBe(false);
    expect(sentence, 'no price').not.toMatch(/[$€£]\s?\d|\bUSD\b|per month|a month|\/mo\b/i);
    expect(sentence, 'no listing that is not live').not.toMatch(/registry|marketplace|extension/i);
    expect(UNNAMED.some((editor) => sentence.toLowerCase().includes(editor)), 'no editor the site does not name').toBe(false);
    // The page is about any AI assistant: it names none, and not the one the conversations were recorded with.
    expect(sentence.toLowerCase(), 'no assistant by name').not.toContain(ASSISTANT_NAME);
  });

  it('calls whoever answers an AI assistant', () => {
    expect(ASSISTANT_NAME).toMatch(/^[a-z]{4,}$/);
    expect(MCP.window.assistant).toBe('AI assistant');
    expect(MCP.window.title).toBe('Connect the Legesher MCP server to any AI');
    expect(MCP.window.label).toContain('AI assistant');
  });

  it('leads with the headline in two parts', () => {
    expect(MCP.headline).toEqual(['Build with AI', 'without constantly code-switching.']);
    expect(MCP.why.heading).toBe('Keep your conversation in context');
    expect(MCP.lead).toBe('Connect the Legesher MCP server with any AI tool to help the conversation stay in context.');
  });

  it('says nothing under the window about when, or with which versions, the conversations were recorded', () => {
    const said = sentences.join(' ');
    for (const stated of [spec.VERSION, spec.CLI_VERSION, spec.ASSISTANT]) expect(said).not.toContain(stated);
    expect(said).not.toMatch(/\b20\d\d\b|recorded on/i);
    expect(Object.keys(MCP.window).sort()).toEqual(['assistant', 'excerptNote', 'label', 'languageLabel', 'pauseLabel', 'scenes', 'title']);
  });

  it('counts the languages from the Language Packs', () => {
    expect(MCP.why.lead).toContain(`any of ${PACK_LANGUAGES.length} languages`);
  });

  it('shows only recorded examples under what building in your language changes', () => {
    const [ideas, errors, foreign, runs] = MCP.why.items.map((reason) => reason.example.map((line) => line.parts.map((part) => part.text).join('')));
    const spanish = SESSIONS.programs.es;
    expect(spanish.ask.code, 'the lines are consecutive lines of the Spanish program').toContain(ideas.join('\n'));
    expect(ideas.length).toBeGreaterThan(1);
    // The failed run: the command a person types, then every line it printed, the last of them the error.
    expect(errors).toEqual([spanish.broken.command, ...spanish.broken.output.split('\n')]);
    expect(spanish.broken.exit).not.toBe(0);
    expect(MCP.why.items.map((reason) => reason.example.map((line) => line.tone))).toEqual([ideas.map(() => undefined), errors.map((_, index) => (index === errors.length - 1 ? 'error' : undefined)), foreign.map(() => undefined), runs.map(() => undefined)]);
    expect(foreign.join('\n')).toBe(SESSIONS.answers.teammate.translated_source!.trimEnd());
    for (const reason of MCP.why.items) for (const line of reason.example) expect(line.dir).toBe('ltr');
    // Each line is tagged with the language it is in.
    const teammateIn = SESSIONS.answers.teammate.target_lang!;
    expect(MCP.why.items.map((reason) => reason.example.map((line) => line.lang))).toEqual([ideas.map(() => 'es'), errors.map((_, index) => (index === 0 ? 'en' : 'es')), foreign.map(() => teammateIn), runs.map((_, index) => (index === 0 ? 'en' : 'es'))]);
    expect(LANGUAGES).toContain(teammateIn);
    // An example carries no line of words under it: a title, a text, a window and its lines.
    for (const reason of MCP.why.items) expect(Object.keys(reason).sort()).toEqual(['example', 'text', 'title', 'window']);
    // The run: the command a person types, then every line it printed.
    expect(runs).toEqual([spanish.ask.command, ...spanish.ask.output.split('\n')]);
    expect(MCP.why.items.map((reason) => reason.example.map((line) => Boolean(line.command)))).toEqual([ideas.map(() => false), errors.map((_, index) => index === 0), foreign.map(() => false), runs.map((_, index) => index === 0)]);
    // Each example sits in the window of its kind, under the recorded file's name; the teammate's file was never saved, so it has none.
    expect(MCP.why.items.map((reason) => reason.window)).toEqual([
      { kind: 'file', name: spanish.ask.file, language: 'es' },
      { kind: 'terminal', name: spanish.broken.file, language: 'es' },
      { kind: 'file', name: null, language: teammateIn },
      { kind: 'terminal', name: spanish.ask.file, language: 'es' },
    ]);
    for (const [reason, run] of [[MCP.why.items[1], spanish.broken], [MCP.why.items[3], spanish.ask]] as const) expect(run.command, 'the terminal is named for the file its command runs').toContain(reason.window.name!);
  });

  it('says of each example only what its recording shows', () => {
    const [, , foreign, runs] = MCP.why.items;
    // "Leaves every name as it was written": no word in Latin letters is in the
    // Hindi file that was not in the English one, and the file came back the same.
    const latin = (text: string) => text.match(/[A-Za-z_]\w*/g) ?? [];
    const kept = latin(SESSIONS.answers.teammate.translated_source!);
    expect(kept.length).toBeGreaterThan(1);
    for (const name of kept) expect(latin(spec.TEAMMATE_FILE as string)).toContain(name);
    expect(SESSIONS.answers.teammate.translated_source).not.toBe(spec.TEAMMATE_FILE);
    expect((spec.REQUESTS as Record<string, { arguments: Record<string, unknown> }>).teammate.arguments.verify_round_trip).toBe(true);
    expect(SESSIONS.answers.teammate.round_trip?.round_trips).toBe(true);
    expect(foreign.text).toContain('leaves every name as it was written');
    // "Fully executable": every program a reply holds ran, in every language.
    expect(runs.text).toContain('fully executable');
    for (const code of LANGUAGES) expect([SESSIONS.programs[code].ask.exit, SESSIONS.programs[code].fix.exit], languageOf(code).english).toEqual([0, 0]);
    // No card promises what a name clash breaks.
    expect(MCP.why.items.map((reason) => reason.text).join(' ')).not.toMatch(/always|every file|never fails/i);
  });

  it('gives one way to install: the command every recorded setup runs', () => {
    expect(SESSIONS.clients.map((client) => client.id)).toEqual(CLIENTS.map((client) => client.id));
    for (const client of CLIENTS) {
      const recorded = SESSIONS.clients.find((entry) => entry.id === client.id)!;
      expect(spec.launchOf(client, recorded.text), `${client.client} starts the server with the page's command`).toEqual({ command: 'uvx', args: [spec.PACKAGE] });
      expect(recorded.text, 'the optional entry is left out').not.toContain(`"${spec.OPTIONAL_KEY}"`);
    }
    expect(MCP.start.command).toBe(`uvx ${spec.PACKAGE}`);
    expect(MCP.start.command).toBe(SESSIONS.recorded.command);
    // The page names no settings file of its own.
    const said = sentences.join(' ');
    for (const client of CLIENTS.filter((entry) => entry.file)) expect(said).not.toContain(client.file!);
    // The install button is its label and its address, beside the way to the command: no line of words about it.
    expect(Object.keys(MCP.install).sort()).toEqual(['href', 'label', 'others']);
    expect(Object.keys(MCP.install.others).sort()).toEqual(['href', 'label']);
    // The closing block is its heading, two sentences, the command and the account: no line of setup help under them.
    expect(Object.keys(MCP.start).sort()).toEqual(['account', 'command', 'copyLabel', 'heading', 'or', 'text']);
    expect(MCP.start.heading).toBe('Start building in your language');
    expect(MCP.start.text).toBe("Connect the Legesher MCP server with any AI tool you're building with. Get more out of your usage when you sign up for a Legesher account.");
  });

  it('opens VS Code on the server exactly as the recorded VS Code setup names it', () => {
    const link = MCP.install.href;
    expect(link.startsWith('vscode:mcp/install?')).toBe(true);
    const sent = JSON.parse(decodeURIComponent(link.slice('vscode:mcp/install?'.length)));
    const config = JSON.parse(SESSIONS.clients.find((client) => client.id === 'vscode')!.text);
    expect(sent).toEqual({ name: spec.SERVER_NAME, ...config.servers[spec.SERVER_NAME] });
    expect([sent.command, sent.args]).toEqual(['uvx', [spec.PACKAGE]]);
    expect(link, 'the address is one token: nothing in it needs escaping in HTML').toMatch(/^[\w:/?%.~-]+$/);
    expect(vscodeInstallLink('{"servers":{"x":{"command":"y","args":["a b"]}}}')).toBe(`vscode:mcp/install?${encodeURIComponent('{"name":"x","command":"y","args":["a b"]}')}`);
  });

  it('links only to the account and its own install block', () => {
    expect(MCP.start.account.href).toBe(LINKS.appSignup);
    expect(MCP.install.others.href).toBe('#install');
  });
});

describe('the lines of a coloured program', () => {
  it('cuts coloured parts into lines without losing a blank line', () => {
    expect(linesOf([{ text: 'a\n\nb', role: 'plain' }, { text: 'c\n', role: 'string' }])).toEqual([[{ text: 'a', role: 'plain' }], [], [{ text: 'b', role: 'plain' }, { text: 'c', role: 'string' }], []]);
  });
});

describe('the script and the styles that play the conversation', () => {
  const script = read('public/scripts/conversation.js');
  const component = read('src/components/product/ConversationWindow.astro');
  const styles = component.slice(component.indexOf('<style'));

  it('plays only on a wide screen whose visitor has not asked for reduced motion', () => {
    expect(script).toContain("window.matchMedia('(prefers-reduced-motion: reduce)')");
    expect(script).toContain('var next = wide.matches && !reduce.matches;');
    expect(script.match(/toggleAttribute\('data-playing', (\w+)\)/)?.[1]).toBe('playing');
  });

  it('never takes a part of the conversation out of the page', () => {
    // The script shows and hides with attributes the styles read; the only
    // thing it hides outright is a conversation in a language not picked.
    expect(script.match(/\.hidden = /g)).toEqual(['.hidden = ']);
    expect(script).toContain('conversation.hidden = !on;');
    expect(script).not.toMatch(/innerHTML|\.remove\(\)|removeChild|style\./);
  });

  it('gives the moment that is on the look of a chosen chip', () => {
    // The moment that is on looks like a chosen chip: the same three tokens the chip takes when pressed.
    const on = styles.match(/\.cw \.cw-moment-button\[aria-current='step'\] \{([^}]*)\}/)?.[1] ?? '';
    const pressed = readFileSync(join(import.meta.dirname, '..', 'styles', 'globals.css'), 'utf-8').match(/\.chip\[aria-pressed='true'\] \{([^}]*)\}/)?.[1] ?? '';
    const declarations = (body: string) => body.split(';').map((one) => one.trim()).filter(Boolean).sort();
    expect(declarations(pressed).length).toBeGreaterThanOrEqual(3);
    expect(declarations(on)).toEqual(declarations(pressed));
  });

  it('gives the moment that is on the highlight of a contrast theme, as a chosen chip has', () => {
    const declarations = (body: string) => body.split(';').map((one) => one.trim()).filter(Boolean).sort();
    const forced = (css: string) => css.match(/@media \(forced-colors: active\) \{((?:[^{}]*\{[^{}]*\})+)\s*\}/)?.[1] ?? '';
    const chip = forced(readFileSync(join(import.meta.dirname, '..', 'styles', 'globals.css'), 'utf-8')).match(/\.chip\[aria-pressed='true'\] \{([^}]*)\}/)?.[1] ?? '';
    const block = forced(styles);
    const on = block.match(/\.cw \.cw-moment-button\[aria-current='step'\] \{([^}]*)\}/)?.[1] ?? '';
    expect(declarations(chip)).toEqual(['background-color: Highlight', 'color: HighlightText', 'forced-color-adjust: none']);
    expect(declarations(on)).toEqual(declarations(chip));
    // Its number keeps apart from it: the same two colours, the other way round.
    const number = block.match(/\.cw \.cw-moment-button\[aria-current='step'\] > span \{([^}]*)\}/)?.[1] ?? '';
    expect(declarations(number)).toEqual(['background-color: HighlightText', 'color: Highlight']);
    // The block is the window's own, before the screen block: it holds whether or not the window plays.
    expect(styles.indexOf('@media (forced-colors: active)')).toBeGreaterThan(0);
    expect(styles.indexOf('@media (forced-colors: active)')).toBeLessThan(styles.indexOf('@media screen {'));
  });

  it('hides a part only while the window plays, on a screen, and only by making it see-through', () => {
    const screen = styles.slice(styles.indexOf('@media screen {'));
    const rulesOf = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim(), body }));
    const rules = rulesOf(styles);
    expect(rules.length).toBeGreaterThan(10);
    const having = (pattern: RegExp) => rules.filter((rule) => pattern.test(rule.body)).map((rule) => rule.selector);
    // Nothing is taken out of the page but the moment's heading or button, whichever is not in use.
    expect(having(/visibility:|display:\s*none/)).toEqual(['.cw .cw-moment-button', '.cw[data-playing] .cw-moment-static']);
    // Each see-through rule is undone by an attribute the script sets (data-shown,
    // data-active) or by the end of typing, and by nothing else.
    expect(having(/opacity:\s*0\b/)).toEqual([
      '.cw[data-playing] .cw-caption',
      '.cw[data-playing] .cw-scene:not([data-active])',
      '.cw[data-playing] .cw-beat:not([data-shown])',
      '.cw[data-playing] [data-line]:not([data-shown]), .cw[data-playing] [data-command]:not([data-shown]), .cw[data-playing] [data-output]:not([data-shown])',
      '.cw[data-playing] .cw-rest',
    ]);
    expect(having(/opacity:\s*1\b/)).toEqual(['.cw[data-playing] .cw-moment[data-active] .cw-caption']);
    expect(having(/display:\s*inline-flex/)).toEqual(['.cw[data-playing] .cw-moment-button']);
    // No rule of the window is in a layer: a layered rule would lose to the chip's own display and colours.
    expect(styles).not.toContain('@layer');
    // Every rule for the playing window is inside the screen block, so a printed page is the HTML as it is.
    for (const { selector } of rules.filter((rule) => rule.selector.includes('[data-playing]'))) expect(rulesOf(screen).map((rule) => rule.selector)).toContain(selector);
    expect(styles.slice(0, styles.indexOf('@media screen {'))).not.toContain('[data-playing]');
  });
});

// The built page: what a visitor with no script receives.
const built = join(root, '.vercel', 'output', 'static', 'products', 'mcp', 'index.html');
const builtSuite = existsSync(built) || process.env.CI ? describe : describe.skip;

const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');
// The text of a piece of the built page: everything outside its tags.
const textOf = (html: string) => decode(stripTags(html));
const between = (html: string, from: string, to: string) => {
  const start = html.indexOf(from);
  const end = html.indexOf(to, start + from.length);
  return start < 0 ? '' : html.slice(start, end < 0 ? undefined : end);
};

builtSuite('the built /products/mcp holds every conversation finished and readable (needs npm run build)', () => {
  const html = existsSync(built) ? readFileSync(built, 'utf-8') : '';
  const main = between(html, '<main', '</main>');
  const figure = between(main, 'data-conversation-window', '</figure>');
  const blocks = [...figure.matchAll(/<div([^>]*)data-conversation="([\w-]+)"/g)].map((match) => ({ code: match[2], hidden: /\bhidden\b/.test(match[1]), at: match.index! }));
  const blockOf = (code: string) => {
    const at = blocks.findIndex((block) => block.code === code);
    return at < 0 ? '' : figure.slice(blocks[at].at, blocks[at + 1]?.at);
  };

  const classes = (tag: string | undefined) => (tag?.match(/\sclass="([^"]*)"/)?.[1] ?? '').split(/\s+/);
  // The first tag that carries the mark, found by its text: an address is never made into a pattern.
  const tagWith = (within: string, mark: string) => [...within.matchAll(/<[a-z]+\b[^>]*>/g)].map((match) => match[0]).find((tag) => tag.includes(mark));
  // The words of a piece of the page, one space between them.
  const wordsOf = (piece: string) => textOf(piece).replace(/\s+/g, ' ').trim();

  it('was built', () => {
    expect(existsSync(built), 'run npm run build first').toBe(true);
    expect(figure).not.toBe('');
  });

  it('holds a conversation in each language, and shows the first before the script runs', () => {
    expect(blocks.map((block) => block.code)).toEqual(LANGUAGES);
    expect(blocks.map((block) => block.hidden)).toEqual(LANGUAGES.map((_, index) => index > 0));
  });

  it('names the opening language in a tag, and offers every language in the menu', () => {
    const opening = languageOf(LANGUAGES[0]);
    expect(textOf(between(figure, 'data-language-tag', '</span></span>'))).toContain(opening.native);
    const options = [...figure.matchAll(/<option value="([\w-]+)"([^>]*)>([^<]*)/g)];
    expect(options.map((option) => option[1])).toEqual(LANGUAGES);
    expect(options.filter((option) => /selected/.test(option[2])).map((option) => option[1])).toEqual([LANGUAGES[0]]);
    for (const option of options) expect(decode(option[3])).toBe(`${languageOf(option[1]).native} · ${languageOf(option[1]).english}`);
    expect(figure, 'the menu waits for the script').toMatch(/<select[^>]*class="select peer hidden /);
    // The window is named once for a screen reader, by its caption: the title drawn in its bar is for the eye.
    expect(figure).toContain(`aria-hidden="true">${MCP.window.title}</span>`);
    expect(textOf(between(figure, '<figcaption', '</figcaption>')).replace(/^[^>]*>/, '')).toBe(`${MCP.window.label}.`);
  });

  it('is not marked as playing, shown or typed: that is the script\'s to do', () => {
    expect(figure).not.toMatch(/data-playing|data-shown|data-active|cw-rest|aria-current/);
  });

  it('hides nothing but the other languages, and what waits for the script', () => {
    const tags = [...figure.matchAll(/<[a-z][^>]*>/g)].map((match) => match[0]);
    const hidden = tags.filter((tag) => /\shidden(?=[\s>=/])/.test(tag.replace(/"[^"]*"/g, '""')));
    expect(hidden.map((tag) => tag.match(/data-conversation="([\w-]+)"/)?.[1])).toEqual(LANGUAGES.slice(1));
    // A class that hides: the menu and the pause button until the script is ready, the
    // button's second icon, and the window's three dots on a narrow screen.
    const classed = tags.filter((tag) => /class="[^"]*(?<![\w:-])(hidden|invisible|opacity-0|sr-only)(?![\w-])/.test(tag));
    for (const tag of classed.filter((one) => !/class="[^"]*sr-only/.test(one))) expect(tag, 'hidden by a class').toMatch(/data-conversation-language|data-conversation-toggle|<svg|aria-hidden="true"/);
    // Text only a screen reader gets is extra words, never a part of the conversation.
    for (const tag of classed.filter((one) => /class="[^"]*sr-only/.test(one))) expect(tag).not.toMatch(/data-(beat|line|command|output|reply|typed|code|terminal)/);
  });

  describe.each(each)('%s', (_, code) => {
    const conversation = CONVERSATIONS.find((entry) => entry.language.code === code)!;
    const block = blockOf(code);

    it('gives the four moments, each as a heading and as a button for the script', () => {
      const moments = between(block, '<ol', '</ol>');
      expect([...moments.matchAll(/data-moment="(\w+)"/g)].map((match) => match[1])).toEqual(['ask', 'check', 'run', 'fix']);
      expect([...moments.matchAll(/data-moment-button="(\w+)"/g)].map((match) => match[1])).toEqual(['ask', 'check', 'run', 'fix']);
      for (const moment of conversation.moments) {
        expect(textOf(moments)).toContain(plain(moment.caption));
        expect(textOf(moments).split(moment.title).length, `"${moment.title}" twice`).toBeGreaterThanOrEqual(3);
      }
    });

    it.each([['ask', conversation.ask], ['fix', conversation.fix]] as const)('exchange %s: the words, the checks, the reply, the program and its run', (id, scene) => {
      const section = between(block, `data-scene="${id}"`, '</section>');
      const text = textOf(section);
      expect(section).not.toBe('');
      expect(text).toContain(scene.prompt);
      for (const check of scene.checks) expect(text).toContain(plain(check.text));
      expect(text).toContain(said(scene));
      for (const program of [scene.program, ...(scene.sent ? [scene.sent] : [])]) {
        expect(text, `${program.file} in full`).toContain(program.code.split('\n').join(''));
        expect(text).toContain(program.command);
        expect(text, 'what it printed').toContain(program.output.join(''));
      }
      expect([...section.matchAll(/data-beat="(\w+)"/g)].map((match) => match[1])).toEqual(['prompt', ...scene.checks.map(() => 'check'), 'reply']);
      expect(section.match(/data-line/g) ?? []).toHaveLength(scene.program.lines.length);
      expect(section.match(/data-output/g) ?? []).toHaveLength(scene.program.output.length);
    });

    it('labels each program with this language, and sets every terminal line left to right', () => {
      const { native } = conversation.language;
      const chips = [...block.matchAll(/<span lang="([\w-]+)" dir="(ltr|rtl)">([^<]*)<\/span><span class="sr-only"> \(([^)]*)\)<\/span>/g)];
      expect(chips.map((chip) => [chip[1], chip[2], decode(chip[3]), chip[4]])).toEqual(Array.from({ length: 3 }, () => [code, conversation.language.dir, native, conversation.language.english]));
      // A terminal line is a line that keeps its spaces and names a direction; a line of code takes its program's.
      const terminal = [...block.matchAll(/<div[^>]*whitespace-pre-wrap[^>]*\bdir="(\w+)"[^>]*>/g)].map((match) => match[1]);
      const programs = [conversation.ask.program, conversation.fix.sent!, conversation.fix.program];
      expect(terminal, 'a command and each line of output, in each program').toEqual(programs.flatMap((program) => ['ltr', ...program.output.map(() => 'ltr')]));
    });

    it('draws the last line of the error, and no other line, in the error colour', () => {
      const coral = [...block.matchAll(/<div class="[^"]*text-brand-light-coral[^"]*"[^>]*>([^<]*)</g)].map((match) => decode(match[1]));
      expect(coral).toEqual([conversation.fix.sent!.output.at(-1)]);
    });

    it('sets the person\'s words, the reply and the code in the language and its direction', () => {
      const { dir } = conversation.language;
      const tagged = [...block.matchAll(new RegExp(`<(p|div)[^>]*\\blang="${code}"[^>]*>`, 'g'))];
      // In each exchange: the person's words, the reply, the program beside it; and once, the program the person sent.
      expect(tagged.length).toBe(7);
      for (const [tag] of tagged) expect(tag).toContain(`dir="${dir}"`);
    });
  });

  it('offers the install button on the recorded address, and a way to the other assistants', () => {
    const buttons = [...main.matchAll(/<a[^>]*href="([^"]*)"[^>]*data-install="vscode"|<a[^>]*data-install="vscode"[^>]*href="([^"]*)"/g)].map((match) => decode(match[1] ?? match[2]));
    expect(buttons, 'one install button, under the headline').toEqual([MCP.install.href]);
    expect(main).toContain('href="#install"');
    // The jump lands below the fixed header, not under it.
    // The header ends at most 72px down the page, and the margin is 4px a step: 20 steps clear it.
    const margin = main.match(/<section[^>]*id="install"[^>]*>/)?.[0].match(/class="[^"]*\bscroll-mt-(\d+)\b/)?.[1];
    expect(Number(margin), 'the install section has a scroll margin taller than the header').toBeGreaterThanOrEqual(20);
    // Every section is named by a heading that is on the page.
    const named = [...main.matchAll(/aria-labelledby="([\w-]+)"/g)].map((match) => match[1]);
    expect(named).toEqual(['product-heading', 'product-why-heading', 'product-start-heading']);
    for (const id of named) expect(main, `a heading with id ${id}`).toMatch(new RegExp(`<h[1-3][^>]*\\bid="${id}"`));
  });

  it("draws every control as one of the site's controls: one main action in each block, the rest quieter", () => {
    // Under the headline: the install button is the main action, the way to the other assistants the secondary one.
    expect(classes(tagWith(main, 'data-install="vscode"'))).toEqual(expect.arrayContaining(['btn', 'btn-main']));
    expect(classes(tagWith(main, 'href="#install"'))).toEqual(expect.arrayContaining(['btn', 'btn-secondary']));
    expect(classes(tagWith(main, 'href="#install"'))).not.toContain('btn-main');
    // The closing block: the account is the main action, the copy button a small secondary icon button.
    const section = between(main, 'id="install"', '</section>');
    expect(classes(tagWith(section, `href="${LINKS.appSignup}"`))).toEqual(expect.arrayContaining(['btn', 'btn-main']));
    expect(classes(tagWith(section, 'data-copy="start-command"'))).toEqual(expect.arrayContaining(['btn', 'btn-secondary', 'btn-icon', 'btn-sm']));
    expect(main.split(/\bbtn-main\b/).length - 1, 'two main actions on the page').toBe(2);
    // The window: the site's select with its chevron, a quiet icon button to pause, and a chip for each moment.
    expect(classes(tagWith(figure, 'data-conversation-language'))).toContain('select');
    expect(figure.split('select-chevron').length - 1).toBe(1);
    expect(classes(tagWith(figure, 'data-conversation-toggle'))).toEqual(expect.arrayContaining(['btn', 'btn-quiet', 'btn-icon', 'btn-sm']));
    const moments = [...figure.matchAll(/<button\b[^>]*data-moment-button[^>]*>/g)].map((match) => match[0]);
    expect(moments).toHaveLength(LANGUAGES.length * 4);
    for (const tag of moments) expect(classes(tag)).toEqual(['chip', 'cw-moment-button', 'ps-1.5']);
  });

  it('keeps what needs a script out of sight until the script marks it ready', () => {
    const section = between(main, 'id="install"', '</section>');
    // Each starts hidden and is shown by the mark the script sets on it; the chevron follows the menu before it.
    const waiting: [string | undefined, string][] = [
      [tagWith(figure, 'data-conversation-language'), 'data-[ready]:block'],
      [tagWith(figure, 'select-chevron'), 'peer-data-[ready]:block'],
      [tagWith(figure, 'data-conversation-toggle'), 'data-[ready]:inline-flex'],
      [tagWith(section, 'data-copy="start-command"'), 'data-[ready]:inline-flex'],
    ];
    for (const [tag, shows] of waiting) {
      expect(classes(tag), tag).toEqual(expect.arrayContaining(['hidden', shows]));
      expect(tag).not.toContain('data-ready');
    }
    expect(classes(tagWith(figure, 'data-conversation-language'))).toContain('peer');
    // The language's name stands in for the menu, and leaves when the menu is ready.
    const tag = tagWith(figure, 'data-language-tag');
    expect(classes(tag)).toContain('data-[ready]:hidden');
    expect(classes(tag)).not.toContain('hidden');
    // The page's stylesheets carry each of those rules, and nothing else of theirs shows or hides by that mark.
    const sheets = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/([^"]+\.css)"/g)].map(([, href]) => readFileSync(join(root, '.vercel', 'output', 'static', href), 'utf-8')).join('\n');
    for (const rule of ['.data-\\[ready\\]\\:block[data-ready]{display:block}', '.data-\\[ready\\]\\:inline-flex[data-ready]{display:inline-flex}', '.data-\\[ready\\]\\:hidden[data-ready]{display:none}', '.peer[data-ready]~.peer-data-\\[ready\\]\\:block{display:block}']) expect(sheets).toContain(rule);
  });

  it('says nothing over the window but its name, the headline, the lead and the two buttons', () => {
    const hero = between(main, '<section', '<figure');
    expect(wordsOf(hero)).toBe([MCP.name, ...MCP.headline, MCP.lead, MCP.install.label, MCP.install.others.label].join(' '));
    expect(hero.match(/<p\b/g), 'the name and the lead').toHaveLength(2);
  });

  it('closes with one block: the command, whole, with a copy button, or the way to an account', () => {
    expect(main.split('data-start>').length, 'one closing block').toBe(2);
    // The two blocks it replaced are gone: no install card and no second hand-off.
    expect(main).not.toContain('data-setup');
    expect(main).not.toContain('product-handoff-heading');
    expect(main.match(/<section[^>]*aria-labelledby="product-/g), 'the hero, what changes, and the closing block').toHaveLength(3);
    const section = between(main, 'id="install"', '</section>');
    expect(textOf(between(section, 'id="start-command"', '</code>')).replace(/^[^>]*>/, '')).toBe(MCP.start.command);
    expect(section).toContain('data-copy="start-command"');
    expect(between(section, '<button', '>'), 'the copy button says what it copies').toContain(`aria-label="${MCP.start.copyLabel}"`);
    expect(section).toContain('data-copy-status');
    // The command, then "or", then the account: in that order, and one link to the account.
    const order = [section.indexOf('id="start-command"'), section.indexOf('data-start-or'), section.indexOf(`href="${LINKS.appSignup}"`)];
    expect(order.every((at) => at > 0) && order[0] < order[1] && order[1] < order[2], `in order: ${order}`).toBe(true);
    expect(section.split(`href="${LINKS.appSignup}"`)).toHaveLength(2);
    expect(textOf(between(section, 'data-start-or', '</span>')).replace(/^[^>]*>/, '').trim()).toBe(MCP.start.or);
    // The install button is the hero's alone.
    expect(section).not.toContain('data-install="vscode"');
    for (const words of [MCP.start.heading, MCP.start.text, MCP.start.account.label]) expect(textOf(section)).toContain(words);
    // One paragraph, and one link: the account.
    expect(section.match(/<p\b/g)).toHaveLength(1);
    // And not a word more, in any tag.
    expect(wordsOf(section.replace(/^[^>]*>/, ''))).toBe([MCP.start.heading, MCP.start.text, MCP.start.command, MCP.start.or, MCP.start.account.label].join(' '));
    expect([...section.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map((match) => match[1])).toEqual([LINKS.appSignup]);
    expect(main.match(/<pre/g), 'no setup file on the page').toBeNull();
    for (const client of SESSIONS.clients.filter((entry) => entry.id !== 'claude-code')) expect(textOf(main)).not.toContain(Object.keys(JSON.parse(client.text))[0]);
  });

  it('leads with the headline, its hyphenated last word never split', () => {
    const heading = between(main, 'id="product-heading"', '</h1>');
    expect(textOf(heading).replace(/^[^>]*>/, '').replace(/\s+/g, ' ').trim()).toBe(MCP.headline.join(' '));
    const last = MCP.headline[1].split(' ').at(-1)!;
    expect(last).toContain('-');
    expect(heading).toContain(`<span class="whitespace-nowrap">${last}</span>`);
  });

  it('marks every command a person types with the terminal\'s prompt, as the other product pages do', () => {
    const typed = MCP.why.items.flatMap((reason) => reason.example).filter((line) => line.command).length + Object.values(SESSIONS.programs).flatMap((program) => Object.values(program)).length;
    expect(main.split('aria-hidden="true">$ ').length - 1).toBe(typed);
    expect(main, 'the mark the page used before').not.toContain(String.fromCodePoint(0x25b6));
  });

  it('shows what building in your language changes, each with its recorded example', () => {
    const cards = main.split('data-reason>').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));
    expect(cards).toHaveLength(MCP.why.items.length);
    MCP.why.items.forEach((reason, index) => {
      expect(cards[index], 'no line of words under the example').not.toMatch(/<figcaption|<figure/);
      // The card is its title, its text and its window, and not a word more in any tag: compared without spaces.
      const shownIn = languageOf(reason.window.language);
      const windowWords = [reason.window.name ?? '', reason.window.kind === 'file' ? `${shownIn.native} (${shownIn.english})` : '', ...reason.example.map((line) => `${line.command ? '$ ' : ''}${line.parts.map((part) => part.text).join('')}`)];
      expect(textOf(cards[index]).replace(/\s+/g, '')).toBe([reason.title, reason.text, ...windowWords].join('').replace(/\s+/g, ''));
      expect(cards[index].match(/<p\b/g), 'one paragraph: the text').toHaveLength(1);
      for (const words of [reason.title, reason.text, ...reason.example.map((line) => line.parts.map((part) => part.text).join(''))]) expect(textOf(cards[index])).toContain(words);
      // Each line is tagged with its language and reads left to right, as code and a terminal do.
      expect([...cards[index].matchAll(/<div[^>]*\blang="([\w-]+)"[^>]*\bdir="(\w+)"/g)].map((match) => [match[1], match[2]])).toEqual(reason.example.map((line) => [line.lang, 'ltr']));
      // A line a person types carries the terminal's prompt; no other line does.
      expect(cards[index].split('aria-hidden="true">$ ').length - 1).toBe(reason.example.filter((line) => line.command).length);
      // The example is drawn in the window of its kind: three dots in a bar, the file's name, and on a file the language's own name.
      expect(cards[index]).toContain(`data-reason-example="${reason.window.kind}"`);
      expect(cards[index].match(/h-3 w-3 rounded-full/g), 'the three dots').toHaveLength(3);
      expect(textOf(between(cards[index], 'data-example-name', '</span>')).replace(/^[^>]*>/, '')).toBe(reason.window.name ?? '');
      const chip = cards[index].match(/data-example-language[^>]*>\s*<span[^>]*>([^<]*)<\/span><span class="sr-only">([^<]*)<\/span>/);
      expect(chip && `${chip[1]}${chip[2]}`).toBe(reason.window.kind === 'file' ? `${languageOf(reason.window.language).native} (${languageOf(reason.window.language).english})` : null);
      // The error is in the error colour, and only the error.
      expect(cards[index].split(TONE_CLASSES.error).length - 1).toBe(reason.example.filter((line) => line.tone === 'error').length);
    });
    // A dark code window for a file, the themed terminal for a run, as on the other product pages.
    expect(main.split('data-reason-example="file"').length - 1).toBe(MCP.why.items.filter((reason) => reason.window.kind === 'file').length);
    expect(main.split('data-reason-example="terminal"').length - 1).toBe(MCP.why.items.filter((reason) => reason.window.kind === 'terminal').length);
    expect(textOf(between(main, 'product-why-heading', '</h2>'))).toContain(MCP.why.heading);
  });

  it('carries no note about the recording under the window', () => {
    const text = textOf(main);
    expect(main).not.toContain('data-recorded-note');
    for (const stated of [`${spec.PACKAGE} ${spec.VERSION}`, `legesher ${spec.CLI_VERSION}`, spec.ASSISTANT, 'Real conversations']) expect(text).not.toContain(stated);
    // Nor does any of it, heard or seen, name the assistant; nor does either script the page serves.
    expect(main.toLowerCase()).not.toContain(ASSISTANT_NAME);
    for (const served of ['conversation.js', 'copy-command.js']) expect(read(`public/scripts/${served}`).toLowerCase(), served).not.toContain(ASSISTANT_NAME);
    expect(text).not.toMatch(/recorded on|\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d/);
  });

  it('loads its two scripts from the site, and carries no inline style or handler', () => {
    for (const name of ['conversation.js', 'copy-command.js']) {
      expect(html).toContain(`<script src="/scripts/${name}"></script>`);
      expect(existsSync(join(root, 'public', 'scripts', name))).toBe(true);
    }
    expect(main).not.toMatch(/\sstyle="|\son[a-z]+="/);
  });

  it('links nowhere the page\'s words do not name', () => {
    const links = [...new Set([...main.matchAll(/<a[^>]*href="([^"]*)"/g)].map((match) => decode(match[1])))];
    expect(links.sort()).toEqual([MCP.install.href, '#install', LINKS.appSignup].sort());
  });

  it('lost no character on the way', () => {
    expect(html).not.toContain(String.fromCodePoint(0xfffd));
  });
});

// conversation.js, run against the built window: a small stand-in for the
// page's tree, read from the HTML a visitor receives, with a stand-in screen,
// motion setting, clock and "is it on screen". These hold the script to what
// its comment says it does.
type Listener = () => void;
type Test = (element: StandIn) => boolean;
// A selector, read once: for each alternative, the test of the element itself
// and then of each ancestor it names, nearest first.
const selectors = new Map<string, Test[][]>();
function readSelector(selector: string): Test[][] {
  let read = selectors.get(selector);
  if (!read) {
    read = selector.split(',').map((one) =>
      one
        .trim()
        .split(/\s+/)
        .map((compound): Test => {
          const tests = [...compound.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
          if (tests.map((test) => test[0]).join('') !== compound) throw new Error(`The stand-in page cannot read the selector "${one.trim()}"`);
          return (element) => tests.every(([, name, value]) => element.attrs.has(name) && (value === undefined || element.attrs.get(name) === value));
        })
        .reverse(),
    );
    selectors.set(selector, read);
  }
  return read;
}
class StandInText {
  parent: StandIn | null = null;
  constructor(public data: string) {}
}
class StandIn {
  attrs = new Map<string, string>();
  children: (StandIn | StandInText)[] = [];
  parent: StandIn | null = null;
  listeners: Record<string, Listener[]> = {};
  value = '';
  constructor(public tag: string) {}
  getAttribute(name: string) { return this.attrs.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attrs.set(name, String(value)); }
  removeAttribute(name: string) { this.attrs.delete(name); }
  hasAttribute(name: string) { return this.attrs.has(name); }
  toggleAttribute(name: string, force?: boolean) {
    const on = force ?? !this.attrs.has(name);
    if (on) this.attrs.set(name, '');
    else this.attrs.delete(name);
    return on;
  }
  get hidden() { return this.attrs.has('hidden'); }
  set hidden(value: boolean) { this.toggleAttribute('hidden', Boolean(value)); }
  set className(value: string) { this.attrs.set('class', value); }
  get firstChild() { return this.children[0] ?? null; }
  appendChild<T extends StandIn | StandInText>(child: T) {
    if (child.parent) child.parent.children = child.parent.children.filter((one) => one !== child);
    child.parent = this;
    this.children.push(child);
    return child;
  }
  get textContent(): string { return this.children.map((child) => (child instanceof StandInText ? child.data : child.textContent)).join(''); }
  set textContent(value: string) {
    for (const child of this.children) child.parent = null;
    this.children = [];
    if (value !== '') this.appendChild(new StandInText(value));
  }
  matches(selector: string): boolean {
    return readSelector(selector).some(([last, ...before]) => {
      if (!last(this)) return false;
      let ancestor = this.parent;
      for (const test of before) {
        while (ancestor && !test(ancestor)) ancestor = ancestor.parent;
        if (!ancestor) return false;
        ancestor = ancestor.parent;
      }
      return true;
    });
  }
  closest(selector: string): StandIn | null {
    for (let element: StandIn | null = this; element; element = element.parent) if (element.matches(selector)) return element;
    return null;
  }
  querySelectorAll(selector: string): StandIn[] {
    const found: StandIn[] = [];
    const walk = (element: StandIn) => {
      for (const child of element.children) {
        if (!(child instanceof StandIn)) continue;
        if (child.matches(selector)) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type: string, listener: Listener) { (this.listeners[type] ??= []).push(listener); }
  fire(type: string) { for (const listener of this.listeners[type] ?? []) listener(); }
}

function treeOf(html: string): StandIn {
  const root = new StandIn('#root');
  let current = root;
  for (const [, closing, tag, attributes, text] of html.matchAll(/<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:.-]+(?:="[^"]*")?)*)\s*>|([^<]+)/g)) {
    if (closing) {
      while (current.tag !== closing && current.parent) current = current.parent;
      current = current.parent ?? root;
    } else if (tag) {
      const element = current.appendChild(new StandIn(tag));
      for (const [, name, value] of attributes.matchAll(/([\w:.-]+)(?:="([^"]*)")?/g)) element.attrs.set(name, decode(value ?? ''));
      current = element;
    } else if (text) current.appendChild(new StandInText(decode(text)));
  }
  for (const select of root.querySelectorAll('[data-conversation-language]')) select.value = select.children.find((option): option is StandIn => option instanceof StandIn && option.attrs.has('selected'))?.getAttribute('value') ?? '';
  return root;
}

builtSuite('conversation.js, run against the built window (needs npm run build)', () => {
  const source = read('public/scripts/conversation.js');
  const html = existsSync(built) ? readFileSync(built, 'utf-8') : '';
  const from = html.indexOf('<figure', html.indexOf('<main'));
  const figureHtml = html.slice(from, html.indexOf('</figure>', from) + '</figure>'.length);
  const PARTS = '[data-beat], [data-line], [data-command], [data-output]';

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function page({ wide = true, reduce = false, onScreen = true } = {}) {
    const root = treeOf(figureHtml);
    const setting = (matches: boolean) => {
      const query = { matches, listeners: [] as Listener[], addEventListener: (_type: string, listener: Listener) => void query.listeners.push(listener) };
      return query;
    };
    const queries = { wide: setting(wide), reduce: setting(reduce) };
    let seen: (entries: { isIntersecting: boolean }[]) => void = () => {};
    class Observer {
      constructor(callback: typeof seen) { seen = callback; }
      observe() { seen([{ isIntersecting: onScreen }]); }
    }
    const window = { matchMedia: (query: string) => (query.includes('reduced-motion') ? queries.reduce : queries.wide), Intl, IntersectionObserver: Observer };
    const document = { querySelectorAll: (selector: string) => root.querySelectorAll(selector), createElement: (tag: string) => new StandIn(tag) };
    const typed = new Map(root.querySelectorAll('[data-scene] [data-typed]').map((element) => [element, element.textContent]));
    new Function('window', 'document', 'IntersectionObserver', source)(window, document, Observer);
    const win = root.querySelector('[data-conversation-window]')!;
    const blockOf = (code: string) => win.querySelector(`[data-conversation="${code}"]`)!;
    const api = {
      root,
      win,
      typed,
      blockOf,
      toggle: win.querySelector('[data-conversation-toggle]')!,
      select: win.querySelector('[data-conversation-language]')!,
      /** The parts of one exchange, in the order they should come in. */
      order(code: string, scene: 'ask' | 'fix') {
        const section = blockOf(code).querySelector(`[data-scene="${scene}"]`)!;
        const run = section.querySelector('[data-terminal][data-at]')!;
        return [
          section.querySelector('[data-beat="prompt"]')!,
          ...section.querySelectorAll('[data-beat="check"]'),
          ...section.querySelector('[data-code][data-at]')!.querySelectorAll('[data-line]'),
          section.querySelector('[data-beat="reply"]')!,
          run.querySelector('[data-command]')!,
          ...run.querySelectorAll('[data-output]'),
        ];
      },
      shown: (code: string) => blockOf(code).querySelectorAll(PARTS).filter((part) => part.hasAttribute('data-shown')),
      active: (code: string) => blockOf(code).querySelectorAll('[data-scene]').filter((scene) => scene.hasAttribute('data-active')).map((scene) => scene.getAttribute('data-scene')),
      current: (code: string) => blockOf(code).querySelectorAll('[data-moment-button]').filter((button) => button.getAttribute('aria-current') === 'step').map((button) => button.getAttribute('data-moment-button')),
      press: (code: string, moment: string) => blockOf(code).querySelector(`[data-moment-button="${moment}"]`)!.fire('click'),
      pick(code: string) {
        api.select.value = code;
        api.select.fire('change');
      },
      set(which: 'wide' | 'reduce', matches: boolean) {
        queries[which].matches = matches;
        for (const listener of queries[which].listeners) listener();
      },
      see(isIntersecting: boolean) { seen([{ isIntersecting }]); },
      /** Lets the script take one step at a time until a part has come in; fails if it never does. */
      until(part: StandIn) {
        for (let steps = 0; !part.hasAttribute('data-shown'); steps += 1) {
          if (steps > 5000) throw new Error('The part never came in.');
          vi.advanceTimersToNextTimer();
        }
      },
    };
    return api;
  }
  const first = LANGUAGES[0];
  const whole = (one: ReturnType<typeof page>) => [...one.typed].every(([element, text]) => element.textContent === text);

  it.each([['a narrow screen', { wide: false }], ['reduced motion', { reduce: true }]] as const)('on %s it leaves the window as the HTML has it, with a working menu', (_, options) => {
    const one = page(options);
    vi.advanceTimersByTime(60_000);
    expect(one.win.hasAttribute('data-playing')).toBe(false);
    expect(one.root.querySelectorAll('[data-shown], [data-active]')).toHaveLength(0);
    expect(whole(one)).toBe(true);
    expect(one.toggle.hasAttribute('data-ready'), 'no pause button for a window that does not move').toBe(false);
    expect(one.select.hasAttribute('data-ready')).toBe(true);
    expect(one.win.querySelector('[data-language-tag]')!.hasAttribute('data-ready')).toBe(true);
    one.pick(LANGUAGES[1]);
    expect(LANGUAGES.map((code) => one.blockOf(code).hidden)).toEqual(LANGUAGES.map((code) => code !== LANGUAGES[1]));
  });

  it.each(each)('%s: plays both exchanges in order, then starts again', (_, code) => {
    const one = page();
    if (code !== first) one.pick(code);
    expect(one.win.hasAttribute('data-playing')).toBe(true);
    expect(one.toggle.hasAttribute('data-ready')).toBe(true);
    const expected = [...one.order(code, 'ask'), ...one.order(code, 'fix')];
    expect(expected).toHaveLength(one.blockOf(code).querySelectorAll(PARTS).length);
    const came: StandIn[] = [];
    const moments: string[] = [];
    const last = expected.at(-1)!;
    const began = Date.now();
    // One step of the script at a time, so every state it passes through is looked at once.
    for (let steps = 0; !last.hasAttribute('data-shown'); steps += 1) {
      if (steps > 5000) throw new Error('The conversation never finished.');
      vi.advanceTimersToNextTimer();
      for (const part of one.shown(code)) if (!came.includes(part)) came.push(part);
      const [moment] = one.current(code);
      if (moment && moments.at(-1) !== moment) moments.push(moment);
      // What is being typed is always all there for a screen reader.
      expect(whole(one)).toBe(true);
    }
    expect(came.map((part) => expected.indexOf(part))).toEqual(expected.map((_, index) => index));
    // On the faked clock: slow enough to read, and done within a minute.
    expect(Date.now() - began, 'the time both exchanges take to play').toBeGreaterThan(10_000);
    expect(Date.now() - began, 'the time both exchanges take to play').toBeLessThan(60_000);
    expect(moments).toEqual(['ask', 'check', 'run', 'fix']);
    expect(one.active(code)).toEqual(['fix']);
    expect(one.blockOf(code).querySelectorAll('[data-moment]').filter((moment) => moment.hasAttribute('data-active')).map((moment) => moment.getAttribute('data-moment'))).toEqual(['fix']);
    // It holds on the finished conversation, then starts again from the top.
    vi.advanceTimersByTime(1000);
    expect(one.shown(code)).toHaveLength(expected.length);
    vi.advanceTimersByTime(6000);
    expect(one.active(code)).toEqual(['ask']);
    expect(one.shown(code).length).toBeLessThan(3);
  });

  it.each(each)('%s: types whole letters, a mark never apart from its letter', (_, code) => {
    const one = page();
    if (code !== first) one.pick(code);
    const prompt = one.order(code, 'ask')[0].querySelector('[data-typed]')!;
    const text = one.typed.get(prompt)!;
    const ends = new Set([0]);
    let length = 0;
    for (const { segment } of new Intl.Segmenter(code, { granularity: 'grapheme' }).segment(text)) ends.add((length += segment.length));
    const seen = new Set<number>();
    for (let waited = 0; waited < 3000; waited += 10) {
      vi.advanceTimersByTime(10);
      const done = (prompt.children[0] as StandIn).textContent;
      expect(text.startsWith(done)).toBe(true);
      expect(ends.has(done.length), `typed up to "${done.slice(-3)}", in the middle of a letter`).toBe(true);
      seen.add(done.length);
    }
    expect(seen.size, 'it types letter by letter').toBeGreaterThan(20);
  });

  it('rests while the window is off screen, and goes on when it is back', () => {
    const one = page({ onScreen: false });
    vi.advanceTimersByTime(30_000);
    expect(one.shown(first)).toHaveLength(0);
    one.see(true);
    one.until(one.order(first, 'ask')[1]);
    const before = one.shown(first).length;
    one.see(false);
    vi.advanceTimersByTime(30_000);
    expect(one.shown(first)).toHaveLength(before);
  });

  it('pauses where it is, and play goes on from there', () => {
    const one = page();
    const parts = one.order(first, 'ask');
    one.until(parts[1]);
    one.toggle.fire('click');
    expect(one.toggle.getAttribute('aria-pressed')).toBe('true');
    const before = one.shown(first).length;
    vi.advanceTimersByTime(60_000);
    expect(one.shown(first)).toHaveLength(before);
    one.toggle.fire('click');
    expect(one.toggle.getAttribute('aria-pressed')).toBe('false');
    one.until(parts.at(-1)!);
    expect(one.shown(first)).toHaveLength(parts.length);
  });

  it('a moment button plays from its moment; in a paused window it shows the moment finished', () => {
    const one = page();
    const ask = one.order(first, 'ask');
    const command = ask.findIndex((part) => part.hasAttribute('data-command'));
    one.press(first, 'run');
    expect(one.current(first)).toEqual(['run']);
    expect(ask.map((part) => part.hasAttribute('data-shown')), 'everything before the run, and an empty command line').toEqual(ask.map((_, index) => index <= command));
    expect((ask[command].querySelector('[data-typed]')!.children[0] as StandIn).textContent, 'the command is still to be typed').toBe('');
    one.until(ask.at(-1)!);
    one.toggle.fire('click');
    one.press(first, 'check');
    expect(one.current(first)).toEqual(['check']);
    expect(ask.map((part) => part.hasAttribute('data-shown')), 'the checks, the program and the reply, finished').toEqual(ask.map((_, index) => index < command));
    expect(whole(one)).toBe(true);
    vi.advanceTimersByTime(30_000);
    expect(one.shown(first)).toHaveLength(command);
    one.press(first, 'fix');
    expect(one.active(first)).toEqual(['fix']);
    expect(one.shown(first)).toHaveLength(ask.length + one.order(first, 'fix').length);
  });

  it('a paused window given a new language, or back on a wide screen, shows the first exchange finished', () => {
    const one = page();
    one.until(one.order(first, 'ask')[1]);
    one.toggle.fire('click');
    const other = LANGUAGES[2];
    const finished = () => {
      const parts = one.order(other, 'ask');
      expect(parts.filter((part) => !part.hasAttribute('data-shown')), 'the first exchange, whole').toHaveLength(0);
      expect(one.shown(other), 'and nothing of the second').toHaveLength(parts.length);
      expect(one.active(other)).toEqual(['ask']);
      expect(one.order(other, 'ask')[0].querySelector('[data-typed]')!.textContent).toBe(CONVERSATIONS[2].ask.prompt);
    };
    one.pick(other);
    expect(LANGUAGES.map((code) => one.blockOf(code).hidden)).toEqual(LANGUAGES.map((code) => code !== other));
    finished();
    vi.advanceTimersByTime(30_000);
    finished();
    one.set('wide', false);
    expect(one.win.hasAttribute('data-playing')).toBe(false);
    expect(one.root.querySelectorAll('[data-shown]')).toHaveLength(0);
    one.set('wide', true);
    finished();
    // Play goes on with the second exchange.
    one.toggle.fire('click');
    one.until(one.order(other, 'fix')[1]);
    expect(one.active(other)).toEqual(['fix']);
  });

  it('leaving playing mode puts every word back and clears every mark', () => {
    const one = page();
    vi.advanceTimersByTime(1500);
    expect(whole(one)).toBe(true);
    expect(one.root.querySelectorAll('[class="cw-rest"]').some((rest) => rest.textContent !== ''), 'it was caught in the middle of typing').toBe(true);
    one.set('reduce', true);
    expect(one.win.hasAttribute('data-playing')).toBe(false);
    expect(one.toggle.hasAttribute('data-ready')).toBe(false);
    expect(one.root.querySelectorAll('[data-shown], [data-active]')).toHaveLength(0);
    expect(one.root.querySelectorAll('[aria-current]')).toHaveLength(0);
    expect(one.root.querySelectorAll('[class="cw-rest"]').filter((rest) => rest.parent), 'no half of a word left in the page').toHaveLength(0);
    for (const [element, text] of one.typed) expect(element.children.map((child) => (child instanceof StandInText ? child.data : '<span>')), 'the words are plain text again').toEqual([text]);
    vi.advanceTimersByTime(60_000);
    expect(one.root.querySelectorAll('[data-shown]')).toHaveLength(0);
  });

  it('picking a language while it plays starts that conversation from the top', () => {
    const one = page();
    one.until(one.order(first, 'ask')[2]);
    one.pick(LANGUAGES[1]);
    expect(LANGUAGES.map((code) => one.blockOf(code).hidden)).toEqual(LANGUAGES.map((code) => code !== LANGUAGES[1]));
    expect(one.shown(LANGUAGES[1]).length).toBeLessThan(2);
    expect(one.active(LANGUAGES[1])).toEqual(['ask']);
    one.until(one.order(LANGUAGES[1], 'ask').at(-1)!);
  });
});
