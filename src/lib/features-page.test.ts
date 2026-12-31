import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments, stripTags } from './html-text';
import packSamples from './pack-samples.json';

// /features after the plans block moved to the home page: its heading and paragraph, then the three tools
// ("For wherever you work.", held window by window in home-page.test.ts), the open-source Language Packs in
// every language, and the section to sign up. The open-source section is one component,
// src/components/OpenSourceLanguages.astro, which the education page mounts too: both built pages are held
// to the same markup, so the section cannot drift apart again. Heading levels are held on the three pages
// this move touches.

const root = join(import.meta.dirname, '..', '..');
const built = join(root, '.vercel', 'output', 'static');
const read = (...parts: string[]) => readFileSync(join(root, ...parts), 'utf-8');
const pageFile = (path: string) => join(built, ...path.split('/').filter(Boolean), 'index.html');
const words = (html: string) =>
  stripTags(html)
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const texts = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((match) => words(match[1]!));

const COUNT = packSamples.samples.length;
const HEADING = 'Python in your language';
const INTRO = "With Legesher, code can be fully in your language. Let's explore this whole new world of programming.";
const SECTIONS = ['For wherever you work.', `${COUNT} languages and counting`, 'Start programming in your language'];
const WAYS_TO_HELP = 'Help a language grow';

describe('the open-source section is one component, mounted by both pages', () => {
  const education = read('src', 'pages', 'for', 'education.astro');
  const features = read('src', 'pages', 'features.astro');
  const component = read('src', 'components', 'OpenSourceLanguages.astro');

  it('is written once, in the component, and neither page has a copy', () => {
    expect(component).toMatch(/<section id="open-source"/);
    expect(component).toContain('and counting');
    for (const [name, page] of [['education.astro', education], ['features.astro', features]] as const) {
      expect(page, name).toMatch(/<OpenSourceLanguages\b/);
      expect(page, name).toContain("import OpenSourceLanguages from '@/components/OpenSourceLanguages.astro';");
      expect(page, name).not.toMatch(/id="open-source"|and counting|pack-samples\.json/);
    }
  });

  it('counts its languages from the Language Pack samples, never a typed number', () => {
    expect(COUNT).toBeGreaterThan(50);
    expect(component).toContain("import packSampleData from '@/lib/pack-samples.json';");
    expect(component).not.toMatch(new RegExp(`\\b${COUNT}\\b`));
  });

  // The education page's ways to help go in through the slot; /features passes nothing.
  it("takes what follows the pills from the page: the education page's ways to help, and nothing on /features", () => {
    expect(component.match(/<slot\b/g)).toHaveLength(1);
    expect(component).not.toContain(WAYS_TO_HELP);
    expect(education).toContain(WAYS_TO_HELP);
    expect(features).toMatch(/<OpenSourceLanguages \/>/);
  });
});

const builtSuite = existsSync(pageFile('features')) || process.env.CI ? describe : describe.skip;

