// Every plan fact on /pricing, in one place (CORE-2098). The page renders
// from this file and holds no price, plan name or plan promise of its own.
//
// Each figure here comes from the pricing source of truth and must match
// the plan the account app sells. When a price or a plan changes, the source
// of truth changes first, then the hosted service's plan table, then this
// file; pricing.test.ts pins the figures this file may show, so a new one
// needs a deliberate edit there too.
//
// What the page does not show, and why:
// - No discount besides the annual rate and the founding offer, and no
//   discount code. The annual rate is $20 a month against $25 monthly
//   (30 Nov 2026; in the Pricing SoT since 1 Dec). The founding
//   offer and its $71.68 are public (27 Nov 2026), and it is the only
//   discount besides the annual rate (4 Dec 2026). No discount code is
//   ever published. The claim page in the account app is the only way to
//   the offer.
// - No figure for Team or Enterprise: both are quoted through a
//   conversation.
// - No feature a Community or Pro customer cannot use today. Those
//   columns of COMPARE are live features only. The map is not released,
//   so the page launches without it on Pro (1 Dec 2026); it joins
//   Pro when it ships. Team and Enterprise is sold
//   through a conversation: its column checks what Team includes, and the
//   page does not say Team is not open (30 Nov 2026).
import { LINKS } from './links';
import packSamples from './pack-samples.json';

/** A price as a visitor reads it: the amount and what it is per. */
export type Price = { amount: string; per?: string } | { label: string };

export type Plan = {
  id: 'free' | 'individual' | 'team';
  /** The plan's name, as the app and the Terms of Service name it. */
  name: string;
  price: Price;
  /**
   * How the price is billed: the annual total the price is a month of (not
   * shown on the card; the tests check it against the monthly price), and the
   * higher rate for paying month by month, which the billing switch shows.
   */
  annual?: { amount: string; per: string };
  monthly?: { amount: string; per: string };
  /** How the visitor will use the plan, in one sentence. */
  forWhom: string;
  /** Small text under the price: what else to know before choosing the plan. */
  qualifier?: string;
  /** How a plan without a figure is billed, in small print under the price (2 Dec 2026). */
  billed?: string;
  /** The first line of the list: "Key Features" on Community (2 Dec 2026), "Everything in X, plus" on the others (30 Nov 2026). */
  listHeading?: string;
  /** What the plan includes: shipped features in the present tense, and Pro's early access (2 Dec 2026). */
  includes: readonly string[];
  /** A word at the start of a list item shown in bold, keyed by the item (30 Nov 2026). */
  strong?: Readonly<Record<string, string>>;
  /** A short grey line under a list item, keyed by the item (30 Nov 2026). */
  notes?: Readonly<Record<string, string>>;
  /** What Team adds, listed with an open marker apart from what a self-serve plan includes. */
  adds?: readonly string[];
  cta: { label: string; href: string };
  /** The card the page draws attention to. */
  featured?: boolean;
};

/**
 * Bridge API requests per minute on each plan (30 Nov 2026: the
 * cards state the numbers). They are the runtime values in the hosted plan
 * table; Team and Enterprise can be set higher by agreement.
 */
export const REQUESTS_PER_MINUTE = { free: 60, individual: 300, team: 1000 } as const;

/**
 * What Team will add. The Team card and the feature table both read this list.
 * Card lines are a formal feature list, not sentences (30 Nov 2026).
 */
export const TEAM_ADDS: readonly string[] = [
  // 2 Dec 2026: Team's lines, as decided. The map is Team's
  // (Pro launches without it, 1 Dec 2026). Review in your language
  // left the list: it is an add-on to any plan, not built yet (CORE-3003).
  // 2 Dec 2026: named as the table names it.
  'Shared code dictionary (Legesher Map)',
  // 2 Dec 2026: the Legesher Bridge API second, "Custom usage" in
  // bold, as Community's "Limited usage" and Pro's "Increased usage", and
  // "of the" like theirs.
  'Custom usage of the Legesher Bridge API',
  'Organization registry configuration',
  'Priority support',
  // 2 Dec 2026: the card and the table both say Personalized
  // onboarding and Organization registry configuration.
  'Personalized onboarding',
];


