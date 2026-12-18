// The words on /products/mcp, and what its windows show. The page draws two
// recordings: mcp-chats.json, real conversations with Claude using the
// published server (`npm run record:mcp-chats`), and mcp-sessions.json, the
// programs in them run by the published CLI and each client's setup from the
// package's README (`npm run record:mcp`, at each server or CLI release).
import { EXCERPTS, LANGUAGES, TEAMMATE_FILE } from '../../../scripts/mcp-sessions.spec.mjs';
import { LINKS } from '../links';
import { NATURAL_LANGUAGE_COUNT } from '../pricing';
import { CHATS, SESSIONS, conversationIn, type Conversation } from './conversation';
import { highlightLike, linesOf, type HighlightedPart } from './highlight';

// The package's page on PyPI. The docs have no guide for the server yet, so
// the page links it for reading on. When the docs gain that guide, link it.
export const MCP_PYPI = 'https://pypi.org/project/legesher-mcp/';

// Every setup on the page starts the server with uv.
export const UV_INSTALL = 'https://docs.astral.sh/uv/getting-started/installation/';

const { clients, answers, programs, recorded } = SESSIONS;
const client = (id: string) => {
  const found = clients.find((entry) => entry.id === id);
  if (!found) throw new Error(`The recording has no setup for "${id}".`);
  return found;
};

/**
 * The link that opens the server's page in VS Code: VS Code's own
 * `vscode:mcp/install` address, carrying the server's entry from the recorded
 * VS Code config under the name the config gives it. VS Code shows the
 * server and its command there, and installs only when the person chooses to.
 */
export function vscodeInstallLink(config: string): string {
  const [[name, entry]] = Object.entries(JSON.parse(config).servers as Record<string, object>);
  return `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name, ...entry }))}`;
}

/** The conversation in each language the window offers; it opens in the first. */
export const CONVERSATIONS: Conversation[] = (LANGUAGES as string[]).map((code) => conversationIn(code, (EXCERPTS as Record<string, { ask: string | null; fix: string | null }>)[code]));

