// What a product page's moving window shows, line by line, worked out from a
// recording. src/components/product/TerminalReplay.astro draws a Screen; this
// file says what is on it, so the tests can hold the built page to the same
// lines.
//
// A terminal session is drawn as the CLI printed it: a command, then its
// output. An exchange with a server is laid out as code instead of as the
// JSON that crossed the wire: the request's method and its arguments by name,
// then the reply's fields. A value of several lines (a file) is set out as
// those lines, so nothing is shown as one long string of escapes. Every word
// still comes from the recording.
//
// Every line is left to right, as a terminal and an editor draw it. A file
// the server translated keeps its English names and text, so its lines start
// with a word of the other language and carry on in English; a right-to-left
// word inside a line still reads right to left.
import type { Exchange, ExchangeSession, Session } from './types';

export interface ScreenLine {
  text: string;
  /** A terminal line the recording marks: a guard finding, or an error. */
  tone?: 'finding' | 'error';
  /** What a line of an exchange is: a field's name, a line of code, a tool's name, or its description. */
  kind?: 'key' | 'code' | 'name' | 'note';
  /** How far the line sits in from the window's edge, in steps. */
  indent?: 1 | 2;
  /** The first line of a server's reply, drawn after the reply mark. */
  reply?: true;
  /** A line of code carries the language of the file it is from. */
  lang?: string;
}

export interface ScreenStep {
  /** The line that is typed out: a shell command, or a request's method. */
  command: string;
  lines: ScreenLine[];
}

export interface Screen {
  kind: 'terminal' | 'exchange';
  /** What the window shows, read to people who cannot see it. */
  label: string;
  steps: ScreenStep[];
  /** The whole screen as text, for screen readers. */
  transcript: string;
}

/** The marks drawn before a typed line and before a reply's first line. */
export const SCREEN_MARKS = { terminal: '$ ', request: '→ ', reply: '← ' } as const;

export function terminalScreen(session: Session): Screen {
  return {
    kind: 'terminal',
    label: session.label,
    steps: session.steps.map((step) => ({
      command: step.command,
      lines: step.output.split('\n').map((text, index) => ({ text, tone: step.tone && step.marked?.includes(index) ? step.tone : undefined })),
    })),
    transcript: session.steps.map((step) => `$ ${step.command}\n${step.output}`).join('\n'),
  };
}

/** The first sentence of a description, on one line. */
export function firstSentence(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? line;
}

// The language a file in an exchange is written in. A translation request
// sends a file in its source language and gets one back in its target
// language; either is English when the request does not name it.
function fileLanguage(exchange: Exchange, side: 'request' | 'reply'): string {
  const named = exchange.request.params.arguments?.[side === 'request' ? 'source_lang' : 'target_lang'];
  return typeof named === 'string' ? named : 'en';
}

// A record's fields as lines: a value of one line beside its name, a value of
// several lines under it.
function fieldLines(fields: Record<string, unknown>, language: string): ScreenLine[] {
  return Object.entries(fields).flatMap(([name, value]): ScreenLine[] => {
    if (typeof value !== 'string' || !value.includes('\n')) return [{ text: `${name}: ${JSON.stringify(value)}`, kind: 'key', indent: 1 }];
    const file = value.replace(/\n$/, '').split('\n');
    return [{ text: `${name}:`, kind: 'key', indent: 1 }, ...file.map((text): ScreenLine => ({ text, kind: 'code', indent: 2, lang: language }))];
  });
}

function replyLines(exchange: Exchange): ScreenLine[] {
  const { tools, structuredContent } = exchange.reply;
  const lines: ScreenLine[] = tools
    ? [
        { text: `${tools.length} tools`, kind: 'key' },
        ...tools.flatMap((tool): ScreenLine[] => [
          { text: tool.name, kind: 'name', indent: 1 },
          { text: firstSentence(tool.description), kind: 'note', indent: 2 },
        ]),
      ]
    : fieldLines(structuredContent ?? {}, fileLanguage(exchange, 'reply'));
  // The reply mark takes the first line's place at the edge.
  return lines.map((line, index) => (index === 0 ? { ...line, indent: undefined, reply: true } : line));
}

const written = (line: ScreenLine) => `${'  '.repeat(line.indent ?? 0)}${line.text}`;

export function exchangeScreen(session: ExchangeSession): Screen {
  const steps = session.steps.map((exchange) => {
    const { method, params } = exchange.request;
    const request = fieldLines(params.arguments ?? {}, fileLanguage(exchange, 'request'));
    return { command: params.name ? `${method} ${params.name}` : method, request, reply: replyLines(exchange) };
  });
  return {
    kind: 'exchange',
    label: session.label,
    steps: steps.map((step) => ({ command: step.command, lines: [...step.request, ...step.reply] })),
    transcript: steps
      .map((step) =>
        [`Request: ${step.command}`, ...step.request.map(written), ...step.reply.map((line) => (line.reply ? `Reply: ${line.text}` : written(line)))].join('\n'),
      )
      .join('\n'),
  };
}
