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
// - No yearly price. The app sells the Individual plan monthly only; every
//   yearly purchase carries an offer tied to the buyer's language, and that
//   offer is never shown on a public page.
// - No figure for Team or Enterprise. Team is not on sale yet and has no
//   price; Enterprise is quoted for each organization.
import { LINKS } from './links';

/** A price as a visitor reads it: the amount and what it is per. */
export type Price = { amount: string; per?: string } | { label: string };

export type Plan = {
  id: 'free' | 'individual' | 'team' | 'enterprise';
  /** The plan's name, as the app and the Terms of Service name it. */
  name: string;
  price: Price;
  /** Who the plan is for, in one sentence. */
  forWhom: string;
  /** What the plan includes. Shipped features only, in the present tense. */
  includes: readonly string[];
  /** A short line under the list: how it is billed, or why it is not sold yet. */
  note?: string;
  cta: { label: string; href: string };
  /** The plan includes enhanced mode, so its card carries the AI notice before the button. */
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
export const signupFor = (plan: 'free' | 'individual') => `${LINKS.appSignup}?plan=${plan}`;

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
    forWhom: 'For one person, on public and private repositories.',
    // The same three points the app's billing page lists, so the two agree.
    includes: [
      'Everything in Free',
      'Legesher on your private repositories, not only your public ones',
      'Model-assisted translation of names, comments and docstrings',
      'Higher limits on the Translation API, and more keys',
    ],
    note: 'Billed monthly. Cancel any time; the plan runs to the end of the month you paid for.',
    cta: { label: 'Start with Individual', href: signupFor('individual') },
    enhancedMode: true,
    featured: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: { label: 'Talk to us' },
    forWhom: 'For a private repository that more than one person works in.',
    includes: [],
    note: 'Team is not on sale yet. Tell us about your team and the languages it works in.',
    cta: { label: 'Talk to us', href: mailto('Legesher for my team') },
    enhancedMode: false,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: { label: 'Talk to us' },
    forWhom: 'For an organization that needs Legesher built into its own repositories and pipeline.',
    includes: [],
    note: 'Priced for each organization and paid by invoice.',
    cta: { label: 'Talk to us', href: mailto('Legesher Enterprise') },
    enhancedMode: false,
  },
];

/**
 * The enhanced-mode notice (Regulation 10 of the DIFC Data Protection
 * Regulations), word for word. It shows, without a click, before the button of
 * every plan that includes enhanced mode. If the words change, the notice
 * register's version changes with them.
 */
export const ENHANCED_MODE_NOTICE = {
  lead: 'Includes enhanced mode, an AI feature.',
  body:
    "To translate your code's comments, text and names more accurately, that content is sent to our AI provider in the United States, and suggested translations come back to you. The provider doesn't train on it and deletes it within 30 days, and we don't keep it. Enhanced mode makes no decisions about you.",
  link: { label: 'How enhanced mode works', href: '/privacy#your-code' },
} as const;

/** The merchant of record, in the app's words. */
export const SELLER_LINE = 'Polar is the seller: its name is on your card statement and on the receipt it emails you.';

/** What stays free whatever plan you are on. */
export const FREE_FOREVER: readonly { title: string; text: string }[] = [
  {
    title: 'The language packs',
    text: 'Free in every repository, public or private, under the Apache-2.0 license.',
  },
  {
    title: 'The command line and the VS Code extension',
    text: 'Free forever. They run on your computer with the open language packs.',
  },
  {
    title: 'The MCP server',
    text: 'Free and open source. It runs on your computer with no account. Some capabilities need a Legesher account on the hosted instance.',
  },
  {
    title: 'Your code stays yours',
    text: 'Code you send to Legesher is not used to train models.',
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
    question: 'What happens if I cancel?',
    answer:
      'Your plan keeps working to the end of the period you paid for. Then your account moves to the Free plan. Nothing is deleted, and the code in your repositories keeps running.',
    link: { label: 'Canceling and refunds', href: '/terms#refunds' },
  },
  {
    question: 'Who takes the payment?',
    answer: `${SELLER_LINE} Prices are in US dollars and exclude tax.`,
    link: { label: 'Payments', href: '/terms#payments' },
  },
  {
    question: 'What does each plan include?',
    answer: 'The Terms of Service describe the plans, their limits and what happens when you reach one.',
    link: { label: 'Plans', href: '/terms#plans' },
  },
];
