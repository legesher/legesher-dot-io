import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import * as apiSpec from '../../scripts/api-requests.spec.mjs';
import { LINKS } from './links';
import { PLANS } from './pricing';
import { PRODUCTS } from './products';
import { API, API_GUIDE, KEY_VARIABLE, USAGE_BY_PLAN, curlFor } from './products/api';
import { SYNTAX_CLASSES, highlightLike } from './products/highlight';
import { codeText, requestView, type CodeFieldView, type FieldView, type RowsField } from './products/request-view';
import { showsRequests, type Exchange, type Json, type RequestDrawing, type RequestPage } from './products/types';

// /products/api shows requests to the Legesher Bridge API and the replies
// they got, recorded by scripts/record-api-requests.mjs. These guards keep
// five promises: every window shows a recorded request and only that; the
// recording matches what the recorder sends (its spec module), each body built
// the same way and each reply still showing what its step says; no key is in
// the recording or on the page, and the command in the copy box is the
// recorded request with the key as a variable; the page says nothing about
// prices and names usage only in the pricing page's words; and the built page
// holds every request and reply whole and readable, with no script. What the
// API answers can only be checked by recording again.

type Body = Record<string, Json>;
type RequestSpec = {
  API: string;
  REQUESTS: { id: string; label: string; method: string; path: string; status: number; body: (replies: Record<string, Body>) => Body }[];
  problems: (spec: RequestSpec['REQUESTS'][number], reply: Body, body: Body) => string[];
};

// Each request page's recording spec, by slug. A new page of this kind adds
// its recorder's spec module here.
const SPECS: Record<string, RequestSpec> = {
  api: apiSpec as unknown as RequestSpec,
};

const REQUEST_PAGES = PRODUCTS.filter(showsRequests);

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');

const shownRequests = (product: RequestPage) => [product.hero.request, ...product.steps.map((step) => step.request)];
// Every sentence the page's content file writes, and every description read to screen readers.
const wordsOf = (product: RequestPage) => [
  product.name,
  product.meta.title,
  product.meta.description,
  ...product.headline,
  product.install.command,
  product.install.copyLabel ?? '',
  product.install.platforms ?? '',
  product.install.other.label,
  product.stepsHeading ?? '',
  ...product.steps.flatMap((step) => [step.title, step.text]),
  product.handoff.heading,
  product.handoff.text,
  product.handoff.more?.label ?? '',
  product.handoff.learn.label,
  product.handoff.start.label,
  ...Object.values(product.requests.exchanges).map((exchange) => exchange.label),
];

// The page's own sentences: what its content file writes, without the command
// and the windows' descriptions, which hold code and addresses.
const proseOf = (product: RequestPage) => [
  product.meta.title,
  product.meta.description,
  ...product.headline,
  product.install.copyLabel ?? '',
  product.install.platforms ?? '',
  product.install.other.label,
  product.stepsHeading ?? '',
  ...product.steps.flatMap((step) => [step.title, step.text]),
  product.handoff.heading,
  product.handoff.text,
  product.handoff.more?.label ?? '',
  product.handoff.learn.label,
  product.handoff.start.label,
];

// Words the page may not use: a price or a currency, a limit or a stretch of
// time to count requests in, a paid, unmetered or better mode, or how and when
// its windows were recorded. The number rule beside it (no number but the count
// of languages) catches a figure written in digits. A claim written around both
// still needs a reader.
const NOT_SAID = new RegExp(
  [
    '[$\\u20ac\\u00a3]\\s?\\d',
    '\\b(usd|eur|gbp|dollars?|euros?|prices?|priced|costs?|paid|upgrades?|upgraded|unlimited|unmetered|limits?|premium|enhanced|free)\\b',
    '\\b(minutes?|hourly|daily|weekly|monthly|yearly|annual|annually)\\b',
    '\\b(per|each|every) (second|hour|day|week|month|year)\\b',
    '\\b(a|an) (hour|day|week|month|year)\\b',
    '\\brequests (a|an|per|each|every)\\b',
    '\\brecorded (on|in|with)\\b',
  ].join('|'),
  'i',
);
// The first of those words in a text, so a failure names the word and not only the sentence.
const notSaid = (words: string) => words.match(NOT_SAID)?.[0];
// How each plan's usage is worded on /pricing, read from the words each plan card sets in bold.
const PRICING_USAGE = PLANS.flatMap((plan) =>
  Object.values(plan.strong ?? {})
    .filter((words) => / usage$/.test(words))
    .map((words) => `${words.toLowerCase()} on ${plan.name}`),
);
// Anything that reads as a key or the header that carries one.
const KEY_LIKE = /lgsh_|authorization|bearer|api[_-]?key|secret|token/i;

// A built page with whole elements dropped: the scripts and styles a visitor never reads, in any letter case, and
// any other element named. The page is this site's own build output, never a visitor's text, so this is no
// sanitizer. It repeats until nothing changes, so dropping one element never joins the text around it into another.
const SCRIPTS_AND_STYLES = /<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>|<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi;
function without(html: string, ...patterns: RegExp[]): string {
  let previous: string;
  do {
    previous = html;
    for (const pattern of patterns) html = html.replace(pattern, ' ');
  } while (html !== previous);
  return html;
}

const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');

describe('the request pages', () => {
  it('finds the Legesher Bridge API page among them', () => {
    expect(REQUEST_PAGES.map((product) => product.slug)).toContain('api');
    expect(REQUEST_PAGES).toContain(API);
  });
});

