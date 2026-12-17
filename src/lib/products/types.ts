// The shape every product page fills in. src/components/product/ProductPage.astro
// lays it out; one content file per product (src/lib/products/cli.ts) holds the
// words, and one recorded-sessions file per product holds what the terminals
// show. A page never types out output that was not recorded from a real run.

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

export interface Recording {
  recorded: { cli: string; python: string; platform: string; date: string; script: string };
  file?: RecordedFile;
  sessions: Record<string, Session>;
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

/** One numbered step of getting started, read top to bottom. */
export type ProductStep = TerminalStep | FileStep;

export interface ProductPage {
  /** The address under /products/. */
  slug: string;
  name: string;
  meta: { title: string; description: string };
  /** The headline's two lines; the second is drawn lighter. */
  headline: [string, string];
  install: {
    command: string;
    /** Which systems the command runs on, said under the box. */
    platforms: string;
    other: Link;
  };
  hero: { session: string; window: string };
  /** The heading above the steps. */
  stepsHeading: string;
  steps: ProductStep[];
  handoff: { heading: string; text: string; learn: Link; start: Link };
  recording: Recording;
}
