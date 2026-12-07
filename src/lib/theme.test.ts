import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from './html-text';

// The interface theme: Light, Dark or System, chosen in the site
// footer and kept in this browser only. public/scripts/theme.js decides what a
// stored value means and puts it on <html> before the page paints;
// public/scripts/theme-switch.js wires the footer's buttons to it. This runs
// both scripts against stand-in pages, and checks the layout loads theme.js
// before the stylesheet and that the switch has its accessible names.

const root = join(import.meta.dirname, '..', '..');
const read = (...path: string[]) => readFileSync(join(root, ...path), 'utf-8');
const themeScript = read('public', 'scripts', 'theme.js');
const switchScript = read('public', 'scripts', 'theme-switch.js');
const KEY = 'legesher-theme';

// ------------------------------------------------------------ stand-ins

class FakeElement {
  attributes = new Map<string, string>();
  listeners = new Map<string, Array<() => void>>();
  children: FakeElement[] = [];
  hidden = false;
  constructor(attributes: Record<string, string> = {}) {
    for (const [name, value] of Object.entries(attributes)) this.attributes.set(name, value);
  }
  getAttribute(name: string) {
    return this.attributes.has(name) ? (this.attributes.get(name) as string) : null;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  querySelectorAll(selector: string) {
    return selector === '[data-theme-choice]' ? this.children : [];
  }
  click() {
    for (const listener of this.listeners.get('click') ?? []) listener();
  }
}

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key: string, value: string) => void data.set(key, String(value)),
    removeItem: (key: string) => void data.delete(key),
  };
}

type Page = ReturnType<typeof page>;

function page(storage: unknown, groups: FakeElement[] = []) {
  const html = new FakeElement();
  const meta = new FakeElement({ name: 'color-scheme', content: 'light dark' });
  const windowListeners = new Map<string, (event: { key: string; newValue: string | null }) => void>();
  const window: Record<string, unknown> = {
    addEventListener: (type: string, listener: (event: { key: string; newValue: string | null }) => void) =>
      windowListeners.set(type, listener),
  };
  Object.defineProperty(window, 'localStorage', {
    get() {
      if (storage === 'throws') throw new Error('SecurityError');
      return storage;
    },
  });
  const document = {
    documentElement: html,
    querySelector: (selector: string) => (selector === 'meta[name="color-scheme"]' ? meta : null),
    querySelectorAll: (selector: string) => (selector === '[data-theme-switch]' ? groups : []),
  };
  return { window, document, html, meta, windowListeners };
}

function load(p: Page, script: string) {
  runInNewContext(script, { window: p.window, document: p.document, String });
  return p;
}

const theme = (p: Page) =>
  p.window.legesherTheme as {
    chosen: (value: unknown) => string;
    choose: (value: string) => string;
    read: () => string;
  };

// ------------------------------------------------------------- theme.js

describe('public/scripts/theme.js decides the theme', () => {
  it.each([
    { stored: 'dark', attribute: 'dark', meta: 'dark' },
    { stored: 'light', attribute: 'light', meta: 'light' },
  ])('a stored $stored is put on <html> before paint', ({ stored, attribute, meta }) => {
    const p = load(page(fakeStorage({ [KEY]: stored })), themeScript);
    expect(p.html.getAttribute('data-theme')).toBe(attribute);
    expect(p.meta.getAttribute('content')).toBe(meta);
  });

  it.each([
    { case: 'no key (System)', storage: fakeStorage() },
    { case: 'a junk key', storage: fakeStorage({ [KEY]: 'blue' }) },
    { case: 'an empty key', storage: fakeStorage({ [KEY]: '' }) },
    { case: 'storage that throws', storage: 'throws' },
    { case: 'no storage', storage: undefined },
  ])('$case means System: no data-theme, the device decides', ({ storage }) => {
    const p = load(page(storage), themeScript);
    expect(p.html.getAttribute('data-theme')).toBeNull();
    expect(p.meta.getAttribute('content')).toBe('light dark');
    expect(theme(p).read()).toBe('system');
  });

  it('choosing Light or Dark stores it and applies it at once', () => {
    const storage = fakeStorage();
    const p = load(page(storage), themeScript);
    expect(theme(p).choose('dark')).toBe('dark');
    expect(storage.data.get(KEY)).toBe('dark');
    expect(p.html.getAttribute('data-theme')).toBe('dark');
    theme(p).choose('light');
    expect(storage.data.get(KEY)).toBe('light');
    expect(p.html.getAttribute('data-theme')).toBe('light');
  });

  it.each(['system', 'sepia'])('choosing %s removes the key, so System stores nothing', (value) => {
    const storage = fakeStorage({ [KEY]: 'dark' });
    const p = load(page(storage), themeScript);
    expect(theme(p).choose(value)).toBe('system');
    expect(storage.data.has(KEY)).toBe(false);
    expect(p.html.getAttribute('data-theme')).toBeNull();
  });

  it('a choice still applies to the page when storage refuses it', () => {
    const p = load(page('throws'), themeScript);
    expect(() => theme(p).choose('dark')).not.toThrow();
    expect(p.html.getAttribute('data-theme')).toBe('dark');
  });

  it('touches nothing but localStorage: no request, no cookie', () => {
    const code = themeScript.replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/fetch|XMLHttpRequest|sendBeacon|document\.cookie|sessionStorage/);
  });
});

