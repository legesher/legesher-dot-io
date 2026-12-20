// Redirects in vercel.json from one address on this site to another, and the
// education page's move from /legesher-for-education to /for/education. The
// old address was handed out before the move, so it must keep answering, with
// a permanent redirect, and no page of the site may link it any more.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { builtPages } from './site-nav';

type Redirect = { source: string; destination: string; permanent?: boolean; has?: unknown[] };

const root = join(import.meta.dirname, '..', '..');
const { redirects } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf-8')) as { redirects: Redirect[] };

const OLD = '/legesher-for-education';
const NEW = '/for/education';

// A redirect to a page of this site: a destination that is a path, not a URL.
const onSite = redirects.filter((r) => r.destination.startsWith('/') && !r.destination.startsWith('//'));
const pathOf = (destination: string) => destination.replace(/[#?].*$/, '').replace(/\/$/, '') || '/';

describe('redirects within the site', () => {
  const pages = builtPages();

  it('finds the education page at its new address, and at no other', () => {
    expect(pages.has(NEW), `src/pages answers at ${NEW}`).toBe(true);
    expect(pages.has(OLD), `src/pages still answers at ${OLD}`).toBe(false);
  });

  it(`sends ${OLD} permanently to ${NEW}, from every host`, () => {
    const matches = redirects.filter((r) => r.source === OLD);
    expect(matches, `vercel.json redirects ${OLD} once`).toHaveLength(1);
    expect(matches[0].destination).toBe(NEW);
    expect(matches[0].permanent, 'a permanent redirect (308), so links already given out pass their standing to the new address').toBe(true);
    expect(matches[0].has, 'no host or header condition').toBeUndefined();
  });

  it(`puts the ${OLD} redirect before the catch-all that sends the bare domain to www`, () => {
    const at = redirects.findIndex((r) => r.source === OLD);
    const catchAll = redirects.findIndex((r) => r.source === '/:path*');
    expect(catchAll).toBeGreaterThan(-1);
    expect(at).toBeLessThan(catchAll);
  });

  it('finds at least one redirect within the site, so the checks below are not vacuous', () => {
    expect(onSite.length).toBeGreaterThan(1);
  });

  it.each(onSite)('$source lands on a page the site has ($destination)', ({ destination }) => {
    expect(pages, `src/pages has no page at ${pathOf(destination)}`).toContain(pathOf(destination));
  });

  // Vercel applies redirects before it serves a file, so a page at a
  // redirect's source would never be seen.
  it.each(redirects.filter((r) => !r.source.includes(':')))('hides no page behind $source', ({ source }) => {
    expect(pages, `src/pages has a page at ${source}, which the redirect hides`).not.toContain(source);
  });
});

// ------------------------------------------------------------ the built site

const output = join(root, '.vercel', 'output', 'static');
function files(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path, ext);
    return entry.name.endsWith(ext) ? [path] : [];
  });
}
const html = existsSync(output) ? files(output, '.html').map((path) => relative(output, path)) : [];
const built = html.length > 0 || process.env.CI ? describe : describe.skip;

built('the education page in the built site (needs npm run build)', () => {
  const page = join(output, 'for', 'education', 'index.html');

  it(`builds the page at ${NEW} and nothing at ${OLD}`, () => {
    expect(existsSync(page), `${relative(root, page)} is built`).toBe(true);
    expect(html.some((file) => file.startsWith('legesher-for-education')), `a file under ${OLD} is built`).toBe(false);
  });

  it('names the new address in its canonical link and og:url', () => {
    const text = readFileSync(page, 'utf-8');
    expect(text).toMatch(new RegExp(`<link rel="canonical" href="https://www\\.legesher\\.io${NEW}"`));
    expect(text).toMatch(new RegExp(`<meta property="og:url" content="https://www\\.legesher\\.io${NEW}"`));
  });

  it('lists the new address in the sitemap and not the old one', () => {
    const sitemap = files(output, '.xml')
      .filter((path) => /sitemap-\d+\.xml$/.test(path))
      .map((path) => readFileSync(path, 'utf-8'))
      .join('\n');
    expect(sitemap).toContain(`<loc>https://www.legesher.io${NEW}</loc>`);
    expect(sitemap).not.toContain(OLD);
  });

  it.each(html)(`%s links ${NEW}, never ${OLD}`, (file) => {
    const text = readFileSync(join(output, file), 'utf-8');
    const hrefs = [...text.matchAll(/\bhref="([^"]*)"/g)].map((m) => m[1]);
    for (const href of hrefs) expect(href, `${file} links the old address`).not.toMatch(/(^|legesher\.io)\/legesher-for-education\b/);
  });
});