const mailto = (subject: string) => `${LINKS.email}?subject=${encodeURIComponent(subject)}`;

/** The parts of the Legesher tech layer, the note under its line (2 Dec 2026). */
export const TECH_LAYER_PARTS = 'CLI, IDE extension, and MCP server';

/**
 * The button on Community and Pro: "Get Started", the header's words, to the
 * account app's sign-up page. The plan is chosen in the app after sign-up.
 * Team and Enterprise is priced per organization, so its button is Contact
 * Sales.
 */
export const GET_STARTED = { label: 'Get Started', href: LINKS.appSignup } as const;

/**
 * The button at the foot of /features: the home hero's "Start Building in
 * Your Language", to the account app's sign-up page.
 */
export const START_BUILDING = { label: 'Start Building in Your Language', href: LINKS.appSignup } as const;

export const PLANS: readonly Plan[] = [
  {
    id: 'free',
    // 30 Nov 2026: the first plan is named Community, at $0 for now
    // (pay what you want was tried and set aside). The Pricing SoT has said
    // Community since 1 Dec; the app and the hosted service follow (CORE-3000)
    // before this page merges.
    name: 'Community',
    // 30 Nov 2026: "$0 /month", like Pro's price.
    price: { amount: '$0', per: '/month' },
    // 3 Dec 2026: the line under each plan name, in the decided words.
    forWhom: 'Perfect for a glimpse of technology in your language',
    // 2 Dec 2026: a heading like the paid cards', so the rows align.
    listHeading: 'Key Features',
    // No small print under the price (30 Nov 2026): the free-forever
    // line is gone from the card; the open source section says it.
    // A formal feature list (30 Nov 2026); the table below has the detail.
    includes: [
      // 2 Dec 2026: where the plan works comes first, as decided,
      // and the Legesher Bridge API second.
      'Available for Public Repositories',
      // 30 Nov 2026: "limited" and "increased" usage; the requests
      // per minute are in the table only.
      'Limited usage of the Legesher Bridge API',
      // 2 Dec 2026: the standard mode as its own line, like Pro's
      // enhanced mode, with what it does as its note; the line reads
      // "Standard mode" alone, in bold.
      'Standard mode',
      // 2 Dec 2026: the tools are one line, the Legesher tech
      // layer, with its three parts as the note. The Language Packs are no
      // line of their own; Standard mode's note names them. The IDE extension
      // keeps its general name: no other editor is named until it is tested
      // there (CORE-3005).
      'Legesher tech layer',
    ],
    strong: { 'Limited usage of the Legesher Bridge API': 'Limited usage', 'Standard mode': 'Standard mode' },
    // 2 Dec 2026: "language packs integration for Python", with the
    // product's name as the page writes it.
    notes: {
      'Standard mode': 'Legesher Language Packs integration for Python',
      'Legesher tech layer': TECH_LAYER_PARTS,
    },
    cta: GET_STARTED,
  },
  {
    id: 'individual',
    // 30 Nov 2026: the plan is named Pro (the Pricing SoT since
    // 1 Dec). The ids here are this page's own keys; the hosted tier ids move
    // to community and pro under CORE-3000, and the app and the hosted
    // service say Pro before this page merges.
    name: 'Pro',
    // 30 Nov 2026: $20 a month billed annually ($240 a year), or $25
    // billed monthly (the Pricing SoT since 1 Dec). The page does not merge
    // until the checkout and the hosted plan table charge $25 (CORE-2983, CORE-2984).
    price: { amount: '$20', per: '/month' },
    annual: { amount: '$240', per: 'a year' },
    monthly: { amount: '$25', per: '/month' },
    // 3 Dec 2026: the decided words. Never "fully localized": library
    // names, strings and most error messages still stay as written.
    forWhom: 'Best for builders to create in your language',
    listHeading: 'Everything in Community, plus',
    // The app's billing page lists the same points, so the two agree; the
    // app follows this wording (30 Nov 2026; CORE-2985).
    // 2 Dec 2026: where it works first, the Legesher Bridge API second, and
    // early access to advanced features added. "Enhanced mode" may be renamed.
    includes: [
      'Available for Private Repositories',
      'Increased usage of the Legesher Bridge API',
      // 2 Dec 2026: the Bridge API's two modes by name, standard
      // on Community and enhanced on Pro, in place of a new name.
      'Enhanced mode',
      'Early access to advanced Legesher features',
    ],
    // 2 Dec 2026: "Enhanced mode" in bold, and her note.
    strong: { 'Increased usage of the Legesher Bridge API': 'Increased usage', 'Enhanced mode': 'Enhanced mode' },
    notes: { 'Enhanced mode': 'Names, comments, and docstrings in your language' },
    cta: GET_STARTED,
    featured: true,
  },
  {
    id: 'team',
    name: 'Team and Enterprise',
    price: { label: 'Custom' },
    // 2 Dec 2026: "billed annually" in small print under Custom.
    billed: 'billed annually',
    // 3 Dec 2026.
    forWhom: 'Perfect for teams to scale local solutions to make global impact',
    listHeading: 'Everything in Pro, plus',
    includes: [],
    adds: TEAM_ADDS,
    strong: { 'Custom usage of the Legesher Bridge API': 'Custom usage' },
    cta: { label: 'Contact Sales', href: mailto('Legesher for my team') },
  },
];

