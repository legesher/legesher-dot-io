// Records the conversations /products/mcp replays, and writes them to
// src/lib/products/mcp-chats.json:
//
//     npm run record:mcp-chats -- --language es
//
// Each is a real one: Claude Code, signed in, with the published Legesher MCP
// server as its only tools, the model and instructions in
// scripts/mcp-sessions.spec.mjs, and no settings, files or memory of this
// machine's. The script keeps what was said and what the server answered,
// word for word, and nothing about the machine or the account.
//
// A model answers differently each time, so a conversation is recorded once
// and read before it is committed. To keep one that was recorded by hand, pass
// the folder with what was sent (ask.txt, fix.txt) and the
// `--output-format stream-json` output (ask.jsonl, fix.jsonl), and the day it
// took place:
//
//     npm run record:mcp-chats -- --language ar --from <folder> --date 2026-12-04
//
// Then run `npm run record:mcp`, which checks every answer against the server
// again and runs every program.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { ASSISTANT, BROKEN, CLI_VERSION, EXCERPTS, FILES, LANGUAGES, MODEL, PACKAGE, PROMPTS, PYTHON, SYSTEM_PROMPT, VERSION, codeIn, excerptOf, fixPrompt, kept } from './mcp-sessions.spec.mjs';

const outPath = join(import.meta.dirname, '..', 'src', 'lib', 'products', 'mcp-chats.json');
const { values } = parseArgs({ options: { language: { type: 'string' }, from: { type: 'string' }, date: { type: 'string' } } });
const { language, from } = values;
if (!LANGUAGES.includes(language)) throw new Error(`--language must be one of ${LANGUAGES.join(', ')}`);
if (from && !/^\d{4}-\d{2}-\d{2}$/.test(values.date ?? '')) throw new Error('--from needs --date, the day the conversation took place');
const date = values.date ?? new Date().toISOString().slice(0, 10);

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));
// Stopped from the keyboard, the script still takes its throwaway folder with it.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    rmSync(scratch, { recursive: true, force: true });
    process.exit(130);
  });
}
const uvx = (args, options = {}) => execFileSync('uvx', ['--quiet', '--python', PYTHON, ...args], { cwd: scratch, encoding: 'utf-8', ...options });

/** What the broken program prints when the published CLI runs it, without the throwaway folder in front of the file's name. */
function printedByBroken() {
  writeFileSync(join(scratch, FILES.fix), BROKEN[language]);
  try {
    uvx(['--from', `legesher==${CLI_VERSION}`, 'legesher', 'run', FILES.fix, '--lang', language], { stdio: 'pipe' });
  } catch (error) {
    return `${error.stdout}${error.stderr}`.trimEnd().replaceAll(`${scratch}/`, '');
  }
  throw new Error('The broken program ran without an error.');
}

function converse(prompt) {
  const config = join(scratch, 'mcp.json');
  writeFileSync(config, JSON.stringify({ mcpServers: { legesher: { command: 'uvx', args: [`${PACKAGE}==${VERSION}`] } } }));
  return execFileSync(
    'claude',
    [
      '-p', prompt,
      '--model', MODEL,
      '--mcp-config', config, '--strict-mcp-config',
      '--setting-sources', 'project',
      '--tools', '', '--allowedTools', 'mcp__legesher',
      '--system-prompt', SYSTEM_PROMPT,
      '--output-format', 'stream-json', '--verbose', '--no-session-persistence',
    ],
    { cwd: scratch, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] },
  );
}

/** What was said and what the server answered, out of a stream of Claude Code's messages. */
function distilled(stream, prompt, heading) {
  const messages = stream.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const init = messages.find((message) => message.subtype === 'init') ?? {};
  const model = init.model ?? '';
  if (!model.startsWith(MODEL)) throw new Error(`The conversation was with ${model}, not ${MODEL}`);
  // What the assistant was given to work with: the server, connected, and its tools alone.
  const servers = (init.mcp_servers ?? []).map((server) => `${server.name} ${server.status}`);
  if (servers.join() !== 'legesher connected') throw new Error(`The assistant had these servers, not the Legesher one alone: ${servers.join(', ') || 'none'}`);
  const others = (init.tools ?? []).filter((name) => !name.startsWith('mcp__legesher__'));
  if (!init.tools?.length || others.length) throw new Error(`The assistant had tools that are not the server's: ${others.join(', ') || 'none listed'}`);
  const parts = (type) => messages.filter((message) => message.type === type).flatMap((message) => message.message.content);
  const answers = new Map(
    parts('user').filter((part) => part.type === 'tool_result').map((part) => [part.tool_use_id, part]),
  );
  const calls = parts('assistant').filter((part) => part.type === 'tool_use').map((part) => {
    const answer = answers.get(part.id);
    const tool = part.name.replace(/^mcp__legesher__/, '');
    if (tool === part.name) throw new Error(`The conversation used a tool that is not the server's: ${part.name}`);
    if (!answer || answer.is_error) throw new Error(`${tool} was answered with an error`);
    const text = typeof answer.content === 'string' ? answer.content : answer.content.map((piece) => piece.text ?? '').join('');
    return { tool, arguments: part.input, answer: kept(tool, JSON.parse(text)) };
  });
  if (!calls.length) throw new Error('The assistant answered without asking the server anything.');
  const reply = parts('assistant').filter((part) => part.type === 'text').at(-1).text;
  codeIn(reply);
  excerptOf(reply, heading);
  return { date, prompt, calls, reply };
}

try {
  const printed = printedByBroken();
  const prompts = { ask: PROMPTS[language].ask, fix: fixPrompt(language, printed) };
  const chats = {};
  for (const [id, prompt] of Object.entries(prompts)) {
    if (from && readFileSync(join(from, `${id}.txt`), 'utf-8').trim() !== prompt) throw new Error(`${id}: what was sent is not what the spec says`);
    const stream = from ? readFileSync(join(from, `${id}.jsonl`), 'utf-8') : converse(prompt);
    chats[id] = distilled(stream, prompt, EXCERPTS[language][id]);
  }
  const before = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf-8')).chats : {};
  const all = { ...before, [language]: chats };
  const record = {
    recorded: { assistant: ASSISTANT, server: `${PACKAGE} ${VERSION}`, script: 'scripts/record-mcp-chats.mjs' },
    chats: Object.fromEntries(LANGUAGES.filter((code) => all[code]).map((code) => [code, all[code]])),
  };
  const text = `${JSON.stringify(record, null, 2)}\n`;
  const traces = [scratch, tmpdir(), realpathSync(tmpdir()), homedir(), 'legesher-record-', ...(userInfo().username.length > 3 ? [userInfo().username] : [])];
  for (const trace of traces) if (text.includes(trace)) throw new Error(`The conversation holds a path or a name of this machine (${trace})`);
  writeFileSync(outPath, text);
  console.log(`Wrote ${outPath}: ${Object.entries(chats).map(([id, chat]) => `${id}, ${chat.calls.length} requests to the server`).join('; ')}. Read it before committing it.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
