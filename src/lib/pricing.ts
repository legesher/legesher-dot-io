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
//   (Madison, 30 Nov 2026; in the Pricing SoT since 1 Dec). The founding
//   offer and its $71.68 are public (Madison, 27 Nov 2026); the standing
//   discount after a language's hundred is not, and the code never is. The
//   claim page in the account app is the only way to the offer.
// - No figure for Team or Enterprise: both are quoted through a
//   conversation, as is custom work.
// - No feature a Community or Pro customer cannot use today. Those
//   columns of COMPARE are live features only. The map is not released,
//   so the page launches without it on Pro (Madison, 1 Dec 2026); it joins
//   Pro when it ships. Team and Enterprise is sold
//   through a conversation: its column checks what Team includes, and the
//   page does not say Team is not open (Madison, 30 Nov 2026).
import { LINKS } from './links';

/** An icon drawn for this page, never another company's logo. */
export type ItemIcon = 'terminal';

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
  /** How a plan without a figure is billed, in small print under the price (Madison, 2 Dec 2026). */
  billed?: string;
  /** The first line of the list: "Key Features" on Community (Madison, 2 Dec 2026), "Everything in X, plus" on the others (Madison, 30 Nov 2026). */
  listHeading?: string;
  /** What the plan includes: shipped features in the present tense, and Pro's early access (Madison, 2 Dec 2026). */
  includes: readonly string[];
  /** A word at the start of a list item shown in bold, keyed by the item (Madison, 30 Nov 2026). */
  strong?: Readonly<Record<string, string>>;
  /** A short grey line under a list item, keyed by the item (Madison, 30 Nov 2026). */
  notes?: Readonly<Record<string, string>>;
  /**
   * Small icons under a list item, keyed by the item (Madison, 2 Dec 2026).
   * Legesher's own drawings only: other companies' logos wait on their
   * brand rules (CORE-3005).
   */
  icons?: Readonly<Record<string, readonly ItemIcon[]>>;
  /** What Team adds, listed with an open marker apart from what a self-serve plan includes. */
  adds?: readonly string[];
  cta: { label: string; href: string };
  /** The card the page draws attention to. */
  featured?: boolean;
};

/**
 * Bridge API requests per minute on each plan (Madison, 30 Nov 2026: the
 * cards state the numbers). They are the runtime values in the hosted plan
 * table; Team and Enterprise can be set higher by agreement.
 */
export const REQUESTS_PER_MINUTE = { free: 60, individual: 300, team: 1000 } as const;

/**
 * What Team will add. The Team card and the feature table both read this list.
 * Card lines are a formal feature list, not sentences (Madison, 30 Nov 2026).
 */
export const TEAM_ADDS: readonly string[] = [
  // Madison, 2 Dec 2026: Team's lines, in her words. The map is Team's
  // (Pro launches without it, Madison, 1 Dec 2026). Review in your language
  // left the list: it is an add-on to any plan, not built yet (CORE-3003).
  'Legesher Map Integration + Support',
  // Madison, 2 Dec 2026: the Legesher Bridge API second, "Custom usage" in
  // bold, as Community's "Limited usage" and Pro's "Increased usage", and
  // "of the" like theirs.
  'Custom usage of the Legesher Bridge API',
  'Organization registry configuration',
  'Priority support',
  'Personalized migration support',
];

/** What each Team row means, shown when a visitor points at or focuses the row. Draft wording for Madison's read. */
const TEAM_ADD_DETAILS: Readonly<Record<string, string>> = {
  'Legesher Map Integration + Support':
    "Legesher's map set up in your repositories, with our help: everyone who works in them reads the same names, each in their own language, and the map stays in step as the code changes.",
  'Organization registry configuration':
    "Your organization's own terms set up once in a private registry and used in every repository, with entries only your team can see.",
  'Custom usage of the Legesher Bridge API': "Usage and Legesher Bridge API rate limits set for your organization's needs, beyond the self-serve plans.",
  'Priority support': 'Your questions go to the front of the queue with the Legesher team.',
  'Personalized migration support': 'We help move your existing code and workflow onto Legesher.',
};

const mailto = (subject: string) => `${LINKS.email}?subject=${encodeURIComponent(subject)}`;

/**
 * The button on Community and Pro: one "Get Started" to the account
 * app's sign-up page (Madison, 27 Nov 2026). The plan is chosen
 * in the app after sign-up. Team and Enterprise is priced per organization,
 * so its button is Contact Sales.
 */
export const GET_STARTED = { label: 'Get Started', href: LINKS.appSignup } as const;