/**
 * The Founding Member offer: a title and $71.68 off the first year, for the
 * first hundred paid customers on the annual Pro plan, whatever languages
 * they speak or use (4 Dec 2026; until then, a hundred in each language).
 * The number comes from 7,168, a count of the world's living languages. The
 * claim page in the account app opens the checkout with the discount applied;
 * its code is never published. The page shows the offer as a banner on the
 * Pro card (30 Nov 2026), and the questions explain it.
 */
export const FOUNDING = {
  // 30 Nov 2026: the title is Founding Member (it was Founding
  // Developer); the Pricing SoT and the app's claim page follow.
  title: 'Founding Member',
  discount: '$71.68',
  listPrice: '$240',
  rate: '$168.32',
  seats: 100,
  /** What a screen reader hears for the patch on the Pro card. */
  banner: '$71.68 off your first year on the annual plan, for Founding Members',
  /** The patch is a button that pauses its turning ring (2 Dec 2026). */
  pause: 'Pause the turning badge',
  /**
   * The embroidered-style patch on the Pro card (30 Nov 2026,
   * a placeholder): the title wrapped twice around the band, and "$71.68 off
   * your first year" in the middle.
   */
  patch: { ring: 'FOUNDING MEMBER', centre: ['$71.68', 'OFF YOUR', 'FIRST YEAR'] },
} as const;

/** The line under the plans. Legesher is the seller. */
export const PRICE_TERMS = 'Prices are in US dollars and exclude tax.';

/**
 * The billing switch above the plans (30 Nov 2026).
 * Annual is chosen when the page opens. The saving is what the annual price
 * saves on twelve monthly payments; pricing.test.ts checks the figure.
 */
export const BILLING = {
  options: [
    { id: 'monthly', label: 'Monthly' },
    { id: 'annual', label: 'Annual' },
  ],
  initial: 'annual',
  save: { lead: 'Save 20%', rest: 'with annual billing' },
  /** The small print under Pro's price, one per choice (30 Nov 2026). */
  // 30 Nov 2026: "when billed annually" in small print.
  terms: { annual: 'when billed annually', monthly: 'when billed monthly' },
} as const;

/**
 * The line beside the speech bubbles under the plans, in the decided words and
 * lines (3 Dec 2026, the Canva design's page 5). "Lost in translation" is the
 * idiom, and the one place the page says "translation": the product is
 * described as localization.
 */
