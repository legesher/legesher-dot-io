// What scripts/record-cli-sessions.mjs records for /products/cli: the CLI
// version, the example file written in every language, the files each
// session starts with, and the commands it runs. It has no side effects, so
// src/lib/products.test.ts imports it too and holds the recording to it: the
// same sessions, labels, commands in order and exit statuses, and the same
// file in every language. Change something here, then rerun
// `npm run record:cli`.

export const VERSION = '0.31.1';
export const PYTHON = '3.12';

// greet.py in English. The page never shows this version: the hero's file is
// this program as a person who writes in Spanish has it, with the CLI's own
// Spanish words for its keywords and built-ins (`legesher translate`, run for
// real) and the author's own names and text from GREET_WORDS.
// It is short so the window holds it on a phone: from 364px wide every line
// is whole. Narrower, the print line and the command that runs the file take
// two lines, and below 356px the call does too.
export const GREET = `def greet(names):
    for name in names:
        print("Hello,", name)

greet(["Amina", "Li", "Ravi"])
`;

// The author's own words in greet.py, by language: each English name or text
// and what replaces it, as whole words. Drafted for this page, not reviewed
// by native speakers. The people greeted keep their names.
export const GREET_WORDS = {
  es: [
    ['greet', 'saludar'],
    ['names', 'nombres'],
    ['name', 'nombre'],
    ['Hello,', 'Hola,'],
  ],
};

// The example program, in English. Every language's average.py is this file
// written in that language: the CLI's own words for its keywords and
// built-ins (from `legesher translate`, run for real), the names and label
// below, and the digits the CLI's language registry gives that language.
export const AVERAGE = `def average(scores):
    return sum(scores) / len(scores)

print("Average:", average([90, 85, 77]))
print("Average:", average([]))
`;

// The file's name in every language: the window shows one file, average.py.
export const FILE_NAME = 'average.py';

// The language the file window opens in: the one the terminals translate
// into and run, so the page reads as one walk through. The window's menu
// still holds every language, each in its own direction.
export const FILE_LANGUAGE = 'es';

// What a person writing in each language would call the function, its
// argument and the label it prints. Drafted for this page, not reviewed by
// native speakers. A name joins words with an underscore, and no name uses a
// joiner or another invisible character: `legesher guard` refuses those in
// code, and the recorder runs the guard on every file. Every language with a
// Language Pack has a row; the recorder stops when one is missing.
export const NAMES = {
  am: ['አማካይ', 'ውጤቶች', 'አማካይ:'],
  ar: ['المتوسط', 'الدرجات', 'المتوسط:'],
  bn: ['গড়', 'নম্বর', 'গড়:'],
  bs: ['prosjek', 'bodovi', 'Prosjek:'],
  ca: ['mitjana', 'puntuacions', 'Mitjana:'],
  cs: ['průměr', 'body', 'Průměr:'],
  cy: ['cyfartaledd', 'sgoriau', 'Cyfartaledd:'],
  da: ['gennemsnit', 'point', 'Gennemsnit:'],
  de: ['durchschnitt', 'punkte', 'Durchschnitt:'],
  el: ['μέσος_όρος', 'βαθμοί', 'Μέσος όρος:'],
  en: ['average', 'scores', 'Average:'],
  es: ['promedio', 'puntuaciones', 'Promedio:'],
  fa: ['میانگین', 'نمرات', 'میانگین:'],
  fi: ['keskiarvo', 'pisteet', 'Keskiarvo:'],
  fr: ['moyenne', 'notes', 'Moyenne :'],
  ga: ['meán', 'scóir', 'Meán:'],
  gd: ['cuibheas', 'sgòran', 'Cuibheas:'],
  gl: ['media', 'puntuacións', 'Media:'],
  gu: ['સરેરાશ', 'ગુણ', 'સરેરાશ:'],
  he: ['ממוצע', 'ציונים', 'ממוצע:'],
  hi: ['औसत', 'अंक', 'औसत:'],
  hr: ['prosjek', 'bodovi', 'Prosjek:'],
  hu: ['átlag', 'pontszámok', 'Átlag:'],
  id: ['rata_rata', 'nilai', 'Rata-rata:'],
  it: ['media', 'punteggi', 'Media:'],
  ja: ['平均', '点数', '平均：'],
  kn: ['ಸರಾಸರಿ', 'ಅಂಕಗಳು', 'ಸರಾಸರಿ:'],
  ko: ['평균', '점수', '평균:'],
  lv: ['vidējais', 'punkti', 'Vidējais:'],
  mk: ['просек', 'поени', 'Просек:'],
  ml: ['ശരാശരി', 'മാർക്കുകൾ', 'ശരാശരി:'],
  mn: ['дундаж', 'оноо', 'Дундаж:'],
  ms: ['purata', 'markah', 'Purata:'],
  my: ['ပျမ်းမျှ', 'ရမှတ်များ', 'ပျမ်းမျှ:'],
  ne: ['औसत', 'अङ्कहरू', 'औसत:'],
  nl: ['gemiddelde', 'scores', 'Gemiddelde:'],
  no: ['gjennomsnitt', 'poeng', 'Gjennomsnitt:'],
  pl: ['średnia', 'wyniki', 'Średnia:'],
  pt: ['média', 'pontuações', 'Média:'],
  ro: ['medie', 'punctaje', 'Medie:'],
  ru: ['среднее', 'баллы', 'Среднее:'],
  si: ['සරාසරිය', 'ලකුණු', 'සරාසරිය:'],
  sr: ['просек', 'бодови', 'Просек:'],
  su: ['rata_rata', 'peunteun', 'Rata-rata:'],
  sv: ['medelvärde', 'poäng', 'Medelvärde:'],
  sw: ['wastani', 'alama', 'Wastani:'],
  te: ['సగటు', 'మార్కులు', 'సగటు:'],
  th: ['ค่าเฉลี่ย', 'คะแนน', 'ค่าเฉลี่ย:'],
  tl: ['promedyo', 'marka', 'Promedyo:'],
  tr: ['ortalama', 'puanlar', 'Ortalama:'],
  uk: ['середнє', 'бали', 'Середнє:'],
  ur: ['اوسط', 'نمبر', 'اوسط:'],
  uz: ['oʻrtacha', 'ballar', 'Oʻrtacha:'],
  vi: ['trung_bình', 'điểm_số', 'Trung bình:'],
  xh: ['umndilili', 'amanqaku', 'Umndilili:'],
  zh: ['平均值', '分数', '平均值：'],
};

