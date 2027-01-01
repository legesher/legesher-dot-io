import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import { contrast, lightestGround, over, svgColours, tokenValues, type Rgb } from './band-ground';
import { stripHtmlComments, stripTags } from './html-text';
import { LINKS } from './links';

// The shared footer, top to bottom on every page that has it: the closing line with its button, the newsletter
// sign-up, then the links and the copyright row. The first two are the two rows of one charcoal band of keyboard
// keys, dark in both themes. This holds every built page to that order, the band to its ground and its inks, and the
// closing line to being a paragraph, so no page gains a heading from its footer. The newsletter's own words, form and
// messages are held by footer-newsletter.test.ts. The words are the site's copy; a change to one is made here in the
// same commit.

const root = join(import.meta.dirname, '..', '..');
const built = join(root, '.vercel', 'output', 'static');
const read = (...parts: string[]) => readFileSync(join(root, ...parts), 'utf-8');
/** Every built page, as its path under the site root ('' is the home page). */
const builtPages = (dir = built): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return builtPages(join(dir, entry.name));
    return entry.name === 'index.html' ? [relative(built, dir).split(sep).join('/')] : [];
  });
const pages = existsSync(built) ? builtPages().sort() : [];
const builtSuite = pages.length > 0 || process.env.CI ? describe : describe.skip;

