// The example file the plan steps walk through (CORE-3083): invoice.py, token
// by token. Each token that a plan localizes carries its English text, its
// Hindi text, its Spanish text, and the category that localizes it:
//
//   kw  keywords              bi  built-in functions    ex  exception names
//   ip  implicit parameters   dg  native digits         nm  identifier names
//   cm  comments              ds  docstrings            rg  organization registry
//   pk  package vocabulary
//
// Where each text comes from:
// - kw, bi, ex and ip, in Hindi and in Spanish, are what the published
//   Legesher CLI writes for this file. src/lib/plan-steps.recorded.json holds
//   the CLI's own output, and plan-steps.test.ts fails if a word here differs.
// - dg is typed by hand: the CLI reads native digits and never writes them.
//   The recording runs the file with them.
// - nm, cm, ds, rg and pk were written by hand for this example. A model
//   writes them in the product, so its words will differ.
//
// Plain .mjs (not .ts) so scripts/record-plan-steps.mjs can import it too.

const token = (cats, syn, en, hi, es, more = {}) => ({ en, hi, es, cats, syn, ...more });

const kw = (en, hi, es) => token(['kw'], 'keyword', en, hi, es);
const bi = (en, hi, es) => token(['bi'], 'fn', en, hi, es);
const ex = (en, hi, es) => token(['ex'], 'fn', en, hi, es);
const ip = (en, hi, es) => token(['ip'], 'param', en, hi, es);
// Spanish is written with the same digits as English.
const dg = (en, hi, more) => token(['dg'], 'number', en, hi, en, more);
const nm = (en, hi, es, syn = 'plain') => token(['nm'], syn, en, hi, es);
const cm = (en, hi, es) => token(['cm'], 'comment', en, hi, es);
const ds = (en, hi, es) => token(['ds'], 'string', en, hi, es);
const pk = (en, hi, es, syn, more) => token(['pk'], syn, en, hi, es, more);
/** Text that no plan localizes, in a syntax colour. */
const plain = (text, syn) => ({ text, syn });
const op = (text) => plain(text, 'op');

// A name the organization registry sets: the model's word first, then the
// organization's own term for it.
const taxRate = (syn = 'plain') => token(['nm', 'rg'], syn, 'tax_rate', 'कर_दर', 'tasa_gst', { reg: 'जीएसटी_दर' });

const FROM = kw('from', 'से', 'desde');
const IMPORT = kw('import', 'इंपोर्ट', 'importar');
const CLASS = kw('class', 'क्लास', 'clase');
const DEF = kw('def', 'परिभाषितकरना', 'definir');
const IF = kw('if', 'अगर', 'si');
const RAISE = kw('raise', 'उठाना', 'levantar');
const RETURN = kw('return', 'वापसी', 'devolver');
const CLS = ip('cls', 'स्वयंवर्ग', 'misma_clase');
const INVOICE = nm('Invoice', 'बिल', 'Factura');
const TOTAL = nm('total', 'कुल', 'total', 'fn');
const NEW = nm('new', 'नया', 'nueva', 'fn');
const BASE = nm('base', 'मूल', 'base');
const SNAPSHOT = ['snapshot_download', 'स्नैपशॉट_लो', 'descargar_copia', 'fn'];

export const FILE_NAME = 'invoice.py';

/** The package the file imports, by the name its original functions keep. */
export const PACKAGE = { module: 'huggingface_hub', name: 'the Hugging Face Hub SDK' };

/** The file, line by line. A string is text no plan localizes. */
export const LINES = [
  [FROM, ' huggingface_hub ', IMPORT, ' ', pk(...SNAPSHOT)],
  [],
  [CLASS, ' ', INVOICE, ':'],
  ['    ', DEF, ' ', TOTAL, '(', ip('self', 'स्वयं', 'mismo'), ', ', nm('prices', 'कीमतें', 'precios', 'param'), ', ', taxRate('param'), '):'],
  ['        ', ds('"""Return the total with tax."""', '"""कर सहित कुल राशि लौटाता है।"""', '"""Devuelve el total con impuestos."""')],
  ['        ', IF, ' ', taxRate(), ' ', op('<'), ' ', dg('0', '०'), ':'],
  ['            ', RAISE, ' ', ex('ValueError', 'ग़लतमान', 'errordevalor')],
  ['        ', cm('# add tax to the base amount', '# मूल राशि में कर जोड़ें', '# suma el impuesto a la base')],
  ['        ', BASE, ' ', op('='), ' ', bi('sum', 'जोड़ना', 'sumar'), '(', nm('prices', 'कीमतें', 'precios'), ')'],
  ['        ', RETURN, ' ', bi('round', 'गोलाकार', 'redondear'), '(', BASE, ' ', op('*'), ' (', dg('1', '१'), ' ', op('+'), ' ', taxRate(), '), ', dg('2', '२'), ')'],
  [],
  ['    @', bi('classmethod', 'क्लासविथमेथड', 'métododeclase')],
  ['    ', DEF, ' ', NEW, '(', CLS, '):'],
  ['        ', RETURN, ' ', CLS, '()'],
  [],
  [nm('rates', 'दरें', 'tarifas'), ' ', op('='), ' ', pk(...SNAPSHOT, { hover: true }), '(', pk('repo_id', 'रेपो_आईडी', 'id_repo', 'param'), op('='), plain('"acme/rates"', 'string'), ')'],
  // The mistake of the error steps: 60 becomes "60", a string among numbers.
  // The rate is passed by name, so the line a traceback quotes carries the
  // organization's term for it.
  [bi('print', 'प्रिंटकरना', 'imprimir'), '(', INVOICE, '.', NEW, '().', TOTAL, '([', dg('40', '४०'), ', ', dg('60', '६०', { mistake: true }), '], ', taxRate('param'), op('='), dg('0.18', '०.१८'), '))'],
];

/** The two lines a traceback of the mistake quotes, counted from 1. */
export const TRACEBACK_LINES = { call: 17, sum: 9 };

/**
 * What a token reads as. `on` holds the categories localized so far; `view`
 * is the language the file is open in: 'hi', or 'es' once a teammate opens
 * the same file in Spanish, when every localized token reads in Spanish.
 */
export function tokenText(segment, { on = [], view = 'hi' } = {}) {
  if (typeof segment === 'string') return segment;
  if (segment.text !== undefined) return segment.text;
  const has = (category) => on.includes(category);
  const localized = segment.cats.some(has);
  if (!localized) return segment.en;
  if (view === 'es') return segment.es;
  if (segment.reg && has('rg')) return segment.reg;
  // The registry replaces a word the model wrote, so alone it changes nothing.
  return segment.cats.some((category) => category !== 'rg' && has(category)) ? segment.hi : segment.en;
}

/** The whole file as text, in a given state. `mistake` puts the quotes of the error steps in. */
export function fileText({ on = [], view = 'hi', mistake = false } = {}) {
  return (
    LINES.map((line) =>
      line
        .map((segment) => {
          const text = tokenText(segment, { on, view });
          return mistake && segment.mistake ? `"${text}"` : text;
        })
        .join(''),
    ).join('\n') + '\n'
  );
}
