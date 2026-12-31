import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import * as apiSpec from '../../scripts/api-requests.spec.mjs';
import { stripHtmlComments, stripTags } from './html-text';
import { PRODUCTS } from './products';
import { ADDED_TO_REQUEST, API_CARD, API_CARD_REQUEST, API_CARD_WRITTEN } from './products/api-card';
import recording from './products/api-requests.json';
import { showsRequests, type Json } from './products/types';

// The Legesher Bridge API card on /features shows one request and a reply that
// were written by hand (src/lib/products/api-card.written.json), because the
// recorder sends no key and the API refuses that request when it carries none.
// Everything else the site shows of the API is recorded. These guards keep four
// promises: exactly the exchanges named here are hand-written, and the data
// says so; the recording holds none of them and still matches what the
// recorder sends; the hand-written request is a recorded request with one
// field added, and its reply has the recorded reply's fields, the recorded
// Python words and only the names changed; and no page that shows recorded
// requests draws a hand-written one. Whether the API answers this request with
// this reply can only be checked by sending it with a key.

/** Every exchange on the site that was written by hand, by file and name. */
const WRITTEN_BY_HAND: Record<string, string[]> = {
  'src/lib/products/api-card.written.json': ['names'],
};

type Body = Record<string, Json>;
type Spec = {
  REQUESTS: { id: string; label: string; method: string; path: string; status: number; body: (replies: Record<string, Body>) => Body }[];
  problems: (spec: Spec['REQUESTS'][number], reply: Body, body: Body) => string[];
};
const spec = apiSpec as unknown as Spec;

const root = join(import.meta.dirname, '..', '..');
const built = join(root, '.vercel', 'output', 'static');
const read = (...parts: string[]) => readFileSync(join(root, ...parts), 'utf-8');
const filesUnder = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name).split(sep).join('/')]));

const { written, exchanges } = API_CARD_WRITTEN;
const recordedExchanges = recording.exchanges as unknown as Record<string, { label: string; request: { method: string; path: string; body: Body }; response: { status: number; body: Body } }>;
const base = recordedExchanges[written.from]!;
const card = exchanges[API_CARD_REQUEST]!;
const reply = card.response.body;
const metadata = reply.metadata as { [name: string]: Json };
const glossary = metadata.identifier_glossary as Record<string, string>;
const line = String(reply.translated_source);
const recordedLine = String(base.response.body.translated_source);
// A name: a word of the source that the recorded reply, which translates Python's words only, left as it was.
const namesOf = (source: string, translated: string) => [...new Set(source.match(/[A-Za-z_]\w*/g) ?? [])].filter((word) => new RegExp(`\\b${word}\\b`).test(translated));
const KEY_LIKE = /lgsh_|authorization|bearer|api[_-]?key|secret|token/i;

describe('exactly the named exchanges are written by hand', () => {
  it('finds one hand-written file, and it holds the named exchange and no other', () => {
    expect(filesUnder('src').filter((file) => file.endsWith('.written.json'))).toEqual(Object.keys(WRITTEN_BY_HAND));
    expect(Object.keys(exchanges)).toEqual(WRITTEN_BY_HAND['src/lib/products/api-card.written.json']);
    expect(Object.keys(exchanges)).toContain(API_CARD_REQUEST);
    expect(API_CARD.exchange).toBe(card);
  });

  it('says in the data that it was written by hand, and what it was built on', () => {
    expect(Object.keys(API_CARD_WRITTEN).sort()).toEqual(['exchanges', 'written']);
    expect(Object.keys(written).sort()).toEqual(['by', 'date', 'from', 'note']);
    expect(written.by).toBe('hand');
    expect(written.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(recordedExchanges), 'the recorded request it is built on').toContain(written.from);
    expect(written.note).toMatch(/^Not a recording\./);
    expect(API_CARD_WRITTEN, 'it does not pass as a recording').not.toHaveProperty('recorded');
  });

  it('holds no key, no header and nothing but each request and its reply', () => {
    expect(JSON.stringify(API_CARD_WRITTEN)).not.toMatch(KEY_LIKE);
    for (const [id, exchange] of Object.entries(exchanges)) {
      expect(Object.keys(exchange).sort(), id).toEqual(['label', 'request', 'response']);
      expect(Object.keys(exchange.request).sort(), `${id}: the request`).toEqual(['body', 'method', 'path']);
      expect(Object.keys(exchange.response).sort(), `${id}: the reply`).toEqual(['body', 'status']);
    }
  });
});

