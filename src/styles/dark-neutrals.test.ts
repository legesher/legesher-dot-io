import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// Dark is neutral. Every dark surface, edge and shadow is a plain grey from
// the page's own steps or a brand colour; none is navy or a blue-tinted grey.
// These guards read the dark tokens from globals.css as they stand, so a new
// token is checked the day it is added:
// - no dark token is blue-tinted, the two code colours excepted;
// - a dark grey is a plain grey, with no tint of any hue;
// - a window's shadow and the wash it stands on are themed, so Light keeps the
//   navy shadow and the pale wash while Dark takes black, a deeper cyan and a
//   deep coral that is still the brand coral's hue;
// - in dark a window reads against that wash, by its face and by its edge.

const root = join(import.meta.dirname, '..', '..');
const src = join(root, 'src');
const css = readFileSync(join(src, 'styles', 'globals.css'), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');

type Rgb = [number, number, number];

// The colour tokens of the block that opens at `at`: name to its three channels.
function triplets(at: number): Map<string, Rgb> {
  if (at < 0) throw new Error('block not found in globals.css');
  const open = css.indexOf('{', at);
  const found = css.slice(open + 1, css.indexOf('}', open)).matchAll(/(--[\w-]+):\s*(\d+) (\d+) (\d+)\s*(?=;)/g);
  return new Map(Array.from(found, (m) => [m[1]!, [Number(m[2]), Number(m[3]), Number(m[4])] as Rgb]));
}

const brand = triplets(css.indexOf(':root {'));
const light = triplets(css.lastIndexOf(':root {', css.indexOf('color-scheme: light')));
const DARK_BLOCKS = [
  ['device dark', triplets(css.indexOf(":root:not([data-theme='light']) {"))],
  ['pinned Dark', triplets(css.indexOf(":root[data-theme='dark'] {"))],
] as const;
const dark = DARK_BLOCKS[1][1];

const spread = (c: Rgb) => Math.max(...c) - Math.min(...c);
function hue([r, g, b]: Rgb): number {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
// Blue, from the cool greys through navy to violet. The brand cyans sit at
// 193 to 197 and the deeper cyan steps at 195, outside it.
const blueTinted = (c: Rgb) => spread(c) >= 2 && hue(c) >= 200 && hue(c) <= 275;
// A grey: channels within 16 of each other. Coloured tokens spread far wider.
const GREY_SPREAD = 16;

// Code keeps its colours: a function name is blue and a keyword violet in
// every editor theme, and both are text, never a surface.
const CODE_COLOURS = new Set(['--syntax-fn', '--syntax-keyword']);

const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}
const over = (top: Rgb, alpha: number, ground: Rgb) => top.map((c, i) => c * alpha + ground[i]! * (1 - alpha)) as Rgb;
const token = (tokens: Map<string, Rgb>, name: string): Rgb => {
  const value = tokens.get(name);
  if (!value) throw new Error(`${name} is not a colour token here`);
  return value;
};

describe.each(DARK_BLOCKS)('the %s tokens', (_, tokens) => {
  it('are read from globals.css', () => {
    expect(tokens.size).toBeGreaterThan(80);
    for (const name of CODE_COLOURS) expect(tokens.has(name), name).toBe(true);
  });

  it.each([...tokens.keys()].filter((name) => !CODE_COLOURS.has(name)))('%s is not navy or a blue-tinted grey', (name) => {
    const value = token(tokens, name);
    expect(blueTinted(value), `${name}: ${value.join(' ')} has hue ${Math.round(hue(value))}`).toBe(false);
  });

  it.each([...tokens].filter(([, value]) => spread(value) < GREY_SPREAD).map(([name]) => name))('%s, a grey, is a plain grey', (name) => {
    const value = token(tokens, name);
    expect(spread(value), `${name}: ${value.join(' ')}`).toBe(0);
  });
});

describe('the shadow under a window and the wash it stands on', () => {
  it('keep Light as it was: the navy shadow and the pale cyan and coral washes', () => {
    expect(token(light, '--win-shade')).toEqual(token(brand, '--shade-navy'));
    expect(token(light, '--win-ground')).toEqual(token(light, '--wash-cyan'));
    expect(token(light, '--win-ground-end')).toEqual(token(light, '--wash-coral'));
  });

  it('are black, a deeper step of the cyan wash and the deep coral in Dark', () => {
    expect(token(dark, '--win-shade')).toEqual(token(brand, '--shade'));
    expect(token(dark, '--win-ground')).toEqual(token(dark, '--wash-cyan-edge'));
    expect(token(dark, '--win-ground-end')).toEqual(token(light, '--tone-coral-deep'));
  });

  // The corner of the wash is coral in both themes: within 3 degrees of the
  // brand coral's hue, as the brand's light and background corals are, so not
  // pink and not orange.
  it.each([
    ['Light', light],
    ['Dark', dark],
  ] as const)('keep the far corner of the wash a brand coral in %s', (_, tokens) => {
    const corner = token(tokens, '--win-ground-end');
    expect(Math.abs(hue(corner) - hue(token(brand, '--brand-coral')))).toBeLessThanOrEqual(3);
  });

  it('draw the coral corner brighter than the flat coral wash in Dark, and leave a window readable on it', () => {
    const page = token(dark, '--bg');
    const corner = over(token(dark, '--win-ground-end'), 0.35, page);
    expect(luminance(corner)).toBeGreaterThan(2 * luminance(over(token(dark, '--wash-coral'), 0.35, page)));
    expect(contrast(token(dark, '--win'), corner)).toBeGreaterThanOrEqual(1.2);
    expect(contrast(token(dark, '--win-deep'), corner)).toBeGreaterThanOrEqual(1.2);
  });

  // The wash is drawn at 0.6 over the page. A window's face and its edge
  // each have to differ from it, or the window is lost in it.
  it.each(['--win', '--win-deep'])('lets a %s window read against the wash in Dark', (face) => {
    const wash = over(token(dark, '--win-ground'), 0.6, token(dark, '--bg'));
    expect(contrast(token(dark, face), wash)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(token(dark, '--win-edge'), token(dark, face))).toBeGreaterThanOrEqual(1.8);
  });
});

// ---------------------------------------------------------------- templates

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return /\.(astro|tsx|mdx|css)$/.test(entry.name) ? [path] : [];
  });

