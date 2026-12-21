// The example file of /features, token by token. The file and its tokens are
// the plan steps' own (src/lib/plan-steps-file.mjs). A word reaches the page
// from one of two places, and from nowhere else:
//
// - What the Legesher Language Packs localize (keywords, built-in functions,
//   exception names, implicit parameters) is read out of what the published
//   CLI printed (src/lib/features/example.recorded.json), and native digits
//   are the digits that recording ran.
// - Your own code (names, comments, docstrings, the organization's term, the
//   names from a package) has no recording: the example's words for it were
//   written by hand, in Hindi and in Spanish in src/lib/plan-steps-file.mjs,
//   and in Arabic and Amharic below (MORE_WORDS). A model writes them in the
//   product, so its words will differ.
import type { Category, Syntax } from '../plan-steps';
import { FILE_NAME, LINES, tokenText } from '../plan-steps-file.mjs';
import { PACK_LANGUAGES, type PackLanguage } from '../pricing';
import { PACK_CATEGORIES, RECORDED_LANGUAGES, localizedSegments } from './example-recording.mjs';
import recorded from './example.recorded.json';

/** The language the file is written in. */
export const SOURCE_LANGUAGE = 'en';

export type RecordedRun = { file: string; command: string; output: string; exit: number };
/**
 * What the recording holds for a language: `legesher translate` of the file; `legesher run` of it with its
 * numbers typed in the script's own digits, where the script has them; and `legesher run` of it with the
 * mistake of the error steps in it, which fails (CORE-3094).
 */
export type RecordedLanguage = { localize: RecordedRun; digits?: RecordedRun; mistake?: RecordedRun };
export type Recording = {
  recorded: {
    cli: string;
    /** Every Legesher package the run used, by name and release: the CLI and the packages it brings. */
    packages: Record<string, string>;
    python: string;
    platform: string;
    date: string;
    script: string;
    standIn: string;
    folder: string;
  };
  /** The file as written, with the same mistake, run by plain Python. */
  english: { mistake: RecordedRun };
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
 * The languages the example's own-code words were written by hand in. Hindi and Spanish are in
 * src/lib/plan-steps-file.mjs; Arabic and Amharic are below.
 */
export const HAND_WRITTEN_LANGUAGES: readonly string[] = ['hi', 'es', 'ar', 'am'];

/**
 * The own-code words in Arabic and Amharic, keyed by the token's English text, so a right-to-left file reads
 * whole. Written by hand as an example of what enhanced mode, the registry and the map write; not yet reviewed
 * by a native speaker. `reg` is the
 * organization's own term, which replaces the model's word once the registry is on (as in Hindi). The sum
 * function is a pack word (المجموع, ድምር), so "total" is a different word in both.
 */
const MORE_WORDS: Readonly<Record<string, { ar: string; am: string; reg?: { ar: string; am: string } }>> = {
  Invoice: { ar: 'فاتورة', am: 'ደረሰኝ' },
  total: { ar: 'الإجمالي', am: 'ጠቅላላ' },
  new: { ar: 'جديدة', am: 'አዲስ' },
  base: { ar: 'الأساس', am: 'መነሻ' },
  prices: { ar: 'الأسعار', am: 'ዋጋዎች' },
  tax_rate: { ar: 'نسبة_الضريبة', am: 'የግብር_መጠን', reg: { ar: 'نسبة_القيمة_المضافة', am: 'የተእታ_መጠን' } },
  rates: { ar: 'المعدلات', am: 'ተመኖች' },
  snapshot_download: { ar: 'تنزيل_نسخة', am: 'ቅጂ_አውርድ' },
  repo_id: { ar: 'معرف_المستودع', am: 'የማከማቻ_መለያ' },
  '"""Return the total with tax."""': { ar: '"""يعيد الإجمالي مع الضريبة."""', am: '"""ጠቅላላውን ከግብር ጋር ይመልሳል።"""' },
  '# add tax to the base amount': { ar: '# أضف الضريبة إلى المبلغ الأساسي', am: '# ግብሩን በመነሻው መጠን ላይ ጨምር' },
};

/**
 * The model's Spanish word for a name the registry sets. plan-steps-file.mjs gives Spanish one word for such a
 * name, the organization's term (the share view on /pricing has the registry on), so before the registry is on
 * the name reads in this word. Written by hand; not yet reviewed by a native speaker.
 */
const SPANISH_MODEL_WORDS: Readonly<Record<string, string>> = {
  tax_rate: 'tasa_impuesto',
};

/** A word of your own code in Arabic or Amharic, by the same rule as tokenText in plan-steps-file.mjs. */
function moreWord(file: FileToken, on: readonly Category[], code: 'ar' | 'am'): string {
  const words = MORE_WORDS[file.en];
  if (!words) throw new Error(`feature example: "${file.en}" has no word in "${code}"`);
  const has = (category: Category) => on.includes(category);
  if (!file.cats.some(has)) return file.en;
  if (file.reg && has('rg')) return words.reg![code];
  return file.cats.some((category) => category !== 'rg' && has(category)) ? words[code] : file.en;
}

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
  if (code === 'ar' || code === 'am') return moreWord(token.file, on, code);
  if (code === 'es' && token.file.reg && !on.includes('rg')) {
    const word = SPANISH_MODEL_WORDS[token.file.en];
    if (!word) throw new Error(`feature example: "${written}" has no model's word in "es"`);
    return word;
  }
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
