import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from './html-text';
import { START_BUILDING } from './pricing';
import { PRODUCTS } from './products';

// The section to sign up that closes /features also closes a product page
// with no closing card of its own (today /products/cli). It is one component,
// src/components/StartInYourLanguage.astro, mounted by both, so the two pages
// cannot drift apart. These guards hold that: the words live in one template,
// a product page closes with exactly one of the two closings, and on the built
// site every page that mounts the section carries the same markup.

const root = join(import.meta.dirname, '..', '..');
const HEADING = 'Start programming in your language';
const COMPONENT = 'src/components/StartInYourLanguage.astro';

const templates = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return templates(path);
    return /\.(?:astro|tsx)$/.test(entry.name) ? [path] : [];
  });

describe('the section to sign up, in the source', () => {
  it('has its words in one template, which the pages mount', () => {
    const holders = templates('src').filter((path) => readFileSync(join(root, path), 'utf-8').includes(HEADING));
    expect(holders).toEqual([COMPONENT]);
  });

  it('is mounted by /features and by the product page template, and nowhere else', () => {
    const mounts = templates('src').filter((path) => /<StartInYourLanguage\b/.test(readFileSync(join(root, path), 'utf-8')));
    expect(mounts.sort()).toEqual(['src/components/product/ProductPage.astro', 'src/pages/features.astro']);
  });

  it('closes at least one product page, and every product page has one closing', () => {
    expect(PRODUCTS.filter((product) => !product.handoff).map((product) => product.slug)).toContain('cli');
    for (const product of PRODUCTS.filter((entry) => entry.handoff)) expect(product.handoff?.start.href, product.slug).toBeTruthy();
  });
});

const output = join(root, '.vercel', 'output', 'static');
const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
const built = existsSync(output) ? htmlFiles(output).map((path) => ({ page: relative(output, path), html: stripHtmlComments(readFileSync(path, 'utf-8')) })) : [];
const builtSuite = built.length > 0 || process.env.CI ? describe : describe.skip;

const sectionOf = (html: string) => html.match(/<section\b[^>]*\sdata-start-in-your-language(?=[\s=>])[\s\S]*?<\/section>/)?.[0] ?? '';
const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

builtSuite('the section to sign up, on the built pages (needs npm run build)', () => {
  // A product page without a closing card of its own, and /features.
  const expected = ['features/index.html', ...PRODUCTS.filter((product) => !product.handoff).map((product) => `products/${product.slug}/index.html`)].sort();
  const pages = built.filter(({ html }) => sectionOf(html) !== '');

  it('closes /features and each product page without a closing card', () => {
    expect(pages.map(({ page }) => page).sort()).toEqual(expected);
  });

  it('is the same markup on every page that has it', () => {
    const features = sectionOf(built.find(({ page }) => page === 'features/index.html')?.html ?? '');
    expect(features, '/features has the section').not.toBe('');
    for (const { page, html } of pages) expect(sectionOf(html), page).toBe(features);
  });

  it.each(expected)('%s: one heading, the main action to sign up, and the last section of the page', (page) => {
    const html = built.find((entry) => entry.page === page)?.html ?? '';
    const section = sectionOf(html);
    expect(count(html, /\sdata-start-in-your-language(?=[\s=>])/g), 'mounted once').toBe(1);
    expect(section.match(/<h2\b[^>]*id="start-in-your-language-heading"[^>]*>([^<]*)<\/h2>/)?.[1]).toBe(HEADING);
    expect(section).toContain('aria-labelledby="start-in-your-language-heading"');
    // One link, the main action, with the label and address every sign-up button on the site has.
    const actions = [...section.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({ tag: match[1], label: match[2].trim() }));
    expect(actions.map((action) => action.label)).toEqual([START_BUILDING.label]);
    expect(actions[0]?.tag, 'the main action').toMatch(/\sclass="[^"]*\bbtn-main\b/);
    expect(actions[0]?.tag).toContain(`href="${START_BUILDING.href}"`);
    // Nothing of the page's own follows it inside <main> but a pop-up layer or a script.
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    expect(main.slice(main.indexOf(section) + section.length), 'no section after it').not.toMatch(/<section\b/);
    // The product page's own closing card is not there as well.
    expect(html).not.toContain('product-handoff-heading');
  });

  it('leaves a product page with a closing card of its own as it was', () => {
    for (const product of PRODUCTS.filter((entry) => entry.handoff)) {
      const html = built.find(({ page }) => page === `products/${product.slug}/index.html`)?.html ?? '';
      expect(html, product.slug).toContain('product-handoff-heading');
      expect(sectionOf(html), product.slug).toBe('');
    }
  });
});
