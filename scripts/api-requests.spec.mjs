// What scripts/record-api-requests.mjs records for /products/api: the requests
// it sends to the Legesher Bridge API, in order, and what each reply must
// show before it is recorded. It has no side effects, so
// src/lib/products-requests.test.ts imports it too and holds the recording to
// it: the same requests in the same order, each body built the same way, and
// each reply still showing what its step says. Change something here, then
// rerun `npm run record:api`.
import { AVERAGE } from './cli-sessions.spec.mjs';

// The example file, in English: the one /products/cli shows.
export { AVERAGE };

export const API = 'https://api.legesher.io';

// The one line the page's first window sends.
export const SNIPPET = 'print(sum(scores) / len(scores))';

// The mistake the checked file carries: the colon that ends its first line is
// left out. The same change to the English file gives the text the page lines
// the broken file up with to colour it.
export const withoutFirstColon = (text) => text.replace(':\n', '\n');

const isText = (value) => typeof value === 'string' && value.trim() !== '';

// What a translation reply must show: the languages asked for, the pack pass
// alone, and a file that changed.
const translated = (reply, body) => [
  reply.source_lang === body.source_lang && reply.target_lang === body.target_lang ? '' : 'the reply names other languages than the request',
  reply.mode_used === 'standard' && reply.mode_fallback === false ? '' : 'the reply did not come from the standard pass',
  isText(reply.translated_source) && reply.translated_source !== body.source ? '' : 'the reply holds no translated source',
];

// Each request: its address, how its body is built (from the replies before
// it, by id), the status it must answer with, and `shows`, which lists what is
// wrong with a reply, or nothing when the reply shows what the step says. The
// recorder stops on the first request whose status differs or whose reply
// shows a problem. No request carries a key.
export const REQUESTS = [
  {
    id: 'snippet',
    label: 'One line of Python sent to the Legesher Bridge API, and the same line sent back with its Python words in Arabic',
    method: 'POST',
    path: '/v1/translate/snippet',
    body: () => ({ source: SNIPPET, source_lang: 'en', target_lang: 'ar' }),
    status: 200,
    shows: translated,
  },
  {
    id: 'translate',
    label: 'average.py sent to the Legesher Bridge API in English, and the same file sent back with its Python words in Arabic',
    method: 'POST',
    path: '/v1/translate',
    body: () => ({ source: AVERAGE, source_lang: 'en', target_lang: 'ar' }),
    status: 200,
    shows: translated,
  },
  {
    id: 'validate',
    label: 'The Arabic average.py, missing the colon on its first line, sent to be checked: the reply says it is not valid and names line 1',
    method: 'POST',
    path: '/v1/validate',
    body: (replies) => ({ source: withoutFirstColon(replies.translate.translated_source), language: 'ar' }),
    status: 200,
    shows: (reply, body) => [
      body.source.split('\n')[0].endsWith(':') ? 'the file sent still has its first colon' : '',
      reply.valid === false ? '' : 'the reply calls the broken file valid',
      reply.issue?.line === 1 && isText(reply.issue?.message) ? '' : 'the reply does not name line 1 with a message',
    ],
  },
  {
    id: 'explain',
    label: 'The Arabic average.py sent with a request to explain it in Hindi: the reply lists each Python word in the file, in Arabic and in Hindi',
    method: 'POST',
    path: '/v1/explain',
    body: (replies) => ({ source: replies.translate.translated_source, code_lang: 'ar', explain_in: 'hi' }),
    status: 200,
    shows: (reply, body) => [
      reply.code_lang === 'ar' && reply.explain_in === 'hi' ? '' : 'the reply names other languages than the request',
      Array.isArray(reply.constructs) && reply.constructs.length > 0 ? '' : 'the reply lists no words',
      (reply.constructs ?? []).every((row) => isText(row.construct) && isText(row.in_explain_lang) && body.source.includes(row.in_code_lang))
        ? ''
        : 'a listed word is not in the file, or has no word in the other language',
      reply.validation?.valid === true ? '' : 'the reply calls the file not valid',
    ],
  },
];

/** What is wrong with a reply to the request `spec`, sent with `body`: an empty list when nothing is. */
export const problems = (spec, reply, body) => spec.shows(reply, body).filter(Boolean);