// The days the conversations took place, earliest first, as "4 and 18 December 2026".
const days = [...new Set(Object.values(CHATS.chats).flatMap((chat) => [chat.ask.date, chat.fix.date]))].sort();
const said = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`));
const sameMonth = days.every((day) => day.slice(0, 7) === days[0].slice(0, 7));
export const RECORDED_ON = sameMonth
  ? `${new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(days.map((day) => said(day, { day: 'numeric' })))} ${said(days[0], { month: 'long', year: 'numeric' })}`
  : new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(days.map((day) => said(day, { day: 'numeric', month: 'long', year: 'numeric' })));

/** A line of a recorded example: coloured code in one language, with a label when lines differ by language. */
export interface ExampleLine {
  parts: HighlightedPart[];
  lang: string;
  dir: 'ltr' | 'rtl';
  label?: string;
}

export interface Ask {
  /** What a person says to their assistant. */
  say: string;
  /** What happens. */
  does: string;
  /** A recorded example. */
  example: ExampleLine[];
  /** Where the example is from. */
  from: string;
}

const listed = (words: string[]) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(words);
const plainLine = (text: string, lang: string, dir: 'ltr' | 'rtl' = 'ltr', label?: string): ExampleLine => ({ parts: [{ text, role: 'plain' }], lang, dir, label });
const codeLines = (code: string, english: string, lang: string): ExampleLine[] =>
  linesOf(highlightLike(code.trimEnd(), english.trimEnd())).map((parts) => ({ parts, lang, dir: 'ltr' }));

// The examples come from the Spanish conversation, whose words an English
// reader can follow: the function its program defines, down to its first
// return, and the last line of its error.
const spanish = programs.es;
const opening = spanish.ask.english.split('\n').findIndex((line) => line.startsWith('def '));
const functionLines = codeLines(spanish.ask.code, spanish.ask.english, 'es').slice(opening, opening + 3);
const teammate = answers.teammate;

export const MCP = {
  name: 'Legesher MCP server',
  meta: {
    title: 'Legesher MCP server | Legesher',
    description:
      'Add Legesher to your AI assistant: ask for Python in your own language, have every Python word checked, and get errors explained in the language you asked in. Free, open source, and it runs on your computer.',
  },
  headline: ['Ask AI', 'in the language you think in.'] as const,
  lead: "The Legesher MCP server gives your AI assistant Python's words in your language, and a way to check the code it writes.",
  install: {
    label: 'Add to VS Code',
    href: vscodeInstallLink(client('vscode').text),
    others: { label: 'Add it to another assistant', href: '#add' },
    note: 'The button opens the server in VS Code, where you choose to install it.',
  },
  window: {
    title: 'Claude, with the Legesher MCP server',
    label: `A conversation with Claude, which has the Legesher MCP server: a person asks for a program in their own language, Legesher checks it, the program runs, and Claude explains an error in the same language. In ${CONVERSATIONS.length} languages`,
    note: `Real conversations with ${CHATS.recorded.assistant}, recorded on ${RECORDED_ON}. Its only tools were those of ${CHATS.recorded.server}. Each reply is cut to one paragraph and its program, and each program was run with ${recorded.cli}.`,
    excerptNote: "Part of Claude's reply",
    scenes: { ask: 'Ask for a program', fix: 'Ask about an error' },
    languageLabel: 'Show the conversation in',
    pauseLabel: 'Pause the conversation',
    cli: { before: 'To run code like this yourself, use the ', label: 'Legesher CLI', href: '/products/cli', after: '.' },
  },
  asks: {
    heading: 'What you can ask for',
    lead: `Ask the way you already do. Your assistant calls Legesher when it needs Python's words in your language, in any of ${NATURAL_LANGUAGE_COUNT} languages.`,
    items: [
      {
        say: 'Write this in my language.',
        does: "Your assistant writes the program with Python's words in your language, and Legesher checks them. The names and the text are yours to choose.",
        example: functionLines,
        from: 'From the program in the Spanish conversation',
      },
      {
        say: 'Why did this fail?',
        does: 'Your assistant looks up the words in your code and its error, then explains what went wrong in the language you asked in.',
        example: [plainLine(spanish.broken.output.split('\n').at(-1)!, 'es')],
        from: 'The error in the Spanish conversation',
      },
      {
        say: "Put my teammate's file in my language.",
        does: "Legesher changes Python's words, leaves every name as your teammate wrote it, and checks that changing it back gives the same file.",
        example: codeLines(teammate.translated_source ?? '', TEAMMATE_FILE as string, teammate.target_lang ?? 'en'),
        from: 'An English file, put into Hindi by the server',
      },
      {
        say: 'What is len in my language?',
        does: 'Legesher answers from its Language Packs, so your assistant uses the word your language has and does not guess.',
        example: CONVERSATIONS.map(({ language }) => plainLine(answers[`word-${language.code}`].words?.len ?? '', language.code, 'ltr', language.english)),
        from: `The server's answer for ${listed(CONVERSATIONS.map(({ language }) => language.english))}`,
      },
    ] satisfies Ask[],
  },
  add: {
    heading: 'Add it to your assistant',
    lead: ['Your assistant starts the server itself, on your computer. Each setup below runs ', ', which needs uv.'] as const,
    uv: { label: 'Install uv', href: UV_INSTALL },
    command: recorded.command,
    clients: [
      { ...client('vscode'), how: 'Use the button, or add this to', button: true },
      { ...client('claude-code'), how: 'Run this in your terminal', button: false },
      { ...client('claude-desktop'), how: 'Add this to', button: false },
      { ...client('zed'), how: 'Add this to', button: false },
    ],
  },
  handoff: {
    heading: 'Start in your language',
    text: 'The MCP server is open source, free, and runs on your computer without an account. Create an account when you want the Legesher Bridge API and the rest of your plan.',
    learn: { label: 'See the package on PyPI', href: MCP_PYPI },
    start: { label: 'Create an account', href: LINKS.appSignup },
  },
  recordedWith: recorded.server,
};
