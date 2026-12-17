// The shape every product page fills in. src/components/product/ProductPage.astro
// lays it out; one content file per product (src/lib/products/cli.ts) holds the
// words, and one recorded file per product holds what its windows show. A
// page never types out output that was not recorded from a real run.

/** One command and what it printed, from a recorded run. */
export interface SessionStep {
  command: string;
  output: string;
  exit: number;
  /**
   * How the page draws the output lines listed in `marked` (indices into the
   * output's lines): a guard 'finding' is highlighted, an 'error' is red. The
   * CLI prints no colour; the recording spec picks the lines.
   */
  tone?: 'finding' | 'error';
  marked?: number[];
}

export interface Session {
  /** What the session shows, read to people who cannot see the terminal. */
  label: string;
  steps: SessionStep[];
}

/** One example file, written in every language with a Language Pack, each version run by the CLI. */
export interface RecordedFile {
  /** The file's name, the same in every language. */
  name: string;
  /** The language the window opens in. */
  language: string;
  /** By language code: the file, and what its run ended with (exit status and first line printed). */
  languages: Record<string, { text: string; run: { exit: number; result: string } }>;
}

/** One request a client sent to a server, and the part of the server's reply the page shows. */
export interface Exchange {
  request: { method: string; params: { name?: string; arguments?: Record<string, unknown> } };
  /** The reply's fields the recording spec keeps, and nothing else. */
  reply: {
    isError?: boolean;
    structuredContent?: Record<string, unknown>;
    tools?: { name: string; description: string }[];
  };
}

export interface ExchangeSession {
  /** What the session shows, read to people who cannot see the window. */
  label: string;
  steps: Exchange[];
}

/** One client's config file, as the published package's README gives it. */
export interface ClientConfig {
  id: string;
  /** The client's name, as the menu shows it. */
  client: string;
  /** The config file's name. */
  file: string;
  text: string;
}

export interface RecordedConfigs {
  /** The id of the client the window opens on. */
  opens: string;
  clients: ClientConfig[];
}

export interface Recording {
  /**
   * What it was recorded from and by which script. A recording of the CLI
   * names it in `cli`; one of a server names it in `server`, with the command
   * that started it.
   */
  recorded: { python: string; platform: string; date: string; script: string; cli?: string; server?: string; packs?: string; command?: string; protocol?: string };
  file?: RecordedFile;
  /** Terminal sessions, by id. */
  sessions?: Record<string, Session>;
  /** Requests to a server and its replies, by session id. */
  exchanges?: Record<string, ExchangeSession>;
  configs?: RecordedConfigs;
}

export interface Link {
  label: string;
  href: string;
}

interface StepWords {
  title: string;
  /** One or two sentences; text between backticks is set as code. */
  text: string;
}

/** A step that types out a recorded terminal session. */
export interface TerminalStep extends StepWords {
  kind?: 'terminal';
  /** A key of the recording's sessions. */
  session: string;
  /** The window's title. */
  window: string;
}

/**
 * A step that shows the recording's example file, in a code window that does
 * not move, with a menu of every language it is written in.
 */
export interface FileStep extends StepWords {
  kind: 'file';
}

/**
 * A step that types out a recorded exchange with a server: each request, then
 * the server's reply, laid out as code.
 */
export interface ExchangeStep extends StepWords {
  kind: 'exchange';
  /** A key of the recording's exchanges. */
  session: string;
  /** The window's title. */
  window: string;
}

/**
 * A step that shows the recording's client configs, in a code window that
 * does not move, with a menu of the clients.
 */
export interface ConfigStep extends StepWords {
  kind: 'config';
}

/** One numbered step of getting started, read top to bottom. */
export type ProductStep = TerminalStep | FileStep | ExchangeStep | ConfigStep;

export interface ProductPage {
  /** The address under /products/. */
  slug: string;
  name: string;
  meta: { title: string; description: string };
  /** The headline's two lines; the second is drawn lighter. */
  headline: [string, string];
  install: {
    command: string;
    /** Which systems the command runs on, or what runs it, said under the box. */
    platforms: string;
    other: Link;
  };
  /** The hero's window: a terminal session, or an exchange with a server. */
  hero: { kind?: 'terminal' | 'exchange'; session: string; window: string };
  /** The heading above the steps. */
  stepsHeading: string;
  steps: ProductStep[];
  handoff: { heading: string; text: string; learn: Link; start: Link };
  /** What the windows were recorded from, said to screen readers: "legesher 0.31.1". */
  recordedWith: string;
  recording: Recording;
}
