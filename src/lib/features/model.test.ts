import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripTags } from '../html-text';
import type { Category, PlanKey } from '../plan-steps';
import PLAN_STEPS_RECORDING from '../plan-steps.recorded.json';
import { RECORDING, SOURCE_LANGUAGE } from './example';
import { NATIVE_DIGITS, PACKAGES, PACK_CATEGORIES, PYTHON, RECORDED_LANGUAGES, VERSION, checkMistake, englishRunCommand, localizeCommand, runCommand } from './example-recording.mjs';
import { DIGIT_LANGUAGES, FEATURE_GROUPS, OPENING_LANGUAGE, PAGE_LANGUAGES, PICTURE_LANGUAGES, PICTURE_LINES, PICTURE_PLAN, PLAN_ORDER, digitsInto, elementsOf, fileAt, onAt, traceAt, traceWords, wordsOf } from './model';

// Guards for the plans block (src/components/features/PlansBlock.astro, on the
// home page) and the picture that closes /features. The block shows one Python
// file on each plan, in each of its languages, and the error the published CLI
// printed when the file ran. These hold it to four things: every word a plan
// localizes reads in every page language, the error each plan shows quotes
// the file as that plan writes it, numbers convert between the scripts that
// have digits of their own and the ones that write 0 to 9, and the built block
// is one state engine whose switches all name a state it can reach.

const root = join(import.meta.dirname, '..', '..', '..');
const read = (...path: string[]) => readFileSync(join(root, ...path), 'utf-8');

const OTHER_LANGUAGES = PAGE_LANGUAGES.filter((code) => code !== SOURCE_LANGUAGE);
const PAID: readonly PlanKey[] = PLAN_ORDER.filter((plan) => plan !== 'community');
const PACKS = PACK_CATEGORIES as readonly string[];

/** A plan's own-code categories: what it localizes beyond the Language Packs and the digits. */
const ownCode = (plan: PlanKey): Category[] => onAt(plan).filter((category) => !PACKS.includes(category) && category !== 'dg');

/**
 * The script of each page language not written in Latin letters, to tell its words from English ones. A Spanish
 * word can match the English one (total, base), so Spanish is held to the state alone.
 */
const SCRIPT: Record<string, RegExp> = {
  hi: /[\u0900-\u097F]/,
  ar: /[\u0600-\u06FF]/,
  am: /[\u1200-\u137F]/,
};

describe('the recording (npm run record:features)', () => {
  it('was made from the pinned CLI and Python, by the recorder', () => {
    expect(RECORDING.recorded.cli).toBe(`legesher ${VERSION}`);
    // The Language Packs and the other packages the CLI brings, at the pinned releases and no others.
    expect(RECORDING.recorded.packages).toEqual({ legesher: VERSION, ...PACKAGES });
    expect(Object.keys(PACKAGES)).toContain('legesher-i18n');
    expect(RECORDING.recorded.python.startsWith(`${PYTHON}.`), RECORDING.recorded.python).toBe(true);
    expect(RECORDING.recorded.script).toBe('scripts/record-feature-example.mjs');
  });

  it('was made from the same CLI and packages as the plan steps on /pricing, which play the same file', () => {
    expect(PLAN_STEPS_RECORDING.recorded.cli).toBe(RECORDING.recorded.cli);
    expect(PLAN_STEPS_RECORDING.recorded.packages).toEqual(RECORDING.recorded.packages);
  });

  it('holds every recorded language and no other, each with its digits run only where its script has digits', () => {
    expect(Object.keys(RECORDING.languages)).toEqual([...RECORDED_LANGUAGES]);
    for (const code of RECORDED_LANGUAGES) {
      const runs = RECORDING.languages[code];
      expect(runs.localize.command, code).toBe(localizeCommand(code));
      expect(runs.mistake?.command, code).toBe(runCommand(code));
      expect(runs.digits?.command, code).toBe(code in NATIVE_DIGITS ? runCommand(code) : undefined);
    }
  });

  // The error the terminal shows: each run with the mistake exits 1 through
  // the two lines the error steps name, ending on adding an int and a str.
  it.each(PAGE_LANGUAGES)('%s: the run with the mistake fails the way the page says', (code) => {
    const run = code === SOURCE_LANGUAGE ? RECORDING.english.mistake : RECORDING.languages[code].mistake!;
    expect(run.command).toBe(code === SOURCE_LANGUAGE ? englishRunCommand : runCommand(code));
    expect(() => checkMistake(run)).not.toThrow();
  });
});