builtSuite('the built /features page (needs npm run build)', () => {
  const page = (path: string) => (existsSync(pageFile(path)) ? stripHtmlComments(readFileSync(pageFile(path), 'utf-8')) : '');
  const mainOf = (html: string) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const html = page('features');
  const main = mainOf(html);
  /** The open-source section of a page, from its opening tag to the end of the list of pills. */
  const openSource = (within: string) => {
    const from = within.indexOf('<section id="open-source"');
    expect(from, 'the open-source section').toBeGreaterThan(-1);
    const end = within.indexOf('</ul>', within.lastIndexOf(' data-pack-pill'));
    expect(end, 'the list of pills').toBeGreaterThan(from);
    return { body: within.slice(from, end + '</ul>'.length), rest: within.slice(end + '</ul>'.length, within.indexOf('</section>', end)) };
  };

  it('opens on "Python in your language" as plain words, with its paragraph, and no language menu', () => {
    expect(texts(main, 'h1')).toEqual([HEADING]);
    const opening = main.slice(0, main.indexOf('</section>'));
    expect(texts(opening, 'p')).toEqual([INTRO]);
    expect(opening).not.toMatch(/<button\b|\sdata-menu(?=[\s=>])/);
    expect(html.match(/<meta name="description" content="([^"]*)"/)?.[1]?.replace(/&#39;/g, "'")).toBe(INTRO);
  });

  it('heads its sections in page order: the three tools, the open-source languages, the sign-up', () => {
    expect(texts(main, 'h2')).toEqual(SECTIONS);
    const at = ['id="products"', 'id="open-source"', 'data-cycle'].map((mark) => main.indexOf(mark));
    for (const index of at) expect(index).toBeGreaterThan(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('has no plans block: the plans are on the home page', () => {
    expect(main).not.toMatch(/\sid="plans?(?:-\w+)?"/);
    expect(main).not.toMatch(/\sdata-(?:features|plan-block|dock|switchbar)(?=[\s=>])/);
    expect(mainOf(page(''))).toMatch(/<div\b[^>]*\sid="plans"/);
  });

  it('shows the open-source section exactly as the education page does, down to the last pill', () => {
    const here = openSource(main);
    const there = openSource(mainOf(page('for/education')));
    expect(here.body.length).toBeGreaterThan(1000);
    expect(here.body).toBe(there.body);
    // Only what follows the pills differs: the education page's ways to help.
    expect(words(here.rest)).toBe('');
    expect(texts(there.rest, 'h3')).toEqual([WAYS_TO_HELP]);
  });

  it.each(['features', 'for/education'])('/%s: one window with every language, the first showing, a pill for each, and the script that steps it', (path) => {
    const whole = page(path);
    const { body } = openSource(mainOf(whole));
    expect(texts(body, 'h2')).toEqual([`${COUNT} languages and counting`]);
    expect(body.match(/<figure\b[^>]*\sdata-pack-rotator(?=[\s=>])/g)).toHaveLength(1);
    const panes = [...body.matchAll(/<div\b[^>]*\sdata-pack-pane(?=[\s=>])[^>]*>/g)].map((match) => match[0]);
    expect(panes).toHaveLength(COUNT);
    // Without the script the first language shows and the rest are out of a screen reader's way.
    expect(panes.map((tag) => /class="[^"]*\bis-active\b/.test(tag))).toEqual(panes.map((_, index) => index === 0));
    expect(panes.map((tag) => / aria-hidden="true"/.test(tag))).toEqual(panes.map((_, index) => index > 0));
    const pills = [...body.matchAll(/<button\b[^>]*\sdata-pack-pill(?=[\s=>])[^>]*>([^<]*)<\/button>/g)];
    expect(pills.map((match) => words(match[1]!))).toEqual(packSamples.samples.map((sample) => sample.name));
    for (const [tag] of pills) expect(tag).toContain(' aria-controls="pack-rotator"');
    // The pause button is hidden until the script can run it.
    expect(body).toMatch(/<button\b(?=[^>]*\sdata-pack-toggle(?=[\s=>]))(?=[^>]*\shidden(?=[\s=>]))[^>]*>Pause<\/button>/);
    // The component's script comes with it, once, on each page that mounts it.
    expect(whole.match(/\[data-pack-rotator\]/g)).toHaveLength(1);
  });

  // The home page has the plans block under a level-2 heading, /features opens on its level-1 heading, and the
  // education page takes the open-source section from the component: on each, one level-1 heading, first, and
  // no level skipped on the way down.
  it.each(['', 'features', 'for/education'])('/%s: one level-1 heading, first, and no heading level skipped', (path) => {
    const levels = [...page(path).matchAll(/<h([1-6])\b/g)].map((match) => Number(match[1]));
    expect(levels.length).toBeGreaterThan(3);
    expect(levels[0]).toBe(1);
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    const skipped = levels.flatMap((level, index) => (index > 0 && level > levels[index - 1]! + 1 ? [`h${levels[index - 1]} then h${level} (heading ${index + 1})`] : []));
    expect(skipped).toEqual([]);
  });
});
