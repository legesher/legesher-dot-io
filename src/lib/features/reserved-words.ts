// The words on /features/reserved-words (CORE-3092): the first feature page.
// Its plan, its feature numbers and its feature names come from the plan steps
// its catalog entry lists (src/lib/features/index.ts); its localized words
// come from the recording (npm run record:features). This file holds only the
// sentences that are the page's own.
import { LINKS } from '../links';
import type { FeaturePage } from './types';

export const RESERVED_WORDS: FeaturePage = {
  slug: 'reserved-words',
  // The owner's words, 7 Dec 2026: the headline names Python. The breadcrumb still names the feature.
  // Two lines on every screen, broken at the comma.
  headline: ['Python,', 'in your language'],
  availability: 'live',
  live: {
    meta: {
      title: 'Reserved words | Legesher',
      description:
        "Python's keywords, built-in functions and exception names, in your language. See one Python file in English, Hindi, Spanish, Arabic and Amharic, as the Legesher Language Packs localize it on every plan.",
    },
    lead: "Python's keywords, built-in functions and exception names, in your language. Write them, read them and run them.",
    plansText: 'Reserved words come with the Legesher Language Packs. They start on Community and stay with you on every plan.',
    hero: { kind: 'steps', opening: 'english' },
    actions: [
      { label: 'Try It', href: '#try' },
      { label: 'See Plans', href: '#plans' },
    ],
    cta: {
      kind: 'command',
      heading: 'Try it',
      terminal: {
        title: 'In your terminal',
        language: 'hi',
        link: { label: 'Get the Legesher CLI', href: LINKS.cli },
      },
      browser: {
        title: 'In your browser',
        text: 'Write Python in your language in the playground. There is nothing to install.',
        link: { label: 'Open The Playground', href: LINKS.playground },
      },
    },
  },
  languages: ['en', 'hi', 'es', 'ar', 'am'],
  shown: 'hi',
  find: {
    heading: 'Find them in your file',
    lead: 'Point at a feature to find its words in the code. Pick a language to read the same file in it.',
    // class Invoice, down to the end of its last method.
    lines: [3, 14],
    kept: 'Your own names, comments and docstrings stay as you wrote them.',
  },
  compare: {
    heading: 'Before and after',
    lead: 'The same lines of invoice.py in English, Hindi, Spanish, Arabic and Amharic.',
    // The method total, whole.
    lines: [4, 10],
  },
  plans: {
    heading: 'On every plan',
    includedIn: ['community', 'pro', 'team'],
    link: { label: 'Compare plans', href: '/pricing#features' },
  },
};
