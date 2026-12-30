import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments, stripTags } from './html-text';
import { LINKS } from './links';
import { SUPPORTED_LANGUAGES_DOC } from './pricing';
import { API } from './products/api';
import { CLI } from './products/cli';
import { CONVERSATIONS, MCP } from './products/mcp';
import { requestView, type CodeFieldView } from './products/request-view';
import { showsRequests } from './products/types';

// The home page's sections below the hero: their headings, their words, the three small windows of the Products
// section and the script that plays them once. The words are the ones the home page was approved with; a change to
// one is a change to the page's copy and is made here in the same commit.

const root = join(import.meta.dirname, '..', '..');
const built = join(root, '.vercel', 'output', 'static');
const read = (...parts: string[]) => readFileSync(join(root, ...parts), 'utf-8');
const builtPage = (path: string) => join(built, ...path.split('/'), 'index.html').replace(/\/\/index\.html$/, '/index.html');
const ENTITIES: Record<string, string> = { '&quot;': '"', '&#34;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' };
/** What a reader gets from a piece of markup: its text, with one space wherever the markup has any. */
const words = (html: string) =>
  stripTags(html)
    .replace(/&(?:quot|lt|gt|amp|#34|#39);/g, (entity) => ENTITIES[entity]!)
    .replace(/\s+/g, ' ')
    .trim();
/** The text of every element with this tag name, in page order. */
const texts = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((match) => words(match[1]!));

const PRODUCTS = [
  { demo: 'cli', name: 'Legesher CLI', text: 'Python in your language, from your terminal.', label: 'Explore the CLI', href: '/products/cli' },
  { demo: 'api', name: 'Legesher Bridge API', text: 'Python in your language, for whatever you build.', label: 'Explore the API', href: '/products/api' },
  { demo: 'mcp', name: 'Legesher MCP server', text: 'Python in your language, with your AI assistant.', label: 'Explore the MCP server', href: '/products/mcp' },
];
const FIVE_TITLE = "Legesher's Localization Layer";
const FIVE = [
  ['Creation', 'Write code in your own language, and understand what went wrong when it breaks. Your program runs the same way.'],
  ['Education', 'Students learn programming concepts in their native language, with examples from their own culture and context.'],
  ['Research', 'We study how code in your language can help AI models reflect each culture, with communities helping to build them.'],
  ['Innovation', 'Build for the needs you see around you, with solutions that start from a foundation that supports your language.'],
  ['Collaboration', "Work on the same codebase in different languages and still understand each other's contributions."],
];
const CLOSING = 'Legesher is a movement to rewrite who gets to build the digital future';
const SIGN_UP = 'Start Building in Your Language';
const HEADER_SIGN_UP = 'Get Started';

const homeFile = builtPage('');
const builtSuite = existsSync(homeFile) || process.env.CI ? describe : describe.skip;

builtSuite('the built home page below the hero (needs npm run build)', () => {
  const html = existsSync(homeFile) ? stripHtmlComments(readFileSync(homeFile, 'utf-8')) : '';
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  /** The section that names this heading as its label, tags included. */
  const section = (heading: string) => {
    const from = main.indexOf(`aria-labelledby="${heading}"`);
    expect(from, `a section labelled by #${heading}`).toBeGreaterThan(-1);
    const start = main.lastIndexOf('<section', from);
    return main.slice(start, main.indexOf('</section>', from) + '</section>'.length);
  };
  const products = () => section('home-products-heading');
  const five = () => section('home-features-heading');
  const closing = () => section('home-closing-heading');
  const codeIn = () => main.slice(main.indexOf('language-cycler'), main.indexOf('<section', main.indexOf('language-cycler')));

  it('has one top-level heading, and its sections are headed in page order', () => {
    expect(texts(main, 'h1')).toEqual(['Technology finally speaks our language']);
    const headings = texts(main, 'h2');
    const wanted = ['Code in + build the future.', 'Legesher, however you work', FIVE_TITLE, CLOSING];
    expect(headings.filter((heading) => wanted.includes(heading))).toEqual(wanted);
  });

  it('ends the "Code in" block on one text link to the supported languages, and no button', () => {
    const block = codeIn();
    const links = [...block.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({ tag: match[1]!, text: words(match[2]!) }));
    expect(links.map(({ text }) => text)).toEqual(['See the supported languages']);
    expect(links[0]!.tag).toContain(`href="${SUPPORTED_LANGUAGES_DOC}"`);
    expect(links[0]!.tag).not.toMatch(/class="[^"]*\bbtn\b/);
    expect(block).not.toMatch(/<button\b/);
  });

  describe('the Products section', () => {
    const items = () => [...products().matchAll(/<li\b[^>]*\sdata-product="([^"]*)"[^>]*>([\s\S]*?)<\/li>/g)].map((match) => ({ href: match[1]!, body: match[2]! }));
    const windowOf = (demo: string) => {
      const body = products();
      const from = body.indexOf(`data-demo="${demo}"`);
      expect(from, `the ${demo} window`).toBeGreaterThan(-1);
      return body.slice(body.lastIndexOf('<figure', from), body.indexOf('</figure>', from));
    };

    it('shows each product as one window with its name, its line and its link under it', () => {
      expect(items().map(({ href }) => href)).toEqual(PRODUCTS.map(({ href }) => href));
      items().forEach(({ body }, index) => {
        const product = PRODUCTS[index]!;
        expect(body.match(/<figure\b[^>]*\sdata-demo="(\w+)"/g), product.name).toHaveLength(1);
        expect(body).toContain(`data-demo="${product.demo}"`);
        expect(body.indexOf('</figure>'), `${product.name}: the window stands over the words`).toBeLessThan(body.indexOf('<h3'));
        expect(texts(body, 'h3')).toEqual([product.name]);
        expect(words(body.slice(body.indexOf('</h3>')))).toBe(`${product.text} ${product.label}`);
        expect(body).toMatch(new RegExp(`<a href="${product.href}"[^>]*>${product.label}</a>`));
      });
    });

    it('CLI: the window is the last run of the CLI page\'s first terminal, command and output', () => {
      if (showsRequests(CLI)) throw new Error('the CLI page has no terminal recording');
      const steps = CLI.recording.sessions[CLI.hero.session]!.steps;
      const run = steps[steps.length - 1]!;
      const lines = [...windowOf('cli').matchAll(/<div class="[^"]*"[^>]*\sdata-beat[^>]*>([\s\S]*?)<\/div>/g)].map((match) => words(match[1]!));
      expect(lines).toEqual([`$ ${run.command}`, ...run.output.split('\n').map((line) => line.trim())]);
      // The title bar names the file the command runs.
      expect(windowOf('cli').match(/<span class="[^"]*\btruncate\b[^"]*"[^>]*>([^<]*)<\/span>/)?.[1]).toBe(run.command.split(' ').find((word) => word.endsWith('.py')));
    });

    it('API: the window is the recorded request and its reply, each in its language and direction', () => {
      const exchange = API.requests.exchanges[API.hero.request]!;
      const view = requestView(exchange, API.drawings[API.hero.request]!);
      const code = (fields: typeof view.request) => fields.find((field): field is CodeFieldView => field.kind === 'code')!;
      const shown = [...windowOf('api').matchAll(/<div class="[^"]*\bbg-win-deep\b[^"]*" lang="([^"]*)" dir="([^"]*)">([\s\S]*?)<\/div>\s*<\/div>/g)];
      expect(shown.map((match) => ({ lang: match[1], dir: match[2], text: words(match[3]!) }))).toEqual(
        [code(view.request), code(view.response)].map((field) => ({ lang: field.lang, dir: field.dir, text: field.lines.map((line) => line.map((part) => part.text).join('')).join(' ') })),
      );
      const bar = windowOf('api');
      expect(words(bar.slice(bar.indexOf('<p'), bar.indexOf('</p>')))).toBe(`${exchange.request.method} ${exchange.request.path}`);
      expect(words(bar)).toContain(`status ${exchange.response.status}`);
      expect(texts(bar, 'figcaption')).toEqual([`${exchange.label}.`]);
    });

    it('MCP server: the window is what the person asked, in their language, and the first thing Legesher did', () => {
      const conversation = CONVERSATIONS[0]!;
      const check = conversation.ask.checks.find((entry) => entry.ok) ?? conversation.ask.checks[0]!;
      const body = windowOf('mcp');
      expect(body).toContain(`lang="${conversation.language.code}" dir="${conversation.language.dir}">${conversation.ask.prompt}</p>`);
      expect(words(body)).toBe(`${MCP.window.assistant} A person writes: ${conversation.ask.prompt} Legesher ${check.text.replaceAll('`', '')}`);
    });

    it('is whole without its script: nothing in the built row is hidden or waiting to be shown', () => {
      const row = products();
      expect(row).toMatch(/<ul\b[^>]*\sdata-product-demos(?=[\s>])/);
      for (const attribute of ['data-armed', 'data-shown', 'hidden', 'inert', 'style']) expect(row, attribute).not.toMatch(new RegExp(`\\s${attribute}(?=[\\s=>])`));
      // In the stylesheet a line is see-through only while the script has the row armed.
      const css = read('src', 'components', 'Products.astro').split('<style')[1]!;
      const hiding = [...css.matchAll(/([^{}]+)\{[^{}]*\bopacity:\s*0\b[^{}]*\}/g)].map((match) => match[1]!.trim());
      expect(hiding.length).toBeGreaterThan(0);
      for (const selector of hiding) expect(selector).toContain('[data-product-demos][data-armed]');
    });
  });

  describe('the five', () => {
    it('have their own section heading, and each its own heading under it', () => {
      const body = five();
      expect(body).toMatch(/<section id="features"/);
      expect(texts(body, 'h2')).toEqual([FIVE_TITLE]);
      expect(body).toMatch(/<h2 id="home-features-heading"/);
      expect(texts(body, 'h3')).toEqual(FIVE.map(([title]) => title));
    });

    it('say the approved words, one row each, with the way on for teachers under Education', () => {
      const rows = [...five().matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => match[1]!);
      expect(rows).toHaveLength(FIVE.length);
      rows.forEach((row, index) => {
        const [title, sentence] = FIVE[index]!;
        const more = title === 'Education' ? ' Teaching? See Legesher for Education' : '';
        expect(words(row)).toBe(`${title} ${sentence}${more}`);
        // Each drawing is there twice, once for each theme, and says nothing to a screen reader.
        expect(row.match(/<img\b[^>]*\salt=""[^>]*>/g), title).toHaveLength(2);
      });
      expect(five()).toMatch(/<a href="\/for\/education"[^>]*>See Legesher for Education<\/a>/);
    });
  });

  describe('the closing section', () => {
    it('stands on the pale cyan wash, not on a dark band', () => {
      const tag = closing().slice(0, closing().indexOf('>') + 1);
      expect(tag).toMatch(/class="[^"]*\bbg-wash-cyan\b/);
      expect(closing()).not.toMatch(/(?:^|[\s"])(?:on-band|[a-z]+-band(?:-[a-z-]+)?)(?=[\s"])/);
    });

    it('is its line, the main action to sign-up and a link to the plans, before the newsletter', () => {
      const body = closing();
      expect(texts(body, 'h2')).toEqual([CLOSING]);
      const links = [...body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({ tag: match[1]!, text: words(match[2]!) }));
      expect(links.map(({ text }) => text)).toEqual([SIGN_UP, 'See plans']);
      expect(links[0]!.tag).toContain(`href="${LINKS.appSignup}"`);
      expect(links[0]!.tag).toMatch(/class="[^"]*\bbtn-main\b/);
      expect(links[1]!.tag).toContain('href="/pricing"');
      expect(main.indexOf('aria-labelledby="home-closing-heading"')).toBeGreaterThan(main.indexOf('aria-labelledby="home-features-heading"'));
      expect(main.indexOf('Join Our Newsletter')).toBeGreaterThan(main.indexOf('aria-labelledby="home-closing-heading"'));
    });
  });
});

// ------------------------------------------------------ the sign-up buttons

// Two labels: Get Started in the header, on every page, and one label on a page's own button.
const SIGN_UP_PAGES = ['', 'products/cli', 'products/api', 'products/mcp', 'pricing', 'features'];

builtSuite('the sign-up buttons (needs npm run build)', () => {
  it.each(SIGN_UP_PAGES)('/%s: the header says Get Started, and the page\'s own button says Start Building in Your Language', (path) => {
    const html = stripHtmlComments(readFileSync(builtPage(path), 'utf-8'));
    const buttons = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
      .map((match) => ({ tag: match[1]!, text: words(match[2]!) }))
      .filter(({ tag }) => tag.includes(`href="${LINKS.appSignup}`) && /class="[^"]*(?<![\w-])btn(?![\w-])/.test(tag));
    const header = buttons.filter(({ tag }) => /\bbtn-signup\b/.test(tag));
    const own = buttons.filter(({ tag }) => !/\bbtn-signup\b/.test(tag));
    expect(header.length, 'the header button').toBeGreaterThan(0);
    expect(own.length, "the page's own button").toBeGreaterThan(0);
    expect([...new Set(header.map(({ text }) => text))]).toEqual([HEADER_SIGN_UP]);
    expect([...new Set(own.map(({ text }) => text))]).toEqual([SIGN_UP]);
  });

  it('the Legesher Bridge API page is described with the words of its headline', () => {
    expect(API.meta.description).toContain('to whatever you build.');
    expect(API.meta.description).not.toContain('your own app');
    const html = readFileSync(builtPage('products/api'), 'utf-8');
    const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
    expect(words(description)).toBe(API.meta.description);
  });
});

