import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripHtmlComments } from './html-text';
import { NO_SIGNAL, OPT_OUT_SIGNALS, hooksAfter } from './privacy-signal-cases';

// The Cookie Policy says that when your browser sends Do Not Track or Global
// Privacy Control, our analytics records nothing. For Vercel's two products
// that holds only while each one is loaded by its Astro component and by
// nothing else: the component hands the loader the beforeSend hook that the
// page sets (src/lib/privacy-signals.js), and a loader that arrives any other
// way has no hook. The Vercel adapter's `webAnalytics` option is one such way:
// it injects a second Web Analytics loader into <head>, which sends a page
// view under either signal and doubles the count without one.
//
// layout-head.test.ts and privacy-signals.test.ts read the layout's source,
// so they cannot see what an adapter or an integration adds at build time.
// This guard reads what the build produced. On every built page, for each
// product, exactly one script may load it; that script must be the component
// (it defines the custom element and reads the hook); the element appears
// once; and one script sets the hook before the component starts, in a way
// no failed request can stop (the last block below). A script counts with
// everything it loads: its attributes, its inline body, and for a file the site serves, the
// file and the modules it imports. A hydrated island counts the same way,
// through the files its <astro-island> names, so a React <Analytics /> in an
// island is seen too. CI builds before it tests; locally the suite skips, by
// name, until `npm run build` has run.
//
// The site sends no custom events. A script that only called window.va to
// send one would be reported here as a second loader; such a call goes
// through the hook, so allow it here by name if one is ever added.

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');

// `loads` matches what any loader of the product has to name: the queue
// function the loader sets up on window, or an address Vercel serves the
// product's script from.
const PRODUCTS = [
  {
    product: 'Vercel Web Analytics',
    element: 'vercel-analytics',
    hook: 'webAnalyticsBeforeSend',
    config: 'analytics',
    loads:
      /\bwindow\.vaq?\b|(?<!speed-)insights\/script(?:\.debug)?\.js|va\.vercel-scripts\.com\/v1\/script\b|cdn\.vercel-insights\.com\/v1\/script\b/,
  },
  {
    product: 'Vercel Speed Insights',
    element: 'vercel-speed-insights',
    hook: 'speedInsightsBeforeSend',
    config: 'speedInsights',
    loads: /\bwindow\.siq?\b|speed-insights\/script(?:\.debug)?\.js/,
  },
] as const;

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

/** The modules a piece of code imports, as files in the build output, with what they import in turn. */
function imported(code: string, from: string, seen: Set<string>): string {
  const specifiers = Array.from(
    code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'`]([^"'`]+\.m?js)["'`]/g),
    (m) => m[1],
  );
  return specifiers.map((specifier) => served(specifier, from, seen)).join('\n');
}

/** A script address as the file the site serves for it, with its imports. Empty for another origin. */
function served(address: string, from: string, seen: Set<string>): string {
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(address)) return '';
  const path = address.split(/[?#]/)[0];
  const file = path.startsWith('/') ? join(output, path) : resolve(from, path);
  if (seen.has(file) || !file.startsWith(output + sep)) return '';
  seen.add(file);
  if (!existsSync(file) || !statSync(file).isFile()) return '';
  const code = readFileSync(file, 'utf-8');
  return `${code}\n${imported(code, dirname(file), seen)}`;
}

interface Script {
  at: number;
  end: number;
  src: string | undefined;
  attributes: string;
  /** The element's own text, without what its src or imports load. */
  body: string;
  code: string;
  label: string;
}

function scriptsOf(html: string, page: string): Script[] {
  const pageDir = dirname(join(output, page));
  const bodyOpen = html.search(/<body[\s>]/i);
  const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi), (m) => {
    const [element, attributes, body] = m;
    const src = attributes.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    const seen = new Set<string>();
    const code = [attributes, body, src ? served(src, pageDir, seen) : '', imported(body, pageDir, seen)].join('\n');
    const where = bodyOpen > -1 && m.index > bodyOpen ? '<body>' : '<head>';
    const label = `in ${where}: ${element.replace(/\s+/g, ' ').slice(0, 140)}`;
    return { at: m.index, end: m.index + element.length, src, attributes, body, code, label };
  });
  // A hydrated island names its code in attributes of <astro-island>, not in
  // a <script>: the component, its renderer and any before-hydration script.
  const islands = Array.from(html.matchAll(/<astro-island\b([^>]*)>/gi), (m) => {
    const [element, attributes] = m;
    const seen = new Set<string>();
    const code = Array.from(
      attributes.matchAll(/\b(?:component|renderer|before-hydration)-url=["']([^"']+)["']/gi),
      (url) => served(url[1], pageDir, seen),
    ).join('\n');
    const label = `island: ${element.replace(/\s+/g, ' ').slice(0, 140)}`;
    return { at: m.index, end: m.index + element.length, src: undefined, attributes, body: '', code, label };
  });
  return [...scripts, ...islands];
}