describe('the example file on every plan, in every page language', () => {
  it('has the file as written, then every recorded language, and opens in one of them', () => {
    expect(PAGE_LANGUAGES).toEqual([SOURCE_LANGUAGE, ...RECORDED_LANGUAGES]);
    expect(PAGE_LANGUAGES).toContain(OPENING_LANGUAGE);
  });

  const cases = PAID.flatMap((plan) => OTHER_LANGUAGES.map((code) => [plan, code] as const));

  // A word the example has no version of in a language would show in English
  // on a page that says the file is in that language.
  it.each(cases)('%s in %s: every word of your own code the plan localizes reads in the language', (plan, code) => {
    const own = ownCode(plan);
    expect(own.length, `${plan} localizes your own code`).toBeGreaterThan(0);
    const tokens = fileAt(plan, code)
      .flat()
      .filter((seg) => seg.token && own.includes(seg.token.cat));
    expect(tokens.length).toBeGreaterThan(0);
    for (const seg of tokens) {
      const token = seg.token!;
      expect(token.state, `"${token.written}" (${token.cat}) has no word in ${code}`).toBe('on');
      if (SCRIPT[code]) expect(seg.text, `"${token.written}" (${token.cat}) is left in English in ${code}`).toMatch(SCRIPT[code]);
    }
  });

  it.each(PLAN_ORDER.flatMap((plan) => PAGE_LANGUAGES.map((code) => [plan, code] as const)))(
    '%s in %s: lists words for each of its features, each word once, as the file shows it',
    (plan, code) => {
      const listed = elementsOf(plan).flatMap((entry) => entry.elements.map((element) => element.category)).filter((category): category is Category => !!category && category !== 'dg');
      expect(listed.length, `${plan} lists features with words`).toBeGreaterThan(0);
      for (const category of listed) {
        const pairs = wordsOf(category, plan, code);
        expect(pairs.length, `${plan} in ${code}: ${category} lists no words`).toBeGreaterThan(0);
        expect(new Set(pairs.map((pair) => pair.from)).size, `${category}: each word once`).toBe(pairs.length);
        const shown = new Map(fileAt(plan, code).flat().filter((seg) => seg.token?.cat === category).map((seg) => [seg.token!.written, seg.text]));
        for (const pair of pairs) expect(pair.to, `${category}: "${pair.from}"`).toBe(shown.get(pair.from));
      }
    },
  );
});

describe('the error each plan shows', () => {
  // traceAt checks the quoted lines on Community against what the run printed,
  // and throws, naming the line, when they differ.
  it.each(PAGE_LANGUAGES)('%s: Community quotes the file exactly as the recorded run printed it', (code) => {
    const trace = traceAt('community', code);
    expect(trace, `no recorded error run in ${code}; run npm run record:features`).toBeDefined();
    expect(trace!.lines.some((line) => line.kind === 'source')).toBe(true);
    expect(trace!.lines[trace!.failing], 'the failing line is one of the error').toBeDefined();
  });

  // Each paid plan's error item outlines the words it adds to the quoted
  // lines; with none, the item would have nothing to point at.
  it.each(PAID.flatMap((plan) => OTHER_LANGUAGES.map((code) => [plan, code] as const)))('%s in %s: adds words of its own to the lines the error quotes', (plan, code) => {
    const words = traceWords(plan, code);
    expect(words.length).toBeGreaterThan(0);
    if (SCRIPT[code]) for (const pair of words) expect(pair.to, `"${pair.from}" is left in English`).toMatch(SCRIPT[code]);
  });
});

describe('native digits', () => {
  const digitChars = (code: string) => new Set([...(NATIVE_DIGITS as Record<string, string>)[code]]);

  it('treats as digit languages exactly the recorded languages with digits of their own', () => {
    expect([...DIGIT_LANGUAGES].sort()).toEqual(Object.keys(NATIVE_DIGITS).filter((code) => (RECORDED_LANGUAGES as readonly string[]).includes(code)).sort());
    expect(DIGIT_LANGUAGES.length).toBeGreaterThan(0);
  });

  it.each(DIGIT_LANGUAGES)('%s: shows its own digits in place, and converts nothing', (code) => {
    expect(digitsInto(code)).toEqual([]);
    const pairs = wordsOf('dg', 'community', code);
    expect(pairs.length).toBeGreaterThan(0);
    for (const pair of pairs) {
      expect(pair.from).toMatch(/^[0-9.]+$/);
      expect([...pair.to].every((char) => char === '.' || digitChars(code).has(char)), `${pair.from} -> ${pair.to}`).toBe(true);
    }
  });

  it.each(PAGE_LANGUAGES.filter((code) => !DIGIT_LANGUAGES.includes(code)))('%s: converts each digit language\'s numbers to 0 to 9', (code) => {
    const into = digitsInto(code);
    expect(into.map((entry) => entry.code)).toEqual(DIGIT_LANGUAGES);
    for (const entry of into) {
      expect(entry.pairs.length).toBeGreaterThan(0);
      for (const pair of entry.pairs) {
        expect([...pair.from].every((char) => char === '.' || digitChars(entry.code).has(char)), `${entry.code}: ${pair.from} is typed in its digits`).toBe(true);
        expect(pair.to, `${entry.code}: ${pair.from} converts to 0 to 9`).toMatch(/^[0-9.]+$/);
      }
    }
  });
});

