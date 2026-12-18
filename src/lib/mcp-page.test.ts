import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import * as spec from '../../scripts/mcp-sessions.spec.mjs';
import { LINKS } from './links';
import { PACK_LANGUAGES } from './pricing';
import { CHATS, SESSIONS, checkOf, conversationIn, replyParts, type Call, type Conversation, type Scene } from './products/conversation';
import { highlightJson, linesOf } from './products/highlight';
import { CONVERSATIONS, MCP, MCP_PYPI, RECORDED_ON, UV_INSTALL, vscodeInstallLink } from './products/mcp';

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

describe('what /products/mcp says', () => {
  const sentences = [
    ...Object.values(MCP.meta),
    ...MCP.headline,
    MCP.lead,
    MCP.install.label,
    MCP.install.note,
    MCP.install.others.label,
    ...Object.values(MCP.window).flatMap((value) => (typeof value === 'string' ? [value] : Object.values(value))),
    MCP.asks.heading,
    MCP.asks.lead,
    ...MCP.asks.items.flatMap((ask) => [ask.say, ask.does, ask.from]),
    MCP.add.heading,
    ...MCP.add.lead,
    ...MCP.add.clients.map((client) => client.how),
    MCP.handoff.heading,
    MCP.handoff.text,
    ...CONVERSATIONS.flatMap((conversation) => [...conversation.moments.flatMap((moment) => [moment.title, moment.caption]), ...conversation.ask.checks.map((check) => check.text), ...conversation.fix.checks.map((check) => check.text)]),
  ];

  it.each(sentences.map((sentence) => [sentence]))('%s', (sentence) => {
    expect([0x2013, 0x2014].some((dash) => sentence.includes(String.fromCodePoint(dash))), 'no long dash').toBe(false);
    expect(sentence, 'no price').not.toMatch(/[$€£]\s?\d|\bUSD\b|per month|a month|\/mo\b/i);
    expect(sentence, 'no editor the site does not name, and no listing that is not live').not.toMatch(/cursor|windsurf|registry|marketplace|extension/i);
  });

  it('dates the conversations from the recording', () => {
    const days = Object.values(CHATS.chats).flatMap((chat) => [chat.ask.date, chat.fix.date]);
    for (const day of days) {
      expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(RECORDED_ON, `${day} is named`).toContain(String(Number(day.slice(8))));
      expect(RECORDED_ON).toContain(day.slice(0, 4));
    }
    expect(MCP.window.note).toContain(RECORDED_ON);
    expect(MCP.window.note).toContain(spec.ASSISTANT);
    expect(MCP.window.note).toContain(`${spec.PACKAGE} ${spec.VERSION}`);
    expect(MCP.window.note).toContain(`legesher ${spec.CLI_VERSION}`);
  });

  it('counts the languages from the Language Packs', () => {
    expect(MCP.asks.lead).toContain(`any of ${PACK_LANGUAGES.length} languages`);
  });

  it('shows only recorded examples under what a person can ask for', () => {
    const [write, fail, teammate, word] = MCP.asks.items.map((ask) => ask.example.map((line) => line.parts.map((part) => part.text).join('')));
    const spanish = SESSIONS.programs.es;
    expect(spanish.ask.code, 'the lines are consecutive lines of the Spanish program').toContain(write.join('\n'));
    expect(write.length).toBeGreaterThan(1);
    expect(fail).toEqual([spanish.broken.output.split('\n').at(-1)]);
    expect(teammate.join('\n')).toBe(SESSIONS.answers.teammate.translated_source!.trimEnd());
    // The card says changing the file back gives the same file.
    expect(SESSIONS.answers.teammate.round_trip?.round_trips).toBe(true);
    expect(word).toEqual(LANGUAGES.map((code) => SESSIONS.answers[`word-${code}`].words!.len));
    expect(MCP.asks.items[3].example.map((line) => line.label)).toEqual(LANGUAGES.map((code) => languageOf(code).english));
  });

  it('offers each assistant the spec lists, with the setup the recorder read from the README', () => {
    expect(MCP.add.clients.map((client) => [client.id, client.client, client.file])).toEqual(CLIENTS.map((client) => [client.id, client.client, client.file]));
    expect(SESSIONS.clients.map((client) => client.id)).toEqual(CLIENTS.map((client) => client.id));
    for (const client of CLIENTS) {
      const shown = MCP.add.clients.find((entry) => entry.id === client.id)!;
      expect(spec.launchOf(client, shown.text), `${client.client} starts the server with the page's command`).toEqual({ command: 'uvx', args: [spec.PACKAGE] });
      expect(shown.text, 'the optional entry is left out').not.toContain(`"${spec.OPTIONAL_KEY}"`);
    }
    expect(MCP.add.command).toBe(`uvx ${spec.PACKAGE}`);
    expect(MCP.add.clients.filter((client) => client.button).map((client) => client.id)).toEqual(['vscode']);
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

  it('links only to the package, uv, the CLI page and the account', () => {
    expect(MCP_PYPI).toBe(`https://pypi.org/project/${spec.PACKAGE}/`);
    expect(UV_INSTALL).toMatch(/^https:\/\/docs\.astral\.sh\/uv\//);
    expect(MCP.handoff.learn.href).toBe(MCP_PYPI);
    expect(MCP.handoff.start.href).toBe(LINKS.appSignup);
    expect(MCP.window.cli.href).toBe('/products/cli');
    expect(MCP.install.others.href).toBe('#add');
  });
});

describe('the colours of a config file', () => {
  it('keeps the file unchanged, and tells a name from a value', () => {
    for (const client of SESSIONS.clients) expect(highlightJson(client.text).map((part) => part.text).join(''), client.id).toBe(client.text);
    const parts = highlightJson('{ "a": ["b"] }');
    expect(parts.filter((part) => part.role !== 'plain')).toEqual([
      { text: '{', role: 'number' },
      { text: '"a"', role: 'fn' },
      { text: '[', role: 'number' },
      { text: '"b"', role: 'string' },
      { text: ']', role: 'number' },
      { text: '}', role: 'number' },
    ]);
  });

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

  it('hides a part only while the window plays, and only by making it see-through', () => {
    const rules = [...styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body }));
    expect(rules.length).toBeGreaterThan(10);
    for (const { selector, body } of rules) {
      if (/visibility:|display:\s*none/.test(body)) expect(['.cw-moment-button', '.cw[data-playing] .cw-moment-static'], `${selector} takes something out of the page`).toContain(selector);
      if (/opacity:\s*0\b/.test(body) && selector !== '.cw-rest') {
        for (const one of selector.split(',')) expect(one.trim(), 'hidden only while playing').toMatch(/^\.cw\[data-playing\] /);
      }
    }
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
// The text of a piece of the built page: everything outside its tags. Read
// character by character; this compares text and cleans nothing for display.
const textOf = (html: string) => {
  let text = '';
  let inTag = false;
  for (const character of html) {
    if (character === '<') inTag = true;
    else if (inTag) inTag = character !== '>';
    else text += character;
  }
  return decode(text);
};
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
    expect(figure, 'the menu waits for the script').toMatch(/<select[^>]*class="hidden /);
  });

  it('is not marked as playing, shown or typed: that is the script\'s to do', () => {
    expect(figure).not.toMatch(/data-playing|data-shown|data-active|cw-rest|aria-current/);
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
    expect(buttons).toEqual([MCP.install.href, MCP.install.href]);
    expect(main).toContain('href="#add"');
    expect(main).toMatch(/<section[^>]*id="add"/);
  });

  it.each(MCP.add.clients.map((client) => [client.client, client] as const))('%s: the recorded setup, whole, with a copy button', (_, client) => {
    const card = between(main, `data-client="${client.id}"`, '</li>');
    expect(textOf(between(card, `id="setup-${client.id}"`, '</pre>')).replace(/^[^>]*>/, '')).toBe(client.text);
    expect(card).toContain(`data-copy="setup-${client.id}"`);
    expect(card).toContain('data-copy-status');
    expect(textOf(card)).toContain(client.client);
    if (client.file) expect(textOf(card)).toContain(client.file);
  });

  it('shows what a person can ask for, each with its recorded example', () => {
    const cards = main.split('data-ask>').slice(1).map((card) => textOf(card.slice(0, card.indexOf('</li>'))));
    expect(cards).toHaveLength(MCP.asks.items.length);
    MCP.asks.items.forEach((ask, index) => {
      for (const words of [ask.say, ask.does, ask.from, ...ask.example.map((line) => line.parts.map((part) => part.text).join(''))]) expect(cards[index]).toContain(words);
    });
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
    expect(links.sort()).toEqual([MCP.install.href, '#add', '/products/cli', UV_INSTALL, MCP_PYPI, LINKS.appSignup].sort());
  });

  it('lost no character on the way', () => {
    expect(html).not.toContain(String.fromCodePoint(0xfffd));
  });
});
