import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments, stripTags } from './html-text';
import { LINKS } from './links';

// The foot of every page that has the shared footer: the page's own content, then the newsletter band, then the
// footer, which is the space picture with the links and the copyright row over it and nothing else. The footer holds
// no newsletter, no closing line and no sign-up button, and the closing line is on no page of the site. This holds
// every built page to those parts and their order, and to the headings they add. The band's own words, ground, inks
// and form are held by newsletter-band.test.ts, and the links by site-nav.test.ts.

const root = join(import.meta.dirname, '..', '..');
const built = join(root, '.vercel', 'output', 'static');
/** Every built page, as its path under the site root ('' is the home page). */
const builtPages = (dir = built): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return builtPages(join(dir, entry.name));
    return entry.name === 'index.html' ? [relative(built, dir).split(sep).join('/')] : [];
  });
const pages = existsSync(built) ? builtPages().sort() : [];
const builtSuite = pages.length > 0 || process.env.CI ? describe : describe.skip;

const html = (path: string) => stripHtmlComments(readFileSync(join(built, ...path.split('/'), 'index.html'), 'utf-8'));
/** The two entities these words are written with, each read once and in one pass, so "&amp;#39;" stays "&#39;". */
const ENTITIES: Record<string, string> = { '&amp;': '&', '&#39;': "'" };
const words = (markup: string) => stripTags(markup).replace(/&(?:amp|#39);/g, (entity) => ENTITIES[entity]!).replace(/\s+/g, ' ').trim();
/** Markup without the pieces a screen reader is told to skip: every span with aria-hidden="true" and what it holds. */
const spoken = (markup: string) => markup.replace(/<span\b[^>]*\saria-hidden="true"[^>]*>[^<]*<\/span>/g, '');
/** The shared footer of a page, tags included, or '' where the page has another footer. */
const sharedFooter = (text: string) => text.match(/<footer\b[^>]*\bclass="[^"]*\bsite-footer\b[^"]*"[^>]*>[\s\S]*?<\/footer>/)?.[0] ?? '';
/** The newsletter band: the section with id="newsletter". */
const band = (text: string) => text.match(/<section\b[^>]*\bid="newsletter"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? '';
/** Where the element with this whole class starts in a piece of markup, or -1. */
const startOf = (markup: string, cls: string) => markup.search(new RegExp(`<[a-z]+\\b[^>]*\\bclass="(?:[^"]*\\s)?${cls}(?:\\s[^"]*)?"`));
const classesOf = (tag: string) => (tag.match(/\sclass="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean);
/** The opening tag of the element with this whole class. */
const tagOf = (markup: string, cls: string) => markup.slice(startOf(markup, cls)).match(/^<[^>]*>/)?.[0] ?? '';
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

builtSuite('the foot of every built page: the newsletter band, then the shared footer (needs npm run build)', () => {
  const withFooter = pages.filter((path) => sharedFooter(html(path)) !== '');

  it('reads the pages, and only the landing page with its own footer is without the shared one', () => {
    expect(withFooter.length).toBeGreaterThanOrEqual(10);
    expect(withFooter).toEqual(expect.arrayContaining(['', 'pricing', 'features', 'products/cli', 'products/api', 'products/mcp', 'terms']));
    expect(pages.filter((path) => !withFooter.includes(path))).toEqual(OWN_FOOTER);
  });

  it.each(pages)('/%s: the closing line is nowhere on the page', (path) => {
    expect(words(html(path))).not.toContain(CLOSING);
  });

  it.each(withFooter)("/%s: the page's own content, then the newsletter band, then the footer, each once and none inside another", (path) => {
    const text = html(path);
    const footer = sharedFooter(text);
    const section = band(text);
    expect(section).not.toBe('');
    for (const once of ['<main', '</main>', '<section id="newsletter"', '<footer', '</footer>']) expect(text.split(once), once).toHaveLength(2);
    const order = [text.indexOf('<main'), text.indexOf('</main>'), text.indexOf(section), text.indexOf(section) + section.length, text.indexOf(footer)];
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((one, other) => one - other));
    // The band is a section with a name, which is its heading.
    expect(section).toMatch(/^<section\b[^>]*\saria-labelledby="newsletter-heading"/);
    expect(section).toMatch(/<h2\b[^>]*\sid="newsletter-heading"/);
  });

  it.each(withFooter)('/%s: the footer is the space picture, the links and the copyright row, each once, with no newsletter in it', (path) => {
    const footer = sharedFooter(html(path));
    expect(classesOf(footer.match(/^<footer\b[^>]*>/)![0]).sort()).toEqual(['grid', 'site-footer']);
    // The picture is the first thing in the footer: the ground the words stand on.
    expect(footer.replace(/^<footer\b[^>]*>\s*/, '').search(/<div\b[^>]*\bclass="(?:[^"]*\s)?footer-art(?:\s[^"]*)?"/), 'the picture opens the footer').toBe(0);
    const order = [startOf(footer, 'footer-art'), startOf(footer, 'footer-words'), footer.indexOf('aria-label="Footer"'), startOf(footer, 'footer-base'), footer.indexOf('©')];
    expect(order.every((at) => at > -1), `each part is in the footer: ${order.join(', ')}`).toBe(true);
    expect(order).toEqual([...order].sort((one, other) => one - other));
    for (const once of ['aria-label="Footer"', '©']) expect(footer.split(once), once).toHaveLength(2);
    for (const cls of ['footer-art', 'footer-words', 'footer-base']) expect(footer.match(new RegExp(`\\sclass="(?:[^"]*\\s)?${cls}(?:\\s[^"]*)?"`, 'g')) ?? [], cls).toHaveLength(1);
    // The links' nav is the first thing in the words: nothing stands where the newsletter card was.
    expect(footer.slice(startOf(footer, 'footer-words')).replace(/^<div\b[^>]*>\s*/, '').search(/<nav\b[^>]*\saria-label="Footer"/)).toBe(0);
    expect(footer).not.toMatch(/\bfooter-newsletter\b/);
    expect(footer).not.toMatch(/\bid="newsletter/);
    expect(footer).not.toMatch(/<form\b/);
    expect(words(spoken(footer))).not.toContain(NEWSLETTER);
    // Nothing of the footer is in the page's own content.
    const text = html(path);
    const main = text.slice(text.indexOf('<main'), text.indexOf('</main>'));
    expect(main).not.toMatch(/\bfooter-(?:art|words|base)\b/);
  });

  it.each(withFooter)('/%s: the footer is not a band, and neither it nor the newsletter band has a sign-up button', (path) => {
    const text = html(path);
    const footer = sharedFooter(text);
    expect(footer).not.toMatch(/\bfooter-(?:band|band-rows|closing|links)\b/);
    // The keys picture is nowhere in the footer, and the one thing in it on a band's tokens is the copyright row.
    expect(footer).not.toMatch(/\bkeyboard-backdrop\b/);
    const onBand = [...footer.matchAll(/<[a-z]+\b[^>]*\sclass="(?:[^"]*\s)?on-band(?:\s[^"]*)?"[^>]*>/g)].map((match) => classesOf(match[0]));
    expect(onBand).toHaveLength(1);
    expect(onBand[0]).toContain('footer-base');
    // No link to sign-up, no link drawn as a button and no main button in the footer.
    const links = [...footer.matchAll(/<a\b([^>]*)>/g)].map((match) => match[1]!);
    expect(links.length).toBeGreaterThan(8);
    expect(links.filter((tag) => tag.includes(`href="${LINKS.appSignup}`))).toEqual([]);
    expect(links.filter((tag) => classesOf(` ${tag}`).some((cls) => /^btn(?:-|$)/.test(cls)))).toEqual([]);
    expect([...footer.matchAll(/<button\b([^>]*)>/g)].filter((match) => classesOf(` ${match[1]!}`).includes('btn-main'))).toEqual([]);
    // The band has no link at all, and its one button is Subscribe.
    const section = band(text);
    expect(section.match(/<a\b/g) ?? []).toEqual([]);
    expect([...section.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((match) => words(match[1]!))).toEqual(['Subscribe']);
    expect(words(`${section} ${footer}`)).not.toContain(SIGN_UP);
  });

  it.each(withFooter)('/%s: one top-level heading, then the newsletter heading after the page\'s own and before one for each group of links, all second-level', (path) => {
    const text = html(path);
    const footer = sharedFooter(text);
    const section = band(text);
    const headings = [...text.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((match) => ({ level: Number(match[1]), text: words(spoken(match[2]!)), at: match.index, band: section.includes(match[0]), footer: footer.includes(match[0]) }));
    expect(headings.filter(({ level }) => level === 1), 'one top-level heading').toHaveLength(1);
    // The band's one heading.
    const inBand = headings.filter((heading) => heading.band);
    expect(inBand.map(({ level, text: said }) => [level, said])).toEqual([[2, NEWSLETTER]]);
    // It follows every heading of the page's own content and comes before every heading of the footer.
    const own = headings.filter((heading) => !heading.band && !heading.footer);
    const inFooter = headings.filter((heading) => heading.footer);
    expect(own.every((heading) => heading.at < inBand[0]!.at)).toBe(true);
    expect(inFooter.every((heading) => heading.at > inBand[0]!.at)).toBe(true);
    // The footer's headings: one for each group of links, all second-level, and none of them the newsletter's.
    expect(inFooter.length).toBeGreaterThan(1);
    expect([...new Set(inFooter.map(({ level }) => level))]).toEqual([2]);
    const groups = [...footer.matchAll(/<ul\b[^>]*\saria-labelledby="(footer-[^"]*)"/g)].map((match) => match[1]!);
    const labelled = [...footer.matchAll(/<h2\b[^>]*\sid="([^"]*)"/g)].map((match) => match[1]!);
    expect(labelled.length).toBeGreaterThan(1);
    expect(labelled).toEqual(groups.filter((id) => labelled.includes(id)));
    expect(inFooter).toHaveLength(labelled.length);
  });

  it('stands the space picture at the foot of the footer, as wide as it and never taller, so the links give the footer its height', () => {
    const page = html('');
    const footer = sharedFooter(page);
    const css = sheets(page);
    // The words and the copyright row share one grid cell, each aligned to its foot; the picture is behind them.
    expect(classesOf(tagOf(footer, 'footer-art'))).toEqual(['footer-art']);
    for (const cls of ['footer-words', 'footer-base']) expect(classesOf(tagOf(footer, cls)), cls).toEqual(expect.arrayContaining(['col-start-1', 'row-start-1', 'self-end']));
    const held = rules(css, /^\.site-footer(?:\[[^\]]*\])?$/).join(';');
    expect(held, 'the footer is what the picture is placed against').toMatch(/(?:^|;)position:relative(?:;|$)/);
    expect(held, 'and the width the picture is measured by').toMatch(/(?:^|;)container-type:inline-size(?:;|$)/);
    const art = rules(css, /^\.footer-art(?:\[[^\]]*\])?$/).join(';');
    expect(art).toMatch(/(?:^|;)position:absolute(?:;|$)/);
    expect(art, 'at the foot').toMatch(/(?:^|;)bottom:0(?:;|$)/);
    expect(art, 'as wide as the footer').toMatch(/(?:^|;)inset-inline:0(?:;|$)/);
    // 56.25cqw is 1080 / 1920 of the footer's width, the picture's own shape; 100% is the footer's height.
    expect(art.match(/(?:^|;)height:([^;]+)/)?.[1]?.replace(/\s+/g, ''), 'its own shape, and never taller than the footer').toBe('min(100%,56.25cqw)');
    expect(art, 'no shape that could narrow it').not.toMatch(/(?:^|;)(?:aspect-ratio|width|max-width|top|inset):/);
    // The words keep the room above them that was above the newsletter card: the space between the band and the links.
    expect(classesOf(tagOf(footer, 'footer-words'))).toContain('pt-16');
  });

  it.each(pages.filter((path) => OWN_FOOTER.includes(path)))('/%s: a page with a footer of its own has no newsletter band and no part of the shared footer', (path) => {
    const text = html(path);
    expect(text).not.toMatch(/\bfooter-(?:art|words|newsletter|base|band|closing)\b/);
    expect(text).not.toContain('id="newsletter');
  });
});
