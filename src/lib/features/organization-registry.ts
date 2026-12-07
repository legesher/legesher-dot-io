// The words on /features/organization-registry (CORE-3096): your
// organization's own terms, on Team and Enterprise. Its plan, its feature
// number and its feature name come from the plan step its catalog entry lists
// (src/lib/features/index.ts).
//
// The feature is not released, so the page has only `notReleased` words: the
// "Not released yet." mark, one action, Contact Sales, and no claim that a
// customer can use it. It mounts no plan steps: its hero is a picture, one
// entry and the line it sets as two teammates read it
// (src/lib/features/entry-band.ts). The example is the plan steps' own: the
// organization's term for tax_rate, and the names, comment and docstring
// round it, were written by hand in Hindi and Spanish
// (src/lib/plan-steps-file.mjs) and are read from there. The page says so
// once, beside the file.
import type { FeaturePage } from './types';

export const ORGANIZATION_REGISTRY: FeaturePage = {
  slug: 'organization-registry',
  headline: ['Your terms,', 'in your language'],
  availability: 'not-released',
  notReleased: {
    meta: {
      title: 'Organization registry | Legesher',
      description:
        "Your organization's own terms for the names in your code, private to your team. An example in English, Hindi and Spanish of what the organization registry will show. Not released yet.",
    },
    lead: "Your organization's own terms for the names in your code, private to your team.",
    plansText: 'The organization registry is part of Team and Enterprise.',
    byHand: "This is an example of what the feature will show. The organization's term, and the names, comment and docstring round it, were written by hand.",
    hero: { kind: 'view' },
    contact: {
      subject: 'Organization registry for my team',
      heading: 'Ask about the organization registry',
      text: 'Tell us about your team and the terms it uses. We will get back to you.',
    },
  },
  languages: ['en', 'hi', 'es'],
  shown: 'hi',
  find: {
    heading: 'Find it in your file',
    lead: "The organization's term is marked where the file uses it. Pick a language to read the same file in it.",
    // class Invoice, down to the end of its last method.
    lines: [3, 14],
  },
  plans: {
    heading: 'On Team and Enterprise',
    includedIn: ['team'],
    link: { label: 'Compare plans', href: '/pricing#features' },
  },
};