const typeOf = (s: Script) => s.attributes.match(/\btype\s*=\s*["']?([^"'\s>]*)/i)?.[1].toLowerCase() ?? '';
const isModule = (s: Script) => typeOf(s) === 'module';
// A browser runs a script only when its type is empty, a JavaScript MIME type
// or "module"; any other type (text/plain, say) is inert text.
const runs = (s: Script) => isModule(s) || /^(?:|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/.test(typeOf(s));

/** The sources the page's policy allows scripts from (script-src-elem, else script-src, else default-src). */
function scriptSources(html: string): string[] {
  const policy = html.match(/<meta[^>]+http-equiv=["']content-security-policy["'][^>]*content="([^"]+)"/i)?.[1] ?? '';
  const directives = new Map(
    policy
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((d) => d[0])
      .map(([name, ...values]) => [name, values] as const),
  );
  return directives.get('script-src-elem') ?? directives.get('script-src') ?? directives.get('default-src') ?? [];
}

/** True when the policy names an inline script's text by one of its hashes. */
function allowedByHash(sources: string[], body: string): boolean {
  return sources.some((source) => {
    const m = source.match(/^'sha(256|384|512)-([^']+)'$/);
    return m !== null && createHash(`sha${m[1]}`).update(body, 'utf8').digest('base64') === m[2];
  });
}

/** Runs an inline script's text against a stand-in window, as the browser would before the component. */
const runInPage = (body: string) => (win: Record<string, unknown>) => {
  win.window = win;
  win.self = win;
  runInNewContext(body, win);
};

const pages = existsSync(output) ? htmlFiles(output).map((path) => relative(output, path)) : [];
const suite = pages.length > 0 || process.env.CI ? describe : describe.skip;

suite('every built page loads each Vercel analytics product once, through its component (needs npm run build)', () => {
  it('has build output to check', () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  describe.each(PRODUCTS)('$product', ({ product, element, hook, config, loads }) => {
    it.each(pages)('%s', (page) => {
      const html = stripHtmlComments(readFileSync(join(output, page), 'utf-8'));
      const scripts = scriptsOf(html, page);
      const defines = new RegExp(`customElements\\s*\\.\\s*define\\(\\s*["'\`]${element}["'\`]`);
      const components = scripts.filter((s) => defines.test(s.code));

      expect(
        components.map((s) => s.label),
        `one script defines <${element}>`,
      ).toHaveLength(1);
      const [component] = components;

      // The hosted build hands each component a client config that holds the
      // deployment's own address for the product's script. A script that names
      // that address anywhere but in the config is a loader too.
      const address = component.code.match(new RegExp(`"${config}":\\{[^{}]*?"scriptSrc":"([^"]+)"`))?.[1];
      const names = (s: Script) =>
        address !== undefined && s.code.replace(/"scriptSrc":"[^"]*"/g, '').includes(address);
      const loaders = scripts.filter((s) => loads.test(s.code) || names(s));
      expect(
        loaders.filter((s) => s !== component).map((s) => s.label),
        `no script but the <${element}> component loads ${product}`,
      ).toEqual([]);
      expect(loaders.includes(component), `the <${element}> component loads ${product}`).toBe(true);
      expect(component.code, `the component reads window.${hook}`).toContain(hook);

      // The element as markup, not its name inside a script's text.
      const elements = Array.from(html.matchAll(new RegExp(`<${element}[\\s>]`, 'gi'))).filter(
        (m) => !scripts.some((s) => m.index >= s.at && m.index < s.end),
      );
      expect(elements, `<${element}> appears once`).toHaveLength(1);

      // The hook is read when the component starts, so the script that sets
      // it has to have run by then, and no request may be able to stop it
      // while the component still starts. A file loaded by address can fail
      // (a network error, a 5xx, a blocker), and the component then starts
      // with no hook and sends under either signal. So the hook is set by the
      // page's own text: an inline script with no src and no import, allowed
      // by its hash (a refused script would fail the same way), earlier in the
      // page, not async, and a module only if the component is one too (the
      // browser runs every classic script before any module). It must be a
      // type the browser runs, with no nomodule, and the component must not
      // be async (an async module can run before the parser reaches the
      // setter). Then that text, run as the page has it, drops every event
      // under each signal and passes them without one.
      const setters = scripts.filter((s) => s !== component && s.code.includes(hook));
      expect(setters.map((s) => s.label), `one script sets window.${hook}`).toHaveLength(1);
      const [setter] = setters;
      expect(
        setter.src,
        `window.${hook} is set by the page's own text, not by a file it requests: ${setter.label}`,
      ).toBeUndefined();
      expect(setter.body, `window.${hook} is set in the script's own text, not in a module it imports`).toContain(hook);
      expect(setter.attributes, 'the script that sets the hook is not async').not.toMatch(/\basync\b/i);
      expect(setter.attributes, 'the script that sets the hook has no nomodule').not.toMatch(/\bnomodule\b/i);
      expect(runs(setter), `the script that sets the hook is a type the browser runs, not "${typeOf(setter)}"`).toBe(true);
      expect(component.attributes, 'the component script is not async').not.toMatch(/\basync\b/i);
      expect(setter.at, 'the script that sets the hook comes before the component').toBeLessThan(component.at);
      if (isModule(setter)) {
        expect(isModule(component), 'the hook is set by a module, so the component is a module too').toBe(true);
      }
      expect(
        allowedByHash(scriptSources(html), setter.body),
        'the policy names the script that sets the hook by its hash',
      ).toBe(true);

      const event = { type: 'pageview', url: 'https://www.legesher.io/' };
      for (const signal of OPT_OUT_SIGNALS) {
        const [, set] = hooksAfter(runInPage(setter.body), signal).find(([name]) => name === hook)!;
        expect(typeof set, `${signal.signal}: the page sets window.${hook}`).toBe('function');
        expect(set(event), `${signal.signal}: window.${hook} drops the event`).toBeNull();
      }
      const [, set] = hooksAfter(runInPage(setter.body), NO_SIGNAL).find(([name]) => name === hook)!;
      expect(set(event), `no signal: window.${hook} passes the event`).toBe(event);
    });
  });
});
