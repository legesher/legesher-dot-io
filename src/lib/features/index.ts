// The feature pages (CORE-3092): the catalog of feature groups, the registry
// of pages that exist, and the words every feature page shares.
//
// A group is in the catalog whether or not its page is built, so a page can
// name the others. A name becomes a link only when the group's page is in
// FEATURE_PAGES: nothing on the site points at a page that does not exist.
// A new feature page adds its content file to FEATURE_PAGES, and the guards in
// src/lib/features.test.ts then check it like the others.
import { LINKS } from '../links';
import { COMPARE, PLANS } from '../pricing';
import { ENHANCED_MODE } from './enhanced-mode';
import { LEGESHER_MAP } from './legesher-map';
import { ORGANIZATION_REGISTRY } from './organization-registry';
import { RESERVED_WORDS } from './reserved-words';
import type { FeatureEntry, FeaturePage, Link } from './types';

/** A row's short description in the feature table, so a card says what the table says. */
const detail = (feature: string) => {
  const row = COMPARE.groups.flatMap((group) => group.rows).find((entry) => entry.feature === feature);
  if (!row) throw new Error(`feature catalog: no row named "${feature}" in COMPARE`);
  return row.detail;
};

/**
 * Every feature group, in the order of the plan steps. Together the groups
 * cover each numbered step once (features.test.ts).
 */
export const FEATURE_CATALOG: readonly FeatureEntry[] = [
  {
    slug: 'reserved-words',
    name: 'Reserved words',
    steps: ['keywords', 'built-in-functions', 'exception-names', 'implicit-parameters'],
    text: "Python's keywords, built-in functions and exception names, in your language.",
  },
  { slug: 'native-digits', name: 'Native digits', steps: ['native-digits'], text: detail('Native digits') },
  { slug: 'error-messages', name: 'Error messages', steps: ['error-messages'], text: detail('Error messages') },
  {
    slug: 'enhanced-mode',
    name: 'Enhanced mode',
    steps: ['identifier-names', 'comments', 'docstrings'],
    text: 'Your identifier names, comments and docstrings.',
  },
  { slug: 'organization-registry', name: 'Organization registry', steps: ['organization-registry'], text: detail('Organization registry configuration') },
  { slug: 'legesher-map', name: 'Legesher Map', steps: ['package-vocabulary', 'shared-code-dictionary'], text: detail('Shared code dictionary') },
];

/** Every feature page that exists, by address under /features/. */
export const FEATURE_PAGES: readonly FeaturePage[] = [RESERVED_WORDS, ENHANCED_MODE, ORGANIZATION_REGISTRY, LEGESHER_MAP];

/**
 * The one action of a page that is not released: a mail to sales whose subject
 * names the feature. The label is the pricing page's own, and the address is
 * built as that page builds its Team button (its helper is not exported), so
 * the two read alike; features.test.ts holds them together.
 */
export const contactSales = (subject: string): Link => ({
  label: PLANS.find((plan) => plan.id === 'team')!.cta.label,
  href: `${LINKS.email}?subject=${encodeURIComponent(subject)}`,
});

/**
 * The overview of every feature. It does not exist yet, so it has no address:
 * the breadcrumb names it in plain text and no "See every feature" link is
 * drawn. Give it an `href` on the day the page is built.
 */
export const OVERVIEW: { name: string; more: string; href?: string } = { name: 'Features', more: 'See every feature' };

/** The words every feature page shares. */
export const WORDS = {
  breadcrumb: 'Breadcrumb',
  switchLabel: 'Show the file in',
  onThisPage: 'On this page',
  alsoIn: (plan: string) => `Also in ${plan}`,
  before: 'Before',
  after: (language: string) => `After, in ${language}`,
  included: 'Included',
  notIncluded: 'Not included',
  /** The mark of a feature that is not released, beside the plan in the hero and again in the last section. */
  notReleased: 'Not released yet.',
  /** A plan a feature belongs to, said without a check mark: nothing here reads as "you can use this". */
  partOf: (plan: string) => `Part of ${plan}`,
  more: 'More in your language',
  /**
   * What a screen reader hears before the file of the hover view. Native
   * digits are typed by the file's author, never written by a plan, so the
   * caption says so where a language of the page shows them. On a page that
   * is not released, the plan does not localize anything yet: the file is an
   * example of what it will.
   */
  findCaption: (file: string, plan: string, typedDigits: boolean, released: boolean) =>
    `${file}, ${released ? `with the words ${plan} localizes marked` : `an example with the words ${plan} will localize marked`}.${typedDigits ? " Its numbers are typed in the script's own digits, where the script has them." : ''} The list after it names the words each feature ${released ? 'localizes' : 'will localize'}.`,
  /** What a screen reader hears before the file in the hero of a page that is not released. */
  fileCaption: (file: string, language: string, plan: string) => `${file} in ${language}, an example with the words ${plan} will localize marked.`,
  /** What a screen reader hears before the terminal. */
  terminalCaption: (command: string, file: string, language: string) => `The command ${command}, and what it prints: ${file} in ${language}.`,
} as const;
