import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { PRODUCTS } from './products';
import type { ProductPage, Session } from './products/types';

// The product pages (CORE-3048) replay terminal sessions recorded from the
// published CLI by scripts/record-cli-sessions.mjs. These guards keep three
// promises: every terminal shows a recorded session and only that; the
// recording is the one the script makes for the version it names; and the
// built page holds every session finished and readable, so a visitor with no
// script, or who asks for reduced motion, sees and hears the whole run.

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');
const recorder = readFileSync(join(root, 'scripts', 'record-cli-sessions.mjs'), 'utf-8');

const usedSessions = (product: ProductPage) => [product.hero.session, ...product.cards.map((card) => card.session)];
const transcript = (session: Session) => session.steps.map((step) => `$ ${step.command}\n${step.output}`).join('\n');

const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');

describe.each(PRODUCTS.map((product) => [product.slug, product] as const))('product page %s', (_, product) => {
  const { sessions, recorded } = product.recording;

  it('shows only recorded sessions, and every recorded session', () => {
    const used = usedSessions(product);
    for (const id of used) expect(Object.keys(sessions), `session "${id}" is recorded`).toContain(id);
    expect(new Set(used).size, 'no session is shown twice').toBe(used.length);
    expect(Object.keys(sessions).sort()).toEqual([...used].sort());
  });

  it('gives every session a description and at least one command', () => {
    for (const [id, session] of Object.entries(sessions)) {
      expect(session.label.trim(), `${id} has a description`).not.toBe('');
      expect(session.steps.length, `${id} has steps`).toBeGreaterThan(0);
      for (const step of session.steps) expect(step.command.trim(), `${id} step has a command`).not.toBe('');
    }
  });

  it('was recorded from the version the recorder pins, by the recorder', () => {
    const pinned = recorder.match(/export const VERSION = '([^']+)'/)?.[1];
    expect(pinned, 'the recorder names a version').toBeTruthy();
    expect(recorded.cli).toBe(`legesher ${pinned}`);
    expect(recorded.script).toBe('scripts/record-cli-sessions.mjs');
    for (const session of Object.values(sessions)) {
      for (const step of session.steps) {
        expect(recorder, `"${step.command}" is a command the recorder runs`).toContain(`command: '${step.command}'`);
      }
    }
  });

  it('installs over https from the published installer', () => {
    expect(product.install.command).toMatch(/^curl -LsSf https:\/\/raw\.githubusercontent\.com\/legesher\/legesher\/main\/install\/install\.sh \| sh$/);
  });
});

// Combining marks and right-to-left letters must reach the page exactly as the
// CLI printed them. These are words the recording holds today; if a
// re-recording drops them, the cards no longer show what their titles say.
const SCRIPT_SAMPLES = [
  { session: 'run', text: 'طَبْع', what: 'vocalised Arabic (fatha and sukun)' },
  { session: 'run', text: 'القسمة على صفر', what: 'the Arabic error message' },
  { session: 'translate', text: 'परिभाषितकरना', what: 'Devanagari with vowel signs' },
  { session: 'translate', text: 'फ़ॉर', what: 'Devanagari with nukta and candra o' },
];

const built = (product: ProductPage) => join(output, 'products', product.slug, 'index.html');
const haveBuild = PRODUCTS.every((product) => existsSync(built(product)));
const builtSuite = haveBuild || process.env.CI ? describe : describe.skip;

builtSuite('each built product page holds its sessions finished and readable (needs npm run build)', () => {
  describe.each(PRODUCTS.map((product) => [product.slug, product] as const))('%s', (_, product) => {
    // Read only when the page was built: a skipped suite still collects. In CI
    // a missing page reads as empty, and the first check below fails by name.
    const html = existsSync(built(product)) ? readFileSync(built(product), 'utf-8') : '';
    const figures = [...html.matchAll(/<figure\b[^>]*data-replay[^>]*>([\s\S]*?)<\/figure>/g)].map((match) => match[1]);
    // A session the page names but the recording lacks fails above, by name;
    // here it stands in empty so the rest of the checks still run.
    const shown = usedSessions(product).map((id) => product.recording.sessions[id] ?? { label: `missing session ${id}`, steps: [] });

    it('renders one terminal per session, in order', () => {
      expect(figures.length).toBe(shown.length);
    });

    it.each(shown.map((session, index) => [session.label, index] as const))('%s', (_, index) => {
      const figure = figures[index];
      const session = shown[index];

      const caption = decode(figure.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '');
      expect(caption, 'the caption describes the session').toContain(session.label);

      const pre = decode(figure.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)?.[1] ?? '');
      expect(pre, 'screen readers get the whole recorded session').toBe(transcript(session));

      const lines = [...figure.matchAll(/<div\b([^>]*)\bdata-output\b[^>]*>([\s\S]*?)<\/div>/g)];
      expect(lines.map((line) => decode(line[2])), 'the window shows every output line').toEqual(
        session.steps.flatMap((step) => step.output.split('\n')),
      );
      for (const [, attributes] of lines) {
        expect(attributes, 'a line is not hidden before the script runs').not.toMatch(/class="[^"]*\b(hidden|invisible)\b/);
        expect(attributes, 'a line reads left to right, as a terminal draws it').toContain('dir="ltr"');
      }

      const commands = [...figure.matchAll(/data-command="([^"]*)"[^>]*>[\s\S]*?data-typed[^>]*>([\s\S]*?)<\/span>/g)];
      expect(commands.map((match) => decode(match[2])), 'each command is typed out in full').toEqual(session.steps.map((step) => step.command));

      expect(figure, 'each window has its pause button').toMatch(/<button\b[^>]*aria-label="Pause the animation"[^>]*data-replay-toggle/);
    });

    it.each(SCRIPT_SAMPLES.filter((sample) => product.recording.sessions[sample.session]))('keeps $what exactly ($text)', ({ session, text }) => {
      expect(transcript(product.recording.sessions[session]), 'the recording holds it').toContain(text);
      expect(decode(html), 'the built page holds it unchanged').toContain(text);
    });
  });
});
