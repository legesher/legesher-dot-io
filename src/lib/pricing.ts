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
// - Any yearly discount other than the founding offer, and any discount code.
//   The founding offer and its $71.68 are public (Madison, 27 Nov 2026); the
//   standing discount after a language's hundred is not, and the code never
//   is. The claim page in the account app is the only way to the offer.
// - No figure for Team or Enterprise. Team is not on sale yet and has no
//   price; Enterprise and custom work are quoted for each organization.
// - No feature a customer cannot use today as if they could. The Free and
//   Individual columns of COMPARE are live features only; the Team column is
//   marked not open, and its own rows are marked Coming.
import { LINKS } from './links';

/** A price as a visitor reads it: the amount and what it is per. */
export type Price = { amount: string; per?: string } | { label: string };

export type Plan = {
  id: 'free' | 'individual' | 'team';
  /** The plan's name, as the app and the Terms of Service name it. */
  name: string;
  price: Price;
  /** The same plan paid yearly: the card's billing switch rolls the price to it. */
  yearly?: { amount: string; per: string };
  /** How the visitor will use the plan, in one sentence. */
  forWhom: string;
  /** What the plan includes. Shipped features only, in the present tense. */
  includes: readonly string[];
  /** What a plan not yet on sale will add, under its own heading. */
  comingWith?: { heading: string; lead: string; items: readonly string[] };
  /** A short line under the list: how it is billed, or why it is not sold yet. */
  note?: string;
  cta: { label: string; href: string };
  /** The plan includes enhanced mode, so its card carries the AI notice before every button. */
  enhancedMode: boolean;
  /** The card the page draws attention to. */
  featured?: boolean;
};

/** What Team will add. The Team card and the feature table both read this list. */
export const TEAM_ADDS: readonly string[] = [
  'The shared map, for everyone in the repository',
  'An organization glossary and private registry entries',
  'Governance for new terms, with review and merge',
  'Verification and audit reports for the whole team',
  'Review in your language, for reviewers who do not write code',
];

/** What each Team row means, shown when a visitor points at or focuses the row. Draft wording for Madison's read. */
const TEAM_ADD_DETAILS: Readonly<Record<string, string>> = {
  'The shared map, for everyone in the repository':
    "One map of the repository's names and their translations, kept in step for everyone who works in it.",
  'An organization glossary and private registry entries':
    "Your organization's own terms, translated once and used in every repository, with entries only your team can see.",
  'Governance for new terms, with review and merge': 'A new term is reviewed before it joins the glossary, the way code is reviewed before it merges.',
  'Verification and audit reports for the whole team': "Reports that check the team's translations against the record.",
  'Review in your language, for reviewers who do not write code': 'Someone who does not write code can review a change in their own language.',
};

const mailto = (subject: string) => `${LINKS.email}?subject=${encodeURIComponent(subject)}`;

/**
 * The app's sign-up, naming the plan the button came from. Sign-up and sign-in
 * stay in the app; the plan travels as `?plan=<id>`. The app does not read it
 * yet, and ignores it until it does.
 */
export const signupFor = (plan: 'free' | 'individual' | 'founding') => `${LINKS.appSignup}?plan=${plan}`;