const html = (path: string) => stripHtmlComments(readFileSync(join(built, ...path.split('/'), 'index.html'), 'utf-8'));
/** The two entities the footer's words are written with, each read once and in one pass, so "&amp;#39;" stays "&#39;". */
const ENTITIES: Record<string, string> = { '&amp;': '&', '&#39;': "'" };
const words = (markup: string) => stripTags(markup).replace(/&(?:amp|#39);/g, (entity) => ENTITIES[entity]!).replace(/\s+/g, ' ').trim();
/** Markup without the pieces a screen reader is told to skip: every span with aria-hidden="true" and what it holds. */
const spoken = (markup: string) => markup.replace(/<span\b[^>]*\saria-hidden="true"[^>]*>[^<]*<\/span>/g, '');
/** The shared footer of a page, tags included, or '' where the page has another footer. */
const sharedFooter = (text: string) => text.match(/<footer\b[^>]*\bclass="[^"]*\bsite-footer\b[^"]*"[^>]*>[\s\S]*?<\/footer>/)?.[0] ?? '';
/** Where the element with this whole class starts in a piece of markup, or -1. */
const startOf = (markup: string, cls: string) => markup.search(new RegExp(`<[a-z]+\\b[^>]*\\bclass="(?:[^"]*\\s)?${cls}(?:\\s[^"]*)?"`));
/** The band: from its opening tag to the links, which are the next thing in the footer. */
const band = (footer: string) => footer.slice(startOf(footer, 'footer-band'), startOf(footer, 'footer-links'));
const classesOf = (tag: string) => (tag.match(/\sclass="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean);
/** The styles a page ships, joined: the stylesheets it links and the ones the build wrote into the page. */
const sheets = (text: string) =>
  [
    ...[...text.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/([^"]+\.css)"/g)].map(([, href]) => readFileSync(join(built, ...href!.split('/')), 'utf-8')),
    ...[...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]!),
  ].join('\n');
/** The declarations of every rule whose selector matches, outside and inside @media blocks. */
const rules = (css: string, selector: RegExp) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((match) => selector.test(match[1]!.trim())).map((match) => match[2]!);

const CLOSING = 'Legesher is a movement to rewrite who gets to build the digital future';
const SIGN_UP = 'Start Building in Your Language';
const NEWSLETTER = 'Join Our Newsletter';
// The landing page with a short footer of its own.
const OWN_FOOTER = ['for/education'];

builtSuite('the shared footer on every built page (needs npm run build)', () => {
  const withFooter = pages.filter((path) => sharedFooter(html(path)) !== '');

  it('reads the pages, and only the landing page with its own footer is without the shared one', () => {
    expect(withFooter.length).toBeGreaterThanOrEqual(10);
    expect(withFooter).toEqual(expect.arrayContaining(['', 'pricing', 'features', 'products/cli', 'products/api', 'products/mcp', 'terms']));
    expect(pages.filter((path) => !withFooter.includes(path))).toEqual(OWN_FOOTER);
  });

  it.each(pages.filter((path) => OWN_FOOTER.includes(path)))('/%s: a page with a footer of its own has no closing line, band or sign-up from the shared one', (path) => {
    const text = html(path);
    expect(words(text)).not.toContain(CLOSING);
    expect(text).not.toMatch(/\bfooter-band\b/);
  });

  it.each(withFooter)('/%s: the closing line and its button, then the newsletter, then the links, then the copyright row', (path) => {
    const footer = sharedFooter(html(path));
    // The band is the first thing in the footer, and the links are the next.
    expect(footer.replace(/^<footer\b[^>]*>\s*/, '').search(/<div\b[^>]*\bclass="(?:[^"]*\s)?footer-band(?:\s[^"]*)?"/), 'the band opens the footer').toBe(0);
    const order = [
      startOf(footer, 'footer-band'),
      startOf(footer, 'footer-closing'),
      footer.indexOf(`>${CLOSING}</p>`),
      footer.search(new RegExp(`<a\\b[^>]*>\\s*${SIGN_UP}\\s*</a>`)),
      footer.indexOf('<section id="newsletter"'),
      footer.indexOf('id="newsletter-form"'),
      startOf(footer, 'footer-links'),
      footer.indexOf('aria-label="Footer"'),
      footer.indexOf('©'),
    ];
    expect(order.every((at) => at > -1), `each part is in the footer: ${order.join(', ')}`).toBe(true);
    expect(order).toEqual([...order].sort((one, other) => one - other));
    // Each part once.
    for (const once of [`>${CLOSING}</p>`, '<section id="newsletter"', 'aria-label="Footer"', '©']) expect(footer.split(once), once).toHaveLength(2);
    // Nothing of the footer is in the page's own content.
    const text = html(path);
    const main = text.slice(text.indexOf('<main'), text.indexOf('</main>'));
    expect(words(main)).not.toContain(CLOSING);
    expect(main).not.toMatch(/\bfooter-(?:band|closing|links)\b/);
  });

  it.each(withFooter)('/%s: the closing line and the newsletter are the two rows of one band, with a hairline between them, and the links are under it', (path) => {
    const footer = sharedFooter(html(path));
    const rows = band(footer);
    // Both rows are inside the band, and the band is closed before the links.
    expect(rows).toContain(`>${CLOSING}</p>`);
    expect(rows).toContain('<section id="newsletter"');
    expect(rows).not.toContain('aria-label="Footer"');
    const opened = (rows.match(/<div\b/g) ?? []).length;
    const closed = (rows.match(/<\/div>/g) ?? []).length;
    expect(opened, 'every div the band opens is closed before the links').toBe(closed);
    const closing = rows.slice(startOf(rows, 'footer-closing'), rows.indexOf('<section id="newsletter"'));
    expect(classesOf(closing.slice(0, closing.indexOf('>') + 1))).toEqual(expect.arrayContaining(['border-b', 'border-band-ink/15']));
  });

  it.each(withFooter)('/%s: the closing line is a paragraph, so the footer adds no heading but the ones it had', (path) => {
    const text = html(path);
    const footer = sharedFooter(text);
    expect(text.split(CLOSING), 'the line is on the page once').toHaveLength(2);
    const headings = [...text.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((match) => ({ level: Number(match[1]), text: words(spoken(match[2]!)), footer: footer.includes(match[0]) }));
    expect(headings.filter((heading) => heading.text.includes(CLOSING)), 'no heading says the line').toEqual([]);
    expect(headings.filter(({ level }) => level === 1), 'one top-level heading').toHaveLength(1);
    // The footer's headings: the newsletter's, then one for each group of links, all second-level.
    const inFooter = headings.filter((heading) => heading.footer);
    expect(inFooter[0]?.text).toBe(NEWSLETTER);
    expect(inFooter.length).toBeGreaterThan(1);
    expect([...new Set(inFooter.map(({ level }) => level))]).toEqual([2]);
    const groups = [...footer.matchAll(/<ul\b[^>]*\saria-labelledby="(footer-[^"]*)"/g)].map((match) => match[1]!);
    const labelled = [...footer.matchAll(/<h2\b[^>]*\sid="([^"]*)"/g)].map((match) => match[1]!);
    expect(labelled).toEqual(['newsletter-heading', ...groups.filter((id) => labelled.includes(id))]);
    expect(inFooter).toHaveLength(labelled.length);
  });

  it.each(withFooter)('/%s: the band holds one link, the main button to sign-up, and one button, Subscribe', (path) => {
    const rows = band(sharedFooter(html(path)));
    const links = [...rows.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({ tag: match[1]!, text: words(match[2]!) }));
    expect(links.map(({ text }) => text)).toEqual([SIGN_UP]);
    expect(links[0]!.tag).toContain(`href="${LINKS.appSignup}"`);
    expect(classesOf(links[0]!.tag)).toEqual(expect.arrayContaining(['btn', 'btn-main', 'whitespace-nowrap']));
    expect([...rows.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((match) => words(match[1]!))).toEqual(['Subscribe']);
  });

  it('is the same band on every page that has it', () => {
    const home = band(sharedFooter(html(''))).replace(/\s+/g, ' ');
    expect(home).not.toBe('');
    for (const path of withFooter) expect(band(sharedFooter(html(path))).replace(/\s+/g, ' '), `/${path}`).toBe(home);
  });

  describe('the band', () => {
    const page = () => html('');
    const rows = () => band(sharedFooter(page()));
    const tag = () => rows().slice(0, rows().indexOf('>') + 1);
    const tokens = read('src', 'styles', 'globals.css');
    /** The lightest the ground under the band's words can be, from the picture, its opacity and the band's shade as built. */
    const ground = (): Rgb => {
      const [deep] = tokenValues(tokens, 'band-deep');
      const keys = svgColours(read('public', 'education', 'keyboard.svg'));
      const opacity = Number(rules(sheets(page()), /^\.keyboard-backdrop\b/).join(';').match(/(?:^|;)opacity:([\d.]+)/)?.[1]);
      const shade = Math.min(...[...rows().matchAll(/rgb\(var\(--band-deep\)\/([\d.]+)\)/g)].map((match) => Number(match[1])));
      expect(keys.length, 'the colours of the keys picture').toBeGreaterThan(3);
      expect(opacity, 'the opacity of the keys picture').toBeGreaterThan(0);
      expect(opacity).toBeLessThan(0.5);
      expect(shade, 'the thinnest point of the shade over the keys').toBeGreaterThan(0);
      return lightestGround(deep!, keys, opacity, shade);
    };

    it('is charcoal with the keys picture behind its words, dark in both themes, not on the pale cyan wash', () => {
      expect(classesOf(tag())).toEqual(expect.arrayContaining(['bg-band-deep', 'text-band-ink', 'relative', 'overflow-hidden']));
      // A hairline along its top: in dark the band and the page are nearly the same charcoal, and the line shows where the footer starts.
      expect(classesOf(tag())).toEqual(expect.arrayContaining(['border-t', 'border-band-ink/15']));
      // On a band the main button and the form take the dark control tokens, and the button its focus ring (controls.test.ts).
      expect(classesOf(tag())).toContain('on-band');
      // The keys and the shade over them are pictures behind the words, and say nothing to a screen reader.
      expect(rows()).toMatch(/<div\b(?=[^>]*\bclass="[^"]*\bkeyboard-backdrop\b)(?=[^>]*\saria-hidden="true")[^>]*>/);
      expect(rows()).toMatch(/<div\b(?=[^>]*\bclass="[^"]*radial-gradient\([^"]*--band-deep)(?=[^>]*\saria-hidden="true")[^>]*>/);
      expect(rows()).not.toMatch(/(?:^|[\s"])(?:on-wash|bg-wash-[a-z-]+)(?=[\s"])/);
      // One value each: the band does not change with the theme.
      for (const token of ['band-deep', 'band-ink', 'band-ink-soft', 'band-check']) expect(tokenValues(tokens, token), `--${token}`).toHaveLength(1);
    });

    it('is lighter where a key shows through than the band alone, which is what its words are held against', () => {
      const [deep] = tokenValues(tokens, 'band-deep');
      expect(contrast(ground(), deep!)).toBeGreaterThan(1.1);
      // The helper draws one colour over another: all of it at 1, none of it at 0.
      expect(over([255, 255, 255], [0, 0, 0], 1)).toEqual([255, 255, 255]);
      expect(over([255, 255, 255], [0, 0, 0], 0)).toEqual([0, 0, 0]);
    });

    it("sets the closing line in the band's ink, 7:1 or more against the band at its lightest", () => {
      const line = rows().match(new RegExp(`<p\\b([^>]*)>${CLOSING}</p>`))?.[1] ?? '';
      // No colour of its own: it takes the band's ink, which no theme changes.
      expect(classesOf(line).filter((cls) => /^(?:[a-z-]+:)*text-(?!balance$|\d?xl$|\[[\d.]+rem\]$)/.test(cls))).toEqual([]);
      expect(classesOf(line)).toContain('font-bold');
      const [ink] = tokenValues(tokens, 'band-ink');
      expect(contrast(ink!, ground())).toBeGreaterThanOrEqual(7);
    });

    it('rings the button beside the line, and the ring is 3:1 or more against the band at its lightest', () => {
      const css = sheets(page());
      const ringed = rules(css, /^\.on-band \.btn-main:focus-visible$/).join(';');
      expect(ringed).toMatch(/(?:^|;)outline:2px solid rgb\(var\(--ring\)\)(?:;|$)/);
      // The ring's colour on a band is the fourth value of the token: light, dark by the device, dark by choice, on a band.
      const rings = tokenValues(tokens, 'ring');
      expect(rings).toHaveLength(4);
      expect(contrast(rings[3]!, ground())).toBeGreaterThanOrEqual(3);
    });
  });
});
