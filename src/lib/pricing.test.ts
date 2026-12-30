import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripHtmlComments, stripTags } from './html-text';
import { LINKS } from './links';
import { BILLING, COMPARE, FAQ, FOUNDING, INVITATION, LEAD_IN, LEAD_IN_LINES, PLANS, PRICE_TERMS, REQUESTS_PER_MINUTE, SEE_FEATURES, TEAM_ADDS, TEAM_LINE_IN_TABLE, TECH_LAYER_PARTS, NATURAL_LANGUAGE_COUNT, type Cell } from './pricing';
import packSamples from './pack-samples.json';
import { runInNewContext } from 'node:vm';

// Guards for /pricing (CORE-2098). pricing.ts holds every plan fact the page
// shows; these tests pin what it may say, so a price, a plan or a promise
// cannot reach the public page by an edit to one file alone.

// The plans the pricing source of truth names, in the order the page shows them.
// Team and Enterprise share one column: one price structure, sold through a conversation.
const PLAN_NAMES = ['Community', 'Pro', 'Team and Enterprise'];

// The only figures the page may show: Community, the Pro plan monthly and
// yearly, and the Founding Member offer (its discount and the first year it
// leaves). Team, Enterprise and custom work carry no figure. A new figure is a
// pricing decision and changes here on purpose, never as a side effect.
const ALLOWED_FIGURES = new Set(['$0', '$20', '$25', '$240', '$71.68', '$168.32']);

