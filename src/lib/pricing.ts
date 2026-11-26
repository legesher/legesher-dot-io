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
// - Any yearly discount other than the founding rate, and any discount code.
//   The founding rate is public; its code is not, and the claim page in the
//   account app is the only way to it.
// - No figure for Team or Enterprise. Team is not on sale yet and has no
//   price; Enterprise is quoted for each organization.
// - No feature a customer cannot use today. COMPARE lists live features only.
import { LINKS } from './links';

/** A price as a visitor reads it: the amount and what it is per. */
export type Price = { amount: string; per?: string } | { label: string };

export type Plan = {
  id: 'free' | 'individual' | 'team';
  /** The plan's name, as the app and the Terms of Service name it. */
  name: string;
  price: Price;
  /** A second way to pay for the same plan, shown under the price. */
  alternatePrice?: string;
  /** Who the plan is for, in one sentence. */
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
    forWhom: 'For your public repositories.',
    includes: [
      'The language packs, in every repository, public or private',
      'The command line, the VS Code extension and the MCP server',
      'Writing and committing code in your language in public repositories',
      'The Translation API in standard mode, with the open language packs',
    ],
    cta: { label: 'Create an account', href: signupFor('free') },
    enhancedMode: false,
  },
  {
    id: 'individual',
    name: 'Individual',
    price: { amount: '$20', per: 'a month' },
    alternatePrice: 'Or $240 a year, paid up front.',
    forWhom: 'For one person, on public and private repositories.',
    // The same three points the app's billing page lists, so the two agree.
    includes: [
      'Everything in Free',
      'Legesher on your private repositories, not only your public ones',
      'Model-assisted translation of names, comments and docstrings',
      'Higher limits on the Translation API, and more keys',
    ],
    note: 'Cancel any time; your plan runs to the end of the period you paid for.',
    cta: { label: 'Start with Individual', href: signupFor('individual') },
    enhancedMode: true,
    featured: true,
  },
  {
    id: 'team',
    name: 'Team and Enterprise',
    price: { label: 'Talk to us' },
    forWhom: 'For a private repository that more than one person works in, and for organizations that need Legesher in their own pipeline.',
    includes: [],
    comingWith: {
      heading: 'What Team adds',
      lead: 'Team is not open yet. Talk to us to be one of its first teams.',
      items: [
        'The shared map, for everyone in the repository',
        'An organization glossary and private registry entries',
        'Governance for new terms, with review and merge',
        'Verification and audit reports for the whole team',
        'Review in your language, for reviewers who do not write code',
      ],
    },
    note: 'Enterprise adds integration into your own repositories and pipeline, quoted for each organization and paid by invoice.',
    cta: { label: 'Talk to us', href: mailto('Legesher for my team') },
    enhancedMode: false,
  },
];

/**
 * The Founding Developer offer: a title and a first-year rate for the first
 * hundred paid yearly customers in each language. The claim page in the
 * account app opens the checkout with the rate applied; its code is never
 * published.
 */
export const FOUNDING = {
  title: 'Founding Developer',
  rate: '$168.32',
  per: 'for your first year',
  seats: 100,
  summary: 'For the first 100 yearly customers in each language. After your first year, $240 a year.',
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
  link: { label: 'How enhanced mode works', href: '/privacy#your-code' },
} as const;

/** The line under the plans. Legesher is the seller. */
export const PRICE_TERMS = 'Prices are in US dollars and exclude tax.';

/** The open-source products every plan is built on, with the icon each card shows. */
export const OPEN_SOURCE: readonly { icon: 'languages' | 'terminal' | 'connect'; title: string; text: string }[] = [
  {
    icon: 'languages',
    title: 'The language packs',
    text: "Each pack gives Python's keywords, built-ins and exception names a consistent, reliable form in one language, so you can code in your heart language. Free in every repository, public or private.",
  },
  {
    icon: 'terminal',
    title: 'The command line and the VS Code extension',
    text: 'The command line and the VS Code extension are where you bring your ideas to life. Write code in your language in VS Code, and run it with the command line. Both run on your computer with the open language packs.',
  },
  {
    icon: 'connect',
    title: 'The MCP server',
    text: 'The MCP server connects AI assistants and other tools to Legesher, so what they build comes out in your language. It runs on your computer with no account. Some capabilities need a Legesher account.',
  },
];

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
      'Founding Developer is a title for the first 100 paid yearly customers in each language. You pay $168.32 for your first year, then $240 a year, and you keep the title. The language is the one you choose on your account, and it is set when you claim your seat.',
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

/**
 * Every feature, plan by plan. Live features only: a row joins when the feature
 * works for a customer on production, and limits stay off the page while they
 * are internal ceilings. Team is not on sale, so it has no column yet.
 */
export const COMPARE: {
  lead: string;
  columns: readonly string[];
  groups: readonly { title: string; rows: readonly { feature: string; cells: readonly Cell[] }[] }[];
} = {
  lead: 'Everything in this table works today. New features join it when they ship.',
  columns: ['No account', 'Free', 'Individual'],
  groups: [
    {
      title: 'Open source',
      rows: [
        { feature: "The language packs: Python's keywords, built-ins and exception names in your language", cells: [true, true, true] },
        { feature: 'The command line, including running code written in your language', cells: [true, true, true] },
        { feature: 'The VS Code extension and the language server', cells: [true, true, true] },
        { feature: 'The MCP server on your computer, with its validation tools', cells: [true, true, true] },
        { feature: 'The guard: a git filter and a pre-commit hook that commit your code in its stored form', cells: [true, true, true] },
        { feature: 'Writing and committing code in your language', cells: ['Public repositories', 'Public repositories', 'Public and private repositories'] },
        { feature: 'Translating with your own model key', cells: ['Public repositories', 'Public repositories', 'Public and private repositories'] },
        { feature: 'A legibility report on an existing codebase', cells: ['On your computer', 'On your computer', 'On your computer and through the Translation API'] },
      ],
    },
    {
      title: 'Hosted by Legesher',
      rows: [
        { feature: 'The Translation API in standard mode, with the open language packs', cells: ['Trial limits', true, 'Higher limits'] },
        { feature: 'Model-assisted translation of names, comments and docstrings', cells: [false, false, true] },
        { feature: 'API keys', cells: [false, true, 'More keys'] },
      ],
    },
    {
      title: 'Your account',
      rows: [
        { feature: 'Sign in from the command line, VS Code and the MCP server', cells: [false, true, true] },
        { feature: 'Your keys, usage and settings in one place', cells: [false, true, true] },
        { feature: 'Billing, invoices and cancellation in your account', cells: [false, false, true] },
      ],
    },
  ],
};