export const LEAD_IN_LINES: readonly string[] = ['Your next innovation', 'shouldn\u2019t get', 'lost in translation.'];
export const LEAD_IN = LEAD_IN_LINES.join(' ');

/**
 * The link under the plan steps on to /features, where each plan's features
 * play on the same file, in the decided words (22 Dec 2026).
 */
export const SEE_FEATURES = { href: '/features', label: 'Explore the features in your language' } as const;

/**
 * The page's subtitle, under the headline, in the decided words (3 Dec 2026).
 * It replaces the 2 Dec subtitle.
 */
export const INVITATION =
  "Whether you're a global enterprise, professional developer or just getting started, have your voice shape the digital future.";

// 2 Dec 2026: the custom work section ("Hire our team of experts")
// is off the first version of the page; it needs more work. Its copy is in
// this file's history.

/**
 * How many natural languages have a Legesher Language Pack, English
 * included: the generated pack samples hold one entry per shipped pack, so
 * the count follows the packs, never a number typed here.
 */
export const NATURAL_LANGUAGE_COUNT = packSamples.samples.length;

/** A language with a Legesher Language Pack, by its English and native names. */
export type PackLanguage = { code: string; english: string; native: string; dir: 'ltr' | 'rtl' };

/** Every language with a Legesher Language Pack, from the generated pack samples. */
export const PACK_LANGUAGES: readonly PackLanguage[] = packSamples.samples
  .map((sample): PackLanguage => ({
    code: sample.code,
    english: sample.english,
    native: sample.name,
    dir: sample.dir === 'rtl' ? 'rtl' : 'ltr',
  }))
  // Alphabetical by English name, so a visitor can find theirs.
  .sort((a, b) => a.english.localeCompare(b.english, 'en'));

/** The docs page with each language's pack: its native name, direction and status. */
export const SUPPORTED_LANGUAGES_DOC = `${LINKS.docs}reference/supported-languages/`;

/** The public repository where the Legesher Language Packs are reviewed and grown. */
export const IN_YOUR_LANGUAGE_REPO = 'https://github.com/legesher/in-your-language';

export type FaqItem = {
  question: string;
  answer: string;
  /** A link; when inline, its label is a phrase of the answer and links there. */
  link?: { label: string; href: string; inline?: boolean };
  /** The languages listed under the answer. */
  languages?: readonly PackLanguage[];
};

/**
 * The FAQ, in the decided words (2 Dec 2026), with grammar and the page's
 * product names applied: what Legesher covers first, then the plan
 * questions, with answers that link to the page that settles them.
 */
