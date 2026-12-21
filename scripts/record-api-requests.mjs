// Records what /products/api shows by sending each request to the Legesher
// Bridge API for real, and writes the requests and their replies to
// src/lib/products/api-requests.json. The page draws that file; it never makes
// up a reply. Run it again when the API or its Language Packs change:
//
//     npm run record:api
//
// Needs the network and nothing else: Node sends the requests. The requests,
// their order and what each reply must show are in
// scripts/api-requests.spec.mjs. A later request can be built from an earlier
// reply, so the file the page checks and explains is the file the API sent
// back.
//
// No request carries a key. The script sets no Authorization header and reads
// no environment variable, so no key can reach the recording. The API allows
// only so much use without a key; when it refuses a request, the script stops
// without writing anything.
//
// Nothing the API sent is edited. Reply headers are not recorded: they count
// usage and name the request, and differ on every run.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { API, REQUESTS, problems } from './api-requests.spec.mjs';

const root = join(import.meta.dirname, '..');
const outPath = join(root, 'src', 'lib', 'products', 'api-requests.json');

const send = async (method, path, body) => {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${method} ${path} answered ${response.status} with a body that is not JSON:\n${text.slice(0, 500)}`);
  }
  return { status: response.status, body: json };
};

// What is running: the service, its engine, and how many languages it lists.
const health = await send('GET', '/v1/health');
if (health.status !== 200 || health.body.status !== 'ok') throw new Error(`The API is not healthy:\n${JSON.stringify(health.body, null, 2)}`);
const languages = await send('GET', '/v1/languages');
if (languages.status !== 200 || !Number.isInteger(languages.body.count)) throw new Error(`GET /v1/languages answered ${languages.status} with no count.`);

const replies = {};
const exchanges = {};
for (const spec of REQUESTS) {
  const body = spec.body(replies);
  const response = await send(spec.method, spec.path, body);
  if (response.status !== spec.status) {
    throw new Error(`${spec.id}: ${spec.method} ${spec.path} answered ${response.status} (expected ${spec.status}):\n${JSON.stringify(response.body, null, 2)}`);
  }
  const wrong = problems(spec, response.body, body);
  if (wrong.length) {
    throw new Error(`${spec.id}: ${spec.method} ${spec.path} does not show what its step says (${wrong.join('; ')}):\n${JSON.stringify(response.body, null, 2)}`);
  }
  replies[spec.id] = response.body;
  exchanges[spec.id] = { label: spec.label, request: { method: spec.method, path: spec.path, body }, response };
}

const record = {
  recorded: {
    api: API,
    service: health.body.version,
    engine: health.body.foundation.core_version,
    languages: languages.body.count,
    date: new Date().toISOString().slice(0, 10),
    script: 'scripts/record-api-requests.mjs',
  },
  exchanges,
};

writeFileSync(outPath, `${JSON.stringify(record, null, 2)}\n`);
console.log(
  `Wrote ${outPath}: ${REQUESTS.length} requests and their replies, from ${API} (service ${record.recorded.service}, engine ${record.recorded.engine}, ${record.recorded.languages} languages).`,
);
