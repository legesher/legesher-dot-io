import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import * as cliSpec from '../../scripts/cli-sessions.spec.mjs';
import { PRODUCTS } from './products';
import type { ProductPage, Session } from './products/types';

// The product pages (CORE-3048) replay terminal sessions recorded from the
// published CLI by scripts/record-cli-sessions.mjs. These guards keep three
// promises: every terminal shows a recorded session and only that; the
// recording matches the sessions the recorder runs (its spec module), for the
// version it pins, with no trace of the throwaway folder; and the built page
// holds every session finished and readable, so a visitor with no script, or
// who asks for reduced motion, sees and hears the whole run. The recorded
// output itself can only be checked by recording again.

// Each product page's recording spec, by slug. A new product page adds its
// recorder's spec module here.
const SPECS: Record<string, { VERSION: string; SESSIONS: Record<string, { label: string; steps: { command: string; exit: number }[] }> }> = {
  cli: cliSpec,
};

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');

const usedSessions = (product: ProductPage) => [product.hero.session, ...product.steps.map((step) => step.session)];
// The kind of window each used session is shown in, in page order.
const usedKinds = (product: ProductPage) => ['terminal', ...product.steps.map((step) => step.kind ?? 'terminal')];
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

  it('closes every backtick in a step\'s text, so code ends where it should', () => {
    for (const step of product.steps) {
      expect((step.text.match(/`/g) ?? []).length % 2, `"${step.title}"`).toBe(0);
    }
  });

  it('gives every session a description and at least one command', () => {
    for (const [id, session] of Object.entries(sessions)) {
      expect(session.label.trim(), `${id} has a description`).not.toBe('');
      expect(session.steps.length, `${id} has steps`).toBeGreaterThan(0);
      for (const step of session.steps) expect(step.command.trim(), `${id} step has a command`).not.toBe('');
    }
  });

  it('was recorded from the version the recorder pins, by the recorder', () => {
    const spec = SPECS[product.slug];
    expect(spec, `product "${product.slug}" has a recording spec`).toBeTruthy();
    expect(recorded.cli).toBe(`legesher ${spec.VERSION}`);
    expect(recorded.script).toBe('scripts/record-cli-sessions.mjs');
    expect(Object.keys(sessions), 'the same sessions as the spec, in order').toEqual(Object.keys(spec.SESSIONS));
    for (const [id, expected] of Object.entries(spec.SESSIONS)) {
      expect(sessions[id]?.label, `${id}: the spec's label`).toBe(expected.label);
      expect(
        sessions[id]?.steps.map((step) => [step.command, step.exit]),
        `${id}: the spec's commands, in order, with their exit statuses`,
      ).toEqual(expected.steps.map((step) => [step.command, step.exit]));
    }
  });

  it('shows no trace of the throwaway folder it was recorded in', () => {
    for (const [id, session] of Object.entries(sessions)) {
      for (const step of session.steps) {
        expect(step.output, `${id}: "${step.command}"`).not.toMatch(/legesher-record-|\/var\/folders\/|\/tmp\//);
      }
    }
  });

  it('installs over https from the published installer', () => {
    expect(product.install.command).toMatch(/^curl -LsSf https:\/\/raw\.githubusercontent\.com\/legesher\/legesher\/main\/install\/install\.sh \| sh$/);
  });
});

// Combining marks and right-to-left letters must reach the page exactly as the
// CLI printed them. These are words the recording holds today; if a
// re-recording drops them, the steps no longer show what their titles say.
// Keyed by product, so a renamed session fails here instead of dropping out.
const SCRIPT_SAMPLES: Record<string, { session: string; text: string; what: string }[]> = {
  cli: [
    { session: 'write', text: 'طَبْع', what: 'vocalised Arabic (fatha and sukun)' },
    { session: 'run', text: 'القسمة على صفر', what: 'the Arabic error message' },
    { session: 'translate', text: 'परिभाषितकरना', what: 'Devanagari with vowel signs' },
    { session: 'translate', text: 'फ़ॉर', what: 'Devanagari with nukta and candra o' },
  ],
};

const built = (product: ProductPage) => join(output, 'products', product.slug, 'index.html');
const haveBuild = PRODUCTS.every((product) => existsSync(built(product)));
const builtSuite = haveBuild || process.env.CI ? describe : describe.skip;

builtSuite('each built product page holds its sessions finished and readable (needs npm run build)', () => {
  describe.each(PRODUCTS.map((product) => [product.slug, product] as const))('%s', (_, product) => {
    // Read only when the page was built: a skipped suite still collects. In CI
    // a missing page reads as empty, and the first check below fails by name.
    const html = existsSync(built(product)) ? readFileSync(built(product), 'utf-8') : '';
    const figures = [...html.matchAll(/<figure\b([^>]*\bdata-window="([a-z]+)"[^>]*)>([\s\S]*?)<\/figure>/g)].map((match) => ({
      attributes: match[1],
      kind: match[2],
      body: match[3],
    }));
    const kinds = usedKinds(product);
    // A session the page names but the recording lacks fails above, by name;
    // here it stands in empty so the rest of the checks still run.
    const shown = usedSessions(product).map((id) => product.recording.sessions[id] ?? { label: `missing session ${id}`, steps: [] });

    it('renders one window per session, in order, each of its kind', () => {
      expect(figures.map((figure) => figure.kind)).toEqual(kinds);
    });

    it('lists the steps in order, each numbered for screen readers', () => {
      const rows = [...html.matchAll(/<li\b[^>]*data-step-row[^>]*>([\s\S]*?)<\/li>/g)].map((match) => decode(match[1]));
      expect(rows.length, 'one row per step').toBe(product.steps.length);
      product.steps.forEach((step, index) => {
        expect(rows[index], `step ${index + 1}`).toContain(`Step ${index + 1}: </span>${step.title}`);
      });
      expect(html, 'the steps are an ordered list').toMatch(/<ol\b[^>]*>\s*<li\b[^>]*data-step-row/);
    });

    it.each(shown.map((session, index) => [session.label, index] as const))('%s', (_, index) => {
      const figure = figures[index]?.body ?? '';
      const session = shown[index];

      const caption = decode(figure.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '');
      expect(caption, 'the caption describes the session').toContain(session.label);

      if (kinds[index] === 'file') {
        // A file window shows its session's one step, the file, as it is.
        expect(session.steps.length, 'a file window shows one step').toBe(1);
        const body = figure.match(/<pre\b([^>]*\bdata-file-body\b[^>]*)>([\s\S]*?)<\/pre>/);
        expect(decode(body?.[2] ?? ''), 'the window shows the whole file').toBe(session.steps[0].output);
        expect(body?.[1] ?? '', 'the file reads left to right, as an editor draws code').toContain('dir="ltr"');
        expect(body?.[1] ?? '', 'screen readers read the file').not.toContain('aria-hidden');
        expect(figures[index]?.attributes ?? '', 'screen readers read the file window').not.toContain('aria-hidden');
        expect(figure, 'a file window does not move, so it has no pause button').not.toMatch(/data-replay-toggle/);
        return;
      }

      const pre = decode(figure.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)?.[1] ?? '');
      expect(pre, 'screen readers get the whole recorded session').toBe(transcript(session));

      // The whole opening tag, so a class written after data-output is seen too.
      const lines = [...figure.matchAll(/<div\b([^>]*\bdata-output\b[^>]*)>([\s\S]*?)<\/div>/g)];
      expect(lines.map((line) => decode(line[2])), 'the window shows every output line').toEqual(
        session.steps.flatMap((step) => step.output.split('\n')),
      );
      for (const [, attributes] of lines) {
        expect(attributes, 'a line is not hidden before the script runs').not.toMatch(/class="[^"]*\b(hidden|invisible)\b/);
        expect(attributes, 'a line reads left to right, as a terminal draws it').toContain('dir="ltr"');
      }

      const commands = [...figure.matchAll(/data-command="([^"]*)"[^>]*>[\s\S]*?data-typed[^>]*>([\s\S]*?)<\/span>/g)];
      expect(commands.map((match) => decode(match[2])), 'each command is typed out in full').toEqual(session.steps.map((step) => step.command));

      expect(figure, 'each window has its pause button').toMatch(/<button\b[^>]*aria-label="Pause the animation: [^"]+"[^>]*data-replay-toggle/);

      // The moving copy is for the eye only; screen readers get the <pre>.
      const screen = figure.match(/<div\b([^>]*\bdata-replay-screen\b[^>]*)>/)?.[1] ?? '';
      expect(screen, 'the window has its screen').not.toBe('');
      expect(screen, 'screen readers skip the moving copy').toContain('aria-hidden="true"');
      // Before the script marks it as playing, the screen grows to hold the
      // whole session: no fixed height and nothing cut off.
      const classes = (screen.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/);
      expect(
        classes.filter((name) => /^(?:[a-z0-9]+:)*(?:h-|max-h-|overflow(?:-[xy])?-(?:hidden|clip|auto|scroll))/.test(name)),
        'only the playing state limits the height',
      ).toEqual([]);
    });

    it.each(SCRIPT_SAMPLES[product.slug] ?? [])('keeps $what exactly ($text)', ({ session, text }) => {
      expect(product.recording.sessions[session], `session "${session}" is recorded`).toBeTruthy();
      expect(transcript(product.recording.sessions[session]), 'the recording holds it').toContain(text);
      expect(decode(html), 'the built page holds it unchanged').toContain(text);
    });
  });
});
