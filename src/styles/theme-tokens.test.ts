import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from '../lib/html-text';

// The interface theme. Every colour on the site is a token in
// globals.css; Light is what the site has always shown, and Dark flips the
// same names. These guards keep it one system:
// - the two dark blocks (device dark, and a pinned Dark) say the same thing;
// - the brand, band and syntax colours, which are the same in both themes,
//   are never redefined for dark;
// - no template names a Tailwind palette colour, a hex value or an rgb()/hsl()
//   literal, so nothing can stay light-only by accident. The code windows and
//   charcoal bands that are dark in both themes use the fixed band tokens.

const root = join(import.meta.dirname, '..', '..');
const src = join(root, 'src');
const css = readFileSync(join(src, 'styles', 'globals.css'), 'utf-8');

const stripCssComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const code = stripCssComments(css);

// The declarations inside the first block that opens with `selector {`, in order.
function block(source: string, selector: string): string[] {
  const at = source.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`${selector} not found in globals.css`);
  const open = source.indexOf('{', at);
  const close = source.indexOf('}', open);
  return source
    .slice(open + 1, close)
    .split(';')
    .map((line) => line.trim())
    .filter(Boolean);
}

const names = (declarations: string[]) => declarations.map((d) => d.split(':')[0].trim());

const DEVICE_DARK = ":root:not([data-theme='light'])";
const PINNED_DARK = ":root[data-theme='dark']";
const deviceDark = block(code, DEVICE_DARK);
const pinnedDark = block(code, PINNED_DARK);
// The light tokens are the :root block that sets color-scheme: light.
const lightStart = code.indexOf('color-scheme: light');
const light = block(code.slice(code.lastIndexOf(':root', lightStart)), ':root');
const fixed = block(code, ':root');

describe('globals.css: the dark tokens', () => {
  it('applies dark under the device setting unless Light is pinned', () => {
    const media = code.slice(0, code.indexOf(DEVICE_DARK));
    expect(media.slice(media.lastIndexOf('@media'))).toMatch(/@media screen and \(prefers-color-scheme: dark\)\s*{\s*$/);
  });

  it('applies a pinned Dark whatever the device says', () => {
    const before = code.slice(0, code.indexOf(PINNED_DARK));
    const media = before.slice(before.lastIndexOf('@media'));
    expect(media).not.toMatch(/prefers-color-scheme/);
  });

  it('says the same thing in both dark blocks', () => {
    expect(deviceDark.length).toBeGreaterThan(10);
    expect(pinnedDark).toEqual(deviceDark);
  });

  it('sets color-scheme on :root in each theme', () => {
    expect(light).toContain('color-scheme: light');
    expect(deviceDark).toContain('color-scheme: dark');
  });

  it('flips only names the light theme defines', () => {
    const lightNames = new Set(names(light));
    expect(names(deviceDark).filter((name) => !lightNames.has(name))).toEqual([]);
  });

  it('gives every light token a dark value', () => {
    const darkNames = new Set(names(deviceDark));
    expect(names(light).filter((name) => !darkNames.has(name))).toEqual([]);
  });

  // The pricing page's speech-bubble band is charcoal in light and, in dark,
  // the page itself: no band.
  it('makes the pricing lead band the page background in dark, and keeps it charcoal in light', () => {
    const value = (declarations: string[], name: string) =>
      declarations.find((d) => d.startsWith(`${name}:`))?.split(':')[1].trim();
    expect(value(deviceDark, '--lead-band')).toBeDefined();
    expect(value(deviceDark, '--lead-band')).toBe(value(deviceDark, '--bg'));
    expect(value(light, '--lead-band')).toBe('61 61 61');
  });

  it('never redefines the brand, band or syntax colours', () => {
    const constant = names(fixed).filter((name) => name.startsWith('--'));
    expect(constant.length).toBeGreaterThan(10);
    expect(names(deviceDark).filter((name) => constant.includes(name))).toEqual([]);
    expect(names(light).filter((name) => constant.includes(name))).toEqual([]);
  });

  it('keeps no second dark system (no .dark class)', () => {
    for (const file of templates()) {
      expect(stripCssComments(readFileSync(join(root, file), 'utf-8')), file).not.toMatch(/(^|[\s,}])\.dark\b/m);
    }
  });
});

