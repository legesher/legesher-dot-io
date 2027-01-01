import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { contrast, lightestGround, over, svgColours, tokenValues, type Rgb } from './band-ground';
import { stripHtmlComments, stripTags } from './html-text';

// The newsletter sign-up is a section of its own, straight above the shared footer (Newsletter.astro, written there
// by Footer.astro), so it is on every page that has that footer and on no other. It stands on a charcoal band of
// keyboard keys, dark in both themes, with no card. This holds the built pages to it: one form to a page, each id used
// once, the band outside the footer and the page's own content, the words as written, the pieces
// public/scripts/newsletter.js needs, the band's ground, and every ink it can take to 4.5:1 or more against the band
// where a key shows through. What the footer itself holds is in footer-parts.test.ts. The words are the site's copy; a
// change to one is made here in the same commit.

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
/** The newsletter band: the section with id="newsletter". */
const band = (text: string) => text.match(/<section\b[^>]*\bid="newsletter"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? '';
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

// The ids the band and its form own. Each is on a page once, or not at all.
const IDS = ['newsletter', 'newsletter-heading', 'newsletter-form', 'firstName', 'email', 'form-message'];
const HEADING = 'Join Our Newsletter';
const INTRO =
  'Together, we can create digital bridges connecting all the places your heart calls home. Get Legesher updates and learn about all the ways to help your language grow.';
const CONFIRM =
  'Check your email to confirm your subscription. By subscribing, you agree to receive newsletters. We greatly respect your privacy and you can unsubscribe at any time.';
// The landing page with a short footer of its own.
const OWN_FOOTER = ['for/education'];

builtSuite('the newsletter band above the shared footer (needs npm run build)', () => {
  const withFooter = pages.filter((path) => sharedFooter(html(path)) !== '');

  it('reads the pages, and only the landing page with its own footer is without the shared one', () => {
    expect(withFooter.length).toBeGreaterThanOrEqual(10);
    expect(withFooter).toEqual(expect.arrayContaining(['', 'pricing', 'features', 'products/cli', 'terms']));
    expect(pages.filter((path) => !withFooter.includes(path))).toEqual(OWN_FOOTER);
  });

  it.each(pages)('/%s: one newsletter form, in the band straight above the shared footer, or none, and no id twice', (path) => {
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
    // Every id on the page, the band's and any other, is used once.
    const ids = [...text.matchAll(/<[a-zA-Z][^>]*?\sid="([^"]*)"/g)].map((match) => match[1]!);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    // The band is between the page's own content and the footer, in neither, with nothing else between them.
    const footer = sharedFooter(text);
    const main = text.slice(text.indexOf('<main'), text.indexOf('</main>') + '</main>'.length);
    const section = band(text);
    expect(section).toContain('id="newsletter-form"');
    expect(footer).not.toContain('id="newsletter');
    expect(main).not.toContain('id="newsletter');
    const between = text.slice(text.indexOf('</main>') + '</main>'.length, text.indexOf(footer));
    expect(between.trim().startsWith(section), 'the band opens what is between the content and the footer').toBe(true);
    expect(between.replace(section, '').replace(/<script\b[^>]*\ssrc="\/scripts\/newsletter\.js"[^>]*><\/script>/, '').trim(), 'and nothing but its script follows it').toBe('');
    // The heading is read as it is said, so the letter inside it does not hide it from this check.
    expect(words(spoken(section)), 'the heading is in the band').toContain(HEADING);
    expect(words(spoken(footer)), 'and not in the footer').not.toContain(HEADING);
    expect(words(spoken(main)), "nor in the page's own content").not.toContain(HEADING);
  });

  describe('the band', () => {
    const page = () => html('');
    const body = () => band(page());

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
      for (const path of withFooter) expect(band(html(path)).replace(/\s+/g, ' '), `/${path}`).toBe(body().replace(/\s+/g, ' '));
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

    it('is left out of a printed page, on every page that has it, so a legal document\'s PDF stays the document alone', () => {
      const withBand = pages.filter((path) => band(html(path)) !== '');
      expect(withBand.length, 'pages with the band').toBeGreaterThan(0);
      const unprinted = withBand.filter((path) => {
        const print = [...sheets(html(path)).matchAll(/@media print\{((?:[^{}]*\{[^{}]*\})*)\}/g)].map((match) => match[1]!).join('\n');
        return !rules(print, /^#newsletter(?:\[[^\]]*\])?$/).some((declarations) => /(?:^|;)display:none(?:;|$)/.test(declarations));
      });
      expect(unprinted, 'pages whose print rules do not hide #newsletter').toEqual([]);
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
      // One live region in the band: two would say the same report twice.
      expect(body().match(/\s(?:aria-live=|role="(?:status|alert|log)")/g) ?? []).toHaveLength(1);
    });

    // The band is charcoal in both themes, so every ink on it is one the themes do not change: a band ink, or a control
    // token as a band sets it (.on-band, the fourth value of the token after light and the two darks). Each is held
    // to 4.5:1 or more against the band at its lightest, where a key of the picture shows through.
    describe('its ground and its inks', () => {
      const tokens = read('src', 'styles', 'globals.css');
      const tag = () => body().slice(0, body().indexOf('>') + 1);
      const classes = (markup: string) => (markup.match(/\sclass="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean);
      /** The lightest the ground under the band's words can be, from the picture, its opacity and the band's shade as built. */
      const ground = (): Rgb => {
        const keys = svgColours(read('public', 'education', 'keyboard.svg'));
        const opacity = Number(rules(sheets(page()), /^\.keyboard-backdrop\b/).join(';').match(/(?:^|;)opacity:([\d.]+)/)?.[1]);
        const shade = Math.min(...[...body().matchAll(/rgb\(var\(--band-deep\)\/([\d.]+)\)/g)].map((match) => Number(match[1])));
        expect(keys.length, 'the colours of the keys picture').toBeGreaterThan(3);
        expect(opacity, 'the opacity of the keys picture').toBeGreaterThan(0);
        expect(opacity).toBeLessThan(0.5);
        expect(shade, 'the thinnest point of the shade over the keys').toBeGreaterThan(0);
        return lightestGround(tokenValues(tokens, 'band-deep')[0]!, keys, opacity, shade);
      };
      /** The tokens the built rules give the paragraph: its own class as written, and each state the script sets. */
      const inks = () => {
        const css = sheets(page());
        const written = body().match(/<p\b[^>]*\bid="form-message"[^>]*\bclass="([^"]*)"/)?.[1] ?? '';
        const named = [...rules(css, /^#form-message(?:\[[^\]]*\])?\.text-[a-z]+-\d+(?:\[[^\]]*\])?$/).join(';').matchAll(/color:rgb\(var\(--([a-z-]+)\)\)/g)].map((match) => match[1]!);
        return { written, named: [...new Set(named)].sort() };
      };

      it('is a band across the page, charcoal in both themes, and not a card: no ground, corner or shadow of its own inside it', () => {
        // What makes it a band on charcoal, its hairlines, and the room above and below its words.
        expect(classes(tag()).sort()).toEqual(['on-band', 'relative', 'overflow-hidden', 'border-y', 'border-band-ink/15', 'bg-band-deep', 'text-band-ink', 'py-24', 'md:py-28'].sort());
        // No ground, edge, corner or shadow of a card, and no ink of the page's: those are dark on light in the light theme.
        const inside = [...body().slice(tag().length).matchAll(/\sclass="([^"]*)"/g)].flatMap((match) => match[1]!.split(/\s+/));
        expect(inside).toEqual(expect.arrayContaining(['text-band-ink-soft', 'newsletter-required']));
        expect(inside.filter((cls) => /^(?:[a-z-]+:)*(?:bg-(?:surface|background|card|muted|band(?:-[a-z]+)?)|border-hairline(?:-[a-z]+)?|shadow(?:-[a-z0-9]+)?|rounded(?:-[a-z0-9]+)?|text-(?:ink(?:-[a-z]+)?|foreground|muted-foreground|mark-[a-z]+))$/.test(cls))).toEqual([]);
        // One value each: the band does not change with the theme.
        for (const token of ['band-deep', 'band-ink', 'band-ink-soft', 'band-check']) expect(tokenValues(tokens, token), `--${token}`).toHaveLength(1);
      });

      it('draws the keys picture and its shade behind the words, cut to the band, and says nothing of them to a screen reader', () => {
        // The first two things in the band, each filling it, then the words.
        const inside = body().slice(tag().length);
        const opens = inside.match(/^\s*(<div\b[^>]*>)<\/div>\s*(<div\b[^>]*>)<\/div>\s*(<div\b[^>]*>)/);
        expect(opens, 'the picture, the shade, then the words').not.toBeNull();
        const [, picture, shade, first] = opens!;
        expect(classes(picture!)).toEqual(expect.arrayContaining(['keyboard-backdrop', 'absolute', 'inset-0', 'pointer-events-none']));
        expect(picture).toMatch(/\saria-hidden="true"/);
        expect(classes(shade!)).toEqual(expect.arrayContaining(['absolute', 'inset-0']));
        expect(classes(shade!).join(' ')).toMatch(/radial-gradient\([^ ]*--band-deep/);
        expect(shade).toMatch(/\saria-hidden="true"/);
        expect(body().match(/\bkeyboard-backdrop\b/g) ?? [], 'one picture in the band').toHaveLength(1);
        // The words and the form are placed over both, in the page's container.
        expect(classes(first!)).toEqual(expect.arrayContaining(['container', 'relative', 'mx-auto']));
        expect(inside.slice(inside.indexOf(first!))).toContain('id="newsletter-heading"');
        expect(inside.slice(inside.indexOf(first!))).toContain('id="newsletter-form"');
        expect(body()).not.toMatch(/(?:^|[\s"])(?:on-wash|bg-wash-[a-z-]+)(?=[\s"])/);
      });

      it('is lighter where a key shows through than the band alone, which is what its words are held against', () => {
        const [deep] = tokenValues(tokens, 'band-deep');
        expect(contrast(ground(), deep!)).toBeGreaterThan(1.1);
        // The helper draws one colour over another: all of it at 1, none of it at 0.
        expect(over([255, 255, 255], [0, 0, 0], 1)).toEqual([255, 255, 255]);
        expect(over([255, 255, 255], [0, 0, 0], 0)).toEqual([0, 0, 0]);
      });

      it('keeps a hairline at its top and its foot that shows on a dark page, whose ground is nearly the same charcoal', () => {
        const [deep] = tokenValues(tokens, 'band-deep');
        const [ink] = tokenValues(tokens, 'band-ink');
        expect(classes(tag())).toContain('border-y');
        const share = Number(classes(tag()).find((cls) => /^border-band-ink\/\d+$/.test(cls))?.split('/')[1]) / 100;
        expect(share, "the share of the band's ink in the hairline").toBeGreaterThan(0);
        const edge = over(ink!, deep!, share);
        // The page's ground: light, dark by the device, dark by choice.
        const [, deviceDark, pinnedDark] = tokenValues(tokens, 'bg');
        expect(tokenValues(tokens, 'bg')).toHaveLength(3);
        expect(pinnedDark).toEqual(deviceDark);
        // The band and a dark page cannot be told apart by their grounds, so the hairline is held against both.
        expect(contrast(deep!, deviceDark!)).toBeLessThan(1.1);
        expect(contrast(edge, deviceDark!)).toBeGreaterThanOrEqual(1.4);
        expect(contrast(edge, deep!)).toBeGreaterThanOrEqual(1.4);
      });

      it("writes the confirm paragraph in the band's soft ink, and the script can give it two more of the band's inks", () => {
        expect(inks().written.split(/\s+/)).toContain('text-band-ink-soft');
        expect(inks().named).toEqual(['band-check', 'band-ink-soft', 'error']);
      });

      it("draws the star of a required field in the band's error ink", () => {
        const stars = [...body().matchAll(/<span\b[^>]*\bclass="([^"]*)"[^>]*>\*<\/span>/g)].map((match) => match[1]!.split(/\s+/));
        expect(stars).toHaveLength(2);
        for (const star of stars) expect(star).toEqual(['newsletter-required']);
        expect(rules(sheets(page()), /^\.newsletter-required(?:\[[^\]]*\])?$/).join(';')).toMatch(/(?:^|;)color:rgb\(var\(--error\)\)(?:;|$)/);
      });

      // What each ink is for. A band ink has one value; a control token has four, the last a band's.
      it.each([
        ['band-ink', 'the heading', 0, 1],
        ['band-ink-soft', 'the two sentences, the confirm paragraph and the line while the form works', 0, 1],
        ['band-check', 'the report that it worked', 0, 1],
        ['error', 'the report that it did not, and the star of a required field', 3, 4],
        ['control-soft', 'a label inside its field', 3, 4],
        ['accent-foreground', 'what is typed into a field', 3, 4],
        ['ring', 'the label of the field the keyboard is in', 3, 4],
      ] as const)('--%s (%s) is 4.5:1 or more against the band at its lightest', (ink, _use, at, count) => {
        const colours = tokenValues(tokens, ink);
        expect(colours, `the values of --${ink}`).toHaveLength(count);
        expect(contrast(colours[at]!, ground())).toBeGreaterThanOrEqual(4.5);
      });

      it('rings Subscribe when the keyboard is on it, and the ring is 3:1 or more against the band at its lightest', () => {
        const ringed = rules(sheets(page()), /^\.on-band \.btn-main:focus-visible$/).join(';');
        expect(ringed).toMatch(/(?:^|;)outline:2px solid rgb\(var\(--ring\)\)(?:;|$)/);
        expect(classes(body().match(/<button\b[^>]*\stype="submit"[^>]*>/)?.[0] ?? '')).toContain('btn-main');
        const rings = tokenValues(tokens, 'ring');
        expect(rings).toHaveLength(4);
        expect(contrast(rings[3]!, ground())).toBeGreaterThanOrEqual(3);
      });

      it("takes the success ink from the dark themes' check ink, so the report looks the same on the band as on a dark page", () => {
        const [, deviceDark, pinnedDark] = tokenValues(tokens, 'check-ink');
        expect(tokenValues(tokens, 'band-check')).toEqual([deviceDark]);
        expect(pinnedDark).toEqual(deviceDark);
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
