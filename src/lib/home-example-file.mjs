// The file in the home page's editor (src/components/CodeEditor.astro), piece by piece: team.py, a class with an
// exception of its own. It is there in English, and then as its author would write it in one language after another.
// No part of it has to stay in English: the file imports nothing, and every word in it has a word in each language.
// Each version is a file a visitor can copy, save and run.
//
// - Python's own words (`pack`), `self` and ValueError among them, come from the Legesher Language Packs, as the
//   published CLI writes them. No localized one is spelled out here: src/lib/home-example.recorded.json holds the
//   CLI's output.
// - The names, the texts, the docstrings and the comment (`own`) are the author's, written by hand (WORDS) and not yet
//   reviewed by a native speaker. Each says what the English one says, in the words a speaker would use there.
// - The numbers are typed in the language's own digits, and the commas between names as its own comma, where it has
//   them (DIGITS, COMMAS). Legesher reads those characters and never writes them, so the recording runs the file with
//   them typed.
//
// The packs have no word for `__init__`, and the f of an f-string stays an f, so the file has neither.
//
// Every version has the same pieces on the same lines, so public/scripts/code-morph.js can turn each word into its
// own word in the next language.
//
// Plain .mjs (not .ts) so scripts/record-home-example.mjs can import it too.

/** The published release the recording is made from, with the packages it brings. Raise them together, then record. */
export const VERSION = '0.33.0';
export const PACKAGES = { 'legesher-core': '0.33.0', 'legesher-i18n': '0.33.0', 'legesher-packs': '0.1.0', 'legesher-runtime': '0.1.0' };
export const PYTHON = '3.12';

export const FILE_NAME = 'team.py';
/** The command the page shows under each version. */
export const runCommand = (code) => `legesher run ${FILE_NAME} --lang ${code}`;
/** How the recording gets Python's words in a language. It stops if a name in the file is one of them. */
export const localizeCommand = (code) => `legesher translate ${FILE_NAME} --to ${code} --fail-on-collision`;

const pack = (en, syn) => ({ pack: en, syn });
const own = (key, syn = 'plain') => ({ own: key, syn });
const op = (text) => ({ text, syn: 'op' });
const number = (digits) => ({ typed: digits, syn: 'number' });
const comma = { typed: ', ' };

export const LINES = [
  [pack('class', 'keyword'), ' ', own('TeamFull'), '(', pack('ValueError', 'fn'), '):'],
  ['    ', own('fullDoc', 'string')],
  [],
  [pack('class', 'keyword'), ' ', own('Team'), ':'],
  ['    ', own('teamDoc', 'string')],
  ['    ', own('places'), ' ', op('='), ' ', number('12')],
  [],
  ['    ', pack('def', 'keyword'), ' ', own('add', 'fn'), '(', pack('self', 'param'), comma, own('name', 'param'), '):'],
  ['        ', pack('if', 'keyword'), ' ', pack('self', 'param'), '.', own('places'), ' ', op('=='), ' ', number('0'), ':'],
  ['            ', pack('raise', 'keyword'), ' ', own('TeamFull')],
  ['        ', pack('self', 'param'), '.', own('places'), ' ', op('-='), ' ', number('1')],
  ['        ', pack('print', 'fn'), '(', own('hello', 'string'), comma, own('name'), ')'],
  [],
  [own('ourTeam'), ' ', op('='), ' ', own('Team'), '()'],
  [own('ourTeam'), '.', own('add', 'fn'), '(', own('amina', 'string'), ')'],
  [own('ourTeam'), '.', own('add', 'fn'), '(', own('diego', 'string'), ')'],
  [own('comment', 'comment')],
  [pack('print', 'fn'), '(', own('ourTeam'), '.', own('places'), ')'],
];

export const ENGLISH = {
  TeamFull: 'TeamFull',
  fullDoc: '"""There are no places left."""',
  Team: 'Team',
  teamDoc: '"""12 people, 6 languages."""',
  places: 'places',
  add: 'add',
  name: 'name',
  hello: '"Hello,"',
  ourTeam: 'our_team',
  amina: '"Amina"',
  diego: '"Diego"',
  comment: '# 12 - 2 = 10 places left',
};

/**
 * The author's words in each language, in the order they play. Spanish is first: its letters are the ones the page has
 * already loaded. A name must not be a word the Language Packs use in that language: localizeCommand stops on one.
 */
