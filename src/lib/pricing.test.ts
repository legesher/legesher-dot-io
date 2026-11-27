import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINKS } from './links';
import { COMING, COMPARE, CUSTOM, ENHANCED_MODE_NOTICE, FAQ, FOUNDING, OPEN_SOURCE, PLANS, PRICE_TERMS, TEAM_ADDS } from './pricing';

// Guards for /pricing (CORE-2098). pricing.ts holds every plan fact the page
// shows; these tests pin what it may say, so a price, a plan or a promise
// cannot reach the public page by an edit to one file alone.

// The plans the pricing source of truth names, in the order the page shows them.
// Team and Enterprise share one column: one price structure, sold through a conversation.
const PLAN_NAMES = ['Free', 'Individual', 'Team and Enterprise'];

// The only figures the page may show: Free, the Individual plan monthly and
// yearly, and the Founding Developer offer (its discount and the first year it
// leaves). Team, Enterprise and custom work carry no figure. A new figure is a
// pricing decision and changes here on purpose, never as a side effect.
const ALLOWED_FIGURES = new Set(['$0', '$20', '$240', '$71.68', '$168.32']);

// Words that must never reach this page. The founding offer is public, but the
// standing yearly discount after a language's first hundred seats is not
// (7.168%, $222.80, or its 1,720 cents); discount codes never are. Legesher is the
// seller, so the payment processor is not named. Nothing public mentions a
// free map or reader.
const FORBIDDEN: ReadonlyArray<readonly [string, RegExp]> = [
  ['the standing discount', /7\.168|222\.80|\b1,?720\b/],
  ['a discount code', /\b(?:discount|coupon|promo)\s+code\b/i],
  ['the payment processor by name', /\bPolar\b/i],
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
const visitorText = JSON.stringify({ PLANS, FAQ, FOUNDING, OPEN_SOURCE, COMPARE, CUSTOM, ENHANCED_MODE_NOTICE, PRICE_TERMS });

// A figure ends at its last digit, so the comma or full stop after it is not part of it.
const figures = (text: string) => new Set(text.match(/\$\s?\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []);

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
  it("describes what Individual includes in the account app's own words", () => {
    const individual = PLANS.find((plan) => plan.id === 'individual');
    expect(individual?.includes).toEqual([
      'Everything in Free',
      'Legesher on your private repositories, not only your public ones',
      'Model-assisted translation of names, comments and docstrings',
      'Higher limits on the Bridge API',
    ]);
  });

  // Pricing source of truth: the first 100 paid yearly customers in each
  // language get $71.68 off the first year, then pay the yearly price.
  it('states the Founding Developer offer as the source of truth sets it', () => {
    const cents = (figure: string) => Math.round(Number(figure.replace(/[$,]/g, '')) * 100);
    expect(FOUNDING.discount).toBe('$71.68');
    expect(FOUNDING.listPrice).toBe('$240');
    expect(cents(FOUNDING.listPrice) - cents(FOUNDING.discount)).toBe(cents(FOUNDING.rate));
    expect(FOUNDING.seats).toBe(100);
    expect(FOUNDING.headline).toContain(FOUNDING.discount);
    const points = FOUNDING.points.map((point) => `${point.lead}. ${point.text}`).join(' ');
    expect(points).toContain(`first ${FOUNDING.seats} yearly customers in each language`);
    expect(points).toContain(`${FOUNDING.listPrice} a year`);
    const yearly = PLANS.find((plan) => plan.id === 'individual')?.yearly;
    expect(yearly?.amount).toBe(FOUNDING.listPrice);
    expect(yearly?.per).toMatch(/^a year\b/);
  });

  it('lists what Team will add under its own heading, never as included', () => {
    const team = PLANS.find((plan) => plan.id === 'team');
    expect(team?.includes).toEqual([]);
    expect(team?.comingWith?.items.length).toBeGreaterThan(0);
    expect(team?.comingWith?.lead).toMatch(/^Team is not open yet\./);
  });

  it('marks Team not open in the table, and its own rows Coming, never included', () => {
    const team = COMPARE.columns.findIndex((column) => column.name === 'Team');
    expect(team).toBeGreaterThan(-1);
    expect(COMPARE.columns[team].note).toBe('Not open yet');
    const comingRows = COMPARE.groups.flatMap((group) => group.rows).filter((row) => row.cells.includes(COMING));
    expect(comingRows.map((row) => row.feature)).toEqual([...TEAM_ADDS]);
    for (const row of comingRows) {
      expect(row.cells[team], row.feature).toBe(COMING);
      expect(row.cells.filter((cell) => cell !== false).length, row.feature).toBe(1);
    }
  });

  // Keys are a security habit, not a plan feature: every plan gets the same
  // allowance, and only usage separates the plans.
  it('never sells more keys as a plan difference', () => {
    // Any wording that sells a bigger allowance: more, extra, additional, or a count.
    expect(visitorText).not.toMatch(/\b(?:more|extra|additional|\d+)\s+(?:API\s+)?keys\b/i);
    const keys = COMPARE.groups.flatMap((group) => group.rows).find((row) => /API keys/.test(row.feature));
    expect(keys?.cells.every((cell) => cell === true)).toBe(true);
  });

  // Each row says what the feature means on hover and focus (the Ramp-style
  // table, 27 Nov 2026), so a row added without one would show an empty tip.
  it('explains every feature row in a sentence of its own', () => {
    for (const row of COMPARE.groups.flatMap((group) => group.rows)) {
      expect(row.detail.trim().length, row.feature).toBeGreaterThan(20);
      expect(row.detail, row.feature).toMatch(/\.$/);
      expect(row.detail, row.feature).not.toBe(row.feature);
    }
  });

  it('fills every feature row for every column', () => {
    for (const group of COMPARE.groups) {
      expect(group.rows.length, group.title).toBeGreaterThan(0);
      for (const row of group.rows) expect(row.cells.length, row.feature).toBe(COMPARE.columns.length);
    }
  });

  // Free, Individual and the founding offer: one "Get Started" to the app's
  // sign-up page. Team and Enterprise is Custom, with Contact Sales.
  it('sends the self-serve plans to sign-up with Get Started, and Team and Enterprise to sales', () => {
    const selfServe = [...PLANS.filter((plan) => plan.id !== 'team').map((plan) => plan.cta), FOUNDING.cta];
    expect(selfServe).toHaveLength(3);
    for (const cta of selfServe) expect(cta).toEqual({ label: 'Get Started', href: LINKS.appSignup });
    const team = PLANS.find((plan) => plan.id === 'team');
    expect(team?.price).toEqual({ label: 'Custom' });
    expect(team?.cta.label).toBe('Contact Sales');
    expect(team?.cta.href).toMatch(/^mailto:hello@legesher\.com\?/);
    // Custom work is a conversation, not a sign-up.
    expect(CUSTOM.cta.href).toMatch(/^mailto:hello@legesher\.com\?/);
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

  /** The notice in full before the first plan button of `scope`, visible without a click. */
  const expectNoticeBeforeButtons = (whole: string) => {
    const buttons = [...whole.matchAll(/data-plan-cta="/g)].map((m) => m.index ?? -1);
    expect(buttons.length, 'the plan buttons').toBeGreaterThan(0);
    const card = whole.slice(0, Math.min(...buttons));
    const at = card.indexOf('data-enhanced-mode-notice');
    expect(at, 'the notice').toBeGreaterThan(-1);
    expect(textOf(`<x ${card.slice(at)}`)).toContain(NOTICE_TEXT);
    // Visible without a click: no <details> before the button, and no tag from
    // the scope's start through the notice's own tag (its ancestors among
    // them) is hidden, screen-reader only or invisible.
    const upToNotice = card.slice(0, card.indexOf('>', at) + 1);
    expect(card).not.toMatch(/<details\b/);
    const concealing = (upToNotice.match(/<[a-z][^>]*>/gi) ?? []).filter((tag) =>
      // A class counts first, last or alone, and with a variant prefix (max-md:hidden).
      /\shidden(?:[\s>=]|$)|class="(?:[^"]*\s)?(?:[a-z0-9-]+:)*(?:hidden|sr-only|invisible)(?=[\s"])/i.test(tag),
    );
    expect(concealing).toEqual([]);
  };

  // Every plan with a price above zero, not only those flagged in pricing.ts,
  // so dropping the flag cannot drop the check.
  it.each(PLANS.filter((plan) => plan.enhancedMode || ('amount' in plan.price && plan.price.amount !== '$0')).map((plan) => plan.id))(
    'shows the enhanced-mode notice in full, before every %s button, in the same card',
    (id) => {
      const start = main.search(new RegExp(`<li[^>]*aria-labelledby="plan-${id}"`));
      expect(start, 'the plan card').toBeGreaterThan(-1);
      // The card runs to the next plan card, or to the end of the plans.
      const next = main.slice(start + 1).search(/<li[^>]*aria-labelledby="plan-|<\/section>/);
      expectNoticeBeforeButtons(main.slice(start, start + 1 + next));
    },
  );

  // The founding seat buys Individual, which includes enhanced mode.
  it('shows the enhanced-mode notice in full before the founding button, in its section', () => {
    const start = main.search(/<section[^>]*id="founding"/);
    expect(start, 'the founding section').toBeGreaterThan(-1);
    const end = main.indexOf('</section>', start);
    const section = main.slice(start, end);
    expect(section).toContain('data-plan-cta="founding"');
    expectNoticeBeforeButtons(section);
  });

  it('sends every founding button through the founding section only', () => {
    const start = main.search(/<section[^>]*id="founding"/);
    const end = main.indexOf('</section>', start);
    const outside = main.slice(0, start) + main.slice(end);
    expect(outside).not.toContain('data-plan-cta="founding"');
  });

  it('links every in-site section it names to a section that exists', () => {
    const anchored = [...main.matchAll(/href="(\/[a-z-]*)#([a-z0-9-]+)"/g)].map(([, path, id]) => ({ path, id }));
    expect(anchored.length).toBeGreaterThan(0);
    const missing = anchored.filter(({ path, id }) => {
      const file = [`${path.slice(1)}/index.html`, `${path.slice(1)}.html`].map((p) => join(output, p)).find(existsSync);
      return !file || !new RegExp(`\\bid="${id}"`).test(readFileSync(file, 'utf-8'));
    });
    expect(missing.map(({ path, id }) => `${path}#${id}`)).toEqual([]);
  });

  it('gives the founding offer its own section, after the plans, pointed to from the Individual card', () => {
    expect(main.match(/data-founding-offer/g)?.length).toBe(1);
    const offer = main.search(/<section[^>]*id="founding"[^>]*data-founding-offer/);
    expect(offer).toBeGreaterThan(main.indexOf('id="plans"'));
    const individual = main.search(/<li[^>]*aria-labelledby="plan-individual"/);
    const team = main.search(/<li[^>]*aria-labelledby="plan-team"/);
    const pointer = main.indexOf('href="#founding"', individual);
    expect(pointer).toBeGreaterThan(individual);
    expect(pointer).toBeLessThan(team);
  });

  it('marks the Team column not open in the table head', () => {
    const head = main.slice(main.indexOf('<thead'), main.indexOf('</thead>'));
    expect(textOf(head)).toContain('Team Not open yet');
  });
});
