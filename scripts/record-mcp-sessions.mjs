// Records what /products/mcp shows by running the published Legesher MCP
// server for real, and writes it to src/lib/products/mcp-sessions.json. The
// page draws that file; it never makes up a reply. Run it again at each
// server release:
//
//     npm run record:mcp
//
// Needs uv (https://docs.astral.sh/uv/) and the network. It works in a
// throwaway folder with an empty HOME and a fresh uv cache, so the server is
// the one a new visitor gets and it runs with no account and no key. No model
// is involved: the script is the client, and it speaks the Model Context
// Protocol to the server over standard input and output.
//
// It records two things, both described in scripts/mcp-sessions.spec.mjs:
//
// - The client configs, read from the README the published package carries.
//   Each config is the README's own block without its optional debug entry.
//   The script then starts the server with the command and arguments that
//   config names and stops unless the server answers as the pinned version.
// - The sessions: each request sent to the server the opening client's config
//   starts, and the fields of the reply the spec keeps.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  CLIENTS,
  OPENING_CLIENT,
  OPTIONAL_KEY,
  PACKAGE,
  PYTHON,
  SERVER_NAME,
  SESSIONS,
  VERSION,
  filled,
  kept,
  launchOf,
  readmeSection,
  withoutOptional,
} from './mcp-sessions.spec.mjs';

const root = join(import.meta.dirname, '..');
const outPath = join(root, 'src', 'lib', 'products', 'mcp-sessions.json');
const REQUEST_TIMEOUT_MS = 120_000;
const CLOSE_TIMEOUT_MS = 5_000;
// What a character that could not be read is replaced by.
const LOST_CHARACTER = String.fromCodePoint(0xfffd);

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));
// Every spelling of the throwaway folder that could reach a reply.
const LEAKS = [scratch, tmpdir(), realpathSync(tmpdir()), 'legesher-record-'];

// uv itself, and the folder its Python installs live in, come from this
// machine; everything else the server sees is the throwaway folder.
const uvx = execFileSync('/bin/sh', ['-c', 'command -v uvx'], { encoding: 'utf-8' }).trim();
const pythonDir = execFileSync('uv', ['python', 'dir'], { encoding: 'utf-8' }).trim();

const home = join(scratch, 'home');
const work = join(scratch, 'work');
mkdirSync(home);
mkdirSync(work);
const env = {
  PATH: `${dirname(uvx)}:/usr/bin:/bin`,
  HOME: home,
  LANG: 'en_US.UTF-8',
  LC_ALL: 'en_US.UTF-8',
  PYTHONIOENCODING: 'utf-8',
  UV_CACHE_DIR: join(scratch, 'uv-cache'),
  UV_PYTHON_INSTALL_DIR: pythonDir,
  UV_PYTHON: PYTHON,
  UV_NO_PROGRESS: '1',
};

/** Starts a server and speaks the protocol to it: one JSON message per line. */
function connect({ command, args }) {
  // In a process group of its own: uvx runs the server as its child, and the
  // group is how close() reaches both.
  const child = spawn(command, args, { cwd: work, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
  const waiting = new Map();
  let buffer = '';
  let errors = '';
  let next = 0;
  let closed = false;
  const fail = (error) => {
    for (const { reject, timer } of waiting.values()) {
      clearTimeout(timer);
      reject(error);
    }
    waiting.clear();
  };
  child.on('error', fail);
  // Every process that could write to it is gone, not only the one started.
  child.on('close', () => (closed = true));
  child.on('exit', (code) => fail(new Error(`"${command} ${args.join(' ')}" exited with ${code} before it answered:\n${errors}`)));
  // Decoded as one stream: a character split over two chunks stays whole.
  child.stdout.setEncoding('utf-8');
  child.stderr.setEncoding('utf-8');
  child.stderr.on('data', (data) => (errors += data));
  child.stdout.on('data', (data) => {
    buffer += data;
    for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
      const line = buffer.slice(0, at).trim();
      buffer = buffer.slice(at + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
        if (!message || typeof message !== 'object') throw new TypeError('not an object');
      } catch {
        fail(new Error(`"${command} ${args.join(' ')}" wrote a line that is not a message:\n${line.slice(0, 500)}`));
        return;
      }
      const pending = waiting.get(message.id);
      if (!pending) continue;
      waiting.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(`${pending.method}: ${JSON.stringify(message.error)}`));
      else pending.resolve(message.result);
    }
  });
  const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      const timer = setTimeout(() => reject(new Error(`${method}: no answer in ${REQUEST_TIMEOUT_MS / 1000} seconds:\n${errors}`)), REQUEST_TIMEOUT_MS);
      waiting.set(id, { resolve, reject, timer, method });
      send({ id, method, params });
    });
  return {
    request,
    /** The handshake every client opens with; answers with what the server says it is. */
    async open() {
      const hello = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'legesher.io recorder', version: '1' } });
      send({ method: 'notifications/initialized' });
      return hello;
    },
    /**
     * Stops the server and waits until it is gone, so the throwaway folder is
     * not deleted while it runs. One that does not stop when asked is stopped.
     */
    async close() {
      child.removeAllListeners('exit');
      if (!child.pid || closed) return;
      const gone = new Promise((resolve) => child.once('close', resolve));
      child.stdin.end();
      child.kill();
      const force = setTimeout(() => {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          // It stopped on its own in the meantime.
        }
      }, CLOSE_TIMEOUT_MS);
      await gone;
      clearTimeout(force);
    },
  };
}

