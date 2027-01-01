import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from '../lib/html-text';

// The site's controls (CORE-3258): buttons, fields, the select, menus, chips
// and the segmented control. Two rules are held here, in the stylesheet and on
// every built page:
// - corners: every control has 8px corners (--radius) and a piece inside one
//   (a menu row, a segment, a floating label) 4px. Never square, never a pill.
// - colour: the main action is the brand cyan with dark text, in both themes
//   and on the dark bands. Coral is for Delete, and for the header's Get
//   Started (CORE-3273), with the dark action text.
// The rest of the look (glass, the top light, lift and sink, the focus edge
// and ring, the fallbacks) is held to the stylesheet as written.

const root = join(import.meta.dirname, '..', '..');
const css = readFileSync(join(root, 'src', 'styles', 'globals.css'), 'utf-8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

// ------------------------------------------------------------------ the CSS

// Every innermost rule: its selectors (split at top-level commas) and its
// declarations as a name-to-value map.
interface Rule {
  selectors: string[];
  declarations: Map<string, string>;
  /** The utilities its @apply lines pull in. */
  applied: string[];
}

function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (c === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

const rules: Rule[] = Array.from(code.matchAll(/([^{}]+)\{([^{}]*)\}/g), (match) => ({
  selectors: splitTop(match[1].replace(/\s+/g, ' '), ','),
  declarations: new Map(
    splitTop(match[2], ';')
      .filter((d) => d.includes(':') && !d.startsWith('@'))
      .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()] as [string, string]),
  ),
  applied: splitTop(match[2], ';')
    .filter((d) => d.startsWith('@apply'))
    .flatMap((d) => d.slice('@apply'.length).trim().split(/\s+/)),
}));

// The declarations of every rule whose selector list is exactly `selector`,
// in source order, so a later rule's value wins as it would in the cascade.
function rule(selector: string): Map<string, string> {
  const found = rules.filter((r) => r.selectors.length === 1 && r.selectors[0] === selector);
  if (found.length === 0) throw new Error(`no rule for ${selector} in globals.css`);
  return new Map(found.flatMap((r) => [...r.declarations]));
}

// A token block's declarations, from the block that opens at `at`.
function declarationsAt(at: number): Map<string, string> {
  const body = code.slice(code.indexOf('{', at) + 1, code.indexOf('}', at));
  return new Map(
    body
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()] as [string, string]),
  );
}
// The first block that opens with `selector {`.
function block(selector: string): Map<string, string> {
  const at = code.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`${selector} not found in globals.css`);
  return declarationsAt(at);
}

// The brand and control constants are the first :root block; the light
// tokens are the :root block that sets color-scheme: light.
const fixed = block(':root');
const lightBlock = declarationsAt(code.lastIndexOf(':root {', code.indexOf('color-scheme: light')));
const deviceDark = block(":root:not([data-theme='light'])");
const pinnedDark = block(":root[data-theme='dark']");
const onBand = block('.on-band');
const THEMES = { light: lightBlock, 'device dark': deviceDark, 'pinned dark': pinnedDark, 'on a band': onBand } as const;