// Every language's file prints this number before it fails.
export const RESULT = '84.0';

// A right-to-left override and a left-to-right isolate inside a string: the
// line reads one way and runs another (CVE-2021-42574). Written as escapes, so
// this source file carries no such character itself.
const ACCESS = 'def is_admin(user):\n    if user.role == "user\u202e \u2066":  # admins only\n        return True\n    return False\n';

const PYPROJECT = '[project]\nname = "my-project"\nrequires-python = ">=3.12"\n';

// odd.py, the file the home page's CLI card translates. `legesher translate`
// changes keywords and built-in names and leaves an author's own names and
// text as written, so this file has none: every word in it is one the CLI
// translates, and each line it prints differs from the line it was given.
// The file name is short so the command fits the card on one line on a phone.
export const ODD = `for n in range(1, 6):
    if n % 2 == 1:
        print(n)
`;

// A terminal window draws every line left to right, as the CLI prints it, so
// a session shows only languages written left to right: a right-to-left
// language would read out of order there (src/lib/products.test.ts holds the
// recording to that). The file window sets each language in its own direction.
//
// A file is named as its author would name it, never after its language
// (greet.py, not a name with a language code on its end): a session shows a
// file written in a language and runs it with --lang, and where it has two
// languages each has its own folder (src/lib/file-names.test.ts).
//
// Each session: files written before it starts (not shown; `{ language }` is
// average.py written in that language, and `{ source, language, words }` is
// `source` with the CLI's words for that language and the author's own words
// from `words`), setup commands run before it starts
// (not shown), then the steps the page types out. Each step names the exit
// status it must end with and a piece of text its output must contain; the
// script stops instead of recording a run that does not show what its step
// says it shows.
//
// `mark` picks output lines the page draws in a tone, since the CLI itself
// prints no colour: `match` marks every line it matches, and `from` marks the
// first line it matches and every line after it. A 'finding' line is
// highlighted; an 'error' line is drawn in red.
export const SESSIONS = {
  hero: {
    label: 'Printing greet.py, a program written in Spanish, then running it: it greets in Spanish',
    files: { 'greet.py': { source: GREET, language: 'es', words: GREET_WORDS.es } },
    steps: [
      { command: 'cat greet.py', exit: 0, includes: 'definir saludar(nombres):' },
      { command: 'legesher run greet.py --lang es', exit: 0, includes: 'Hola, Amina' },
    ],
  },
  setup: {
    label: 'legesher init setting up a project for Spanish and Arabic with git, then a commit of a file with two hidden direction-control characters: legesher guard reports two findings and refuses the commit',
    files: { 'pyproject.toml': PYPROJECT, 'access.py': ACCESS },
    setup: ['git init -q'],
    steps: [
      { command: 'legesher init -l es -l ar --git --no-ai-context', exit: 0, includes: 'Installed the guard hook' },
      {
        command: 'git add access.py && git commit -m "Add an access check"',
        exit: 1,
        includes: 'U+202E RIGHT-TO-LEFT OVERRIDE',
        mark: { tone: 'finding', match: /^access\.py:\d+:\d+: |^legesher guard: / },
      },
    ],
  },
  run: {
    label: 'Running average.py written in Spanish, then average.py written in Hindi: each prints the same result, then stops at the same error, named in its own language',
    files: { 'es/average.py': { language: 'es' }, 'hi/average.py': { language: 'hi' } },
    steps: [
      {
        command: 'legesher run es/average.py --lang es',
        exit: 1,
        includes: `Promedio: ${RESULT}`,
        mark: { tone: 'error', from: /^Rastreo/ },
      },
      {
        command: 'legesher run hi/average.py --lang hi',
        exit: 1,
        includes: `औसत: ${RESULT}`,
        mark: { tone: 'error', from: /^ट्रेसबैक/ },
      },
    ],
  },
  // The home page's card, not the CLI page: one command, printed to the
  // terminal, with no second file written.
  card: {
    label: 'legesher translate printing odd.py with its keywords and built-in names in Spanish',
    files: { 'odd.py': ODD },
    steps: [{ command: 'legesher translate odd.py --to es', exit: 0, includes: 'por n en rango(1, 6):' }],
  },
};

/** The session the home page's card shows; the CLI page shows the others. */
export const CARD_SESSION = 'card';

/** The indices of the output lines a step's `mark` picks. */
export function markedLines(output, mark) {
  if (!mark) return [];
  const lines = output.split('\n');
  if (mark.match) return lines.flatMap((line, index) => (mark.match.test(line) ? [index] : []));
  const start = lines.findIndex((line) => mark.from.test(line));
  return start < 0 ? [] : lines.map((_, index) => index).slice(start);
}