const sameLaunch = (a, b) => a.command === b.command && JSON.stringify(a.args) === JSON.stringify(b.args);

try {
  // The pinned package's README and the versions installed with it.
  const facts = JSON.parse(
    execFileSync(
      uvx,
      [
        '--from',
        `${PACKAGE}==${VERSION}`,
        'python',
        '-c',
        'import importlib.metadata as m, json, sys; d = m.metadata(sys.argv[1]); ' +
          "print(json.dumps({'python': sys.version.split()[0], 'readme': d.get_payload() or d['Description'], " +
          "'packs': m.version('legesher-i18n')}))",
        PACKAGE,
      ],
      { cwd: work, env, encoding: 'utf-8', maxBuffer: 16 * 1024 * 1024 },
    ),
  );

  // Each client's config, from the README, and proof that its command starts
  // the pinned server.
  const clients = [];
  const launches = {};
  let protocol;
  for (const spec of CLIENTS) {
    const section = readmeSection(facts.readme, spec.heading);
    if (!section?.block) throw new Error(`${spec.client}: the ${PACKAGE} ${VERSION} README has no "${spec.heading}" section with a JSON config`);
    if (section.file !== spec.file) throw new Error(`${spec.client}: the README names its file "${section.file}", the spec says "${spec.file}"`);
    const text = withoutOptional(section.block);
    const whole = JSON.parse(section.block);
    delete spec.entry(whole)[OPTIONAL_KEY];
    if (JSON.stringify(JSON.parse(text)) !== JSON.stringify(whole)) {
      throw new Error(`${spec.client}: taking "${OPTIONAL_KEY}" out of the README's config changed something else:\n${text}`);
    }
    const launch = launchOf(spec.entry(JSON.parse(text)));
    const server = connect(launch);
    try {
      const hello = await server.open();
      const { name, version } = hello.serverInfo ?? {};
      if (name !== SERVER_NAME || version !== VERSION) {
        throw new Error(
          `${spec.client}: "${launch.command} ${launch.args.join(' ')}" started ${name} ${version}, not ${SERVER_NAME} ${VERSION}. ` +
            'If PyPI serves a newer release, change VERSION in scripts/mcp-sessions.spec.mjs and record again.',
        );
      }
      protocol = hello.protocolVersion;
    } finally {
      await server.close();
    }
    launches[spec.id] = launch;
    clients.push({ id: spec.id, client: spec.client, file: spec.file, text });
  }
  const launch = launches[OPENING_CLIENT];
  if (!launch) throw new Error(`OPENING_CLIENT "${OPENING_CLIENT}" is not one of CLIENTS`);
  const differs = CLIENTS.find((spec) => !sameLaunch(launches[spec.id], launch));
  if (differs) throw new Error(`${differs.client}: its config starts the server with a different command than ${OPENING_CLIENT}'s, and the page shows one command`);

  // The sessions, each on a server started fresh from the opening client's config.
  const exchanges = {};
  for (const [id, spec] of Object.entries(SESSIONS)) {
    const server = connect(launch);
    try {
      await server.open();
      const steps = [];
      for (const exchange of spec.exchanges) {
        const params = filled(exchange.params, steps.at(-1)?.reply);
        const result = await server.request(exchange.method, params);
        const where = `${id}: ${exchange.method} ${params.name ?? ''}`.trim();
        if (result.isError) throw new Error(`${where}: the server answered with an error:\n${JSON.stringify(result.content)}`);
        const reply = kept(result, exchange.keep);
        const shown = JSON.stringify(reply);
        for (const [key, fields] of Object.entries(exchange.keep)) {
          const items = [reply[key]].flat();
          const missing = fields.find((field) => !items.length || items.some((item) => !item || !(field in item)));
          if (missing) throw new Error(`${where}: the reply has no ${key}.${missing}:\n${JSON.stringify(result).slice(0, 2000)}`);
        }
        if (exchange.includes && !shown.includes(JSON.stringify(exchange.includes).slice(1, -1))) {
          throw new Error(`${where}: the reply does not contain "${exchange.includes}":\n${shown}`);
        }
        for (const [field, value] of Object.entries(exchange.returns ?? {})) {
          if (reply.structuredContent?.[field] !== value) throw new Error(`${where}: ${field} is not what the step says it returns:\n${reply.structuredContent?.[field]}`);
        }
        if (shown.includes(LOST_CHARACTER)) throw new Error(`${where}: a character of the reply was lost while it was read:\n${shown}`);
        const leak = LEAKS.find((trace) => shown.includes(trace));
        if (leak) throw new Error(`${where}: the reply holds a throwaway path (${leak}):\n${shown}`);
        steps.push({ request: { method: exchange.method, params }, reply });
      }
      exchanges[id] = { label: spec.label, steps };
    } finally {
      await server.close();
    }
  }

  const record = {
    recorded: {
      server: `${PACKAGE} ${VERSION}`,
      packs: `legesher-i18n ${facts.packs}`,
      command: [launch.command, ...launch.args].join(' '),
      protocol,
      python: facts.python,
      platform: process.platform === 'darwin' ? 'macOS' : process.platform,
      date: new Date().toISOString().slice(0, 10),
      script: 'scripts/record-mcp-sessions.mjs',
    },
    configs: { opens: OPENING_CLIENT, clients },
    exchanges,
  };

  writeFileSync(outPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(
    `Wrote ${outPath}: ${clients.length} client configs and ${Object.keys(exchanges).length} sessions, from ${PACKAGE} ${VERSION} on Python ${facts.python}.`,
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