export const PLANS: readonly Plan[] = [
  {
    id: 'free',
    // Madison, 30 Nov 2026: the first plan is named Community, at $0 for now
    // (pay what you want was tried and set aside). The Pricing SoT has said
    // Community since 1 Dec; the app and the hosted service follow (CORE-3000)
    // before this page merges.
    name: 'Community',
    // Madison, 30 Nov 2026: "$0 /month", like Pro's price.
    price: { amount: '$0', per: '/month' },
    // Madison, 30 Nov 2026: limited, but not minimized.
    forWhom: 'Our open source foundation for code in your language',
    // Madison, 2 Dec 2026: a heading like the paid cards', so the rows align.
    listHeading: 'Key Features',
    // No small print under the price (Madison, 30 Nov 2026): the free-forever
    // line is gone from the card; the open source section says it.
    // A formal feature list (Madison, 30 Nov 2026); the table below has the detail.
    includes: [
      // Madison, 2 Dec 2026: where the plan works comes first, in her words,
      // and the Legesher Bridge API second.
      'Available for Public Repositories',
      // Madison, 30 Nov 2026: "limited" and "increased" usage; the requests
      // per minute are in the table only.
      'Limited usage of the Legesher Bridge API',
      // Madison, 2 Dec 2026: the standard mode as its own line, like Pro's
      // enhanced mode, with what it does as its note.
      'Standard mode for the Legesher Bridge API',
      // Madison, 30 Nov 2026: products by their Legesher names.
      // One product to a line, each by its name; a limit is a grey note
      // under its product (Madison, 30 Nov 2026).
      // Madison, 2 Dec 2026: "for Python".
      'Legesher Language Packs for Python',
      'Legesher CLI',
      // Madison, 2 Dec 2026: an IDE extension, the general term, since it is
      // meant for every editor built on VS Code. No other editor is named
      // until the extension is tested there (CORE-3005).
      'Legesher IDE extension',
      'Legesher MCP server',
    ],
    strong: { 'Limited usage of the Legesher Bridge API': 'Limited usage', 'Standard mode for the Legesher Bridge API': 'Standard mode' },
    // Madison, 2 Dec 2026: "language packs integration for Python", with the
    // product's name as the page writes it.
    notes: { 'Standard mode for the Legesher Bridge API': 'Legesher Language Packs integration for Python' },
    // Madison, 2 Dec 2026: the CLI shows a terminal icon.
    icons: { 'Legesher CLI': ['terminal'] },
    cta: GET_STARTED,
  },
  {
    id: 'individual',
    // Madison, 30 Nov 2026: the plan is named Pro (the Pricing SoT since
    // 1 Dec). The ids here are this page's own keys; the hosted tier ids move
    // to community and pro under CORE-3000, and the app and the hosted
    // service say Pro before this page merges.
    name: 'Pro',
    // Madison, 30 Nov 2026: $20 a month billed annually ($240 a year), or $25
    // billed monthly (the Pricing SoT since 1 Dec). The page does not merge
    // until the checkout and the hosted plan table charge $25 (CORE-2983, CORE-2984).
    price: { amount: '$20', per: '/month' },
    annual: { amount: '$240', per: 'a year' },
    monthly: { amount: '$25', per: '/month' },
    // Madison, 30 Nov 2026: "most localized", not "fully": library names,
    // strings and most error messages still stay as written.
    forWhom: 'Our most localized experience for code in your language',
    listHeading: 'Everything in Community, plus',
    // The app's billing page lists the same points, so the two agree; the
    // app follows this wording (Madison, 30 Nov 2026; CORE-2985). Madison,
    // 2 Dec 2026: where it works first, the Legesher Bridge API second, and
    // early access to advanced features added. "Enhanced mode" may be renamed.
    includes: [
      'Available for Private Repositories',
      'Increased usage of the Legesher Bridge API',
      // Madison, 2 Dec 2026: the Bridge API's two modes by name, standard
      // on Community and enhanced on Pro, in place of a new name.
      'Enhanced mode for the Legesher Bridge API',
      'Early access to advanced Legesher features',
    ],
    // Madison, 2 Dec 2026: "Enhanced mode" in bold, and her note.
    strong: { 'Increased usage of the Legesher Bridge API': 'Increased usage', 'Enhanced mode for the Legesher Bridge API': 'Enhanced mode' },
    notes: { 'Enhanced mode for the Legesher Bridge API': 'Names, comments, and docstrings in your language' },
    cta: GET_STARTED,
    featured: true,
  },
  {
    id: 'team',
    name: 'Team and Enterprise',
    price: { label: 'Custom' },
    // Madison, 2 Dec 2026: "billed annually" in small print under Custom.
    billed: 'billed annually',
    // Madison, 30 Nov 2026.
    forWhom: 'Made for global teams who need full customization',
    listHeading: 'Everything in Pro, plus',
    includes: [],
    adds: TEAM_ADDS,
    strong: { 'Custom usage of the Legesher Bridge API': 'Custom usage' },
    cta: { label: 'Contact Sales', href: mailto('Legesher for my team') },
  },
];

