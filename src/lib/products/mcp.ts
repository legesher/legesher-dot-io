// The words on /products/mcp, and what its window shows. The page draws two
// recordings: mcp-chats.json, real conversations with Claude using the
// published server (`npm run record:mcp-chats`), and mcp-sessions.json, the
// programs in them run by the published CLI and each assistant's setup from
// the package's README (`npm run record:mcp`, at each server or CLI release).
// The page shows one way to install: VS Code's button, and the command every
// recorded setup runs.
import { EXCERPTS, LANGUAGES, TEAMMATE_FILE } from '../../../scripts/mcp-sessions.spec.mjs';
import { LINKS } from '../links';
import { NATURAL_LANGUAGE_COUNT } from '../pricing';
import { SESSIONS, conversationIn, type Conversation } from './conversation';
import { highlightLike, linesOf, type HighlightedPart } from './highlight';

// The package's page on PyPI. The docs have no guide for the server yet, so
// the page links it for reading on. When the docs gain that guide, link it.
export const MCP_PYPI = 'https://pypi.org/project/legesher-mcp/';

// The command that starts the server needs uv.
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

/** A line of a recorded example: coloured code in one language, or a line of a terminal. */
export interface ExampleLine {
  parts: HighlightedPart[];
  lang: string;
  dir: 'ltr' | 'rtl';
  /** A command a person types, drawn with the terminal's mark before it. */
  command?: boolean;
}

/** One thing the server changes for a person who builds in their own language. */
export interface Reason {
  title: string;
  text: string;
  /** A recorded example. */
  example: ExampleLine[];
  /** Where the example is from. */
  from: string;
}

const plainLine = (text: string, lang: string, command = false): ExampleLine => ({ parts: [{ text, role: 'plain' }], lang, dir: 'ltr', ...(command ? { command } : {}) });
const codeLines = (code: string, english: string, lang: string): ExampleLine[] =>
  linesOf(highlightLike(code.trimEnd(), english.trimEnd())).map((parts) => ({ parts, lang, dir: 'ltr' }));

// The examples come from the Spanish conversation, whose words an English
// reader can follow: the function its program defines, down to its first
// return, the last line of its error, and the program's run.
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
    others: { label: 'Add it to another assistant', href: '#install' },
    note: 'The button opens the server in VS Code, where you choose to install it.',
  },
  window: {
    title: 'Claude, with the Legesher MCP server',
    label: `A conversation with Claude, which has the Legesher MCP server: a person asks for a program in their own language, Legesher checks it, the program runs, and Claude explains an error in the same language. In ${CONVERSATIONS.length} languages`,
    excerptNote: "Part of Claude's reply",
    scenes: { ask: 'Ask for a program', fix: 'Ask about an error' },
    languageLabel: 'Show the conversation in',
    pauseLabel: 'Pause the conversation',
  },
  why: {
    heading: 'Build without switching languages',
    lead: `Your ideas, and the code behind them, stay in the language you know. Legesher gives your assistant Python's words in any of ${NATURAL_LANGUAGE_COUNT} languages.`,
    items: [
      {
        title: 'Your ideas, in your language',
        text: 'Describe what you want to build, and get the code behind it in the language you are familiar with. The names and the text are yours to choose.',
        example: functionLines,
        from: 'From the program in the Spanish conversation',
      },
      {
        title: 'Errors you can read',
        text: 'Debugging happens in your language. When a program fails, your assistant explains the error, and how to fix it, in the language you asked in.',
        example: [plainLine(spanish.broken.output.split('\n').at(-1)!, 'es')],
        from: 'The error in the Spanish conversation',
      },
      {
        title: 'Code from another language, in yours',
        text: "A teammate's file, or popular software written in a language that is foreign to you: Legesher puts Python's words into your language and leaves every name as it was written, so you can understand it and build from it.",
        example: codeLines(teammate.translated_source ?? '', TEAMMATE_FILE as string, teammate.target_lang ?? 'en'),
        from: 'An English file, put into Hindi by the server',
      },
      {
        title: 'Code that runs',
        text: "The server is connected to Legesher's Language Packs, so the code your assistant writes in your language is fully executable.",
        example: [plainLine(spanish.ask.command, 'en', true), ...spanish.ask.output.split('\n').map((line) => plainLine(line, 'es'))],
        from: 'The Spanish program, run with the Legesher CLI',
      },
    ] satisfies Reason[],
  },
  setup: {
    heading: 'Install it',
    lead: 'Your assistant starts the server itself, on your computer.',
    vscode: { title: 'VS Code', text: 'One button opens the server in VS Code, where you choose to install it.' },
    other: { title: 'Any other assistant', text: 'Add an MCP server that runs this command.', copyLabel: 'Copy the command' },
    command: recorded.command,
    uv: { before: 'The command needs uv. ', label: 'Install uv', href: UV_INSTALL, after: '.' },
    readme: { before: 'Where the command goes in each assistant it covers is in ', label: "the package's README", href: MCP_PYPI, after: '.' },
  },
  handoff: {
    heading: 'Start in your language',
    text: 'The MCP server is open source, free, and runs on your computer without an account. Create an account when you want the Legesher Bridge API and the rest of your plan.',
    learn: { label: 'See the package on PyPI', href: MCP_PYPI },
    start: { label: 'Create an account', href: LINKS.appSignup },
  },
};
