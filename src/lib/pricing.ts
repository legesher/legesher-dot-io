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
// - No feature a Free or Individual customer cannot use today. Those
//   columns of COMPARE are live features only, except the shared map on
//   Individual (Madison, 30 Nov 2026), which waits on the map's release:
//   the page does not merge before it. Team and Enterprise is sold
//   through a conversation: its column checks what Team includes, and the
//   page does not say Team is not open (Madison, 30 Nov 2026).
import { LINKS } from './links';
import packSampleData from './pack-samples.json';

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
  /** The line above the feature list: "Get started with:" or "Everything in <plan>, and:". */
  listHeading: string;
  /** What the plan includes. Shipped features only, in the present tense. */
  includes: readonly string[];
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
const perMinute = (count: number) => `${count.toLocaleString('en-US')} requests per minute`;

/**
 * What Team will add. The Team card and the feature table both read this list.
 * Card lines are a formal feature list, not sentences (Madison, 30 Nov 2026).
 */
export const TEAM_ADDS: readonly string[] = [
  'Organization glossary and private registry',
  'Review and merge workflow for new terms',
  'Audit reports on team translations',
  "Review in your language, for people who don't code",
];

/**
 * The shared map is a map of a repository's names between languages, so one
 * developer who writes in several languages uses it too: it is on Individual,
 * not only Team (Madison, 30 Nov 2026). Pricing SoT 2.15 gives Individual the
 * map on a private repository for one person. The map is not released yet,
 * so the page does not merge until it is.
 */
export const SHARED_MAP = {
  feature: 'Shared map of names for each repository',
  detail: "One map of the repository's names and their translations between languages, so the same code reads in each language you use, kept in step for everyone who works in it.",
} as const;

/** What each Team row means, shown when a visitor points at or focuses the row. Draft wording for Madison's read. */
const TEAM_ADD_DETAILS: Readonly<Record<string, string>> = {
  'Organization glossary and private registry':
    "Your organization's own terms, translated once and used in every repository, with entries only your team can see.",
  'Review and merge workflow for new terms': 'A new term is reviewed before it joins the glossary, the way code is reviewed before it merges.',
  'Audit reports on team translations': "Reports that check the team's translations against the record.",
  "Review in your language, for people who don't code": 'Someone who does not write code can review a change in their own language.',
};

const mailto = (subject: string) => `${LINKS.email}?subject=${encodeURIComponent(subject)}`;

/**
 * The button on Free and Individual: one "Get Started" to the account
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
    price: { amount: '$0' },
    // Madison, 30 Nov 2026.
    forWhom: 'Great for building in public repositories',
    // Pricing SoT: the command line and the VS Code extension stay free forever.
    qualifier: 'The command line and the VS Code extension are free forever.',
    listHeading: 'Get started with:',
    // A formal feature list (Madison, 30 Nov 2026); the table below has the detail.
    includes: [
      'Legesher on public repos',
      'Python keywords and built-ins in your language',
      'Command line, VS Code extension and MCP server',
      `Bridge API: ${perMinute(REQUESTS_PER_MINUTE.free)}`,
    ],
    cta: GET_STARTED,
  },
  {
    id: 'individual',
    name: 'Individual',
    // Madison, 30 Nov 2026: $20 a month billed annually ($240 a year), or $25
    // billed monthly. The SoT, the payment products and the hosted plan table
    // still say $20 monthly; the page does not merge until the app charges $25.
    price: { amount: '$20', per: '/month' },
    annual: { amount: '$240', per: 'a year' },
    monthly: { amount: '$25', per: '/month' },
    forWhom: 'Bring your language to all of your own code, private repositories included, and let a model translate your names and comments too.',
    listHeading: 'Everything in Community, and:',
    // The app's billing page lists the same three points, so the two agree;
    // the app follows this wording (Madison, 30 Nov 2026).
    includes: [
      'Legesher on private repos',
      'Model translation of names, comments and docstrings',
      SHARED_MAP.feature,
      `Bridge API: ${perMinute(REQUESTS_PER_MINUTE.individual)}`,
    ],
    cta: GET_STARTED,
    featured: true,
  },
  {
    id: 'team',
    name: 'Team and Enterprise',
    price: { label: 'Custom' },
    forWhom: 'Work together in private repositories, each person in their own language, or bring Legesher into your organization\'s own pipeline.',
    listHeading: 'Everything in Individual, and:',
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
 * Individual card (Madison, 30 Nov 2026), and the questions explain it.
 */