// --------------------------------------------------------- the play-once script

/** A stand-in for the row and its lines, enough for public/scripts/product-demos.js to run against. */
function standIn({ reduce = false, observer = true }: { reduce?: boolean; observer?: boolean } = {}) {
  type Node = { className: string; textContent: string; children: Node[]; attributes: Map<string, string>; previousSibling?: Node };
  const node = (textContent = ''): Node => ({ className: '', textContent, children: [], attributes: new Map() });
  const element = (self: Node, typed?: Node) => ({
    self,
    getAttribute: (name: string) => self.attributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => void self.attributes.set(name, value),
    removeAttribute: (name: string) => void self.attributes.delete(name),
    querySelector: (selector: string) => (selector === '[data-typed]' && typed ? typedElement(typed) : null),
  });
  const typedElement = (self: Node) => ({
    get textContent() {
      return self.children.length ? self.children.map((child) => child.textContent).join('') : self.textContent;
    },
    set textContent(value: string) {
      self.textContent = value;
      self.children = [];
    },
    appendChild(child: Node) {
      child.previousSibling = self.children[self.children.length - 1];
      self.children.push(child);
    },
  });
  const typed = node('legesher run greet_ar.py --lang ar');
  const beats = [node(), node(), node()];
  beats[1]!.attributes.set('data-wait', '90');
  const row = node();
  const timers: (() => void)[] = [];
  const observed: { callback: (entries: { isIntersecting: boolean }[]) => void; connected: boolean }[] = [];
  const rowElement = {
    ...element(row),
    querySelectorAll: (selector: string) => {
      if (selector === '[data-beat]') return beats.map((beat, index) => element(beat, index === 0 ? typed : undefined));
      if (selector === '.pd-rest') return typed.children.filter((child) => child.className === 'pd-rest');
      return [];
    },
  };
  const context: Record<string, unknown> = {
    document: {
      querySelectorAll: (selector: string) => (selector === '[data-product-demos]' ? [rowElement] : []),
      createElement: () => node(),
    },
    window: { matchMedia: () => ({ matches: reduce, addEventListener: () => {} }) },
    setTimeout: (callback: () => void) => timers.push(callback),
    Number,
    Array,
  };
  if (observer) {
    context.IntersectionObserver = class {
      private entry: (typeof observed)[number];
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        this.entry = { callback, connected: false };
        observed.push(this.entry);
      }
      observe() {
        this.entry.connected = true;
      }
      disconnect() {
        this.entry.connected = false;
      }
    };
    (context.window as Record<string, unknown>).IntersectionObserver = context.IntersectionObserver;
  }
  runInNewContext(read('public', 'scripts', 'product-demos.js'), context);
  const settle = () => {
    for (let rounds = 0; timers.length && rounds < 1000; rounds += 1) timers.shift()!();
  };
  const shownBeats = () => beats.filter((beat) => beat.attributes.has('data-shown')).length;
  const typedText = () => typed.children.filter((child) => child.className !== 'pd-rest').map((child) => child.textContent).join('') || (typed.children.length ? '' : typed.textContent);
  return { row, typed, observed, timers, settle, shownBeats, typedText };
}

