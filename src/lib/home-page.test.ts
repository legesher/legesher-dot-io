import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments, stripTags } from './html-text';
import { LINKS } from './links';
import packSamples from './pack-samples.json';
import { NATURAL_LANGUAGE_COUNT, PACK_LANGUAGES, SUPPORTED_LANGUAGES_DOC } from './pricing';
import { API } from './products/api';
import { API_CARD } from './products/api-card';
import { CLI } from './products/cli';
import { CONVERSATIONS, MCP } from './products/mcp';
import { requestView, type CodeFieldView } from './products/request-view';
import { showsRequests } from './products/types';

// The home page: the hero's words and its one button, then the sections below it: their headings and their words.
// The Products section and its three small windows are on /features; they are held here, beside the stand-in that
// runs the script that plays them, round and round. The words are the pages' copy; a change to one is made here in
// the same commit.

const root = join(import.meta.dirname, '..', '..');
const built = join(root, '.vercel', 'output', 'static');
const read = (...parts: string[]) => readFileSync(join(root, ...parts), 'utf-8');
const builtPage = (path: string) => join(built, ...path.split('/'), 'index.html').replace(/\/\/index\.html$/, '/index.html');
const ENTITIES: Record<string, string> = { '&quot;': '"', '&#34;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' };
/** What a reader gets from a piece of markup: its text, with one space wherever the markup has any. */
const words = (html: string) =>
  stripTags(html)
    .replace(/&(?:quot|lt|gt|amp|#34|#39);/g, (entity) => ENTITIES[entity]!)
    .replace(/\s+/g, ' ')
    .trim();
/** The text of every element with this tag name, in page order. */
const texts = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((match) => words(match[1]!));

const PRODUCTS = [
  { demo: 'cli', name: 'Legesher CLI', text: 'Python in your language, from your terminal.', label: 'Explore the CLI', href: '/products/cli' },
  { demo: 'api', name: 'Legesher Bridge API', text: 'Python in your language, for whatever you build.', label: 'Explore the API', href: '/products/api' },
  { demo: 'mcp', name: 'Legesher MCP server', text: 'Python in your language, with your AI assistant.', label: 'Explore the MCP server', href: '/products/mcp' },
];
const PRODUCTS_TITLE = 'For wherever you work.';
// The heading of the plans block opens on these words; its language menu follows them inside the heading.
const PLANS_TITLE = 'Python in your language';
const FIVE_TITLE = "Legesher's Localization Layer";
const FIVE = [
  ['Creation', 'Write code in your own language, and understand what went wrong when it breaks. Your program runs the same way.'],
  ['Education', 'Students learn programming concepts in their native language, with examples from their own culture and context.'],
  ['Research', 'We study how code in your language can help AI models reflect each culture, with communities helping to build them.'],
  ['Innovation', 'Build for the needs you see around you, with solutions that start from a foundation that supports your language.'],
  ['Collaboration', "Work on the same codebase in different languages and still understand each other's contributions."],
];
const CLOSING = 'Legesher is a movement to rewrite who gets to build the digital future';
const SIGN_UP = 'Start Building in Your Language';
const HEADER_SIGN_UP = 'Get Started';

const homeFile = builtPage('');
const featuresFile = builtPage('features');
const builtSuite = existsSync(homeFile) || process.env.CI ? describe : describe.skip;

builtSuite('the built home page (needs npm run build)', () => {
  const html = existsSync(homeFile) ? stripHtmlComments(readFileSync(homeFile, 'utf-8')) : '';
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  /** The section that names this heading as its label, tags included. */
  const section = (heading: string, within = main) => {
    const from = within.indexOf(`aria-labelledby="${heading}"`);
    expect(from, `a section labelled by #${heading}`).toBeGreaterThan(-1);
    const start = within.lastIndexOf('<section', from);
    const body = within.slice(start, within.indexOf('</section>', from) + '</section>'.length);
    expect(body, `the heading #${heading} inside the section it labels`).toContain(`<h2 id="${heading}"`);
    return body;
  };
  // The Products section, on /features.
  const featuresHtml = existsSync(featuresFile) ? stripHtmlComments(readFileSync(featuresFile, 'utf-8')) : '';
  const featuresMain = featuresHtml.slice(featuresHtml.indexOf('<main'), featuresHtml.indexOf('</main>'));
  const products = () => section('products-heading', featuresMain);
  const five = () => section('home-features-heading');
  const closing = () => section('home-closing-heading');
  // The "Code in" block runs to the plans block, which opens on the root the state engine reads.
  const codeIn = () => {
    const from = main.indexOf('language-cycler');
    const plans = main.indexOf(' data-features ', from);
    expect(plans, 'the plans block after the "Code in" block').toBeGreaterThan(from);
    return main.slice(from, main.lastIndexOf('<', plans));
  };

  it('has one top-level heading, and its sections are headed in page order: the plans block under the hero', () => {
    expect(texts(main, 'h1')).toEqual(['Technology finally speaks our language']);
    const headings = texts(main, 'h2').map((heading) => (heading.startsWith(`${PLANS_TITLE} `) ? PLANS_TITLE : heading));
    expect(headings).toEqual(['Code in + build the future.', PLANS_TITLE, FIVE_TITLE, CLOSING]);
    // The plans are one labelled section, with a level-3 heading for each plan under the block's own.
    const plans = section('home-plans-heading');
    expect(plans).toMatch(/<div\b[^>]*\sid="plans"/);
    expect(texts(plans, 'h3')).toHaveLength(3);
    expect(main.indexOf('id="home-plans-heading"')).toBeLessThan(main.indexOf('id="home-features-heading"'));
  });

  it('has no Products section: the three windows are on /features', () => {
    expect(main).not.toMatch(/\sdata-(?:product-demos|demo|product)(?=[\s=>])/);
    expect(html).not.toContain('/scripts/product-demos.js');
    expect(texts(main, 'h2')).not.toContain(PRODUCTS_TITLE);
  });

  describe('the hero', () => {
    const hero = () => main.slice(main.indexOf('<section'), main.indexOf('</section>'));

    it('is the first section, and its paragraph ends on who gets to build the digital future', () => {
      expect(texts(hero(), 'h1')).toEqual(['Technology finally speaks our language']);
      const paragraph = texts(hero(), 'p')[0]!;
      expect(paragraph.endsWith('rewriting who gets to build the digital future.'), paragraph).toBe(true);
    });

    it('has one button, the main action to sign-up', () => {
      const buttons = [...hero().matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
        .map((match) => ({ tag: match[1]!, text: words(match[2]!) }))
        .filter(({ tag }) => /class="[^"]*(?<![\w-])btn(?![\w-])/.test(tag));
      expect(buttons.map(({ text }) => text)).toEqual([SIGN_UP]);
      expect(buttons[0]!.tag).toContain(`href="${LINKS.appSignup}"`);
      expect(buttons[0]!.tag).toMatch(/class="[^"]*\bbtn-main\b/);
    });

    it('says how many languages are supported, counted from the Language Packs', () => {
      expect(NATURAL_LANGUAGE_COUNT).toBe(packSamples.samples.length);
      expect(texts(hero(), 'p')).toContain(`Code in any of our ${NATURAL_LANGUAGE_COUNT} supported languages today!`);
      // The component reads the count; it does not type a number.
      const source = read('src', 'components', 'Hero.astro');
      expect(source).toContain('Code in any of our {NATURAL_LANGUAGE_COUNT} supported languages today!');
      expect(source).not.toMatch(/any of our \d+ supported/);
    });

    // The count line and the row have no ground of their own, so their ink has to hold against whatever part of the
    // hero's cyan glow is behind them: dark ink on it in light, and in dark the page's strongest ink where the glow
    // reaches them (two columns) and no glow behind them at all where it would be at full strength (one column).
    describe('the count line and the row over the glow', () => {
      const tokens = read('src', 'styles', 'globals.css');
      const values = (token: string) => [...tokens.matchAll(new RegExp(`--${token}:\\s*(\\d+) (\\d+) (\\d+);`, 'g'))].map((match) => match.slice(1, 4).map(Number));
      const light = (rgb: number[]) => {
        const [r, g, b] = rgb.map((channel) => (channel / 255 <= 0.03928 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const contrast = (one: number[], other: number[]) => (Math.max(light(one), light(other)) + 0.05) / (Math.min(light(one), light(other)) + 0.05);
      const styleOf = (component: string) => read('src', 'components', component).split('<style')[1]!.replace(/^[^>]*>/, '').replace(/\/\*[\s\S]*?\*\//g, '');
      const rulesOf = (text: string) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: match[1]!.trim(), body: match[2]! }));
      /** A stylesheet's @media blocks, each with its condition and the rules in it, and the rules outside any. */
      const byMedia = (text: string) => {
        const blocks: { condition: string; rules: { selector: string; body: string }[] }[] = [];
        let outside = '';
        let from = 0;
        for (const start of text.matchAll(/@media([^{]*)\{/g)) {
          if (start.index < from) continue;
          let depth = 1;
          let at = start.index + start[0].length;
          const inside = at;
          for (; at < text.length && depth > 0; at += 1) {
            if (text[at] === '{') depth += 1;
            if (text[at] === '}') depth -= 1;
          }
          outside += text.slice(from, start.index);
          blocks.push({ condition: start[1]!.trim(), rules: rulesOf(text.slice(inside, at - 1)) });
          from = at;
        }
        return { blocks, outside: rulesOf(outside + text.slice(from)) };
      };
      /** The count line's tag and the whole row after it, as built. */
      const pair = () => {
        const block = hero().match(/<div\b[^>]*\bclass="pt-6"[^>]*>\s*(<p\b[^>]*>)[^<]*<\/p>\s*(<div\b[^>]*\sdata-language-row(?=[\s=>])[\s\S]*?)<script\b[^>]*\bsrc="\/scripts\/language-row\.js"/);
        expect(block, 'the count line and then the row, the two alone in their block').not.toBeNull();
        return { line: block![1]!, row: block![2]! };
      };
      const classes = (markup: string) => [...markup.matchAll(/\bclass="([^"]*)"/g)].flatMap((match) => match[1]!.split(/\s+/).filter(Boolean));

      it('sit straight on the hero: no ground, fill, border or shadow of their own', () => {
        const { line, row } = pair();
        expect(line).toMatch(/\sid="hero-languages"/);
        expect(hero()).not.toContain('hero-languages-ground');
        // No class that paints, frames or pads, on the line or on anything in the row.
        const paints = /^(?:[a-z0-9-]+:)*-?(?:bg|border|shadow|ring|outline|rounded|backdrop|drop-shadow|divide|p|px|py|pt|pb|ps|pe|pl|pr)(?:-|$)/;
        expect(classes(line + row).filter((cls) => paints.test(cls))).toEqual([]);
        expect(line + row).not.toMatch(/\sstyle=/);
        // No rule that does it either. The row's own stylesheet draws one thing, the ring of keyboard focus.
        const rowRules = rulesOf(styleOf('LanguageRow.astro'));
        expect(rowRules.length).toBeGreaterThan(5);
        for (const { selector, body } of rowRules) {
          expect(body, selector).not.toMatch(/(?:^|[\s;])(?:background(?:-[a-z]+)?|box-shadow|text-shadow|-webkit-text-stroke(?:-[a-z]+)?|filter|backdrop-filter|border(?!-radius)(?:-[a-z]+)*):/);
          if (/(?:^|[\s;])outline:\s*(?!none)/.test(body)) expect(selector, 'an outline is the focus ring only').toMatch(/:focus-visible/);
        }
        // The hero's stylesheet has no rule for the line or the row, and gives no text a shadow or an outline.
        const heroRules = [...byMedia(styleOf('Hero.astro')).blocks.flatMap(({ rules }) => rules), ...byMedia(styleOf('Hero.astro')).outside];
        expect(heroRules.length).toBeGreaterThan(2);
        for (const { selector, body } of heroRules) {
          expect(selector).not.toMatch(/hero-languages|data-language-row|\.language-(?:frame|view|track|list)\b|\b(?:p|ul|li)\b/);
          expect(body, selector).not.toMatch(/(?:^|[\s;])(?:text-shadow|-webkit-text-stroke(?:-[a-z]+)?):/);
        }
      });

      it("are in the page's strongest ink, which holds at 4.5:1 or more over the glow in light and where the glow reaches them in dark", () => {
        const { line, row } = pair();
        expect(classes(line)).toContain('text-ink');
        expect(classes(line)).not.toContain('text-muted-foreground');
        const lists = [...row.matchAll(/<ul\b[^>]*>/g)].map((match) => classes(match[0]));
        expect(lists).toHaveLength(2);
        for (const list of lists) {
          expect(list).toContain('text-ink');
          expect(list).not.toContain('text-muted-foreground');
        }
        // The glow is the brand cyan at full strength at its centre, the same in every theme.
        expect(values('brand-cyan')).toHaveLength(1);
        const [glow] = values('brand-cyan');
        // Light first, then the two dark blocks, which are the same by contract (theme-tokens.test.ts).
        const [inkLight, ...inkDark] = values('ink');
        const [groundLight, ...groundDark] = values('bg');
        const [, ...mutedDark] = values('muted-ink');
        expect(inkDark).toHaveLength(2);
        expect(groundDark).toHaveLength(2);
        // Light: dark ink on the glow at full strength, and on the page where there is none.
        expect(contrast(inkLight!, glow!)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(inkLight!, groundLight!)).toBeGreaterThanOrEqual(4.5);
        // Dark, one column: the glow is not behind the text (the next test), so the ground is the page's dark.
        inkDark.forEach((ink, theme) => expect(contrast(ink, groundDark[theme]!)).toBeGreaterThanOrEqual(4.5));
        // Dark, two columns: the edge of the glow reaches the row's far end. The lightest pixel a browser showed behind
        // the row from 768px to 3840px wide was 63 106 119 (at 3840px). The strongest ink holds on it; the muted ink,
        // which the line and the names had, does not, and no ink holds on the glow at full strength.
        const WORST_BEHIND_THE_ROW_IN_DARK = [63, 106, 119];
        inkDark.forEach((ink) => expect(contrast(ink, WORST_BEHIND_THE_ROW_IN_DARK)).toBeGreaterThanOrEqual(4.5));
        mutedDark.forEach((ink) => expect(contrast(ink, WORST_BEHIND_THE_ROW_IN_DARK)).toBeLessThan(4.5));
        inkDark.forEach((ink) => expect(contrast(ink, glow!)).toBeLessThan(4.5));
      });

      it("in dark under 768px the glow leaves the text: the hero is plain, and the glow is drawn in a box that starts at the window's top", () => {
        const { blocks, outside } = byMedia(styleOf('Hero.astro'));
        // The hero is one column until Tailwind's md (768px), which is where its two halves go side by side.
        expect(hero()).toMatch(/\bclass="[^"]*\bflex-col\b[^"]*\bmd:flex-row\b/);
        const DARK = [
          { selector: ":global(:root:not([data-theme='light']))", condition: /^screen and \(prefers-color-scheme:\s*dark\) and \(max-width:\s*767\.98px\)$/ },
          { selector: ":global(:root[data-theme='dark'])", condition: /^screen and \(max-width:\s*767\.98px\)$/ },
        ];
        for (const { selector, condition } of DARK) {
          const block = blocks.filter((candidate) => condition.test(candidate.condition));
          expect(block, `one @media block for ${selector}`).toHaveLength(1);
          const body = (target: string) => block[0]!.rules.filter((rule) => rule.selector === `${selector} ${target}`).map((rule) => rule.body).join(';');
          // The section's own glow is off: its ground is the page's, with no gradient.
          expect(body('.hero-gradient'), `${selector} .hero-gradient`).toMatch(/^\s*background:\s*rgb\(var\(--bg\)\);?\s*$/);
          // And the glow behind the window is on.
          expect(body('.hero-window::before'), `${selector} .hero-window::before`).toMatch(/^\s*display:\s*block;?\s*$/);
        }
        // Outside those two blocks the window's glow is not shown, and nothing else changes the section's ground.
        const shown = [...blocks.flatMap(({ rules }) => rules), ...outside].filter(({ selector, body }) => /\.hero-window::before$/.test(selector) && /display:\s*block/.test(body));
        expect(shown).toHaveLength(2);
        expect(outside.filter(({ selector }) => /\.hero-gradient/.test(selector))).toEqual([]);
        const glow = outside.filter(({ selector }) => selector === '.hero-window::before').map(({ body }) => body).join(';');
        expect(glow).toMatch(/(?:^|[\s;])display:\s*none/);
        expect(glow).toMatch(/(?:^|[\s;])position:\s*absolute/);
        expect(glow).toMatch(/(?:^|[\s;])z-index:\s*-1/);
        // The box starts at the window's top and never above it, so nothing it paints can be behind the row, which is
        // over the window in a column of its own. It reaches the page's edges and the section's foot.
        const inset = glow.match(/(?:^|[\s;])inset:\s*([^;]+)/)?.[1]?.trim().split(/\s+/);
        expect(inset, 'inset: top sides bottom').toHaveLength(3);
        expect(inset![0]).toBe('0');
        expect(inset![1]).toBe('-1rem');
        expect(inset![2]).toBe('-5rem');
        expect(hero(), 'the section ends 5rem under the window').toMatch(/<section\b[^>]*\bclass="[^"]*\bpb-20\b/);
        expect(hero(), 'the page edge is 1rem from the window').toMatch(/<div\b[^>]*\bclass="container mx-auto px-4"/);
        // It is brightest at the foot and gone before the top of its box, and it does not spread past its box.
        expect(glow).toMatch(/background:\s*radial-gradient\(\s*ellipse farthest-side at right bottom,[^;]*transparent 70%\s*\)/);
        expect(glow).not.toMatch(/(?:^|[\s;])(?:filter|box-shadow|transform|top|margin(?:-[a-z]+)?):/);
        // It fades out under the window, over the section's own 5rem, and is gone at the section's foot: the glow is at
        // full strength in that corner, so without the fade it would stop on a straight line across the page.
        const masks = ['-webkit-mask-image', 'mask-image'].map((property) => glow.match(new RegExp(`(?:^|[\\s;])${property}:\\s*([^;]+)`))?.[1]?.trim());
        expect(masks[0], 'a fade on the glow, for WebKit').toBeTruthy();
        expect(masks[1], 'the same fade under its standard name').toBe(masks[0]);
        const fade = masks[1]!.match(/^linear-gradient\(\s*to bottom,\s*rgb\(var\(--shade\)\) calc\(100% - ([\d.]+rem)\),\s*transparent\s*\)$/);
        expect(fade, 'whole down to the window\'s foot, then clear by the foot of the box').not.toBeNull();
        expect(`-${fade![1]}`, "the fade is as tall as the box's reach under the window").toBe(inset![2]);
        // The box is the window's: its holder is after the row, holds the window and makes the layer the glow sits under.
        const holder = hero().match(/<div\b[^>]*\bclass="([^"]*\bhero-window\b[^"]*)"[^>]*>/);
        expect(holder, 'the window in .hero-window').not.toBeNull();
        expect(holder![1]!.split(/\s+/)).toEqual(expect.arrayContaining(['relative', 'isolate']));
        expect(hero().split('hero-window"').length + hero().split('hero-window ').length - 2, 'one holder').toBe(1);
        const after = hero().slice(holder!.index);
        expect(holder!.index).toBeGreaterThan(hero().search(/<script\b[^>]*\bsrc="\/scripts\/language-row\.js"/));
        expect(after).toMatch(/\sdata-cycle-toggle(?=[\s=>])/);
        expect(after).not.toMatch(/\sdata-language-row(?=[\s=>])|\sid="hero-languages"/);
      });
    });

    describe('the row of languages', () => {
      /** The row: from its opening tag to the tag that closes it, with everything in it. */
      const row = () => {
        const from = hero().search(/<div\b[^>]*\sdata-language-row(?=[\s=>])/);
        expect(from, 'the row of languages in the hero').toBeGreaterThan(-1);
        const rest = hero().slice(from);
        let depth = 0;
        for (const tag of rest.matchAll(/<div\b|<\/div>/g)) {
          depth += tag[0] === '</div>' ? -1 : 1;
          if (depth === 0) return rest.slice(0, tag.index + tag[0].length);
        }
        throw new Error('the row of languages is not closed');
      };
      const lists = () =>
        [...row().matchAll(/<ul\b([^>]*)>([\s\S]*?)<\/ul>/g)].map((match) => ({
          tag: match[1]!,
          items: [...match[2]!.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)].map((item) => ({
            lang: item[1]!.match(/\slang="([^"]*)"/)?.[1],
            dir: item[1]!.match(/\sdir="([^"]*)"/)?.[1],
            text: words(item[2]!),
          })),
        }));
      const hidden = (tag: string) => /\saria-hidden="true"/.test(tag);
      const expected = PACK_LANGUAGES.map(({ code, dir, native }) => ({ lang: code, dir, text: native }));
      const css = () => read('src', 'components', 'LanguageRow.astro').split('<style')[1]!.replace(/^[^>]*>/, '').replace(/\/\*[\s\S]*?\*\//g, '');
      const rulesOf = (text: string) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: match[1]!.trim(), body: match[2]! }));
      /** The stylesheet split in two: what applies only when motion is allowed, and the rest. */
      const split = () => {
        const text = css();
        let moving = '';
        let rest = '';
        let from = 0;
        for (const start of text.matchAll(/@media[^{]*\(prefers-reduced-motion:\s*no-preference\)[^{]*\{/g)) {
          let depth = 1;
          let at = start.index + start[0].length;
          const inside = at;
          for (; at < text.length && depth > 0; at += 1) {
            if (text[at] === '{') depth += 1;
            if (text[at] === '}') depth -= 1;
          }
          rest += text.slice(from, start.index);
          moving += text.slice(inside, at - 1);
          from = at;
        }
        return { moving, rest: rest + text.slice(from) };
      };

      it('stands directly under the count line, in place of the four still names', () => {
        const count = `Code in any of our ${NATURAL_LANGUAGE_COUNT} supported languages today!`;
        expect(hero(), 'the count line with the row as its next element').toMatch(new RegExp(`<p\\b[^>]*>${count}</p>\\s*<div\\b[^>]*\\sdata-language-row(?=[\\s=>])`));
        // No name is typed in the templates: the row is drawn from the packs.
        const letters = /[\u0370-\u03ff\u0400-\u04ff\u0590-\u06ff\u0900-\u0dff\u0e00-\u0e7f\u1000-\u109f\u1200-\u137f\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/;
        expect(read('src', 'components', 'Hero.astro')).not.toMatch(letters);
        expect(read('src', 'components', 'LanguageRow.astro')).not.toMatch(letters);
        expect(read('src', 'components', 'LanguageRow.astro')).toContain('PACK_LANGUAGES.map(');
      });

      it('has every Language Pack once in the list a screen reader reads, and the count line agrees', () => {
        const exposed = lists().filter(({ tag }) => !hidden(tag));
        expect(exposed).toHaveLength(1);
        expect(exposed[0]!.tag).toMatch(/\srole="list"/);
        expect(exposed[0]!.items).toHaveLength(NATURAL_LANGUAGE_COUNT);
        expect(exposed[0]!.items).toEqual(expected);
        // The packs themselves, not only the list made from them: every code once, English among them.
        expect(exposed[0]!.items.map(({ lang }) => lang).sort()).toEqual(packSamples.samples.map(({ code }) => code).sort());
        expect(new Set(exposed[0]!.items.map(({ lang }) => lang)).size).toBe(packSamples.samples.length);
        expect(exposed[0]!.items.map(({ lang }) => lang)).toContain('en');
        // The list is in a group named by the count line.
        const id = hero().match(new RegExp(`<p\\b[^>]*\\sid="([^"]*)"[^>]*>Code in any of our ${NATURAL_LANGUAGE_COUNT} supported`))?.[1];
        expect(id, 'the count line has an id').toBeTruthy();
        expect(row()).toMatch(new RegExp(`<div\\b(?=[^>]*\\srole="group")(?=[^>]*\\saria-labelledby="${id}")[^>]*>`));
      });

      it.each(packSamples.samples.map(({ english, code, name, dir }) => [english, code, name, dir] as const))(
        '%s: in the row once, as its own name, with its language and direction',
        (_, code, name, dir) => {
          expect(name.trim(), 'a native name in the pack data').not.toBe('');
          const exposed = lists().filter(({ tag }) => !hidden(tag)).flatMap(({ items }) => items);
          expect(exposed.filter(({ lang }) => lang === code)).toEqual([{ lang: code, dir: dir === 'rtl' ? 'rtl' : 'ltr', text: name }]);
        },
      );

      it('repeats the list once for the loop, hidden from a screen reader', () => {
        const repeated = lists().filter(({ tag }) => hidden(tag));
        expect(lists()).toHaveLength(2);
        expect(repeated).toHaveLength(1);
        expect(repeated[0]!.items).toEqual(expected);
        // Only the row's own group takes the keyboard.
        expect(row().match(/<(?:a|button|input|select|textarea)\b/g)).toBeNull();
        expect(row().match(/\stabindex="/g)).toHaveLength(1);
        // As built the repeat is not shown; it shows only on a row its script has armed.
        expect(rulesOf(split().rest).some(({ selector, body }) => /\[aria-hidden=['"]true['"]\]/.test(selector) && /display:\s*none/.test(body))).toBe(true);
      });

      it('has no control of its own and no words beside its names, and the hero window keeps its pause control', () => {
        // Nothing to press in the row: no button, nothing that plays one, no pressed state, no picture.
        expect(row()).not.toMatch(/<(?:button|svg|summary)\b/);
        expect(row()).not.toMatch(/\s(?:role="(?:button|switch)"|aria-pressed|aria-label|title|data-language-row-toggle)(?=[\s=>])/);
        // Nothing to read but the names, each list holding only its items.
        expect(words(row().replace(/<ul\b[\s\S]*?<\/ul>/g, ''))).toBe('');
        // What was only the control's is gone from the component and from its script.
        expect(read('src', 'components', 'LanguageRow.astro')).not.toMatch(/<button\b|<svg\b|language-toggle|aria-pressed|aria-label(?!ledby)/);
        expect(read('public', 'scripts', 'language-row.js')).not.toMatch(/toggle|aria-pressed/i);
        // The window's control is as it was, and its name is on the page's hero once.
        const windowToggles = [...hero().matchAll(/<button\b[^>]*\sdata-cycle-toggle(?=[\s=>])[^>]*>/g)].map((match) => match[0]);
        expect(windowToggles).toHaveLength(1);
        const label = windowToggles[0]!.match(/\saria-label="([^"]*)"/)?.[1];
        expect(label, "the hero window's pause control has a name").toBeTruthy();
        expect(windowToggles[0]).toMatch(/\saria-pressed="false"/);
        expect(hero().split(`aria-label="${label}"`), 'one control with that name in the hero').toHaveLength(2);
      });

      it('is still and whole as built: it moves only once its script has armed it, and never under reduced motion', () => {
        for (const attribute of ['data-ready', 'data-paused', 'hidden', 'inert', 'style']) expect(row(), attribute).not.toMatch(new RegExp(`\\s${attribute}(?=[\\s=>])`));
        expect(row()).not.toMatch(/\son[a-z]+=/);
        const { moving, rest } = split();
        const animates = ({ selector, body }: { selector: string; body: string }) => !selector.startsWith('@') && !/^(?:from|to|\d+%)/.test(selector) && /(?:^|[\s;])animation(?:-name)?:/.test(body);
        const animated = rulesOf(moving).filter(animates);
        expect(animated.length, 'a rule that moves the row').toBeGreaterThan(0);
        // Only an armed row moves, and only for a visitor who has not asked for reduced motion.
        for (const { selector } of animated) expect(selector).toContain('[data-language-row][data-ready]');
        expect(rulesOf(rest).filter(animates).map(({ selector }) => selector)).toEqual([]);
      });

      // The row moves for longer than five seconds and has no control, so each kind of input has its own way to stop
      // it (WCAG 2.2.2): the pointer over it, the keyboard on it, a tap on it.
      it('holds still under the pointer, while the keyboard is on it, and after a tap', () => {
        const selectors = (pattern: RegExp) =>
          rulesOf(split().moving)
            .filter(({ body }) => pattern.test(body))
            .flatMap(({ selector }) => selector.split(',').map((part) => part.trim()));
        const held = selectors(/animation-play-state:\s*paused/);
        const each = (wanted: RegExp) => held.filter((selector) => wanted.test(selector));
        expect(each(/\[data-paused\]/), 'held after a tap').not.toEqual([]);
        expect(each(/\.language-view:hover\b/), 'held under the pointer').not.toEqual([]);
        expect(each(/\.language-view:focus-visible\b/), 'held while the keyboard is on it').not.toEqual([]);
        // Every held state is a state of an armed row, and what it holds is the track that moves.
        for (const selector of held) {
          expect(selector).toMatch(/^\[data-language-row\]\[data-ready\]/);
          expect(selector).toMatch(/\.language-track$/);
        }
        // The pointer's hold is asked for only where there is a pointer that can rest on the row.
        const text = css();
        const hover = text.match(/@media[^{]*\(hover:\s*hover\)[^{]*\{/);
        expect(hover, 'a rule set for a pointer that hovers').not.toBeNull();
        expect(hover![0]).toMatch(/\(prefers-reduced-motion:\s*no-preference\)/);
        expect(text.slice(0, hover!.index)).not.toMatch(/:hover/);
      });

      it('can be scrolled by hand while the keyboard or a tap holds it, and not while it moves', () => {
        const moving = rulesOf(split().moving).map(({ selector, body }) => ({ selectors: selector.split(',').map((part) => part.trim()), body }));
        const view = (wanted: RegExp) => moving.filter(({ selectors }) => selectors.some((selector) => wanted.test(selector)));
        // Moving: the names past the edges are cut off, with no bar to drag.
        const armed = view(/^\[data-language-row\]\[data-ready\] \.language-view$/).map(({ body }) => body).join(';');
        expect(armed).toMatch(/(?:^|[\s;])overflow:\s*hidden/);
        // Held by the keyboard or by a tap: the arrow keys and a finger move it.
        for (const state of [/^\[data-language-row\]\[data-ready\] \.language-view:focus-visible$/, /^\[data-language-row\]\[data-ready\]\[data-paused\] \.language-view$/]) {
          const scrolled = view(state).map(({ body }) => body).join(';');
          expect(scrolled, String(state)).toMatch(/(?:^|[\s;])overflow-x:\s*auto/);
        }
        // The group is what the keyboard lands on, so it is what the keys scroll.
        expect(row()).toMatch(/<div\b(?=[^>]*\sclass="[^"]*\blanguage-view\b)(?=[^>]*\stabindex="0")(?=[^>]*\sdata-language-row-view(?=[\s=>]))[^>]*>/);
      });

      it('does not make the hero wider than its column: the row takes the room it is given, not the width of its names', () => {
        const frame = row().match(/<div\b[^>]*\sclass="([^"]*\blanguage-frame\b[^"]*)"/)?.[1] ?? '';
        expect(frame.split(/\s+/)).toEqual(expect.arrayContaining(['min-w-0', 'flex-1']));
        const sized = rulesOf(split().rest).filter(({ selector }) => selector === '.language-frame').map(({ body }) => body).join(';');
        expect(sized, 'contain: inline-size on .language-frame').toMatch(/(?:^|[\s;])contain:\s*inline-size\s*(?:;|$)/);
      });
    });
  });

  it('opens the "Code in" paragraph on its first sentence in bold', () => {
    expect(texts(codeIn(), 'strong')).toEqual(['Legesher is the localization layer for code.']);
    expect(codeIn()).toMatch(/<strong class="[^"]*\bfont-bold\b[^"]*"[^>]*>Legesher is the localization layer for code\.<\/strong>/);
  });

  it('ends the "Code in" block on one text link to the supported languages, with an arrow a screen reader skips, and no button', () => {
    const block = codeIn();
    const links = [...block.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({ tag: match[1]!, body: match[2]!, text: words(match[2]!) }));
    expect(links.map(({ text }) => text)).toEqual(['See our supported languages →']);
    // The arrow is decoration: the link's name is its words.
    expect(links[0]!.body).toMatch(/^See our supported languages <span aria-hidden="true"[^>]*>→<\/span>$/);
    expect(links[0]!.tag).toContain(`href="${SUPPORTED_LANGUAGES_DOC}"`);
    expect(links[0]!.tag).not.toMatch(/class="[^"]*\bbtn\b/);
    expect(block).not.toMatch(/<button\b/);
  });

  describe('the Products section, on /features', () => {
    const items = () => [...products().matchAll(/<li\b[^>]*\sdata-product="([^"]*)"[^>]*>([\s\S]*?)<\/li>/g)].map((match) => ({ href: match[1]!, body: match[2]! }));
    const windowOf = (demo: string) => {
      const body = products();
      const from = body.indexOf(`data-demo="${demo}"`);
      expect(from, `the ${demo} window`).toBeGreaterThan(-1);
      return body.slice(body.lastIndexOf('<figure', from), body.indexOf('</figure>', from));
    };

    it('is headed "For wherever you work." and shows each product as one window with its name, its line and its link under it', () => {
      expect(texts(products(), 'h2')).toEqual([PRODUCTS_TITLE]);
      expect(featuresHtml.match(/<script\b[^>]*\ssrc="\/scripts\/product-demos\.js"/g)).toHaveLength(1);
      expect(items().map(({ href }) => href)).toEqual(PRODUCTS.map(({ href }) => href));
      items().forEach(({ body }, index) => {
        const product = PRODUCTS[index]!;
        expect(body.match(/<figure\b[^>]*\sdata-demo="(\w+)"/g), product.name).toHaveLength(1);
        expect(body).toContain(`data-demo="${product.demo}"`);
        expect(body.indexOf('</figure>'), `${product.name}: the window stands over the words`).toBeLessThan(body.indexOf('<h3'));
        expect(texts(body, 'h3')).toEqual([product.name]);
        expect(words(body.slice(body.indexOf('</h3>')))).toBe(`${product.text} ${product.label}`);
        expect(body).toMatch(new RegExp(`<a href="${product.href}"[^>]*>${product.label}</a>`));
      });
    });

    it('CLI: the window is the last run of the CLI page\'s first terminal, command and output', () => {
      if (showsRequests(CLI)) throw new Error('the CLI page has no terminal recording');
      const steps = CLI.recording.sessions[CLI.hero.session]!.steps;
      const run = steps[steps.length - 1]!;
      const lines = [...windowOf('cli').matchAll(/<div class="[^"]*"[^>]*\sdata-beat[^>]*>([\s\S]*?)<\/div>/g)].map((match) => words(match[1]!));
      expect(lines).toEqual([`$ ${run.command}`, ...run.output.split('\n').map((line) => line.trim())]);
      // The title bar names the file the command runs.
      expect(windowOf('cli').match(/<span class="[^"]*\btruncate\b[^"]*"[^>]*>([^<]*)<\/span>/)?.[1]).toBe(run.command.split(' ').find((word) => word.endsWith('.py')));
    });

    it('API: the window is the hand-written request and its reply, each in its language and direction', () => {
      const { exchange } = API_CARD;
      const view = requestView(exchange, API_CARD.drawing);
      const code = (fields: typeof view.request) => fields.find((field): field is CodeFieldView => field.kind === 'code')!;
      const shown = [...windowOf('api').matchAll(/<div class="[^"]*\bbg-win-deep\b[^"]*" lang="([^"]*)" dir="([^"]*)">([\s\S]*?)<\/div>\s*<\/div>/g)];
      expect(shown.map((match) => ({ lang: match[1], dir: match[2], text: words(match[3]!) }))).toEqual(
        [code(view.request), code(view.response)].map((field) => ({ lang: field.lang, dir: field.dir, text: field.lines.map((line) => line.map((part) => part.text).join('')).join(' ') })),
      );
      const bar = windowOf('api');
      expect(words(bar.slice(bar.indexOf('<p'), bar.indexOf('</p>')))).toBe(`${exchange.request.method} ${exchange.request.path}`);
      expect(words(bar)).toContain(`status ${exchange.response.status}`);
      expect(texts(bar, 'figcaption')).toEqual([`${exchange.label}.`]);
    });

    it('MCP server: the window is what the person asked, in their language, and the first thing Legesher did', () => {
      const conversation = CONVERSATIONS[0]!;
      const check = conversation.ask.checks.find((entry) => entry.ok) ?? conversation.ask.checks[0]!;
      const body = windowOf('mcp');
      expect(body).toContain(`lang="${conversation.language.code}" dir="${conversation.language.dir}">${conversation.ask.prompt}</p>`);
      expect(words(body)).toBe(`${MCP.window.assistant} A person writes: ${conversation.ask.prompt} Legesher ${check.text.replaceAll('`', '')}`);
    });

    it('is whole without its script: nothing in the built row is hidden or waiting to be shown', () => {
      const row = products();
      expect(row).toMatch(/<ul\b[^>]*\sdata-product-demos(?=[\s>])/);
      for (const attribute of ['data-armed', 'data-shown', 'hidden', 'inert', 'style']) expect(row, attribute).not.toMatch(new RegExp(`\\s${attribute}(?=[\\s=>])`));
      // In the stylesheet a line is see-through or moved only while the script has the row armed,
      // and only on a screen, so a printed page is whole.
      const css = read('src', 'components', 'Products.astro').split('<style')[1]!.replace(/\/\*[\s\S]*?\*\//g, '');
      const hides = /(?:^|[\s;])(?:opacity:\s*0(?![.\d])|visibility:\s*hidden|display:\s*none|transform:)/;
      const hiding = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((match) => hides.test(match[2]!)).map((match) => match[1]!.trim());
      expect(hiding.length).toBeGreaterThan(0);
      for (const selector of hiding) expect(selector).toContain('[data-product-demos][data-armed]');
      // A line fades only once it has come in, so arming the row hides the others at once and fades none out.
      const fading = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((match) => /(?:^|[\s;])transition\b/.test(match[2]!)).map((match) => match[1]!.trim());
      expect(fading.length).toBeGreaterThan(0);
      for (const selector of fading) expect(selector).toContain('[data-shown]');
      const screen = css.indexOf('@media screen {');
      expect(screen).toBeGreaterThan(-1);
      let depth = 0;
      let end = -1;
      for (let at = screen; at < css.length && end < 0; at += 1) {
        if (css[at] === '{') depth += 1;
        if (css[at] === '}' && (depth -= 1) === 0) end = at;
      }
      expect(end).toBeGreaterThan(screen);
      expect(css.slice(0, screen)).not.toContain('[data-armed]');
      expect(css.slice(end)).not.toContain('[data-armed]');
    });

    it('puts each window in a tile of its own, which is what the script watches', () => {
      for (const { body } of items()) expect(body).toMatch(/<div\b[^>]*\sdata-demo-tile(?=[\s=>])[^>]*>\s*<figure\b[^>]*\sdata-demo="/);
    });

    it('takes under five seconds to bring in all three the first time, and then goes round again', () => {
      const demos = PRODUCTS.map(({ demo }) => {
        const body = windowOf(demo);
        const beats = [...body.matchAll(/<\w+\b([^>]*\sdata-beat(?=[\s=>])[^>]*)>/g)];
        return beats.map((beat, index) => {
          const inside = body.slice(beat.index, beats[index + 1]?.index ?? body.length);
          const typed = inside.match(/<span data-typed>([^<]*)<\/span>/)?.[1];
          return { wait: beat[1]!.match(/\sdata-wait="(\d+)"/)?.[1], typed: typed === undefined ? undefined : words(typed) };
        });
      });
      for (const beats of demos) expect(beats.length).toBeGreaterThan(0);
      expect(demos.flat().filter(({ typed }) => typed !== undefined)).toHaveLength(1);
      const page = standIn({ demos });
      page.onScreen(0, 1, 2);
      const whole = () => demos.every((beats, index) => page.shown(index) === beats.length);
      page.until(whole);
      expect(demos.map((_, index) => page.shown(index))).toEqual(demos.map((beats) => beats.length));
      // The last line still fades in after its timer.
      const fade = Number(read('src', 'components', 'Products.astro').match(/\bopacity ([\d.]+)s/)?.[1]) * 1000;
      expect(fade).toBeGreaterThan(0);
      expect(page.waited() + fade).toBeLessThan(5000);
      expect(page.waited()).toBeGreaterThan(1000);
      // The round goes on: the first window plays again, after a rest long enough to read all three.
      const first = page.waited();
      page.until(() => page.shown(0) < demos[0]!.length);
      expect(page.waited() - first).toBeGreaterThanOrEqual(3000);
      page.until(whole);
      expect(page.timers.length).toBeGreaterThan(0);
    });
  });

  describe('the five', () => {
    it('have their own section heading, and each its own heading under it', () => {
      const body = five();
      expect(body).toMatch(/<section id="features"/);
      expect(texts(body, 'h2')).toEqual([FIVE_TITLE]);
      expect(body).toMatch(/<h2 id="home-features-heading"/);
      expect(texts(body, 'h3')).toEqual(FIVE.map(([title]) => title));
    });

    it('say their words, one row each, with the link to the education page under Education', () => {
      const rows = [...five().matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => match[1]!);
      expect(rows).toHaveLength(FIVE.length);
      rows.forEach((row, index) => {
        const [title, sentence] = FIVE[index]!;
        const more = title === 'Education' ? ' See Legesher for Education' : '';
        expect(words(row)).toBe(`${title} ${sentence}${more}`);
        // Each drawing is there twice, once for each theme, and says nothing to a screen reader.
        expect(row.match(/<img\b[^>]*\salt=""[^>]*>/g), title).toHaveLength(2);
      });
      expect(five()).toMatch(/<a href="\/for\/education"[^>]*>See Legesher for Education<\/a>/);
    });
  });

  describe('the closing section', () => {
    it('stands on the charcoal band of keys, dark in both themes, not on the pale cyan wash', () => {
      const body = closing();
      const tag = body.slice(0, body.indexOf('>') + 1);
      expect(tag).toMatch(/class="[^"]*\bbg-band-deep\b/);
      expect(tag).toMatch(/class="[^"]*\btext-band-ink\b/);
      // On a band the main button takes the dark control tokens and its focus ring (controls.test.ts).
      expect(tag).toMatch(/class="[^"]*(?<![\w-])on-band(?![\w-])/);
      // The keys are a picture behind the words, and say nothing to a screen reader.
      expect(body).toMatch(/<div\b(?=[^>]*\bclass="[^"]*\bkeyboard-backdrop\b)(?=[^>]*\saria-hidden="true")[^>]*>/);
      expect(body).not.toMatch(/(?:^|[\s"])(?:on-wash|bg-wash-[a-z-]+)(?=[\s"])/);
    });

    it("keeps the band's text at 7:1 or more against it, in every theme", () => {
      const css = read('src', 'styles', 'globals.css');
      const values = (token: string) => [...css.matchAll(new RegExp(`--${token}:\\s*(\\d+) (\\d+) (\\d+);`, 'g'))].map((match) => match.slice(1, 4).map(Number));
      const light = (rgb: number[]) => {
        const [r, g, b] = rgb.map((channel) => (channel / 255 <= 0.03928 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const contrast = (one: number[], other: number[]) => (Math.max(light(one), light(other)) + 0.05) / (Math.min(light(one), light(other)) + 0.05);
      // One value each: the band does not change with the theme.
      expect(values('band-deep')).toHaveLength(1);
      expect(values('band-ink')).toHaveLength(1);
      expect(contrast(values('band-ink')[0]!, values('band-deep')[0]!)).toBeGreaterThanOrEqual(7);
    });

    it('is its line and the main action to sign-up, with no link to the plans, and the last section of the page', () => {
      const body = closing();
      expect(texts(body, 'h2')).toEqual([CLOSING]);
      const links = [...body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({ tag: match[1]!, text: words(match[2]!) }));
      expect(links.map(({ text }) => text)).toEqual([SIGN_UP]);
      expect(links[0]!.tag).toContain(`href="${LINKS.appSignup}"`);
      expect(links[0]!.tag).toMatch(/class="[^"]*\bbtn-main\b/);
      expect(body).not.toContain('href="/pricing"');
      expect(main.indexOf('aria-labelledby="home-closing-heading"')).toBeGreaterThan(main.indexOf('aria-labelledby="home-features-heading"'));
      // Nothing follows it in the page's own content: the newsletter is in the footer (footer-newsletter.test.ts).
      const after = main.slice(main.indexOf(body) + body.length);
      expect(main.indexOf(body)).toBeGreaterThan(-1);
      expect(after).not.toMatch(/<(?:section|form|h2)\b/);
    });
  });
});

// ------------------------------------------------------ the sign-up buttons

// Two labels: Get Started in the header, on every page, and one label on a page's own button.
// These pages have a button of their own; any other built page that gains one is held to the label too.
// The pricing page is the one named exception: the buttons on its Community and Pro cards say Get Started.
const OWN_SIGN_UP_LABEL: Record<string, string> = { pricing: HEADER_SIGN_UP };
const OWN_SIGN_UP_PAGES = ['', 'products/cli', 'products/api', 'products/mcp', 'pricing', 'features'];
/** Every built page, as its path under the site root ('' is the home page). */
const builtPages = (dir = built): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return builtPages(join(dir, entry.name));
    return entry.name === 'index.html' ? [relative(built, dir).split(sep).join('/')] : [];
  });

builtSuite('the sign-up buttons (needs npm run build)', () => {
  const pages = existsSync(built) ? builtPages() : [];
  const buttons = (path: string) => {
    const all = [...stripHtmlComments(readFileSync(builtPage(path), 'utf-8')).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
      .map((match) => ({ tag: match[1]!, text: words(match[2]!) }))
      .filter(({ tag }) => tag.includes(`href="${LINKS.appSignup}`) && /class="[^"]*(?<![\w-])btn(?![\w-])/.test(tag));
    return { header: all.filter(({ tag }) => /\bbtn-signup\b/.test(tag)), own: all.filter(({ tag }) => !/\bbtn-signup\b/.test(tag)) };
  };

  it('the header says Get Started on every built page', () => {
    expect(pages).toEqual(expect.arrayContaining(OWN_SIGN_UP_PAGES));
    for (const path of pages) {
      const { header } = buttons(path);
      expect(header.length, `/${path}: the header button`).toBeGreaterThan(0);
      expect([...new Set(header.map(({ text }) => text))], `/${path}`).toEqual([HEADER_SIGN_UP]);
    }
  });

  it.each(OWN_SIGN_UP_PAGES)("/%s has a sign-up button of its own", (path) => {
    expect(buttons(path).own.length).toBeGreaterThan(0);
  });

  it("a page's own sign-up button says Start Building in Your Language, on every built page that has one but the pricing page", () => {
    for (const path of Object.keys(OWN_SIGN_UP_LABEL)) expect(pages, `/${path} is named as an exception`).toContain(path);
    for (const path of pages) {
      const label = OWN_SIGN_UP_LABEL[path] ?? SIGN_UP;
      expect([...new Set(buttons(path).own.map(({ text }) => text))], `/${path}`).toEqual(buttons(path).own.length ? [label] : []);
    }
  });

  it('the pricing page says Get Started on its Community and Pro cards, and nowhere else outside the header', () => {
    const { own } = buttons('pricing');
    expect(own.map(({ text }) => text)).toEqual([HEADER_SIGN_UP, HEADER_SIGN_UP]);
  });

  it('the Legesher Bridge API page is described with the words of its headline', () => {
    expect(API.meta.description).toContain('to whatever you build.');
    expect(API.meta.description).not.toContain('your own app');
    const html = readFileSync(builtPage('products/api'), 'utf-8');
    const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
    expect(words(description)).toBe(API.meta.description);
  });
});

// ------------------------------------------------- the script that plays the windows

type Beat = { wait?: string; typed?: string };
// Two windows: a command that is typed with two lines of output, and two lines that come in whole.
const SAMPLE: Beat[][] = [[{ typed: 'legesher run greet.py --lang ar' }, { wait: '90' }, {}], [{ wait: '700' }, { wait: '500' }]];

/** A stand-in for the row, its windows and their lines, enough for public/scripts/product-demos.js to run against. */
function standIn({ reduce = false, observer = true, demos = SAMPLE }: { reduce?: boolean; observer?: boolean; demos?: Beat[][] } = {}) {
  type Node = { className: string; textContent: string; children: Node[]; attributes: Map<string, string>; previousSibling?: Node };
  const node = (textContent = ''): Node => ({ className: '', textContent, children: [], attributes: new Map() });
  const typedElement = (self: Node) => ({
    get textContent() {
      return self.children.length ? self.children.map((child) => child.textContent).join('') : self.textContent;
    },
    set textContent(value: string) {
      self.textContent = value;
      self.children = [];
    },
    appendChild(child: Node) {
      child.previousSibling = self.children[self.children.length - 1];
      self.children.push(child);
    },
  });
  const element = (self: Node, typed?: Node) => ({
    self,
    getAttribute: (name: string) => self.attributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => void self.attributes.set(name, value),
    removeAttribute: (name: string) => void self.attributes.delete(name),
    querySelector: (selector: string) => (selector === '[data-typed]' && typed ? typedElement(typed) : null),
  });
  const windows = demos.map((beats) =>
    beats.map((beat) => {
      const self = node();
      if (beat.wait) self.attributes.set('data-wait', beat.wait);
      return { self, typed: beat.typed === undefined ? undefined : node(beat.typed) };
    }),
  );
  /** Something the script can listen on: a window's tile, or the card the tile and the link are in. */
  type Listener = (event: { pointerType?: string }) => void;
  const listening = () => {
    const listeners: Record<string, Listener[]> = {};
    return {
      listeners,
      addEventListener: (name: string, run: Listener) => void (listeners[name] ??= []).push(run),
      send: (name: string, event: { pointerType?: string } = {}) => (listeners[name] ?? []).forEach((run) => run(event)),
    };
  };
  // Each window sits in a tile of its own, its parent, and the tile in a card.
  const cards = windows.map(() => listening());
  const tiles = windows.map((_, index) => ({ ...listening(), parentNode: cards[index] }));
  const demoElements = windows.map((beats, index) => ({
    parentNode: tiles[index],
    querySelectorAll: (selector: string) => (selector === '[data-beat]' ? beats.map(({ self, typed }) => element(self, typed)) : []),
  }));
  const typedNodes = windows.flat().flatMap(({ typed }) => (typed ? [typed] : []));
  const row = node();
  const rowElement = {
    ...element(row),
    querySelectorAll: (selector: string) => {
      if (selector === '[data-demo]') return demoElements;
      if (selector === '.pd-rest') return typedNodes.flatMap((typed) => typed.children.filter((child) => child.className === 'pd-rest'));
      return [];
    },
  };
  // The page's clock: a timer runs when its time comes, the earliest first.
  const timers: { run: () => void; at: number }[] = [];
  let now = 0;
  type Entry = { isIntersecting: boolean; target: unknown };
  const watch = { made: 0, options: undefined as { rootMargin?: string; threshold?: number } | undefined, callback: (_: Entry[]) => {}, watching: new Set<unknown>() };
  const media = { matches: reduce, listener: undefined as (() => void) | undefined, addEventListener: (_: string, listener: () => void) => void (media.listener = listener) };
  const context: Record<string, unknown> = {
    document: {
      querySelectorAll: (selector: string) => (selector === '[data-product-demos]' ? [rowElement] : []),
      createElement: () => node(),
    },
    window: { matchMedia: () => media },
    setTimeout: (run: () => void, delay = 0) => timers.push({ run, at: now + delay }),
  };
  if (observer) {
    context.IntersectionObserver = class {
      constructor(callback: (entries: Entry[]) => void, options?: { rootMargin?: string; threshold?: number }) {
        watch.made += 1;
        watch.callback = callback;
        watch.options = options;
      }
      observe(target: unknown) {
        watch.watching.add(target);
      }
      unobserve(target: unknown) {
        watch.watching.delete(target);
      }
      disconnect() {
        watch.watching.clear();
      }
    };
    (context.window as Record<string, unknown>).IntersectionObserver = context.IntersectionObserver;
  }
  runInNewContext(read('public', 'scripts', 'product-demos.js'), context);
  /** Runs the next timer due, and says whether there was one. */
  const tick = () => {
    if (!timers.length) return false;
    const next = timers.reduce((first, timer) => (timer.at < first.at ? timer : first));
    timers.splice(timers.indexOf(next), 1);
    now = next.at;
    next.run();
    return true;
  };
  /** How many of a window's lines have come in. */
  const shown = (index: number) => windows[index]!.filter(({ self }) => self.attributes.has('data-shown')).length;
  /** What a reader sees of each typed command: the letters typed so far, or all of it where the script never split it. */
  const typedText = () => typedNodes.map((typed) => (typed.children.length ? typed.children.filter((child) => child.className !== 'pd-rest').map((child) => child.textContent).join('') : typed.textContent));
  /** Whether every line of a window, and every letter of its command, is there. */
  const whole = (index: number) =>
    shown(index) === windows[index]!.length &&
    windows[index]!.every(({ typed }) => !typed || typed.children.filter((child) => child.className === 'pd-rest').every((child) => child.textContent === ''));
  return {
    row,
    watch,
    media,
    timers,
    tick,
    settle: () => {
      for (let rounds = 0; rounds < 10000 && tick(); rounds += 1);
    },
    /** Runs timers until this is so, and fails if it never is. */
    until: (so: () => boolean, what = 'what was waited for') => {
      for (let rounds = 0; rounds < 20000 && !so(); rounds += 1) expect(tick(), `${what}: nothing is left to run`).toBe(true);
      expect(so(), what).toBe(true);
    },
    /** Runs the timers of the next stretch of time, looking after each one. */
    during: (ms: number, look: () => void = () => {}) => {
      const end = now + ms;
      while (timers.some((timer) => timer.at <= end)) {
        tick();
        look();
      }
      now = end;
    },
    /** How long the page has been running, in milliseconds. */
    waited: () => now,
    /** The browser reports the tiles of these windows, in this order, as on screen. */
    onScreen: (...indexes: number[]) => watch.callback(indexes.map((index) => ({ isIntersecting: true, target: tiles[index] }))),
    /** The browser reports the tiles of these windows as gone from the screen. */
    offScreen: (...indexes: number[]) => watch.callback(indexes.map((index) => ({ isIntersecting: false, target: tiles[index] }))),
    /** The pointer comes over a window's tile, or leaves it. */
    pointer: (index: number, over: boolean, pointerType = 'mouse') => tiles[index]!.send(over ? 'pointerenter' : 'pointerleave', { pointerType }),
    /** A press on a window's tile with a finger, a pen or the mouse: the pointer goes down, then the click follows. */
    press: (index: number, pointerType: string) => {
      tiles[index]!.send('pointerdown', { pointerType });
      tiles[index]!.send('click');
    },
    /** The keyboard comes to the link in a window's card, or leaves it. */
    keyboard: (index: number, on: boolean) => cards[index]!.send(on ? 'focusin' : 'focusout'),
    /** Whether each window's tile is being watched. */
    watched: () => tiles.map((tile) => watch.watching.has(tile)),
    watching: () => watch.watching.size,
    shown,
    typedText,
    whole,
    /** What is still to be typed, held see-through. */
    restText: () => typedNodes.map((typed) => typed.children.filter((child) => child.className === 'pd-rest').map((child) => child.textContent).join('')),
  };
}

const COMMAND = SAMPLE[0]![0]!.typed!;
/** Long enough for every window of the sample to have had several turns. */
const A_WHILE = 60000;

describe('public/scripts/product-demos.js', () => {
  it('leaves the windows whole for a visitor who asks for reduced motion', () => {
    const page = standIn({ reduce: true });
    expect([...page.row.attributes.keys()]).toEqual([]);
    expect(page.watch.made).toBe(0);
    expect(page.typedText()).toEqual([COMMAND]);
    expect(page.restText()).toEqual(['']);
    expect(page.timers).toEqual([]);
  });

  it('leaves the windows whole where the browser cannot tell it when a window is on screen', () => {
    const page = standIn({ observer: false });
    expect([...page.row.attributes.keys()]).toEqual([]);
    expect(page.typedText()).toEqual([COMMAND]);
    expect(page.restText()).toEqual(['']);
    expect(page.timers).toEqual([]);
  });

  // A share of the row, or of a window, can be more than a short screen holds, and then it would never
  // count as on screen and its lines would stay see-through. So each window is watched by itself, and
  // from its first pixel past a margin, not from a share of it. What is watched is the window's tile:
  // tiles side by side share a top, so their windows arrive together, where the windows' own tops differ.
  it('watches each window by itself, through its tile, from its edge and not from a share of it', () => {
    const page = standIn();
    expect(page.row.attributes.has('data-armed')).toBe(true);
    expect(page.watch.made).toBe(1);
    expect(page.watched()).toEqual([true, true]);
    expect(page.watching()).toBe(SAMPLE.length);
    expect(page.watch.options?.threshold).toBe(0);
    expect(page.watch.options?.rootMargin).toMatch(/^0px 0px -(?:[1-9]|[1-4]\d)% 0px$/);
  });

  it('plays a window when it is on screen, to the end, and again after a rest, and goes on watching it', () => {
    const page = standIn();
    // Off screen: nothing starts.
    page.offScreen(0, 1);
    expect(page.timers).toEqual([]);
    expect([page.shown(0), page.shown(1)]).toEqual([0, 0]);
    expect(page.typedText()).toEqual(['']);
    // The first window is on screen: it plays through, and the second waits.
    page.onScreen(0);
    page.until(() => page.whole(0), 'the first window, whole');
    expect(page.typedText()).toEqual([COMMAND]);
    expect(page.restText()).toEqual(['']);
    expect(page.shown(1)).toBe(0);
    expect(page.watched()).toEqual([true, true]);
    // It rests, whole, and then plays again from its first line.
    const finished = page.waited();
    page.until(() => !page.whole(0), 'the first window, cleared for its next turn');
    expect(page.waited() - finished).toBeGreaterThanOrEqual(3000);
    expect(page.shown(0)).toBe(1);
    expect(page.typedText()).toEqual(['']);
    expect(page.restText()).toEqual([COMMAND]);
    page.until(() => page.whole(0), 'the first window, whole again');
    expect(page.shown(1)).toBe(0);
  });

  it('plays windows that are on screen together one after another, in page order', () => {
    const page = standIn();
    page.onScreen(1, 0);
    let steps = 0;
    while (!page.whole(0)) {
      expect(page.shown(1), 'the second window waits for the first').toBe(0);
      expect(page.tick()).toBe(true);
      expect((steps += 1)).toBeLessThan(1000);
    }
    page.until(() => page.whole(1), 'the second window, whole');
    expect(page.whole(0)).toBe(true);
  });

  it('lets a window finish before one that comes on screen while it plays', () => {
    const page = standIn();
    page.onScreen(0);
    expect(page.tick()).toBe(true);
    expect(page.shown(0)).toBe(1);
    page.onScreen(1);
    let steps = 0;
    while (!page.whole(0)) {
      expect(page.shown(1), 'the second window waits for the one that is playing').toBe(0);
      expect(page.tick()).toBe(true);
      expect((steps += 1)).toBeLessThan(1000);
    }
    expect(steps).toBeGreaterThan(COMMAND.length);
    page.until(() => page.whole(1), 'the second window, whole');
  });

  it('goes round in page order, one window at a time, and every other window stays whole meanwhile', () => {
    const page = standIn();
    page.onScreen(0, 1);
    page.until(() => page.whole(0) && page.whole(1), 'the first time round');
    // From here on, the windows that start a turn, in the order they start.
    const turns: number[] = [];
    let playing = -1;
    page.during(A_WHILE, () => {
      const unfinished = [0, 1].filter((index) => !page.whole(index));
      expect(unfinished.length, 'two windows play at once').toBeLessThanOrEqual(1);
      const next = unfinished[0] ?? -1;
      if (next !== -1 && next !== playing) turns.push(next);
      playing = next;
    });
    expect(turns.length).toBeGreaterThanOrEqual(6);
    expect(turns).toEqual(turns.map((_, at) => at % 2));
  });

  it('stops when no window is on screen, with every window whole, and starts again when one comes back', () => {
    const page = standIn();
    page.onScreen(0, 1);
    page.until(() => page.whole(0) && page.whole(1), 'the first time round');
    // The first window is caught in its next turn when both leave the screen: it finishes, and nothing follows.
    page.until(() => !page.whole(0), 'the first window in its next turn');
    page.offScreen(0, 1);
    page.settle();
    expect(page.timers).toEqual([]);
    expect([page.whole(0), page.whole(1)]).toEqual([true, true]);
    page.onScreen(1);
    expect(page.timers.length).toBeGreaterThan(0);
    page.until(() => !page.whole(1), 'the second window in a turn of its own');
    page.until(() => page.whole(1), 'the second window, whole');
    expect(page.whole(0)).toBe(true);
  });

  // The three things that hold a window. Each makes it whole at once, even in the middle of a turn, keeps
  // it out of the round while the other window goes on, and gives it back its turns when it ends.
  const HOLDS: [string, (page: ReturnType<typeof standIn>, index: number) => void, (page: ReturnType<typeof standIn>, index: number) => void][] = [
    ['the pointer over it', (page, index) => page.pointer(index, true), (page, index) => page.pointer(index, false)],
    ['the keyboard on its card', (page, index) => page.keyboard(index, true), (page, index) => page.keyboard(index, false)],
    ['a tap by finger, until the next tap', (page, index) => page.press(index, 'touch'), (page, index) => page.press(index, 'touch')],
    ['a tap by pen, until the next tap', (page, index) => page.press(index, 'pen'), (page, index) => page.press(index, 'pen')],
  ];
  it.each(HOLDS)('holds a window whole and still with %s, while the other goes on, and plays it again after', (_, hold, letGo) => {
    const page = standIn();
    page.onScreen(0, 1);
    page.until(() => page.whole(0) && page.whole(1), 'the first time round');
    // The first window is held in the middle of its command.
    page.until(() => page.typedText()[0] !== COMMAND && page.typedText()[0] !== '', 'the first window in the middle of its command');
    hold(page, 0);
    expect(page.whole(0)).toBe(true);
    expect(page.typedText()).toEqual([COMMAND]);
    let turnsOfOther = 0;
    let otherWhole = true;
    page.during(A_WHILE, () => {
      expect(page.whole(0), 'the held window moved').toBe(true);
      if (otherWhole && !page.whole(1)) turnsOfOther += 1;
      otherWhole = page.whole(1);
    });
    expect(turnsOfOther).toBeGreaterThanOrEqual(3);
    letGo(page, 0);
    page.until(() => !page.whole(0), 'the first window in a turn again');
    page.until(() => page.whole(0), 'the first window, whole');
  });

  it('holds the only window on screen, so nothing moves, and starts again when it is let go', () => {
    const page = standIn();
    page.onScreen(0);
    page.until(() => page.whole(0), 'the first time round');
    page.pointer(0, true);
    page.settle();
    expect(page.timers).toEqual([]);
    expect(page.whole(0)).toBe(true);
    page.pointer(0, false);
    expect(page.timers.length).toBeGreaterThan(0);
    page.until(() => !page.whole(0), 'the window in a turn again');
  });

  it('shows a held window whole at once even before its first turn', () => {
    const page = standIn();
    expect(page.shown(1)).toBe(0);
    page.keyboard(1, true);
    expect(page.whole(1)).toBe(true);
    expect(page.timers).toEqual([]);
  });

  it('is not held by a mouse click, nor by a finger that only passes over it', () => {
    const page = standIn();
    page.onScreen(0);
    page.until(() => page.whole(0), 'the first time round');
    page.press(0, 'mouse');
    page.pointer(0, true, 'touch');
    page.until(() => !page.whole(0), 'the window in its next turn');
  });

  it.each([
    ['before anything plays', 0],
    ['while a window plays', 12],
  ])('shows every line at once when reduced motion is turned on %s, and moves nothing after', (_, ticks) => {
    const page = standIn();
    page.onScreen(0);
    for (let done = 0; done < ticks; done += 1) expect(page.tick()).toBe(true);
    if (ticks) expect(page.typedText()[0]).not.toBe(COMMAND);
    expect(page.media.listener).toBeTypeOf('function');
    // A change that is not to reduced motion does nothing.
    page.media.listener!();
    expect(page.row.attributes.has('data-armed')).toBe(true);
    page.media.matches = true;
    page.media.listener!();
    // The row is no longer armed, so no line is see-through, and the command is whole.
    expect(page.row.attributes.has('data-armed')).toBe(false);
    expect(page.typedText()).toEqual([COMMAND]);
    expect(page.restText()).toEqual(['']);
    expect(page.watched()).toEqual([false, false]);
    const shown = [page.shown(0), page.shown(1)];
    page.settle();
    expect([page.shown(0), page.shown(1)]).toEqual(shown);
    expect(page.typedText()).toEqual([COMMAND]);
    expect(page.timers).toEqual([]);
    // Nothing that held a window starts anything again.
    page.pointer(0, true);
    page.pointer(0, false);
    page.press(1, 'touch');
    page.press(1, 'touch');
    expect(page.timers).toEqual([]);
  });

  it('has no control, and sets nothing the stylesheet does not already know', () => {
    const script = read('public', 'scripts', 'product-demos.js');
    expect(script).not.toMatch(/setInterval|requestAnimationFrame/);
    const source = read('src', 'components', 'Products.astro');
    expect(source).not.toMatch(/<button\b/);
    // One class, on the letters still to be typed, and the attributes the row's rules read; no style is written.
    expect(script).not.toMatch(/classList|\.style\b|setProperty/);
    expect([...script.matchAll(/className = '([^']*)'/g)].map((match) => match[1])).toEqual(['pd-rest']);
    const styles = source.split('<style')[1]!;
    expect(styles).toContain('.pd-rest');
    for (const [, attribute] of script.matchAll(/(?:set|remove)Attribute\('([^']+)'/g)) expect(styles, attribute).toContain(`[${attribute}]`);
  });
});

// --------------------------------------------------------- the row of languages

/** A stand-in for the hero's row, enough for public/scripts/language-row.js to run against. */
function languageRow({ reduce = false, media = true }: { reduce?: boolean; media?: boolean } = {}) {
  const held = new Map<string, string>();
  const listeners: Record<string, (event: { pointerType?: string }) => void> = {};
  const view = { scrollLeft: 240, addEventListener: (name: string, run: (event: { pointerType?: string }) => void) => void (listeners[name] = run) };
  const row = {
    held,
    className: '',
    getAttribute: (name: string) => held.get(name) ?? null,
    setAttribute: (name: string, value: string) => void held.set(name, value),
    removeAttribute: (name: string) => void held.delete(name),
    hasAttribute: (name: string) => held.has(name),
    querySelector: (selector: string) => (selector === '[data-language-row-view]' ? view : null),
  };
  const query = { matches: reduce, listener: undefined as (() => void) | undefined, addEventListener: (_: string, run: () => void) => void (query.listener = run) };
  const window: Record<string, unknown> = {};
  if (media) window.matchMedia = () => query;
  runInNewContext(read('public', 'scripts', 'language-row.js'), { document: { querySelectorAll: (selector: string) => (selector === '[data-language-row]' ? [row] : []) }, window });
  /** A press on the row with a finger, a pen or the mouse: the pointer goes down, then the click follows. */
  const press = (pointerType: string) => {
    listeners.pointerdown?.({ pointerType });
    listeners.click?.({});
  };
  return { row, view, query, press, listeners, leave: () => listeners.blur?.({}) };
}

describe('public/scripts/language-row.js', () => {
  it('arms the row, and puts it back at its start', () => {
    const page = languageRow();
    expect([...page.row.held.keys()]).toEqual(['data-ready']);
    expect(page.view.scrollLeft).toBe(0);
  });

  it('leaves the row still for a visitor who asks for reduced motion', () => {
    const page = languageRow({ reduce: true });
    expect([...page.row.held.keys()]).toEqual([]);
    expect(page.view.scrollLeft).toBe(240);
    // Nothing moves, so a tap has nothing to hold.
    page.press('touch');
    expect([...page.row.held.keys()]).toEqual([]);
    expect(page.view.scrollLeft).toBe(240);
  });

  it('leaves the row still where the browser cannot say whether motion is wanted', () => {
    const page = languageRow({ media: false });
    expect([...page.row.held.keys()]).toEqual([]);
  });

  it.each(['touch', 'pen'])('holds the row on a tap by %s and lets it move on the next, from its start', (pointerType) => {
    const page = languageRow();
    page.press(pointerType);
    expect([...page.row.held.keys()].sort()).toEqual(['data-paused', 'data-ready']);
    // Held, the row is scrolled by hand; it keeps its place until it is let go.
    page.view.scrollLeft = 180;
    page.leave();
    expect(page.view.scrollLeft).toBe(180);
    page.press(pointerType);
    expect([...page.row.held.keys()]).toEqual(['data-ready']);
    expect(page.view.scrollLeft).toBe(0);
  });

  it('does nothing on a click of the mouse, whose pointer already holds the row while it is over it', () => {
    const page = languageRow();
    page.press('mouse');
    expect([...page.row.held.keys()]).toEqual(['data-ready']);
    // A tap, then a mouse click: the click does not let go what the tap held.
    page.press('touch');
    page.press('mouse');
    expect(page.row.hasAttribute('data-paused')).toBe(true);
  });

  it('puts a row the keyboard scrolled back at its start when the keyboard leaves it', () => {
    const page = languageRow();
    expect(page.listeners.blur).toBeTypeOf('function');
    page.view.scrollLeft = 320;
    page.leave();
    expect(page.view.scrollLeft).toBe(0);
    expect([...page.row.held.keys()]).toEqual(['data-ready']);
  });

  it('stops when reduced motion is turned on, and starts again when it is turned off', () => {
    const page = languageRow();
    page.press('touch');
    expect(page.query.listener).toBeTypeOf('function');
    page.query.matches = true;
    page.query.listener!();
    expect([...page.row.held.keys()]).toEqual([]);
    page.query.matches = false;
    page.query.listener!();
    expect([...page.row.held.keys()]).toEqual(['data-ready']);
  });

  it('sets no class and no style: a class set only from a script is not in the stylesheet', () => {
    const page = languageRow();
    page.press('touch');
    expect(page.row.className).toBe('');
    expect(read('public', 'scripts', 'language-row.js')).not.toMatch(/className|classList|\.style\b|setInterval|requestAnimationFrame/);
  });
});
