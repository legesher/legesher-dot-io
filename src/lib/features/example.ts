// The example file of the feature pages, in every recorded language, token by
// token (CORE-3092). The file and its tokens are the plan steps' own
// (src/lib/plan-steps-file.mjs); the words in each language are read out of
// what the published CLI printed (src/lib/features/example.recorded.json).
// A word that is not in the recording cannot reach a page from here.
import type { Category, Syntax } from '../plan-steps';
import { FILE_NAME, LINES } from '../plan-steps-file.mjs';
import { PACK_LANGUAGES, type PackLanguage } from '../pricing';
import { RECORDED_LANGUAGES, localizedSegments } from './example-recording.mjs';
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
export type ExampleToken = { syn: Syntax; cats: readonly Category[]; printed: Readonly<Record<string, string>>; typed: Readonly<Record<string, string>> };
export type ExampleSegment = ExamplePlain | ExampleToken;

export const isExampleToken = (segment: ExampleSegment): segment is ExampleToken => 'cats' in segment;

export type Example = {
  fileName: string;
  /** The languages asked for, the source language first. */
  languages: readonly PackLanguage[];
  lines: readonly (readonly ExampleSegment[])[];
};

type FileSegment = string | { text: string; syn: Syntax } | { en: string; cats: readonly Category[]; syn: Syntax };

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
      return { syn: segment.syn, cats: segment.cats, printed: words(printed), typed: words(typed) };
    }),
  );

  return { fileName: FILE_NAME, languages: codes.map(languageOf), lines };
}
