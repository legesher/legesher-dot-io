// What /products/mcp shows, and how it is recorded. It has no side effects, so
// src/lib/mcp-page.test.ts imports it too and holds both recordings to it.
//
// The page draws two recordings:
//
// - src/lib/products/mcp-chats.json: real conversations with Claude, connected
//   to the published Legesher MCP server and to nothing else. Recorded with
//   `npm run record:mcp-chats`, which needs Claude Code signed in. A model
//   answers differently each time, so these are kept, not made again at every
//   release.
// - src/lib/products/mcp-sessions.json: everything that comes out the same
//   each time. `npm run record:mcp` needs no account and no model: it sends
//   the server every request the conversations sent and stops unless it
//   answers the same, runs every program in them with the published CLI, and
//   reads each client's setup from the package's own README.

export const PACKAGE = 'legesher-mcp';
export const VERSION = '0.3.3';
export const PYTHON = '3.13';

// The CLI that runs the programs.
export const CLI_VERSION = '0.31.1';

// The name the server gives itself when a client connects.
export const SERVER_NAME = 'legesher';

// The languages the conversation window offers, in menu order. It opens in
// the first.
export const LANGUAGES = ['ar', 'hi', 'es'];

// The assistant, and what it was told. The server's tools were the only tools
// it had.
export const MODEL = 'claude-opus-5-5';
export const ASSISTANT = 'Claude Opus 5.5';
export const SYSTEM_PROMPT = 'You are a helpful programming tutor. Use the tools available to you when they help.';

// The file each conversation's program is saved as when it is run.
export const FILES = { ask: 'invoices.py', fix: 'average.py' };

// What each person writes, in their own language. `ask` asks for a program;
// `fix` is followed by the program below and the error it stops with. Drafted
// for this page, not reviewed by a native speaker.
export const PROMPTS = {
  ar: {
    ask: 'اكتب لي برنامج بايثون قصيرًا يجمع فواتير هذا الشهر ويعرض المجموع وأكبر فاتورة. اجعل الكود باللغة العربية. ثم اشرح لي بالعربية كيف يعمل في جملتين أو ثلاث.',
    fix: 'شغّلت هذا الكود في أول يوم من الشهر، قبل وصول أي فاتورة، فظهر لي خطأ. اشرح لي بالعربية في جملتين لماذا حدث الخطأ، وأرني الكود المصحح بالعربية.',
  },
  hi: {
    ask: 'मेरे लिए एक छोटा पायथन प्रोग्राम लिखो जो इस महीने के सभी बिल जोड़े और कुल राशि और सबसे बड़ा बिल दिखाए। कोड हिंदी में हो। फिर मुझे हिंदी में दो-तीन वाक्यों में समझाओ कि यह कैसे काम करता है।',
    fix: 'मैंने यह कोड महीने के पहले दिन चलाया, जब तक कोई बिल नहीं आया था, और मुझे एक त्रुटि मिली। मुझे हिंदी में दो वाक्यों में समझाओ कि त्रुटि क्यों आई, और ठीक किया हुआ कोड हिंदी में दिखाओ।',
  },
  es: {
    ask: 'Escríbeme un programa corto en Python que sume las facturas de este mes y muestre el total y la factura más alta. Que el código esté en español. Después explícame en español cómo funciona, en dos o tres frases.',
    fix: 'Ejecuté este código el primer día del mes, antes de que llegara ninguna factura, y me dio un error. Explícame en español, en dos frases, por qué ocurrió y muéstrame el código corregido en español.',
  },
};

// The program that stops: an average of no bills divides by zero. Written in
// each language with the words `legesher translate` gives it.
export const BROKEN = {
  ar: `فواتير_الشهر = []
الإجمالي = المجموع(فواتير_الشهر)
المتوسط = الإجمالي / الطول(فواتير_الشهر)
طَبْع("متوسط الفاتورة:", المتوسط)
`,
  hi: `महीने_के_बिल = []
कुल = जोड़ना(महीने_के_बिल)
औसत = कुल / लंबाई(महीने_के_बिल)
प्रिंटकरना("औसत बिल:", औसत)
`,
  es: `facturas_del_mes = []
total = sumar(facturas_del_mes)
promedio = total / longitud(facturas_del_mes)
imprimir("Factura promedio:", promedio)
`,
};

// The paragraph of each reply the window shows: the one under this bold
// heading, or, for null, the first one. The recording keeps the whole reply.
export const EXCERPTS = {
  ar: { ask: 'كيف يعمل:', fix: 'سبب الخطأ:' },
  hi: { ask: 'यह कैसे काम करता है:', fix: 'त्रुटि क्यों आई:' },
  es: { ask: 'Cómo funciona:', fix: null },
};

