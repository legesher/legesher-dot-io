// The shape every product page fills in. src/components/product/ProductPage.astro
// lays it out; one content file per product (src/lib/products/cli.ts,
// src/lib/products/api.ts) holds the words, and one recording per product holds
// what its windows show: terminal sessions for a tool run in a terminal,
// requests and their replies for the Legesher Bridge API. A page never shows
// output that was not recorded from a real run.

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

/** A JSON value, as a request sends it and a reply holds it. */
export type Json = string | number | boolean | null | Json[] | { [name: string]: Json };

/** One request to the Legesher Bridge API and the reply it got, from a recorded call. */
export interface Exchange {
  /** What the request and its reply show, read to people who cannot see the window. */
  label: string;
  request: { method: string; path: string; body: Record<string, Json> };
  response: { status: number; body: Record<string, Json> };
}

/** The requests a page shows, recorded from the API itself. */
export interface RequestRecording {
  recorded: {
    /** The address the requests were sent to. */
    api: string;
    /** The API service's version and its engine's, as its health route reported them. */
    service: string;
    engine: string;
    /** How many languages the API listed. */
    languages: number;
    date: string;
    script: string;
  };
  exchanges: Record<string, Exchange>;
}

/** How a window sets out one code field: the language it is written in, and the English text its colours line up with. */
export interface CodeField {
  lang: string;
  like: string;
  /** A line to mark as the one a reply points at, counted from 1. */
  marked?: number;
}

/** How a window sets out one recorded request and its reply. */
export interface RequestDrawing {
  /** The request's fields that hold code, by name. Every field of the request is shown. */
  requestCode: Record<string, CodeField>;
  /** The reply's fields the window shows, in order; it says how many it leaves out. */
  show: string[];
  /** The shown reply fields that hold code, by name. */
  responseCode?: Record<string, CodeField>;
  /** The language of each column of a shown list of rows, by field then column. */
  columnLangs?: Record<string, Record<string, string>>;
}

/** A step that shows one recorded request and its reply, in a window that does not move. */
export interface RequestStep extends StepWords {
  kind: 'request';
  /** A key of the recording's exchanges. */
  request: string;
}

interface PageWords {
  /** The address under /products/. */
  slug: string;
  name: string;
  meta: { title: string; description: string };
  /** The headline's two lines; the second is drawn lighter. */
  headline: [string, string];
  install: {
    command: string;
    /** What the copy button is called; "Copy the install command" when left out. */
    copyLabel?: string;
    /** Which systems the command runs on, said under the box. */
    platforms?: string;
    other: Link;
  };
  /** The heading above the steps. Without one, the steps follow the hero directly. */
  stepsHeading?: string;
  /**
   * The closing card: a heading, a line, the way to an account and a link to read on. A page without one passes
   * its closing to the template's "closing" slot: the CLI's page passes the section to sign up that closes
   * /features (src/components/StartInYourLanguage.astro).
   */
  handoff?: Handoff;
}

export interface Handoff {
  heading: string;
  text: string;
  /** A link under the text, on a line of its own. */
  more?: Link;
  learn: Link;
  start: Link;
}

/** A page for a tool run in a terminal: its windows replay recorded sessions. */
export interface TerminalPage extends PageWords {
  /** An install command always says which systems it runs on. */
  install: PageWords['install'] & { platforms: string };
  stepsHeading: string;
  hero: { session: string; window: string };
  /** The session the home page's card for this product shows: one of its own, which the page itself does not show. */
  card: { session: string };
  steps: ProductStep[];
  recording: Recording;
}

/** A page for the Legesher Bridge API: its windows show recorded requests and their replies. */
export interface RequestPage extends PageWords {
  handoff: Handoff;
  hero: { request: string };
  steps: RequestStep[];
  requests: RequestRecording;
  /** How each request's window is set out, by the recording's keys. */
  drawings: Record<string, RequestDrawing>;
}

export type ProductPage = TerminalPage | RequestPage;

export const showsRequests = (product: ProductPage): product is RequestPage => 'requests' in product;