export const FAQ: readonly FaqItem[] = [
  {
    // The packs ship 3.10.yml to 3.14.yml, and the legesher package needs
    // Python 3.10 or later. 3.15 joins the range when the packs carry a 3.15
    // file (CORE-2833; 18 Nov 2026: the range moves only then).
    question: 'What programming languages do you support?',
    answer: 'We currently support Python (versions 3.10 to 3.14). Let us know what programming language we should add next.',
    link: { label: 'Email hello@legesher.com', href: LINKS.email },
  },
  {
    question: 'How many natural languages do you support?',
    answer: `We currently support ${NATURAL_LANGUAGE_COUNT} different languages, listed below. You can see the breakdown of each one at Supported languages.`,
    link: { label: 'Supported languages', href: SUPPORTED_LANGUAGES_DOC, inline: true },
    languages: PACK_LANGUAGES,
  },
  {
    // Every account records the languages its owner chooses, any ISO 639-1
    // language, supported or not (the account app's language picker).
    question: "Legesher doesn't support my language yet. What do I do?",
    answer:
      'You can help others wanting to create in your language by offering words for your language in our Legesher Language Packs. Be sure to select that language in your own Legesher account. Inviting your friends, family and community to join Legesher also helps us know which languages to support.',
    link: { label: 'Legesher Language Packs', href: IN_YOUR_LANGUAGE_REPO, inline: true },
  },
  {
    question: 'Do I need a paid plan for a private repository?',
    // 2 Dec 2026, with the reviewer's correction: the packs and the
    // tech layer are free in any repository (Apache-2.0; Pricing SoT 2.7).
    answer:
      "Yes, for your own code and Legesher's hosted features: those need a paid plan (Pro, Team or Enterprise) in a private repository. The Legesher Language Packs and tech layer work in any repository. You can use the Community plan for personal use projects in public repositories.",
  },
  {
    question: 'What is a Founding Member?',
    answer:
      // 4 Dec 2026: one hundred seats in all, whatever languages the person
      // speaks or uses, and only on the annual plan (Pricing SoT 2.13).
      "We'd like to celebrate the first 100 people to buy Legesher Pro annually. There are 7,168 living languages in the world, so we thought it fitting to give $71.68 off your first-year annual subscription. Claim your seat by taking the annual Pro plan.",
  },
  {
    question: 'What happens if I cancel?',
    answer:
      'If you cancel your Pro subscription, your account will be moved to the Community plan at the end of the period that you paid for. To avoid an unwanted charge, cancel at least a day before your renewal date.',
    link: { label: 'Subscriptions and cancellation', href: '/terms#payments' },
  },
  {
    question: 'How do I pay?',
    answer: `Subscriptions are processed through your Legesher account, in the "Billing" section. ${PRICE_TERMS}`,
    link: { label: 'Payments', href: '/terms#payments' },
  },
];

/**
 * A cell in the feature table: included, not included, or a short qualifier.
 * Its note may link to the page that says more (3 Dec 2026).
 */
export type Cell = boolean | string | { value: boolean | string; note: string; noteHref?: string };

/**
 * Where Community's "Personal use only" note points: Terms Section 3, which
 * says use through the Community plan is personal and non-commercial (3 Dec 2026).
 */
export const PERSONAL_USE_TERMS = '/terms#use-of-our-services';

/** A feature row: its name, what it means (shown on hover and focus), and one cell per column. */
export type CompareRow = { feature: string; detail: string; cells: readonly Cell[]; /** Small grey words under the feature's name (2 Dec 2026). */ note?: string };

/**
 * Every feature, plan by plan. The Community and Pro columns are live
 * features only: a row joins when the feature works for a customer on
 * production, and limits stay off the page while they are internal ceilings.
 * Team is sold through a conversation: its column checks what it includes,
 * and the rows only Team has are checked in its column alone.
 */

/**
 * The feature-table row that carries each line of Team's card (2 Dec
 * 2026), so the card never promises what the table leaves out. Custom
 * usage is the note under Team's Legesher Bridge API usage; every other line
 * is a row of the same name.
 */
export const TEAM_LINE_IN_TABLE: Readonly<Record<string, string>> = {
  'Shared code dictionary (Legesher Map)': 'Shared code dictionary',
  'Custom usage of the Legesher Bridge API': 'Legesher Bridge API usage',
  'Organization registry configuration': 'Organization registry configuration',
  'Priority support': 'Priority support',
  'Personalized onboarding': 'Personalized onboarding',
};