describe.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('request page %s: the recording', (_, product) => {
  const { exchanges, recorded } = product.requests;
  const spec = SPECS[product.slug];

  it('has a recording spec', () => {
    expect(spec, `product "${product.slug}" has a recording spec`).toBeTruthy();
  });

  it('shows only recorded requests, and every recorded request', () => {
    const used = shownRequests(product);
    for (const id of used) expect(Object.keys(exchanges), `request "${id}" is recorded`).toContain(id);
    expect(new Set(used).size, 'no request is shown twice').toBe(used.length);
    expect(Object.keys(exchanges).sort()).toEqual([...used].sort());
  });

  it('shows them in the order they were sent, the first in the hero', () => {
    expect(shownRequests(product)).toEqual(spec.REQUESTS.map((request) => request.id));
  });

  it('was recorded by the recorder, from the address the spec names', () => {
    expect(recorded.script).toBe('scripts/record-api-requests.mjs');
    expect(recorded.api).toBe(spec.API);
    expect(recorded.api, 'over https').toMatch(/^https:\/\/[a-z.]+$/);
    expect(recorded.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(recorded.service).toMatch(/^\d+\.\d+\.\d+/);
    expect(recorded.engine).toMatch(/^\d+\.\d+\.\d+/);
    expect(Number.isInteger(recorded.languages) && recorded.languages > 1, 'a count of languages').toBe(true);
  });

  it('holds the spec\'s requests, in order, each with its description, address and status', () => {
    expect(Object.keys(exchanges), 'the same requests as the spec, in order').toEqual(spec.REQUESTS.map((request) => request.id));
    for (const expected of spec.REQUESTS) {
      const got = exchanges[expected.id];
      expect(got?.label, `${expected.id}: the spec's description`).toBe(expected.label);
      expect([got?.request.method, got?.request.path], `${expected.id}: the spec's address`).toEqual([expected.method, expected.path]);
      expect(got?.response.status, `${expected.id}: the spec's status`).toBe(expected.status);
    }
  });

  it('sent each body as the spec builds it, a later one from an earlier reply', () => {
    const replies: Record<string, Body> = {};
    for (const expected of spec.REQUESTS) {
      expect(exchanges[expected.id]?.request.body, `${expected.id}: the body the spec builds from the replies before it`).toEqual(expected.body(replies));
      replies[expected.id] = exchanges[expected.id]?.response.body ?? {};
    }
  });

  it.each(spec.REQUESTS.map((request) => [request.id, request] as const))('%s: the reply still shows what its step says', (id, expected) => {
    const got = exchanges[id];
    expect(spec.problems(expected, got?.response.body ?? {}, got?.request.body ?? {})).toEqual([]);
  });

  it('holds no key, no header and nothing but each request and its reply', () => {
    expect(JSON.stringify(product.requests), 'nothing in the recording reads as a key').not.toMatch(KEY_LIKE);
    for (const [id, exchange] of Object.entries(exchanges)) {
      expect(Object.keys(exchange).sort(), id).toEqual(['label', 'request', 'response']);
      expect(Object.keys(exchange.request).sort(), `${id}: the request`).toEqual(['body', 'method', 'path']);
      expect(Object.keys(exchange.response).sort(), `${id}: the reply`).toEqual(['body', 'status']);
    }
  });
});

// The recorder's own checks, run on replies that are wrong: a guard that
// cannot refuse a reply proves nothing about the recording.
describe('the recording spec refuses a reply that does not show what its step says', () => {
  const spec = SPECS.api;
  const { exchanges } = API.requests;
  const recorded = (id: string) => ({ request: spec.REQUESTS.find((request) => request.id === id)!, reply: exchanges[id].response.body, body: exchanges[id].request.body });

  it.each([
    ['snippet', { mode_used: 'enhanced' }, 'the reply did not come from the standard pass'],
    ['snippet', { mode_fallback: true }, 'the reply did not come from the standard pass'],
    ['translate', { target_lang: 'hi' }, 'the reply names other languages than the request'],
    ['translate', { translated_source: API.requests.exchanges.translate.request.body.source }, 'the reply holds no translated source'],
    ['validate', { valid: true }, 'the reply calls the broken file valid'],
    ['validate', { issue: null }, 'the reply does not name line 1 with a message'],
    ['validate', { issue: { message: "expected ':'", line: 2, offset: 1 } }, 'the reply does not name line 1 with a message'],
    ['explain', { constructs: [] }, 'the reply lists no words'],
    ['explain', { constructs: [{ construct: 'def', in_code_lang: 'परिभाषितकरना', in_explain_lang: 'परिभाषितकरना', category: 'keywords' }] }, 'a listed word is not in the file, or has no word in the other language'],
    ['explain', { validation: { valid: false, grammar_used: '3.13', issue: null } }, 'the reply calls the file not valid'],
  ] as const)('%s with %j', (id, change, problem) => {
    const { request, reply, body } = recorded(id);
    expect(spec.problems(request, reply, body), 'the recorded reply has no problem').toEqual([]);
    expect(spec.problems(request, { ...reply, ...change } as Body, body)).toContain(problem);
  });

  it('refuses to check a file that still has its first colon', () => {
    const { request, reply } = recorded('validate');
    expect(spec.problems(request, reply, { source: exchanges.translate.response.body.translated_source, language: 'ar' })).toContain('the file sent still has its first colon');
  });
});

describe.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('request page %s: the command in the copy box', (_, product) => {
  const hero = product.requests.exchanges[product.hero.request];
  const command = product.install.command;
  const parts = command.match(/^curl (\S+) -H "Authorization: Bearer \$([A-Z_]+)" -H "Content-Type: application\/json" -d '([^']*)'$/);

  it('is the recorded first request: the same address and the same body', () => {
    expect(parts, 'curl, the address, the key header, the content type, then the body in single quotes').not.toBeNull();
    expect(parts?.[1]).toBe(`${product.requests.recorded.api}${hero.request.path}`);
    expect(hero.request.method).toBe('POST');
    expect(JSON.parse(parts?.[3] ?? 'null')).toEqual(hero.request.body);
  });

  it('carries the key as a variable, never a key', () => {
    expect(parts?.[2]).toBe(KEY_VARIABLE);
    expect(command).not.toMatch(/lgsh_/);
    expect(command.match(/Bearer \S+/g), 'one key header, holding the variable').toEqual([`Bearer $${KEY_VARIABLE}"`]);
  });

  it('is written from the recording, so it follows a new recording', () => {
    expect(command).toBe(curlFor(hero));
    const other: Exchange = { ...hero, request: { ...hero.request, path: '/v1/other', body: { source: 'x = 1', target_lang: 'hi' } } };
    expect(curlFor(other)).toContain(`/v1/other -H "Authorization: Bearer $${KEY_VARIABLE}" -H "Content-Type: application/json" -d '{"source": "x = 1", "target_lang": "hi"}'`);
  });

  it('refuses a request the command cannot carry', () => {
    expect(() => curlFor({ ...hero, request: { ...hero.request, body: { source: "print('hi')" } } })).toThrow(/single quote/);
    expect(() => curlFor({ ...hero, request: { ...hero.request, method: 'GET' } })).toThrow(/POST/);
  });
});

