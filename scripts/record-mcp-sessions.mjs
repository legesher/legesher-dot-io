// Records everything /products/mcp shows that comes out the same each time,
// by running the published Legesher MCP server and CLI for real, and writes it
// to src/lib/products/mcp-sessions.json. Run it again at each release of
// either:
//
//     npm run record:mcp
//
// Needs uv (https://docs.astral.sh/uv/) and the network. It works in a
// throwaway folder with an empty HOME and a fresh uv cache, so the server is
// the one a new visitor gets and it runs with no account and no key. No model
// is involved: the script is the client, and it speaks the Model Context
// Protocol to the server over standard input and output.
//
// What it records is described in scripts/mcp-sessions.spec.mjs:
//
// - How to add the server to each client, read from the README the published
//   package carries. The script starts the server with the command each setup
//   names and stops unless the pinned version answers.
// - The programs in the recorded conversations (mcp-chats.json), each run with
//   the published CLI, and their English versions, which colour them.
// - The answers to two more requests a person can make.
//
// It also sends the server every request the conversations sent, and stops
// unless the server still gives the answer that was recorded.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import {
  BROKEN,
  CLIENTS,
  CLI_VERSION,
  FILES,
  OPTIONAL_KEY,
  PACKAGE,
  PYTHON,
  REQUESTS,
  SERVER_NAME,
  VERSION,
  codeIn,
  fixPrompt,
  kept,
  launchOf,
  readmeSection,
  withoutOptional,
} from './mcp-sessions.spec.mjs';

const root = join(import.meta.dirname, '..');
const products = join(root, 'src', 'lib', 'products');
const outPath = join(products, 'mcp-sessions.json');
const { chats } = JSON.parse(readFileSync(join(products, 'mcp-chats.json'), 'utf-8'));
const REQUEST_TIMEOUT_MS = 120_000;
const CLOSE_TIMEOUT_MS = 5_000;
// What a character that could not be read is replaced by.
const LOST_CHARACTER = String.fromCodePoint(0xfffd);

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));
// Every spelling of the throwaway folder that could reach a reply, and this
// machine's home folder and user, which a tool's own message could name.
const LEAKS = [scratch, tmpdir(), realpathSync(tmpdir()), 'legesher-record-', homedir(), ...(userInfo().username.length > 3 ? [userInfo().username] : [])];
// Stopped from the keyboard, the script still takes its throwaway folder with it.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    rmSync(scratch, { recursive: true, force: true });
    process.exit(130);
  });
}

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

/** Asks the server one thing and returns the part of its answer the page draws on. */
async function ask(server, where, tool, args) {
  const result = await server.request('tools/call', { name: tool, arguments: args });
  if (result.isError) throw new Error(`${where}: the server answered ${tool} with an error:\n${JSON.stringify(result.content)}`);
  return kept(tool, result.structuredContent);
}

/** Runs the published CLI in the throwaway folder. */
function legesher(args) {
  const result = spawnSync(uvx, ['--quiet', '--from', `legesher==${CLI_VERSION}`, 'legesher', ...args], { cwd: work, env, encoding: 'utf-8' });
  if (result.error) throw result.error;
  return { exit: result.status, output: `${result.stdout}${result.stderr}`.trimEnd().replaceAll(`${work}/`, '') };
}