/**
 * The Founding Member offer: a title and $71.68 off the first year of the
 * annual plan, for the first hundred paid annual customers in each language.
 * The number comes from 7,168, a count of the world's living languages. The
 * claim page in the account app opens the checkout with the discount applied;
 * its code is never published. The page shows the offer as a banner on the
 * Pro card (Madison, 30 Nov 2026), and the questions explain it.
 */
export const FOUNDING = {
  // Madison, 30 Nov 2026: the title is Founding Member (it was Founding
  // Developer); the Pricing SoT and the app's claim page follow.
  title: 'Founding Member',
  discount: '$71.68',
  listPrice: '$240',
  rate: '$168.32',
  seats: 100,
  /** What a screen reader hears for the patch on the Pro card. */
  banner: '$71.68 off your first year on the annual plan, for Founding Members',
  /** The patch is a button that pauses its turning ring (Madison, 2 Dec 2026). */
  pause: 'Pause the turning badge',
  /**
   * The embroidered-style patch on the Pro card (Madison, 30 Nov 2026,
   * a placeholder): the title wrapped twice around the band, and "$71.68 off
   * your first year" in the middle.
   */
  patch: { ring: 'FOUNDING MEMBER', centre: ['$71.68', 'OFF YOUR', 'FIRST YEAR'] },
} as const;

/** The line under the plans. Legesher is the seller. */
export const PRICE_TERMS = 'Prices are in US dollars and exclude tax.';

/**
 * The billing switch above the plans (Madison, 30 Nov 2026).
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
  /** The small print under Pro's price, one per choice (Madison, 30 Nov 2026). */
  // Madison, 30 Nov 2026: "when billed annually" in small print.
  terms: { annual: 'when billed annually', monthly: 'when billed monthly' },
} as const;

/**
 * The page's subtitle, under the headline, in Madison's words (2 Dec 2026). It
 * replaces the 30 Nov subtitle and the language roadmap line under it, and the
 * page has no "Pricing" label above the headline.
 */
export const INVITATION =
  'There are 7,168 living languages in the world, and every account helps us know which languages to build next. Write code in your language through a Community or paid plan to support the continued development of your language in the digital future.';

/** Custom work: integration and builds, quoted for each organization. Education follows it on the page. */
export const CUSTOM = {
  // Madison, 30 Nov 2026: "Hire our team of experts" as the heading.
  heading: 'Hire our team of experts',
  lead: 'We build out your custom solutions for localized software.',
  items: [
    { title: 'Your repositories and pipeline', text: 'Legesher built into the way your organization already writes, reviews and ships code.' },
    { title: 'Your own systems', text: 'A Legesher engine that runs inside your organization, for teams whose code cannot leave it.' },
    { title: 'Your learning platform', text: 'Localized code in the courses and tools your learners already use.' },
  ],
  note: 'Quoted for each project and paid by invoice.',
  cta: { label: 'Talk to us', href: mailto('Custom work with Legesher') },
} as const;

/** Questions, with answers that link to the policy that settles them. */
export const FAQ: readonly { question: string; answer: string; link?: { label: string; href: string } }[] = [
  {
    question: 'Do I need a paid plan for a private repository?',
    answer:
      "The Legesher Language Packs, the Legesher CLI and the Legesher IDE extension are free in every repository. Legesher's hosted features on a private repository need a paid plan.",
  },
  {
    question: 'What is a Founding Member?',
    answer:
      'Founding Member is a title for the first 100 paid annual customers in each language. You get $71.68 off your first year, so it costs $168.32; then Pro is $240 a year, and you keep the title. The language is the one you choose on your account, and it is set when you claim your seat in your account after you sign up.',
  },
  {
    question: 'What happens if I cancel?',
    answer:
      'Your plan keeps working to the end of the period you paid for. Then your account moves to the Community plan. The code in your repositories keeps running. To avoid the next charge, cancel at least a day before your renewal date.',
    link: { label: 'Subscriptions and cancellation', href: '/terms#payments' },
  },
  {
    question: 'Who do I pay?',
    answer: `You pay Legesher. ${PRICE_TERMS}`,
    link: { label: 'Payments', href: '/terms#payments' },
  },
];

/** A cell in the feature table: included, not included, or a short qualifier. */
export type Cell = boolean | string;

/** A feature row: its name, what it means (shown on hover and focus), and one cell per column. */
export type CompareRow = { feature: string; detail: string; cells: readonly Cell[] };

/**
 * Every feature, plan by plan. The Community and Pro columns are live
 * features only: a row joins when the feature works for a customer on
 * production, and limits stay off the page while they are internal ceilings.
 * Team is sold through a conversation: its column checks what it includes,
 * and the rows only Team has are checked in its column alone.
 */