// The copy button's script, run against a stand-in page: it must copy the
// command whole, as the page holds it.
describe.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('request page %s: the copy button', (_, product) => {
  const script = readFileSync(join(root, 'public', 'scripts', 'copy-command.js'), 'utf-8');

  const press = async (writeText: (text: string) => Promise<void>) => {
    const attributes: Record<string, string> = { 'data-copy': `install-${product.slug}` };
    const status = { textContent: '' };
    let click = () => {};
    const button = {
      getAttribute: (name: string) => attributes[name] ?? null,
      setAttribute: (name: string, value: string) => void (attributes[name] = value),
      removeAttribute: (name: string) => void delete attributes[name],
      addEventListener: (_: string, handler: () => void) => void (click = handler),
      parentElement: { querySelector: (selector: string) => (selector === '[data-copy-status]' ? status : null) },
    };
    // The page holds the command with the layout's line breaks around it.
    const source = { textContent: `\n  ${product.install.command}\n` };
    const page = {
      querySelectorAll: (selector: string) => (selector === '[data-copy]' ? [button] : []),
      getElementById: (id: string) => (id === attributes['data-copy'] ? source : null),
    };
    new Function('navigator', 'document', 'setTimeout', 'clearTimeout', script)({ clipboard: { writeText } }, page, () => 0, () => {});
    click();
    await Promise.resolve();
    await Promise.resolve();
    return { attributes, status };
  };

  it('copies the command whole, as the page holds it', async () => {
    const copied: string[] = [];
    const { attributes, status } = await press(async (text) => void copied.push(text));
    expect(copied).toEqual([product.install.command]);
    expect(attributes['data-ready'], 'the button shows once the script has run').toBe('');
    expect(status.textContent).toBe('Copied');
  });

  it('says so when the browser refuses, and does not claim a copy', async () => {
    const { attributes, status } = await press(() => Promise.reject(new Error('refused')));
    expect(attributes['data-copied']).toBeUndefined();
    expect(status.textContent).toMatch(/Could not copy/);
  });
});

describe.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('request page %s: how each window is set out', (_, product) => {
  const { exchanges } = product.requests;
  const each = Object.entries(exchanges).map(([id, exchange]) => [id, exchange, product.drawings[id]] as const);

  it('has a drawing for every recorded request, and no other', () => {
    expect(Object.keys(product.drawings).sort()).toEqual(Object.keys(exchanges).sort());
  });

  it.each(each)('%s: every field of the request, the reply fields the drawing names, and a count of the rest', (_id, exchange, drawing) => {
    const view = requestView(exchange, drawing);
    const top = (fields: FieldView[]) => [...new Set(fields.map((field) => field.name.split('.')[0]))];
    expect(top(view.request), 'every field of the request, in order').toEqual(Object.keys(exchange.request.body));
    expect(top(view.response), 'the reply fields the drawing names, in order').toEqual(drawing.show);
    expect(view.left).toBe(Object.keys(exchange.response.body).length - drawing.show.length);
    expect(drawing.show.length, 'the window shows something of the reply').toBeGreaterThan(0);
  });

  it.each(each)('%s: code is the recorded text, in the language the request or the reply names', (_id, exchange, drawing) => {
    const view = requestView(exchange, drawing);
    const named = (body: Body) => [body.source_lang, body.target_lang, body.language, body.code_lang, body.explain_in];
    const check = (fields: FieldView[], body: Body, code: RequestDrawing['requestCode']) => {
      for (const field of fields.filter((entry): entry is CodeFieldView => entry.kind === 'code')) {
        // A file ends with a line break, which starts no line in the window.
        expect(codeText(field), `${field.name}: the recorded text`).toBe(String(body[field.name]).replace(/\n$/, ''));
        expect([...named(exchange.request.body), ...named(exchange.response.body)], `${field.name}: its language is one the request or the reply names`).toContain(field.lang);
        expect(field.lang).toBe(code[field.name].lang);
        expect(field.dir, `${field.name}: Arabic reads right to left`).toBe(field.lang === 'ar' ? 'rtl' : 'ltr');
      }
    };
    check(view.request, exchange.request.body, drawing.requestCode);
    check(view.response, exchange.response.body, drawing.responseCode ?? {});
    expect(view.request.filter((field) => field.kind === 'code').map((field) => field.name), 'the source is drawn as code').toEqual(['source']);
  });
});