describe('the recording holds nothing written by hand', () => {
  const named = Object.values(WRITTEN_BY_HAND).flat();

  it('holds the recorder\'s requests and no other, none of them a named hand-written one', () => {
    expect(Object.keys(recording)).toEqual(['recorded', 'exchanges']);
    expect(Object.keys(recordedExchanges)).toEqual(spec.REQUESTS.map((request) => request.id));
    for (const id of named) expect(Object.keys(recordedExchanges), `"${id}" is not in the recording`).not.toContain(id);
  });

  it('each recorded request is still the one the spec sends, with a reply that shows what its step says', () => {
    const replies: Record<string, Body> = {};
    for (const expected of spec.REQUESTS) {
      const got = recordedExchanges[expected.id]!;
      expect(got.label, `${expected.id}: the spec's description`).toBe(expected.label);
      expect([got.request.method, got.request.path, got.response.status], `${expected.id}: the spec's address and status`).toEqual([expected.method, expected.path, expected.status]);
      expect(got.request.body, `${expected.id}: the body the spec builds`).toEqual(expected.body(replies));
      expect(spec.problems(expected, got.response.body, got.request.body), `${expected.id}: the reply`).toEqual([]);
      replies[expected.id] = got.response.body;
    }
  });

  it('no recorded request asks for what the hand-written one adds, and no recorded reply is a hand-written reply', () => {
    for (const [id, exchange] of Object.entries(recordedExchanges)) {
      for (const field of Object.keys(ADDED_TO_REQUEST)) expect(Object.keys(exchange.request.body), `${id}: no "${field}" field`).not.toContain(field);
      for (const hand of Object.values(exchanges)) {
        expect(exchange.response.body, `${id}: not the hand-written reply`).not.toEqual(hand.response.body);
        expect(exchange.label, `${id}: its own description`).not.toBe(hand.label);
      }
    }
    for (const name of Object.values(glossary)) expect(JSON.stringify(recording), 'the hand-written name is not in the recording').not.toContain(name);
  });

  it('the recorder writes the recording and never reads or writes the hand-written file', () => {
    const recorder = read('scripts', 'record-api-requests.mjs');
    expect(recorder.match(/writeFileSync\(/g)).toHaveLength(1);
    expect(recorder).toMatch(/const outPath = join\(root, 'src', 'lib', 'products', 'api-requests\.json'\);/);
    expect(recorder).toMatch(/writeFileSync\(outPath,/);
    expect(recorder).not.toMatch(/api-card|written/);
    expect(recorder, 'it reads no file').not.toMatch(/readFileSync|readFile\(/);
  });
});

describe('the hand-written request is a recorded request with one field added', () => {
  it('goes to the same address, with the recorded body and the added field', () => {
    expect([card.request.method, card.request.path]).toEqual([base.request.method, base.request.path]);
    expect(card.request.body).toEqual({ ...base.request.body, ...ADDED_TO_REQUEST });
    expect(Object.keys(card.request.body)).toEqual([...Object.keys(base.request.body), ...Object.keys(ADDED_TO_REQUEST)]);
    expect(ADDED_TO_REQUEST).toEqual({ enhanced: true });
  });

  it('is described in the recorded request\'s words, with its names added', () => {
    expect(card.label).toBe(base.label.replace('its Python words', 'its Python words and its names'));
    expect(card.label).not.toBe(base.label);
  });
});

describe('the hand-written reply has the shape the API gives, and fits its one line', () => {
  it('has the recorded reply\'s fields in the same order, and the same status, languages and Python version', () => {
    expect(card.response.status).toBe(base.response.status);
    expect(Object.keys(reply)).toEqual(Object.keys(base.response.body));
    for (const field of ['source_lang', 'target_lang', 'python_version', 'pivoted']) expect(reply[field], field).toEqual(base.response.body[field]);
    expect([reply.source_lang, reply.target_lang]).toEqual([card.request.body.source_lang, card.request.body.target_lang]);
  });

  it('says the names were translated as well, with nothing falling back', () => {
    expect([reply.mode_used, reply.mode_fallback, reply.fallback_reason]).toEqual(['enhanced', false, null]);
    expect(base.response.body.mode_used, 'the recorded reply is the standard one').toBe('standard');
    expect(Object.keys(metadata)).toEqual(['cultural_comments', 'enhanced_elements', 'enhanced_untranslated', 'identifier_glossary']);
    expect(Object.keys(metadata.enhanced_elements as object)).toEqual(['identifiers', 'comments', 'docstrings', 'strings']);
    expect(metadata.cultural_comments).toBeNull();
  });

  it('keeps the Python words production sent and changes only the names, each as its glossary lists it', () => {
    const source = String(card.request.body.source);
    const names = namesOf(source, recordedLine);
    expect(names.length, 'the line has a name to translate').toBeGreaterThan(0);
    expect(Object.keys(glossary)).toEqual(names);
    const expected = names.reduce((text, name) => text.replace(new RegExp(`\\b${name}\\b`, 'g'), glossary[name]!), recordedLine);
    expect(line).toBe(expected);
    expect(line).not.toBe(recordedLine);
    expect(line, 'no name is left as it was sent').not.toMatch(/[A-Za-z]/);
  });

  it('counts what the line holds: its names, and no comment, docstring or string', () => {
    const source = String(card.request.body.source);
    expect(source).not.toMatch(/[#'"]/);
    expect(metadata.enhanced_elements).toEqual({ identifiers: Object.keys(glossary).length, comments: 0, docstrings: 0, strings: 0 });
    expect(metadata.enhanced_untranslated).toBe(0);
  });

  it('gives each name a word Python can take as a name, and none of the Python words in the line', () => {
    const pythonWords = recordedLine.match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];
    for (const [name, translated] of Object.entries(glossary)) {
      expect(translated, name).toMatch(/^[\p{ID_Start}_][\p{ID_Continue}]*$/u);
      expect(translated, name).not.toBe(name);
      expect(pythonWords, `${name}: not a word the line already uses`).not.toContain(translated);
    }
  });
});

describe('only the card on /features draws a hand-written exchange', () => {
  const REQUEST_PAGES = PRODUCTS.filter(showsRequests);
  const named = Object.values(WRITTEN_BY_HAND).flat();

  it('the card is the one place that reads it', () => {
    const readers = filesUnder('src').filter((file) => /\.(astro|ts|mjs|js)$/.test(file) && !file.endsWith('.test.ts') && /\bfrom '[^']*api-card[^']*'/.test(read(file)));
    expect(readers.sort()).toEqual(['src/components/Products.astro', 'src/lib/products/api-card.ts']);
  });

  it.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('request page %s draws the recording and no hand-written exchange', (_, product) => {
    expect(product.requests).toEqual(recording);
    const shown = [product.hero.request, ...product.steps.map((step) => step.request)];
    for (const id of shown) {
      expect(named, `"${id}" is recorded`).not.toContain(id);
      for (const hand of Object.values(exchanges)) expect(product.requests.exchanges[id], `"${id}" is not a hand-written exchange`).not.toEqual(hand);
    }
    const said = JSON.stringify(product);
    for (const name of Object.values(glossary)) expect(said, 'the hand-written name is not in the page\'s words').not.toContain(name);
    expect(said).not.toContain(card.label);
  });

  const pageFile = (path: string) => join(built, ...path.split('/').filter(Boolean), 'index.html');
  // The text a visitor or a screen reader meets, with no space left in it, so a line cut into coloured parts reads whole.
  const squashed = (html: string) => stripTags(stripHtmlComments(html).replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>|<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi, ' ')).replace(/\s+/g, '');
  const builtSuite = existsSync(pageFile('features')) || process.env.CI ? describe : describe.skip;

  builtSuite('in the built pages', () => {
    const page = (path: string) => squashed(readFileSync(pageFile(path), 'utf-8'));

    it('/features shows the hand-written line and its description, once', () => {
      const features = page('/features');
      expect(features.split(line.replace(/\s+/g, ''))).toHaveLength(2);
      expect(features.split(card.label.replace(/\s+/g, ''))).toHaveLength(2);
    });

    it.each(REQUEST_PAGES.map((product) => [product.slug] as const))('/products/%s shows the recorded line and nothing hand-written', (slug) => {
      const html = page(`/products/${slug}`);
      expect(html).toContain(recordedLine.replace(/\s+/g, ''));
      expect(html).not.toContain(line.replace(/\s+/g, ''));
      expect(html).not.toContain(card.label.replace(/\s+/g, ''));
      for (const name of Object.values(glossary)) expect(html).not.toContain(name);
    });
  });
});
