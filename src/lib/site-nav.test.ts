import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from './html-text';
import { LINKS } from './links';
import { FOOTER_GROUPS, HEADER_ACCOUNT, HEADER_LINKS, PRODUCTS } from './site-nav';

// The site header and footer (Header.astro, Footer.astro, public/scripts/header.js)
// against the lists in site-nav.ts: every link on every built page, every
// link reachable with no script, no link to a page the build does not have,
// the legal pages under "Terms and policies", and the menu script's ways to
// close a menu, run against a stand-in page.

const root = join(import.meta.dirname, '..', '..');
const read = (...path: string[]) => readFileSync(join(root, ...path), 'utf-8');

// ------------------------------------------------------------ the lists

describe('site-nav.ts', () => {
  it('names the header in the agreed order', () => {
    expect(PRODUCTS.map((l) => l.label)).toEqual(['Education']);
    expect([...HEADER_LINKS, ...HEADER_ACCOUNT].map((l) => l.label)).toEqual(['Pricing', 'Docs', 'Sign in', 'Create an account']);
  });

  it('sends the account links to the app', () => {
    expect(HEADER_ACCOUNT.map((l) => l.href)).toEqual([LINKS.appLogin, LINKS.appSignup]);
    for (const link of HEADER_ACCOUNT) expect(new URL(link.href).host).toBe('app.legesher.io');
  });

  it('keeps Pricing out of the footer (header only, 3 Dec 2026)', () => {
    const footer = FOOTER_GROUPS.flatMap((g) => g.links);
    expect(footer.map((l) => l.href)).not.toContain('/pricing');
    expect(footer.map((l) => l.label)).not.toContain('Pricing');
  });

  it('gives each footer group a unique id', () => {
    const ids = FOOTER_GROUPS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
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

built('every built page with the site header (needs npm run build)', () => {
  const withHeader = pages.filter((file) => html(file).includes('id="main-header"'));

  it('finds the pages with the site header', () => {
    expect(withHeader).toContain('index.html');
    expect(withHeader.length).toBeGreaterThan(4);
  });

  describe.each(withHeader)('%s', (file) => {
    const header = section(html(file), 'header');
    const wide = header.match(/<nav\b[^>]*aria-label="Main"[\s\S]*?<\/nav>/)?.[0] ?? '';
    const phone = header.match(/<nav\b[^>]*aria-label="Mobile"[\s\S]*?<\/nav>/)?.[0] ?? '';

    it('carries every header link in the wide header and in the phone menu', () => {
      for (const link of [...PRODUCTS, ...HEADER_LINKS, ...HEADER_ACCOUNT]) {
        expect(hrefs(wide), `${link.label} in the wide header`).toContain(link.href);
        expect(hrefs(phone), `${link.label} in the phone menu`).toContain(link.href);
      }
    });

    it('puts the Products links inside the Products menu, a <details> with its summary', () => {
      const menu = wide.match(/<details\b[^>]*data-nav-menu[^>]*>[\s\S]*?<\/details>/)?.[0] ?? '';
      expect(menu).toMatch(/<summary\b[^>]*>\s*Products\b/);
      for (const link of PRODUCTS) expect(hrefs(menu)).toContain(link.href);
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
      const linked = [...PRODUCTS, ...HEADER_LINKS, ...HEADER_ACCOUNT].some((l) => l.href === here);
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

  describe.each(withFooter)('%s', (file) => {
    const footer = section(html(file), 'footer');
    const groups = [...footer.matchAll(/<h2\b[^>]*id="([^"]+)"[^>]*>([^<]*)<\/h2>\s*<ul\b[^>]*aria-labelledby="([^"]+)"[^>]*>([\s\S]*?)<\/ul>/g)].map((m) => ({
      id: m[1],
      label: decode(m[2].trim()),
      labelledBy: m[3],
      links: hrefs(m[4]),
    }));

    it('shows each group as a list labelled by its heading, in the order of site-nav.ts', () => {
      expect(groups.map((g) => g.label)).toEqual(FOOTER_GROUPS.map((g) => g.label));
      for (const g of groups) expect(g.labelledBy).toBe(g.id);
    });

    it('carries every group link', () => {
      for (const [i, group] of FOOTER_GROUPS.entries()) expect(groups[i]?.links).toEqual(group.links.map((l) => l.href));
    });

    it.each(legal)('lists %s under "Terms and policies"', (address) => {
      const terms = groups.find((g) => g.label === 'Terms and policies');
      expect(terms?.links).toContain(address);
      for (const g of groups.filter((g) => g !== terms)) expect(g.links).not.toContain(address);
    });

    it('marks the link to this page as the current page', () => {
      const address = '/' + file.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
      const here = address.length > 1 ? address.replace(/\/$/, '') : '/';
      const marked = [...footer.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((a) => /aria-current="page"/.test(a));
      const linked = FOOTER_GROUPS.flatMap((g) => g.links).some((l) => l.href === here);
      expect(marked.length, `aria-current on ${here}`).toBe(linked ? 1 : 0);
      for (const a of marked) expect(a).toContain(`href="${here}"`);
    });

    it('draws the space picture as decoration', () => {
      expect(footer).toMatch(/<img\b[^>]*src="\/Space-Wide\.svg"[^>]*alt=""/);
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
type FakeEvent = { type: string; key?: string; target?: FakeElement; relatedTarget?: FakeElement | null };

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
    const event: FakeEvent = { type, target: this, ...extra };
    // click and focusout bubble to the document; toggle does not.
    for (let el: FakeElement | null = this; el; el = type === 'toggle' ? null : el.parent) {
      for (const listener of el.listeners.get(type) ?? []) listener(event);
    }
    if (type !== 'toggle') for (const listener of this.doc.listeners.get(type) ?? []) listener(event);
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
  querySelectorAll(selector: string) {
    const all = this.descendants();
    if (selector === 'details[data-nav-menu]') return all.filter((el) => el.tag === 'details');
    if (selector === '.nav-link') return all.filter((el) => el.tag === 'summary' || el.tag === 'a');
    return all.filter((el) => el.tag === selector);
  }
  focus() {
    this.doc.activeElement = this;
  }
  // A click on a summary toggles its details, as the browser does.
  click() {
    this.fire('click');
    if (this.tag === 'summary' && this.parent) this.parent.open = !this.parent.open;
  }
}

class FakeDocument {
  listeners = new Map<string, Listener[]>();
  activeElement: FakeElement | null = null;
  header!: FakeElement;
  body!: FakeElement;
  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  getElementById(id: string) {
    return id === 'main-header' ? this.header : null;
  }
}

function headerPage() {
  const doc = new FakeDocument();
  const el = (tag: string, name: string, children: FakeElement[] = []) => new FakeElement(tag, doc, children, name);
  const products = el('details', 'products', [el('summary', 'products-toggle'), el('ul', 'products-list', [el('a', 'education')])]);
  const phone = el('details', 'phone', [el('summary', 'phone-toggle'), el('nav', 'phone-panel', [el('a', 'phone-pricing'), el('a', 'phone-docs')])]);
  const pricing = el('a', 'pricing');
  const outside = el('main', 'main');
  doc.header = el('header', 'header', [products, pricing, phone]);
  doc.body = el('body', 'body', [doc.header, outside]);
  doc.activeElement = doc.body;
  const window = { scrollY: 0, addEventListener: () => {} };
  runInNewContext(read('public', 'scripts', 'header.js'), { document: doc, window });
  const escape = () => doc.listeners.get('keydown')?.forEach((l) => l({ type: 'keydown', key: 'Escape' }));
  const focused = () => doc.activeElement?.name;
  return { doc, products, phone, pricing, outside, escape, focused, summary: (d: FakeElement) => d.children[0], link: (d: FakeElement) => d.descendants().find((x) => x.tag === 'a') as FakeElement };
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

  it('marks the bar scrolled only once the page scrolls', () => {
    const p = headerPage();
    expect(p.doc.header.attributes.has('data-scrolled')).toBe(false);
  });
});