// A stored choice wins over the device: the device-dark block skips a pinned
// Light, and a pinned Dark applies outside any prefers-color-scheme query.
// The blocks themselves are checked in src/styles/theme-tokens.test.ts.
describe('a stored choice wins over the device setting', () => {
  const css = read('src', 'styles', 'globals.css').replace(/\/\*[\s\S]*?\*\//g, '');
  it('device dark applies only where Light is not pinned', () => {
    expect(css).toMatch(/@media screen and \(prefers-color-scheme: dark\)\s*{\s*:root:not\(\[data-theme='light'\]\)\s*{/);
  });
  it('a pinned Dark applies with no device condition', () => {
    expect(css).toMatch(/@media screen\s*{\s*:root\[data-theme='dark'\]\s*{/);
  });
});

// ------------------------------------------------------ theme-switch.js

function switchPage(stored?: string) {
  const buttons = ['light', 'dark', 'system'].map(
    (id) => new FakeElement({ 'data-theme-choice': id, 'aria-pressed': 'false' }),
  );
  const group = new FakeElement({ role: 'group' });
  group.hidden = true;
  group.children = buttons;
  const storage = fakeStorage(stored ? { [KEY]: stored } : {});
  const p = page(storage, [group]);
  load(p, themeScript);
  load(p, switchScript);
  const pressed = () => buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('data-theme-choice'));
  return { p, group, buttons, storage, pressed };
}

describe('public/scripts/theme-switch.js wires the footer switch', () => {
  it('shows the switch only once its script runs', () => {
    expect(switchPage().group.hidden).toBe(false);
  });

  it.each([
    { stored: undefined, expected: ['system'] },
    { stored: 'dark', expected: ['dark'] },
    { stored: 'nonsense', expected: ['system'] },
  ])('marks the choice in use as pressed (stored: $stored)', ({ stored, expected }) => {
    expect(switchPage(stored).pressed()).toEqual(expected);
  });

  it('a click applies, stores and marks the choice at once', () => {
    const s = switchPage();
    s.buttons[1].click();
    expect(s.p.html.getAttribute('data-theme')).toBe('dark');
    expect(s.storage.data.get(KEY)).toBe('dark');
    expect(s.pressed()).toEqual(['dark']);
    s.buttons[2].click();
    expect(s.p.html.getAttribute('data-theme')).toBeNull();
    expect(s.storage.data.has(KEY)).toBe(false);
    expect(s.pressed()).toEqual(['system']);
  });

  it('follows a choice made in another tab', () => {
    const s = switchPage();
    s.p.windowListeners.get('storage')?.({ key: KEY, newValue: 'light' });
    expect(s.p.html.getAttribute('data-theme')).toBe('light');
    expect(s.pressed()).toEqual(['light']);
  });
});

// ------------------------------------------------------------ the layout

const layout = stripHtmlComments(read('src', 'layouts', 'Layout.astro').replace(/^---[\s\S]*?\n---\n/, ''));
const head = layout.slice(layout.search(/<head[\s>]/), layout.indexOf('</head>'));
const THEME_TAG = '<script src="/scripts/theme.js" is:inline></script>';

describe('Layout.astro loads theme.js first, blocking, in <head>', () => {
  it('is the first script in <head>', () => {
    expect(head.indexOf(THEME_TAG)).toBeGreaterThan(-1);
    expect(head.indexOf('<script')).toBe(head.indexOf(THEME_TAG));
  });

  it('comes before any stylesheet or style in the layout', () => {
    const at = head.indexOf(THEME_TAG);
    for (const tag of ['<link rel="stylesheet"', '<style']) {
      const other = head.indexOf(tag);
      if (other > -1) expect(other).toBeGreaterThan(at);
    }
  });

  it('declares both colour schemes before the stylesheet loads', () => {
    expect(head).toContain('<meta name="color-scheme" content="light dark" />');
  });
});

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

built('every built page loads theme.js before the stylesheet (needs npm run build)', () => {
  it('has build output to check', () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it.each(pages)('%s', (file) => {
    const html = readFileSync(join(output, file), 'utf-8');
    const headEnd = html.search(/<\/head>/i);
    const tag = html.search(/<script src="\/scripts\/theme\.js"><\/script>/);
    expect(tag, 'loads theme.js as a plain blocking script').toBeGreaterThan(-1);
    expect(tag, 'in <head>').toBeLessThan(headEnd);
    for (const pattern of [/<link[^>]+rel="stylesheet"/i, /<style[\s>]/i]) {
      const at = html.search(pattern);
      if (at > -1 && at < headEnd) expect(at, `${pattern} comes after theme.js`).toBeGreaterThan(tag);
    }
  });
});

// ------------------------------------------------------------- the switch

const component = read('src', 'components', 'ThemeSwitch.astro');
const markup = stripHtmlComments(component.replace(/^---[\s\S]*?\n---\n/, ''));

describe('ThemeSwitch.astro has its accessible names', () => {
  it('is a group named "Theme" by a visible label', () => {
    const group = /<div role="group" aria-labelledby="([\w-]+)"[^>]*>/.exec(markup);
    expect(group).not.toBeNull();
    expect(markup).toMatch(new RegExp(`id="${group?.[1]}"[^>]*>Theme</span>`));
  });

  it('starts hidden, so no visitor without scripts sees a dead control', () => {
    expect(markup).toMatch(/<div role="group"[^>]*\bdata-theme-switch\b[^>]*\bhidden\b[^>]*>/);
    expect(markup).toContain('<script src="/scripts/theme-switch.js" is:inline></script>');
  });

  it('offers Light, Dark and System as buttons with aria-pressed', () => {
    const choices = Array.from(component.matchAll(/\{ id: '(\w+)', label: '(\w+)' \}/g), (m) => [m[1], m[2]]);
    expect(choices).toEqual([
      ['light', 'Light'],
      ['dark', 'Dark'],
      ['system', 'System'],
    ]);
    expect(markup).toMatch(/<button\s+type="button"/);
    expect(markup).toMatch(/aria-pressed=\{/);
    expect(markup).toMatch(/data-theme-choice=\{choice\.id\}/);
  });

  it('shows keyboard focus and stays visible in forced colours', () => {
    expect(markup).toMatch(/focus-visible:outline-2/);
    expect(component).toMatch(/@media \(forced-colors: active\)[\s\S]*CanvasText[\s\S]*Highlight[\s\S]*HighlightText/);
  });

  it('sits in the site footer', () => {
    const footer = read('src', 'components', 'Footer.astro');
    expect(footer).toContain("import ThemeSwitch from './ThemeSwitch.astro';");
    expect(footer).toContain('<ThemeSwitch />');
  });

  it('has its own ground, so it reads over the footer picture at any width', () => {
    expect(markup).toMatch(/<div class="[^"]*\bbg-surface\b[^"]*\bpx-2\b[^"]*">\s*<span id="theme-switch-label"/);
  });
});

built('every built page with a footer carries the switch (needs npm run build)', () => {
  // Every page with a <footer>, the site footer or a page's own, offers the
  // switch, so a footer added without it fails here by name.
  const withFooter = pages.filter((file) => /<footer[\s>]/i.test(readFileSync(join(output, file), 'utf-8')));

  it('finds the pages with a footer', () => {
    expect(withFooter.length).toBeGreaterThan(0);
    expect(withFooter).toContain('legesher-for-education/index.html');
  });

  it.each(withFooter)('%s', (file) => {
    const html = readFileSync(join(output, file), 'utf-8');
    const footer = html.slice(html.search(/<footer[\s>]/i), html.search(/<\/footer>/i));
    expect(footer, 'the switch sits inside the footer').toMatch(/data-theme-switch/);
    expect(html).toMatch(/<div role="group" aria-labelledby="theme-switch-label" data-theme-switch hidden[\s>]/);
    expect(html).toMatch(/id="theme-switch-label"[^>]*>Theme<\/span>/);
    for (const label of ['Light', 'Dark', 'System']) {
      expect(html).toMatch(new RegExp(`<button[^>]*aria-pressed="(true|false)"[^>]*data-theme-choice="${label.toLowerCase()}"[^>]*>\\s*${label}\\s*</button>`));
    }
  });
});

// Some partner logos are dark artwork drawn for a white ground, so in dark
// they sit on a light chip. The chip is dark-only, so light is unchanged.
describe('the education page keeps the partner logos readable in dark', () => {
  const page = read('src', 'pages', 'legesher-for-education.astro');
  const chip = /const LOGO_CHIP = '([^']*)';/.exec(page)?.[1] ?? '';

  it('gives the chip a light ground, in dark only', () => {
    const classes = chip.split(/\s+/).filter(Boolean);
    expect(classes).toContain('dark:bg-brand-light-gray');
    expect(classes.filter((cls) => !cls.startsWith('dark:'))).toEqual([]);
  });

  it('puts every partner logo link on it', () => {
    const logoLinks = Array.from(page.matchAll(/<a href=\{(\w+)\.href\}[^>]*>\s*<img src=\{\1\.(?:logo\.)?src\}/g), (m) => m[0]);
    expect(logoLinks).toHaveLength(2);
    for (const link of logoLinks) expect(link).toContain('class={LOGO_CHIP}');
  });
});
