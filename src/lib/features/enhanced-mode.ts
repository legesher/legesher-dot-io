// The words on /features/enhanced-mode (CORE-3095): names, comments and
// docstrings on Pro. Its plan, its feature numbers and its feature names come
// from the plan steps its catalog entry lists (src/lib/features/index.ts).
//
// Three things set this page apart from the Reserved words page:
//
// - Its example words are not a recording. What the packs localize still comes
//   from the recording, but the names, the comment and the docstring were
//   written by hand for the example (src/lib/plan-steps-file.mjs), and are
//   read from there. The page says so once, beside the file.
// - It shows English and Hindi only. The example file holds one Spanish word
//   for tax_rate, and it is the organization's own term, so a Spanish view of
//   this page would show a registry term as if the model wrote it. Spanish
//   joins when the example file holds a Spanish word of the model's.
// - It can be drawn in two states, and holds the words of each. It ships
//   'not-released', because Legesher's model is not yet on for customers: the
//   page is drawn from the `notReleased` words alone, with the "Not released
//   yet." mark, Contact Sales as its only action, and no plan steps. One word
//   draws it live: changing `availability` to 'live' draws the page from the
//   `live` words, with the plan steps and an account to create. The feature
//   page guards pin the state it ships in, so the word and the pin change
//   together.
import { LINKS } from '../links';
import type { FeaturePage } from './types';

export const ENHANCED_MODE: FeaturePage = {
  slug: 'enhanced-mode',
  headline: ['Your ideas,', 'in your language'],
  availability: 'not-released',
  live: {
    meta: {
      title: 'Enhanced mode | Legesher',
      description: 'Your identifier names, comments and docstrings, in your language. See one Python file in English and Hindi, as enhanced mode shows it on Pro.',
    },
    lead: "Your identifier names, comments and docstrings, in your language, written by Legesher's model.",
    plansText: 'Enhanced mode starts on Pro and stays with you on Team and Enterprise.',
    byHand: 'The names, the comment and the docstring in this example were written by hand. In the product a model writes them, so its words will differ.',
    hero: { kind: 'steps' },
    actions: [
      { label: 'Create an account', href: LINKS.appSignup },
      { label: 'See Plans', href: '/pricing#plans' },
    ],
    cta: {
      kind: 'account',
      heading: 'Start in your language',
      text: 'Enhanced mode comes with Pro. Create an account to get started.',
      actions: [
        { label: 'Create an account', href: LINKS.appSignup },
        { label: 'See Plans', href: '/pricing#plans' },
      ],
    },
  },
  notReleased: {
    meta: {
      title: 'Enhanced mode | Legesher',
      description: 'Your identifier names, comments and docstrings, in your language. An example in English and Hindi of what enhanced mode will show. Not released yet.',
    },
    lead: 'Your identifier names, comments and docstrings, in your language.',
    plansText: 'Enhanced mode is part of Pro, Team and Enterprise.',
    byHand: 'This is an example of what the feature will show. Its names, comment and docstring were written by hand.',
    hero: { kind: 'file' },
    contact: {
      subject: 'Enhanced mode on Pro',
      heading: 'Ask about enhanced mode',
      text: 'Tell us about your team and the code you want to read in your language. We will get back to you.',
    },
  },
  languages: ['en', 'hi'],
  shown: 'hi',
  find: {
    heading: 'Find them in your file',
    lead: 'Point at a feature to find its words in the code. Pick a language to read the same file in it.',
    // class Invoice, down to the end of its last method.
    lines: [3, 14],
    kept: 'Strings, and the names from the packages you import, stay as you wrote them.',
  },
  compare: {
    heading: 'Before and after',
    lead: 'The same lines of invoice.py in English and Hindi.',
    // The method total, whole.
    lines: [4, 10],
  },
  plans: {
    heading: 'On Pro, Team and Enterprise',
    includedIn: ['pro', 'team'],
    link: { label: 'Compare plans', href: '/pricing#features' },
    // On Community, this row of the feature table covers names and comments in public repositories.
    alsoRow: 'Bring Your Own Model',
  },
};