// ---------------------------------------------------------------- templates

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return /\.(astro|tsx|mdx|css)$/.test(entry.name) ? [path] : [];
  });
}

function templates(): string[] {
  return walk(src).map((path) => relative(root, path)).sort();
}

const PALETTE =
  '(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950))';
const UTILITY =
  '(?:text|bg|border(?:-[xytrbl])?|ring(?:-offset)?|from|via|to|fill|stroke|decoration|outline|divide|placeholder|caret|accent|shadow)';
// A utility, not a CSS selector (".bg-white") or part of a longer word.
const RAW_UTILITY = new RegExp(`(?<![\\w.-])!?-?${UTILITY}-${PALETTE}(?:/\\d+)?(?![\\w-])`, 'g');
// A hex colour, also inside an arbitrary value ("0_0_2px_#e0e0e0"); "&#123;"
// is an HTML entity and "#features" is a fragment.
const HEX = /(?<![&a-zA-Z0-9])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
// rgb()/hsl() with literal numbers; rgb(var(--token) / 0.4) is a token.
const COLOUR_FUNCTION = /(?<![a-zA-Z])(?:rgba?|hsla?)\((?!\s*var\()/g;
const THEME_COLOUR = /theme\(\s*['"]colors\./g;

function strip(text: string): string {
  return stripHtmlComments(stripCssComments(text)).replace(/(^|\s)\/\/.*$/gm, '$1');
}

function rawColours(file: string): string[] {
  const text = strip(readFileSync(join(root, file), 'utf-8'));
  return [RAW_UTILITY, HEX, COLOUR_FUNCTION, THEME_COLOUR].flatMap((pattern) =>
    Array.from(text.matchAll(pattern), (match) => match[0]),
  );
}

// Artwork keeps its own colours: the Founding Member patch is a drawn badge
// with a white centre, the same in both themes.
const ARTWORK = new Set(['src/components/FoundingPatch.astro']);

// Known exceptions, each a named ledger. The site header is left out of this
// change so it does not collide with header work in flight; its bg-white is
// themed from globals.css (#main-header.bg-white) until it moves onto the
// tokens, and then this entry fails and comes out.
const LEDGER: Record<string, string> = {
  'src/components/Header.astro': 'CORE-3067: the header still names bg-white; globals.css themes it',
};

describe('no template names a raw colour', () => {
  const files = templates();

  it('finds the templates', () => {
    expect(files.length).toBeGreaterThan(20);
    for (const file of [...ARTWORK, ...Object.keys(LEDGER)]) expect(files).toContain(file);
  });

  it.each(files.filter((file) => !ARTWORK.has(file) && !(file in LEDGER)))('%s', (file) => {
    expect(rawColours(file)).toEqual([]);
  });

  it.fails.each(Object.entries(LEDGER))('%s (ledger: %s)', (file) => {
    expect(rawColours(file)).toEqual([]);
  });

  it.each([...ARTWORK])('%s is artwork: no palette utilities, its colours are its own', (file) => {
    const text = strip(readFileSync(join(root, file), 'utf-8'));
    expect(Array.from(text.matchAll(RAW_UTILITY), (m) => m[0])).toEqual([]);
  });

  it('every token a template or the stylesheet names is defined', () => {
    const defined = new Set([...names(fixed), ...names(light)].filter((name) => name.startsWith('--')));
    const config = readFileSync(join(root, 'tailwind.config.ts'), 'utf-8');
    const used = new Set<string>();
    for (const text of [...files.map((file) => readFileSync(join(root, file), 'utf-8')), config]) {
      for (const match of text.matchAll(/var\(--([a-z][\w-]*)/g)) used.add(`--${match[1]}`);
      for (const match of text.matchAll(/tok\('([a-z][\w-]*)'\)/g)) used.add(`--${match[1]}`);
    }
    const missing = [...used].filter(
      // --ps-mark is the plan steps' own: the colour of the plan being shown, set from the brand tokens.
      // --fp-plan is the feature pages' own: the colour of a plan, set from the same brand tokens,
      // and --fp-tint how strong that colour's tint is on a code window (a number, not a colour).
      (name) => !defined.has(name) && !name.startsWith('--tw-') && !name.startsWith('--radix-') && name !== '--drop' && name !== '--name' && name !== '--ps-mark' && name !== '--fp-plan' && name !== '--fp-tint',
    );
    expect(missing).toEqual([]);
  });
});
