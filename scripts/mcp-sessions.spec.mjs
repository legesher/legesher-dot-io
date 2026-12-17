// What scripts/record-mcp-sessions.mjs records for /products/mcp: the server
// version, the client configs it reads from the published package, and the
// requests it sends to the running server. It has no side effects, so
// src/lib/products.test.ts imports it too and holds the recording to it: the
// same clients, the same requests in order, and only the reply fields named
// here. Change something here, then rerun `npm run record:mcp`.

export const PACKAGE = 'legesher-mcp';
export const VERSION = '0.3.3';
export const PYTHON = '3.12';

// The name the server gives itself when a client connects.
export const SERVER_NAME = 'legesher';

// The example program every request translates.
export const FILE_NAME = 'average.py';
export const AVERAGE = `def average(scores):
    return sum(scores) / len(scores)

print("Average:", average([90, 85, 77]))
`;

// The clients whose config file step 1 shows, in menu order. Each config is
// read from the published package's own README, under the heading named here:
// the file name is the first name the section gives, and the config is its
// first JSON block. `entry` finds the part of a config that says how to start
// the server; the recorder starts the server from exactly that, so a config
// that reaches the page is one whose command ran.
export const CLIENTS = [
  { id: 'claude-desktop', client: 'Claude Desktop', heading: 'Claude Desktop', file: 'claude_desktop_config.json', entry: (config) => config.mcpServers.legesher },
  { id: 'vscode', client: 'VS Code', heading: 'VS Code', file: '.vscode/mcp.json', entry: (config) => config.servers.legesher },
  { id: 'zed', client: 'Zed', heading: 'Zed', file: 'settings.json', entry: (config) => config.context_servers.legesher.command },
];

// The client the config window opens on. The sessions below are recorded
// from the server this client's config starts.
export const OPENING_CLIENT = 'claude-desktop';

// Every README config carries an optional `env` entry that turns on debug
// logs; the README says to drop it for the quiet default, and the page shows
// the config without it.
export const OPTIONAL_KEY = 'env';

/** The command and arguments a config's entry starts the server with. */
export function launchOf(entry) {
  return { command: entry.command ?? entry.path, args: entry.args ?? [] };
}

// Each session: the requests a client sends, in order. `keep` names the
// fields of the server's reply the page shows, and the recording holds those
// and nothing else: for an object, the listed fields; for a list, the listed
// fields of each item. A `{ previous: field }` argument is filled with that
// field of the reply before it. `includes` is text the kept reply must hold,
// and `returns` is a value one of its fields must equal; the script stops
// instead of recording a reply that does not show what its step says.
export const SESSIONS = {
  hero: {
    label: 'A client asks the server to translate average.py into Arabic, and the server returns the file with its keywords and built-ins in Arabic',
    exchanges: [
      {
        method: 'tools/call',
        params: { name: 'translate_to_native', arguments: { target_lang: 'ar', source: AVERAGE } },
        keep: { structuredContent: ['translated_source'] },
        includes: 'طَبْع',
      },
    ],
  },
  offers: {
    label: 'A client asks the server what it offers, and the server lists its tools, each with a description',
    exchanges: [{ method: 'tools/list', params: {}, keep: { tools: ['name', 'description'] }, includes: 'translate_to_native' }],
  },
  use: {
    label: 'A client asks the server to translate average.py into Hindi, then to translate the Hindi file back, and gets the same English file',
    exchanges: [
      {
        method: 'tools/call',
        params: { name: 'translate_to_native', arguments: { target_lang: 'hi', source: AVERAGE } },
        keep: { structuredContent: ['translated_source'] },
        includes: 'परिभाषितकरना',
      },
      {
        method: 'tools/call',
        params: { name: 'translate_to_source', arguments: { source_lang: 'hi', source: { previous: 'translated_source' } } },
        keep: { structuredContent: ['translated_source'] },
        returns: { translated_source: AVERAGE },
      },
    ],
  },
};

/** The part of a reply the page shows: the fields `keep` names, and whether a tool call failed. */
export function kept(result, keep) {
  const pick = (value, fields) => Object.fromEntries(fields.filter((field) => field in value).map((field) => [field, value[field]]));
  const reply = {};
  if ('isError' in result) reply.isError = result.isError;
  for (const [key, fields] of Object.entries(keep)) {
    const value = result[key];
    if (value === undefined) continue;
    reply[key] = Array.isArray(value) ? value.map((item) => pick(item, fields)) : pick(value, fields);
  }
  return reply;
}

/** A request's params with each `{ previous: field }` argument filled from the reply before it. */
export function filled(params, previousReply) {
  if (!params.arguments) return params;
  const fill = (value) => (value && typeof value === 'object' && 'previous' in value ? previousReply?.structuredContent?.[value.previous] : value);
  return { ...params, arguments: Object.fromEntries(Object.entries(params.arguments).map(([name, value]) => [name, fill(value)])) };
}

/**
 * A client's config as the page shows it: the README's own block with the
 * optional entry's line taken out, and the comma before it when it was the
 * last entry. The layout stays the README's.
 */
export function withoutOptional(block) {
  const lines = block.split('\n');
  const at = lines.findIndex((line) => new RegExp(`^\\s*"${OPTIONAL_KEY}":`).test(line));
  if (at < 0) return block;
  const last = !lines[at].trimEnd().endsWith(',');
  lines.splice(at, 1);
  if (last) lines[at - 1] = lines[at - 1].replace(/,\s*$/, '');
  return lines.join('\n');
}

/** One client's section of the README: the file it names first and its first JSON block. */
export function readmeSection(readme, heading) {
  const start = readme.indexOf(`\n### ${heading}\n`);
  if (start < 0) return undefined;
  const rest = readme.slice(start + heading.length + 6);
  const end = rest.search(/\n##+ /);
  const section = end < 0 ? rest : rest.slice(0, end);
  return {
    file: section.match(/`([^`\n]+)`/)?.[1],
    block: section.match(/```json\n([\s\S]*?)\n```/)?.[1],
  };
}