/** Runs one program and reads its English version, which the page colours it by. */
function run(where, language, file, code, exit) {
  writeFileSync(join(work, file), code);
  const ran = legesher(['run', file, '--lang', language]);
  if (ran.exit !== exit) throw new Error(`${where}: ${file} ended with ${ran.exit}, not ${exit}:\n${ran.output}`);
  const english = `english-${file}`;
  const translated = legesher(['translate', file, '--from', language, '--to', 'en', '--output', english]);
  if (translated.exit !== 0) throw new Error(`${where}: ${file} could not be put into English:\n${translated.output}`);
  const text = readFileSync(join(work, english), 'utf-8');
  rmSync(join(work, english));
  return { file, code, english: text, command: `legesher run ${file} --lang ${language}`, ...ran };
}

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

  // How to add the server to each client, from the README, and proof that it
  // starts the pinned server.
  const clients = [];
  let launch;
  for (const spec of CLIENTS) {
    const section = readmeSection(facts.readme, spec.heading);
    const given = spec.command ? section?.command : section?.block;
    if (!given) throw new Error(`${spec.client}: the ${PACKAGE} ${VERSION} README has no "${spec.heading}" section with its setup`);
    if (spec.file && section.file !== spec.file) throw new Error(`${spec.client}: the README names its file "${section.file}", the spec says "${spec.file}"`);
    const text = spec.command ? given : withoutOptional(given);
    if (!spec.command) {
      const whole = JSON.parse(given);
      delete spec.entry(whole)[OPTIONAL_KEY];
      if (!isDeepStrictEqual(JSON.parse(text), whole)) throw new Error(`${spec.client}: taking "${OPTIONAL_KEY}" out of the README's config changed something else:\n${text}`);
    }
    const starts = launchOf(spec, text);
    const server = connect(starts);
    try {
      const { name, version } = (await server.open()).serverInfo ?? {};
      if (name !== SERVER_NAME || version !== VERSION) {
        throw new Error(
          `${spec.client}: "${starts.command} ${starts.args.join(' ')}" started ${name} ${version}, not ${SERVER_NAME} ${VERSION}. ` +
            'If PyPI serves a newer release, change VERSION in scripts/mcp-sessions.spec.mjs and record again.',
        );
      }
    } finally {
      await server.close();
    }
    launch ??= starts;
    if (!isDeepStrictEqual(starts, launch)) throw new Error(`${spec.client}: its setup starts the server with a different command than ${CLIENTS[0].client}'s`);
    clients.push({ id: spec.id, client: spec.client, ...(spec.file && { file: spec.file }), text });
  }

  // The conversations' requests, asked again, and the two requests of the page's own.
  const answers = {};
  const server = connect(launch);
  try {
    await server.open();
    for (const [language, conversation] of Object.entries(chats)) {
      for (const [id, chat] of Object.entries(conversation)) {
        for (const [index, call] of chat.calls.entries()) {
          const where = `${language}, ${id}, request ${index + 1}`;
          const answer = await ask(server, where, call.tool, call.arguments);
          if (!isDeepStrictEqual(answer, call.answer)) {
            throw new Error(`${where}: ${call.tool} no longer answers as it did in the conversation. Record that conversation again.\nThen: ${JSON.stringify(call.answer)}\nNow:  ${JSON.stringify(answer)}`);
          }
        }
      }
    }
    for (const [id, request] of Object.entries(REQUESTS)) answers[id] = await ask(server, id, request.tool, request.arguments);
  } finally {
    await server.close();
  }

  // The programs: the one each reply wrote, the one that stops, and its fix.
  const programs = {};
  for (const [language, conversation] of Object.entries(chats)) {
    const broken = run(`${language}, the program that stops`, language, FILES.fix, BROKEN[language], 1);
    if (conversation.fix.prompt !== fixPrompt(language, broken.output)) {
      throw new Error(`${language}: the CLI no longer prints the error the conversation was about. Record that conversation again.\n${broken.output}`);
    }
    programs[language] = {
      ask: run(`${language}, ask`, language, FILES.ask, codeIn(conversation.ask.reply), 0),
      broken,
      fix: run(`${language}, fix`, language, FILES.fix, codeIn(conversation.fix.reply), 0),
    };
  }

  const record = {
    recorded: {
      server: `${PACKAGE} ${VERSION}`,
      cli: `legesher ${CLI_VERSION}`,
      packs: `legesher-i18n ${facts.packs}`,
      command: [launch.command, ...launch.args].join(' '),
      python: facts.python,
      platform: process.platform === 'darwin' ? 'macOS' : process.platform,
      date: new Date().toISOString().slice(0, 10),
      script: 'scripts/record-mcp-sessions.mjs',
    },
    clients,
    answers,
    programs,
  };

  const text = `${JSON.stringify(record, null, 2)}\n`;
  if (text.includes(LOST_CHARACTER)) throw new Error(`A character was lost while it was read:\n${text}`);
  const leak = LEAKS.find((trace) => text.includes(trace));
  if (leak) throw new Error(`The recording holds a path or a name of this machine (${leak}):\n${text}`);
  writeFileSync(outPath, text);
  const requests = Object.values(chats).flatMap((conversation) => Object.values(conversation)).flatMap((chat) => chat.calls).length;
  console.log(
    `Wrote ${outPath}: ${clients.length} clients and ${Object.keys(programs).length * 3} programs, from ${PACKAGE} ${VERSION} and legesher ${CLI_VERSION} on Python ${facts.python}. ` +
      `The server gave the same answer to all ${requests} requests in the conversations.`,
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
