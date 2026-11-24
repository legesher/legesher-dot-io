import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINKS } from './links';
import { ENHANCED_MODE_NOTICE, FAQ, FREE_FOREVER, PLANS, SELLER_LINE } from './pricing';

// Guards for /pricing (CORE-2098). pricing.ts holds every plan fact the page
// shows; these tests pin what it may say, so a price, a plan or a promise
// cannot reach the public page by an edit to one file alone.

// The plans the pricing source of truth names, in the order the page shows them.
const PLAN_NAMES = ['Free', 'Individual', 'Team', 'Enterprise'];

// The only figures the page may show: Free, and the Individual plan's monthly
// price. The app sells Individual monthly only, so no yearly figure appears;
// Team and Enterprise carry no figure. A new figure is a pricing decision and
// changes here on purpose, never as a side effect.
const ALLOWED_FIGURES = new Set(['$0', '$20']);

// Words that must never reach this page. The founding offer and the standing
// language discount are private (their only door is in the app), and so is any
// yearly price while the app sells monthly only. Nothing public mentions a
// free map or reader.
const FORBIDDEN: ReadonlyArray<readonly [string, RegExp]> = [
  ['the founding offer', /\bfounding\b/i],
  ['a yearly price or plan', /\b(?:yearly|annual(?:ly)?|per year|a year|\/\s?(?:yr|year))\b/i],
  ['the yearly list price', /\$?\b240\b/],
  ['an offer amount', /71\.68|7\.168|168\.32|222\.80/],
  ['beta', /\bbeta\b/i],
  ['a free map or reader', /\bfree\s+(?:map|reader|reading)\b/i],
  ['an em dash', /—|&mdash;|&#8212;|&#x2014;/i],
];

// The one address this page names: plans and commercial questions.
const ALLOWED_ADDRESSES = new Set(['hello@legesher.com']);
const ANY_ADDRESS = /\b[a-z0-9._-]+@legesher\.(?:com|io)\b/gi;

// The enhanced-mode notice, word for word as decided for Regulation 10. A
// change to these words also changes the notice register's version.
const NOTICE_TEXT =
  "Includes enhanced mode, an AI feature. To translate your code's comments, text and names more accurately, that content is sent to our AI provider in the United States, and suggested translations come back to you. The provider doesn't train on it and deletes it within 30 days, and we don't keep it. Enhanced mode makes no decisions about you. How enhanced mode works";

/** Every string the page renders from pricing.ts, comments excluded. */
const visitorText = JSON.stringify({ PLANS, FAQ, FREE_FOREVER, ENHANCED_MODE_NOTICE, SELLER_LINE });

const figures = (text: string) => new Set(text.match(/\$\s?\d[\d,.]*/g) ?? []);

describe('pricing.ts', () => {
  it('names exactly the plans of the pricing source of truth, in order', () => {
    expect(PLANS.map((plan) => plan.name)).toEqual(PLAN_NAMES);
  });

  it('shows only the decided figures', () => {
    expect([...figures(visitorText)].sort()).toEqual([...ALLOWED_FIGURES].sort());
  });

  it('gives a figure only to Free and Individual', () => {
    const priced = PLANS.filter((plan) => 'amount' in plan.price).map((plan) => plan.name);
    expect(priced).toEqual(['Free', 'Individual']);
  });

  it.each(FORBIDDEN)('never says %s', (_rule, pattern) => {
    expect(visitorText).not.toMatch(pattern);
  });

  it('names no address but hello@', () => {
    const found = new Set((visitorText.match(ANY_ADDRESS) ?? []).map((a) => a.toLowerCase()));
    expect([...found].filter((a) => !ALLOWED_ADDRESSES.has(a))).toEqual([]);
  });

  it('carries the enhanced-mode notice on every plan with a price above zero', () => {
    const paid = PLANS.filter((plan) => 'amount' in plan.price && plan.price.amount !== '$0');
    expect(paid.length).toBeGreaterThan(0);
    for (const plan of paid) expect(plan.enhancedMode, plan.name).toBe(true);
  });

  it('keeps the enhanced-mode notice word for word, linked to the Privacy Policy', () => {
    const { lead, body, link } = ENHANCED_MODE_NOTICE;
    expect(`${lead} ${body} ${link.label}`).toBe(NOTICE_TEXT);
    expect(link.href.split('#')[0]).toBe('/privacy');
  });

  // The account app's billing page lists these words for the plan it sells;
  // the two must agree, so a change on one side fails here until the other follows.
  it("describes Individual in the account app's own words", () => {
    const individual = PLANS.find((plan) => plan.id === 'individual');
    expect(individual?.includes).toEqual([
      'Everything in Free',
      'Legesher on your private repositories, not only your public ones',
      'Model-assisted translation of names, comments and docstrings',
      'Higher limits on the Translation API, and more keys',
    ]);
    expect(individual?.note).toBe('Billed monthly. Cancel any time; the plan runs to the end of the month you paid for.');
    expect(SELLER_LINE).toBe('Polar is the seller: its name is on your card statement and on the receipt it emails you.');
  });

  it('sends each plan to the place that sells it', () => {
    const cta = Object.fromEntries(PLANS.map((plan) => [plan.id, plan.cta.href]));
    // Each priced plan goes to the app's sign-up and names itself there.
    expect(cta.free).toBe(`${LINKS.appSignup}?plan=free`);
    expect(cta.individual).toBe(`${LINKS.appSignup}?plan=individual`);
    expect(cta.team).toMatch(/^mailto:hello@legesher\.com\?/);
    expect(cta.enterprise).toMatch(/^mailto:hello@legesher\.com\?/);
  });
});

// The same rules on what the build produced, so markup in pricing.astro is
// held to them too. CI builds before it tests; locally the suite skips, by
// name, until `npm run build` has run.
const output = join(import.meta.dirname, '..', '..', '.vercel', 'output', 'static');
const builtPage = ['pricing/index.html', 'pricing.html'].map((p) => join(output, p)).find(existsSync);
const suite = builtPage || process.env.CI ? describe : describe.skip;

const decode = (html: string) =>
  html
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ');

/** The text a visitor reads: no head, scripts, styles, comments or tags. */
const textOf = (html: string) =>
  decode(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<head[\s>][\s\S]*?<\/head>/i, '')
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();

suite('the built /pricing page (needs npm run build)', () => {
  const html = builtPage ? readFileSync(builtPage, 'utf-8') : '';
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const text = textOf(main);

  it('exists', () => {
    expect(builtPage).toBeTruthy();
  });

  it('shows only the decided figures', () => {
    expect([...figures(text)].sort()).toEqual([...ALLOWED_FIGURES].sort());
  });

  it.each(FORBIDDEN)('never says %s', (_rule, pattern) => {
    expect(decode(main.replace(/<!--[\s\S]*?-->/g, ''))).not.toMatch(pattern);
  });

  it('names no address but hello@', () => {
    const found = new Set((decode(main).match(ANY_ADDRESS) ?? []).map((a) => a.toLowerCase()));
    expect([...found].filter((a) => !ALLOWED_ADDRESSES.has(a))).toEqual([]);
  });

  // Every plan with a price above zero, not only those flagged in pricing.ts,
  // so dropping the flag cannot drop the check.
  it.each(PLANS.filter((plan) => plan.enhancedMode || ('amount' in plan.price && plan.price.amount !== '$0')).map((plan) => plan.id))(
    'shows the enhanced-mode notice in full, before the %s button, in the same card',
    (id) => {
      const start = main.search(new RegExp(`<li[^>]*aria-labelledby="plan-${id}"`));
      const button = main.indexOf(`data-plan-cta="${id}"`, start);
      expect(start, 'the plan card').toBeGreaterThan(-1);
      expect(button, 'the plan button').toBeGreaterThan(start);
      const card = main.slice(start, button);
      const at = card.indexOf('data-enhanced-mode-notice');
      expect(at, 'the notice').toBeGreaterThan(-1);
      expect(textOf(`<x ${card.slice(at)}`)).toContain(NOTICE_TEXT);
      // Visible without a click: no <details> in the card, and no tag from the
      // card's start through the notice's own tag (its ancestors among them) is
      // hidden, screen-reader only or invisible.
      const upToNotice = card.slice(0, card.indexOf('>', at) + 1);
      expect(card).not.toMatch(/<details\b/);
      const concealing = (upToNotice.match(/<[a-z][^>]*>/gi) ?? []).filter((tag) =>
        // A class counts first, last or alone, and with a variant prefix (max-md:hidden).
        /\shidden(?:[\s>=]|$)|class="(?:[^"]*\s)?(?:[a-z0-9-]+:)*(?:hidden|sr-only|invisible)(?=[\s"])/i.test(tag),
      );
      expect(concealing).toEqual([]);
    },
  );

  it('links every in-site section it names to a section that exists', () => {
    const anchored = [...main.matchAll(/href="(\/[a-z-]*)#([a-z0-9-]+)"/g)].map(([, path, id]) => ({ path, id }));
    expect(anchored.length).toBeGreaterThan(0);
    const missing = anchored.filter(({ path, id }) => {
      const file = [`${path.slice(1)}/index.html`, `${path.slice(1)}.html`].map((p) => join(output, p)).find(existsSync);
      return !file || !new RegExp(`\\bid="${id}"`).test(readFileSync(file, 'utf-8'));
    });
    expect(missing.map(({ path, id }) => `${path}#${id}`)).toEqual([]);
  });
});
