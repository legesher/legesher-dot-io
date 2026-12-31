// What the hero window of Legesher for Education shows (src/pages/for/education.astro, drawn by the home page's
// src/components/CodeEditor.astro): one small program in one language after another, piece by piece.
//
// Every keyword and built-in name is the word the shipped Python pack uses (libs/i18n/language-packs/python/<code>,
// 3.10 base pack). The variable names and the strings are illustrative. Each program was checked by translating it
// to English with `legesher translate` (legesher 0.25.1) and running the result.
import type { ExampleVersion, Piece } from './home-example';

export type Sample = {
  code: string;
  name: string;
  english: string;
  dir: 'ltr' | 'rtl';
  file: string;
  kw: { if: string; else: string };
  fn: { input: string; print: string };
  ident: string;
  ask: string;
  /** The greeting; the program adds ` + ` and the name after it. */
  hello: string;
  fallback: string;
};

/** The four course languages, and then a few more, to show the same program reaching learners well beyond the four
    courses. The window goes through them in this order. */
export const SAMPLES: readonly Sample[] = [
  {
    code: 'gd',
    name: 'Gàidhlig',
    english: 'Scottish Gaelic',
    dir: 'ltr',
    file: 'fàilte.py',
    kw: { if: 'ma', else: 'noeo' },
    fn: { input: 'ion_chur', print: 'clò_bhuail' },
    ident: 'ainm',
    ask: '"Dè an t-ainm a th\' ort? "',
    hello: '"Halò, "',
    fallback: '"Halò!"',
  },
  {
    code: 'ga',
    name: 'Gaeilge',
    english: 'Irish',
    dir: 'ltr',
    file: 'fáilte.py',
    kw: { if: 'má', else: 'eile' },
    fn: { input: 'ionchur', print: 'priontáil' },
    ident: 'ainm',
    ask: '"Cad is ainm duit? "',
    hello: '"Dia duit, "',
    fallback: '"Dia duit!"',
  },
  {
    code: 'ar',
    name: 'العربية',
    english: 'Arabic',
    dir: 'rtl',
    file: 'ترحيب.py',
    kw: { if: 'إذا', else: 'إلا' },
    fn: { input: 'الإدخال', print: 'طَبْع' },
    ident: 'الاسم',
    // No trailing neutral punctuation inside the Arabic strings: a closing "!"
    // or space resolves to the wrong side of the quote in right-to-left text.
    ask: '"ما اسمك؟"',
    hello: '"مرحبا، "',
    fallback: '"أهلًا وسهلًا"',
  },
  {
    code: 'uk',
    name: 'Українська',
    english: 'Ukrainian',
    dir: 'ltr',
    file: 'вітання.py',
    kw: { if: 'якщо', else: 'інакше' },
    fn: { input: 'введення', print: 'друкувати' },
    ident: 'гість',
    ask: '"Як тебе звати? "',
    hello: '"Привіт, "',
    fallback: '"Привіт!"',
  },
  {
    code: 'es',
    name: 'Español',
    english: 'Spanish',
    dir: 'ltr',
    file: 'saludo.py',
    kw: { if: 'si', else: 'sino' },
    fn: { input: 'entrada', print: 'imprimir' },
    ident: 'nombre',
    ask: '"¿Cómo te llamas? "',
    hello: '"Hola, "',
    fallback: '"¡Hola!"',
  },
  {
    code: 'hi',
    name: 'हिन्दी',
    english: 'Hindi',
    dir: 'ltr',
    file: 'नमस्ते.py',
    kw: { if: 'अगर', else: 'अन्यथा' },
    fn: { input: 'इनपुट', print: 'प्रिंटकरना' },
    ident: 'नाम',
    ask: '"आपका नाम क्या है? "',
    hello: '"नमस्ते, "',
    fallback: '"नमस्ते!"',
  },
  {
    code: 'zh',
    name: '中文',
    english: 'Chinese',
    dir: 'ltr',
    file: '问候.py',
    kw: { if: '如果', else: '否则' },
    fn: { input: '输入', print: '打印' },
    ident: '名字',
    ask: '"你叫什么名字？"',
    hello: '"你好，"',
    fallback: '"你好！"',
  },
  {
    code: 'sw',
    name: 'Kiswahili',
    english: 'Swahili',
    dir: 'ltr',
    file: 'karibu.py',
    kw: { if: 'ikiwa', else: 'vinginevyo' },
    fn: { input: 'ingiza', print: 'chapisha' },
    ident: 'jina',
    ask: '"Jina lako ni nani? "',
    hello: '"Habari, "',
    fallback: '"Habari!"',
  },
];

const piece = (text: string, syn: Piece['syn'] = 'plain'): Piece => ({ syn, text });

/** The program, which asks for a name and greets it. It has the same pieces on the same lines in every language,
    which is what lets public/scripts/code-morph.js turn one version into the next. */
export const linesOf = (s: Sample): Piece[][] => [
  [piece(s.ident), piece(' '), piece('=', 'op'), piece(' '), piece(s.fn.input, 'fn'), piece('('), piece(s.ask, 'string'), piece(')')],
  [],
  [piece(s.kw.if, 'keyword'), piece(' '), piece(s.ident), piece(':')],
  [piece('    '), piece(s.fn.print, 'fn'), piece('('), piece(s.hello, 'string'), piece(' '), piece('+', 'op'), piece(' '), piece(s.ident), piece(')')],
  [piece(s.kw.else, 'keyword'), piece(':')],
  [piece('    '), piece(s.fn.print, 'fn'), piece('('), piece(s.fallback, 'string'), piece(')')],
];

/** The versions, in the order they play, and each one's own file name. */
export const EDUCATION_EXAMPLE: readonly ExampleVersion[] = SAMPLES.map((s) => ({ code: s.code, english: s.english, native: s.name, dir: s.dir, lines: linesOf(s) }));
export const EDUCATION_FILES: readonly string[] = SAMPLES.map((s) => s.file);