describe('public/scripts/product-demos.js', () => {
  it('leaves the windows whole for a visitor who asks for reduced motion', () => {
    const page = standIn({ reduce: true });
    expect([...page.row.attributes.keys()]).toEqual([]);
    expect(page.observed).toEqual([]);
    expect(page.typedText()).toBe('legesher run greet_ar.py --lang ar');
  });

  it('leaves the windows whole where the browser cannot tell it when the row is on screen', () => {
    const page = standIn({ observer: false });
    expect([...page.row.attributes.keys()]).toEqual([]);
    expect(page.typedText()).toBe('legesher run greet_ar.py --lang ar');
  });

  it('waits for the row to be on screen, plays every line once to the end, and stops watching', () => {
    const page = standIn();
    expect(page.row.attributes.has('data-armed')).toBe(true);
    expect(page.observed).toHaveLength(1);
    expect(page.observed[0]!.connected).toBe(true);
    // Off screen: nothing starts.
    page.observed[0]!.callback([{ isIntersecting: false }]);
    page.settle();
    expect(page.shownBeats()).toBe(0);
    expect(page.typedText()).toBe('');
    // On screen: it plays through, and it is not watching any more, so it cannot play twice.
    page.observed[0]!.callback([{ isIntersecting: true }]);
    expect(page.observed[0]!.connected).toBe(false);
    page.settle();
    expect(page.shownBeats()).toBe(3);
    expect(page.typedText()).toBe('legesher run greet_ar.py --lang ar');
    expect(page.timers).toEqual([]);
  });

  it('has no loop and no pause control to need', () => {
    const script = read('public', 'scripts', 'product-demos.js');
    expect(script).not.toMatch(/setInterval|requestAnimationFrame/);
    expect(read('src', 'components', 'Products.astro')).not.toMatch(/<button\b/);
  });
});