export const COMPARE: {
  heading: string;
  columns: readonly { name: string }[];
  groups: readonly { title: string; /** Small grey words under the category's name (2 Dec 2026). */ note?: string; rows: readonly CompareRow[] }[];
} = {
  // 2 Dec 2026: the heading, and no lead or hint under it. The rule
  // stands without being said on the page: the Community and Pro columns
  // are live features only.
  heading: 'Compare features across plans',
  columns: [{ name: 'Community' }, { name: 'Pro' }, { name: 'Team' }],
  // 2 Dec 2026: plain category names, and a tip of a few words or
  // one sentence on each row; the product pages explain the rest. What
  // standard and enhanced mode do is broken down term category by term
  // category, and the Legesher Bridge API is one row of requests per minute.
  // The page says "localization", never "translation" (2 Dec 2026).
  // 2 Dec 2026: usage and core features first, then programming
  // language localization and enhanced localization, then working as a team,
  // with user management and support last. Tips come after the categories.
  groups: [
    {
      title: 'Usage',
      rows: [
        // 2 Dec 2026: Community's public repositories are for
        // personal use only, said under the check.
        { feature: 'Public repositories', detail: 'Legesher on code in public repositories.', cells: [{ value: true, note: 'Personal use only', noteHref: PERSONAL_USE_TERMS }, true, true] },
        // The Language Packs work in any repository. Your own code (names,
        // comments, own-key generation) and the hosted features are paid in a
        // private one (Pricing SoT 2.7 and 2.15; reviewer, 2 Dec 2026).
        { feature: 'Private repositories', detail: 'Packs work anywhere; your own code and hosted features need Pro.', cells: [false, true, true] },
        // 2 Dec 2026: requests per minute in each cell, and Team's
        // custom usage as the note under its cell, not a row of its own.
        { feature: 'Legesher Bridge API usage', detail: 'How many requests your plan can make each minute.', cells: [`${REQUESTS_PER_MINUTE.free} requests per minute`, `${REQUESTS_PER_MINUTE.individual} requests per minute`, { value: `${REQUESTS_PER_MINUTE.team.toLocaleString('en-US')} requests per minute`, note: 'Custom usage available' }] },
      ],
    },
    {
      title: 'Core features',
      rows: [
        { feature: 'Legesher CLI', detail: 'Localize and run code from your terminal.', cells: [true, true, true] },
        // No other editor is named until the extension is tested there (CORE-3005).
        { feature: 'Legesher IDE extension', detail: 'Read and write in your language in VS Code.', cells: [true, true, true] },
        { feature: 'Legesher MCP server', detail: 'Localization tools for your AI assistant.', cells: [true, true, true] },
        // 2 Dec 2026: the guard by its name, its parts as the note.
        { feature: 'Commit Guard', note: 'Git filter and pre-commit hook', detail: 'Every commit keeps the shared stored form.', cells: [true, true, true] },
        // 2 Dec 2026: tooltips for everyone. The language server the
        // IDE extension starts shows documentation on hover; its keyword and
        // built-in documentation is written for English, Spanish and Arabic
        // so far (hover.py), so the tip says so (reviewer, 2 Dec 2026).
        { feature: 'Tooltip support', detail: 'Hover docs in your language, Spanish and Arabic so far.', cells: [true, true, true] },
        { feature: 'Legibility report', detail: 'How much of a codebase the packs already cover.', // 2 Dec 2026: checks, with "Local only" under Community's: the
        // report runs on your computer through the MCP server; the hosted one
        // through the Legesher Bridge API is paid.
        cells: [{ value: true, note: 'Local only' }, true, true] },
      ],
    },
    {
      // 2 Dec 2026: everything specific to the programming language
      // is its own core feature, by category. Error messages are the packs'
      // messages section (Spanish and Arabic so far); native digits; and
      // self and cls, the packs' implicit parameters. Dunder names and the
      // f-string prefix are not built yet (reviewer).
      // 2 Dec 2026: the packs as the category's note.
      // 7 Dec 2026: keywords, built-in functions and exception names are a
      // row each (they were one row, "Reserved words"), and the rows run in
      // the order the plan steps show them (src/lib/plan-steps.ts).
      title: 'Programming language localization',
      note: 'Via available Legesher Language Packs',
      rows: [
        { feature: 'Keywords', detail: "Python's own words, such as if, def and return.", cells: [true, true, true] },
        { feature: 'Built-in functions', detail: 'Functions such as print, sum and round.', cells: [true, true, true] },
        { feature: 'Exception names', detail: 'Error types such as ValueError and TypeError.', cells: [true, true, true] },
        { feature: 'Implicit parameters (self and cls)', detail: 'The first parameter of a method.', cells: [true, true, true] },
        { feature: 'Native digits', detail: "Type numbers in your script's digits, where it has them.", cells: [true, true, true] },
        // Only the Spanish and Arabic packs carry error messages so far
        // (CORE-2630); the tip says "in packs that carry them".
        // 2 Dec 2026: no note under the checks.
        { feature: 'Error messages', detail: 'Error messages in your language, in packs that carry them.', cells: [true, true, true] },
      ],
    },
    {
      // 2 Dec 2026: a new name for "Localization of your own code",
      // and your own AI provider's key as a way to connect, not a mode.
      title: 'Enhanced localization',
      rows: [
        { feature: 'Identifier names', detail: "Your variables, functions and classes, by Legesher's model.", cells: [false, true, true] },
        { feature: 'Comments', detail: "Localized in enhanced mode, by Legesher's model.", cells: [false, true, true] },
        { feature: 'Docstrings', detail: "Localized in enhanced mode, by Legesher's model.", cells: [false, true, true] },
        // 2 Dec 2026: "Bring Your Own Model".
        { feature: 'Bring Your Own Model', detail: "Localize names and comments with your own provider's key.", cells: ['Public repositories', true, true] },
        // 7 Dec 2026: the organization registry is listed with localization
        // (it was under "User management"), in the order of the plan steps.
        { feature: 'Organization registry configuration', detail: "Your organization's own terms, private to your team.", cells: [false, false, true] },
        // 7 Dec 2026: package vocabulary is a Team and Enterprise feature for
        // now, listed ahead of its release. Team is sold through a
        // conversation; the plan steps keep its step off until it ships.
        { feature: 'Package vocabulary', note: 'Legesher Map', detail: 'Names of functions and arguments from public packages.', cells: [false, false, true] },
        // 2 Dec 2026: the map belongs with enhanced localization, named
        // for what a team gets (option 3): a shared code dictionary, and the
        // checks in CI that keep it in step with the code.
        { feature: 'Shared code dictionary', note: 'Legesher Map', detail: "Every name in your code, in each teammate's language.", cells: [false, false, true] },
        { feature: 'Map sync checks', note: 'CI workflows/agents', detail: 'Checks that keep the dictionary in step with your code.', cells: [false, false, true] },
      ],
    },
    {
      // 2 Dec 2026: "User management" in place of "Account and
      // security", with central billing. SSO, SAML and SCIM
      // are not listed: they are roadmap until a buyer asks (Pricing SoT 2.3).
      title: 'User management',
      rows: [
        // 2 Dec 2026: the user management lines as proposed.
        { feature: 'Secure login', detail: 'Sign in from any Legesher tool through your browser.', cells: [true, true, true] },
        // Keys are not a plan difference (27 Nov 2026): every plan gets
        // the same allowance, so a key per machine or project and a rotation
        // without downtime are open to everyone. Usage is what plans limit.
        { feature: 'API key management', detail: 'A key per project or machine, each revoked on its own.', cells: [true, true, true] },
        { feature: 'Usage overview', detail: "This month's usage in your Legesher account.", cells: [true, true, true] },
        { feature: 'Self-serve billing', detail: 'Manage your plan, card and invoices yourself.', cells: [false, true, true] },
        { feature: 'Centralized billing and user management', detail: "One bill and one place to manage your team's seats.", cells: [false, false, true] },
      ],
    },
    {
      // 2 Dec 2026: support last, with custom terms, an uptime SLA
      // and onboarding (platform setup and migration).
      title: 'Support',
      rows: [
        { feature: 'Priority support', detail: 'Your questions answered first.', cells: [false, false, true] },
        { feature: 'Custom terms', detail: 'Terms agreed for your organization.', cells: [false, false, true] },
        { feature: 'Uptime SLA', detail: 'A service level agreed in your contract.', cells: [false, false, true] },
        { feature: 'Personalized onboarding', detail: 'Help setting up Legesher and moving your code onto it.', cells: [false, false, true] },
      ],
    },
  ],
};