// What only the Legesher Bridge API's page promises: which request sits beside
// which step, and what each window shows of its reply.
describe('the Legesher Bridge API page', () => {
  const { exchanges } = API.requests;
  const each = Object.entries(exchanges).map(([id, exchange]) => [id, exchange, API.drawings[id]] as const);

  it('sets each step beside the request its words describe', () => {
    expect([API.hero.request, exchanges[API.hero.request]?.request.path]).toEqual(['snippet', '/v1/translate/snippet']);
    expect(API.steps.map((step) => [step.title, exchanges[step.request]?.request.path])).toEqual([
      ['Translate a file', '/v1/translate'],
      ['Check it', '/v1/validate'],
      ['Explain it', '/v1/explain'],
    ]);
  });

  it('shows the part of each reply its step speaks of', () => {
    expect(Object.fromEntries(Object.entries(API.drawings).map(([id, drawing]) => [id, drawing.show]))).toEqual({
      snippet: ['translated_source'],
      translate: ['translated_source'],
      // Step 2 says the reply names the line: the window shows the issue.
      validate: ['valid', 'issue'],
      explain: ['constructs'],
    });
  });

  it('draws a translated file in the language the reply says it is in', () => {
    for (const id of ['snippet', 'translate']) {
      const view = requestView(exchanges[id], API.drawings[id]);
      const source = view.request.find((field) => field.name === 'source') as CodeFieldView;
      const translated = view.response.find((field) => field.name === 'translated_source') as CodeFieldView;
      expect(source.lang, `${id}: the source`).toBe(exchanges[id].request.body.source_lang);
      expect(translated.lang, `${id}: the translated source`).toBe(exchanges[id].response.body.target_lang);
    }
  });

  it('marks the line the reply names in the file that was checked, and no line anywhere else', () => {
    const marks = Object.fromEntries(
      each.map(([id, exchange, drawing]) => {
        const view = requestView(exchange, drawing);
        return [id, [...view.request, ...view.response].flatMap((field) => (field.kind === 'code' && field.marked !== undefined ? [field.marked + 1] : []))];
      }),
    );
    const line = (exchanges.validate.response.body.issue as { line: number }).line;
    expect(line).toBeGreaterThan(0);
    expect(marks).toEqual({ snippet: [], translate: [], validate: [line], explain: [] });
  });

  it('sets out the listed words as a table, each column in its language', () => {
    const view = requestView(exchanges.explain, API.drawings.explain);
    const table = view.response.find((field) => field.name === 'constructs') as RowsField;
    const rows = exchanges.explain.response.body.constructs as Record<string, string>[];
    expect(table.kind).toBe('rows');
    expect(table.columns.map((column) => column.name)).toEqual(Object.keys(rows[0]));
    expect(table.rows).toEqual(rows.map((row) => Object.values(row)));
    const column = (name: string) => table.columns.find((entry) => entry.name === name);
    expect([column('in_code_lang')?.lang, column('in_code_lang')?.dir]).toEqual([exchanges.explain.response.body.code_lang, 'rtl']);
    expect([column('in_explain_lang')?.lang, column('in_explain_lang')?.dir]).toEqual([exchanges.explain.response.body.explain_in, 'ltr']);
    expect(column('construct')?.lang, 'Python\'s own word carries no language').toBeUndefined();
  });
});

describe('a request window\'s layout', () => {
  const exchange: Exchange = {
    label: 'A request',
    request: { method: 'POST', path: '/v1/x', body: { source: 'print(1)\n', language: 'en', deep: { a: 1, b: null }, list: [1, 2] } },
    response: { status: 200, body: { valid: true, issue: { message: 'm', line: 2 }, rows: [{ word: 'def', other: 'تعريف' }], extra: 1 } },
  };
  const drawing: RequestDrawing = { requestCode: { source: { lang: 'en', like: 'print(1)\n' } }, show: ['valid', 'issue', 'rows'] };

  it('sets a group of fields out as its own fields, named with the group', () => {
    const view = requestView(exchange, drawing);
    expect(view.request.map((field) => [field.name, field.kind])).toEqual([
      ['source', 'code'],
      ['language', 'value'],
      ['deep.a', 'value'],
      ['deep.b', 'value'],
      ['list', 'value'],
    ]);
    expect(view.response.map((field) => [field.name, field.kind])).toEqual([
      ['valid', 'value'],
      ['issue.message', 'value'],
      ['issue.line', 'value'],
      ['rows', 'rows'],
    ]);
    expect(view.left).toBe(1);
  });

  it('shows a group with nothing in it as JSON writes it, and does not drop it', () => {
    const empty: Exchange = { ...exchange, response: { status: 200, body: { metadata: {}, valid: true } } };
    const view = requestView(empty, { requestCode: drawing.requestCode, show: ['metadata', 'valid'] });
    expect(view.response.map((field) => [field.name, field.kind === 'value' && field.text])).toEqual([
      ['metadata', '{}'],
      ['valid', 'true'],
    ]);
  });

  it('writes each value as JSON writes it', () => {
    const values = Object.fromEntries(
      requestView(exchange, drawing)
        .request.concat(requestView(exchange, drawing).response)
        .flatMap((field) => (field.kind === 'value' ? [[field.name, [field.text, field.type]]] : [])),
    );
    expect(values).toEqual({
      language: ['"en"', 'string'],
      'deep.a': ['1', 'number'],
      'deep.b': ['null', 'null'],
      list: ['[1,2]', 'list'],
      valid: ['true', 'boolean'],
      'issue.message': ['"m"', 'string'],
      'issue.line': ['2', 'number'],
    });
  });

  it('stops on a drawing the recording cannot fill', () => {
    expect(() => requestView(exchange, { ...drawing, show: ['valid', 'gone'] }), 'a reply field that is not there').toThrow('The reply has no field "gone" to show.');
    expect(() => requestView(exchange, { ...drawing, requestCode: { text: { lang: 'en', like: '' } } }), 'a request field that is not there').toThrow(
      'The request has no field "text" to draw as code.',
    );
    expect(() => requestView(exchange, { ...drawing, requestCode: { deep: { lang: 'en', like: '' } } }), 'code that is not text').toThrow('holds no text there');
    expect(() => requestView(exchange, { ...drawing, requestCode: { source: { lang: 'en', like: 'print(1)\n', marked: 2 } } }), 'a line that is not there').toThrow(
      'has no line 2 to mark',
    );
    expect(() => requestView(exchange, { ...drawing, responseCode: { extra: { lang: 'en', like: '' } } }), 'a drawing for a field that is not shown').toThrow(
      'has a drawing and is not shown',
    );
    expect(() => requestView(exchange, { ...drawing, requestCode: { source: { lang: 'en', like: 'print(1, 2)\n' } } }), 'code that does not line up').toThrow(/cannot be lined up/);
  });
});