export const FOUNDING = {
  // Madison, 30 Nov 2026: the title is Founding Member (it was Founding
  // Developer); the Pricing SoT and the app's claim page follow.
  title: 'Founding Member',
  discount: '$71.68',
  listPrice: '$240',
  rate: '$168.32',
  seats: 100,
  /** What a screen reader hears for the patch on the Individual card. */
  banner: '$71.68 off your first year on the annual plan, for Founding Members',
  /**
   * The embroidered-style patch on the Individual card (Madison, 30 Nov 2026,
   * a placeholder): the title wrapped twice around the band, and "$71.68 off
   * your first year" in the middle.
   */
  patch: { ring: 'FOUNDING MEMBER', centre: ['$71.68', 'OFF YOUR', 'FIRST YEAR'] },
} as const;

/** The line under the plans. Legesher is the seller. */
export const PRICE_TERMS = 'Prices are in US dollars and exclude tax.';

/**
 * The billing switch above the plans (Madison, 30 Nov 2026, after Attio's).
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
  /** The small print under Individual's price, one per choice (Madison, 30 Nov 2026). */
  terms: { annual: 'Annual billing', monthly: 'Monthly billing' },
} as const;

/** The page's subtitle, under the headline (Madison, 30 Nov 2026). */
export const INVITATION = 'There are 7,168 living languages in the world, what will you build when technology speaks your language?';