const templates = new Map(
  walk(src)
    .filter((path) => relative(src, path) !== join('styles', 'globals.css'))
    .map((path) => [relative(root, path), readFileSync(path, 'utf-8')] as const),
);
// The wash behind a window: the gradient from the top right corner.
const GROUND = /radial-gradient\(ellipse_at_top_right,[^\s"'`\]]*\)/g;
const grounds = [...templates].flatMap(([file, text]) => Array.from(text.matchAll(GROUND), (match) => [file, match[0]] as const));
const shadows = [...templates].filter(([, text]) => /shadow-\[[^\]]*--win-shade/.test(text)).map(([file]) => file);

describe('the templates', () => {
  it('are found: four washes and six windows with a shadow, or more', () => {
    expect(templates.size).toBeGreaterThan(40);
    expect(grounds.length).toBeGreaterThanOrEqual(4);
    expect(shadows.length).toBeGreaterThanOrEqual(6);
  });

  it.each([...templates.keys()])('%s: takes no navy shade, which would stay navy in Dark', (file) => {
    expect(templates.get(file)).not.toMatch(/--shade-navy\b/);
  });

  it.each(grounds)('%s: the wash behind its window takes the themed middle and corner', (_, gradient) => {
    expect(gradient).toContain('rgb(var(--win-ground)/0.6)_45%');
    expect(gradient).toContain('rgb(var(--win-ground-end)/0.35)');
    expect(gradient).not.toMatch(/--wash-(?:cyan|coral)\b/);
  });
});
