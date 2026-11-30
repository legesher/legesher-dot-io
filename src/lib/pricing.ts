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
//   (Madison, 30 Nov 2026; the SoT follows in CORE-2983). The founding
//   offer and its $71.68 are public (Madison, 27 Nov 2026); the standing
//   discount after a language's hundred is not, and the code never is. The
//   claim page in the account app is the only way to the offer.
// - No figure for Team or Enterprise: both are quoted through a
//   conversation, as is custom work.
// - No feature a Community or Pro customer cannot use today. Those
//   columns of COMPARE are live features only, except the shared map on
//   Pro (Madison, 30 Nov 2026), which waits on the map's release:
//   the page does not merge before it. Team and Enterprise is sold
//   through a conversation: its column checks what Team includes, and the
//   page does not say Team is not open (Madison, 30 Nov 2026).
import { LINKS } from './links';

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
  /** The first line of the list: none on Community, "Everything in X, plus" on the others (Madison, 30 Nov 2026). */
  listHeading?: string;
  /** What the plan includes. Shipped features only, in the present tense. */
  includes: readonly string[];
  /** A word at the start of a list item shown in bold, keyed by the item (Madison, 30 Nov 2026). */
  strong?: Readonly<Record<string, string>>;
  /** A short grey line under a list item, keyed by the item (Madison, 30 Nov 2026). */
  notes?: Readonly<Record<string, string>>;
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
  // Madison, 30 Nov 2026: Team shares the map with everyone in the repository;
  // Pro has it for one person.
  'Shared map for everyone in the repository',
  'Organization glossary and private registry',
  'Review and merge workflow for new terms',
  'Audit reports on team translations',
  "Review in your language, for people who don't code",
];

/**
 * The shared map is a map of a repository's names between languages, so one
 * developer who writes in several languages uses it too: it is on Pro,
 * not only Team (Madison, 30 Nov 2026). Pricing SoT 2.15 gives Individual (Pro) the
 * map on a private repository for one person. The map is not released yet,
 * so the page does not merge until it is.
 */
export const SHARED_MAP = {
  feature: 'Shared map of names for each repository',
  detail: "One map of the repository's names and their translations between languages, so the same code reads in each language you use.",
} as const;