/** The open-source products every plan is built on, with the icon each card shows. */
export const OPEN_SOURCE: {
  heading: string;
  lead: string;
  items: readonly { icon: 'languages' | 'terminal' | 'connect'; tagline: string; title: string; text: string }[];
  links: readonly { label: string; href: string }[];
} = {
  heading: "Built on Legesher's open source",
  lead: 'Three open-source products work together. The language packs carry your language, the editor and the command line are where you write and run your code, and the MCP server brings AI tools along. All three are free forever under the Apache-2.0 license, and none of them needs an account to run.',
  items: [
    {
      icon: 'languages',
      tagline: 'Code in your language',
      title: 'The language packs',
      text: "Each pack gives Python's keywords, built-ins and exception names a consistent, reliable form in one language, so you can read and write code in your heart language. Free in every repository, public or private.",
    },
    {
      icon: 'terminal',
      tagline: 'Bring your ideas to life',
      title: 'The command line and the VS Code extension',
      text: 'Write code in your language in VS Code, and run it from the command line. Both work on your computer with the open language packs.',
    },
    {
      icon: 'connect',
      tagline: 'Build with AI, in your language',
      title: 'The MCP server',
      text: 'The MCP server connects AI assistants and other tools to Legesher, so what they build with you comes out in your language. It runs on your computer. Some capabilities need a Legesher account.',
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
      "The language packs, the command line and the VS Code extension are free in every repository. Legesher's hosted features on a private repository need a paid plan.",
  },
  {
    question: 'What is a Founding Member?',
    answer:
      'Founding Member is a title for the first 100 paid annual customers in each language. You get $71.68 off your first year, so it costs $168.32; then Individual is $240 a year, and you keep the title. The language is the one you choose on your account, and it is set when you claim your seat in your account after you sign up.',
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
 * Every feature, plan by plan. The Free and Individual columns are live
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
  lead: 'Everything in the Community and Individual columns works today.',
  columns: [{ name: 'Community' }, { name: 'Individual' }, { name: 'Team' }],
  // Grouped by what you do, in the cards' order (Madison, 30 Nov 2026):
  // where Legesher works first, then writing, translating, the account and
  // working together, so the rows where plans differ sit together.
  groups: [
    {
      title: 'Where Legesher works',
      rows: [
        { feature: 'Repositories', detail: "Write in your language and commit in the repository's stored form. Community covers public repositories, and Individual adds private ones.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: 'The Bridge API in standard mode, with the open language packs', detail: "Localize Python over HTTP. Standard mode rewrites Python's own words into your language and leaves your names and strings as they are. Each plan shows how many requests a minute it allows.", cells: [`${REQUESTS_PER_MINUTE.free} per minute`, `${REQUESTS_PER_MINUTE.individual} per minute`, `${REQUESTS_PER_MINUTE.team.toLocaleString('en-US')} per minute, or custom`] },
      ],
    },
    {
      title: 'Open source: write and run code in your language',
      rows: [
        { feature: "The language packs: Python's keywords, built-ins and exception names in your language", detail: "Each pack gives Python's keywords, built-in functions and exception names in one human language. The packs are open source and free in any repository.", cells: [true, true, true] },
        { feature: 'The command line, including running code written in your language', detail: 'Translate a file between languages from your terminal, and run a program written in your language without converting it first.', cells: [true, true, true] },
        { feature: 'The VS Code extension and the language server', detail: 'Read and write Python in your language inside VS Code. The extension starts the language server on your computer.', cells: [true, true, true] },
        { feature: 'The MCP server on your computer, with its validation tools', detail: 'Gives an AI assistant on your computer tools to translate code and to check names and keywords against the language packs.', cells: [true, true, true] },
        { feature: 'The guard: a git filter and a pre-commit hook that commit your code in its stored form', detail: 'You write in your language, and each commit keeps the repository in its stored form, so everyone working in it shares the same code.', cells: [true, true, true] },
      ],
    },
    {
      title: 'Translate your code',
      rows: [
        { feature: 'Translating with your own model key', detail: "Translate names and comments with a model, using a key from your own provider account.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: 'Enhanced mode', detail: 'A model also translates your names, comments and docstrings, so much more of the file reads in your language.', cells: [false, true, true] },
        { ...SHARED_MAP, cells: [false, true, true] },
        { feature: 'A legibility report on an existing codebase', detail: 'Shows, file by file, how much of an existing codebase the language packs cover, and what would still need translating.', cells: ['On your computer', 'On your computer and through the Bridge API', 'On your computer and through the Bridge API'] },
      ],
    },
    {
      title: 'Your account',
      rows: [
        { feature: 'Sign in from the command line, VS Code and the MCP server', detail: 'Sign in with a code you approve in your browser. There is no key to copy.', cells: [true, true, true] },
        // Keys are not a plan difference (Madison, 27 Nov 2026): every plan gets
        // the same allowance, so a key per machine or project and a rotation
        // without downtime are open to everyone. Usage is what plans limit.
        { feature: 'API keys, one for each project or machine', detail: 'Make a separate key for each project, machine or CI job, so you can revoke or rotate one without breaking the rest.', cells: [true, true, true] },
        { feature: 'Your keys, usage and settings in one place', detail: "See your keys, this month's usage and your settings in your Legesher account.", cells: [true, true, true] },
        { feature: 'Billing, invoices and cancellation in your account', detail: 'Cancel or resume your plan, update your card and get your invoices from your account.', cells: [false, true, true] },
      ],
    },
    {
      title: 'Working together',
      rows: TEAM_ADDS.map((feature) => ({ feature, detail: TEAM_ADD_DETAILS[feature] ?? '', cells: [false, false, true] })),
    },
  ],
};

/**
 * The example under the cards (Madison, 30 Nov 2026): one short Python
 * program, shown as each plan shows it. Python's own words come from the
 * language packs (pack-samples.json, written by `legesher translate` and
 * checked by running it back), never typed here. The names and the comment
 * stand in for what a model writes for your code, so the page says they are
 * an example; they want a native speaker's read.
 */
type PackWord = 'for' | 'in' | 'range' | 'if' | 'print';
type NameKey = 'comment' | 'count' | 'number';
type CodeToken = string | { pack: PackWord } | { name: NameKey };
type NamesLanguage = 'en' | 'es' | 'hi';

const EXAMPLE_PROGRAM: readonly (readonly CodeToken[])[] = [
  [{ name: 'comment' }],
  [{ name: 'count' }, ' = 0'],
  [{ pack: 'for' }, ' ', { name: 'number' }, ' ', { pack: 'in' }, ' ', { pack: 'range' }, '(10):'],
  ['    ', { pack: 'if' }, ' ', { name: 'number' }, ' % 2 == 0:'],
  ['        ', { name: 'count' }, ' += 1'],
  [{ pack: 'print' }, '(', { name: 'count' }, ')'],
];

/** The names and the comment as you wrote them (en), and as a model might translate them. */
export const EXAMPLE_NAMES: Readonly<Record<NamesLanguage, Record<NameKey, string>>> = {
  en: { comment: '# Count the even numbers', count: 'count', number: 'number' },
  es: { comment: '# Contar los números pares', count: 'cuenta', number: 'número' },
  hi: { comment: '# सम संख्याएँ गिनें', count: 'गिनती', number: 'संख्या' },
};

/** One view of the program: the pack its Python words come from, and the language of its names. */
export type CodeView = { pack: 'es' | 'hi'; names: NamesLanguage };

export const CODE_BY_PLAN: {
  heading: string;
  lead: string;
  legend: { pack: string; model: string };
  note: string;
  panels: readonly { plan: Plan['id']; text: string; views: readonly CodeView[] }[];
} = {
  heading: 'What your code looks like on each plan',
  lead: 'The same short Python program, read in Spanish. Each plan translates more of it.',
  legend: {
    pack: "Python's own words, from the open-source language pack",
    model: 'Your names and comments, translated by a model',
  },
  note: 'The translated names and comments are an example. A model chooses its own words for your code.',
  panels: [
    {
      plan: 'free',
      text: "Python's own words read in your language. Your names and comments stay as you wrote them, unless you translate them with your own model key, in public repositories.",
      views: [{ pack: 'es', names: 'en' }],
    },
    {
      plan: 'individual',
      text: 'A model also translates your names, comments and docstrings, in private repositories too.',
      views: [{ pack: 'es', names: 'es' }],
    },
    {
      plan: 'team',
      text: 'One shared map of names for the repository, so each person reads the same file in their own language.',
      views: [
        { pack: 'es', names: 'es' },
        { pack: 'hi', names: 'hi' },
      ],
    },
  ],
};

const packSamples: readonly { code: string; english: string; dir: string; words: Record<string, string> }[] = packSampleData.samples;

/** The language pack sample for a view, by code. */
export const packFor = (code: string) => {
  const sample = packSamples.find((s) => s.code === code);
  if (!sample) throw new Error(`No language pack sample for ${code}`);
  return sample;
};

/** A view of the example program, line by line: each piece of text and where it comes from. */
export const codeLines = (view: CodeView) => {
  const sample = packFor(view.pack);
  return EXAMPLE_PROGRAM.map((line) =>
    line.map((token) => {
      if (typeof token === 'string') return { text: token, kind: 'plain' as const };
      if ('pack' in token) {
        const word = sample.words[token.pack];
        if (!word) throw new Error(`The ${view.pack} pack sample has no ${token.pack}`);
        return { text: word, kind: 'pack' as const };
      }
      const text = EXAMPLE_NAMES[view.names][token.name];
      return view.names === 'en' ? { text, kind: 'plain' as const, lang: 'en' } : { text, kind: 'model' as const, lang: view.names };
    }),
  );
};