// Words that must never reach this page. The founding offer is public and is
// the only discount besides the annual rate (4 Dec 2026). A standing annual
// discount (7.168%, $222.80, or its 1,720 cents) is not offered and must not
// appear, and no discount code is ever published. Legesher is the seller, so
// the payment processor is not named. Nothing public mentions a free map or
// reader.
const FORBIDDEN: ReadonlyArray<readonly [string, RegExp]> = [
  ['the standing discount', /7\.168|222\.80|\b1,?720\b/],
  ['a discount code', /\b(?:discount|coupon|promo)\s+code\b/i],
  ['the payment processor by name', /\bPolar\b/i],
  ['beta', /\bbeta\b/i],
  ['a free map or reader', /\bfree\s+(?:map|reader|reading)\b/i],
  ['an em dash', /—|&mdash;|&#8212;|&#x2014;/i],
  // 30 Nov 2026: the paid self-serve plan is named Pro on the page.
  ['the old plan name Individual', /\bIndividual\b/],
];

// The one address this page names: plans and commercial questions.
const ALLOWED_ADDRESSES = new Set(['hello@legesher.com']);
const ANY_ADDRESS = /\b[a-z0-9._-]+@legesher\.(?:com|io)\b/gi;

/** Every string the page renders from pricing.ts, comments excluded. */
/** A cell's mark or words, without the note under it. */
const valueOf = (cell: Cell) => (typeof cell === 'object' ? cell.value : cell);

const visitorText = JSON.stringify({ PLANS, FAQ, FOUNDING, BILLING, LEAD_IN, INVITATION, COMPARE, PRICE_TERMS });
// The subtitle's idiom (3 Dec 2026), the one "translation" the page allows.
const withoutIdiom = (text: string) => text.replace(/\blost in translation\b/, '');

// A figure ends at its last digit, so the comma or full stop after it is not part of it.
const figures = (text: string) => new Set(text.match(/\$\s?\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []);

describe('pricing.ts', () => {
  it('names exactly the plans of the pricing source of truth, in order', () => {
    expect(PLANS.map((plan) => plan.name)).toEqual(PLAN_NAMES);
  });

  // Every figure shown is a decided one, and the four prices always show.
  // 2 Dec 2026: the Founding Member answer no longer states the
  // first-year rate or the price after it.
  it('shows only the decided figures', () => {
    const shown = figures(visitorText);
    for (const figure of shown) expect(ALLOWED_FIGURES.has(figure), figure).toBe(true);
    for (const figure of ['$0', '$20', '$25', '$71.68']) expect(shown.has(figure), figure).toBe(true);
  });

  it('gives a figure only to Community and Pro', () => {
    const priced = PLANS.filter((plan) => 'amount' in plan.price).map((plan) => plan.name);
    expect(priced).toEqual(['Community', 'Pro']);
  });

  it.each(FORBIDDEN)('never says %s', (_rule, pattern) => {
    expect(visitorText).not.toMatch(pattern);
  });

  it('names no address but hello@', () => {
    const found = new Set((visitorText.match(ANY_ADDRESS) ?? []).map((a) => a.toLowerCase()));
    expect([...found].filter((a) => !ALLOWED_ADDRESSES.has(a))).toEqual([]);
  });

  // Enhanced mode is a row in the plan breakdown, with no notice on the cards
  // (27 Nov 2026). Community has no model-assisted translation.
  // 2 Dec 2026: named as the Legesher Bridge API's enhanced mode.
  it('lists enhanced mode as a row of the plan breakdown, off on Community', () => {
    // 2 Dec 2026: the table shows what enhanced mode gives.
    const rows = COMPARE.groups.flatMap((group) => group.rows).filter((row) => row.feature === 'Identifier names');
    expect(rows).toHaveLength(1);
    const free = COMPARE.columns.findIndex((column) => column.name === 'Community');
    const individual = COMPARE.columns.findIndex((column) => column.name === 'Pro');
    expect(rows[0].cells[free]).toBe(false);
    expect(rows[0].cells[individual]).toBe(true);
  });

  // The account app's billing page lists these words for the plan it sells,
  // and follows this wording (30 Nov 2026: a formal feature list).
  it("describes what Pro includes in the words the account app will use", () => {
    const individual = PLANS.find((plan) => plan.id === 'individual');
    expect(individual?.includes).toEqual([
      'Available for Private Repositories',
      'Increased usage of the Legesher Bridge API',
      'Enhanced mode',
      'Early access to advanced Legesher features',
    ]);
    expect(individual?.notes).toEqual({ 'Enhanced mode': 'Names, comments, and docstrings in your language' });
    // 2 Dec 2026: the Bridge API's modes by name, standard on Community.
    expect(PLANS.find((plan) => plan.id === 'free')?.notes).toEqual({ 'Standard mode': 'Legesher Language Packs integration for Python', 'Legesher tech layer': TECH_LAYER_PARTS });
  });

  // 30 Nov 2026: the cards and the table state the Bridge API's
  // requests per minute, the hosted plan table's runtime values.
  it('states the Bridge API requests per minute in the table, not on the cards', () => {
    expect(REQUESTS_PER_MINUTE).toEqual({ free: 60, individual: 300, team: 1000 });
    // 30 Nov 2026: the cards say limited and increased usage, and the
    // figures live in the table only.
    const cards = JSON.stringify(PLANS.map((plan) => [plan.includes, plan.notes ?? {}]));
    expect(cards).not.toMatch(/requests per minute|\bper minute\b/);
    // 2 Dec 2026: one row of requests per minute across the plans.
    // Team's custom usage is its own row under usage (2 Dec 2026).
    // 2 Dec 2026: requests per minute in each cell, custom usage as
    // the note under Team's.
    const usage = COMPARE.groups.flatMap((group) => group.rows).filter((row) => /Bridge API usage/.test(row.feature));
    expect(usage.map((row) => [row.feature, row.cells])).toEqual([['Legesher Bridge API usage', ['60 requests per minute', '300 requests per minute', { value: '1,000 requests per minute', note: 'Custom usage available' }]]]);
    expect(visitorText).not.toMatch(/\bmore Bridge API requests\b|\bhighe(?:r|st) limits\b/i);
  });


  // Card lines are short: the table below carries the detail.
  it('keeps every card line short', () => {
    for (const plan of PLANS) for (const item of [...plan.includes, ...(plan.adds ?? [])]) expect(item.length, item).toBeLessThanOrEqual(56);
    expect(PLANS.flatMap((plan) => plan.includes).join(' ')).not.toMatch(/\bhigher limits\b/i);
  });

  // Pricing source of truth: the first 100 paid annual Pro customers get
  // $71.68 off the first year, then pay the annual price.
  it('states the Founding Member offer as the source of truth sets it', () => {
    const cents = (figure: string) => Math.round(Number(figure.replace(/[$,]/g, '')) * 100);
    expect(FOUNDING.discount).toBe('$71.68');
    expect(FOUNDING.listPrice).toBe('$240');
    expect(cents(FOUNDING.listPrice) - cents(FOUNDING.discount)).toBe(cents(FOUNDING.rate));
    expect(FOUNDING.seats).toBe(100);
    // The banner names the discount and that it is for the first year only.
    expect(FOUNDING.banner).toContain(FOUNDING.discount);
    expect(FOUNDING.banner).toMatch(/\bfirst year on the annual plan\b/);
    expect(FOUNDING.banner).toContain(FOUNDING.title);
    // 30 Nov 2026: one title everywhere, and it is Founding Member.
    expect(FOUNDING.title).toBe('Founding Member');
    expect(visitorText).not.toMatch(/Founding Developer/i);
    expect(FOUNDING.patch.ring).toBe(FOUNDING.title.toUpperCase());
    expect(FOUNDING.patch.centre[0]).toBe(FOUNDING.discount);
    expect(FOUNDING.patch.centre.join(' ').toLowerCase()).toBe(`${FOUNDING.discount} off your first year`);
    // The question carries who qualifies and the offer, as decided
    // (4 Dec 2026): the first 100 people on the annual Pro plan, whatever
    // languages they speak or use, with the discount on the first year of
    // the annual subscription. Language no longer decides who qualifies, so
    // the answer names no language to choose.
    const answer = FAQ.find((item) => item.question === `What is a ${FOUNDING.title}?`)?.answer ?? '';
    expect(answer).toContain(`first ${FOUNDING.seats} people to buy Legesher Pro annually`);
    expect(answer).toContain('Claim your seat by taking the annual Pro plan.');
    expect(answer).not.toMatch(/\b(?:each|every|per)[\s-]+language\b/i);
    expect(answer).not.toMatch(/language you code in|languages you know/i);
    // Its one mention of a language is the count behind the figure.
    expect(answer.match(/language/gi)).toEqual(['language']);
    expect(answer).toContain('7,168 living languages');
    expect(answer).toContain(`${FOUNDING.discount} off your first-year annual subscription`);
    const individual = PLANS.find((plan) => plan.id === 'individual');
    expect(individual?.annual).toEqual({ amount: FOUNDING.listPrice, per: 'a year' });
  });

  // 30 Nov 2026: Pro leads with $20 a month billed annually,
  // and $25 for paying month by month. The page says "annual", never "yearly".
  it('leads Pro with the month of the annual price, and names the monthly rate', () => {
    const cents = (figure: string) => Math.round(Number(figure.replace(/[$,]/g, '')) * 100);
    const individual = PLANS.find((plan) => plan.id === 'individual');
    const price = individual?.price as { amount: string; per?: string };
    expect(price).toEqual({ amount: '$20', per: '/month' });
    expect(cents(price.amount) * 12).toBe(cents(individual?.annual?.amount ?? ''));
    expect(individual?.monthly).toEqual({ amount: '$25', per: '/month' });
    expect(cents(individual?.monthly?.amount ?? '')).toBeGreaterThan(cents(price.amount));
    expect(visitorText).not.toMatch(/\byearly\b/i);
    // The switch's saving is what the annual price saves on twelve monthly payments.
    const saving = 1 - cents(individual?.annual?.amount ?? '') / (12 * cents(individual?.monthly?.amount ?? ''));
    expect(BILLING.save.lead).toBe(`Save ${Math.round(saving * 100)}%`);
    expect(BILLING.options.map((option) => option.id)).toEqual(['monthly', 'annual']);
    expect(BILLING.initial).toBe('annual');
  });

  // 1 Dec 2026: the map is not released, so the page launches
  // without it on Pro. Team, sold through a conversation, still shares it
  // with everyone in the repository, as the first thing Team adds.
  it('keeps the map off Community and Pro until it is released', () => {
    const mentionsMap = (words: string) => /\bmaps?\b/i.test(words);
    for (const plan of PLANS.filter((p) => p.id !== 'team')) {
      const words = [plan.forWhom, plan.listHeading ?? '', ...plan.includes, ...Object.values(plan.notes ?? {})];
      expect(words.filter(mentionsMap), plan.name).toEqual([]);
    }
    const rows = COMPARE.groups.flatMap((group) => group.rows);
    const community = COMPARE.columns.findIndex((column) => column.name === 'Community');
    const pro = COMPARE.columns.findIndex((column) => column.name === 'Pro');
    for (const row of rows.filter((r) => mentionsMap(`${r.feature} ${r.note ?? ''} ${r.detail}`))) {
      expect([row.cells[community], row.cells[pro]], row.feature).toEqual([false, false]);
    }
    expect(TEAM_ADDS[0]).toBe('Shared code dictionary (Legesher Map)');
    expect(rows.find((row) => row.feature === TEAM_LINE_IN_TABLE[TEAM_ADDS[0]])?.cells).toEqual([false, false, true]);
  });

  it('lists what Team adds apart from what a self-serve plan includes', () => {
    const team = PLANS.find((plan) => plan.id === 'team');
    expect(team?.includes).toEqual([]);
    expect(team?.adds).toEqual(TEAM_ADDS);
  });

  // 30 Nov 2026: the page does not say Team is not open, on the
  // card, above the table, or in words only a screen reader hears.
  it('never says Team is not open or coming', () => {
    expect(visitorText).not.toMatch(/\bnot open\b|\bcoming\b/i);
  });

  // Each card's list starts from the plan before it (30 Nov 2026), so
  // "Everything in <plan>" must be true of the table too.
  it('heads each list with the plan before it, and that plan is wholly inside this one', () => {
    // 30 Nov 2026: each paid list opens "Everything in X, plus".
    // 2 Dec 2026: Community's opens "Key Features", so the rows align.
    expect(PLANS.map((plan) => plan.listHeading)).toEqual([
      'Key Features',
      `Everything in ${PLANS[0].name}, plus`,
      `Everything in ${PLANS[1].name}, plus`,
    ]);
    const rows = COMPARE.groups.flatMap((group) => group.rows);
    for (const [lower, higher] of [[0, 1], [1, 2]]) {
      for (const row of rows) {
        if (row.cells[lower] !== false) expect(row.cells[higher], `${row.feature}: ${COMPARE.columns[higher].name}`).not.toBe(false);
      }
    }
  });

  // 30 Nov 2026: the Team column checks what Team includes, with no
  // Coming marks and no "Not open yet".
  it("checks Team's own rows in the Team column alone", () => {
    const team = COMPARE.columns.findIndex((column) => column.name === 'Team');
    expect(team).toBe(COMPARE.columns.length - 1);
    const rows = COMPARE.groups.flatMap((group) => group.rows);
    const teamOnly = rows.filter((row) => row.cells.filter((cell) => valueOf(cell) !== false).length === 1 && valueOf(row.cells[team]) !== false);
    for (const row of teamOnly) expect(row.cells[team], row.feature).toBe(true);
    // 2 Dec 2026: every line of Team's card has the table row that
    // carries it, and Team has it there.
    expect(Object.keys(TEAM_LINE_IN_TABLE).sort()).toEqual([...TEAM_ADDS].sort());
    for (const [line, feature] of Object.entries(TEAM_LINE_IN_TABLE)) {
      const row = rows.find((r) => r.feature === feature);
      expect(row, line).toBeDefined();
      expect(valueOf(row!.cells[team]), line).not.toBe(false);
    }
  });

  // Keys are a security habit, not a plan feature: every plan gets the same
  // allowance, and only usage separates the plans.
  it('never sells more keys as a plan difference', () => {
    // Any wording that sells a bigger allowance: more, extra, additional, or a count.
    expect(visitorText).not.toMatch(/\b(?:more|extra|additional|\d+)\s+(?:API\s+)?keys\b/i);
    const keys = COMPARE.groups.flatMap((group) => group.rows).find((row) => /API key/.test(row.feature));
    expect(keys?.cells.every((cell) => cell === true)).toBe(true);
  });

  // 2 Dec 2026: usage and core features first; programming language
  // localization as its own feature, category by category; enhanced
  // localization; team collaboration; user management and support last. The
  // user management rows promise nothing the Terms do not: the Terms keep
  // training (with an opt-out) and the right to delete after a subscription
  // ends.
  it('orders the feature table usage and core features first, user management and support last', () => {
    const groups = Object.fromEntries(COMPARE.groups.map((group) => [group.title, group.rows.map((row) => [row.feature, row.cells])]));
    expect(Object.keys(groups)).toEqual([
      'Usage',
      'Core features',
      'Programming language localization',
      'Enhanced localization',
      'User management',
      'Support',
    ]);
    // 2 Dec 2026: Community's public repositories are for personal use.
    expect(groups['Usage'].map(([feature]) => feature)).toEqual(['Public repositories', 'Private repositories', 'Legesher Bridge API usage']);
    expect(groups['Usage'][0][1]).toEqual([{ value: true, note: 'Personal use only', noteHref: '/terms#use-of-our-services' }, true, true]);
    expect(groups['Usage'][1][1]).toEqual([false, true, true]);
    // Community's cross on private repositories: the Language Packs work in
    // any repository, and your own code and the hosted features need Pro
    // (Pricing SoT 2.7 and 2.15; reviewer, 2 Dec 2026).
    const privateRow = COMPARE.groups[0].rows.find((row) => row.feature === 'Private repositories');
    expect(privateRow?.detail).toMatch(/^Packs work anywhere\b/);
    expect(privateRow?.detail).toMatch(/\byour own code\b/);
    expect(privateRow?.detail).toMatch(/\bhosted features\b/);
    expect(groups['Core features'].map(([feature]) => feature)).toEqual(['Legesher CLI', 'Legesher IDE extension', 'Legesher MCP server', 'Commit Guard', 'Tooltip support', 'Legibility report']);
    // 2 Dec 2026: the guard by name, with its parts as the row's note,
    // and tooltips for everyone.
    const rowsByName = Object.fromEntries(COMPARE.groups.flatMap((group) => group.rows).map((row) => [row.feature, row]));
    expect(rowsByName['Commit Guard'].note).toBe('Git filter and pre-commit hook');
    // 2 Dec 2026: the legibility report is checked on every plan,
    // local only on Community.
    expect(rowsByName['Legibility report'].cells).toEqual([{ value: true, note: 'Local only' }, true, true]);
    expect(rowsByName['Tooltip support'].cells).toEqual([true, true, true]);
    // Hover documentation is written for Spanish and Arabic so far (reviewer).
    expect(rowsByName['Tooltip support'].detail).toMatch(/Spanish and Arabic so far/);
    // 2 Dec 2026: the packs are the category's note, not its title.
    expect(COMPARE.groups.find((group) => group.title === 'Programming language localization')?.note).toBe('Via available Legesher Language Packs');
    expect(TECH_LAYER_PARTS).toBe('CLI, IDE extension, and MCP server');
    // The categories the shipped packs carry; no dunder names or f-string
    // prefix until they are built (reviewer, 2 Dec 2026).
    // 2 Dec 2026: no note under the error messages checks.
    // 7 Dec 2026: keywords, built-in functions and exception names are a row
    // each, in the order the plan steps show them.
    expect(groups['Programming language localization']).toEqual(
      ['Keywords', 'Built-in functions', 'Exception names', 'Implicit parameters (self and cls)', 'Native digits', 'Error messages'].map((feature) => [feature, [true, true, true]]),
    );
    // 7 Dec 2026: the organization registry sits with localization, and
    // package vocabulary is a Team row, listed ahead of its release.
    expect(groups['Enhanced localization']).toEqual([
      ['Identifier names', [false, true, true]],
      ['Comments', [false, true, true]],
      ['Docstrings', [false, true, true]],
      ['Bring Your Own Model', ['Public repositories', true, true]],
      ['Organization registry configuration', [false, false, true]],
      ['Package vocabulary', [false, false, true]],
      ['Shared code dictionary', [false, false, true]],
      ['Map sync checks', [false, false, true]],
    ]);
    expect(rowsByName['Package vocabulary'].note).toBe('Legesher Map');
    // 2 Dec 2026: the map by what a team gets, with its name and how
    // it stays current as the notes.
    expect(rowsByName['Shared code dictionary'].note).toBe('Legesher Map');
    expect(rowsByName['Map sync checks'].note).toBe('CI workflows/agents');
    expect(withoutIdiom(visitorText)).not.toMatch(/translat/i);
    expect(groups['User management'].map(([feature]) => feature)).toEqual([
      'Secure login',
      'API key management',
      'Usage overview',
      'Self-serve billing',
      'Centralized billing and user management',
    ]);
    expect(groups['Support']).toEqual(['Priority support', 'Custom terms', 'Uptime SLA', 'Personalized onboarding'].map((feature) => [feature, [false, false, true]]));
    // Single sign-on and its kin are roadmap until a buyer asks (Pricing SoT
    // 2.3), so the table does not offer them.
    expect(visitorText).not.toMatch(/\b(?:SSO|SAML|SCIM)\b|single sign-on/i);
    expect(visitorText).not.toMatch(/\b(?:never|not) used for training\b|\btrain(?:ed|ing)? on your code\b|nothing is deleted/i);
    // Support appears only in its own last group, Team-only.
    expect(COMPARE.groups.filter((group) => /support/i.test(group.title)).map((group) => group.title)).toEqual(['Support']);
  });

  // 2 Dec 2026: a tip is a helper note, a handful of words or one
  // sentence; the product pages explain each product.
  it('keeps every feature tip to one short sentence', () => {
    for (const row of COMPARE.groups.flatMap((group) => group.rows)) {
      expect(row.detail.length, row.feature).toBeLessThanOrEqual(64);
      expect(row.detail.slice(0, -1), row.feature).not.toMatch(/[.!?](?:\s|$)/);
    }
  });

  // Each row says what the feature means on hover and focus (27 Nov 2026),
  // so a row added without one would show an empty tip.
  // 30 Nov 2026: the table names each feature the way the cards do,
  // a short name first, with the sentence in the row's tip.
  it('names each feature row briefly, by product where it is one', () => {
    for (const row of COMPARE.groups.flatMap((group) => group.rows)) {
      expect(row.feature, row.feature).not.toMatch(/^(?:The|A|An) /);
      expect(row.feature.length, row.feature).toBeLessThanOrEqual(52);
    }
  });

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

  // Community and Pro: one "Start Building in Your Language" to the app's sign-up page. Team and
  // Enterprise is Custom, with Contact Sales.
  it('sends the self-serve plans to sign-up with Start Building in Your Language, and Team and Enterprise to sales', () => {
    const selfServe = PLANS.filter((plan) => plan.id !== 'team').map((plan) => plan.cta);
    expect(selfServe).toHaveLength(2);
    for (const cta of selfServe) expect(cta).toEqual({ label: 'Start Building in Your Language', href: LINKS.appSignup });
    const team = PLANS.find((plan) => plan.id === 'team');
    expect(team?.price).toEqual({ label: 'Custom' });
    expect(team?.cta.label).toBe('Contact Sales');
    expect(team?.cta.href).toMatch(/^mailto:hello@legesher\.com\?/);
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
    .replace(/&nbsp;/g, ' ')
    // Last, so an escaped entity ("&amp;quot;") is unescaped once, not twice.
    .replace(/&amp;/g, '&');

/**
 * The text a visitor reads: no head, scripts, styles, comments or tags. Tags
 * become spaces, so words in neighbouring elements stay apart. Each removal
 * repeats until nothing changes, as in html-text.ts, so removing one match
 * cannot join its neighbours into a new one.
 */
const textOf = (html: string) => {
  let text = stripHtmlComments(html).replace(/<head[\s>][\s\S]*?<\/head>/i, '');
  let previous: string;
  do {
    previous = text;
    text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  } while (text !== previous);
  do {
    previous = text;
    text = text.replace(/<[^>]*>/g, ' ');
  } while (text !== previous);
  return decode(text).replace(/\s+/g, ' ').trim();
};

suite('the built /pricing page (needs npm run build)', () => {
  const html = builtPage ? readFileSync(builtPage, 'utf-8') : '';
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const text = textOf(main);

  it('exists', () => {
    expect(builtPage).toBeTruthy();
  });

  // What a visitor sees of the head: the tab title and the descriptions that
  // search results and link previews show. The rest of the head (hashes,
  // script references) is not visitor text.
  const metadata = [
    ...[...html.matchAll(/<title>([^<]*)<\/title>/g)].map(([, value]) => value),
    ...[...html.matchAll(/<meta\s+(?:name|property)="(?:description|og:title|og:description|twitter:title|twitter:description)"\s+content="([^"]*)"/g)].map(([, value]) => value),
  ].map(decode);

  it('reads the visible metadata: a title and five descriptions or titles', () => {
    expect(metadata.length).toBe(6);
  });

  it.each(FORBIDDEN)('never says %s in the visible metadata', (_rule, pattern) => {
    for (const value of metadata) expect(value).not.toMatch(pattern);
  });

  it('shows no figure in the visible metadata beyond the decided ones', () => {
    for (const value of metadata) for (const figure of figures(value)) expect(ALLOWED_FIGURES.has(figure), figure).toBe(true);
  });

  it('shows only the decided figures', () => {
    const shown = figures(text);
    for (const figure of shown) expect(ALLOWED_FIGURES.has(figure), figure).toBe(true);
    for (const figure of ['$0', '$20', '$25', '$71.68']) expect(shown.has(figure), figure).toBe(true);
  });

  it.each(FORBIDDEN)('never says %s', (_rule, pattern) => {
    expect(decode(stripHtmlComments(main))).not.toMatch(pattern);
  });

  it('names no address but hello@', () => {
    const found = new Set((decode(main).match(ANY_ADDRESS) ?? []).map((a) => a.toLowerCase()));
    expect([...found].filter((a) => !ALLOWED_ADDRESSES.has(a))).toEqual([]);
  });

  it('points every in-page link to an element on the page', () => {
    const ids = new Set([...main.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id));
    const targets = [...main.matchAll(/href="#([^"]*)"/g)].map(([, id]) => id);
    expect(targets.filter((id) => !ids.has(id))).toEqual([]);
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

  // 30 Nov 2026: no founding section; one banner on the Pro card.
  it('says the annual and monthly billing on the Pro card, and the subtitle under the title', () => {
    const individual = main.slice(main.search(/<li[^>]*aria-labelledby="plan-individual"/), main.search(/<li[^>]*aria-labelledby="plan-team"/));
    // Both billings are in the page; the switch shows one. Annual is shown first.
    const roll = [...individual.matchAll(/<span class="([^"]*)"[^>]*>(\$\d+)<\/span>/g)].map(([, cls, figure]) => ({ figure, hidden: /(?:^|\s)invisible(?:\s|$)/.test(cls) }));
    expect(roll).toEqual([{ figure: '$20', hidden: false }, { figure: '$25', hidden: true }]);
    const terms = [...individual.matchAll(/<span class="([^"]*)"[^>]*>(when billed (?:annually|monthly))<\/span>/g)].map(([, cls, words]) => ({ words, hidden: /(?:^|\s)invisible(?:\s|$)/.test(cls) }));
    expect(terms).toEqual([{ words: 'when billed annually', hidden: false }, { words: 'when billed monthly', hidden: true }]);
    expect(BILLING.terms).toEqual({ annual: 'when billed annually', monthly: 'when billed monthly' });
    // A screen reader hears "per month", never "slash month".
    const price = individual.slice(individual.indexOf('data-roll'), individual.indexOf('data-billing-terms'));
    const heard = textOf(price.replace(/<span aria-hidden="true"[^>]*>[^<]*<\/span>/g, ''));
    expect(heard).toContain('per month');
    expect(heard).not.toContain('/');
    expect(text).not.toMatch(/\byearly\b/i);
    // 30 Nov 2026: the line is the subtitle, right under the title, above the plans.
    expect(main.match(/data-invitation/g)?.length).toBe(1);
    const invitation = main.indexOf('data-invitation');
    expect(invitation).toBeGreaterThan(main.indexOf('</h1>'));
    expect(invitation).toBeLessThan(main.indexOf('id="plans"'));
    expect(textOf(main.slice(main.indexOf('</h1>'), main.indexOf('</p>', invitation)))).toBe(INVITATION);
    expect(text).not.toContain('Write and read code in the language you think in');
  });

  it('puts an invisible, space-holding Monthly and Annual switch above the cards, with Annual chosen and the script that shows it', () => {
    expect(main).toMatch(new RegExp(`<section[^>]*id="plans"[^>]*data-billing="${BILLING.initial}"`));
    expect(main.match(/data-billing-switch/g)?.length).toBe(1);
    const at = main.indexOf('data-billing-switch');
    // invisible keeps its space, so the cards do not jump when the script shows it; hidden would not.
    const tag = main.slice(main.lastIndexOf('<', at), main.indexOf('>', at));
    expect(tag).toMatch(/class="(?:[^"]*\s)?invisible(?:\s[^"]*)?"/);
    expect(tag).not.toMatch(/\shidden(?:[\s=>]|$)/);
    expect(at).toBeGreaterThan(main.indexOf('id="plans"'));
    expect(at).toBeLessThan(main.search(/<li[^>]*aria-labelledby="plan-free"/));
    const buttons = [...main.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*data-billing-option="([a-z]+)"[^>]*>([\s\S]*?)<\/button>/g)].map(([, pressed, id, label]) => ({ id, label: textOf(label), pressed: pressed === 'true' }));
    expect(buttons).toEqual(BILLING.options.map((option) => ({ ...option, pressed: option.id === BILLING.initial })));
    expect(text).toContain(`${BILLING.save.lead} ${BILLING.save.rest}`);
    expect(html).toContain('<script src="/scripts/pricing-billing.js"');
    // The site's segmented control (CORE-3258): the chosen option takes the
    // brand cyan, and an unchosen label is the control ink, which reaches AA
    // on the track in both themes (globals.css, .seg-option).
    expect(main).toMatch(/<div\b[^>]*class="seg"[^>]*role="group"[^>]*aria-label="Billing period"/);
    const buttonClasses = [...main.matchAll(/<button[^>]*class="([^"]*)"[^>]*data-billing-option=/g)].map(([, cls]) => cls);
    expect(buttonClasses).toHaveLength(BILLING.options.length);
    for (const cls of buttonClasses) expect(cls).toMatch(/(?:^|\s)seg-option(?:\s|$)/);
    // Without the script the switch stays invisible, so the card names the monthly rate in a noscript line.
    const individual = PLANS.find((plan) => plan.id === 'individual');
    const noscript = main.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] ?? '';
    expect(textOf(noscript)).toBe(`Or ${individual?.monthly?.amount} a month when billed monthly.`);
  });

  // The switch moves the price and the small print through classes keyed on
  // data-billing (the chosen option is marked by aria-pressed). Tailwind only
  // emits a class it finds written out whole, so a class built from pieces
  // would leave the switch doing nothing.
  it('ships a style rule for every billing class the page uses', () => {
    const sheets = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/([^"]+\.css)"/g)].map(([, href]) => readFileSync(join(output, href), 'utf-8')).join('\n');
    const used = new Set(main.match(/group-data-\[billing=[a-z]+\]\/billing:[^\s"]+/g) ?? []);
    expect(used.size).toBeGreaterThanOrEqual(6);
    const escaped = (name: string) => name.replace(/[\\[\]=/:.%(),+]/g, '\\$&');
    expect([...used].filter((name) => !sheets.includes(`.${escaped(name)}`))).toEqual([]);
  });

  // 3 Dec 2026: the link closes the section under the plans, after the
  // speech-bubble lead-in, and leads on to the feature table.
  it('links from under the cards to the feature breakdown', () => {
    const at = main.indexOf('data-see-all-features');
    expect(at).toBeGreaterThan(main.search(/<li[^>]*aria-labelledby="plan-team"/));
    expect(at).toBeGreaterThan(main.indexOf('data-lead-in-art'));
    expect(at).toBeLessThan(main.indexOf('id="features"'));
    const tag = main.slice(main.lastIndexOf('<a', at), main.indexOf('</a>', at));
    expect(tag).toMatch(/href="#features"/);
    expect(textOf(tag)).toBe('See All Features');
  });

  // 21 Dec 2026: the plan steps lead on to /features, where each plan's
  // features play on the same file. It is the page's one link there.
  it('links from under the plan steps to /features', () => {
    const at = main.indexOf('data-see-features');
    // Under the last step row itself, not only the paragraph that opens the steps.
    const lastStep = main.lastIndexOf('class="ps-step ');
    expect(lastStep, 'the plan steps render').toBeGreaterThan(-1);
    expect(at).toBeGreaterThan(lastStep);
    expect(at).toBeLessThan(main.indexOf('id="lead-in"'));
    const tag = main.slice(main.lastIndexOf('<a', at), main.indexOf('</a>', at));
    expect(tag).toMatch(/href="\/features"/);
    expect(SEE_FEATURES.label.trim(), 'the link has words').not.toBe('');
    expect(textOf(tag)).toBe(SEE_FEATURES.label);
    // The words before the last end in a space, so they never join it; the last
    // word and the arrow share one unbreakable run, so the arrow never wraps
    // alone. Compared as text, never built into a pattern.
    const words = SEE_FEATURES.label.split(' ');
    const last = words.pop() ?? '';
    const run = tag.indexOf('<span class="whitespace-nowrap"');
    expect(run, 'the unbreakable run').toBeGreaterThan(-1);
    expect(tag.slice(0, run).endsWith(`${words.join(' ')} `), 'the words before the run end in a space').toBe(true);
    expect(tag.slice(tag.indexOf('>', run) + 1).startsWith(`${last}<svg`), 'the last word, then the arrow').toBe(true);
    expect(main.match(/href="\/features"/g)).toHaveLength(1);
    expect(['features/index.html', 'features.html'].some((path) => existsSync(join(output, path)))).toBe(true);
  });

  // 30 Nov 2026: the offer is a Founding Member patch on the
  // Pro card, a placeholder for the final artwork: the title wrapped
  // twice around the band and the offer in the middle, with no Peggy. Its
  // words are drawn, so the whole patch is one image with the offer as its name.
  // 30 Nov 2026: the ring of words keeps turning, slowly, and
  // stops while the pointer is on the patch. Never under reduced motion.
  // 2 Dec 2026: the patch itself is the pause control, for keyboard
  // and touch visitors (WCAG 2.2.2); the ring turns only once it can work.
  it('turns the patch ring slowly round its centre, and the patch pauses it', () => {
    const ring = main.match(/<g\b[^>]*data-patch-ring[^>]*>/)?.[0] ?? '';
    expect(ring).toMatch(/\borigin-\[100px_100px\]/);
    expect(ring).not.toMatch(/(?:^|\s|")(?:motion-safe:)?animate-/);
    const spin = ring.match(/\bmotion-safe:group-data-\[ready\]\/patch:animate-\[spin_([\d.]+)s_linear_infinite\]/);
    expect(spin, 'a slow endless spin under motion-safe, once the patch can pause it').not.toBeNull();
    expect(Number(spin?.[1])).toBeGreaterThanOrEqual(45);
    expect(ring).toContain('group-hover/patch:![animation-play-state:paused]');
    expect(ring).toContain('group-data-[paused]/patch:![animation-play-state:paused]');
    const button = main.match(/<button\b[^>]*data-patch-toggle[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '';
    const tag = button.match(/^<button\b[^>]*>/)?.[0] ?? '';
    expect(tag).toMatch(/\btype="button"/);
    expect(tag).toMatch(/aria-pressed="false"/);
    expect(tag).toMatch(/\bgroup\/patch\b/);
    expect(tag).toMatch(/\bdata-patch\b/);
    expect(tag).toMatch(/\bfocus-visible:outline\b/);
    expect(button).toContain('data-founding-banner');
    expect(button).toContain('data-patch-ring');
    expect(button).toMatch(new RegExp(`<span class="sr-only"[^>]*>${FOUNDING.pause}</span>`));
    expect(main.match(/data-patch-toggle/g)?.length).toBe(1);
    expect(html).toContain('<script src="/scripts/pricing-patch.js"');
    const sheets = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/([^"]+\.css)"/g)].map(([, href]) => readFileSync(join(output, href), 'utf-8')).join('\n');
    expect(sheets).toContain('animation-play-state:paused!important');
    expect(sheets).toMatch(/\.group\\\/patch\[data-ready\] [^{]*animate-[^{]*\{animation:spin 60s linear infinite\}/);
  });

  it('shows the founding offer only as a patch on the Pro card, named for screen readers', () => {
    expect(main).not.toMatch(/\bid="founding"|data-founding-offer|data-plan-cta="founding"/);
    expect(main.match(/data-founding-banner/g)?.length).toBe(1);
    const individual = main.search(/<li[^>]*aria-labelledby="plan-individual"/);
    const team = main.search(/<li[^>]*aria-labelledby="plan-team"/);
    const at = main.indexOf('data-founding-banner');
    expect(at).toBeGreaterThan(individual);
    expect(at).toBeLessThan(team);
    const svg = main.slice(main.lastIndexOf('<svg', at), main.indexOf('</svg>', at));
    expect(svg).toMatch(/\brole="img"/);
    expect(decode(svg.match(/aria-label="([^"]*)"/)?.[1] ?? '')).toBe(FOUNDING.banner);
    expect(textOf(svg).split(FOUNDING.patch.ring).length - 1).toBe(2);
    for (const line of FOUNDING.patch.centre) expect(textOf(svg)).toContain(line);
    expect(svg).not.toMatch(/<image\b/);
    // The patch hangs over the card's corner. The plans section clips what
    // hangs past the page's edge, so a phone never scrolls sideways.
    expect(main).toMatch(/<section[^>]*class="[^"]*\boverflow-x-clip\b[^"]*"[^>]*id="plans"|<section[^>]*id="plans"[^>]*class="[^"]*\boverflow-x-clip\b/);
    // Inside the Content Security Policy: no style attribute on the patch.
    expect(svg).not.toMatch(/\sstyle="/);
  });

  // 30 Nov 2026: the open source section is off the page for now.
  // 2 Dec 2026: so are the custom work and education sections, and the FAQ
  // sits on a pale blue band.
  it('leaves out the open source, custom work and education sections', () => {
    expect(main).not.toMatch(/\bid="open-source"/);
    expect(main).not.toMatch(/Built on Legesher's open source/);
    expect(main).not.toMatch(/\bid="custom"/);
    expect(textOf(main)).not.toMatch(/Hire our team of experts/i);
    expect(main).not.toMatch(/\bid="education"|For schools and course providers/);
    // The native names and the open marks use colours dark enough to read on
    // white or pale blue: ink-subtle (gray-600 in light) and deep coral.
    const faq = main.slice(main.indexOf('id="questions"'));
    expect(faq).not.toMatch(/\btext-ink-muted(?![\w-])|\btext-brand-coral(?![\w-])|\btext-tone-coral(?![\w-])/);
    expect([...faq.matchAll(/<span class="([^"]*)"[^>]*data-native-name/g)].every(([, cls]) => /\btext-ink-subtle\b/.test(cls))).toBe(true);
    expect([...faq.matchAll(/<span class="([^"]*)"[^>]*data-faq-mark/g)].map(([, cls]) => /\btext-tone-coral-deep\b/.test(cls))).toEqual(FAQ.map(() => true));
    // 3 Dec 2026: every section on white, the feature table and the FAQ
    // included; no coloured band.
    const sectionTag = (id: string) => main.match(new RegExp(`<section\\b[^>]*id="${id}"[^>]*>`))?.[0] ?? '';
    expect(sectionTag('features')).not.toMatch(/\bbg-/);
    expect(sectionTag('questions')).not.toMatch(/\bbg-/);
    expect(main).not.toMatch(/\bbg-brand-background-cyan\b/);
    expect(main).toMatch(/<div\b[^>]*class="[^"]*\bbg-surface\b[^"]*"[^>]*data-features-table/);
  });

  // 2 Dec 2026: the section is the FAQ, and opens with what
  // Legesher covers: programming languages, natural languages, and what to do
  // when yours is missing.
  it('heads the FAQ with what Legesher covers', () => {
    const faq = main.slice(main.indexOf('id="questions"'));
    expect(textOf(faq.slice(faq.indexOf('<h2'), faq.indexOf('</h2>')))).toBe('FAQ');
    expect(FAQ.slice(0, 3).map((item) => item.question)).toEqual([
      'What programming languages do you support?',
      'How many natural languages do you support?',
      "Legesher doesn't support my language yet. What do I do?",
    ]);
    // The count follows the shipped packs, English included.
    expect(NATURAL_LANGUAGE_COUNT).toBe(packSamples.samples.length);
    expect(packSamples.samples.map((sample: { code: string }) => sample.code)).toContain('en');
    expect(FAQ[1].answer).toContain(`We currently support ${NATURAL_LANGUAGE_COUNT} different languages`);
    // Every language is listed under the answer, by its English and native
    // names, native names in their own direction.
    const list = faq.match(/<ul\b[^>]*data-faq-languages[^>]*>[\s\S]*?<\/ul>/)?.[0] ?? '';
    const items = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => inner);
    expect(items).toHaveLength(NATURAL_LANGUAGE_COUNT);
    expect(list).toMatch(/<bdi dir="rtl"[^>]*>العربية<\/bdi>/);
    // The answers link inline: the supported-languages doc page and the
    // public language packs repository; "Let us know" goes to hello@.
    expect(faq).toMatch(/<a href="https:\/\/docs\.legesher\.io\/reference\/supported-languages\/"[^>]*>Supported languages<\/a>/);
    expect(faq).toMatch(/our\s+<a href="https:\/\/github\.com\/legesher\/in-your-language"[^>]*>Legesher Language Packs<\/a>/);
    expect(FAQ[0].link?.href).toBe(LINKS.email);
    // An inline link sits flush against the words after it, with no stray space.
    expect(faq).not.toMatch(/<\/a>\s+[.,]/);
    // The list is alphabetical by English name.
    const english = items.map((inner) => textOf(inner.match(/<span lang="en"[^>]*>([^<]*)</)?.[1] ?? ''));
    expect(english).toEqual([...english].sort((a, b) => a.localeCompare(b, 'en')));
    expect(FAQ[0].answer).toContain('Python (versions 3.10 to 3.14)');
    // The packs and the tech layer are free in any repository, so the private
    // repository answer says so (Pricing SoT 2.7; reviewer, 2 Dec 2026).
    const privateAnswer = FAQ.find((item) => item.question === 'Do I need a paid plan for a private repository?')?.answer ?? '';
    expect(privateAnswer).toContain('Legesher Language Packs and tech layer work in any repository');
    expect(privateAnswer).not.toMatch(/only available with a paid plan/);
    for (const item of FAQ) expect(textOf(faq)).toContain(item.question);
  });

  // 3 Dec 2026: the lead-in, the subtitle and the line under each plan name, as decided.
  it('uses the decided lead-in, subtitle and line under each plan name', () => {
    expect(textOf(main.match(/<p[^>]*data-lead-in[^>]*>[\s\S]*?<\/p>/)?.[0] ?? '')).toBe('Your next innovation shouldn\u2019t get lost in translation.');
    expect(textOf(main.match(/<p[^>]*data-invitation[^>]*>[\s\S]*?<\/p>/)?.[0] ?? '')).toBe(
      "Whether you're a global enterprise, professional developer or just getting started, have your voice shape the digital future.",
    );
    const pro = main.slice(main.search(/<li[^>]*aria-labelledby="plan-individual"/), main.search(/<li[^>]*aria-labelledby="plan-team"/));
    expect(textOf(pro)).toContain('Best for builders to create in your language');
    // 3 Dec 2026: every plan line speaks to the reader as "your".
    for (const plan of PLANS) expect(plan.forWhom, plan.name).not.toMatch(/\btheir\b/i);
    expect(visitorText).not.toMatch(/fully locali[sz]ed/i);
    const community = main.slice(main.search(/<li[^>]*aria-labelledby="plan-free"/), main.search(/<li[^>]*aria-labelledby="plan-individual"/));
    expect(textOf(community)).toContain('Perfect for a glimpse of technology in your language');
    const team = main.slice(main.search(/<li[^>]*aria-labelledby="plan-team"/));
    expect(textOf(team)).toContain('Perfect for teams to scale local solutions to make global impact');
  });

  // 30 Nov 2026: "Custom" looked too big beside the figures, so the
  // word is a size smaller than $0 and $20.
  it('sets Custom a size smaller than the figures', () => {
    expect(main).toMatch(/<span class="text-4xl font-bold leading-\[3rem\]"[^>]*>Custom<\/span>/);
    expect(main).not.toMatch(/<span class="text-5xl[^"]*"[^>]*>Custom</);
  });

  // 30 Nov 2026: each product on its own line by its Legesher name,
  // a limit as a grey note under it, and "Legesher Language Packs" as the
  // product name everywhere on the page.
  it('lists one product to a line by name, with limits as notes', () => {
    const community = PLANS.find((plan) => plan.id === 'free');
    expect(community?.includes).toEqual([
      'Available for Public Repositories',
      'Limited usage of the Legesher Bridge API',
      'Standard mode',
      'Legesher tech layer',
    ]);
    for (const plan of PLANS) {
      for (const item of plan.includes) expect(item, item).not.toMatch(/[,:]|\band\b/);
      for (const [item, note] of Object.entries(plan.notes ?? {})) {
        expect(plan.includes, `${plan.name}: ${item}`).toContain(item);
        const card = main.slice(main.search(new RegExp(`<li[^>]*aria-labelledby="plan-${plan.id}"`)));
        expect(card).toMatch(new RegExp(`data-item-note[^>]*>${note}<`));
      }
    }
    expect(visitorText).not.toMatch(/\b[Ll]anguage packs?\b/);
    for (const value of [textOf(main)]) expect(value).not.toMatch(/\blanguage packs?\b/);
  });

  // 30 Nov 2026: Legesher's products by their Legesher names
  // everywhere on the page, and "Limited" and "Increased" in bold.
  it('names every product with Legesher, and bolds each usage level and each mode', () => {
    const pageText = `${visitorText} ${textOf(main)} ${decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '')}`;
    expect(pageText).not.toMatch(/\bcommand line\b/i);
    // The tech layer's note names its parts under the "Legesher tech layer"
    // line (2 Dec 2026), so it is the one place they stand alone.
    expect(pageText.split(TECH_LAYER_PARTS).join(' ')).not.toMatch(/(?<!Legesher )\b(?:CLI|IDE extension|MCP server|Bridge API)\b/);
    // 2 Dec 2026: the extension is named for every editor it runs in.
    expect(pageText).not.toMatch(/VS Code extension/);
    const strong = [...main.matchAll(/<strong\b[^>]*data-item-strong[^>]*>([^<]*)<\/strong>([^<]*)/g)].map(([, word, rest]) => `${word}|${rest.trim()}`);
    // 2 Dec 2026: the two modes in bold too.
    expect(strong).toEqual(['Limited usage|of the Legesher Bridge API', 'Standard mode|', 'Increased usage|of the Legesher Bridge API', 'Enhanced mode|', 'Custom usage|of the Legesher Bridge API']);
  });

  // 30 Nov 2026: Community reads "$0 /month", and Pro's billing is
  // small print under its price.
  it('prices Community per month and sets the billing terms in small print', () => {
    const community = PLANS.find((plan) => plan.id === 'free');
    expect(community?.price).toEqual({ amount: '$0', per: '/month' });
    const card = main.slice(main.search(/<li[^>]*aria-labelledby="plan-free"/), main.search(/<li[^>]*aria-labelledby="plan-individual"/));
    expect(textOf(card)).toMatch(/\$0 \/month/);
    expect(main).toMatch(/<p class="grid text-xs text-ink-muted"[^>]*data-billing-terms/);
  });

  // 30 Nov 2026: the Community card has no small print under its price.
  it('keeps the free-forever line off the Community card', () => {
    const card = textOf(main.slice(main.search(/<li[^>]*aria-labelledby="plan-free"/), main.search(/<li[^>]*aria-labelledby="plan-individual"/)));
    expect(card).toContain('Community');
    expect(card).not.toMatch(/free forever/i);
  });

  // 30 Nov 2026: every card runs name, who it is for, price, small
  // print, button, divider, list heading, list, so the rows line up across cards.
  it.each(PLANS.map((plan) => [plan.name, plan] as const))('lays out the %s card in the shared row order', (_name, plan) => {
    const start = main.search(new RegExp(`<li[^>]*aria-labelledby="plan-${plan.id}"`));
    const next = PLANS[PLANS.indexOf(plan) + 1];
    const end = next ? main.search(new RegExp(`<li[^>]*aria-labelledby="plan-${next.id}"`)) : main.indexOf('</section>', main.indexOf('id="plans"'));
    const card = decode(main.slice(start, end));
    const price = 'amount' in plan.price ? plan.price.amount : plan.price.label;
    const firstItem = plan.includes[0] ?? plan.adds?.[0] ?? '';
    const marks = [plan.name, plan.forWhom, price, plan.qualifier ?? plan.billed ?? (plan.annual ? BILLING.terms.annual : ''), 'data-plan-cta', '<hr', plan.listHeading, firstItem].filter(Boolean);
    const positions = marks.map((mark) => card.indexOf(mark));
    expect(positions.every((at) => at >= 0), JSON.stringify(marks.filter((_, i) => positions[i] < 0))).toBe(true);
    expect(positions).toEqual([...positions].sort((x, y) => x - y));
  });

  // 30 Nov 2026: every card's list uses the same check mark,
  // Team's included. The cards and the feature table share one check: a soft
  // green disc with a dark green tick, never a solid bold green (30 Nov 2026).
  const SOFT_CHECK = /<circle[^>]*class="fill-check-wash"[^>]*><\/circle>\s*<path d="m7 12\.5 3\.2 3\.2L17 9"[^>]*class="stroke-check-ink"/;
  // 30 Nov 2026: the decided title. 3 Dec 2026: on two lines, "Start
  // building" then "in your language" in the gradient, each line unbroken from
  // tablet width up.
  it('heads the page with the decided title, on two lines', () => {
    const h1 = main.match(/<h1\b[\s\S]*?<\/h1>/)?.[0] ?? '';
    expect(textOf(h1)).toBe('Start building in your language');
    expect(h1).toMatch(/^<h1\b[^>]*\bmd:whitespace-nowrap\b/);
    expect(h1).toMatch(/^<h1\b[^>]*\bfont-extrabold\b/);
    const lines = [...h1.matchAll(/<span class="([^"]*)"[^>]*data-title-line[^>]*>([\s\S]*?)<\/span>/g)];
    expect(lines.map(([, , words]) => textOf(words))).toEqual(['Start building', 'in your language']);
    expect(lines.map(([, classes]) => /\bblock\b/.test(classes))).toEqual([true, true]);
    expect(lines.map(([, classes]) => /\btext-gradient\b/.test(classes))).toEqual([false, true]);
    // The gradient is clipped to the line's box: tight leading cuts off the
    // g's tail unless the line keeps room below it.
    expect(lines[1]?.[1]).toMatch(/\bpb-\[0\.12em\]/);
  });

  it('marks every card list item with the same soft check', () => {
    for (const plan of PLANS) {
      const label = `aria-label="What ${plan.name} includes"`;
      expect(main.indexOf(label), plan.name).toBeGreaterThan(-1);
      const list = main.slice(main.indexOf(label), main.indexOf('</ul>', main.indexOf(label)));
      const opening = [...list.matchAll(/<li\b[^>]*data-list-heading[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => textOf(inner));
      expect(opening, plan.name).toEqual(plan.listHeading ? [plan.listHeading] : []);
      const items = [...list.matchAll(/<li\b(?![^>]*data-list-heading)[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => inner);
      expect(items.length, plan.name).toBe(plan.includes.length + (plan.adds?.length ?? 0));
      for (const inner of items) expect(inner, plan.name).toMatch(SOFT_CHECK);
    }
  });

  // 2 Dec 2026: the CLI shows a terminal icon drawn for this page.
  // No other company's logo, and no editor but VS Code named, until the
  // extension is tested in each (CORE-3005).
  // 2 Dec 2026: the tools are one line, the Legesher tech layer,
  // with "CLI, IDE extension, and MCP server" as its note.
  it('lists the tools as the Legesher tech layer, and names no untested editor', () => {
    const community = PLANS.find((plan) => plan.id === 'free');
    expect(community?.includes.at(-1)).toBe('Legesher tech layer');
    expect(community?.notes?.['Legesher tech layer']).toBe('CLI, IDE extension, and MCP server');
    const card = main.slice(main.search(/<li[^>]*aria-labelledby="plan-free"/), main.search(/<li[^>]*aria-labelledby="plan-individual"/));
    const items = [...card.matchAll(/<li\b(?![^>]*data-list-heading)[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => textOf(inner));
    expect(items.at(-1)).toBe(`Legesher tech layer ${TECH_LAYER_PARTS}`);
    // The names guard lets the parts stand bare only here, so the phrase
    // appears nowhere else on the page or in its data.
    const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
    expect(textOf(main).split(TECH_LAYER_PARTS).length - 1).toBe(1);
    expect(visitorText.split(TECH_LAYER_PARTS).length - 1).toBe(1);
    expect(description).not.toContain(TECH_LAYER_PARTS);
    expect(items.filter((item) => /^Legesher (?:CLI|IDE extension|MCP server)\b/.test(item))).toEqual([]);
    expect(main).not.toMatch(/<img\b[^>]*(?:python|cursor|windsurf|vscode|devin)/i);
    const pageText = `${visitorText} ${textOf(main)} ${decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '')}`;
    expect(pageText).not.toMatch(/\b(?:Cursor|Windsurf|Devin|VSCodium)\b/);
  });

  // 21 Dec 2026 (CORE-3258): the plan buttons are the site's buttons. Pro's
  // is the main action, brand cyan; Community's and Team's are the secondary.
  // The lift under the pointer, and its absence under reduced motion, are in
  // globals.css (src/styles/controls.test.ts holds them).
  it('makes Pro the main action and the other plan buttons secondary', () => {
    const variants = { free: 'btn-secondary', individual: 'btn-main', team: 'btn-secondary' };
    for (const plan of PLANS) {
      const tag = main.match(new RegExp(`<a\\b[^>]*data-plan-cta="${plan.id}"[^>]*>`))?.[0] ?? '';
      const classes = (tag.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
      expect(classes, plan.name).toEqual(expect.arrayContaining(['btn', variants[plan.id], 'w-full']));
      expect(tag, plan.name).not.toMatch(/\b(?:primary|secondary)-button\b|\bscale-|\bbg-gradient|\bcoral\b|\brounded-/);
    }
  });

  // 2 Dec 2026: Team's lines as decided, the map first, and review
  // in your language off the card (an add-on to any plan, CORE-3003).
  it("lists Team's lines as decided", () => {
    expect(TEAM_ADDS).toEqual([
      'Shared code dictionary (Legesher Map)',
      'Custom usage of the Legesher Bridge API',
      'Organization registry configuration',
      'Priority support',
      'Personalized onboarding',
    ]);
    expect(visitorText).not.toMatch(/review in your language/i);
  });

  // 2 Dec 2026: Pro's outline and the patch in the blue colourway, with no
  // coral left on the card or the patch. 3 Dec 2026: "Save 20%" back in coral,
  // the dark coral that keeps 4.5:1 over the plans section's blue glow (the
  // brand coral is 2.6:1 there).
  it("draws Pro's outline and the patch in blue, and the saving in dark coral", () => {
    const start = main.search(/<li[^>]*aria-labelledby="plan-individual"/);
    const open = main.slice(main.lastIndexOf('<li', start), main.indexOf('>', start) + 1);
    expect(open).toMatch(/\bborder-brand-cyan\b/);
    expect(open).toMatch(/\bring-brand-cyan\b/);
    expect(open).not.toMatch(/coral/);
    const svg = main.match(/<svg\b[^>]*data-founding-banner[\s\S]*?<\/svg>/)?.[0] ?? '';
    expect(svg.length).toBeGreaterThan(0);
    expect(svg.toLowerCase()).not.toMatch(/#ec6756|#f58b78|#fdece9|#b8402f/);
    expect(svg.toLowerCase()).toContain('#6cc5e0');
    expect(main).toMatch(/<span class="font-semibold text-tone-coral-deep"[^>]*data-save[^>]*>Save 20%<\/span>/);
  });

  // The header links Pricing, and so does the footer's Solutions group, after
  // the audiences the plans follow (20 Dec 2026; from 12 Dec it sat under
  // Products).
  it('links the pricing page from the header and from the footer\'s Solutions group', () => {
    const header = html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? '';
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? '';
    expect(footer).not.toBe('');
    expect(header).toMatch(/href="\/pricing"/);
    const solutions = footer.match(/<h2\b[^>]*>Solutions<\/h2>[\s\S]*?<\/ul>/)?.[0] ?? '';
    expect(solutions).toMatch(/<a\b[^>]*href="\/pricing"[^>]*>Pricing<\/a>/);
    expect(footer.match(/href="\/pricing"/g)).toHaveLength(1);
  });

  // 3 Dec 2026: one blue glow, centred just inside the plans section on the
  // Pro card, drawn as two halves of the same ellipse (the header's half
  // centred below its bottom edge by the same distance), so nothing meets at
  // the seam. It rises at most 120px into the header, clear of the title's
  // gradient line, which ends 144px above the header's bottom edge at 768px
  // and 1440px. The Pro card glows blue.
  it('lights the plans with one blue glow, clear of the title, down to a glowing Pro card', () => {
    const hero = main.match(/<section\b[^>]*\bdata-hero\b[^>]*>/)?.[0] ?? '';
    const plans = main.match(/<section\b[^>]*id="plans"[^>]*>/)?.[0] ?? '';
    const heroGlow = hero.match(/bg-\[(radial-gradient\([^\s"]*\))\]/)?.[1] ?? '';
    const plansGlow = plans.match(/bg-\[(radial-gradient\([^\s"]*\))\]/)?.[1] ?? '';
    // One gradient each: no second glow in a corner to meet this one.
    expect(heroGlow.match(/radial-gradient/g)).toHaveLength(1);
    expect(plansGlow.match(/radial-gradient/g)).toHaveLength(1);
    const h = heroGlow.match(/^radial-gradient\(ellipse_(\d+)px_(\d+)px_at_50%_calc\(100%_\+_(\d+)px\),(.*)\)$/);
    const p = plansGlow.match(/^radial-gradient\(ellipse_(\d+)px_(\d+)px_at_50%_(\d+)px,(.*)\)$/);
    expect(h, heroGlow).not.toBeNull();
    expect(p, plansGlow).not.toBeNull();
    // The same ellipse, the same centre, the same colours.
    expect(h!.slice(1)).toEqual(p!.slice(1));
    const [, , rise, below] = p!.map(Number);
    expect(rise - below).toBeLessThanOrEqual(120);
    expect(p![4]).toMatch(/^rgb\(var\(--brand-cyan\)\/0\.42\)/);
    const pro = main.match(/<li\b[^>]*aria-labelledby="plan-individual"[^>]*>/)?.[0] ?? '';
    expect(pro).toContain('shadow-[0_24px_70px_-12px_rgb(var(--brand-cyan)/0.65)]');
    for (const id of ['free', 'team']) expect(main.match(new RegExp(`<li\\b[^>]*aria-labelledby="plan-${id}"[^>]*>`))?.[0], id).not.toMatch(/--brand-cyan/);
  });

  // 3 Dec 2026: the speech-bubble band as on the Canva design's page 5: the
  // line in the mono face on the left, in white, on charcoal; the bubbles a
  // silent picture beside it; the band fading into the white of the feature table.
  it('sets the speech-bubble band beside its line, on charcoal, with the bubbles kept within it', () => {
    expect(LEAD_IN_LINES).toEqual(['Your next innovation', 'shouldn\u2019t get', 'lost in translation.']);
    expect(LEAD_IN).toBe(LEAD_IN_LINES.join(' '));
    const band = main.slice(main.lastIndexOf('<section', main.indexOf('id="lead-in"')), main.indexOf('</section>', main.indexOf('id="lead-in"')));
    expect(band.match(/<div\b[^>]*data-lead-in-band[^>]*>/)?.[0]).toMatch(/\bbg-lead-band\b/);
    // 3 Dec 2026: no fade. The bubbles drift within the band, which clips
    // them, so they never reach the white below.
    expect(band).not.toMatch(/data-lead-in-fade|bg-gradient-to-b/);
    expect(band.match(/<div\b[^>]*data-lead-in-band[^>]*>/)?.[0]).toMatch(/\boverflow-hidden\b/);
    expect(band.match(/<div\b[^>]*data-lead-in-band[^>]*>/)?.[0]).toMatch(/\bpy-16\b/);
    // 3 Dec 2026: the link on to the feature table sits inside the band, under
    // the line, styled like the table's category headings, in the lighter coral
    // that reads on charcoal.
    const link = band.indexOf('data-see-all-features');
    expect(link).toBeGreaterThan(band.indexOf('data-lead-in'));
    expect(link).toBeLessThan(band.indexOf('<img'));
    const heading = main.match(/<th scope="rowgroup"[^>]*class="([^"]*)"/)?.[1] ?? '';
    for (const cls of ['text-sm', 'font-semibold', 'uppercase', 'tracking-widest']) expect(heading, cls).toMatch(new RegExp(`(^|\\s)${cls}(\\s|$)`));
    for (const cls of ['text-sm', 'font-semibold', 'uppercase', 'tracking-widest', 'text-brand-light-coral', 'underline']) expect(band.slice(band.lastIndexOf('<a', link), link), cls).toMatch(new RegExp(`(^|\\s|")${cls.replace(/[-[\]\\]/g, '\\$&')}(\\s|")`));
    expect(band.slice(band.lastIndexOf('<a', link), band.indexOf('</a>', link))).toMatch(/<svg\b/);
    // A white focus ring, so keyboard focus shows on any band colour.
    expect(band.slice(band.lastIndexOf('<a', link), link)).toMatch(/\bfocus-visible:outline-band-ink\b/);
    const img = band.match(/<img\b[^>]*>/)?.[0] ?? '';
    expect(img).toMatch(/src="\/pricing\/lead-in-bubbles\.webp"/);
    expect(img).toMatch(/\balt=""/);
    expect(img).toMatch(/\bwidth="1200"[^>]*\bheight="804"/);
    expect(img).toContain('[transform:translateY(var(--drop,0%))]');
    expect(img).toMatch(/\bdata-lead-in-bubbles\b/);
    expect(html).toContain('<script src="/scripts/pricing-parallax.js"');
    expect(existsSync(join(process.cwd(), 'public/pricing/lead-in-bubbles.webp'))).toBe(true);
    // The line comes first, so it reads before the picture and sits on its left.
    const p = band.match(/<p\b[^>]*data-lead-in[^>]*>/)?.[0] ?? '';
    expect(band.indexOf('data-lead-in')).toBeLessThan(band.indexOf('<img'));
    for (const cls of ['font-noto-mono', 'font-bold', 'text-band-ink', 'whitespace-nowrap']) expect(p, cls).toContain(cls);
    // The text a screen reader gets: tags dropped, not turned into spaces. The
    // spaces between lines are in the markup, so a reformat cannot run them together.
    const spoken = decode(stripTags(band.match(/<p\b[^>]*data-lead-in[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ''))
      .replace(/\s+/g, ' ')
      .trim();
    expect(spoken).toBe(LEAD_IN);
    const lines = [...band.matchAll(/<span class="block"[^>]*data-lead-in-line[^>]*>([\s\S]*?)<\/span>/g)].map(([, inner]) => textOf(inner));
    expect(lines).toEqual([...LEAD_IN_LINES]);
  });

  // 2 Dec 2026: no "Pricing" label above the headline, and the
  // language roadmap is part of the subtitle, not a line of its own.
  // 2 Dec 2026: no "Pricing" label above the headline. 3 Dec 2026: the
  // title and its subtitle open the page; the plans follow, the price terms
  // right under the cards, then the speech-bubble lead-in (parked as it is)
  // and the link on to the feature table.
  it('opens on the title and subtitle, then the plans, the price terms, the lead-in and the link on', () => {
    const plans = main.lastIndexOf('<section', main.indexOf('id="plans"'));
    expect(main.match(/<h1\b/g)?.length).toBe(1);
    expect(textOf(main.slice(0, main.indexOf('<h1')))).toBe('');
    expect(textOf(main.slice(main.indexOf('</h1>'), plans))).toBe(INVITATION);
    expect(main).not.toMatch(/data-language-roadmap/);
    // 7 Dec 2026: the plan steps sit between the plans and the lead-in.
    const order = ['<h1', 'data-invitation', 'id="plans"', 'aria-labelledby="plan-team"', 'data-price-terms', 'id="plan-steps"', 'id="lead-in"', 'data-lead-in-art', 'data-see-all-features', 'id="features"'].map((mark) => main.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    // The price terms close the plans: nothing but the cards' end comes between.
    const cardsEnd = main.lastIndexOf('</ul>', main.indexOf('data-price-terms'));
    expect(textOf(main.slice(cardsEnd, main.indexOf('</p>', main.indexOf('data-price-terms'))))).toBe(PRICE_TERMS);
    // The section under the plans holds the lead-in and the link, nothing else.
    const leadIn = main.slice(main.indexOf('id="lead-in"'), main.indexOf('</section>', main.indexOf('id="lead-in"')));
    expect(textOf(leadIn.slice(leadIn.indexOf('>') + 1))).toBe(`${LEAD_IN} See All Features`);
  });

  // 2 Dec 2026: "billed annually" in small print under Team's Custom.
  it('says Team and Enterprise is billed annually, in small print under Custom', () => {
    const team = PLANS.find((plan) => plan.id === 'team');
    expect(team?.billed).toBe('billed annually');
    const card = main.slice(main.search(/<li[^>]*aria-labelledby="plan-team"/));
    const line = card.match(/<p class="text-xs text-ink-muted"[^>]*data-plan-billed[^>]*>([^<]*)<\/p>/);
    expect(line?.[1]).toBe('billed annually');
    expect(card.indexOf('data-plan-billed')).toBeGreaterThan(card.indexOf('>Custom<'));
    expect(PLANS.filter((plan) => plan.billed).map((plan) => plan.id)).toEqual(['team']);
  });

  // 2 Dec 2026: each self-serve card opens with where it works, then
  // the Legesher Bridge API.
  it('opens each self-serve list with where it works, then the Bridge API', () => {
    for (const plan of PLANS.filter((p) => p.id !== 'team')) {
      expect(plan.includes[0], plan.name).toMatch(/^Available for (?:Public|Private) Repositories$/);
      expect(plan.includes[1], plan.name).toMatch(/usage of the Legesher Bridge API$/);
      const label = `aria-label="What ${plan.name} includes"`;
      const list = main.slice(main.indexOf(label), main.indexOf('</ul>', main.indexOf(label)));
      const items = [...list.matchAll(/<li\b(?![^>]*data-list-heading)[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => textOf(inner));
      // A grey note may follow an item's words, so each item starts with them.
      for (const [i, item] of plan.includes.slice(0, 2).entries()) expect(items[i]?.startsWith(item), `${plan.name}: ${item}`).toBe(true);
    }
  });

  // 2 Dec 2026: "localization", never "translation", on the page. 3 Dec 2026:
  // the subtitle's "lost in translation" is the one exception, once.
  it('says localization, never translation, on the built page', () => {
    const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
    const text = `${textOf(main)} ${description}`;
    expect(text.match(/translat/gi)).toHaveLength(1);
    expect(withoutIdiom(text)).not.toMatch(/translat/i);
  });

  // 2 Dec 2026: a short note under a cell's mark or words:
  // "Personal use only" under Community's public repositories check, and
  // "Custom usage available" under Team's requests per minute.
  it('shows a cell note under its mark or words', () => {
    const table = main.slice(main.indexOf('<table'), main.indexOf('</table>'));
    const notes = [...table.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(([, inner]) => inner).filter((inner) => inner.includes('data-cell-note'));
    expect(notes.map((inner) => textOf(inner))).toEqual([
      'Included Personal use only',
      '1,000 requests per minute Custom usage available',
      'Included Local only',
    ]);
    expect(notes[0]).toMatch(/data-check[\s\S]*data-cell-note/);
  });

  // 3 Dec 2026: "Personal use only" links to Terms Section 3, which says
  // use through the Community plan is personal and non-commercial. It is
  // the only cell note that links, and the heading it names exists.
  it('links the personal-use note to the Terms section that says it', () => {
    const table = main.slice(main.indexOf('<table'), main.indexOf('</table>'));
    const linked = [...table.matchAll(/<a\b[^>]*data-cell-note[^>]*>([\s\S]*?)<\/a>/g)];
    expect(linked.map(([tag, inner]) => [tag.match(/href="([^"]*)"/)?.[1], textOf(inner)])).toEqual([
      ['/terms#use-of-our-services', 'Personal use only'],
    ]);
    const terms = readFileSync(join(import.meta.dirname, '..', 'content', 'legal', 'terms.mdx'), 'utf-8');
    const section = terms.slice(terms.indexOf('{#use-of-our-services}'));
    expect(section.slice(0, section.indexOf('\n## '))).toContain('Use of our Services through the Community plan is for your personal, non-commercial use only.');
  });

  // 2 Dec 2026: a category can carry a note under its name, and a
  // feature a note under its name.
  it('shows category and feature notes under their names', () => {
    const table = main.slice(main.indexOf('<table'), main.indexOf('</table>'));
    expect([...table.matchAll(/data-group-note[^>]*>([^<]*)</g)].map(([, note]) => note)).toEqual(['Via available Legesher Language Packs']);
    expect([...table.matchAll(/data-row-note[^>]*>([^<]*)</g)].map(([, note]) => note)).toEqual(['Git filter and pre-commit hook', 'Legesher Map', 'Legesher Map', 'CI workflows/agents']);
    expect(textOf(table)).toContain('Programming language localization Via available Legesher Language Packs');
  });

  // 2 Dec 2026: each feature name is underlined with dots, the
  // cursor is a question mark on it, and its tip opens from the name, with no
  // info icon.
  it('marks each feature name with a dotted underline that opens its tip', () => {
    const table = main.slice(main.indexOf('<table'), main.indexOf('</table>'));
    const names = [...table.matchAll(/<button\b[^>]*data-feature-name[^>]*>/g)].map(([tag]) => tag);
    expect(names).toHaveLength(COMPARE.groups.flatMap((group) => group.rows).length);
    for (const tag of names) {
      expect(tag).toMatch(/\bcursor-help\b/);
      expect(tag).toMatch(/\bdecoration-dotted\b/);
      expect(tag).toMatch(/\bunderline\b/);
    }
    const tips = [...table.matchAll(/<span\b[^>]*role="tooltip"[^>]*>/g)].map(([tag]) => tag);
    expect(tips).toHaveLength(names.length);
    for (const tag of tips) {
      expect(tag).toContain('group-hover/tip:visible');
      expect(tag).toContain('group-focus-within/tip:visible');
      expect(tag).not.toContain('group-hover/row:visible');
    }
    expect(table).not.toContain('M12 16v-4M12 8h.01');
  });

  // 1 Dec 2026: Pro launches without the map. Each card runs from
  // its own label to the next card's, and Team, the last card, is not checked.
  it('shows no map on the Community or Pro card', () => {
    for (const [i, plan] of PLANS.entries()) {
      if (plan.id === 'team') continue;
      const start = main.indexOf(`aria-labelledby="plan-${plan.id}"`);
      const end = main.indexOf(`aria-labelledby="plan-${PLANS[i + 1].id}"`);
      expect(start, plan.name).toBeGreaterThan(-1);
      expect(end, plan.name).toBeGreaterThan(start);
      expect(textOf(main.slice(start, end)), plan.name).not.toMatch(/\bmaps?\b/i);
    }
  });

  it('marks every included feature in the table with the same soft check', () => {
    const table = main.slice(main.indexOf('<table'), main.indexOf('</table>'));
    const included = [...table.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(([, inner]) => inner).filter((inner) => inner.includes('>Included<'));
    const expected = COMPARE.groups.flatMap((group) => group.rows).flatMap((row) => row.cells).filter((cell) => valueOf(cell) === true).length;
    expect(included.length).toBe(expected);
    for (const inner of included) expect(inner).toMatch(SOFT_CHECK);
    expect(main).not.toMatch(/emerald-600|stroke="#fff"/);
  });

  it('lists the Team card items as they are, with no hidden words', () => {
    const items = [...main.matchAll(/<li[^>]*data-team-adds[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner]) => textOf(inner));
    expect(items).toEqual([...TEAM_ADDS]);
  });

  // 30 Nov 2026: nothing on the built page, seen or heard, says Team
  // is not open or coming.
  it('heads the Team column with its name alone, and never says Team is not open or coming', () => {
    const table = main.slice(main.indexOf('<table'), main.indexOf('</table>'));
    const body = table.replace(/<caption[\s\S]*?<\/caption>/, '');
    expect(textOf(body.slice(body.indexOf('<thead'), body.indexOf('</thead>')))).toMatch(/\bTeam$/);
    expect(text).not.toMatch(/\bnot open\b|\bcoming\b/i);
  });

  // 2 Dec 2026: the table is headed "Compare features across plans"
  // with nothing under the heading, and the Language Packs are no line or row
  // of their own (Standard mode's note names them).
  it('heads the feature table alone, with no Language Packs line of its own', () => {
    const start = main.indexOf('id="features-heading"');
    const heading = main.slice(main.lastIndexOf('<h2', start), main.indexOf('</h2>', start));
    expect(textOf(heading)).toBe('Compare features across plans');
    const between = main.slice(main.indexOf('</h2>', start), main.indexOf('<table', start));
    expect(textOf(between)).toBe('');
    expect(text).not.toContain('Hover over or tap a row');
    expect(text).not.toContain('works today');
    const rows = COMPARE.groups.flatMap((group) => group.rows).map((row) => row.feature);
    const lines = PLANS.flatMap((plan) => plan.includes);
    expect([...rows, ...lines].filter((name) => /^Legesher Language Packs\b/.test(name))).toEqual([]);
  });
});

// The switch's script, run against a stand-in page: it shows the switch, and
// each click sets the billing and which button is pressed.
// The patch's pause control (2 Dec 2026): each click toggles the
// pause and the pressed state, and the ring is readied only by the script.
describe('pricing-patch.js', () => {
  const source = readFileSync(join(import.meta.dirname, '..', '..', 'public', 'scripts', 'pricing-patch.js'), 'utf-8');

  const page = () => {
    const attrs = new Map<string, string>([['aria-pressed', 'false']]);
    const listeners: (() => void)[] = [];
    const patch = {
      hasAttribute: (name: string) => attrs.has(name),
      getAttribute: (name: string) => attrs.get(name) ?? null,
      setAttribute: (name: string, value: string) => void attrs.set(name, value),
      removeAttribute: (name: string) => void attrs.delete(name),
      addEventListener: (type: string, fn: () => void) => void (type === 'click' && listeners.push(fn)),
      click: () => listeners.forEach((fn) => fn()),
    };
    runInNewContext(source, { document: { querySelectorAll: (selector: string) => (selector === '[data-patch-toggle]' ? [patch] : []) } });
    return patch;
  };

  it('readies the ring once the patch can pause it', () => {
    expect(page().hasAttribute('data-ready')).toBe(true);
  });

  it('pauses on a click and turns again on the next, with the pressed state', () => {
    const patch = page();
    patch.click();
    expect(patch.hasAttribute('data-paused')).toBe(true);
    expect(patch.getAttribute('aria-pressed')).toBe('true');
    patch.click();
    expect(patch.hasAttribute('data-paused')).toBe(false);
    expect(patch.getAttribute('aria-pressed')).toBe('false');
  });
});

// The speech-bubble band's parallax (3 Dec 2026), run against a stand-in
// page: the bubbles' drop and the line's drift follow the band's place in the
// viewport, on scroll, and nothing moves under reduced motion.
describe('pricing-parallax.js', () => {
  const source = readFileSync(join(import.meta.dirname, '..', '..', 'public', 'scripts', 'pricing-parallax.js'), 'utf-8');

  const page = ({ top, reduce = false, band = true }: { top: number; reduce?: boolean; band?: boolean }) => {
    const style = () => {
      const props = new Map<string, string>();
      return { props, transform: '', setProperty: (k: string, v: string) => void props.set(k, v), removeProperty: (k: string) => void props.delete(k) };
    };
    const bubbles = { style: style() };
    const line = { style: style() };
    const box = { top, height: 600 };
    const bandElement = {
      getBoundingClientRect: () => box,
      querySelector: (selector: string) => (selector === '[data-lead-in-bubbles]' ? bubbles : selector === '[data-lead-in]' ? line : null),
    };
    const listeners: Record<string, (() => void)[]> = {};
    const frames: (() => void)[] = [];
    const window = {
      innerHeight: 1000,
      matchMedia: () => ({ matches: reduce, addEventListener: () => {} }),
      addEventListener: (type: string, fn: () => void) => void (listeners[type] ??= []).push(fn),
      requestAnimationFrame: (fn: () => void) => void frames.push(fn),
    };
    runInNewContext(source, { window, document: { querySelector: (selector: string) => (band && selector === '[data-lead-in-band]' ? bandElement : null) } });
    const scrollTo = (next: number) => {
      box.top = next;
      (listeners.scroll ?? []).forEach((fn) => fn());
      frames.splice(0).forEach((fn) => fn());
    };
    return { bubbles, line, scrollTo };
  };

  it('rests the bubbles in place when the band is centred, and drifts them as it scrolls', () => {
    // Band middle at the viewport middle: top 200 + 300 = 500 of 1000.
    const { bubbles, line, scrollTo } = page({ top: 200 });
    expect(bubbles.style.props.get('--drop')).toBe('0%');
    expect(line.style.transform).toBe('translateY(0px)');
    // A screen lower: the bubbles sit lower and the line higher.
    scrollTo(1200);
    expect(bubbles.style.props.get('--drop')).toBe('14%');
    expect(line.style.transform).toBe('translateY(-24px)');
    // A screen higher: the other way, and never past one screen's worth.
    scrollTo(-3000);
    expect(bubbles.style.props.get('--drop')).toBe('-14%');
    expect(line.style.transform).toBe('translateY(24px)');
  });

  it('moves nothing for a visitor who asks for reduced motion', () => {
    const { bubbles, line, scrollTo } = page({ top: 1200, reduce: true });
    scrollTo(-3000);
    expect(bubbles.style.props.has('--drop')).toBe(false);
    expect(line.style.transform).toBe('');
  });

  it('does nothing on a page without the band', () => {
    expect(() => page({ top: 0, band: false })).not.toThrow();
  });
});

describe('pricing-billing.js', () => {
  const source = readFileSync(join(import.meta.dirname, '..', '..', 'public', 'scripts', 'pricing-billing.js'), 'utf-8');

  const page = () => {
    const attrs = (initial: Record<string, string>) => {
      const map = new Map(Object.entries(initial));
      return { getAttribute: (name: string) => map.get(name) ?? null, setAttribute: (name: string, value: string) => void map.set(name, value) };
    };
    const options = BILLING.options.map((option) => {
      const element = { ...attrs({ 'data-billing-option': option.id, 'aria-pressed': String(option.id === BILLING.initial) }), click: () => {}, listeners: [] as (() => void)[] };
      Object.assign(element, { addEventListener: (_type: string, fn: () => void) => element.listeners.push(fn) });
      element.click = () => element.listeners.forEach((fn) => fn());
      return element;
    });
    const classes = new Set(['mb-10', 'invisible']);
    const switchElement = { classList: { remove: (name: string) => void classes.delete(name), contains: (name: string) => classes.has(name) } };
    const root = {
      ...attrs({ 'data-billing': BILLING.initial }),
      querySelectorAll: (selector: string) => (selector === '[data-billing-option]' ? options : selector === '[data-billing-switch]' ? [switchElement] : []),
    };
    runInNewContext(source, { document: { querySelector: (selector: string) => (selector === '[data-billing-root]' ? root : null) } });
    return { root, options, switchElement };
  };

  it('shows the switch once it can work', () => {
    expect(page().switchElement.classList.contains('invisible')).toBe(false);
  });

  it('sets the billing and the pressed button on each click, and back again', () => {
    const { root, options } = page();
    for (const index of [0, 1, 0]) {
      options[index].click();
      expect(root.getAttribute('data-billing')).toBe(BILLING.options[index].id);
      expect(options.map((option) => option.getAttribute('aria-pressed'))).toEqual(options.map((_, i) => String(i === index)));
    }
  });
});
