// The words on /products/api. Its windows show api-requests.json, which
// scripts/record-api-requests.mjs writes by sending each request to the
// Legesher Bridge API; rerun it (npm run record:api) when the API or its
// Language Packs change.
import { AVERAGE, withoutFirstColon } from '../../../scripts/api-requests.spec.mjs';
import { LINKS } from '../links';
import { PLANS } from '../pricing';
import recording from './api-requests.json';
import type { Exchange, RequestPage, RequestRecording } from './types';

const requests = recording as RequestRecording;
const { snippet, translate, validate, explain } = requests.exchanges;

// The docs' guide to the API: its first request, keys, errors and limits, and
// the reference for every route.
export const API_GUIDE = `${LINKS.docs}api/`;

// The variable the docs' guide keeps a key in. The page shows the variable,
// never a key.
export const KEY_VARIABLE = 'LEGESHER_API_KEY';

/**
 * A recorded request as a curl command, with the key header the docs' guide
 * sends. The recorder sent the same address and body without that header.
 * The body is JSON inside single quotes, so it may hold none.
 */
export function curlFor(exchange: Exchange, api = requests.recorded.api): string {
  const { method, path, body } = exchange.request;
  if (method !== 'POST') throw new Error(`The command is written for a POST request, not ${method}.`);
  // One field after another, a space after each colon and comma: the same JSON value, easier to read.
  const json = `{${Object.entries(body)
    .map(([name, value]) => `${JSON.stringify(name)}: ${JSON.stringify(value)}`)
    .join(', ')}}`;
  if (json.includes("'")) throw new Error('The request body holds a single quote, which the command cannot carry.');
  return `curl ${api}${path} -H "Authorization: Bearer $${KEY_VARIABLE}" -H "Content-Type: application/json" -d '${json}'`;
}

// What each plan says about the API on /pricing, in that page's own words:
// "limited usage on Community". The pricing page holds the numbers.
const usageLine = /^(\w+ usage) of the Legesher Bridge API$/;
export const USAGE_BY_PLAN: readonly string[] = PLANS.flatMap((plan) =>
  [...plan.includes, ...(plan.adds ?? [])].flatMap((line) => {
    const usage = line.match(usageLine)?.[1];
    return usage ? [`${usage.toLowerCase()} on ${plan.name}`] : [];
  }),
);

const text = (value: unknown, what: string): string => {
  if (typeof value !== 'string') throw new Error(`The recording holds no ${what}.`);
  return value;
};
const issue = validate.response.body.issue as { line?: number } | null;

export const API: RequestPage = {
  slug: 'api',
  name: 'Legesher Bridge API',
  meta: {
    title: 'Legesher Bridge API | Legesher',
    description: `Add Python in ${requests.recorded.languages} languages to whatever you build. Send a file to the Legesher Bridge API and get it back with Python's words in your language, check a file without running it, and get the words to explain it.`,
  },
  headline: ['Python in your language,', 'for whatever you build.'],
  install: {
    command: curlFor(snippet),
    copyLabel: 'Copy the command',
    other: { label: 'Create an account to get your key.', href: LINKS.appSignup },
  },
  hero: { request: 'snippet' },
  steps: [
    {
      kind: 'request',
      title: 'Translate a file',
      text: "Send a Python file, the language it is written in, and the language you want it in. The same program comes back with Python's own words in that language. Your names and your text stay as you wrote them.",
      request: 'translate',
    },
    {
      kind: 'request',
      title: 'Check it',
      text: `Send a file written in any of the ${requests.recorded.languages} languages, and the API checks it as Python without running it. This one is missing a colon, and the reply names the line.`,
      request: 'validate',
    },
    {
      kind: 'request',
      title: 'Explain it',
      text: "Ask for the Python words a file uses, in the language it is written in and in your reader's language. Here the words of an Arabic file come back beside the Hindi ones, ready for your app or your model to explain.",
      request: 'explain',
    },
  ],
  handoff: {
    heading: 'Get your key',
    text: `Every plan includes the Legesher Bridge API: ${new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(USAGE_BY_PLAN)}.`,
    more: { label: 'See what each plan includes', href: '/pricing' },
    learn: { label: 'Read the API guide', href: API_GUIDE },
    start: { label: 'Start Building in Your Language', href: LINKS.appSignup },
  },
  requests,
  // Each code field names its language, as the request or the reply does, and
  // the English text its colours line up with.
  drawings: {
    snippet: {
      requestCode: { source: { lang: text(snippet.request.body.source_lang, 'source language'), like: text(snippet.request.body.source, 'source') } },
      show: ['translated_source'],
      responseCode: { translated_source: { lang: text(snippet.response.body.target_lang, 'target language'), like: text(snippet.request.body.source, 'source') } },
    },
    translate: {
      requestCode: { source: { lang: text(translate.request.body.source_lang, 'source language'), like: AVERAGE } },
      show: ['translated_source'],
      responseCode: { translated_source: { lang: text(translate.response.body.target_lang, 'target language'), like: AVERAGE } },
    },
    validate: {
      // The line the reply names is marked in the file that was sent.
      requestCode: { source: { lang: text(validate.request.body.language, 'language'), like: withoutFirstColon(AVERAGE), marked: issue?.line } },
      show: ['valid', 'issue'],
    },
    explain: {
      requestCode: { source: { lang: text(explain.request.body.code_lang, 'code language'), like: AVERAGE } },
      show: ['constructs'],
      columnLangs: {
        constructs: {
          in_code_lang: text(explain.response.body.code_lang, 'code language'),
          in_explain_lang: text(explain.response.body.explain_in, 'explanation language'),
        },
      },
    },
  },
};
