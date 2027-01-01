import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from '../lib/html-text';

// The demo windows (CORE-3356): the code editor, the terminal and the API
// request window. On every page they are light in Light and dark in Dark, from
// one set of tokens (--win-* and --syntax-* in globals.css), at one text size,
// with gray dots. These guards keep them one set:
// - every colour that sets text in a window reads at 4.5:1 or more on each
//   ground it sits on, in both themes, and every line at 3:1;
// - the sizes are set once, in .win-code and .win-bar, and no window sets its own;
// - no window takes the fixed band colours, which stay dark in Light.

const root = join(import.meta.dirname, '..', '..');
const src = join(root, 'src');
const css = readFileSync(join(src, 'styles', 'globals.css'), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');

const declarationsAt = (at: number) =>
  new Map(
    css
      .slice(css.indexOf('{', at) + 1, css.indexOf('}', at))
      .split(';')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('--'))
      .map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()] as [string, string]),
  );
const light = declarationsAt(css.lastIndexOf(':root {', css.indexOf('color-scheme: light')));
const dark = declarationsAt(css.indexOf(":root[data-theme='dark'] {"));
const brand = declarationsAt(css.indexOf(':root {'));

type Rgb = [number, number, number];
const rgb = (tokens: Map<string, string>, name: string): Rgb => {
  const value = tokens.get(`--${name}`) ?? brand.get(`--${name}`);
  if (!value) throw new Error(`--${name} not found in globals.css`);
  return value.split(' ').map(Number) as Rgb;
};
const over = (top: Rgb, alpha: number, ground: Rgb) => top.map((c, i) => c * alpha + ground[i]! * (1 - alpha)) as Rgb;
function contrast(a: Rgb, b: Rgb): number {
  const luminance = (colour: Rgb) => {
    const [r, g, bl] = colour.map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const THEMES = [
  ['Light', light],
  ['Dark', dark],
] as const;
// Every ground code or output sits on: the editor, the terminal and a code
// box, and a request's reply.
const GROUNDS = ['win', 'win-deep', 'win-panel'];
const CODE = [...light.keys()].filter((name) => name.startsWith('--syntax-') && !name.endsWith('-lit')).map((name) => name.slice(2));

describe.each(THEMES)('the demo windows in %s', (theme, tokens) => {
  it('are the theme\'s own ground: light in Light, dark in Dark', () => {
    for (const ground of [...GROUNDS, 'win-bar', 'win-chip']) {
      const [r] = rgb(tokens, ground);
      if (theme === 'Light') expect(r, ground).toBeGreaterThan(220);
      else expect(r, ground).toBeLessThan(60);
    }
  });

  it('read every code colour at 4.5:1 or more on every ground', () => {
    expect(CODE.length).toBeGreaterThan(6);
    for (const colour of [...CODE, 'win-ink', 'win-code', 'win-muted', 'win-error'])
      for (const ground of GROUNDS) expect(contrast(rgb(tokens, colour), rgb(tokens, ground)), `--${colour} on --${ground}`).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['the file name', 'win-muted', 'win-bar'],
    ["the request's address", 'win-ink', 'win-bar'],
    ["the request's method", 'win-accent', 'win-bar'],
    ['a language tag', 'win-ink', 'win-chip'],
    ['a status that worked', 'win-ok', 'win-chip'],
    ["a package's own name", 'win-accent', 'win-chip'],
    ['a command', 'win-cmd', 'win-deep'],
    ['the same answer', 'win-ok', 'win-deep'],
    ['a guard finding', 'win-find-ink', 'win-find'],
  ])('read %s at 4.5:1 or more', (_, colour, ground) => {
    expect(contrast(rgb(tokens, colour), rgb(tokens, ground))).toBeGreaterThanOrEqual(4.5);
  });

  // What is not text needs 3:1: the focus outline, and the line /features draws
  // round the words of the feature in view.
  it.each(['focus-deep', 'edge-community', 'edge-pro', 'edge-team'])('draw the --%s line at 3:1 or more', (line) => {
    for (const ground of [...GROUNDS, 'win-bar']) expect(contrast(rgb(tokens, line), rgb(tokens, ground)), `on --${ground}`).toBeGreaterThanOrEqual(3);
  });

  it('draws gray dots', () => {
    const [r, g, b] = rgb(tokens, 'win-dot');
    expect([g, b]).toEqual([r, r]);
  });
});

// A yellow band needs no 3:1 step on a light ground: its colour sets it apart.
// In the dark terminal the band was 1.27:1 and did not show.
it('sets a guard finding off from the dark terminal', () => {
  expect(contrast(rgb(dark, 'win-find'), rgb(dark, 'win-deep'))).toBeGreaterThanOrEqual(2.5);
});

// On /features a plan tints the words it localizes, so their ground is the
// tint. Dark keeps the tints and code colours it had.
it.each([
  ['community', 'brand-coral'],
  ['pro', 'brand-cyan'],
  ['team', 'brand-yellow'],
])('reads code on the %s tint at 4.5:1 or more in Light', (plan, colour) => {
  const tint = Number(light.get(`--tint-${plan}`));
  expect(tint).toBeGreaterThan(0);
  const ground = over(rgb(light, colour), tint, rgb(light, 'win'));
  for (const name of ['syntax-keyword', 'syntax-fn', 'syntax-string-lit', 'syntax-brace-lit', 'syntax-param-lit', 'win-muted', 'win-code'])
    expect(contrast(rgb(light, name), ground), `--${name}`).toBeGreaterThanOrEqual(4.5);
});

describe('one size for every window', () => {
  const rule = (selector: string, from = 0) => css.slice(css.indexOf('{', css.indexOf(`${selector} {`, from)) + 1, css.indexOf('}', css.indexOf(`${selector} {`, from)));

  it('is 14px code on a 22px line, 13px on 21px below 1280px, under a 40px bar', () => {
    const narrow = css.indexOf('.win-code {');
    expect(narrow).toBeGreaterThan(-1);
    expect(rule('.win-code').replace(/\s+/g, ' ').trim()).toBe('font-size: 13px; line-height: 21px;');
    const wide = css.indexOf('.win-code {', narrow + 1);
    expect(css.slice(narrow, wide)).toMatch(/@media \(min-width: 1280px\) \{\s*$/);
    expect(rule('.win-code', wide).replace(/\s+/g, ' ').trim()).toBe('font-size: 14px; line-height: 22px;');
    expect(rule('.win-bar')).toMatch(/min-height: 40px;/);
  });
});

// ---------------------------------------------------------------- templates

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return entry.name.endsWith('.astro') ? [path] : [];
  });
const templates = new Map(
  walk(src).map((path) => [
    relative(root, path),
    stripHtmlComments(readFileSync(path, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '')).replace(/(^|\s)\/\/.*$/gm, '$1'),
  ]),
);
// A window's frame is drawn where its ground is named.
const windows = [...templates].filter(([, text]) => /\bbg-win(?:-deep)?(?![\w-])/.test(text));
// Quoted strings, so a class list and a list built in code both count.
const strings = (text: string) => [...text.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((match) => match[2]!);
const has = (list: string, name: string) => list.split(/\s+/).includes(name);

describe('the templates that draw a demo window', () => {
  it('are found', () => {
    expect(windows.map(([file]) => file).sort()).toEqual([
      'src/components/CodeEditor.astro',
      'src/components/EducationEditor.astro',
      'src/components/LanguagePackWindow.astro',
      'src/components/PlanSteps.astro',
      'src/components/Products.astro',
      'src/components/features/CodeWindow.astro',
      'src/components/features/PlanWindow.astro',
      'src/components/product/ExampleWindow.astro',
      'src/components/product/FileWindow.astro',
      'src/components/product/ProgramView.astro',
      'src/components/product/RequestWindow.astro',
      'src/components/product/TerminalReplay.astro',
    ]);
  });

  it.each(windows)('%s: takes the shared title bar, and nothing in it sets its own height', (_, text) => {
    const bars = strings(text).filter((list) => has(list, 'win-bar'));
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars) expect(bar).not.toMatch(/(^|[\s:])(?:h-|min-h-|p-|py-|pt-|pb-)/);
  });

  // The education page also has charcoal bands of its own; a window there is
  // held by its frame.
  it.each(windows)('%s: takes no band colour, which would stay dark in Light', (file, text) => {
    const lists = strings(text).filter((list) => file !== 'src/pages/for/education.astro' || /\bwin-/.test(list));
    expect(lists.filter((list) => /(?:^|[\s:])(?:on-band|[a-z]+-band(?:-[a-z-]+)?)(?:\/\d+)?(?=\s|$)/.test(list))).toEqual([]);
  });

  it.each(windows)('%s: draws no focus outline in a brand colour, which is the same on a light and a dark ground', (_, text) => {
    expect(strings(text).filter((list) => /(?:^|[\s:])(?:outline|ring)-brand-/.test(list))).toEqual([]);
  });

  it('take the line round a word on /features from the theme', () => {
    const styles = templates.get('src/components/features/FeaturesStyles.astro')!;
    expect(styles).toMatch(/\[data-hl-on\] \.ft-tok\.is-hl \{\s*outline: 2px solid rgb\(var\(--ft-edge\)\)/);
    for (const plan of ['community', 'pro', 'team']) expect(styles).toContain(`--ft-edge: var(--edge-${plan});`);
  });

  // What a person types and what the program prints must not look alike.
  it('draw every command, its $ included, as a command, and nothing else so', () => {
    const lines = [...templates].flatMap(([file, text]) => text.split('\n').map((line) => ({ file, line })));
    const prompts = lines.filter(({ line }) => line.includes('>$ </span>'));
    expect(new Set(prompts.map(({ file }) => file)).size).toBe(7);
    for (const { file, line } of prompts) {
      expect(line, file).toMatch(/\bwin-cmd\b/);
      expect(line.slice(0, line.indexOf('>$ </span>')), `${file}: the $ takes the command's colour`).not.toMatch(/<span class="[^"]*\btext-win-[^"]*"[^>]*$/);
    }
    // `.win-cmd` with its dot is a CSS selector, not a use of the class.
    expect(lines.filter(({ line }) => /(?<!\.)\bwin-cmd\b/.test(line) && !line.includes('>$ </span>'))).toEqual([]);
    expect(css).toMatch(/\.win-cmd \{\s*font-weight: 700;\s*color: rgb\(var\(--win-cmd\)\);/);
  });

  it('draw the three dots from one component', () => {
    const drawn = [...templates].filter(([, text]) => /\bh-3 w-3 rounded-full\b|\bw-3 h-3 rounded-full\b|\bh-\[11px\] w-\[11px\]/.test(text)).map(([file]) => file);
    expect(drawn).toEqual(['src/components/WindowDots.astro']);
    const dots = strings(templates.get('src/components/WindowDots.astro')!).filter((list) => list.includes('rounded-full'));
    expect(dots).toHaveLength(3);
    for (const dot of dots) expect(has(dot, 'bg-win-dot')).toBe(true);
  });

  it.each([...templates].filter(([, text]) => /\bwin-code\b/.test(text)))('%s: sets no size of its own on the code', (_, text) => {
    const bodies = strings(text).filter((list) => has(list, 'win-code'));
    for (const body of bodies) expect(body).not.toMatch(/(?:^|[\s:])(?:text-(?:xs|sm|base|lg|xl|\[[\d.]+(?:px|rem|em)\])|leading-)/);
  });

  // A template's own stylesheet can size window code too, which the class lists above do not show.
  // Each place that does is named here, with the size it sets: the home page's window, which narrows
  // with its box, the education page's, by the same rule, and the small windows of the home page's
  // products section.
  it('size window code in a stylesheet of their own only where named', () => {
    const sized = [...templates].flatMap(([file, text]) =>
      [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].flatMap(([, sheet]) =>
        [...sheet!.matchAll(/([^{}]*\bwin-code\b[^{}]*)\{([^{}]*)\}/g)]
          .filter(([, , body]) => /font-size|line-height/.test(body!))
          .map(([, selector, body]) => `${file}: ${selector!.trim()} { ${body!.replace(/\s+/g, ' ').trim()} }`),
      ),
    );
    expect(sized).toEqual([
      'src/components/CodeEditor.astro: .editor .win-code { font-size: max(11px, calc((100cqi - 24px) / 21)); }',
      'src/components/EducationEditor.astro: .editor .win-code { font-size: max(11px, calc((100cqi - 24px) / 21)); }',
      'src/components/Products.astro: .pd-code.win-code { font-size: 13px; line-height: 21px; }',
      'src/components/Products.astro: .pd-code.win-code { font-size: 12px; line-height: 20px; }',
      'src/components/Products.astro: .pd-code.win-code { font-size: 11px; line-height: 19px; }',
    ]);
    expect(templates.get('src/components/Products.astro')).toMatch(/@media \(max-width: 374px\) \{\s*\.pd-code\.win-code \{\s*font-size: 11px;/);
    expect(templates.get('src/components/Products.astro')).toMatch(/@media \(max-width: 639px\) \{\s*\.pd-code\.win-code \{\s*font-size: 12px;/);
  });
});