describe('the sign-up picture', () => {
  const picture = (code: string) => PICTURE_LINES.map((at) => fileAt(PICTURE_PLAN, code)[at]);

  it('goes through every page language, from the one the file is written in', () => {
    expect(PICTURE_LANGUAGES[0]).toBe(SOURCE_LANGUAGE);
    expect([...PICTURE_LANGUAGES].sort()).toEqual([...PAGE_LANGUAGES].sort());
  });

  it('shows a name, a comment, a docstring and a number', () => {
    const shown = new Set(picture(SOURCE_LANGUAGE).flat().map((seg) => seg.token?.cat));
    for (const category of ['kw', 'bi', 'nm', 'cm', 'ds', 'dg'] as const) expect(shown, category).toContain(category);
  });

  // SCRIPT cannot tell a Spanish word from an English one. "total" and "base" are the words the two share.
  it.each(OTHER_LANGUAGES)('has no word in %s that reads as in English, but for the two Spanish shares', (code) => {
    const words = picture(code).flat().filter((seg) => seg.token && seg.token.cat !== 'dg');
    const same = new Set(words.filter((seg) => seg.text === seg.token!.written).map((seg) => seg.text));
    expect([...same].sort()).toEqual(code === 'es' ? ['base', 'total'] : []);
  });

  it.each(OTHER_LANGUAGES)('has no word left in English in %s, and its digits in its own script', (code) => {
    for (const seg of picture(code).flat()) {
      if (!seg.token) continue;
      const own = seg.token.cat !== 'dg' || DIGIT_LANGUAGES.includes(code);
      expect(seg.token.state, seg.token.written).toBe(own ? 'on' : 'missing');
      if (own && SCRIPT[code]) expect(seg.text, seg.token.written).toMatch(SCRIPT[code]);
      if (own) expect(seg.text, seg.token.written).not.toMatch(seg.token.cat === 'dg' ? /[0-9]/ : /^$/);
    }
  });

  // code-morph.js turns each piece of a line into the piece at the same place in the next language.
  it.each(OTHER_LANGUAGES)('has the same pieces on each line in %s as in the source language', (code) => {
    expect(picture(code).map((line) => line.map((seg) => seg.token?.written ?? seg.text))).toEqual(picture(SOURCE_LANGUAGE).map((line) => line.map((seg) => seg.token?.written ?? seg.text)));
  });
});

