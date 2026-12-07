// The example file of the feature pages, token by token (CORE-3092). The file
// and its tokens are the plan steps' own (src/lib/plan-steps-file.mjs). A word
// reaches a page from one of two places, and from nowhere else:
//
// - What the Legesher Language Packs localize (keywords, built-in functions,
//   exception names, implicit parameters) is read out of what the published
//   CLI printed (src/lib/features/example.recorded.json), and native digits
//   are the digits that recording ran.
// - Your own code (names, comments, docstrings, the organization's term, the
//   names from a package) has no recording: the example's words for it were
//   written by hand, in Hindi and in Spanish, in src/lib/plan-steps-file.mjs.
//   They are read from that file, never typed again here, and a page that
//   shows them says they were written by hand (CORE-3095).
import { STEPS, type Category, type Syntax } from '../plan-steps';
import { FILE_NAME, LINES, tokenText } from '../plan-steps-file.mjs';
import { PACK_LANGUAGES, type PackLanguage } from '../pricing';
import { PACK_CATEGORIES, RECORDED_LANGUAGES, localizedSegments } from './example-recording.mjs';
import recorded from './example.recorded.json';

/** The language the file is written in. */
export const SOURCE_LANGUAGE = 'en';

export type RecordedRun = { file: string; command: string; output: string; exit: number };
export type RecordedLanguage = { localize: RecordedRun; digits?: RecordedRun };
export type Recording = {
  recorded: { cli: string; python: string; platform: string; date: string; script: string; standIn: string };
  languages: Record<string, RecordedLanguage>;
};

export const RECORDING = recorded as Recording;

/** Text no plan localizes, in a syntax colour. */
export type ExamplePlain = { syn: Syntax; text: string };
/**
 * A word a plan localizes. `printed` is the word as `legesher translate`
 * prints it in each language; `typed` is the same with numbers in the
 * script's own digits, as an author types them. Both hold the source language
 * too, where they are the word as written.
 */
export type ExampleToken = {
  syn: Syntax;
  cats: readonly Category[];
  printed: Readonly<Record<string, string>>;
  typed: Readonly<Record<string, string>>;
  /** The token as src/lib/plan-steps-file.mjs holds it, with its words written by hand. */
  file: FileToken;
};
export type ExampleSegment = ExamplePlain | ExampleToken;

export const isExampleToken = (segment: ExampleSegment): segment is ExampleToken => 'cats' in segment;

export type Example = {
  fileName: string;
  /** The languages asked for, the source language first. */
  languages: readonly PackLanguage[];
  lines: readonly (readonly ExampleSegment[])[];
};

export type FileToken = { en: string; hi: string; es: string; reg?: string; cats: readonly Category[]; syn: Syntax };
type FileSegment = string | { text: string; syn: Syntax } | FileToken;

/**
 * The categories whose words in the example were written by hand: the plan
 * steps say so themselves (a step's `source.kind` is 'written').
 */
export const HAND_WRITTEN: readonly Category[] = STEPS.filter((step) => step.category && step.source.kind === 'written').map((step) => step.category!);

/** The languages the example file holds hand-written words in. There are no others, and none is made up. */
export const HAND_WRITTEN_LANGUAGES: readonly string[] = ['hi', 'es'];

/**
 * How a word of the file reads in a language, once the categories in `on` are
 * localized. A word of the packs comes from the recording; a number is typed
 * in the script's own digits where the recording ran them; a word of your own
 * code comes from the example file, in the two languages it was written in.
 */
export function shownWord(token: ExampleToken, code: string, on: readonly Category[]): string {
  const written = token.printed[SOURCE_LANGUAGE];
  if (code === SOURCE_LANGUAGE) return written;
  const localized = token.cats.filter((category) => on.includes(category));
  if (!localized.length) return written;
  if (localized.some((category) => (PACK_CATEGORIES as readonly string[]).includes(category))) return token.printed[code];
  if (localized.includes('dg')) return token.typed[code];
  if (!HAND_WRITTEN_LANGUAGES.includes(code)) throw new Error(`feature example: "${written}" has no word in "${code}"; the example's own-code words exist in ${HAND_WRITTEN_LANGUAGES.join(' and ')} only`);
  return tokenText(token.file, { on: [...on], view: code }) as string;
}

const languageOf = (code: string) => {
  const language = PACK_LANGUAGES.find((entry) => entry.code === code);
  if (!language) throw new Error(`feature example: no Legesher Language Pack for "${code}"`);
  return language;
};

/** What the CLI printed for the file in a language: the localized file, with its last line break. */
export const printedFile = (code: string) => {
  const language = RECORDING.languages[code];
  if (!language || !(RECORDED_LANGUAGES as readonly string[]).includes(code)) throw new Error(`feature example: "${code}" is not recorded; add it to RECORDED_LANGUAGES and run npm run record:features`);
  return `${language.localize.output}\n`;
};

/** The file in the languages asked for. Throws for a language the recording does not hold. */
export function buildExample(codes: readonly string[]): Example {
  if (codes[0] !== SOURCE_LANGUAGE) throw new Error(`feature example: the first language is the one the file is written in, "${SOURCE_LANGUAGE}"`);
  const others = codes.slice(1);
  const printed = new Map(others.map((code) => [code, localizedSegments(printedFile(code), code) as string[][]]));
  const typed = new Map(others.map((code) => [code, localizedSegments(printedFile(code), code, { digits: true }) as string[][]]));

  const lines = (LINES as readonly (readonly FileSegment[])[]).map((line, at) =>
    line.map((segment, i): ExampleSegment => {
      if (typeof segment === 'string') return { syn: 'plain', text: segment };
      if (!('cats' in segment)) return { syn: segment.syn, text: segment.text };
      const words = (from: Map<string, string[][]>) => Object.fromEntries([[SOURCE_LANGUAGE, segment.en], ...others.map((code) => [code, from.get(code)![at][i]])]);
      return { syn: segment.syn, cats: segment.cats, printed: words(printed), typed: words(typed), file: segment };
    }),
  );

  return { fileName: FILE_NAME, languages: codes.map(languageOf), lines };
}