/**
 * Team's lines that are services, not features: the table shows them in a
 * group of their own (Madison, 2 Dec 2026). The rest of Team's lines sit with
 * collaboration and integrations.
 */
export const TEAM_SERVICES: ReadonlySet<string> = new Set([
  'Custom usage of the Legesher Bridge API',
  'Priority support',
  'Personalized migration support',
]);

const teamRows = (features: readonly string[]): CompareRow[] =>
  features.map((feature) => ({ feature, detail: TEAM_ADD_DETAILS[feature] ?? '', cells: [false, false, true] }));

export const COMPARE: {
  lead: string;
  columns: readonly { name: string }[];
  groups: readonly { title: string; rows: readonly CompareRow[] }[];
} = {
  lead: 'Everything in the Community and Pro columns works today.',
  columns: [{ name: 'Community' }, { name: 'Pro' }, { name: 'Team' }],
  // Grouped by what you do, then working together and integrations, then
  // trust and control (Madison, 30 Nov 2026). Team's services
  // close the table in a group of their own (Madison, 2 Dec 2026).
  groups: [
    {
      title: 'Write in your language',
      rows: [
        { feature: 'Legesher on your code', detail: "Your own names and comments in your language, and the hosted features that work on your code. Community covers public repositories, and Pro adds private ones. The Legesher Language Packs and the Legesher Bridge API's standard mode work in any repository.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: 'Legesher Language Packs for Python', detail: "Each pack gives Python's keywords, built-in functions and exception names in one human language. The packs are open source and free in any repository.", cells: [true, true, true] },
        { feature: 'Legesher CLI', detail: 'Translate a file between languages from your terminal, and run a program written in your language without converting it first.', cells: [true, true, true] },
        { feature: 'Git filter and pre-commit hook', detail: 'The guard: you write in your language, and each commit keeps the repository in its stored form, so everyone working in it shares the same code.', cells: [true, true, true] },
      ],
    },
    {
      title: 'Translate your code',
      rows: [
        { feature: 'Legesher Bridge API, standard mode', detail: "Localize Python over HTTP. Standard mode rewrites Python's own words into your language with the Legesher Language Packs, and leaves your names and strings as they are. Each plan shows how many requests a minute it allows.", cells: [`${REQUESTS_PER_MINUTE.free} per minute`, `${REQUESTS_PER_MINUTE.individual} per minute`, `${REQUESTS_PER_MINUTE.team.toLocaleString('en-US')} per minute, or custom`] },
        { feature: 'Translation with your own model key', detail: "Translate names and comments with a model, using a key from your own provider account.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: 'Legesher Bridge API, enhanced mode', detail: 'A model also translates your names, comments and docstrings, so much more of the file reads in your language.', cells: [false, true, true] },
        { feature: 'Legibility report', detail: 'Shows, file by file, how much of an existing codebase the Legesher Language Packs cover, and what would still need translating.', cells: ['On your computer', 'On your computer and through the Legesher Bridge API', 'On your computer and through the Legesher Bridge API'] },
      ],
    },
    {
      title: 'Collaboration and integrations',
      rows: [
        { feature: 'Legesher IDE extension', detail: 'Read and write Python in your language inside VS Code. The extension is also on Open VSX, a registry many editors built on VS Code install from. It starts the Legesher language server on your computer.', cells: [true, true, true] },
        { feature: 'Legesher MCP server', detail: 'Runs on your computer and gives an AI assistant tools to translate code and to check names and keywords against the Legesher Language Packs.', cells: [true, true, true] },
        ...teamRows(TEAM_ADDS.filter((feature) => !TEAM_SERVICES.has(feature))),
      ],
    },
    {
      title: 'Trust and control',
      rows: [
        { feature: 'Browser sign-in from every Legesher tool', detail: 'Sign in to the Legesher CLI, the Legesher IDE extension and the Legesher MCP server with a code you approve in your browser. There is no key to copy.', cells: [true, true, true] },
        // Keys are not a plan difference (Madison, 27 Nov 2026): every plan gets
        // the same allowance, so a key per machine or project and a rotation
        // without downtime are open to everyone. Usage is what plans limit.
        { feature: 'API keys for each project or machine', detail: 'Make a separate key for each project, machine or CI job, so you can revoke or rotate one without breaking the rest.', cells: [true, true, true] },
        { feature: 'Keys, usage and settings in your account', detail: "See your API keys, this month's usage and your settings in one place in your Legesher account.", cells: [true, true, true] },
        { feature: 'Billing, invoices and cancellation', detail: 'Cancel or resume your plan, update your card and get your invoices from your account.', cells: [false, true, true] },
      ],
    },
    {
      // Madison, 2 Dec 2026: Team's services in a group of their own.
      title: 'Support and services',
      rows: teamRows(TEAM_ADDS.filter((feature) => TEAM_SERVICES.has(feature))),
    },
  ],
};