/** What each Team row means, shown when a visitor points at or focuses the row. Draft wording for Madison's read. */
const TEAM_ADD_DETAILS: Readonly<Record<string, string>> = {
  'Shared map for everyone in the repository':
    'Everyone who works in the repository reads it through the same map, each in their own language, and the map stays in step as the code changes.',
  'Organization glossary and private registry':
    "Your organization's own terms, translated once and used in every repository, with entries only your team can see.",
  'Review and merge workflow for new terms': 'A new term is reviewed before it joins the glossary, the way code is reviewed before it merges.',
  'Audit reports on team translations': "Reports that check the team's translations against the record.",
  "Review in your language, for people who don't code": 'Someone who does not write code can review a change in their own language.',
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
    // (pay what you want was tried and set aside). The Pricing SoT, the app
    // and the Terms still name it Free.
    name: 'Community',
    // Madison, 30 Nov 2026: "$0 /month", like Pro's price.
    price: { amount: '$0', per: '/month' },
    // Madison, 30 Nov 2026: limited, but not minimized.
    forWhom: 'Our open source foundation for code in your language',
    // No small print under the price (Madison, 30 Nov 2026): the free-forever
    // line is gone from the card; the open source section says it.
    // A formal feature list (Madison, 30 Nov 2026); the table below has the detail.
    includes: [
      // Madison, 30 Nov 2026: products by their Legesher names.
      // One product to a line, each by its name; a limit is a grey note
      // under its product (Madison, 30 Nov 2026).
      'Legesher Language Packs in Python',
      'Legesher CLI',
      'Legesher VS Code extension',
      'Legesher MCP server',
      // Madison, 30 Nov 2026: "limited" and "increased" usage; the requests
      // per minute are in the table only.
      'Limited Legesher Bridge API usage',
      'Public repositories',
    ],
    strong: { 'Limited Legesher Bridge API usage': 'Limited' },
    cta: GET_STARTED,
  },
  {
    id: 'individual',
    // Madison, 30 Nov 2026: the plan is named Pro on the page. The id stays
    // 'individual', the app's tier id; the SoT, the app and the Terms still
    // say Individual and follow before this page merges.
    name: 'Pro',
    // Madison, 30 Nov 2026: $20 a month billed annually ($240 a year), or $25
    // billed monthly. The SoT, the payment products and the hosted plan table
    // still say $20 monthly; the page does not merge until the app charges $25.
    price: { amount: '$20', per: '/month' },
    annual: { amount: '$240', per: 'a year' },
    monthly: { amount: '$25', per: '/month' },
    // Madison, 30 Nov 2026: "most localized", not "fully": library names,
    // strings and most error messages still stay as written.
    forWhom: 'Our most localized experience for code in your language',
    listHeading: 'Everything in Community, plus',
    // The app's billing page lists the same three points, so the two agree;
    // the app follows this wording (Madison, 30 Nov 2026).
    includes: [
      'Private repositories',
      'Enhanced mode',
      SHARED_MAP.feature,
      'Increased Legesher Bridge API usage',
    ],
    strong: { 'Increased Legesher Bridge API usage': 'Increased' },
    notes: { 'Enhanced mode': 'Model translation of names, comments and docstrings' },
    cta: GET_STARTED,
    featured: true,
  },
  {
    id: 'team',
    name: 'Team and Enterprise',
    price: { label: 'Custom' },
    // Madison, 30 Nov 2026.
    forWhom: 'Made for global teams who need full customization',
    listHeading: 'Everything in Pro, plus',
    includes: [],
    adds: TEAM_ADDS,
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

/** The page's subtitle, under the headline (Madison, 30 Nov 2026). */
// Madison, 30 Nov 2026: option 4 of the subtitle drafts.
export const INVITATION = 'There are 7,168 living languages. Write code in yours.';

/** The open-source products every plan is built on, with the icon each card shows. */
export const OPEN_SOURCE: {
  heading: string;
  lead: string;
  items: readonly { icon: 'languages' | 'terminal' | 'connect'; tagline: string; title: string; text: string }[];
  links: readonly { label: string; href: string }[];
} = {
  heading: "Built on Legesher's open source",
  lead: 'Three open-source products work together. The Legesher Language Packs carry your language, the Legesher VS Code extension and the Legesher CLI are where you write and run your code, and the Legesher MCP server brings AI tools along. All three are free forever under the Apache-2.0 license, and none of them needs an account to run.',
  items: [
    {
      icon: 'languages',
      tagline: 'Code in your language',
      title: 'The Legesher Language Packs',
      text: "Each pack gives Python's keywords, built-ins and exception names a consistent, reliable form in one language, so you can read and write code in your heart language. Free in every repository, public or private.",
    },
    {
      icon: 'terminal',
      tagline: 'Bring your ideas to life',
      title: 'The Legesher CLI and the Legesher VS Code extension',
      text: 'Write code in your language in VS Code, and run it from the Legesher CLI. Both work on your computer with the Legesher Language Packs.',
    },
    {
      icon: 'connect',
      tagline: 'Build with AI, in your language',
      title: 'The Legesher MCP server',
      text: 'The Legesher MCP server connects AI assistants and other tools to Legesher, so what they build with you comes out in your language. It runs on your computer. Some capabilities need a Legesher account.',
    },
  ],
  links: [
    { label: 'Read the docs', href: LINKS.docs },
    { label: 'See the code on GitHub', href: LINKS.github },
  ],
};

/** Custom work: integration and builds, quoted for each organization. Education follows it on the page. */
export const CUSTOM = {
  heading: 'Hire our team',
  lead: 'Hire our team of experts to build out your custom solutions for localized software.',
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
      "The Legesher Language Packs, the Legesher CLI and the Legesher VS Code extension are free in every repository. Legesher's hosted features on a private repository need a paid plan.",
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

export const COMPARE: {
  lead: string;
  columns: readonly { name: string }[];
  groups: readonly { title: string; rows: readonly CompareRow[] }[];
} = {
  lead: 'Everything in the Community and Pro columns works today.',
  columns: [{ name: 'Community' }, { name: 'Pro' }, { name: 'Team' }],
  // Grouped by what you do, then working together and integrations, then
  // trust and control (Madison, 30 Nov 2026). Support is left out until the
  // SoT says what each plan gets.
  groups: [
    {
      title: 'Write in your language',
      rows: [
        { feature: 'Legesher on your code', detail: "Your own names and comments in your language, and the hosted features that work on your code. Community covers public repositories, and Pro adds private ones. The Legesher Language Packs and the Legesher Bridge API's standard mode work in any repository.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: "The Legesher Language Packs: Python's keywords, built-ins and exception names in your language", detail: "Each pack gives Python's keywords, built-in functions and exception names in one human language. The packs are open source and free in any repository.", cells: [true, true, true] },
        { feature: 'The Legesher CLI, including running code written in your language', detail: 'Translate a file between languages from your terminal, and run a program written in your language without converting it first.', cells: [true, true, true] },
        { feature: 'The guard: a git filter and a pre-commit hook that commit your code in its stored form', detail: 'You write in your language, and each commit keeps the repository in its stored form, so everyone working in it shares the same code.', cells: [true, true, true] },
      ],
    },
    {
      title: 'Translate your code',
      rows: [
        { feature: 'The Legesher Bridge API in standard mode, with the Legesher Language Packs', detail: "Localize Python over HTTP. Standard mode rewrites Python's own words into your language and leaves your names and strings as they are. Each plan shows how many requests a minute it allows.", cells: [`${REQUESTS_PER_MINUTE.free} per minute`, `${REQUESTS_PER_MINUTE.individual} per minute`, `${REQUESTS_PER_MINUTE.team.toLocaleString('en-US')} per minute, or custom`] },
        { feature: 'Translating with your own model key', detail: "Translate names and comments with a model, using a key from your own provider account.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: 'Enhanced mode', detail: 'A model also translates your names, comments and docstrings, so much more of the file reads in your language.', cells: [false, true, true] },
        { ...SHARED_MAP, cells: [false, true, true] },
        { feature: 'A legibility report on an existing codebase', detail: 'Shows, file by file, how much of an existing codebase the Legesher Language Packs cover, and what would still need translating.', cells: ['On your computer', 'On your computer and through the Legesher Bridge API', 'On your computer and through the Legesher Bridge API'] },
      ],
    },
    {
      title: 'Collaboration and integrations',
      rows: [
        { feature: 'The Legesher VS Code extension and the language server', detail: 'Read and write Python in your language inside VS Code. The extension starts the language server on your computer.', cells: [true, true, true] },
        { feature: 'The Legesher MCP server on your computer, with its validation tools', detail: 'Gives an AI assistant on your computer tools to translate code and to check names and keywords against the Legesher Language Packs.', cells: [true, true, true] },
        ...TEAM_ADDS.map((feature) => ({ feature, detail: TEAM_ADD_DETAILS[feature] ?? '', cells: [false, false, true] as Cell[] })),
      ],
    },
    {
      title: 'Trust and control',
      rows: [
        { feature: 'Sign in from the Legesher CLI, the Legesher VS Code extension and the Legesher MCP server', detail: 'Sign in with a code you approve in your browser. There is no key to copy.', cells: [true, true, true] },
        // Keys are not a plan difference (Madison, 27 Nov 2026): every plan gets
        // the same allowance, so a key per machine or project and a rotation
        // without downtime are open to everyone. Usage is what plans limit.
        { feature: 'API keys, one for each project or machine', detail: 'Make a separate key for each project, machine or CI job, so you can revoke or rotate one without breaking the rest.', cells: [true, true, true] },
        { feature: 'Your keys, usage and settings in one place', detail: "See your keys, this month's usage and your settings in your Legesher account.", cells: [true, true, true] },
        { feature: 'Billing, invoices and cancellation in your account', detail: 'Cancel or resume your plan, update your card and get your invoices from your account.', cells: [false, true, true] },
      ],
    },
  ],
};
