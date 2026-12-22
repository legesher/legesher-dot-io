// What the conversation window on /products/mcp shows, worked out from the
// two recordings: mcp-chats.json (what a person and Claude said, and what the
// Legesher MCP server answered) and mcp-sessions.json (every program in those
// conversations, run by the published CLI). Nothing here is typed by hand
// except the English sentences that say what a recorded answer means, and
// each of those is built from the answer it describes.
//
// src/components/product/ConversationWindow.astro draws a Conversation;
// src/lib/mcp-page.test.ts holds the built page to the same one.
import { PACK_LANGUAGES, type PackLanguage } from '../pricing';
import chatsFile from './mcp-chats.json';
import { highlightLike, linesOf, tokenize, type HighlightedPart } from './highlight';
import sessionsFile from './mcp-sessions.json';

interface Difference {
  line: number;
  layer: string;
  expected: string;
  actual: string;
}

/** What the page keeps of one answer from the server (scripts/mcp-sessions.spec.mjs, `kept`). */
export interface Answer {
  translated_source?: string;
  source_lang?: string;
  target_lang?: string;
  round_trip?: { round_trips: boolean; difference: Difference | null };
  code_lang?: string;
  explain_in?: string;
  constructs?: { construct: string; in_explain_lang: string }[];
  valid?: boolean;
  language?: string;
  words?: Record<string, string>;
}

export interface Call {
  tool: string;
  arguments: Record<string, unknown>;
  answer: Answer;
}

export interface Chat {
  date: string;
  prompt: string;
  calls: Call[];
  reply: string;
}

export interface RecordedProgram {
  file: string;
  code: string;
  english: string;
  command: string;
  exit: number;
  output: string;
}

export const CHATS = chatsFile as { recorded: { assistant: string; server: string; script: string }; chats: Record<string, { ask: Chat; fix: Chat }> };
export const SESSIONS = sessionsFile as {
  recorded: { server: string; cli: string; packs: string; command: string; python: string; platform: string; date: string; script: string };
  clients: { id: string; client: string; file?: string; text: string }[];
  answers: Record<string, Answer>;
  programs: Record<string, { ask: RecordedProgram; broken: RecordedProgram; fix: RecordedProgram }>;
};

/** One thing Legesher did for the assistant, said in English. Text between backticks is a word of code. */
export interface Check {
  ok: boolean;
  text: string;
}

/** A piece of a reply: plain, bold, or a word of code. */
export interface ReplyPart {
  text: string;
  kind: 'text' | 'bold' | 'code';
}

export interface Program {
  file: string;
  /** The program, one line at a time, each coloured. */
  lines: HighlightedPart[][];
  code: string;
  command: string;
  output: string[];
  failed: boolean;
}

export interface Scene {
  /** What the person wrote. */
  prompt: string;
  /** The program and the error the person sent with it, when they asked about one. */
  sent?: Program;
  checks: Check[];
  /** The paragraph of the assistant's reply the window shows. */
  excerpt: ReplyPart[];
  /** The program in the reply, and what running it printed. */
  program: Program;
}

/** One of the four moments the window plays through. */
export interface Moment {
  id: 'ask' | 'check' | 'run' | 'fix';
  title: string;
  /** What happens, in English. Text between backticks is a word of code. */
  caption: string;
}

export interface Conversation {
  language: PackLanguage;
  moments: Moment[];
  ask: Scene;
  fix: Scene;
}

const WORD_FIRST = ['if', 'else', 'len'];

// The name the two versions of a line disagree on: what the person's code
// called it, and the Python word it came back as.
function clashIn({ expected, actual }: Difference): { name: string; python: string } {
  const ours = tokenize(expected);
  const theirs = tokenize(actual);
  const at = ours.findIndex((token, index) => token.text !== theirs[index]?.text);
  if (at < 0 || ours.length !== theirs.length) throw new Error(`Cannot find the name that clashes between "${expected}" and "${actual}".`);
  return { name: ours[at].text, python: theirs[at].text };
}