export const WORDS = {
  es: {
    TeamFull: 'EquipoCompleto',
    fullDoc: '"""No quedan lugares."""',
    Team: 'Equipo',
    teamDoc: '"""12 personas, 6 idiomas."""',
    places: 'lugares',
    add: 'añadir',
    name: 'nombre',
    hello: '"Hola,"',
    ourTeam: 'nuestro_equipo',
    amina: '"Amina"',
    diego: '"Diego"',
    comment: '# 12 - 2 = 10 lugares libres',
  },
  hi: {
    TeamFull: 'टीम_भर_गई',
    fullDoc: '"""अब कोई जगह खाली नहीं है।"""',
    Team: 'टीम',
    teamDoc: '"""१२ लोग, ६ भाषाएँ।"""',
    places: 'जगहें',
    add: 'शामिल_करना',
    name: 'नाम',
    hello: '"नमस्ते,"',
    ourTeam: 'हमारी_टीम',
    amina: '"अमीना"',
    diego: '"डिएगो"',
    comment: '# १२ - २ = १० खाली जगहें',
  },
  ar: {
    TeamFull: 'الفريق_مكتمل',
    fullDoc: '"""لم تبق أماكن شاغرة."""',
    Team: 'فريق',
    teamDoc: '"""١٢ شخصًا، ٦ لغات."""',
    places: 'الأماكن',
    add: 'إضافة',
    name: 'الاسم',
    hello: '"مرحبًا يا"',
    ourTeam: 'فريقنا',
    amina: '"أمينة"',
    diego: '"دييغو"',
    comment: '# ١٢ - ٢ = ١٠ أماكن شاغرة',
  },
  zh: {
    TeamFull: '团队已满',
    fullDoc: '"""没有剩余名额了。"""',
    Team: '团队',
    teamDoc: '"""12 个人，6 种语言。"""',
    places: '名额',
    add: '添加',
    name: '名字',
    hello: '"你好"',
    ourTeam: '我们的团队',
    amina: '"阿米娜"',
    diego: '"迭戈"',
    comment: '# 12 - 2 = 10 个剩余名额',
  },
  te: {
    TeamFull: 'బృందం_నిండింది',
    fullDoc: '"""ఇక ఖాళీలు లేవు."""',
    Team: 'బృందం',
    teamDoc: '"""౧౨ మంది, ౬ భాషలు."""',
    places: 'ఖాళీలు',
    add: 'చేర్చు',
    name: 'పేరు',
    hello: '"నమస్కారం,"',
    ourTeam: 'మా_బృందం',
    amina: '"అమీనా"',
    diego: '"డియెగో"',
    comment: '# ౧౨ - ౨ = ౧౦ ఖాళీలు',
  },
  am: {
    TeamFull: 'ቡድኑ_ሞልቷል',
    fullDoc: '"""የቀረ ቦታ የለም።"""',
    Team: 'ቡድን',
    teamDoc: '"""12 ሰዎች፣ 6 ቋንቋዎች።"""',
    places: 'ቦታዎች',
    add: 'አክል',
    name: 'ስም',
    hello: '"ሰላም፣"',
    ourTeam: 'ቡድናችን',
    amina: '"አሚና"',
    diego: '"ዲዬጎ"',
    comment: '# 12 - 2 = 10 የቀሩ ቦታዎች',
  },
};
export const LANGUAGES = Object.keys(WORDS);

/** Zero to nine, in the languages of the page that have digits of their own. */
export const DIGITS = { hi: '०१२३४५६७८९', ar: '٠١٢٣٤٥٦٧٨٩', te: '౦౧౨౩౪౫౬౭౮౯' };
/** The comma Legesher reads between names, in the language of the page that has one of its own. */
export const COMMAS = { ar: '،' };
const typed = (text, code) => text.replace(/[0-9]/g, (digit) => DIGITS[code]?.[Number(digit)] ?? digit).replace(',', COMMAS[code] ?? ',');

const wordsOf = (code) => (code === 'en' ? ENGLISH : WORDS[code]);
/** A piece that is not one of Python's own words, as the CLI is given it. */
const given = (piece, code) => (typeof piece === 'string' ? piece : (piece.text ?? piece.typed ?? wordsOf(code)[piece.own]));

/** The file in the author's words, with Python's own words, digits and commas: the English version, and what the CLI is given for the others. */
export const draftText = (code) => `${LINES.map((line) => line.map((piece) => piece.pack ?? given(piece, code)).join('')).join('\n')}\n`;

/** What a version prints. Python prints a number in the digits 0 to 9. */
export const outputOf = (code) => {
  const { hello, amina, diego } = Object.fromEntries(Object.entries(wordsOf(code)).map(([key, word]) => [key, word.replace(/^"|"$/g, '')]));
  return `${hello} ${amina}\n${hello} ${diego}\n10`;
};

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The file in a language as pieces, each with its syntax colour, read out of the text the CLI printed: Python's words
 * are the ones it wrote, and the numbers and commas are typed in the language's own characters. Everything else must
 * be there exactly as this file has it, or this throws: the page never guesses.
 */
export function piecesOf(text, code) {
  const printed = text.replace(/\n+$/, '').split('\n');
  if (printed.length !== LINES.length) throw new Error(`home example: ${code} has ${printed.length} lines, not ${LINES.length}`);
  return LINES.map((line, at) => {
    const pattern = line.map((piece) => (piece.pack ? '(\\S+?)' : `(${escaped(given(piece, code))})`)).join('');
    const match = new RegExp(`^${pattern}$`, 'u').exec(printed[at]);
    if (!match) throw new Error(`home example: line ${at + 1} in ${code} is not the file's: ${printed[at]}`);
    return line.map((piece, i) => ({ syn: piece.syn ?? 'plain', text: piece.typed ? typed(piece.typed, code) : match[i + 1] }));
  });
}

/** The same, as the text of a file. */
export const fileText = (text, code) => `${piecesOf(text, code).map((line) => line.map((piece) => piece.text).join('')).join('\n')}\n`;
