// The words on /features/legesher-map (CORE-3097), and of its two pictures:
// one entry with the same line as two teammates read it, and the packages you
// import with their names in your language.
//
// The Legesher Map is not released, so the page has only `notReleased` words:
// the "Not released yet." mark, one action, Contact Sales, and no claim that a
// customer can use it. What the feature does is said as what it will do. It
// mounts no plan steps (they keep its two steps, package vocabulary and the
// shared code dictionary, behind switches that are off). Its features are not
// single words of the file, so it has no hover view either: its hero shows the
// first picture, and the second is a section of its own.
//
// This file holds the sentences. The pictures are built in
// src/lib/features/legesher-map-views.ts, where every Hindi and Spanish word
// is read from the example file and none is typed. The page says once, under
// the first picture, that the example was written by hand.
import type { FeaturePage } from './types';

export const LEGESHER_MAP: FeaturePage = {
  slug: 'legesher-map',
  headline: ['One map for', 'your code and', 'your packages'],
  availability: 'not-released',
  notReleased: {
    meta: {
      title: 'Legesher Map | Legesher',
      description:
        'One map for the names in your code and in the packages you import, so each teammate reads the same file in their own language. An example in English, Hindi and Spanish of what the Legesher Map will show. Not released yet.',
    },
    lead: 'The Legesher Map will keep one entry for each name in your code and in the packages you depend on, so each teammate reads the same file in their own language.',
    plansText: 'The Legesher Map is part of Team and Enterprise.',
    byHand: 'This is an example of what the feature will show. Its Hindi and Spanish names, and its words for the package, were written by hand.',
    hero: { kind: 'view' },
    contact: {
      subject: 'Legesher Map for my team',
      heading: 'Ask about the Legesher Map',
      text: 'Tell us about your team, its languages and the packages it depends on. We will get back to you.',
    },
  },
  languages: ['en', 'hi', 'es'],
  shown: 'hi',
  plans: {
    heading: 'On Team and Enterprise',
    includedIn: ['team'],
    link: { label: 'Compare plans', href: '/pricing#features' },
  },
};

/**
 * The words of the page's own pictures, beside the ones every band shares
 * (BAND_WORDS in src/lib/features/entry-band.ts). They describe an example of
 * a feature that is not released, so what the feature does is said as what it
 * will do.
 */
export const MAP_WORDS = {
  vocabulary: {
    label: 'The packages you depend on',
    inPackage: 'In the package',
    // The line of the example that calls the package.
    line: 16,
    note: "The package name will stay as written, and the file on disk will keep the package's own names.",
  },
  packages: {
    heading: 'The packages you import, in your language',
    lead: (packageName: string) => `The Legesher Map will reach past your own code. In this example, the functions and arguments of ${packageName} read in your language too.`,
    before: (file: string, language: string) => `${file} in ${language}, as written. The names from the package are marked.`,
    after: (file: string, language: string) => `${file} in ${language}, as the example shows it. The names from the package are marked.`,
    hover: (line: number) => `On hover, line ${line}`,
    is: 'is',
    hoverNote: 'The original name will always be one hover away.',
    tableNote: 'One entry per package name, the same for every file and every teammate',
    tableCaption: (packageName: string) => `The names from ${packageName} in the example, in each language of the page`,
    written: 'As written',
    points: [
      { title: 'Package names will stay as written', text: (module: string) => `You will still import ${module} by the name its maintainers gave it.` },
      { title: 'The original will be one hover away', text: () => "Every localized name will show the package's own name, so documentation and search still work." },
      { title: 'Your files will run anywhere', text: () => "The file on disk will keep the package's own names. Your language will be the view you read and write in." },
    ],
  },
} as const;