/** What one answer from the server means, in English. */
export function checkOf(call: Call, language: PackLanguage, first: boolean): Check {
  const { answer } = call;
  switch (call.tool) {
    case 'translate_to_native':
    case 'translate_to_source': {
      const trip = answer.round_trip;
      if (!trip) return { ok: true, text: `Put the code into ${call.tool === 'translate_to_native' ? language.english : "Python's English words"}.` };
      if (trip.round_trips) {
        const into = call.tool === 'translate_to_native' ? language.english : "Python's English words";
        return { ok: true, text: `Put the code into ${into} and back again. It came back the same.` };
      }
      if (trip.difference?.layer !== 'collision') throw new Error(`The page does not say what a "${trip.difference?.layer}" difference is.`);
      const { name, python } = clashIn(trip.difference);
      return { ok: false, text: `Name clash: \`${name}\` is already the ${language.english} word for Python's \`${python}\`.` };
    }
    case 'explain_in_language': {
      const count = answer.constructs?.length ?? 0;
      const looked = `Looked up the ${language.english} word for each of the ${count} Python words in the code.`;
      return { ok: true, text: first && answer.valid ? `${looked} The code is valid Python.` : looked };
    }
    case 'lookup_keyword_mapping': {
      const words = answer.words ?? {};
      const shown = [...WORD_FIRST.filter((word) => word in words), ...Object.keys(words).filter((word) => !WORD_FIRST.includes(word))].slice(0, 3);
      return { ok: true, text: `Looked up Python's words in ${language.english}: ${shown.map((word) => `\`${words[word]}\` for ${word}`).join(', ')}.` };
    }
    default:
      throw new Error(`The page does not say what "${call.tool}" does.`);
  }
}

/** A paragraph of a reply as parts: **bold** and `code` are the only marks a reply uses in one. */
export function replyParts(paragraph: string): ReplyPart[] {
  return paragraph
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((piece): ReplyPart => {
      if (piece.startsWith('**')) return { text: piece.slice(2, -2), kind: 'bold' };
      if (piece.startsWith('`')) return { text: piece.slice(1, -1), kind: 'code' };
      return { text: piece, kind: 'text' };
    });
}

function programOf(recorded: RecordedProgram): Program {
  const code = recorded.code.replace(/\n$/, '');
  return {
    file: recorded.file,
    code,
    lines: linesOf(highlightLike(code, recorded.english.replace(/\n$/, ''))),
    command: recorded.command,
    output: recorded.output.split('\n'),
    failed: recorded.exit !== 0,
  };
}

// The same two helpers the recorders use, so the window shows the paragraph
// and the program the recording was checked for.
const excerptOf = (reply: string, heading: string | null): string => {
  const paragraphs = reply.split(/\n{2,}/);
  if (heading === null) return paragraphs[0].trim();
  const opening = `**${heading}**`;
  const found = paragraphs.find((paragraph) => paragraph.startsWith(opening));
  if (!found) throw new Error(`The reply has no paragraph headed "${heading}".`);
  return found.slice(opening.length).trim();
};

/**
 * The conversation in one language. `excerpts` names the paragraph of each
 * reply to show (EXCERPTS in scripts/mcp-sessions.spec.mjs).
 */
export function conversationIn(code: string, excerpts: { ask: string | null; fix: string | null }): Conversation {
  const language = PACK_LANGUAGES.find((entry) => entry.code === code);
  const chats = CHATS.chats[code];
  const programs = SESSIONS.programs[code];
  if (!language || !chats || !programs) throw new Error(`No conversation is recorded in "${code}".`);
  const checks = (chat: Chat) => chat.calls.map((call, index) => checkOf(call, language, index === 0));

  const ask: Scene = {
    prompt: chats.ask.prompt,
    checks: checks(chats.ask),
    excerpt: replyParts(excerptOf(chats.ask.reply, excerpts.ask)),
    program: programOf(programs.ask),
  };
  const fix: Scene = {
    // The person's own words; the program and its error follow as what they sent.
    prompt: chats.fix.prompt.split('\n\n')[0],
    sent: programOf(programs.broken),
    checks: checks(chats.fix),
    excerpt: replyParts(excerptOf(chats.fix.reply, excerpts.fix)),
    program: programOf(programs.fix),
  };

  const clash = ask.checks.find((check) => !check.ok);
  const fixedAfter = clash && ask.checks.indexOf(clash) < ask.checks.length - 1 && ask.checks.at(-1)!.ok;
  if (clash && !fixedAfter) throw new Error(`The ${language.english} conversation ends on a name clash, and the page says the assistant fixed it.`);
  const moments: Moment[] = [
    {
      id: 'ask',
      title: `Ask in ${language.english}`,
      caption: `A person asks, in ${language.english}, for a short Python program that adds up this month's invoices and shows the total and the largest one, with the code in ${language.english} and an explanation of how it works.`,
    },
    {
      id: 'check',
      title: 'Legesher checks',
      caption: clash
        ? `${clash.text.replace(/^Name clash: /, 'Legesher finds a name clash: ')} The assistant picks another name and checks again.`
        : `Legesher gives the assistant the ${language.english} word for each Python word in the code, and confirms the code is valid Python.`,
    },
    { id: 'run', title: 'Run it', caption: `The program runs with the Legesher CLI and prints its result in ${language.english}.` },
    {
      id: 'fix',
      title: 'Fix an error',
      caption: `On the first day of the month there are no invoices yet, so the person's average divides by zero. The assistant explains the error in ${language.english} and shows the corrected program, which runs.`,
    },
  ];

  return { language, moments, ask, fix };
}
