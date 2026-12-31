import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments, stripTags } from './html-text';

// The newsletter sign-up is a card at the top of the shared footer (Newsletter.astro, placed by Footer.astro), so it
// is on every page that has that footer and on no other. This holds the built pages to it: one form to a page, each
// id used once, the words as written, and the pieces public/scripts/newsletter.js needs. The words are the site's
// copy; a change to one is made here in the same commit.

const root = join(import.meta.dirname, '..', '..');
const built = join(root, '.vercel', 'output', 'static');
const read = (...parts: string[]) => readFileSync(join(root, ...parts), 'utf-8');
/** Every built page, as its path under the site root ('' is the home page). */
const builtPages = (dir = built): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return builtPages(join(dir, entry.name));
    return entry.name === 'index.html' ? [relative(built, dir).split(sep).join('/')] : [];
  });
const pages = existsSync(built) ? builtPages().sort() : [];
const builtSuite = pages.length > 0 || process.env.CI ? describe : describe.skip;

const html = (path: string) => stripHtmlComments(readFileSync(join(built, ...path.split('/'), 'index.html'), 'utf-8'));
const words = (markup: string) => stripTags(markup).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** Markup without the pieces a screen reader is told to skip: every span with aria-hidden="true" and what it holds. */
const spoken = (markup: string) => markup.replace(/<span\b[^>]*\saria-hidden="true"[^>]*>[^<]*<\/span>/g, '');
/** The shared footer of a page, tags included, or '' where the page has another footer. */
const sharedFooter = (text: string) => text.match(/<footer\b[^>]*\bclass="[^"]*\bsite-footer\b[^"]*"[^>]*>[\s\S]*?<\/footer>/)?.[0] ?? '';
/** The newsletter card: the section with id="newsletter". */
const card = (text: string) => text.match(/<section\b[^>]*\bid="newsletter"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? '';
/** The styles a page ships, joined: the stylesheets it links and the ones the build wrote into the page. */
const sheets = (text: string) =>
  [
    ...[...text.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/([^"]+\.css)"/g)].map(([, href]) => readFileSync(join(built, ...href!.split('/')), 'utf-8')),
    ...[...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]!),
  ].join('\n');
/** The declarations of every rule whose selector matches, outside and inside @media blocks. */
const rules = (css: string, selector: RegExp) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((match) => selector.test(match[1]!.trim())).map((match) => match[2]!);
/** The bodies of the @media blocks for a visitor who asks for reduced motion. */
const reducedMotion = (css: string) => {
  const bodies: string[] = [];
  for (const start of css.matchAll(/@media[^{]*\(prefers-reduced-motion:\s*reduce\)[^{]*\{/g)) {
    let depth = 1;
    let at = start.index + start[0].length;
    const from = at;
    for (; at < css.length && depth > 0; at += 1) {
      if (css[at] === '{') depth += 1;
      if (css[at] === '}') depth -= 1;
    }
    bodies.push(css.slice(from, at - 1));
  }
  return bodies.join('\n');
};

// The ids the card and its form own. Each is on a page once, or not at all.
const IDS = ['newsletter', 'newsletter-heading', 'newsletter-form', 'firstName', 'email', 'form-message'];
const HEADING = 'Join Our Newsletter';
const INTRO =
  'Together, we can create digital bridges connecting all the places your heart calls home. Get Legesher updates and learn about all the ways to help your language grow.';
const CONFIRM =
  'Check your email to confirm your subscription. By subscribing, you agree to receive newsletters. We greatly respect your privacy and you can unsubscribe at any time.';
// The landing page with a short footer of its own.
const OWN_FOOTER = ['for/education'];

builtSuite('the newsletter sign-up in the shared footer (needs npm run build)', () => {
  const withFooter = pages.filter((path) => sharedFooter(html(path)) !== '');

  it('reads the pages, and only the landing page with its own footer is without the shared one', () => {
    expect(withFooter.length).toBeGreaterThanOrEqual(10);
    expect(withFooter).toEqual(expect.arrayContaining(['', 'pricing', 'features', 'products/cli', 'terms']));
    expect(pages.filter((path) => !withFooter.includes(path))).toEqual(OWN_FOOTER);
  });

  it.each(pages)('/%s: one newsletter form at the top of the shared footer, or none, and no id twice', (path) => {
    const text = html(path);
    const forms = text.match(/<form\b[^>]*\bid="newsletter-form"/g) ?? [];
    const scripts = text.match(/<script\b[^>]*\bsrc="\/scripts\/newsletter\.js"/g) ?? [];
    if (!withFooter.includes(path)) {
      expect(forms, 'a page without the shared footer has no newsletter form').toEqual([]);
      expect(scripts).toEqual([]);
      for (const id of IDS) expect(text, `id="${id}"`).not.toContain(`id="${id}"`);
      expect(words(spoken(text))).not.toContain(HEADING);
      return;
    }
    expect(forms).toHaveLength(1);
    expect(scripts).toHaveLength(1);
    for (const id of IDS) expect(text.split(`id="${id}"`).length - 1, `id="${id}"`).toBe(1);
    // Every id on the page, the card's and any other, is used once.
    const ids = [...text.matchAll(/<[a-zA-Z][^>]*?\sid="([^"]*)"/g)].map((match) => match[1]!);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    // The card is in the footer, before its links, and not in the page's own content.
    const footer = sharedFooter(text);
    expect(card(footer)).not.toBe('');
    expect(card(footer)).toContain('id="newsletter-form"');
    expect(footer.indexOf('id="newsletter"')).toBeLessThan(footer.indexOf('aria-label="Footer"'));
    const main = text.slice(text.indexOf('<main'), text.indexOf('</main>'));
    expect(main).not.toContain('id="newsletter');
    // The heading is read as it is said, so the letter inside it does not hide it from this check.
    expect(words(spoken(footer)), 'the heading is in the footer').toContain(HEADING);
    expect(words(spoken(main)), 'and not in the page\'s own content').not.toContain(HEADING);
  });

  describe('the card', () => {
    const page = () => html('');
    const body = () => card(page());

    it('says its words: the heading, the two sentences, the two fields, Subscribe and the confirm paragraph', () => {
      expect(body()).toMatch(/<section\b[^>]*\baria-labelledby="newsletter-heading"/);
      // The heading as a screen reader says it: the letter on its last word is for the eye only.
      expect(words(spoken(body().match(/<h2\b[^>]*\bid="newsletter-heading"[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''))).toBe(HEADING);
      expect(words(body().match(/<\/h2>\s*<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '')).toBe(INTRO);
      const labels = [...body().matchAll(/<label\b[^>]*\bfor="([^"]*)"[^>]*>([\s\S]*?)<\/label>/g)].map((match) => [match[1], words(match[2]!)]);
      expect(labels).toEqual([['firstName', 'First Name *'], ['email', 'Email Address *']]);
      expect([...body().matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((match) => words(match[1]!))).toEqual(['Subscribe']);
      expect(words(body().match(/<p\b[^>]*\bid="form-message"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '')).toBe(CONFIRM);
    });

    it('is the same on every page that has it', () => {
      for (const path of withFooter) expect(card(html(path)).replace(/\s+/g, ' '), `/${path}`).toBe(body().replace(/\s+/g, ' '));
    });

    it('keeps the fields the sign-up script and the endpoint read', () => {
      const inputs = [...body().matchAll(/<input\b[^>]*>/g)].map((match) => match[0]);
      const named = (name: string) => inputs.find((tag) => tag.includes(`name="${name}"`)) ?? '';
      expect(inputs).toHaveLength(3);
      expect(named('firstName')).toMatch(/\bid="firstName"/);
      expect(named('firstName')).toMatch(/\stype="text"/);
      expect(named('firstName')).toMatch(/\srequired(?=[\s=/>])/);
      expect(named('email')).toMatch(/\bid="email"/);
      expect(named('email')).toMatch(/\stype="email"/);
      expect(named('email')).toMatch(/\srequired(?=[\s=/>])/);
      // The honeypot: out of sight, out of the keyboard's way and hidden from a screen reader.
      expect(named('website')).toMatch(/\stabindex="-1"/);
      expect(named('website')).toMatch(/\saria-hidden="true"/);
      expect(body()).toMatch(/<button\b[^>]*\stype="submit"/);
      // The script finds the form and the message by these ids.
      const script = read('public', 'scripts', 'newsletter.js');
      for (const id of ['newsletter-form', 'form-message']) expect(script).toContain(`getElementById('${id}')`);
      for (const name of ['email', 'firstName', 'website']) expect(script).toContain(`formData.get('${name}')`);
    });

    it('draws the letter for the eye only, as a small mark raised past the end of the word "Newsletter"', () => {
      const heading = body().match(/<h2\b[^>]*\bid="newsletter-heading"[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '';
      // The word and its mark are one piece, with nothing between them, so the mark goes with the word when the
      // heading takes a second line.
      const marked = heading.match(/^\s*Join Our\s+<span\b([^>]*)>Newsletter<span\b([^>]*)>💌<\/span><\/span>\s*$/);
      expect(marked, 'the heading as "Join Our", then one span that holds the word "Newsletter" and the letter').not.toBeNull();
      const [, word, letter] = marked!;
      expect(word, 'the span around the word').toMatch(/\bclass="[^"]*\bnewsletter-word\b/);
      expect(letter, 'the letter is hidden from a screen reader').toMatch(/\saria-hidden="true"/);
      expect(letter, 'the letter').toMatch(/\bclass="[^"]*\bnewsletter-letter\b/);
      expect(page().split('💌'), 'one letter on the page').toHaveLength(2);
      const css = sheets(page());
      const held = rules(css, /^\.newsletter-word\b/).join(';');
      expect(held, 'the word is what the letter is placed against').toMatch(/(?:^|;)position:relative(?:;|$)/);
      expect(held, 'the word is not broken across lines').toMatch(/(?:^|;)white-space:nowrap(?:;|$)/);
      const placed = rules(css, /^\.newsletter-letter\b/).join(';');
      expect(placed, 'out of the line, so it takes no room in the heading and cannot push a word down').toMatch(/(?:^|;)position:absolute(?:;|$)/);
      expect(placed, 'past the end of the word, whichever way the writing runs').toMatch(/(?:^|;)inset-inline-start:100%(?:;|$)/);
      expect(placed, 'no side named by left or right, which would not follow the writing').not.toMatch(/(?:^|;)(?:left|right|margin-left|margin-right|inset):/);
      expect(placed, 'raised above the top of the line').toMatch(/(?:^|;)top:-(?:\d*\.)?\d+em(?:;|$)/);
      expect(placed, 'smaller than the heading it sits on').toMatch(/(?:^|;)font-size:\.\d+em(?:;|$)/);
    });

    it('moves the letter, and stills it for a visitor who asks for reduced motion', () => {
      const css = sheets(page());
      const moving = rules(css, /^\.newsletter-letter\b/).filter((declarations) => /(?:^|;)animation:/.test(declarations));
      expect(moving.length, 'a rule that moves the letter').toBeGreaterThan(0);
      expect(moving.join(';'), 'the letter moves by the newsletter-letter keyframes').toMatch(/(?:^|;)animation:[^;]*\bnewsletter-letter\b/);
      const still = rules(reducedMotion(css), /^\.newsletter-letter\b/);
      expect(still.length, 'a rule for the letter under prefers-reduced-motion: reduce').toBeGreaterThan(0);
      expect(still.join(';'), 'the letter under prefers-reduced-motion: reduce').toMatch(/(?:^|;)animation:none(?:;|$)/);
      // No inline style and no handler: the page's Content-Security-Policy would refuse both.
      expect(body()).not.toMatch(/\s(?:style|on[a-z]+)=/);
    });

    it('sets the confirm paragraph at 11px by its id, so the size holds when the script changes its classes', () => {
      const css = sheets(page());
      const sized = rules(css, /^#form-message(?:\[[^\]]*\])?$/).join(';');
      expect(sized, 'a font-size on #form-message alone, with no class in the selector').toMatch(/(?:^|;)font-size:\.6875rem(?:;|$)/);
    });

    it('keeps an error at the size the script names for it, the 14px of text-sm, and not the 11px of the confirm paragraph', () => {
      const script = read('public', 'scripts', 'newsletter.js');
      const css = sheets(page());
      const set = [...script.matchAll(/messageElement\.className = '([^']*)'/g)].map((match) => match[1]!.split(/\s+/));
      const stateRule = (state: string) => rules(css, new RegExp(`^#form-message(?:\\[[^\\]]*\\])?\\.${state}(?:\\[[^\\]]*\\])?$`)).join(';');
      // An error state is one the stylesheet colours with the error ink.
      const errors = [...new Set(set.flat().filter((cls) => /^text-[a-z]+-\d+$/.test(cls)))].filter((state) => /(?:^|;)color:rgb\(var\(--error\)\)/.test(stateRule(state)));
      expect(errors, 'the script has an error state').not.toEqual([]);
      const named = rules(css, /^\.text-sm$/).join(';');
      const size = named.match(/(?:^|;)font-size:([^;]+)/)?.[1];
      const leading = named.match(/(?:^|;)line-height:([^;]+)/)?.[1];
      expect(size, 'the size of text-sm').toBe('.875rem');
      expect(leading, 'the line height of text-sm').toBe('1.25rem');
      for (const state of errors) {
        // The script names the size beside the state, and the id's own 11px would win over that class, so the state's
        // rule on the id says the size again.
        for (const classes of set.filter((list) => list.includes(state))) expect(classes, `the classes set with ${state}`).toContain('text-sm');
        expect(stateRule(state), `.${state} on the message`).toMatch(new RegExp(`(?:^|;)font-size:${size!.replace('.', '\\.')}(?:;|$)`));
        expect(stateRule(state), `.${state} on the message`).toMatch(new RegExp(`(?:^|;)line-height:${leading!.replace('.', '\\.')}(?:;|$)`));
      }
    });

    it('is a polite live region, read whole, so a screen reader is told what the form reports', () => {
      const tag = body().match(/<p\b[^>]*\bid="form-message"[^>]*>/)?.[0] ?? '';
      expect(tag, 'the message paragraph').not.toBe('');
      expect(tag, 'told when the visitor is free, not over what is being read').toMatch(/\saria-live="polite"/);
      expect(tag, 'read as one piece').toMatch(/\saria-atomic="true"/);
      expect(tag, 'no role that would cut in').not.toMatch(/\srole="alert"/);
      // One live region in the card: two would say the same report twice.
      expect(body().match(/\s(?:aria-live=|role="(?:status|alert|log)")/g) ?? []).toHaveLength(1);
    });

    // The paragraph is small, so each colour it can take is held to 4.5:1 against the card, as written and after the
    // script reports: light, dark by the device's setting and dark by the visitor's choice.
    describe('the confirm paragraph against the card', () => {
      const tokens = read('src', 'styles', 'globals.css');
      const values = (token: string) => [...tokens.matchAll(new RegExp(`--${token}:\\s*(\\d+) (\\d+) (\\d+);`, 'g'))].map((match) => match.slice(1, 4).map(Number));
      const light = (rgb: number[]) => {
        const [r, g, b] = rgb.map((channel) => (channel / 255 <= 0.03928 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const contrast = (one: number[], other: number[]) => (Math.max(light(one), light(other)) + 0.05) / (Math.min(light(one), light(other)) + 0.05);
      /** The tokens the built rules give the paragraph: its own class as written, and each state the script sets. */
      const inks = () => {
        const css = sheets(page());
        const written = body().match(/<p\b[^>]*\bid="form-message"[^>]*\bclass="([^"]*)"/)?.[1] ?? '';
        const named = [...rules(css, /^#form-message(?:\[[^\]]*\])?\.text-[a-z]+-\d+(?:\[[^\]]*\])?$/).join(';').matchAll(/color:rgb\(var\(--([a-z-]+)\)\)/g)].map((match) => match[1]!);
        return { written, named: [...new Set(named)].sort() };
      };

      it('is written in the quiet ink, sits on the surface, and the script can give it two more inks', () => {
        expect(inks().written.split(/\s+/)).toContain('text-ink-subtle');
        expect(card(page())).toMatch(/<section\b[^>]*\bclass="[^"]*\bbg-surface\b/);
        expect(inks().named).toEqual(['check-ink', 'error', 'ink-subtle']);
        // The card is above the footer's band, not on it, so the band's own tokens do not reach it.
        const footer = sharedFooter(page());
        expect(footer.slice(0, footer.indexOf('id="newsletter"'))).not.toMatch(/\bclass="[^"]*\bon-band\b/);
      });

      it.each(['ink-subtle', 'check-ink', 'error'])('--%s is 4.5:1 or more on --surface in light and in both darks', (ink) => {
        // The first three values of a token are the page's: light, dark by the device, dark by choice. A fourth, where
        // there is one, is the band's (.on-band), which the card is not on.
        const grounds = values('surface');
        const colours = values(ink).slice(0, 3);
        expect(grounds, 'light, dark by the device, dark by choice').toHaveLength(3);
        expect(colours, `--${ink}: light, dark by the device, dark by choice`).toHaveLength(3);
        expect(colours[1], 'the two darks agree').toEqual(colours[2]);
        colours.forEach((colour, theme) => expect(contrast(colour, grounds[theme]!), `--${ink} in theme ${theme}`).toBeGreaterThanOrEqual(4.5));
      });
    });

    it('ships a colour for every state the script puts on the message', () => {
      const script = read('public', 'scripts', 'newsletter.js');
      const states = [...script.matchAll(/messageElement\.className = '([^']*)'/g)].flatMap((match) => match[1]!.split(/\s+/)).filter((cls) => /^text-[a-z]+-\d+$/.test(cls));
      expect([...new Set(states)].sort()).toEqual(['text-blue-600', 'text-green-600', 'text-red-600']);
      const css = sheets(page());
      for (const state of new Set(states)) {
        const coloured = rules(css, new RegExp(`^#form-message(?:\\[[^\\]]*\\])?\\.${state}(?:\\[[^\\]]*\\])?$`)).join(';');
        expect(coloured, `a colour for .${state} on the message`).toMatch(/(?:^|;)color:rgb\(var\(--[a-z-]+\)\)/);
      }
    });
  });
});

// The script writes its report into the message paragraph, which is a live region, so every write is said. This runs
// the script against a stand-in page and holds each result to one write: the line while it works, then the result.
describe('public/scripts/newsletter.js, what it writes into the message', () => {
  const source = read('public', 'scripts', 'newsletter.js');
  const WORKING = 'Processing your subscription...';
  const REFUSED = 'Please enter a valid email address.';

  async function submit(outcome: 'subscribed' | 'refused' | 'unreachable') {
    const said: string[] = [];
    const touched = new Set<string>();
    const message = new Proxy<Record<string, unknown>>(
      {},
      {
        set(target, prop: string, value) {
          touched.add(prop);
          if (prop === 'textContent') said.push(String(value));
          target[prop] = value;
          return true;
        },
        get(target, prop: string) {
          if (!(prop in target)) touched.add(prop);
          return target[prop];
        },
      },
    );
    class HTMLFormElement {
      listeners: Record<string, (e: unknown) => Promise<void>> = {};
      button = { disabled: false, textContent: 'Subscribe' };
      addEventListener(type: string, fn: (e: unknown) => Promise<void>) {
        this.listeners[type] = fn;
      }
      querySelector() {
        return this.button;
      }
      reset() {}
    }
    const form = new HTMLFormElement();
    const fields: Record<string, string> = { email: 'reader@example.invalid', firstName: 'Reader', website: '' };
    runInNewContext(source, {
      document: { getElementById: (id: string) => (id === 'newsletter-form' ? form : id === 'form-message' ? message : null) },
      window: { location: { search: '' } },
      HTMLFormElement,
      FormData: class {
        get(name: string) {
          return fields[name] ?? null;
        }
      },
      URLSearchParams,
      fetch: async () => {
        if (outcome === 'unreachable') throw new Error('no network');
        return { ok: outcome === 'subscribed', json: async () => (outcome === 'refused' ? { message: REFUSED } : {}) };
      },
    });
    await form.listeners.submit!({ preventDefault() {}, target: form });
    return { said, touched, classes: String(message.className) };
  }

  it.each([
    ['subscribed', 'Check your email to confirm your subscription!', 'text-green-600'],
    ['refused', REFUSED, 'text-red-600'],
    ['unreachable', 'An error occurred. Please try again.', 'text-red-600'],
  ] as const)('%s: the line while it works, then the result, each written once', async (outcome, result, state) => {
    const { said, touched, classes } = await submit(outcome);
    expect(said).toEqual([WORKING, result]);
    expect(classes.split(/\s+/)).toContain(state);
    // The script sets the words and the classes and nothing else, so the paragraph keeps the attributes that make it
    // a live region.
    expect([...touched].sort()).toEqual(['className', 'textContent']);
  });
});
