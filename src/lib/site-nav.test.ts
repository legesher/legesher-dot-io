import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from './html-text';
import { LINKS } from './links';
import { API } from './products/api';
import { CLI } from './products/cli';
import { MCP } from './products/mcp';
import { FOOTER_GROUPS, HEADER_ACCOUNT, HEADER_NAV, groupLinks, headerLinks, isMenu, liveHeader, isSubgroup, liveFooter, pageAddresses } from './site-nav';

// The site header and footer (Header.astro, Footer.astro, public/scripts/header.js)
// against the lists in site-nav.ts: every link on every built page, every
// link reachable with no script, no link to a page the build does not have,
// the legal pages under Support, Legal, and the menu script's ways to
// close a menu, run against a stand-in page.

const root = join(import.meta.dirname, '..', '..');
const read = (...path: string[]) => readFileSync(join(root, ...path), 'utf-8');

// ------------------------------------------------------------ the lists

describe('site-nav.ts', () => {
  it('names the header in the agreed order', () => {
    const outline = HEADER_NAV.map((i) => (isMenu(i) ? [i.label, i.links.map((l) => l.label)] : i.label));
    expect(outline).toEqual([
      ['Products', ['Legesher CLI', 'Legesher Bridge API', 'Legesher MCP server', 'All Features']],
      ['Solutions', ['For developers', 'For Education', 'For teams']],
      'Pricing',
      ['Resources', ['Documentation', 'Research']],
    ]);
    expect(HEADER_ACCOUNT.map((l) => [l.label, l.button])).toEqual([
      ['Login', 'outlined'],
      ['Get Started', 'filled'],
    ]);
  });

  it('sends the account links to the app', () => {
    expect(HEADER_ACCOUNT.map((l) => l.href)).toEqual([LINKS.appLogin, LINKS.appSignup]);
    for (const link of HEADER_ACCOUNT) expect(new URL(link.href).host).toBe('app.legesher.io');
  });

  it('names the footer in the agreed order, Legal inside Support', () => {
    const outline = FOOTER_GROUPS.map((g) => [g.label, g.items.map((i) => (isSubgroup(i) ? [i.label, i.links.map((l) => l.label)] : i.label))]);
    expect(outline).toEqual([
      ['Products', ['Legesher CLI', 'Legesher Bridge API', 'Legesher MCP server', 'All Features']],
      ['Solutions', ['For developers', 'For Education', 'For teams', 'Pricing']],
      ['Resources', ['Playground', 'Documentation', 'Research', 'Blog']],
      ['Support', [['Legal', ['Privacy Policy', 'Terms of Service', 'Usage Policy', 'Cookie Policy']], 'Contact Us']],
    ]);
  });

  // The footer repeats the header: a header menu's links sit in the footer
  // group of the same name, and every other header link in some group.
  it.each(HEADER_NAV.filter(isMenu))('carries the header $label menu in the footer group of the same name', (menu) => {
    const group = FOOTER_GROUPS.find((g) => g.label === menu.label);
    expect(group, `a footer group named ${menu.label}`).toBeDefined();
    const links = groupLinks(group!).map((l) => [l.href, l.label]);
    for (const link of menu.links) expect(links, `${menu.label}: ${link.label}`).toContainEqual([link.href, link.label]);
  });

  it('carries every other header link in some footer group', () => {
    const footer = FOOTER_GROUPS.flatMap(groupLinks).map((l) => [l.href, l.label]);
    for (const link of headerLinks(HEADER_NAV.filter((i) => !isMenu(i)))) expect(footer, link.label).toContainEqual([link.href, link.label]);
  });

  it('gives each footer group and subgroup a unique id', () => {
    const ids = FOOTER_GROUPS.flatMap((g) => [g.id, ...g.items.filter(isSubgroup).map((i) => i.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('pageAddresses', () => {
  it('reads a page file as the address it answers at', () => {
    const files = ['index.astro', 'pricing.astro', 'features/index.astro', 'blog/index.mdx', 'docs\\guide.md'];
    expect([...pageAddresses(files)]).toEqual(['/', '/pricing', '/features', '/blog', '/docs/guide']);
  });

  it('leaves out routes with a parameter, endpoints and other files', () => {
    expect([...pageAddresses(['blog/[slug].astro', '[...path].astro', 'api/subscribe.ts', 'features', 'notes.txt'])]).toEqual([]);
  });
});

describe('liveHeader', () => {
  const all = new Set(headerLinks().map((l) => l.href).filter((h) => h.startsWith('/')));

  it('draws every header link when every page exists', () => {
    expect(liveHeader(all)).toEqual(HEADER_NAV);
  });

  it.each(['/products/cli', '/products/api', '/products/mcp', '/features', '/for/education', '/research', '/for/teams', '/pricing'])('leaves out the link to %s until its page exists', (address) => {
    const links = headerLinks(liveHeader(new Set([...all].filter((a) => a !== address)))).map((l) => l.href);
    expect(links).not.toContain(address);
    expect(links.length).toBe(headerLinks().length - 1);
  });

  it('draws no Solutions menu while none of its pages exists', () => {
    const solutions = new Set(HEADER_NAV.filter(isMenu).find((m) => m.id === 'menu-solutions')?.links.map((l) => l.href));
    expect(solutions.size).toBeGreaterThan(0);
    const without = new Set([...all].filter((a) => !solutions.has(a)));
    expect(liveHeader(without).map((i) => i.label)).toEqual(['Products', 'Pricing', 'Resources']);
  });
});

// Products holds the tools themselves, then the features overview last, as
// the footer's Products group does; who a page is for goes under Solutions,
// and things to read under Resources.
describe('the Products menu', () => {
  const products = HEADER_NAV.filter(isMenu).find((m) => m.id === 'menu-products');
  const links = products?.links ?? [];

  it('links the product pages under /products/, then the features overview', () => {
    expect(links.length).toBeGreaterThan(1);
    for (const link of links.slice(0, -1)) expect(link.href, link.label).toMatch(/^\/products\/[^/]+$/);
    expect(links.at(-1)).toEqual({ href: '/features', label: 'All Features' });
  });

  it('lists its links in the order of the footer\'s Products group', () => {
    const footer = FOOTER_GROUPS.find((g) => g.id === 'footer-products');
    expect(links).toEqual(groupLinks(footer!));
  });
});

describe('liveFooter', () => {
  const all = new Set(FOOTER_GROUPS.flatMap(groupLinks).map((l) => l.href).filter((h) => h.startsWith('/')));

  it('draws every footer link when every page exists', () => {
    expect(liveFooter(all)).toEqual(FOOTER_GROUPS);
  });

  it.each(['/products/cli', '/products/api', '/products/mcp', '/features', '/for/education', '/research', '/blog', '/pricing', '/privacy'])('leaves out the link to %s until its page exists', (address) => {
    const without = new Set([...all].filter((a) => a !== address));
    const links = liveFooter(without).flatMap(groupLinks).map((l) => l.href);
    expect(links).not.toContain(address);
    expect(links.length).toBe(FOOTER_GROUPS.flatMap(groupLinks).length - 1);
  });

  it('keeps links to the docs, the app and email whatever pages exist', () => {
    const links = liveFooter(new Set()).flatMap(groupLinks).map((l) => l.href);
    expect(links).toEqual([LINKS.playground, LINKS.docs, LINKS.email]);
  });

  it('drops a subgroup or group left with no link', () => {
    const groups = liveFooter(new Set());
    expect(groups.map((g) => g.label)).toEqual(['Resources', 'Support']);
    expect(groups[1].items.filter(isSubgroup)).toEqual([]);
  });
});

// A scoped <style> could hide a menu where the class and attribute checks
// below cannot see it; the header has none, and its look lives in classes
// and globals.css.
describe('Header.astro', () => {
  it('carries no <style> block', () => {
    expect(stripHtmlComments(read('src', 'components', 'Header.astro'))).not.toMatch(/<style\b/);
  });

  // The same for the stylesheet: no rule aimed at the header hides anything.
  it('is hidden by no rule in globals.css', () => {
    const css = read('src', 'styles', 'globals.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]*#main-header[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, selector, body] of rules) {
      expect(body, selector.trim()).not.toMatch(/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(\.0*)?\s*(;|$)/);
    }
  });
});

// ------------------------------------------------------------ the built pages

const output = join(root, '.vercel', 'output', 'static');
function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}
const pages = existsSync(output) ? htmlFiles(output).map((path) => relative(output, path)) : [];
const built = pages.length > 0 || process.env.CI ? describe : describe.skip;

// The address each built file answers at: index.html is /, a/index.html and
// a.html are /a.
const addresses = new Set(
  pages.map((file) => '/' + file.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '')).map((a) => (a.length > 1 ? a.replace(/\/$/, '') : a)),
);

const html = (file: string) => stripHtmlComments(readFileSync(join(output, file), 'utf-8'));
const section = (text: string, tag: 'header' | 'footer') => {
  const all = [...text.matchAll(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`, 'g'))].map((m) => m[0]);
  return tag === 'header' ? all.find((h) => h.includes('id="main-header"')) ?? '' : all.at(-1) ?? '';
};
const hrefs = (text: string) => [...text.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const decode = (s: string) => s.replace(/&amp;/g, '&');
// The opening tag of the link to exactly this address. The address is
// compared as text, never built into a pattern, where its dots would match
// any character and a lookalike host would pass.
const linkTag = (text: string, href: string) =>
  [...text.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).find((a) => decode(a.match(/\bhref="([^"]*)"/)?.[1] ?? '') === href) ?? '';

built('every built page with the site header (needs npm run build)', () => {
  const withHeader = pages.filter((file) => html(file).includes('id="main-header"'));

  it('finds the pages with the site header', () => {
    expect(withHeader).toContain('index.html');
    expect(withHeader.length).toBeGreaterThan(4);
  });

  // The header this build should draw: the lists, less any link to a page
  // the build does not have.
  const expectedNav = liveHeader(addresses);

  // The lists drop a link whose page is missing, so without this a build that
  // lost a product page would also lose its menu link and every other check
  // here would still pass. The link takes the page's own address and product
  // name, so renaming either in the page's file under src/lib/products/ fails
  // here until the menu follows.
  it.each([
    ['CLI', CLI],
    ['Legesher Bridge API', API],
    // The MCP server's page has a layout of its own and no entry in the product list: its address is its file's.
    ['Legesher MCP server', { slug: 'mcp', name: MCP.name }],
  ])('builds the %s page, so the Products menu links it by its own name', (_, product) => {
    const address = `/products/${product.slug}`;
    expect(addresses).toContain(address);
    const products = expectedNav.filter(isMenu).find((m) => m.id === 'menu-products');
    expect(products?.links.find((l) => l.href === address)?.label).toBe(product.name);
  });

  describe.each(withHeader)('%s', (file) => {
    const header = section(html(file), 'header');
    const wide = header.match(/<nav\b[^>]*aria-label="Main"[\s\S]*?<\/nav>/)?.[0] ?? '';
    const phone = header.match(/<nav\b[^>]*aria-label="Mobile"[\s\S]*?<\/nav>/)?.[0] ?? '';

    it('carries every header link in the wide header and in the phone menu', () => {
      for (const link of [...headerLinks(expectedNav), ...HEADER_ACCOUNT]) {
        expect(hrefs(wide), `${link.label} in the wide header`).toContain(link.href);
        expect(hrefs(phone), `${link.label} in the phone menu`).toContain(link.href);
      }
    });

    const menus = [...wide.matchAll(/<details\b[^>]*data-nav-menu[^>]*>[\s\S]*?<\/details>/g)].map((m) => m[0]);
    it('draws exactly the menus this build has pages for', () => {
      const labels = menus.map((m) => m.match(/<summary\b[^>]*>\s*([^<\s]+)/)?.[1]);
      expect(labels).toEqual(expectedNav.filter(isMenu).map((i) => i.label));
    });

    it.each(expectedNav.filter(isMenu))('puts the $label links inside the $label menu, a <details> with its summary', (item) => {
      const menu = menus.find((m) => new RegExp(`<summary\\b[^>]*>\\s*${item.label}\\b`).test(m)) ?? '';
      expect(menu, `${item.label} menu`).not.toBe('');
      expect(hrefs(menu)).toEqual(item.links.map((l) => l.href));
    });

    it("labels each menu's links in the phone menu", () => {
      for (const item of expectedNav.filter(isMenu)) {
        const list = phone.match(new RegExp(`<p\\b[^>]*id="mobile-${item.id}"[^>]*>${item.label}</p>\\s*<ul\\b[^>]*aria-labelledby="mobile-${item.id}"[^>]*>([\\s\\S]*?)</ul>`));
        expect(list, `${item.label} in the phone menu`).not.toBeNull();
        expect(hrefs(list?.[1] ?? '')).toEqual(item.links.map((l) => l.href));
      }
    });

    // 21 Dec 2026 (CORE-3258): the site's small buttons. Get Started is the
    // main action in brand cyan, Login the secondary; neither is coral. On the
    // home page the bar sits over the hero's cyan gradient, where a cyan
    // button blends in, so Get Started is secondary there too.
    const home = file === 'index.html';
    const getStarted = home ? 'btn-secondary' : 'btn-main';
    it(`draws Get Started as ${home ? 'a secondary button, as on the home hero' : 'the main action'} and Login as the secondary`, () => {
      const tag = (href: string) => linkTag(wide, href);
      expect(tag(HEADER_ACCOUNT[1].href)).toMatch(new RegExp(`class="btn ${getStarted} btn-sm\\b`));
      expect(tag(HEADER_ACCOUNT[0].href)).toMatch(/class="btn btn-secondary btn-sm\b/);
      for (const link of HEADER_ACCOUNT) expect(tag(link.href), link.label).not.toMatch(/coral|\brounded-/);
    });

    // With all four menu items, at 768px "Get Started" broke onto two lines.
    it('keeps each account button on one line', () => {
      for (const link of HEADER_ACCOUNT) expect(linkTag(wide, link.href), link.label).toMatch(/\bwhitespace-nowrap\b/);
    });

    // Get Started's text is the dark ink on the cyan, which in dark is the
    // bar's own colour: a ring in the text colour would vanish against the bar.
    // A main button shows focus as its own deep cyan edge instead (globals.css,
    // .btn-main:focus-visible), so it carries no ring of its own. On the home
    // page it is a secondary button, whose ring is drawn in its text colour
    // like Login's.
    it(home ? "rings Get Started in its text colour, like Login" : "shows Get Started's focus as its own edge, never a ring in its text colour", () => {
      for (const [where, nav] of [['wide header', wide], ['phone menu', phone]] as const) {
        const tag = linkTag(nav, HEADER_ACCOUNT[1].href);
        expect(tag, `Get Started in the ${where}`).toMatch(new RegExp(`\\b${getStarted}\\b`));
        if (home) expect(tag, `Get Started in the ${where}`).toMatch(/\bfocus-visible:outline-current\b/);
        else expect(tag, `Get Started in the ${where}`).not.toMatch(/\bfocus-visible:outline-current\b/);
      }
    });

    it('opens the phone menu from a <details> summary named Menu', () => {
      expect(header).toMatch(/<details\b[^>]*data-nav-menu[^>]*>\s*<summary\b[^>]*aria-label="Menu"/);
    });

    // A link only a script can reveal is lost to a visitor without scripts:
    // nothing in the header starts hidden, inert or out of the accessibility
    // tree, and no class hides it unless a breakpoint or an open <details>
    // shows it again.
    it('hides no link behind a script', () => {
      const withoutValues = header.replace(/="[^"]*"/g, '=""');
      for (const attribute of ['hidden', 'inert']) {
        expect(withoutValues, `the ${attribute} attribute`).not.toMatch(new RegExp(`\\s${attribute}(=|[\\s>/])`));
      }
      // aria-hidden belongs only on icons, never on anything holding a link.
      for (const m of header.matchAll(/<(\w+)\b[^>]*aria-hidden="true"[^>]*>/g)) expect(m[1], m[0]).toBe('svg');
      // Each hiding class needs the reveal that undoes it, at a breakpoint or
      // when its <details> is open.
      const undo: Record<string, RegExp> = {
        hidden: /:(block|flex|inline-flex|inline|grid)$/,
        invisible: /:visible$/,
        'opacity-0': /:opacity-100$/,
        'max-h-0': /:max-h-none$/,
        'h-0': /:h-auto$/,
        'sr-only': /:not-sr-only$/,
      };
      const revealed = (list: string[], prefix: RegExp) =>
        Object.entries(undo).every(([hide, by]) => !list.includes(hide) || list.some((c) => prefix.test(c) && by.test(c)));
      for (const m of header.matchAll(/\bclass="([^"]*)"/g)) {
        const list = m[1].split(/\s+/);
        expect(revealed(list, /^(sm|md|lg|xl|group-open):/), list.join(' ')).toBe(true);
      }
      // Inside the phone menu only an open <details> may show a thing again: a
      // breakpoint reveal there shows it only at widths where the menu is gone.
      const phoneMenu = header.match(/<details\b[^>]*data-nav-menu[^>]*>\s*<summary\b[^>]*aria-label="Menu"[\s\S]*?<\/details>/)?.[0] ?? '';
      expect(phoneMenu).not.toBe('');
      for (const m of phoneMenu.matchAll(/\bclass="([^"]*)"/g)) {
        const list = m[1].split(/\s+/);
        expect(revealed(list, /^group-open:/), list.join(' ')).toBe(true);
      }
      expect(header).not.toMatch(/aria-controls=/);
    });

    it('marks the link to this page as the current page', () => {
      const address = '/' + file.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
      const here = address.length > 1 ? address.replace(/\/$/, '') : '/';
      const marked = [...header.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((a) => /aria-current="page"/.test(a));
      const linked = [...headerLinks(expectedNav), ...HEADER_ACCOUNT].some((l) => l.href === here);
      expect(marked.length, `aria-current on ${here}`).toBe(linked ? 2 : 0);
      for (const a of marked) expect(a).toContain(`href="${here}"`);
    });
  });
});

built('every built page with the site footer (needs npm run build)', () => {
  const withFooter = pages.filter((file) => /<nav\b[^>]*aria-label="Footer"[^>]*class="grid/.test(html(file)));
  const legal = readdirSync(join(root, 'src', 'content', 'legal'))
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => '/' + f.replace(/\.mdx$/, ''));

  it('finds the pages with the site footer', () => {
    expect(withFooter).toContain('index.html');
    expect(withFooter.length).toBeGreaterThan(4);
    expect(legal.length).toBeGreaterThan(3);
  });

  // The footer this build should draw: the lists, less any link to a page
  // the build does not have.
  const expected = liveFooter(addresses);

  it('leaves out Features and Blog while their pages are not built', () => {
    const links = expected.flatMap(groupLinks).map((l) => l.href);
    for (const address of ['/features', '/blog']) expect(links.includes(address)).toBe(addresses.has(address));
  });

  describe.each(withFooter)('%s', (file) => {
    const footer = section(html(file), 'footer');
    const nav = footer.match(/<nav\b[^>]*aria-label="Footer"[\s\S]*?<\/nav>/)?.[0] ?? '';
    // Each group runs from its heading to the next one.
    const groups = nav.split(/(?=<h2\b)/).slice(1).map((chunk) => {
      const m = chunk.match(/^<h2\b[^>]*id="([^"]+)"[^>]*>([^<]*)<\/h2>\s*<ul\b[^>]*aria-labelledby="([^"]+)"/);
      return { id: m?.[1], label: decode(m?.[2].trim() ?? ''), labelledBy: m?.[3], links: hrefs(chunk), html: chunk };
    });

    it('shows each group as a list labelled by its heading, in the order of site-nav.ts', () => {
      expect(groups.map((g) => g.label)).toEqual(expected.map((g) => g.label));
      for (const g of groups) expect(g.labelledBy).toBe(g.id);
    });

    it('carries every group link', () => {
      for (const [i, group] of expected.entries()) expect(groups[i]?.links).toEqual(groupLinks(group).map((l) => l.href));
    });

    // Legal is a menu in Support: a <details> whose summary names it and
    // labels its list, opening on hover as well as a click.
    const support = groups.find((g) => g.label === 'Support');
    const legalMenu = support?.html.match(/<details\b[^>]*>[\s\S]*?<\/details>/)?.[0] ?? '';

    it('makes Legal a menu that opens on a click, the keyboard or hover', () => {
      expect(legalMenu).toMatch(/^<details\b[^>]*\bdata-nav-menu\b[^>]*\bdata-hover-open\b/);
      expect(legalMenu).not.toMatch(/^<details\b[^>]*\sopen\b/);
      const id = legalMenu.match(/<summary\b[^>]*>\s*<span\b[^>]*id="([^"]+)"[^>]*>Legal<\/span>/)?.[1];
      expect(id).toBeDefined();
      expect(legalMenu).toMatch(new RegExp(`<ul\\b[^>]*aria-labelledby="${id}"`));
    });

    // On phones the groups run two to a row. With an even number of them
    // Support is the right-hand column, narrower than the Legal panel, which
    // therefore opens from its end; an odd number would put Support on the
    // left, where that panel runs off a 320px screen. From 768px Support is
    // the last column at the window's edge, so the panel aligns to its end
    // again.
    it("draws an even number of groups, which the Legal panel's phone alignment needs", () => {
      expect(groups.length % 2, `${groups.length} groups put Support in the left column on phones: align the Legal panel to its start below 640px`).toBe(0);
      const panel = (legalMenu.match(/<\/summary>(?:\s*<!--[\s\S]*?-->)?\s*<div\b[^>]*class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
      expect(panel, 'the panel below 640px aligns to the end of its column').toContain('end-0');
      expect(panel).not.toContain('start-0');
      expect(panel, 'from 768px the panel aligns to the end of Support, the last column').toEqual(expect.arrayContaining(['md:start-auto', 'md:end-0']));
    });

    it.each(legal)('lists %s in the Legal menu under Support', (address) => {
      expect(hrefs(legalMenu)).toContain(address);
      for (const g of groups.filter((g) => g !== support)) expect(g.links).not.toContain(address);
    });

    it('marks the link to this page as the current page', () => {
      const address = '/' + file.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
      const here = address.length > 1 ? address.replace(/\/$/, '') : '/';
      const marked = [...footer.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((a) => /aria-current="page"/.test(a));
      const linked = expected.flatMap(groupLinks).some((l) => l.href === here);
      expect(marked.length, `aria-current on ${here}`).toBe(linked ? 1 : 0);
      for (const a of marked) expect(a).toContain(`href="${here}"`);
    });

    // The space picture is a background drawn by the stylesheet, so it is
    // never read out; every image left in the footer is decoration too.
    it('draws the space picture as decoration', () => {
      expect(footer).toMatch(/<div\b[^>]*class="footer-art\b[^"]*"[^>]*><\/div>/);
      for (const m of footer.matchAll(/<img\b[^>]*>/g)) expect(m[0]).toMatch(/\salt=""/);
    });

    it('puts the copyright line in the bottom row, over the space', () => {
      const base = footer.match(/<div\b[^>]*class="footer-base\b[\s\S]*$/)?.[0] ?? '';
      expect(base).toMatch(/<p\b[^>]*>© \d{4} Legesher\. All rights reserved\.<\/p>/);
      expect(base).toMatch(/class="[^"]*\btext-band-ink\b/);
      expect(nav).not.toContain('©');
    });
  });

  // A link appears only once its page is live.
  it.each(pages)('%s links no page the build does not have, in its header or footer', (file) => {
    const text = html(file);
    const local = [...hrefs(section(text, 'header')), ...hrefs(section(text, 'footer'))]
      .filter((h) => h.startsWith('/') && !h.startsWith('//'))
      .map((h) => h.replace(/[#?].*$/, '').replace(/\/$/, '') || '/');
    for (const address of local) expect(addresses, address).toContain(address);
  });
});

// ------------------------------------------------------------ the menu script

type Listener = (event: FakeEvent) => void;
type FakeEvent = { type: string; key?: string; pointerType?: string; detail?: number; target?: FakeElement; relatedTarget?: FakeElement | null; defaultPrevented?: boolean; preventDefault?: () => void };

// Just enough of the DOM for header.js: <details> with open and a toggle
// event, summaries that take focus, links, containment and listeners.
class FakeElement {
  listeners = new Map<string, Listener[]>();
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  attributes = new Set<string>();
  classes = new Set<string>();
  private _open = false;
  constructor(
    public tag: string,
    public doc: FakeDocument,
    children: FakeElement[] = [],
    public name = tag,
  ) {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }
  get open() {
    return this._open;
  }
  set open(value: boolean) {
    const changed = this._open !== value;
    this._open = value;
    if (changed) this.fire('toggle');
  }
  get classList() {
    return {
      toggle: (name: string, on: boolean) => (on ? this.classes.add(name) : this.classes.delete(name)),
    };
  }
  toggleAttribute(name: string, on: boolean) {
    if (on) this.attributes.add(name);
    else this.attributes.delete(name);
  }
  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  fire(type: string, extra: Partial<FakeEvent> = {}) {
    const event: FakeEvent = { type, target: this, defaultPrevented: false, ...extra };
    event.preventDefault = () => {
      event.defaultPrevented = true;
    };
    // click and focusout bubble to the document; toggle and the pointer's
    // enter and leave do not.
    const bubbles = !['toggle', 'pointerenter', 'pointerleave'].includes(type);
    for (let el: FakeElement | null = this; el; el = bubbles ? el.parent : null) {
      for (const listener of el.listeners.get(type) ?? []) listener(event);
    }
    if (bubbles) for (const listener of this.doc.listeners.get(type) ?? []) listener(event);
    return event;
  }
  descendants(): FakeElement[] {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }
  contains(other: FakeElement | null | undefined): boolean {
    for (let el = other ?? null; el; el = el.parent) if (el === this) return true;
    return false;
  }
  querySelector(selector: string) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  hasAttribute(name: string) {
    return this.attributes.has(name);
  }
  querySelectorAll(selector: string) {
    const all = this.descendants();
    if (selector === 'details[data-nav-menu]') return all.filter((el) => el.tag === 'details');
    if (selector === '.nav-link') return all.filter((el) => el.tag === 'summary' || el.tag === 'a');
    if (selector === ':focus-visible') return all.filter((el) => el === this.doc.activeElement && this.doc.focusVisible);
    return all.filter((el) => el.tag === selector);
  }
  focus() {
    this.doc.activeElement = this;
  }
  // A click on a summary toggles its details, as the browser does, unless a
  // listener cancels it. detail counts a mouse's clicks; the keyboard's is 0.
  click(detail = 1) {
    const event = this.fire('click', { detail });
    if (event.defaultPrevented) return;
    if (this.tag === 'summary' && this.parent) this.parent.open = !this.parent.open;
  }
}

class FakeDocument {
  listeners = new Map<string, Listener[]>();
  activeElement: FakeElement | null = null;
  // Whether the focused element shows its focus, as after keyboard focus.
  focusVisible = false;
  readyState = 'complete';
  header!: FakeElement;
  body!: FakeElement;
  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  getElementById(id: string) {
    return id === 'main-header' ? this.header : null;
  }
  querySelectorAll(selector: string) {
    return this.body.querySelectorAll(selector);
  }
}

// loading: the script runs while the page is still loading, as it does in the
// browser, before the footer below it is parsed; ready() appends the footer
// and fires DOMContentLoaded.
function headerPage({ hover = true, loading = false } = {}) {
  const doc = new FakeDocument();
  if (loading) doc.readyState = 'loading';
  const el = (tag: string, name: string, children: FakeElement[] = []) => new FakeElement(tag, doc, children, name);
  const products = el('details', 'products', [el('summary', 'products-toggle'), el('ul', 'products-list', [el('a', 'education')])]);
  const phone = el('details', 'phone', [el('summary', 'phone-toggle'), el('nav', 'phone-panel', [el('a', 'phone-pricing'), el('a', 'phone-docs')])]);
  const pricing = el('a', 'pricing');
  const outside = el('main', 'main');
  const legal = el('details', 'legal', [el('summary', 'legal-toggle'), el('ul', 'legal-list', [el('a', 'privacy')])]);
  legal.attributes.add('data-hover-open');
  doc.header = el('header', 'header', [products, pricing, phone]);
  const footer = el('footer', 'footer', [legal]);
  doc.body = el('body', 'body', loading ? [doc.header, outside] : [doc.header, outside, footer]);
  doc.activeElement = doc.body;
  const window = { scrollY: 0, addEventListener: () => {}, matchMedia: (q: string) => ({ matches: hover && q === '(hover: hover)' }) };
  runInNewContext(read('public', 'scripts', 'header.js'), { document: doc, window });
  const escape = () => doc.listeners.get('keydown')?.forEach((l) => l({ type: 'keydown', key: 'Escape' }));
  const focused = () => doc.activeElement?.name;
  const ready = () => {
    footer.parent = doc.body;
    doc.body.children.push(footer);
    doc.readyState = 'interactive';
    doc.listeners.get('DOMContentLoaded')?.forEach((l) => l({ type: 'DOMContentLoaded' }));
  };
  return { doc, products, phone, legal, pricing, outside, escape, ready, focused, summary: (d: FakeElement) => d.children[0], link: (d: FakeElement) => d.descendants().find((x) => x.tag === 'a') as FakeElement };
}

describe('public/scripts/header.js closes the header menus', () => {
  it('Escape closes the open menu and returns focus to its toggle', () => {
    const p = headerPage();
    p.summary(p.products).click();
    p.summary(p.products).focus();
    p.link(p.products).focus();
    expect(p.products.open).toBe(true);
    p.escape();
    expect(p.products.open).toBe(false);
    expect(p.focused()).toBe('products-toggle');
  });

  it('Escape with nothing focused returns focus to the closed toggle', () => {
    const p = headerPage();
    p.summary(p.phone).click();
    p.doc.activeElement = p.doc.body;
    p.escape();
    expect(p.phone.open).toBe(false);
    expect(p.focused()).toBe('phone-toggle');
  });

  it('Escape with focus outside the open menu closes it and leaves focus where it is', () => {
    const p = headerPage();
    p.summary(p.products).click();
    p.pricing.focus();
    p.escape();
    expect(p.products.open).toBe(false);
    expect(p.focused()).toBe('pricing');
  });

  it('Escape with no menu open moves no focus', () => {
    const p = headerPage();
    p.pricing.focus();
    p.escape();
    expect(p.focused()).toBe('pricing');
  });

  it('a click outside closes it; a click inside does not', () => {
    const p = headerPage();
    p.summary(p.phone).click();
    p.phone.children[1].fire('click');
    expect(p.phone.open).toBe(true);
    p.outside.fire('click');
    expect(p.phone.open).toBe(false);
  });

  it('following one of its links closes it', () => {
    const p = headerPage();
    p.summary(p.products).click();
    p.link(p.products).fire('click');
    expect(p.products.open).toBe(false);
  });

  it('opening one menu closes the other', () => {
    const p = headerPage();
    p.summary(p.products).click();
    p.summary(p.phone).click();
    expect(p.phone.open).toBe(true);
    expect(p.products.open).toBe(false);
  });

  it('focus moving out of a menu closes it; moving inside it does not', () => {
    const p = headerPage();
    p.summary(p.products).click();
    p.summary(p.products).fire('focusout', { relatedTarget: p.link(p.products) });
    expect(p.products.open).toBe(true);
    p.link(p.products).fire('focusout', { relatedTarget: p.pricing });
    expect(p.products.open).toBe(false);
  });

  it('opens the footer Legal menu while a mouse is over it, and closes it when the mouse leaves', () => {
    const p = headerPage();
    p.legal.fire('pointerenter', { pointerType: 'mouse' });
    expect(p.legal.open).toBe(true);
    p.legal.fire('pointerleave', { pointerType: 'mouse' });
    expect(p.legal.open).toBe(false);
  });

  it('wires the footer menu, which the page parses after the script, once the page has loaded', () => {
    const p = headerPage({ loading: true });
    p.ready();
    p.legal.fire('pointerenter', { pointerType: 'mouse' });
    expect(p.legal.open).toBe(true);
    p.summary(p.products).click();
    expect(p.legal.open).toBe(false);
  });

  it('keeps Legal open when the mouse that opened it clicks it; the next click closes it', () => {
    const p = headerPage();
    p.legal.fire('pointerenter', { pointerType: 'mouse' });
    p.summary(p.legal).click();
    expect(p.legal.open).toBe(true);
    p.summary(p.legal).click();
    expect(p.legal.open).toBe(false);
  });

  it('lets Enter close Legal while a mouse rests on it, and the next mouse click reopen it', () => {
    const p = headerPage();
    p.legal.fire('pointerenter', { pointerType: 'mouse' });
    p.summary(p.legal).focus();
    p.summary(p.legal).click(0);
    expect(p.legal.open).toBe(false);
    p.summary(p.legal).click();
    expect(p.legal.open).toBe(true);
  });

  it('opens Legal once on a tap, where a touchscreen also reports hover', () => {
    const p = headerPage();
    p.legal.fire('pointerenter', { pointerType: 'touch' });
    expect(p.legal.open).toBe(false);
    p.summary(p.legal).click();
    expect(p.legal.open).toBe(true);
    p.legal.fire('pointerleave', { pointerType: 'touch' });
    expect(p.legal.open).toBe(true);
  });

  it('keeps Legal open, with keyboard focus inside, when a mouse passes over and away', () => {
    const p = headerPage();
    p.summary(p.legal).click();
    p.link(p.legal).focus();
    p.doc.focusVisible = true;
    p.legal.fire('pointerenter', { pointerType: 'mouse' });
    p.legal.fire('pointerleave', { pointerType: 'mouse' });
    expect(p.legal.open).toBe(true);
    expect(p.focused()).toBe('privacy');
  });

  it('opens only menus marked for it on hover', () => {
    const p = headerPage();
    p.products.fire('pointerenter', { pointerType: 'mouse' });
    expect(p.products.open).toBe(false);
  });

  it('leaves hover alone on a device that cannot hover; a tap still opens Legal', () => {
    const p = headerPage({ hover: false });
    p.legal.fire('pointerenter', { pointerType: 'mouse' });
    expect(p.legal.open).toBe(false);
    p.summary(p.legal).click();
    expect(p.legal.open).toBe(true);
  });

  it('closes the footer Legal menu on Escape and when a header menu opens', () => {
    const p = headerPage();
    p.summary(p.legal).click();
    p.escape();
    expect(p.legal.open).toBe(false);
    p.summary(p.legal).click();
    p.summary(p.products).click();
    expect(p.legal.open).toBe(false);
  });

  it('marks the bar scrolled only once the page scrolls', () => {
    const p = headerPage();
    expect(p.doc.header.attributes.has('data-scrolled')).toBe(false);
  });
});