export const PLANS: readonly Plan[] = [
  {
    id: 'free',
    name: 'Free',
    price: { amount: '$0' },
    forWhom: 'Write code in your language on your own computer, and share it with the world in your public repositories.',
    includes: [
      'The language packs, in every repository, public or private',
      'The command line, the VS Code extension and the MCP server',
      'Writing and committing code in your language in public repositories',
      'The Legesher Bridge API in standard mode, with the open language packs',
    ],
    cta: { label: 'Create an account', href: signupFor('free') },
    enhancedMode: false,
  },
  {
    id: 'individual',
    name: 'Individual',
    price: { amount: '$20', per: 'a month' },
    yearly: { amount: '$240', per: 'a year, paid up front' },
    forWhom: 'Bring your language to all of your own code, private repositories included, and let a model translate your names and comments too.',
    // The same three points the app's billing page lists, so the two agree.
    includes: [
      'Everything in Free',
      'Legesher on your private repositories, not only your public ones',
      'Model-assisted translation of names, comments and docstrings',
      'Higher limits on the Bridge API',
    ],
    cta: { label: 'Start with Individual', href: signupFor('individual') },
    enhancedMode: true,
    featured: true,
  },
  {
    id: 'team',
    name: 'Team and Enterprise',
    price: { label: 'Talk to us' },
    forWhom: 'Work together in private repositories, each person in their own language, or bring Legesher into your organization\'s own pipeline.',
    includes: [],
    comingWith: {
      heading: 'What Team adds',
      lead: 'Team is not open yet. Talk to us to be one of its first teams.',
      items: TEAM_ADDS,
    },
    note: 'Enterprise adds integration into your own repositories and pipeline, quoted for each organization and paid by invoice.',
    cta: { label: 'Talk to us', href: mailto('Legesher for my team') },
    enhancedMode: false,
  },
];

/**
 * The Founding Developer offer: a title and $71.68 off the first year of the
 * yearly plan, for the first hundred paid yearly customers in each language.
 * The number comes from 7,168, a count of the world's living languages. The
 * claim page in the account app opens the checkout with the discount applied;
 * its code is never published. The page gives the offer its own section, and
 * its button carries the enhanced-mode notice, because it buys Individual.
 */
export const FOUNDING = {
  title: 'Founding Developer',
  discount: '$71.68',
  listPrice: '$240',
  rate: '$168.32',
  seats: 100,
  headline: '$71.68 off your first year',
  why: "The world has more than 7,000 living languages, and Ethnologue's 26th edition counted 7,168. Legesher exists so people can write code in theirs. The founding offer carries that number: $71.68 off your first year.",
  points: [
    { lead: '$168.32 for your first year', text: "That is $71.68 off Individual's $240, paid up front." },
    {
      lead: '100 seats in each language',
      text: 'Open to the first 100 yearly customers in each language. Your seat is in the language you choose on your account.',
    },
    { lead: 'Your seat counts', text: 'Each seat shows which languages people want to code in, so we can see where support and funding are needed most.' },
    { lead: 'The title stays yours', text: 'You keep the Founding Developer title. From your second year, Individual is $240 a year.' },
  ],
  /** The line in the Individual card that points to the offer's section. */
  pointer: { label: 'Founding Developers get $71.68 off the first year', href: '#founding' },
  cta: { label: 'Claim a founding seat', href: signupFor('founding') },
} as const;

/**
 * The enhanced-mode notice (Regulation 10 of the DIFC Data Protection
 * Regulations), word for word. It shows, without a click, before every button
 * of a plan that includes enhanced mode. If the words change, the notice
 * register's version changes with them.
 */
export const ENHANCED_MODE_NOTICE = {
  lead: 'Includes enhanced mode, an AI feature.',
  body:
    "To translate your code's comments, text and names more accurately, that content is sent to our AI provider in the United States, and suggested translations come back to you. The provider doesn't train on it and deletes it within 30 days, and we don't keep it. Enhanced mode makes no decisions about you.",
  link: { label: 'How enhanced mode works', href: '/privacy#how-we-share' },
} as const;

