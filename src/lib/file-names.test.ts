import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { PACK_LANGUAGES } from './pricing';

// A file on this site is named as its author would name it, never after the
// language it is written in: greet.py run with `--lang es`, not a name with a
// language code on its end. A page that shows two languages gives each its
// own folder (es/average.py). This guard reads every source file, recorder,
// recording and built page for a Python file name that ends in a separator
// and the code of a language with a Language Pack, read from the generated
// pack samples, so a new pack is covered the day it ships. A recording is
// fixed by changing its recorder's spec and recording again, never by hand.
//
// What it sees: the code after an underscore, a hyphen or a dot, one or
// several, in either case. What it does not: the code before the name, a
// language spelled out, a name with no separator, a region after the code,
// and files that are not Python. A file whose own name ends in a word that
// is also a language code (an underscore and `id`, `it` or `no`) fails it
// too: name such a file another way.

const root = join(import.meta.dirname, '..', '..');
const self = relative(root, import.meta.filename);
const CODES = PACK_LANGUAGES.map((language) => language.code);

/** A Python file name whose last part is one of `codes`, after an underscore, a hyphen or a dot, in either case and any script. */
const named = (codes: readonly string[]) => new RegExp(`[\\p{L}\\p{M}\\p{N}_.-]*[\\p{L}\\p{M}\\p{N}][_.-]+(?:${codes.join('|')})\\.py(?![\\p{L}\\p{M}\\p{N}_])`, 'giu');
const SUFFIXED = named(CODES);
const found = (text: string) => [...new Set(text.match(SUFFIXED) ?? [])];

const TEXT = /\.(?:astro|css|js|json|md|mdx|mjs|ts|tsx|txt|yml)$/;
const filesUnder = (dir: string, wanted: RegExp): string[] =>
  existsSync(join(root, dir))
    ? readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return filesUnder(path, wanted);
        return wanted.test(entry.name) ? [path] : [];
      })
    : [];

// The page sources, their tests, the recordings beside them, the recorders and their specs, the scripts the
// pages load, and the guides at the top of the repository.
const SOURCES = [
  ...filesUnder('src', TEXT),
  ...filesUnder('scripts', TEXT),
  ...filesUnder('public/scripts', TEXT),
  ...readdirSync(root).filter((name) => name.endsWith('.md')),
].filter((path) => path !== self);

describe('the check for a file named after its language', () => {
  it('reads the languages from the Language Packs', () => {
    expect(CODES.length).toBeGreaterThanOrEqual(50);
    expect(CODES).toEqual(expect.arrayContaining(['es', 'hi', 'ar', 'zh']));
  });

  // The names are put together here so this file holds none itself.
  it.each(CODES)('sees a file named after %s, with each separator, doubled, and in capitals', (code) => {
    for (const separator of ['_', '-', '.', '__']) {
      for (const written of [code, code.toUpperCase()]) {
        const name = ['greet', written].join(separator) + '.py';
        expect(found(`$ legesher run ${name} --lang ${code}`), name).toEqual([name]);
      }
    }
    expect(found(`"✓ Translated invoice.py → ${['बिल', code].join('_')}.py"`), 'a name in another script').toEqual([`${['बिल', code].join('_')}.py`]);
  });

  it('leaves a file named for what it does, and a folder per language, alone', () => {
    const fine = ['greet.py', 'average.py', 'es/average.py', '~/demo/hi/average.py', 'invoice.py', 'legesher run greet.py --lang es', 'es.py', 'my_notes.pyc', 'plan_steps.py'];
    for (const text of fine) expect(found(text), text).toEqual([]);
  });

  it('reads the sources, the recorders and the recordings', () => {
    expect(SOURCES).toEqual(
      expect.arrayContaining([
        'scripts/cli-sessions.spec.mjs',
        'scripts/record-plan-steps.mjs',
        'src/lib/products/cli-sessions.json',
        'src/lib/plan-steps.recorded.json',
        'src/lib/home-page.test.ts',
        'src/components/Products.astro',
        'public/scripts/terminal-replay.js',
        'CLAUDE.md',
      ]),
    );
    expect(SOURCES).not.toContain(self);
  });
});

describe('no file is named after its language', () => {
  it('in a page source, a test, a recorder, a recording or a guide', () => {
    const problems = SOURCES.flatMap((path) => found(readFileSync(join(root, path), 'utf-8')).map((name) => `${path}: ${name}`));
    expect(problems).toEqual([]);
  });
});

const output = join(root, '.vercel', 'output', 'static');
const pages = existsSync(output) ? filesUnder(relative(root, output), /\.html$/) : [];
const builtSuite = pages.length > 0 || process.env.CI ? describe : describe.skip;

builtSuite('no file is named after its language on a built page (needs npm run build)', () => {
  it('finds the built pages', () => {
    expect(pages.length).toBeGreaterThanOrEqual(8);
  });

  it.each(pages.map((path) => relative(output, join(root, path))))('%s', (page) => {
    expect(found(readFileSync(join(output, page), 'utf-8'))).toEqual([]);
  });
});