describe('the block\'s stylesheet and script', () => {
  const styles = read('src', 'components', 'features', 'FeaturesStyles.astro');
  const script = read('public', 'scripts', 'features.js');
  const templates = [
    ...readdirSync(join(root, 'src', 'components', 'features')).map((name) => read('src', 'components', 'features', name)),
    read('src', 'pages', 'features.astro'),
  ];

  // theme-tokens.test.ts lets --ft-* through as the page's own; this holds
  // each one to a declaration, so a misspelt name cannot fall back to nothing.
  it('sets every --ft- variable it reads', () => {
    const set = new Set([...styles.matchAll(/(--ft-[\w-]+)\s*:/g), ...script.matchAll(/setProperty\('(--ft-[\w-]+)'/g)].map((match) => match[1]));
    const read = new Set([...templates, script].flatMap((text) => [...text.matchAll(/var\((--ft-[\w-]+)/g)].map((match) => match[1])));
    expect(read.size).toBeGreaterThan(5);
    expect([...read].filter((name) => !set.has(name))).toEqual([]);
  });

  // The block sticks under the header only where the stylesheet makes it
  // sticky; the script's scroll spy reads the same query.
  it('sticks the plans block under the same media query in the stylesheet and the script', () => {
    const query = script.match(/var stick = window\.matchMedia\('([^']+)'\)/)?.[1];
    expect(query, 'features.js names the query it sticks under').toBeDefined();
    const squash = (text: string) => text.replace(/\s+/g, '');
    const media = [...styles.matchAll(/@media\s*([^{]+)\{/g)].map((match) => squash(match[1]));
    expect(media).toContain(squash(query!));
  });
});

// ----------------------------------------------------------- the built block

const page = join(root, '.vercel', 'output', 'static', 'index.html');
const featuresPage = join(root, '.vercel', 'output', 'static', 'features', 'index.html');
const builtSuite = existsSync(page) || process.env.CI ? describe : describe.skip;

builtSuite('the built plans block, on the home page (needs npm run build)', () => {
  // Read only when built: a skipped suite still collects. In CI a missing page
  // reads as empty, and the first check below fails by name.
  const whole = existsSync(page) ? readFileSync(page, 'utf-8') : '';
  // The block is the element the state engine takes as its root, to the end of the page's own content.
  const html = whole.slice(Math.max(0, whole.search(/<div\b[^>]*\sdata-features(?=[\s=>])/)), whole.indexOf('</main>'));

  // public/scripts/features.js runs the first [data-features] root of a page, and only that one.
  it('is the one state engine root of its page, with its script, and /features has neither', () => {
    expect(whole.match(/<\w+\b[^>]*\sdata-features(?=[\s=>])/g)).toHaveLength(1);
    expect(whole.match(/<script\b[^>]*\ssrc="\/scripts\/features\.js"/g)).toHaveLength(1);
    const features = existsSync(featuresPage) ? readFileSync(featuresPage, 'utf-8') : '';
    expect(features).toContain('<main');
    expect(features).not.toMatch(/\sdata-(?:features|when|set|pop|plan-block)(?=[\s=>])/);
    expect(features).not.toContain('/scripts/features.js');
  });
  const script = read('public', 'scripts', 'features.js');
  const pairs = (attribute: string) => [...html.matchAll(new RegExp(`${attribute}="([^"]*)"`, 'g'))].flatMap((match) => match[1].split(' ').filter(Boolean));

  it('opens in the opening language on the first plan, English off', () => {
    expect(html.match(/data-features data-init="([^"]*)"/)?.[1]).toBe(`lang:${OPENING_LANGUAGE} chose:no plan:${PLAN_ORDER[0]} en:off`);
  });

  it('draws one block per plan, in plan order', () => {
    expect([...html.matchAll(/data-plan-block="([a-z]+)"/g)].map((match) => match[1])).toEqual([...PLAN_ORDER]);
  });

  it('has a pop-up for every feature', () => {
    for (const group of FEATURE_GROUPS) expect(html, group.slug).toContain(`id="pop-${group.slug}"`);
  });

  it('offers every page language in its menu, and no other', () => {
    const offered = pairs('data-set').filter((pair) => pair.startsWith('lang:')).map((pair) => pair.slice(5));
    expect(offered.sort()).toEqual([...PAGE_LANGUAGES].sort());
  });

  // A condition naming a value nothing can set would hide its element for good.
  it('shows each part on a state the page can reach', () => {
    const reachable = new Map<string, Set<string>>();
    const add = (key: string, value: string) => reachable.set(key, new Set([...(reachable.get(key) ?? []), value]));
    for (const pair of [...pairs('data-init'), ...pairs('data-set')]) add(pair.split(':')[0], pair.split(':')[1]);
    for (const match of script.matchAll(/state\.(\w+) = '(\w+)'/g)) add(match[1], match[2]);
    const conditions = pairs('data-when');
    expect(conditions.length).toBeGreaterThan(20);
    for (const condition of conditions) {
      const [key, values] = condition.split(':');
      expect(reachable.has(key), `data-when names "${key}", which nothing sets`).toBe(true);
      for (const value of values.split('|')) expect(reachable.get(key)!.has(value), `data-when="${condition}": nothing sets ${key} to ${value}`).toBe(true);
    }
  });

  it('outlines only categories a word of the file carries', () => {
    const categories = new Set([...html.matchAll(/data-cat="([a-z]+)"/g)].map((match) => match[1]));
    const named = [...html.matchAll(/data-hl="cat:([a-z]+)"/g)].map((match) => match[1]);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((category) => !categories.has(category))).toEqual([]);
  });

  // The block's scroll length is set per number of features in the stylesheet; a count without its rule
  // would fall back to one feature's length.
  it('gives every plan block a scroll length for its number of features', () => {
    const styles = read('src', 'components', 'features', 'FeaturesStyles.astro');
    const counts = [...html.matchAll(/data-track data-n="(\d+)"/g)].map((match) => match[1]);
    expect(counts.length).toBe(PLAN_ORDER.length);
    for (const n of counts) expect(styles, `no .ft-track[data-n='${n}'] rule`).toContain(`.ft-track[data-n='${n}'] { --ft-n: ${n}; }`);
  });

  it('points every aria-controls and aria-describedby at an element of the page', () => {
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
    const named = [...html.matchAll(/aria-(?:controls|describedby)="([^"]+)"/g)].map((match) => match[1]);
    expect(named.length).toBeGreaterThan(10);
    expect([...new Set(named)].filter((id) => !ids.has(id))).toEqual([]);
  });

  it('marks no feature or plan as a preview', () => {
    expect(stripTags(html)).not.toMatch(/preview/i);
  });
});
