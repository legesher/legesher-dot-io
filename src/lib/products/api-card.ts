// The Legesher Bridge API card on /features (src/components/Products.astro).
// Its window shows one request and a reply that were written by hand, not
// recorded: api-card.written.json. The request is the first recorded request
// of /products/api with one field added, which asks for the names in the code
// to be translated as well; the recorder sends no key and the API refuses
// that request when it carries none, so it cannot be recorded. The reply has the
// fields the API gives such an answer.
//
// Nothing here reaches /products/api: that page draws api-requests.json and
// only that. scripts/record-api-requests.mjs neither reads nor writes the
// hand-written file. src/lib/api-card.test.ts holds all of this.
import { API } from './api';
import card from './api-card.written.json';
import type { Exchange, RequestDrawing } from './types';

/** Requests and replies written by hand, each built on a recorded request. */
export interface WrittenExchanges {
  written: {
    /** Who wrote the replies. Always "hand": none of them was recorded. */
    by: string;
    date: string;
    /** The recorded request each written request is built on, by its name in the recording. */
    from: string;
    note: string;
  };
  exchanges: Record<string, Exchange>;
}

export const API_CARD_WRITTEN: WrittenExchanges = card;

/** The fields a written request adds to the recorded request it is built on. */
export const ADDED_TO_REQUEST = { enhanced: true } as const;

/** The one written exchange, by name: the card shows it and nothing else does. */
export const API_CARD_REQUEST = 'names';

const text = (value: unknown, what: string): string => {
  if (typeof value !== 'string') throw new Error(`The written exchange holds no ${what}.`);
  return value;
};

const { written, exchanges } = API_CARD_WRITTEN;
if (written.by !== 'hand') throw new Error('api-card.written.json holds only what was written by hand, and says so.');
const recorded = API.requests.exchanges[written.from];
if (!recorded) throw new Error(`The written request is built on "${written.from}", which the recording does not hold.`);
const exchange = exchanges[API_CARD_REQUEST];
if (!exchange) throw new Error(`api-card.written.json holds no exchange named "${API_CARD_REQUEST}".`);
// The same address and body as the recorded request, with the added fields and no other change.
if (
  exchange.request.method !== recorded.request.method ||
  exchange.request.path !== recorded.request.path ||
  JSON.stringify(exchange.request.body) !== JSON.stringify({ ...recorded.request.body, ...ADDED_TO_REQUEST })
) {
  throw new Error(`The written request is no longer the recorded "${written.from}" request with ${JSON.stringify(ADDED_TO_REQUEST)} added.`);
}

const source = text(exchange.request.body.source, 'source');

export const API_CARD: { exchange: Exchange; drawing: RequestDrawing } = {
  exchange,
  // Each code field names its language, as the request and the reply do, and
  // the English text its colours line up with.
  drawing: {
    requestCode: { source: { lang: text(exchange.request.body.source_lang, 'source language'), like: source } },
    show: ['translated_source'],
    responseCode: { translated_source: { lang: text(exchange.response.body.target_lang, 'target language'), like: source } },
  },
};
