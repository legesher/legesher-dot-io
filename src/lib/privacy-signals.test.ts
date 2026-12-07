import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { NO_SIGNAL, OPT_OUT_SIGNALS, hooksAfter } from './privacy-signal-cases';
import { setPrivacySignalHooks } from './privacy-signals.js';

// The Cookie Policy says that when your browser sends Do Not Track or Global
// Privacy Control, our analytics records nothing. Vercel Web Analytics and
// Speed Insights check neither signal on their own, so src/lib/privacy-signals.js
// gives each a beforeSend that drops every event while a signal is present.
// This runs it against each signal and checks that the layout calls it from a
// script Astro builds into the page, before both Vercel components, which read
// the hooks when they start. built-analytics-once.test.ts checks the same on
// every built page, where it counts.

const root = join(import.meta.dirname, '..', '..');
const layout = readFileSync(join(root, 'src', 'layouts', 'Layout.astro'), 'utf-8');
const cookies = readFileSync(join(root, 'src', 'content', 'legal', 'cookies.mdx'), 'utf-8');

const run = (win: Record<string, unknown>) => setPrivacySignalHooks(win as unknown as Window);

describe('src/lib/privacy-signals.js', () => {
  const event = { type: 'pageview', url: 'https://www.legesher.io/' };

  it.each(OPT_OUT_SIGNALS)('$signal: every Vercel event is dropped', (signal) => {
    for (const [name, hook] of hooksAfter(run, signal)) {
      expect(typeof hook, `${name} is set`).toBe('function');
      expect(hook(event), `${name} drops the event`).toBeNull();
    }
  });

  it('no signal: every Vercel event passes unchanged', () => {
    for (const [name, hook] of hooksAfter(run, NO_SIGNAL)) {
      expect(hook(event), `${name} passes the event`).toBe(event);
    }
  });
});

describe('Layout.astro sets the hooks from a script built into the page, before the Vercel components', () => {
  const body = layout.slice(layout.search(/<body[\s>]/), layout.indexOf('</body>'));
  const setters = Array.from(body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)).filter((m) =>
    m[2].includes('setPrivacySignalHooks'),
  );

  it('one <script> in <body> calls setPrivacySignalHooks(window)', () => {
    expect(setters).toHaveLength(1);
    expect(setters[0][2]).toMatch(/\bsetPrivacySignalHooks\(\s*window\s*\)/);
  });

  // Astro bundles a <script> only when it carries no attribute but
  // type="module". Any other (src, is:inline, a data- attribute) leaves it
  // unbundled: a src is a separate request that can fail, and an unbundled
  // body is outside the policy's hashes, so the browser refuses it. Either
  // way the components start with no hooks.
  it('Astro bundles it: no attribute but type="module"', () => {
    expect(setters[0]?.[1].trim()).toMatch(/^(?:type=["']module["'])?$/);
  });

  it.each(['<SpeedInsights', '<Analytics'])('%s comes after it', (component) => {
    expect(setters[0]?.index).toBeDefined();
    expect(body.indexOf(component)).toBeGreaterThan(setters[0].index);
  });
});

describe('the Cookie Policy makes the promise this keeps', () => {
  it('names both signals in one sentence', () => {
    expect(cookies).toMatch(/When your browser sends Do Not Track or Global Privacy Control, our analytics records nothing/);
  });
});
