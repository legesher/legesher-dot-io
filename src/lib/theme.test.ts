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

type Listener = (event: FakeEvent) => void;
type FakeEvent = { key?: string; newValue?: string | null; target?: FakeElement; preventDefault: () => void; prevented?: boolean };

// Just enough of the DOM for the two scripts: attributes, hidden, listeners,
// attribute selectors, focus and containment.
class FakeElement {
  attributes = new Map<string, string>();
  listeners = new Map<string, Listener[]>();
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  hidden = false;
  doc: FakeDocument | null = null;
  constructor(attributes: Record<string, string> = {}, children: FakeElement[] = []) {
    for (const [name, value] of Object.entries(attributes)) this.attributes.set(name, value);
    for (const child of children) this.append(child);
  }
  append(child: FakeElement) {
    child.parent = this;
    this.children.push(child);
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
  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  descendants(): FakeElement[] {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }
  querySelectorAll(selector: string) {
    const name = /^\[([\w-]+)\]$/.exec(selector)?.[1];
    return name ? this.descendants().filter((el) => el.attributes.has(name)) : [];
  }
  querySelector(selector: string) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  contains(other: unknown): boolean {
    for (let el = other as FakeElement | null; el; el = el.parent) if (el === this) return true;
    return false;
  }
  focus() {
    let el: FakeElement | null = this;
    while (el && !el.doc) el = el.parent;
    if (el?.doc) el.doc.activeElement = this;
  }
  // An event on this element, bubbling up the tree and on to the document.
  fire(type: string, init: Partial<FakeEvent> = {}) {
    const event: FakeEvent = { target: this, ...init, preventDefault: () => void (event.prevented = true) };
    let el: FakeElement | null = this;
    let doc: FakeDocument | null = null;
    while (el) {
      for (const listener of el.listeners.get(type) ?? []) listener(event);
      doc = el.doc ?? doc;
      el = el.parent;
    }
    for (const listener of doc?.listeners.get(type) ?? []) listener(event);
    return event;
  }
  click() {
    return this.fire('click');
  }
}

type FakeDocument = {
  activeElement: FakeElement | null;
  listeners: Map<string, Listener[]>;
};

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

function page(storage: unknown, body: FakeElement = new FakeElement()) {
  const html = new FakeElement({}, [body]);
  const meta = new FakeElement({ name: 'color-scheme', content: 'light dark' });
  const windowListeners = new Map<string, Listener>();
  const window: Record<string, unknown> = {
    addEventListener: (type: string, listener: Listener) => windowListeners.set(type, listener),
  };
  Object.defineProperty(window, 'localStorage', {
    get() {
      if (storage === 'throws') throw new Error('SecurityError');
      return storage;
    },
  });
  const state: FakeDocument = { activeElement: null, listeners: new Map() };
  html.doc = state;
  const document = {
    documentElement: html,
    get activeElement() {
      return state.activeElement;
    },
    addEventListener: (type: string, listener: Listener) =>
      state.listeners.set(type, [...(state.listeners.get(type) ?? []), listener]),
    querySelector: (selector: string) => (selector === 'meta[name="color-scheme"]' ? meta : html.querySelector(selector)),
    querySelectorAll: (selector: string) => html.querySelectorAll(selector),
  };
  return { window, document, html, meta, windowListeners, body };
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

const CHOICE_IDS = ['system', 'light', 'dark'];

// The control as ThemeSwitch.astro renders it: hidden, a trigger with one
// icon per mode, and a hidden menu of three items.
function switchPage(stored?: string) {
  const icons = CHOICE_IDS.map((id) => {
    const icon = new FakeElement({ 'data-theme-icon': id });
    icon.hidden = id !== 'system';
    return icon;
  });
  const trigger = new FakeElement({ 'data-theme-trigger': '', 'aria-expanded': 'false', 'aria-label': 'Theme: System' }, icons);
  const items = CHOICE_IDS.map((id) => new FakeElement({ 'data-theme-choice': id, 'aria-checked': String(id === 'system') }));
  const menu = new FakeElement({ 'data-theme-menu': '' }, items);
  menu.hidden = true;
  const control = new FakeElement({ 'data-theme-switch': '' }, [trigger, menu]);
  control.hidden = true;
  const elsewhere = new FakeElement();
  const body = new FakeElement({}, [control, elsewhere]);
  const storage = fakeStorage(stored ? { [KEY]: stored } : {});
  const p = page(storage, body);
  load(p, themeScript);
  load(p, switchScript);
  const checked = () => items.filter((i) => i.getAttribute('aria-checked') === 'true').map((i) => i.getAttribute('data-theme-choice'));
  const shownIcons = () => icons.filter((i) => !i.hidden).map((i) => i.getAttribute('data-theme-icon'));
  const focused = () => (p.document.activeElement as FakeElement | null)?.getAttribute('data-theme-choice') ?? (p.document.activeElement === trigger ? 'trigger' : null);
  const isOpen = () => !menu.hidden && trigger.getAttribute('aria-expanded') === 'true';
  const key = (k: string) => menu.fire('keydown', { key: k });
  return { p, control, trigger, menu, items, icons, elsewhere, storage, checked, shownIcons, focused, isOpen, key };
}

describe('public/scripts/theme-switch.js runs the footer theme menu', () => {
  it('shows the control only once its script runs', () => {
    expect(switchPage().control.hidden).toBe(false);
  });

  it.each([
    { stored: undefined, expected: 'system', label: 'Theme: System' },
    { stored: 'dark', expected: 'dark', label: 'Theme: Dark' },
    { stored: 'light', expected: 'light', label: 'Theme: Light' },
    { stored: 'nonsense', expected: 'system', label: 'Theme: System' },
  ])('names, draws and checks the mode in use (stored: $stored)', ({ stored, expected, label }) => {
    const s = switchPage(stored);
    expect(s.trigger.getAttribute('aria-label')).toBe(label);
    expect(s.shownIcons()).toEqual([expected]);
    expect(s.checked()).toEqual([expected]);
    expect(s.isOpen()).toBe(false);
  });

  it('opens on the chosen item, and a choice applies, stores, closes and returns focus', () => {
    const s = switchPage('light');
    s.trigger.click();
    expect(s.isOpen()).toBe(true);
    expect(s.focused()).toBe('light');
    s.items[2].click();
    expect(s.p.html.getAttribute('data-theme')).toBe('dark');
    expect(s.storage.data.get(KEY)).toBe('dark');
    expect(s.checked()).toEqual(['dark']);
    expect(s.shownIcons()).toEqual(['dark']);
    expect(s.trigger.getAttribute('aria-label')).toBe('Theme: Dark');
    expect(s.isOpen()).toBe(false);
    expect(s.focused()).toBe('trigger');
    s.trigger.click();
    s.items[0].click();
    expect(s.p.html.getAttribute('data-theme')).toBeNull();
    expect(s.storage.data.has(KEY)).toBe(false);
  });

  it.each(['ArrowDown', 'ArrowUp'])('%s on the button opens the menu on the chosen item', (k) => {
    const s = switchPage('dark');
    const event = s.trigger.fire('keydown', { key: k });
    expect(event.prevented).toBe(true);
    expect(s.isOpen()).toBe(true);
    expect(s.focused()).toBe('dark');
  });

  it('the arrows move round the items, Home and End jump', () => {
    const s = switchPage();
    s.trigger.click();
    expect(s.focused()).toBe('system');
    s.key('ArrowDown');
    expect(s.focused()).toBe('light');
    s.key('ArrowDown');
    s.key('ArrowDown');
    expect(s.focused()).toBe('system');
    s.key('ArrowUp');
    expect(s.focused()).toBe('dark');
    s.key('Home');
    expect(s.focused()).toBe('system');
    s.key('End');
    expect(s.focused()).toBe('dark');
  });

  it('Escape closes without choosing and returns focus to the button', () => {
    const s = switchPage();
    s.trigger.click();
    s.key('ArrowDown');
    s.key('Escape');
    expect(s.isOpen()).toBe(false);
    expect(s.focused()).toBe('trigger');
    expect(s.checked()).toEqual(['system']);
  });

  it('Tab closes the menu and lets focus move on', () => {
    const s = switchPage();
    s.trigger.click();
    const event = s.key('Tab');
    expect(s.isOpen()).toBe(false);
    expect(event.prevented).toBeFalsy();
  });

  it('a click outside closes it; a click inside does not', () => {
    const s = switchPage();
    s.trigger.click();
    s.menu.fire('click');
    expect(s.isOpen()).toBe(true);
    s.elsewhere.click();
    expect(s.isOpen()).toBe(false);
  });

  it('follows a choice made in another tab', () => {
    const s = switchPage();
    s.p.windowListeners.get('storage')?.({ key: KEY, newValue: 'light', preventDefault: () => {} });
    expect(s.p.html.getAttribute('data-theme')).toBe('light');
    expect(s.checked()).toEqual(['light']);
    expect(s.trigger.getAttribute('aria-label')).toBe('Theme: Light');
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

describe('ThemeSwitch.astro has its accessible names and states', () => {
  const trigger = /<button\b[^>]*data-theme-trigger[^>]*>/.exec(markup)?.[0] ?? '';
  const menuTag = /<div\b[^>]*role="menu"[^>]*>/.exec(markup)?.[0] ?? '';

  it('starts hidden, so no visitor without scripts sees a dead control', () => {
    expect(markup).toMatch(/^\s*<div\b[^>]*\bdata-theme-switch\b[^>]*\bhidden\b[^>]*>/);
    expect(menuTag).toMatch(/\bhidden\b/);
    expect(markup).toContain('<script src="/scripts/theme-switch.js" is:inline></script>');
  });

  it('is a menu button named for the mode in use', () => {
    expect(trigger).toMatch(/type="button"/);
    expect(trigger).toMatch(/aria-haspopup="menu"/);
    expect(trigger).toMatch(/aria-expanded="false"/);
    expect(trigger).toMatch(/aria-controls="theme-menu"/);
    expect(trigger).toMatch(/aria-label="Theme: System"/);
    expect(menuTag).toMatch(/id="theme-menu"/);
    expect(menuTag).toMatch(/aria-label="Theme"/);
  });

  it('offers System, Light and Dark as radio items, each with its icon', () => {
    const choices = Array.from(component.matchAll(/\{ id: '(\w+)', label: '(\w+)' \}/g), (m) => [m[1], m[2]]);
    expect(choices).toEqual([
      ['system', 'System'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ]);
    for (const id of ['system', 'light', 'dark']) expect(component).toMatch(new RegExp(`\\n  ${id}:\\s*'<`));
    expect(markup).toMatch(/role="menuitemradio"/);
    expect(markup).toMatch(/aria-checked=\{/);
    expect(markup).toMatch(/tabindex="-1"/);
    expect(markup).toMatch(/data-theme-icon=\{choice\.id\}/);
  });

  it('marks the chosen item with a check, not colour alone', () => {
    expect(markup).toMatch(/class="invisible[^"]*group-aria-checked\/item:visible[^"]*"[^>]*data-theme-check/);
  });

  // 21 Dec 2026 (CORE-3258): the site's glass menu with an edge, and its
  // rows; the trigger is the site's small quiet icon button, whose focus ring
  // is in globals.css (src/styles/controls.test.ts holds it).
  it('opens upward as the site menu, with an edge', () => {
    for (const cls of ['bottom-full', 'menu']) expect(menuTag, cls).toMatch(new RegExp(`(?<![\\w-])${cls}(?![\\w-])`));
    expect(markup).toMatch(/role="menuitemradio"[\s\S]*?class="[^"]*\bmenu-item\b/);
  });

  it('shows keyboard focus and stays visible in forced colours', () => {
    expect(trigger).toMatch(/class="[^"]*\bbtn btn-quiet\b/);
    expect(component).toMatch(/@media \(forced-colors: active\)[\s\S]*\.theme-trigger,\s*\.theme-menu\s*{\s*border-color: CanvasText[\s\S]*aria-checked='true'[\s\S]*Highlight[\s\S]*HighlightText/);
  });

  it.each([
    ['src/components/Footer.astro', "import ThemeSwitch from './ThemeSwitch.astro';"],
    ['src/pages/for/education.astro', "import ThemeSwitch from '@/components/ThemeSwitch.astro';"],
  ])('sits in the footer of %s', (file, line) => {
    const text = read(file);
    expect(text).toContain(line);
    const footer = text.slice(text.search(/<footer[\s>]/), text.indexOf('</footer>'));
    expect(footer).toContain('<ThemeSwitch />');
  });
});

built('every built page with a footer carries the theme control (needs npm run build)', () => {
  // Every page with a <footer>, the site footer or a page's own, offers the
  // control, so a footer added without it fails here by name.
  const withFooter = pages.filter((file) => /<footer[\s>]/i.test(readFileSync(join(output, file), 'utf-8')));

  it('finds the pages with a footer', () => {
    expect(withFooter.length).toBeGreaterThan(0);
    expect(withFooter).toContain('for/education/index.html');
  });

  it.each(withFooter)('%s', (file) => {
    const html = readFileSync(join(output, file), 'utf-8');
    const footer = html.slice(html.search(/<footer[\s>]/i), html.search(/<\/footer>/i));
    expect(footer, 'the control sits inside the footer, hidden until its script runs').toMatch(/<div class="[^"]*" data-theme-switch hidden[\s>]/);
    expect(footer).toMatch(/<button\b[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"[^>]*aria-label="Theme: System"/);
    expect(footer).toMatch(/<div\b[^>]*role="menu"[^>]*aria-label="Theme"[^>]*hidden/);
    for (const label of ['System', 'Light', 'Dark']) {
      expect(footer).toMatch(new RegExp(`role="menuitemradio" aria-checked="(true|false)"[^>]*data-theme-choice="${label.toLowerCase()}"[\\s\\S]*?<span[^>]*>${label}</span>`));
    }
  });
});

// Some partner logos are dark artwork drawn for a white ground, so in dark
// they sit on a light chip. The chip is dark-only, so light is unchanged.
describe('the education page keeps the partner logos readable in dark', () => {
  const source = read('src', 'pages', 'for', 'education.astro');
  const chip = /const LOGO_CHIP = '([^']*)';/.exec(source)?.[1] ?? '';
  // The partner data names each logo once: a partner's own, then the
  // organizations it works with.
  const logos = Array.from(source.matchAll(/src: '(\/partners\/[^']+)'/g), (m) => m[1]);

  it('gives the chip a light ground, in dark only', () => {
    const classes = chip.split(/\s+/).filter(Boolean);
    expect(classes).toContain('dark:bg-brand-light-gray');
    expect(classes.filter((cls) => !cls.startsWith('dark:'))).toEqual([]);
  });

  it('finds the partner logos in the page data', () => {
    expect(logos.length).toBeGreaterThan(0);
  });

  const builtPage = join(output, 'for', 'education', 'index.html');
  (existsSync(builtPage) || process.env.CI ? it.each(logos) : it.skip.each(logos))('%s sits on the chip in the built page (needs npm run build)', (logo) => {
    const html = readFileSync(builtPage, 'utf-8');
    const at = html.indexOf(`<img src="${logo}"`);
    expect(at, 'the logo is on the page').toBeGreaterThan(-1);
    const link = html.slice(html.lastIndexOf('<a ', at), at);
    for (const cls of chip.split(/\s+/)) expect(link, cls).toContain(cls);
  });
});
