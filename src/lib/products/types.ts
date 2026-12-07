// The shape every product page fills in. src/components/product/ProductPage.astro
// lays it out; one content file per product (src/lib/products/cli.ts) holds the
// words, and one recorded-sessions file per product holds what the terminals
// show. A page never types out output that was not recorded from a real run.

/** One command and what it printed, from a recorded run. */
export interface SessionStep {
  command: string;
  output: string;
  exit: number;
}

export interface Session {
  /** What the session shows, read to people who cannot see the terminal. */
  label: string;
  steps: SessionStep[];
}

export interface Recording {
  recorded: { cli: string; python: string; platform: string; date: string; script: string };
  sessions: Record<string, Session>;
}

export interface Link {
  label: string;
  href: string;
}

/** One numbered step of getting started, read top to bottom. */
export interface ProductStep {
  title: string;
  /** One or two sentences; text between backticks is set as code. */
  text: string;
  /** A key of the recording's sessions. */
  session: string;
  /** The window's title. */
  window: string;
  /**
   * 'terminal' (the default) types the session's commands and output out;
   * 'file' shows the output of its one step, a file's contents, as a code
   * window that does not move.
   */
  kind?: 'terminal' | 'file';
}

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
