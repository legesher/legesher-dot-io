// The two pictures of /features/legesher-map (CORE-3097), built for
// src/components/feature/MapEntries.astro and MapPackages.astro.
//
// Every Hindi and Spanish word here is the example file's own
// (src/lib/plan-steps-file.mjs), where it was written by hand, read through
// src/lib/features/example.ts and never typed; what the packs localize comes
// from the recording. The package's names come from that file's PACKAGE and
// its package tokens. The band for your own code is the one the Organization
// registry page shows, built by the same function
// (src/lib/features/entry-band.ts); the band for a package is built here on
// the same source. The sentences are in src/lib/features/legesher-map.ts.
import { PACKAGE } from '../plan-steps-file.mjs';
import type { PackLanguage } from '../pricing';
import { BAND_WORDS, bandSource, buildDictionaryBand, type Band, type BandTerm } from './entry-band';
import { SOURCE_LANGUAGE, isExampleToken, shownWord, type ExampleSegment, type ExampleToken } from './example';
import { LEGESHER_MAP, MAP_WORDS } from './legesher-map';
import type { CodeSegment, FeatureModel } from './model';
import type { FeaturePage } from './types';

export type MapViews = {
  model: FeatureModel;
  fileName: string;
  /** The language the reader of the page reads in, and the one a teammate reads in. */
  reader: PackLanguage;
  teammate: PackLanguage;
  /** The hero's two bands: a name of your own code, and the names of a package. */
  bands: readonly [Band, Band];
  vocabulary: {
    /** The feature the table shows: its number, and its row of the feature table. */
    feature: { n: number; title: string };
    /** The package: the name its makers gave it, and the name you import it by. */
    packageName: string;
    module: string;
    /** One row per name of the package in the file: as it is in the package, as written, and in each other language. */
    rows: readonly { inPackage: string; written: string; terms: readonly BandTerm[] }[];
  };
  packages: {
    before: { language: PackLanguage; lines: readonly (readonly CodeSegment[])[] };
    after: { language: PackLanguage; lines: readonly (readonly CodeSegment[])[] };
    /** What hovering a package name will show: the localized name, and the package's own. */
    hover: { line: number; localized: string; original: string };
  };
};

const isPackageName = (segment: ExampleSegment): segment is ExampleToken => isExampleToken(segment) && segment.cats.includes('pk');

export function buildMapViews(page: FeaturePage = LEGESHER_MAP): MapViews {
  const source = bandSource(page);
  const { model, example, reader, teammate } = source;
  const words = MAP_WORDS.vocabulary;

  // The package's names in the file, each once: a function by its place in the module, an argument by the function that takes it.
  const callLine = example.lines[words.line - 1];
  if (!callLine.some(isPackageName)) throw new Error(`legesher map: line ${words.line} of the example calls no name of the package`);
  const names = [...new Map(example.lines.flat().filter(isPackageName).map((token) => [token.printed[SOURCE_LANGUAGE], token])).values()];
  const called = callLine.filter(isPackageName).find((token) => token.syn === 'fn');
  const rows = names.map((token) => {
    const written = token.printed[SOURCE_LANGUAGE];
    const inPackage = token.syn === 'param' && called ? `${called.printed[SOURCE_LANGUAGE]}(${written}=)` : `${PACKAGE.module}.${written}`;
    return { inPackage, written, terms: source.termsOf(token) };
  });
  const hovered = called ?? names[0];

  // The band for a package: its names, each under the name the package gave it, and the line that calls it.
  const feature = source.feature('package-vocabulary');
  const readers = source.readersOf(words.line, isPackageName);
  const vocabulary: Band = {
    key: 'vocabulary',
    label: words.label,
    feature,
    entry: {
      label: PACKAGE.name.replace(/^the /, ''),
      name: PACKAGE.module,
      groups: rows.map((row) => ({ heading: words.inPackage, written: row.written, terms: row.terms })),
      note: words.note,
    },
    readers,
    caption: BAND_WORDS.caption(`${words.label}, ${feature.title}`, example.fileName, words.line, readers.map((entry) => entry.language.english)),
  };

  const whole = (code: string) => example.lines.map((_, at) => source.lineIn(at + 1, code, isPackageName));

  return {
    model,
    fileName: example.fileName,
    reader,
    teammate,
    bands: [buildDictionaryBand(page, 'shared-code-dictionary'), vocabulary],
    vocabulary: { feature, packageName: PACKAGE.name, module: PACKAGE.module, rows },
    packages: {
      before: { language: example.languages[0], lines: whole(SOURCE_LANGUAGE) },
      after: { language: reader, lines: whole(reader.code) },
      hover: { line: words.line, localized: shownWord(hovered, reader.code, model.on), original: `${PACKAGE.module}.${hovered.printed[SOURCE_LANGUAGE]}` },
    },
  };
}
