// One entry and the line it sets, as two teammates read it (CORE-3096): the
// picture in the hero of a page that plays nothing. The Organization registry
// page shows one band, for the name its example organization has a term of
// its own for; the Legesher Map page shows the same band and a second, for
// the names of a package. Both are built here, from the example file alone:
// every Hindi and Spanish word is read through src/lib/features/example.ts
// and none is typed.
import type { PackLanguage } from '../pricing';
import { SOURCE_LANGUAGE, buildExample, isExampleToken, shownWord, type ExampleToken } from './example';
import { buildFeaturePage, type CodeSegment } from './model';
import type { FeaturePage } from './types';

/** The words of a band. They describe an example of a feature that is not released. */
export const BAND_WORDS = {
  you: 'You',
  teammate: 'Your teammate',
  line: (file: string, language: string, line: number) => `${file}, ${language}, line ${line}`,
  /** What a screen reader hears before a band: an entry, and the line it sets in two languages. */
  caption: (what: string, file: string, line: number, languages: readonly string[]) => `${what}: one entry, and line ${line} of ${file} as it reads in ${languages.join(' and in ')}.`,
  dictionary: {
    label: 'Your own code',
    entry: 'One entry, written once',
    // The name the example's organization has a term of its own for, and the line that uses it.
    name: 'tax_rate',
    line: 10,
    note: 'In this example the organization registry sets the term: GST, in place of a generic tax rate.',
  },
} as const;

export type BandTerm = { language: PackLanguage; term: string };
export type BandReader = { language: PackLanguage; who: string; line: number; segments: readonly CodeSegment[] };
export type Band = {
  key: string;
  /** What the band is about, and the feature it shows: its number and its row of the feature table. */
  label: string;
  feature: { n: number; title: string };
  /** The entry: a small label, the name as written, its word in each other language (in groups, each under the name it stands for), and a note. */
  entry: { label: string; name: string; groups: readonly { heading?: string; written?: string; terms: readonly BandTerm[] }[]; note: string };
  readers: readonly BandReader[];
  caption: string;
};

/** What every band of a page is built from: the page's model, its example, and who reads it. */
export function bandSource(page: FeaturePage) {
  const model = buildFeaturePage(page);
  const example = buildExample(page.languages);
  const [, ...others] = example.languages;
  const reader = model.shown;
  const teammate = others.find((language) => language.code !== reader.code);
  if (!teammate) throw new Error(`entry band: "${page.slug}" needs a second language for the teammate`);

  /** A line of the file in a language, with the words `about` picks marked. */
  const lineIn = (at: number, code: string, about: (segment: ExampleToken) => boolean): CodeSegment[] =>
    example.lines[at - 1].map((segment) => {
      if (!isExampleToken(segment)) return { syn: segment.syn, text: segment.text, word: false, marked: false };
      const text = shownWord(segment, code, model.on);
      return { syn: segment.syn, text, word: text !== segment.printed[SOURCE_LANGUAGE], marked: about(segment) };
    });
  /** A line on its own starts at the margin: the spaces that indent it in the file are left off. */
  const alone = (segments: CodeSegment[]) => segments.map((segment, at) => (at === 0 ? { ...segment, text: segment.text.trimStart() } : segment)).filter((segment) => segment.text !== '');
  const readersOf = (line: number, about: (segment: ExampleToken) => boolean): BandReader[] => [
    { language: reader, who: BAND_WORDS.you, line, segments: alone(lineIn(line, reader.code, about)) },
    { language: teammate, who: BAND_WORDS.teammate, line, segments: alone(lineIn(line, teammate.code, about)) },
  ];
  const termsOf = (token: ExampleToken): BandTerm[] => others.map((language) => ({ language, term: shownWord(token, language.code, model.on) }));
  const feature = (id: string) => {
    const found = model.features.find((candidate) => candidate.id === id);
    if (!found) throw new Error(`entry band: "${id}" is not a step of "${page.slug}"`);
    return { n: found.n, title: found.title };
  };
  return { model, example, reader, teammate, lineIn, readersOf, termsOf, feature };
}

/** The band for a name of your own code: the example's `tax_rate`, the term its organization set, and the line that uses it. */
export function buildDictionaryBand(page: FeaturePage, featureId: string): Band {
  const source = bandSource(page);
  const words = BAND_WORDS.dictionary;
  const isEntry = (segment: ExampleToken) => segment.printed[SOURCE_LANGUAGE] === words.name;
  const entry = source.example.lines[words.line - 1].filter(isExampleToken).find(isEntry);
  if (!entry) throw new Error(`entry band: line ${words.line} of the example does not use "${words.name}"`);
  // The note says the organization registry sets the term, so the page's views must show the registry's word.
  if (!source.model.on.includes('rg')) throw new Error(`entry band: "${page.slug}" does not show the organization registry's terms`);
  const feature = source.feature(featureId);
  const readers = source.readersOf(words.line, isEntry);
  return {
    key: 'dictionary',
    label: words.label,
    feature,
    entry: { label: words.entry, name: entry.printed[SOURCE_LANGUAGE], groups: [{ terms: source.termsOf(entry) }], note: words.note },
    readers,
    caption: BAND_WORDS.caption(`${words.label}, ${feature.title}`, source.example.fileName, words.line, readers.map((reader) => reader.language.english)),
  };
}