describe.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('request page %s: its words', (_, product) => {
  it('closes every backtick in a step\'s text, so code ends where it should', () => {
    for (const step of product.steps) expect((step.text.match(/`/g) ?? []).length % 2, `"${step.title}"`).toBe(0);
  });

  it('says no price, no number of requests, no paid mode, and nothing about how it was recorded', () => {
    for (const words of wordsOf(product)) expect(notSaid(words), words).toBeUndefined();
  });

  it('holds no number but the count of languages', () => {
    const numbers = proseOf(product).flatMap((words) => words.match(/\d+/g) ?? []);
    expect(numbers.length, 'the page says how many languages').toBeGreaterThan(0);
    for (const number of numbers) expect(number).toBe(String(product.requests.recorded.languages));
  });

  it('says "usage" only in the pricing page\'s words', () => {
    for (const words of proseOf(product)) {
      const rest = PRICING_USAGE.reduce((text, phrase) => text.replace(phrase, ''), words);
      expect(rest, words).not.toMatch(/usage/i);
    }
  });

  it('counts languages as the API did when it was recorded', () => {
    const counts = wordsOf(product).flatMap((words) => [...words.matchAll(/\b(\d+) languages\b/g)].map((match) => Number(match[1])));
    expect(counts.length, 'the page says how many languages').toBeGreaterThan(0);
    for (const count of counts) expect(count).toBe(product.requests.recorded.languages);
  });

  it('names usage on each plan in the pricing page\'s words, and links that page', () => {
    const usage = PRICING_USAGE;
    expect(usage.length, 'every plan names its usage').toBe(PLANS.length);
    expect([...USAGE_BY_PLAN]).toEqual(usage);
    for (const words of usage) expect(product.handoff.text).toContain(words);
    expect(product.handoff.more?.href).toBe('/pricing');
  });

  it('sends people to the app to sign up and to the docs\' guide to read on', () => {
    expect(product.install.other).toEqual({ label: 'Create an account to get your key.', href: LINKS.appSignup });
    expect(product.handoff.start.href).toBe(LINKS.appSignup);
    expect(product.handoff.learn.href).toBe(API_GUIDE);
    expect(API_GUIDE).toBe('https://docs.legesher.io/api/');
  });
});

// Combining marks and right-to-left letters must reach the page exactly as
// the API sent them. These are words the recording holds today; if a new
// recording drops them, the page no longer shows what its steps say.
const SCRIPT_SAMPLES: Record<string, { request: string; text: string; what: string }[]> = {
  api: [
    { request: 'snippet', text: 'طَبْع(المجموع(scores) / الطول(scores))', what: 'vocalised Arabic (fatha and sukun) in the first reply' },
    { request: 'translate', text: 'تعريف average(scores):', what: 'right-to-left Arabic beside left-to-right names' },
    { request: 'explain', text: 'जोड़ना', what: 'Devanagari with a nukta' },
    { request: 'explain', text: 'परिभाषितकरना', what: 'Devanagari with vowel signs' },
    { request: 'explain', text: 'प्रिंटकरना', what: 'a Devanagari conjunct with a virama' },
  ],
};

describe.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('request page %s: scripts', (_, product) => {
  it('has samples to keep', () => {
    expect(SCRIPT_SAMPLES[product.slug]?.length ?? 0).toBeGreaterThan(0);
  });

  it.each(SCRIPT_SAMPLES[product.slug] ?? [])('the recording holds $what ($text)', ({ request, text }) => {
    expect(JSON.stringify(product.requests.exchanges[request]?.response.body ?? null), `the reply to "${request}"`).toContain(text);
  });
});

const built = (product: RequestPage) => join(output, 'products', product.slug, 'index.html');
const haveBuild = REQUEST_PAGES.every((product) => existsSync(built(product)));
const builtSuite = haveBuild || process.env.CI ? describe : describe.skip;

builtSuite('each built request page holds its requests and replies whole and readable (needs npm run build)', () => {
  describe.each(REQUEST_PAGES.map((product) => [product.slug, product] as const))('%s', (_, product) => {
    // Read only when the page was built: a skipped suite still collects. In CI
    // a missing page reads as empty, and the first check below fails by name.
    const html = existsSync(built(product)) ? readFileSync(built(product), 'utf-8') : '';
    const main = html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
    const figures = [...html.matchAll(/<figure\b([^>]*\bdata-window="([a-z]+)"[^>]*)>([\s\S]*?)<\/figure>/g)].map((match) => ({
      attributes: match[1],
      kind: match[2],
      id: match[1].match(/\bdata-request="([a-z]+)"/)?.[1],
      body: match[3],
    }));
    const used = shownRequests(product);
    // A code line as the page shows it: the words for screen readers and the colour spans are dropped.
    const lineText = (line: string) => decode(line.replace(/<span class="sr-only"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<\/?span\b[^>]*>/g, ''));
    const partsOf = (body: string) => {
      const [request = '', response = ''] = body.split(/data-part="response"/);
      return { request, response };
    };
    const fieldsIn = (part: string) => [...part.matchAll(/data-field="([^"]+)" data-kind="([a-z]+)"/g)].map((match) => [match[1], match[2]]);
    const codeIn = (part: string) =>
      [...part.matchAll(/<dd\b([^>]*\bdata-code\b[^>]*)>([\s\S]*?)<\/dd>/g)].map((match) => ({
        attributes: match[1],
        lines: [...match[2].matchAll(/<div\b([^>]*\bdata-line\b[^>]*)>([\s\S]*?)<\/div>/g)].map((line) => ({ attributes: line[1], html: line[2], text: lineText(line[2]) })),
      }));

    it('renders one request window for the hero and each step, in order', () => {
      expect(figures.map((figure) => figure.kind)).toEqual(used.map(() => 'request'));
      expect(figures.map((figure) => figure.id)).toEqual(used);
    });

    it('lists the steps in order, each numbered for screen readers', () => {
      const rows = [...html.matchAll(/<li\b[^>]*data-step-row[^>]*>([\s\S]*?)<\/li>/g)].map((match) => decode(match[1]));
      expect(rows.length, 'one row per step').toBe(product.steps.length);
      product.steps.forEach((step, index) => {
        expect(rows[index], `step ${index + 1}`).toContain(`Step ${index + 1}: </span>${step.title}`);
        expect(rows[index], `step ${index + 1}: its words`).toContain(step.text);
      });
      expect(html, 'the steps are an ordered list').toMatch(/<ol\b[^>]*>\s*<li\b[^>]*data-step-row/);
      // A page with no heading above its steps has none in the page, names the section itself,
      // and makes each step's title the next heading under the page's own.
      const heading = html.match(/<h2\b[^>]*id="product-steps-heading"[^>]*>([^<]*)<\/h2>/)?.[1];
      expect(heading === undefined ? undefined : decode(heading), 'the heading above the steps, or none').toBe(product.stepsHeading);
      const level = product.stepsHeading ? 'h3' : 'h2';
      for (const row of rows) expect(row, 'each step title is a heading at the right level').toMatch(new RegExp(`<${level}\\b[^>]*>.*Step \\d+: </span>[^<]+</${level}>`));
      const section = html.match(/<section\b([^>]*)>\s*<div\b[^>]*>\s*(?:<h2\b[^>]*id="product-steps-heading"[\s\S]*?<\/h2>\s*)?<ol\b/)?.[1] ?? '';
      expect(section, 'the steps section has a name').toContain(product.stepsHeading ? 'aria-labelledby="product-steps-heading"' : 'aria-label="Steps"');
    });

    it.each(used.map((id, index) => [id, index] as const))('window %s: the request and its reply, every field readable', (id, index) => {
      const figure = figures[index] ?? { attributes: '', body: '' };
      const exchange = product.requests.exchanges[id];
      const drawing = product.drawings[id];
      const view = requestView(exchange, drawing);
      const { request, response } = partsOf(figure.body);

      expect(figure.attributes, 'screen readers read the window itself').not.toContain('aria-hidden');
      expect(figure.attributes, 'the window is the site\'s code window, dark in both themes').toMatch(/class="[^"]*\bbg-band\b/);
      // Only the three dots in the title bar, which say nothing, are hidden from screen readers.
      expect((figure.body.match(/<[^>]*\baria-hidden\b[^>]*>/g) ?? []).length, 'one hidden element in the window').toBe(1);
      expect(figure.body, 'the hidden element is the three dots').toMatch(/<span\b[^>]*aria-hidden="true"[^>]*>(\s*<span class="h-3 w-3 rounded-full [^"]*"><\/span>){3}\s*<\/span>/);
      // Nothing is hidden another way, from the screen or from screen readers.
      // A class that hides on some screens only (`max-sm:hidden`) counts too.
      expect(figure.attributes + figure.body, 'no hidden or inert part, by attribute or class').not.toMatch(/<[^>]*[\s":](hidden|inert|invisible|opacity-0)[\s"=>]|^[^>]*[\s":](hidden|inert|invisible|opacity-0)[\s"=]/);
      expect(figure.body, 'the table stays a table for screen readers').not.toMatch(/role="(presentation|none)"/);
      // Words for screen readers only: the caption, the word before the status, and the marked line's number.
      const marks = [...view.request, ...view.response].filter((field) => field.kind === 'code' && field.marked !== undefined).length;
      expect((figure.body.match(/class="[^"]*\bsr-only\b/g) ?? []).length, 'no other part is for screen readers only').toBe(2 + marks);
      // Words in an attribute are words too: the two parts and each table's box are named, and nothing carries a tooltip.
      const tableNames = view.response.filter((field) => field.kind === 'rows').map((field) => field.name);
      expect([...figure.body.matchAll(/\baria-label="([^"]*)"/g)].map((match) => decode(match[1])), 'the names read to screen readers').toEqual(['Request', 'Response', ...tableNames]);
      expect(figure.attributes + figure.body, 'no tooltip').not.toMatch(/\stitle="/);

      // The window holds the recording and its labels, and not one word more.
      const squeeze = (text: string) => text.replace(/\s+/g, '');
      const fieldText = (field: FieldView): string[] =>
        field.kind === 'value'
          ? [field.name, field.text]
          : field.kind === 'code'
            ? [field.name, ...field.lines.map((line, number) => `${number === field.marked ? `Line ${number + 1}, the line the reply names: ` : ''}${line.map((part) => part.text).join('')}`)]
            : [field.name, ...field.columns.map((column) => column.name), ...field.rows.flat()];
      const whole = [
        `${exchange.label}. Recorded from the Legesher Bridge API.`,
        `${exchange.request.method} ${exchange.request.path}`,
        'Request',
        ...view.request.flatMap(fieldText),
        'Response',
        `status ${exchange.response.status}`,
        ...view.response.flatMap(fieldText),
        view.left ? `and ${view.left} more ${view.left === 1 ? 'field' : 'fields'}` : '',
      ];
      expect(squeeze(decode(figure.body.replace(/<[^>]+>/g, ' '))), 'every word in the window').toBe(squeeze(whole.join(' ')));
      expect(figure.body, 'a request window does not move, so it has no pause button').not.toMatch(/data-replay|<button\b/);

      const caption = decode(figure.body.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '');
      expect(caption, 'the caption describes the request').toContain(exchange.label);

      const address = decode((figure.body.match(/<p\b[^>]*data-request-line[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '').replace(/<\/?span\b[^>]*>/g, ''));
      expect(address, 'the title bar holds the request\'s address').toBe(`${exchange.request.method} ${exchange.request.path}`);
      const status = (response.match(/<span\b[^>]*data-status[^>]*>([\s\S]*?)<\/span>\s*<\/p>/)?.[1] ?? '').replace(/<span class="sr-only">[^<]*<\/span>/, '');
      expect(status, 'the reply shows its status').toBe(String(exchange.response.status));

      expect(fieldsIn(request), 'every field of the request, in order').toEqual(view.request.map((field) => [field.name, field.kind]));
      expect(fieldsIn(response), 'the reply fields the page names, in order').toEqual(view.response.map((field) => [field.name, field.kind]));

      const names = (part: string) => [...part.matchAll(/<dt\b[^>]*>([^<]*)<\/dt>/g)].map((match) => decode(match[1]));
      expect(names(request)).toEqual(view.request.map((field) => field.name));
      expect(names(response)).toEqual(view.response.map((field) => field.name));

      // Each plain value, as JSON writes it.
      const valuesIn = (part: string) => [...part.matchAll(/data-kind="value"[^>]*>\s*<dt\b[^>]*>[^<]*<\/dt>\s*<dd\b[^>]*>([^<]*)<\/dd>/g)].map((match) => decode(match[1]));
      const plain = (fields: FieldView[]) => fields.flatMap((field) => (field.kind === 'value' ? [field.text] : []));
      expect(valuesIn(request)).toEqual(plain(view.request));
      expect(valuesIn(response)).toEqual(plain(view.response));

      // Each code field: the recorded text line for line, in its language and direction, coloured as lining it up says.
      const check = (part: string, fields: FieldView[], body: Body, code: RequestDrawing['requestCode']) => {
        const blocks = codeIn(part);
        const expected = fields.filter((field): field is CodeFieldView => field.kind === 'code');
        expect(blocks.length, 'one code block per code field').toBe(expected.length);
        expected.forEach((field, at) => {
          const block = blocks[at];
          const recordedText = String(body[field.name]);
          expect(block.lines.map((line) => line.text).join('\n'), `${field.name}: the recorded text`).toBe(recordedText.replace(/\n$/, ''));
          expect(block.attributes, `${field.name}: its language`).toContain(`lang="${field.lang}"`);
          expect(block.attributes, `${field.name}: its direction`).toContain(`dir="${field.dir}"`);
          const coloured = block.lines.flatMap((line) => [...line.html.matchAll(/<span class="(text-syntax-[a-z]+)">([^<]*)<\/span>/g)].map(([, classes, text]) => [classes, decode(text)]));
          const lined = highlightLike(recordedText, code[field.name].like)
            .filter((part) => part.role !== 'plain')
            .map((part) => [SYNTAX_CLASSES[part.role as keyof typeof SYNTAX_CLASSES], part.text]);
          expect(coloured, `${field.name}: coloured as lining it up with its English text says`).toEqual(lined);
          expect(
            block.lines.flatMap((line, number) => (/\bdata-marked\b/.test(line.attributes) ? [number] : [])),
            `${field.name}: the marked line`,
          ).toEqual(field.marked === undefined ? [] : [field.marked]);
          for (const line of block.lines) {
            const marked = /\bdata-marked\b/.test(line.attributes);
            expect(/class="sr-only"/.test(line.html), 'only a marked line is named for screen readers').toBe(marked);
            if (!marked) continue;
            expect(line.attributes, 'a marked line is drawn apart from the others').toMatch(/class="[^"]*\bborder-brand-light-coral\b/);
            // Screen readers hear which line it is, counted as the reply counts it.
            const spoken = line.html.match(/<span class="sr-only"([^>]*)>([^<]*)<\/span>/);
            expect(spoken?.[1], 'the English words are marked as English, left to right, inside the code').toMatch(/^(?=.*\blang="en")(?=.*\bdir="ltr")/);
            const said = decode(spoken?.[2] ?? '').trim();
            expect(said, `${field.name}: the marked line's number, said`).toBe(`Line ${(field.marked ?? -1) + 1}, the line the reply names:`);
          }
        });
      };
      check(request, view.request, exchange.request.body, drawing.requestCode);
      check(response, view.response, exchange.response.body, drawing.responseCode ?? {});

      // Each list of rows: a table, each cell as recorded and in its column's language.
      const tables = [...response.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)].map((match) => match[1]);
      const rowsFields = view.response.filter((field): field is RowsField => field.kind === 'rows');
      expect(tables.length, 'one table per list of rows').toBe(rowsFields.length);
      rowsFields.forEach((field, at) => {
        const heads = [...tables[at].matchAll(/<th\b[^>]*scope="col"[^>]*>([^<]*)<\/th>/g)].map((match) => decode(match[1]));
        expect(heads, `${field.name}: a heading for each column`).toEqual(field.columns.map((column) => column.name));
        const rows = [...tables[at].matchAll(/<tr>((?:<td\b[^>]*>[^<]*<\/td>)+)<\/tr>/g)].map((row) => [...row[1].matchAll(/<td\b([^>]*)>([^<]*)<\/td>/g)].map((cell) => ({ attributes: cell[1], text: decode(cell[2]) })));
        expect(rows.map((row) => row.map((cell) => cell.text)), `${field.name}: every recorded row`).toEqual(field.rows);
        for (const row of rows) {
          row.forEach((cell, column) => {
            const { lang, dir } = field.columns[column];
            expect(cell.attributes.match(/\blang="([a-z]+)"/)?.[1], `${field.name}: the ${field.columns[column].name} column's language`).toBe(lang);
            expect(cell.attributes, `${field.name}: the ${field.columns[column].name} column's direction`).toContain(`dir="${dir ?? 'ltr'}"`);
          });
        }
        // The box that scrolls sideways can be reached from the keyboard, and says what it is when it is.
        const box = response.match(/<div\b([^>]*\bdata-rows\b[^>]*)>\s*<table\b/)?.[1] ?? '';
        expect(box, 'the table sits in a box that takes focus').toContain('tabindex="0"');
        expect(box, 'the box is a named region').toContain(`role="region" aria-label="${field.name}"`);
        expect(box, 'the box scrolls sideways').toMatch(/class="[^"]*\boverflow-x-auto\b/);
      });

      const left = response.match(/<p\b[^>]*data-left="(\d+)"[^>]*>([^<]*)<\/p>/);
      expect(Number(left?.[1] ?? 0), 'the window says how many reply fields it leaves out').toBe(view.left);
      if (view.left) expect(left?.[2]).toBe(`and ${view.left} more ${view.left === 1 ? 'field' : 'fields'}`);
    });

    it('puts the command in the copy box, whole, with its own copy button', () => {
      const box = html.match(new RegExp(`<code\\b([^>]*id="install-${product.slug}"[^>]*)>([^<]*)</code>`));
      expect(decode(box?.[2] ?? '')).toBe(product.install.command);
      // The command is long: it wraps inside its box, so none of it is cut off or scrolled out of sight.
      expect(box?.[1], 'the command wraps').toMatch(/class="[^"]*\bwhitespace-pre-wrap\b[^"]*\bbreak-words\b/);
      expect(box?.[1], 'the command is not held to one line').not.toMatch(/whitespace-nowrap|overflow-x-auto/);
      expect(html).toMatch(new RegExp(`<button\\b[^>]*aria-label="${product.install.copyLabel}"[^>]*data-copy="install-${product.slug}"`));
      expect(html, 'the line under the box goes to sign-up').toContain(`<a href="${product.install.other.href}"`);
    });

    it('needs no script to show a window: it loads the copy button\'s and no terminal or file script', () => {
      expect(html).toContain('/scripts/copy-command.js');
      expect(html).not.toMatch(/terminal-replay\.js|file-language\.js/);
    });

    it('holds no key and says nothing the page may not say', () => {
      // What a visitor reads or hears: the page's own text, tags and scripts dropped.
      const text = decode(
        without(main, SCRIPTS_AND_STYLES)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' '),
      );
      expect(text.length, 'the page has text').toBeGreaterThan(500);
      expect(notSaid(text), 'a word the page may not use, in its text').toBeUndefined();
      // No key anywhere in the page: its text, its head, or an attribute.
      expect(html).not.toMatch(/lgsh_/);
      expect((html.match(/Bearer [^\s<]+/g) ?? []).map(decode), 'the one key header holds the variable').toEqual([`Bearer $${KEY_VARIABLE}"`]);
      // Outside the windows and the command, the only numbers are the count of languages and the steps' own.
      const prose = decode(
        without(main, SCRIPTS_AND_STYLES, /<figure\b[^>]*>[\s\S]*?<\/figure\b[^>]*>/gi, /<code\b[^>]*>[\s\S]*?<\/code\b[^>]*>/gi).replace(/<[^>]+>/g, ' '),
      );
      const allowed = [String(product.requests.recorded.languages), ...product.steps.map((_, index) => String(index + 1))];
      for (const number of prose.match(/\d+/g) ?? []) expect(allowed, `the number ${number} in the page's words`).toContain(number);
      // Each window is described to screen readers as recorded, in its caption; nothing visible says so.
      const outsideCaptions = decode(main.replace(/<figcaption\b[\s\S]*?<\/figcaption>/g, '').replace(/<[^>]+>/g, ' '));
      expect(outsideCaptions).not.toMatch(/\brecorded\b/i);
    });

    it('says nothing in its title or descriptions that the page may not say', () => {
      // What search results and shared links show: the title and each description in <head>.
      const head = html.match(/<head\b[\s\S]*?<\/head>/)?.[0] ?? '';
      const title = decode(head.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
      const metas = [...head.matchAll(/<meta\b[^>]*>/g)]
        .map((match) => match[0])
        .filter((tag) => /\b(name|property)="(description|og:(title|description)|twitter:(title|description))"/.test(tag))
        .map((tag) => decode(tag.match(/\bcontent="([^"]*)"/)?.[1] ?? ''));
      expect(title).toBe(product.meta.title);
      expect(metas, 'the page has a description').toContain(product.meta.description);
      for (const words of [title, ...metas]) {
        expect(notSaid(words), words).toBeUndefined();
        for (const number of words.match(/\d+/g) ?? []) expect(number, words).toBe(String(product.requests.recorded.languages));
      }
    });

    it('closes with usage in the pricing page\'s words, the plans, the guide and sign-up', () => {
      const handoff = main.match(/<section\b[^>]*aria-labelledby="product-handoff-heading"[\s\S]*?<\/section>/)?.[0] ?? '';
      expect(decode(handoff)).toContain(product.handoff.text);
      expect(handoff).toContain(`<a href="${product.handoff.more?.href}"`);
      // Sign-up first, then the guide.
      const [start, learn] = [handoff.indexOf(`href="${product.handoff.start.href}"`), handoff.indexOf(`href="${product.handoff.learn.href}"`)];
      expect(start > 0 && learn > start, `in order: ${[start, learn]}`).toBe(true);
    });

    it.each(SCRIPT_SAMPLES[product.slug] ?? [])('keeps $what exactly ($text)', ({ text }) => {
      // Read as the page shows it: a coloured word is its own span, so inline spans are dropped before looking.
      expect(decode(html.replace(/<\/?span\b[^>]*>/g, '')), 'the built page holds it unchanged').toContain(text);
    });
  });
});
