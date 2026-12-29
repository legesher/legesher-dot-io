// What the home page's editor shows (src/components/CodeEditor.astro): team.py in English and then in one language
// after another, piece by piece, read out of the recording of the published Legesher (home-example.recorded.json).
import type { Syntax } from './plan-steps';
import { FILE_NAME, LANGUAGES, piecesOf, runCommand } from './home-example-file.mjs';
import recorded from './home-example.recorded.json';
import { PACK_LANGUAGES } from './pricing';

export type Piece = { syn: Syntax; text: string };
export type ExampleVersion = {
  code: string;
  /** The language's name in English, and in itself. */
  english: string;
  native: string;
  dir: 'ltr' | 'rtl';
  lines: Piece[][];
};

type Run = { command: string; output: string; exit: number };
/** A version of the file: how the CLI wrote Python's words into it (English has them already), the file, and its run. */
type RecordedVersion = { localize?: Run; file: string; run: Run };
export const RECORDING = recorded as unknown as {
  recorded: { cli: string; packages: Record<string, string>; python: string; date: string };
  versions: Record<string, RecordedVersion>;
};

/** The command under the file, up to the language's code, which ends it. */
export const COMMAND = runCommand('');
export const FILE = FILE_NAME;

/** The versions, in the order they play. */
export const EXAMPLE: readonly ExampleVersion[] = [
  { code: 'en', english: 'English', native: 'English', dir: 'ltr', lines: piecesOf(RECORDING.versions.en!.file, 'en') as Piece[][] },
  ...LANGUAGES.map((code): ExampleVersion => {
    const language = PACK_LANGUAGES.find((entry) => entry.code === code)!;
    return {
      code,
      english: language.english,
      native: language.native,
      dir: language.dir,
      lines: piecesOf(RECORDING.versions[code]!.localize!.output, code) as Piece[][],
    };
  }),
];