/** The line under the plans. Legesher is the seller. */
export const PRICE_TERMS = 'Prices are in US dollars and exclude tax.';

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
    question: 'What is a Founding Developer?',
    answer:
      'Founding Developer is a title for the first 100 paid yearly customers in each language. You get $71.68 off your first year, so it costs $168.32; then Individual is $240 a year, and you keep the title. The language is the one you choose on your account, and it is set when you claim your seat.',
    link: { label: 'The founding offer', href: '#founding' },
  },
  {
    question: 'What happens if I cancel?',
    answer:
      'Your plan keeps working to the end of the period you paid for. Then your account moves to the Free plan. The code in your repositories keeps running. To avoid the next charge, cancel at least a day before your renewal date.',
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
 * Team is not on sale, so its column is marked not open, and the rows only
 * Team will have say Coming in its column and nothing in the others.
 */
export const COMING = 'Coming';

export const COMPARE: {
  lead: string;
  columns: readonly { name: string; note?: string }[];
  groups: readonly { title: string; rows: readonly CompareRow[] }[];
} = {
  lead: 'Everything in the Free and Individual columns works today. Team is not open yet: its column shows what it will include.',
  columns: [{ name: 'Free' }, { name: 'Individual' }, { name: 'Team', note: 'Not open yet' }],
  groups: [
    {
      title: 'Open source, no account needed',
      rows: [
        { feature: "The language packs: Python's keywords, built-ins and exception names in your language", detail: "Each pack gives Python's keywords, built-in functions and exception names in one human language. The packs are open source and free in any repository.", cells: [true, true, true] },
        { feature: 'The command line, including running code written in your language', detail: 'Translate a file between languages from your terminal, and run a program written in your language without converting it first.', cells: [true, true, true] },
        { feature: 'The VS Code extension and the language server', detail: 'Read and write Python in your language inside VS Code. The extension starts the language server on your computer.', cells: [true, true, true] },
        { feature: 'The MCP server on your computer, with its validation tools', detail: 'Gives an AI assistant on your computer tools to translate code and to check names and keywords against the language packs.', cells: [true, true, true] },
        { feature: 'The guard: a git filter and a pre-commit hook that commit your code in its stored form', detail: 'You write in your language, and each commit keeps the repository in its stored form, so everyone working in it shares the same code.', cells: [true, true, true] },
      ],
    },
    {
      title: 'Your code',
      rows: [
        { feature: 'Writing and committing code in your language', detail: "Write in your language and commit in the repository's stored form. Free covers public repositories, and Individual adds private ones.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: 'Translating with your own model key', detail: "Translate names and comments with a model, using a key from your own provider account.", cells: ['Public repositories', 'Public and private repositories', 'Public and private repositories'] },
        { feature: 'A legibility report on an existing codebase', detail: 'Shows, file by file, how much of an existing codebase the language packs cover, and what would still need translating.', cells: ['On your computer', 'On your computer and through the Bridge API', 'On your computer and through the Bridge API'] },
      ],
    },
    {
      title: 'Hosted by Legesher',
      rows: [
        { feature: 'The Bridge API in standard mode, with the open language packs', detail: "Localize Python over HTTP. Standard mode rewrites Python's own words into your language and leaves your names and strings as they are.", cells: [true, 'Higher limits', 'Highest limits'] },
        { feature: 'Model-assisted translation of names, comments and docstrings', detail: 'Enhanced mode: a model also translates your names, comments and docstrings, so much more of the file reads in your language.', cells: [false, true, true] },
        // Keys are not a plan difference (Madison, 27 Nov 2026): every plan gets
        // the same allowance, so a key per machine or project and a rotation
        // without downtime are open to everyone. Usage is what plans limit.
        { feature: 'API keys, one for each project or machine', detail: 'Make a separate key for each project, machine or CI job, so you can revoke or rotate one without breaking the rest.', cells: [true, true, true] },
      ],
    },
    {
      title: 'Your account',
      rows: [
        { feature: 'Sign in from the command line, VS Code and the MCP server', detail: 'Sign in with a code you approve in your browser. There is no key to copy.', cells: [true, true, true] },
        { feature: 'Your keys, usage and settings in one place', detail: "See your keys, this month's usage and your settings in your Legesher account.", cells: [true, true, true] },
        { feature: 'Billing, invoices and cancellation in your account', detail: 'Cancel or resume your plan, update your card and get your invoices from your account.', cells: [false, true, true] },
      ],
    },
    {
      title: 'For teams',
      rows: TEAM_ADDS.map((feature) => ({ feature, detail: TEAM_ADD_DETAILS[feature] ?? '', cells: [false, false, COMING] })),
    },
  ],
};