/** What the person sends to have an error explained: their words, the program, and what it printed. */
export const fixPrompt = (language, printed) => `${PROMPTS[language].fix}\n\n\`\`\`python\n${BROKEN[language].trimEnd()}\n\`\`\`\n\n\`\`\`\n${printed}\n\`\`\``;

/** The program in a reply: its one Python code block. */
export function codeIn(reply) {
  const blocks = [...reply.matchAll(/```python\n([\s\S]*?)```/g)].map((match) => match[1]);
  if (blocks.length !== 1) throw new Error(`The reply has ${blocks.length} Python code blocks, and the page shows one program:\n${reply}`);
  return blocks[0];
}

/** The paragraph of a reply the window shows, word for word, without its heading. */
export function excerptOf(reply, heading) {
  const paragraphs = reply.split(/\n{2,}/);
  if (heading === null) return paragraphs[0].trim();
  const opening = `**${heading}**`;
  const found = paragraphs.find((paragraph) => paragraph.startsWith(opening));
  if (!found) throw new Error(`The reply has no paragraph headed "${heading}":\n${reply}`);
  return found.slice(opening.length).trim();
}

const pick = (value, fields) => Object.fromEntries(fields.filter((field) => field in value).map((field) => [field, value[field]]));

/**
 * The part of a tool's answer the page draws on, by tool. A round trip keeps
 * its verdict and the first difference it found.
 */
export function kept(tool, answer) {
  switch (tool) {
    case 'translate_to_native':
    case 'translate_to_source': {
      const trip = answer.round_trip;
      return {
        ...pick(answer, ['translated_source', 'source_lang', 'target_lang']),
        ...(trip && { round_trip: { round_trips: trip.round_trips, difference: trip.divergences[0] ? pick(trip.divergences[0], ['line', 'layer', 'expected', 'actual']) : null } }),
      };
    }
    case 'explain_in_language':
      return {
        ...pick(answer, ['code_lang', 'explain_in']),
        constructs: answer.constructs.map((construct) => pick(construct, ['construct', 'in_explain_lang'])),
        valid: answer.validation.valid,
      };
    case 'lookup_keyword_mapping':
      return { language: answer.language, words: Object.assign({}, ...Object.values(answer.mappings)) };
    default:
      throw new Error(`The page does not say what "${tool}" does. Add it here and in src/lib/products/conversation.ts.`);
  }
}

// Two more things a person can ask, answered by the server directly. Each is
// one request, and the recording keeps what `kept` keeps of its answer.
export const TEAMMATE_FILE = `for bill in bills:
    if bill > 100:
        print(bill)
`;
export const REQUESTS = {
  teammate: { tool: 'translate_to_native', arguments: { source: TEAMMATE_FILE, target_lang: 'hi', verify_round_trip: true } },
  ...Object.fromEntries(LANGUAGES.map((language) => [`word-${language}`, { tool: 'lookup_keyword_mapping', arguments: { language, terms: ['len'] } }])),
};

// How to add the server to each client, read from the README under the
// heading named here. A `command` is the section's first shell line. A config
// is its first JSON block, without the optional debug entry; `file` is the
// first file it names, and `entry` finds the part that says how to start the
// server. The recorder starts the server from each, so a setup that reaches
// the page is one whose command ran.
export const CLIENTS = [
  { id: 'vscode', client: 'VS Code', heading: 'VS Code', file: '.vscode/mcp.json', entry: (config) => config.servers.legesher },
  { id: 'claude-code', client: 'Claude Code', heading: 'Claude Code', command: true },
  { id: 'claude-desktop', client: 'Claude Desktop', heading: 'Claude Desktop', file: 'claude_desktop_config.json', entry: (config) => config.mcpServers.legesher },
  { id: 'zed', client: 'Zed', heading: 'Zed', file: 'settings.json', entry: (config) => config.context_servers.legesher.command },
];

// Every README config carries an optional `env` entry that turns on debug
// logs; the README says to drop it for the quiet default, and the page shows
// the config without it.
export const OPTIONAL_KEY = 'env';

/** The command and arguments a setup starts the server with. */
export function launchOf(client, text) {
  if (client.command) {
    const [command, ...args] = text.split(' -- ')[1].split(' ');
    return { command, args };
  }
  const entry = client.entry(JSON.parse(text));
  return { command: entry.command ?? entry.path, args: entry.args ?? [] };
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

/** One client's section of the README: the file it names first, its first JSON block and its first shell line. */
export function readmeSection(readme, heading) {
  const start = readme.indexOf(`\n### ${heading}\n`);
  if (start < 0) return undefined;
  const rest = readme.slice(start + heading.length + 6);
  const end = rest.search(/\n##+ /);
  const section = end < 0 ? rest : rest.slice(0, end);
  return {
    file: section.match(/`([^`\n]+)`/)?.[1],
    block: section.match(/```json\n([\s\S]*?)\n```/)?.[1],
    command: section.match(/```bash\n(.*)\n/)?.[1],
  };
}