// WCAG contrast between two "r g b" token values.
function contrast(a: string, b: string): number {
  const luminance = (rgb: string) => {
    const [r, g, bl] = rgb.split(' ').map((c) => {
      const s = Number(c) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// Each control's own class, and the corner it must keep.
const OUTER = ['btn', 'field-input', 'select', 'menu', 'seg', 'chip'];
const INNER = ['menu-item', 'seg-option', 'field-label'];
const CONTROL_CLASSES = [...OUTER, ...INNER];

// A selector names a control class when it carries it as a whole class. For
// .btn that includes its variants (.btn-main, .btn-secondary, .btn-sm and the
// rest), which are only ever used beside it.
const BTN_VARIANT = /\.btn-(?:main|secondary|danger|signup|outline|quiet|link|sm|icon)(?![\w-])/;
const names = (selector: string, cls: string) =>
  new RegExp(`\\.${cls}(?![\\w-])`).test(selector) || (cls === 'btn' && BTN_VARIANT.test(selector));

describe('globals.css: control corners', () => {
  it('sets the corner tokens: 8px for a control, 4px for a piece inside one', () => {
    expect(fixed.get('--radius')).toBe('0.5rem');
    expect(fixed.get('--radius-inner')).toBe('4px');
  });

  it.each(OUTER)('.%s has 8px corners (--radius)', (cls) => {
    expect(rule(`.${cls}`).get('border-radius')).toBe('var(--radius)');
  });

  it.each(INNER)('.%s has 4px corners (--radius-inner)', (cls) => {
    expect(rule(`.${cls}`).get('border-radius')).toBe('var(--radius-inner)');
  });

  // No other rule that names a control may give it another corner: a
  // 9999px, 50% or 0 anywhere would bring back the pill or the square.
  it.each(CONTROL_CLASSES)('no rule gives .%s any other corner', (cls) => {
    const expected = OUTER.includes(cls) ? 'var(--radius)' : 'var(--radius-inner)';
    const corners = rules
      .filter((r) => r.selectors.some((s) => names(s, cls)))
      .flatMap((r) => [...r.declarations].filter(([name]) => /^border(?:-[a-z]+)*-radius$/.test(name)).map(([name, value]) => `${r.selectors.join(', ')} { ${name}: ${value} }`))
      .filter((d) => !d.endsWith(`border-radius: ${expected} }`));
    expect(corners).toEqual([]);
  });

  // An @apply line is how the old square buttons were made
  // (`@apply ... !rounded-none`), so no rule that names a control may pull
  // in a corner utility of any size or variant.
  it.each(CONTROL_CLASSES)('no @apply gives .%s a corner utility', (cls) => {
    const applied = rules
      .filter((r) => r.selectors.some((s) => names(s, cls)))
      .flatMap((r) => r.applied.filter((u) => /(?:^|:)!?rounded(?:-|$)/.test(u)).map((u) => `${r.selectors.join(', ')} { @apply ${u} }`));
    expect(applied).toEqual([]);
  });

  it('reads the @apply lines, so the check above is not vacuous', () => {
    expect(rules.some((r) => r.applied.includes('bg-win-bar'))).toBe(true);
  });
});

describe('globals.css: the main action is the brand cyan', () => {
  const brandCyan = fixed.get('--brand-cyan');
  const brandLightCyan = fixed.get('--brand-light-cyan');

  it('knows the brand cyan', () => {
    expect(brandCyan).toBe('108 197 224');
    expect(brandLightCyan).toBe('144 215 235');
  });

  it.each(Object.entries(THEMES))('--primary is the brand cyan with dark text (%s)', (theme, tokens) => {
    expect(tokens.get('--primary'), theme).toBe(brandCyan);
    const hover = theme === 'light' ? brandCyan : brandLightCyan;
    expect(tokens.get('--primary-hover'), theme).toBe(hover);
    expect(tokens.get('--primary-active'), theme).toBe('74 174 208');
    // Dark text: every channel under 32.
    const ink = (tokens.get('--primary-foreground') ?? '').split(' ').map(Number);
    expect(ink, theme).toHaveLength(3);
    for (const channel of ink) expect(channel, theme).toBeLessThan(32);
  });

  it('paints the main button, and the chosen segment, from --primary', () => {
    expect(rule('.btn-main').get('background-color')).toBe('rgb(var(--primary))');
    expect(rule('.btn-main').get('color')).toBe('rgb(var(--primary-foreground))');
    expect(rule(".btn-main:not(:disabled, [aria-disabled='true']):hover").get('background-color')).toBe('rgb(var(--primary-hover))');
    expect(rule(".btn-main:not(:disabled, [aria-disabled='true']):active").get('background-color')).toBe('rgb(var(--primary-active))');
    expect(rule(".seg-option[aria-pressed='true']").get('background-color')).toBe('rgb(var(--primary))');
  });

  // Coral is for Delete and alerts, and since 22 Dec 2026 (CORE-3273) for the
  // header's Get Started, .btn-signup: no rule that styles any other control
  // names a coral or destructive token.
  it("keeps coral to Delete and the header's Get Started", () => {
    const coral = rules
      .filter((r) => r.selectors.some((s) => CONTROL_CLASSES.some((cls) => names(s, cls)) || /\.btn-(?:main|secondary|outline|quiet|link)(?![\w-])/.test(s)))
      .filter((r) => !r.selectors.every((s) => names(s, 'btn-danger') || names(s, 'btn-signup')))
      .flatMap((r) => [...r.declarations.values()].filter((value) => /coral|--destructive/.test(value)).map((value) => `${r.selectors.join(', ')}: ${value}`));
    expect(coral).toEqual([]);
    expect(rule('.btn-danger').get('background-color')).toBe('rgb(var(--destructive))');
  });

  // Get Started is the brand coral with the dark action text in both themes,
  // lighter under the pointer. White text on the coral is about 3.1:1, so the
  // text stays dark, and reaches 4.5:1 on the coral and its hover in every
  // theme.
  it('paints Get Started the brand coral with the dark action text, at 4.5:1 or more', () => {
    expect(fixed.get('--brand-coral')).toBe('236 103 86');
    expect(rule('.btn-signup').get('background-color')).toBe('rgb(var(--brand-coral))');
    expect(rule('.btn-signup').get('color')).toBe('rgb(var(--on-action))');
    expect(rule(".btn-signup:not(:disabled, [aria-disabled='true']):hover").get('background-color')).toBe('rgb(var(--brand-light-coral))');
    for (const [theme, tokens] of Object.entries({ light: lightBlock, 'device dark': deviceDark, 'pinned dark': pinnedDark })) {
      const ink = tokens.get('--on-action');
      expect(ink, theme).toBeDefined();
      for (const face of ['--brand-coral', '--brand-light-coral']) expect(contrast(ink!, fixed.get(face)!), `${face} (${theme})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // Login is an outline: no face of its own, its edge and text in the colour
  // of what it sits in.
  it('draws the outline button with no face, its edge in its text colour', () => {
    const outline = rule('.btn-outline');
    expect(outline.get('background-color')).toBe('transparent');
    expect(outline.get('border-color')).toBe('currentColor');
    expect(outline.get('color')).toBe('inherit');
  });

  it("shows a main button's keyboard focus as its own deep cyan edge, and rings the others", () => {
    expect(fixed.get('--brand-deep-cyan')).toBe('11 115 150');
    expect(rule('.btn-main:focus-visible').get('border-color')).toBe('rgb(var(--brand-deep-cyan))');
    const ring = rules.find((r) => r.selectors.includes('.btn-secondary:focus-visible'));
    expect(ring?.selectors).toEqual(expect.arrayContaining(['.btn-danger:focus-visible', '.btn-signup:focus-visible', '.btn-outline:focus-visible', '.btn-quiet:focus-visible']));
    expect(ring?.declarations.get('outline')).toBe('2px solid rgb(var(--ring))');
    expect(ring?.declarations.get('outline-offset')).toBe('2px');
  });

  // Forced colours paint a transparent outline in the system colour, so the
  // main button keeps one: `outline: none` would leave its focus invisible there.
  it("keeps a transparent outline on the main button's focus, for forced colours", () => {
    expect(rule('.btn-main:focus-visible').get('outline')).toBe('2px solid transparent');
  });

  // The deep cyan edge is under 3:1 against a dark band, so on a band the main
  // button takes the ring too, in a colour that reaches 3:1 against the band.
  it('rings the main button on a dark band, at 3:1 or more against the band', () => {
    const ringed = rule('.on-band .btn-main:focus-visible');
    expect(ringed.get('outline')).toBe('2px solid rgb(var(--ring))');
    expect(ringed.get('outline-offset')).toBe('2px');
    for (const band of ['--band', '--band-panel']) expect(contrast(onBand.get('--ring')!, fixed.get(band)!), band).toBeGreaterThanOrEqual(3);
  });

  // On the pale cyan wash the deep cyan edge is under 3:1 in the dark themes, so there too the
  // main button takes the ring, which reaches 3:1 against the wash in every theme.
  it('rings the main button on the pale cyan wash, at 3:1 or more against the wash', () => {
    const ringed = rule('.on-wash .btn-main:focus-visible');
    expect(ringed.get('outline')).toBe('2px solid rgb(var(--ring))');
    expect(ringed.get('outline-offset')).toBe('2px');
    for (const [theme, tokens] of Object.entries({ light: lightBlock, 'device dark': deviceDark, 'pinned dark': pinnedDark })) {
      expect(tokens.get('--ring'), `--ring (${theme})`).toBeDefined();
      expect(tokens.get('--wash-cyan'), `--wash-cyan (${theme})`).toBeDefined();
      expect(contrast(tokens.get('--ring')!, tokens.get('--wash-cyan')!), theme).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(fixed.get('--brand-deep-cyan')!, deviceDark.get('--wash-cyan')!)).toBeLessThan(3);
  });

  it('does not lift or sink a button marked aria-disabled', () => {
    for (const cls of ['btn-main', 'btn-secondary', 'btn-danger', 'btn-signup', 'btn-outline', 'btn-quiet'])
      for (const state of ['hover', 'active'])
        expect(rules.filter((r) => r.selectors.some((s) => s.startsWith(`.${cls}:`) && s.endsWith(`:${state}`))).flatMap((r) => r.selectors).filter((s) => !s.includes("[aria-disabled='true']")), `${cls}:${state}`).toEqual([]);
  });
});

describe('globals.css: the controls on a band', () => {
  // The bands are dark in both themes, so a control on one takes the dark
  // control tokens; the copy must say what the dark blocks say.
  it('copies the dark control tokens exactly', () => {
    const first = [...lightBlock.keys()].indexOf('--primary');
    const last = [...lightBlock.keys()].indexOf('--menu-line');
    expect(first).toBeGreaterThan(-1);
    expect(last).toBeGreaterThan(first);
    const controlTokens = [...lightBlock.keys()].slice(first, last + 1);
    const banded = [...onBand].filter(([name]) => name !== 'color-scheme');
    expect(banded.map(([name]) => name)).toEqual(controlTokens);
    for (const [name, value] of banded) expect(value, name).toBe(deviceDark.get(name));
    expect(onBand.get('color-scheme')).toBe('dark');
  });
});

describe('globals.css: the copy button beside a command, in dark', () => {
  // .btn-copy sits on a secondary icon button. In dark it has no edge, face,
  // top light or shadow, only a soft face under the pointer; light is the
  // secondary button unchanged, and keyboard focus keeps its ring.
  const DARK = [":root:not([data-theme='light'])", ":root[data-theme='dark']"];
  const ENABLED = ":not(:disabled, [aria-disabled='true'])";
  const FACE = /^rgb\(var\(--secondary-foreground\) \/ (0\.\d+)\)$/;
  // The face a see-through layer of `over` at `alpha` makes on `under`, as an "r g b" value.
  const blend = (over: string, under: string, alpha: number) =>
    over
      .split(' ')
      .map((c, i) => Math.round(Number(c) * alpha + Number(under.split(' ')[i]) * (1 - alpha)))
      .join(' ');

  it.each(DARK)('%s: no edge, face, top light or shadow at rest', (dark) => {
    const rest = rule(`${dark} .btn-copy`);
    expect(Object.fromEntries(rest)).toEqual({ 'border-color': 'transparent', 'background-color': 'transparent', 'background-image': 'none', 'box-shadow': 'none' });
  });

  it.each(DARK)('%s: a soft face under the pointer and pressed, with no lift and no shadow', (dark) => {
    const hover = rule(`${dark} .btn-copy${ENABLED}:hover`);
    const active = rule(`${dark} .btn-copy${ENABLED}:active`);
    expect(hover.get('background-color')).toMatch(FACE);
    expect(active.get('background-color')).toMatch(FACE);
    expect(Number(active.get('background-color')!.match(FACE)![1]), 'pressed is the stronger face').toBeGreaterThan(Number(hover.get('background-color')!.match(FACE)![1]));
    expect(hover.get('transform'), 'no lift').toBe('none');
    expect(hover.get('box-shadow')).toBe('none');
    expect(active.get('box-shadow')).toBe('none');
  });

  it('says the same in both dark blocks', () => {
    for (const state of ['', `${ENABLED}:hover`, `${ENABLED}:active`])
      expect([...rule(`${DARK[0]} .btn-copy${state}`)], state || 'at rest').toEqual([...rule(`${DARK[1]} .btn-copy${state}`)]);
  });

  it('changes nothing in light and never touches the focus ring', () => {
    const own = rules.filter((r) => r.selectors.some((selector) => /\.btn-copy(?![\w-])/.test(selector)));
    expect(own.length).toBe(6);
    for (const r of own) {
      for (const selector of r.selectors) expect(DARK.some((dark) => selector.startsWith(`${dark} .btn-copy`)), selector).toBe(true);
      expect([...r.declarations.keys()].filter((name) => name.startsWith('outline')), r.selectors.join()).toEqual([]);
      expect(r.selectors.join(), 'no rule of its own for keyboard focus').not.toContain('focus');
    }
    expect(rules.find((r) => r.selectors.includes('.btn-secondary:focus-visible'))?.declarations.get('outline')).toBe('2px solid rgb(var(--ring))');
  });

  it('keeps the icon readable on the command box, at rest and on each face (3:1 or more)', () => {
    for (const [theme, tokens] of Object.entries({ 'device dark': deviceDark, 'pinned dark': pinnedDark })) {
      const icon = tokens.get('--secondary-foreground')!;
      const box = tokens.get('--surface-muted')!;
      expect(contrast(icon, box), `${theme}: at rest`).toBeGreaterThanOrEqual(3);
      for (const state of ['hover', 'active']) {
        const alpha = Number(rule(`${DARK[0]} .btn-copy${ENABLED}:${state}`).get('background-color')!.match(FACE)![1]);
        expect(contrast(icon, blend(icon, box, alpha)), `${theme}: ${state}`).toBeGreaterThanOrEqual(3);
        // The face is there to be seen, and stays soft: between 1.2:1 and 2:1 against the box.
        expect(contrast(blend(icon, box, alpha), box), `${theme}: the ${state} face against the box`).toBeGreaterThan(1.2);
        expect(contrast(blend(icon, box, alpha), box), `${theme}: the ${state} face against the box`).toBeLessThan(2);
      }
    }
  });
});

describe('globals.css: motion and the fallbacks', () => {
  // .menu and .seg have no transition of their own.
  it('turns every control transition, and the lift and sink, off under reduced motion', () => {
    const start = code.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(start).toBeGreaterThan(-1);
    const media = code.slice(start).replace(/\s+/g, ' ');
    const off = rules.find((r) => r.declarations.get('transition') === 'none !important' && r.selectors.includes('.btn'));
    expect(off, 'a reduced-motion rule for the controls').toBeDefined();
    expect(media).toContain(off!.selectors.join(', '));
    for (const cls of CONTROL_CLASSES.filter((c) => c !== 'menu' && c !== 'seg')) expect(off!.selectors, cls).toContain(`.${cls}`);
    expect(off!.selectors).toContain('.tick path');
    expect(rules.some((r) => r.selectors.join() === '.btn' && r.declarations.get('transform') === 'none !important')).toBe(true);
  });

  it.each([
    ['less transparency', '@media (prefers-reduced-transparency: reduce)'],
    ['no backdrop blur', '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))'],
  ])('turns the glass solid for %s, in every theme and on the bands', (_, at) => {
    const start = code.indexOf(at);
    expect(start).toBeGreaterThan(-1);
    const body = code.slice(start, code.indexOf('}', start));
    for (const selector of [':root', ":root:not([data-theme='light'])", ":root[data-theme='dark']", '.on-band']) expect(body).toContain(selector);
    for (const line of ['--glass: rgb(var(--secondary))', '--glass-strong: rgb(var(--secondary))', '--field-line: rgb(var(--input))', '--chip-line: rgb(var(--chip-edge))', '--menu-line: rgb(var(--border))', '--glass-blur: none', '--menu-blur: none']) expect(body).toContain(line);
  });

  it('drops the top light on buttons under more contrast', () => {
    const start = code.indexOf('@media (prefers-contrast: more)');
    expect(code.slice(start, code.indexOf('}', start))).toContain('--top-light: none');
  });

  // The glass edges are near the surface colour by design; under more
  // contrast fields, chips and menus take the solid field edge instead.
  it('gives fields, chips and menus a 3:1 edge under more contrast, in every theme and on the bands', () => {
    const start = code.indexOf('@media (prefers-contrast: more)');
    const body = code.slice(start, code.indexOf('}', start));
    for (const selector of [':root', ":root:not([data-theme='light'])", ":root[data-theme='dark']", '.on-band']) expect(body).toContain(selector);
    for (const line of ['--field-line: rgb(var(--input))', '--chip-line: rgb(var(--input))', '--menu-line: rgb(var(--input))']) expect(body).toContain(line);
    for (const [theme, tokens] of Object.entries(THEMES)) expect(contrast(tokens.get('--input')!, tokens.get('--secondary')!), theme).toBeGreaterThanOrEqual(3);
  });
});

// ------------------------------------------------------------ the templates

// What only looks like a control (a tag, a code window's file name, the
// drawn language picker and its menu) takes the same corners: 8px, or 4px
// for a piece inside a window or menu. No pills and no 6px corners. Round
// artwork stays round, each kind named with the reason. The unused shadcn
// files in components/ui are replaced when shadcn is set up again.
const ROUND: { name: string; match: RegExp; why: string }[] = [
  { name: 'window dots', match: /\bh-3 w-3(?![\w-])/, why: "a demo window's three dots" },
  { name: 'glows', match: /\bblur-(?:2xl|3xl)\b/, why: 'soft colour glows behind a section' },
  { name: 'icon circles', match: /\bw-14 h-14\b/, why: 'the round emoji badges above a column' },
  { name: 'founding patch', match: /\bgroup\/patch\b/, why: 'the Founding Member patch is round artwork' },
];

// A page that keeps its own controls until its ticket moves it onto the
// control look: its built tags (`page`, `tag`) and its template lines
// (`source`) are left out of the checks. Each entry must still be needed,
// so it fails once the page has moved and the entry can go.
const PENDING: { name: string; ticket: string; page: RegExp; tag: RegExp; source: RegExp }[] = [
  {
    name: 'the /features page',
    ticket: 'CORE-3265',
    page: /^features\//,
    tag: /\bft-(?:switchopt|langbtn|menuitem|slideopt|acchead|tok)\b|\bgroup\/toggle\b/,
    source: /^src\/(?:pages\/features\.astro|components\/features\/)/,
  },
  {
    // /products/cli closes with the section that closes /features, so it carries that window's pause button.
    name: "the /features picture's pause button on /products/cli",
    ticket: 'CORE-3265',
    page: /^products\/cli\//,
    tag: /\bgroup\/toggle\b/,
    source: /^src\/(?:pages\/features\.astro|components\/features\/)/,
  },
];
// A corner utility, with or without variant prefixes (sm:, hover:,
// data-[ready]:, group-hover/name:, aria-[pressed=true]:), that is
// a pill, square or 6px: rounded-full, rounded-3xl, rounded-none,
// rounded-md, rounded-t-md, rounded-[5px] and the like. rounded-xl and
// rounded-2xl are the cards' corners.
const OFF_SCALE = /(?:^|[\s"'`{])(?:[^\s"'`{}:]+:)*!?(rounded(?:-[setblr]{1,2})?-(?:full|3xl|none|md|\[[^\]]+\]))(?=[\s"'`};]|$)/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'ui' ? [] : sourceFiles(path);
    return /\.(?:astro|css|tsx?)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
  });
}
const templateLines = sourceFiles(join(root, 'src')).flatMap((path) =>
  readFileSync(path, 'utf-8')
    .split('\n')
    .map((line, i) => ({ where: `${relative(root, path)}:${i + 1}`, line })),
);

describe('templates: no pills and no 6px corners', () => {
  it('reads the templates, so the check below is not vacuous', () => {
    expect(templateLines.some(({ line }) => /\brounded-lg\b/.test(line))).toBe(true);
  });

  it('gives no tag, chip or drawn control a pill or 6px corners', () => {
    const off = templateLines
      .filter(({ line }) => OFF_SCALE.test(line) && !ROUND.some((entry) => entry.match.test(line)))
      .filter(({ where }) => !PENDING.some((entry) => entry.source.test(where)))
      .map(({ where, line }) => `${where}: ${line.match(OFF_SCALE)?.[1]}`);
    expect(off).toEqual([]);
  });

  it('still needs every pending page in the templates', () => {
    for (const entry of PENDING)
      expect(
        templateLines.some(({ where, line }) => entry.source.test(where) && OFF_SCALE.test(line) && !ROUND.some((round) => round.match.test(line))),
        `${entry.name} (${entry.ticket})`,
      ).toBe(true);
  });

  it('still finds every round artwork entry', () => {
    const round = templateLines.filter(({ line }) => OFF_SCALE.test(line)).map(({ line }) => line).join('\n');
    for (const entry of ROUND) expect(round, `${entry.name}: ${entry.why}`).toMatch(entry.match);
  });
});

describe('ui/button.tsx: the default button is the main action', () => {
  const source = readFileSync(join(root, 'src', 'components', 'ui', 'button.tsx'), 'utf-8');
  it('maps the default variant to .btn-main and makes it the default', () => {
    expect(source).toMatch(/cva\("btn whitespace-nowrap"/);
    expect(source).toMatch(/\n\s*default: "btn-main",/);
    expect(source).toMatch(/destructive: "btn-danger"/);
    expect(source).toMatch(/defaultVariants: \{\s*variant: "default",/);
  });
});

// ---------------------------------------------------------- the built pages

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

const classesOf = (tag: string) => (tag.match(/\sclass="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean);
// A Tailwind corner utility, with or without ! and a variant prefix.
const CORNER = /^(?:[\w-]+:)*!?rounded(?:-|$)/;

// Interactive elements that are not one of the site's controls, each with the
// reason. Every entry must still be found, so none goes stale.
const LEDGER: { name: string; match: RegExp; why: string }[] = [
  { name: 'feature tips', match: /\bdata-feature-name\b/, why: "the pricing table's feature names: dotted-underline text that opens a tip" },
  { name: 'plan steps', match: /\bps-step\b/, why: "the plan steps list: each row is a step, with the control's 8px corners (rounded-lg)" },
  { name: 'founding patch', match: /\bdata-patch-toggle\b/, why: "the Founding Member patch: round artwork that is its own pause control" },
  { name: 'honeypot', match: /\bname="website"[^>]*\btabindex="-1"/, why: 'the newsletter honeypot: hidden from people and from the keyboard' },
];

// Pages whose only main action is the header's Get Started (.btn-signup, the
// coral sign-up button since CORE-3273): the legal pages, whose own button is
// the secondary PDF download. Every other page has a cyan main button outside
// the header and the shared footer. An entry that gains one must leave this
// list.
const HEADER_ONLY_MAIN = ['cookies/index.html', 'privacy/index.html', 'terms/index.html', 'usage-policy/index.html'];

built('controls on every built page (needs npm run build)', () => {
  const html = (file: string) => stripHtmlComments(readFileSync(join(output, file), 'utf-8'));
  const sheets = (text: string) =>
    [...text.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/([^"]+\.css)"/g)].map(([, href]) => readFileSync(join(output, href), 'utf-8')).join('\n');

  // Every <button>, <select> and visible <input>, and every element carrying
  // a control class.
  const controls = (text: string) => {
    const interactive = [...text.matchAll(/<(?:button|select|input)\b[^>]*>/g)].map((m) => m[0]).filter((tag) => !/\stype="hidden"/.test(tag));
    const classed = [...text.matchAll(/<(?!button|select|input)[a-z]+\b[^>]*\sclass="[^"]*"[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => classesOf(tag).some((cls) => CONTROL_CLASSES.includes(cls)));
    return [...interactive, ...classed];
  };

  it('finds controls on every page, so the checks below are not vacuous', () => {
    expect(pages.length).toBeGreaterThanOrEqual(8);
    for (const file of pages) expect(controls(html(file)).length, file).toBeGreaterThan(0);
  });

  // What is wrong with one control: not a site control and not in the
  // ledger, or a site control with a corner utility of its own.
  const problemsOf = (tag: string): string[] => {
    const classes = classesOf(tag);
    const own = classes.filter((cls) => CONTROL_CLASSES.includes(cls));
    if (own.length === 0 && !LEDGER.some((entry) => entry.match.test(tag))) return [`not a site control: ${tag}`];
    if (own.length === 0) return [];
    const corners = classes.filter((cls) => CORNER.test(cls));
    return corners.length ? [`${corners.join(' ')} on ${tag}`] : [];
  };
  const isPending = (file: string, tag: string) => PENDING.some((entry) => entry.page.test(file) && entry.tag.test(tag));

  it.each(pages)('%s: every control is one of the site controls, with no corner of its own', (file) => {
    const problems = controls(html(file)).flatMap((tag) => (isPending(file, tag) ? [] : problemsOf(tag)));
    expect(problems).toEqual([]);
  });

  // The copy button beside a command: a secondary icon button with .btn-copy, which takes its edge off in dark.
  it('marks every copy button, and finds one on each product page', () => {
    const buttons = pages.map((file) => ({ file, tags: controls(html(file)).filter((tag) => /\sdata-copy="/.test(tag)) })).filter(({ tags }) => tags.length > 0);
    expect(buttons.map(({ file }) => file).sort()).toEqual(pages.filter((file) => /^products\/[^/]+\/index\.html$/.test(file)).sort());
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    for (const { file, tags } of buttons)
      for (const tag of tags) expect(classesOf(tag), `${file}: ${tag}`).toEqual(expect.arrayContaining(['btn', 'btn-secondary', 'btn-copy', 'btn-icon']));
  });

  it('still finds every ledger entry', () => {
    const all = pages.map(html).join('\n');
    for (const entry of LEDGER) expect(all, `${entry.name}: ${entry.why}`).toMatch(entry.match);
  });

  it('still needs every pending page on the built site', () => {
    for (const entry of PENDING) {
      const tags = pages.filter((file) => entry.page.test(file)).flatMap((file) => controls(html(file)));
      expect(tags.some((tag) => entry.tag.test(tag) && problemsOf(tag).length > 0), `${entry.name} (${entry.ticket})`).toBe(true);
    }
  });

  // The plan steps keep their row corners at the control's 8px.
  it('gives the plan steps rows 8px corners', () => {
    const steps = pages.flatMap((file) => [...html(file).matchAll(/<button\b[^>]*\bps-step\b[^>]*>/g)].map((m) => m[0]));
    expect(steps.length).toBeGreaterThan(0);
    for (const tag of steps) expect(classesOf(tag).filter((cls) => CORNER.test(cls))).toEqual(['rounded-lg']);
  });

  // The header's Get Started is on every page, and the newsletter's Subscribe
  // is in the newsletter band above the shared footer of all but one, so a
  // page's own main action is counted outside the header, the band and the
  // footer: a cyan main button, or on the pages listed in HEADER_ONLY_MAIN the
  // header's Get Started alone.
  const buttonsIn = (text: string) => [...text.matchAll(/<(?:a|button)\b[^>]*\sclass="[^"]*\bbtn\b[^"]*"[^>]*>/g)].map((m) => m[0]);
  const outsideHeader = (text: string) => text.replace(/<header\b[^>]*\bid="main-header"[^>]*>[\s\S]*?<\/header>/, '');
  const SHARED_FOOTER = /<footer\b[^>]*\bclass="[^"]*\bsite-footer\b[^"]*"[^>]*>[\s\S]*?<\/footer>/;
  const NEWSLETTER_BAND = /<section\b[^>]*\bid="newsletter"[^>]*>[\s\S]*?<\/section>/;
  const outsideFooter = (text: string) => text.replace(NEWSLETTER_BAND, '').replace(SHARED_FOOTER, '');

  // The shared footer and the newsletter band above it are found. The band's
  // Subscribe is the one main button the two set aside, and the footer has
  // none, so the count below is of the page's own content and no more.
  it("sets aside the newsletter band's Subscribe, one cyan main button, on every page that has the shared footer, which has none", () => {
    const withFooter = pages.filter((file) => SHARED_FOOTER.test(html(file)));
    expect(withFooter.length).toBeGreaterThanOrEqual(pages.length - 1);
    for (const file of HEADER_ONLY_MAIN) expect(withFooter, file).toContain(file);
    for (const file of pages) expect(NEWSLETTER_BAND.test(html(file)), `${file}: a newsletter band where the shared footer is`).toBe(withFooter.includes(file));
    for (const file of withFooter) {
      const text = html(file);
      // The band is outside the footer and before it.
      expect(text.match(SHARED_FOOTER)![0], file).not.toMatch(NEWSLETTER_BAND);
      expect(text.search(NEWSLETTER_BAND), file).toBeLessThan(text.search(SHARED_FOOTER));
      const inBand = buttonsIn(text.match(NEWSLETTER_BAND)![0]).filter((tag) => classesOf(tag).includes('btn-main'));
      expect(inBand, file).toHaveLength(1);
      expect(inBand[0], file).toMatch(/^<button\b[^>]*\stype="submit"/);
      expect(buttonsIn(text.match(SHARED_FOOTER)![0]).filter((tag) => classesOf(tag).includes('btn-main')), file).toEqual([]);
    }
  });

  it('lists only built pages as having the header as their one main action', () => {
    for (const file of HEADER_ONLY_MAIN) expect(pages, file).toContain(file);
  });

  it.each(pages)('%s: has a main action, and no button in coral or a gradient', (file) => {
    const text = html(file);
    const buttons = buttonsIn(text);
    const ownMain = buttonsIn(outsideFooter(outsideHeader(text))).filter((tag) => classesOf(tag).includes('btn-main')).length;
    if (HEADER_ONLY_MAIN.includes(file)) {
      expect(ownMain, `${file} has a main button of its own: take it off HEADER_ONLY_MAIN`).toBe(0);
      expect(buttons.filter((tag) => classesOf(tag).includes('btn-signup')).length, file).toBeGreaterThan(0);
    } else {
      expect(ownMain, `${file}: no cyan main button outside the header`).toBeGreaterThan(0);
    }
    expect(buttons.filter((tag) => classesOf(tag).some((cls) => /coral|gradient|^(?:[\w-]+:)*!?(?:from|via|to)-/.test(cls)))).toEqual([]);
    expect(text).not.toMatch(/\b(?:primary|secondary|yellow|outline)-button\b/);
  });

  // A button that paints its own face over a variant (a bg-* utility) keeps
  // that face under the pointer and when pressed. Otherwise the variant's
  // hover and press colours, which outrank a plain utility, show through:
  // a black button turns cyan with white text.
  const ownFace = (tag: string): string[] => {
    const classes = classesOf(tag);
    if (!classes.some((cls) => /^btn-(?:main|secondary|danger|signup)$/.test(cls))) return [];
    return classes
      .filter((cls) => /^!?bg-(?!none$)[a-z]/.test(cls))
      .map((cls) => cls.replace(/^!/, ''))
      .flatMap((face) => ['hover', 'active'].filter((state) => !classes.includes(`${state}:!${face}`)).map((state) => `${state}:!${face} missing on ${tag}`));
  };

  it('names the button faces it guards', () => {
    expect(ownFace('<a class="btn btn-main bg-inverse">')).toEqual([
      'hover:!bg-inverse missing on <a class="btn btn-main bg-inverse">',
      'active:!bg-inverse missing on <a class="btn btn-main bg-inverse">',
    ]);
    expect(ownFace('<a class="btn btn-main bg-inverse hover:!bg-inverse active:!bg-inverse">')).toEqual([]);
    expect(ownFace('<a class="btn btn-main bg-none">')).toEqual([]);
    expect(ownFace('<a class="btn btn-quiet bg-inverse">')).toEqual([]);
  });

  it.each(pages)('%s: a button that paints its own face keeps it under the pointer and when pressed', (file) => {
    const buttons = [...html(file).matchAll(/<(?:a|button)\b[^>]*\sclass="[^"]*\bbtn\b[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(buttons.flatMap(ownFace)).toEqual([]);
  });

  // Tailwind ships a component class only when it finds it in a template; a
  // class used on a page with no rule in its stylesheet would draw nothing.
  it.each(pages)('%s: ships a rule for every control class it uses', (file) => {
    const text = html(file);
    const used = new Set(
      [...text.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter((cls) => /^(?:btn(?:-[a-z]+)?|field(?:-[a-z]+)?|select(?:-chevron)?|menu(?:-item)?|seg(?:-option)?|chip|tick|on-band)$/.test(cls)),
    );
    const css = sheets(text);
    expect([...used].filter((cls) => !new RegExp(`\\.${cls}(?![\\w-])`).test(css))).toEqual([]);
    expect(css).toMatch(/\.btn-main\{background-color:rgb\(var\(--primary\)\)/);
  });
});
