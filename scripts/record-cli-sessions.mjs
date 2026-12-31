// Records what /products/cli shows by running the published Legesher CLI for
// real, and writes it to src/lib/products/cli-sessions.json. The page replays
// that file; it never makes up output. Run it again at each CLI release:
//
//     npm run record:cli
//
// Needs uv (https://docs.astral.sh/uv/). It installs `legesher==VERSION` into
// a throwaway virtual environment on Python 3.12, sets HOME to an empty
// folder, and runs each command with /bin/sh in a fresh working folder.
// Standard error is merged into standard output, as a terminal shows them,
// and Python runs unbuffered so the two keep their order.
//
// It records two things, both described in scripts/cli-sessions.spec.mjs. A
// session can also start with a file of its own written in a language: the
// spec's English source with the CLI's words (`legesher translate`, run for
// real) and the author's own words the spec gives, checked by the guard.
//
// - average.py written in every language with a Language Pack. Each file is
//   the English example with the CLI's own words for its keywords and
//   built-ins (`legesher translate`, run for real), the spec's names and
//   label for that language, and the digits the CLI's language registry gives
//   it, with the Arabic comma between arguments and numbers where those
//   digits are Arabic.
//   Every file is then run with `legesher run` and must print the same result
//   and fail the same way, and is checked with `legesher guard`, which must
//   find nothing. The script stops on the first file that does not.
// - The terminal sessions, each command with what it printed and its exit
//   status, and the output lines the spec marks for a tone.
//
// One change is made to what the CLI printed: the throwaway working folder's
// absolute path (for example /private/var/folders/...) is shown as ~/demo, so
// a traceback names a short, stable path. Nothing else is edited, and the
// script stops if any other trace of the throwaway folder reaches the output.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import packSamples from '../src/lib/pack-samples.json' with { type: 'json' };
import { AVERAGE, FILE_LANGUAGE, FILE_NAME, NAMES, PYTHON, RESULT, SESSIONS, VERSION, markedLines } from './cli-sessions.spec.mjs';

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const root = join(import.meta.dirname, '..');
const outPath = join(root, 'src', 'lib', 'products', 'cli-sessions.json');

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));
// Every spelling of the throwaway folder that could reach the output. The
// working folder is shown as ~/demo; any other trace of these stops the run.
const LEAKS = [scratch, tmpdir(), realpathSync(tmpdir()), 'legesher-record-'];

// The numeral systems written with the Arabic script; a file in a language
// that uses them separates arguments and numbers with the Arabic comma, which
// the CLI reads as a comma.
const ARABIC_SCRIPT_DIGITS = new Set(['arab', 'arabext']);

try {
  const venv = join(scratch, 'venv');
  const home = join(scratch, 'home');
  mkdirSync(home);

  execFileSync('uv', ['venv', '-q', '--python', PYTHON, venv], { stdio: 'inherit' });
  execFileSync('uv', ['pip', 'install', '-q', '--python', join(venv, 'bin', 'python'), `legesher==${VERSION}`], { stdio: 'inherit' });

  const env = {
    PATH: `${join(venv, 'bin')}:/usr/bin:/bin`,
    HOME: home,
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    PYTHONUNBUFFERED: '1',
    PYTHONIOENCODING: 'utf-8',
    NO_COLOR: '1',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'demo',
    GIT_AUTHOR_EMAIL: 'demo@example.com',
    GIT_COMMITTER_NAME: 'demo',
    GIT_COMMITTER_EMAIL: 'demo@example.com',
  };

  // `exec 2>&1` sends standard error to standard output for the whole step,
  // a compound command included, as a terminal shows both.
  const sh = (command, cwd) => {
    const result = spawnSync('/bin/sh', ['-c', `exec 2>&1\n${command}`], { cwd, env, encoding: 'utf-8' });
    if (result.error) throw result.error;
    return { output: result.stdout, exit: result.status };
  };

  const python = sh('python --version', scratch).output.trim().replace(/^Python /, '');
  const cli = sh('legesher --version', scratch).output.trim();
  if (cli !== `legesher, version ${VERSION}`) throw new Error(`expected legesher ${VERSION}, got: ${cli}`);

  // Each language's digits, from the installed CLI's own language registry.
  const registry = JSON.parse(
    sh(
      'python -c "import json, os, legesher_i18n as i; from legesher_i18n.numerals import numeral_system_digits as d; ' +
        "langs = json.load(open(os.path.join(os.path.dirname(i.__file__), 'languages.json')))['languages']; " +
        "print(json.dumps({c: {'system': v['numeral_system'], 'digits': d(v['numeral_system'])} for c, v in langs.items()}))\"",
      scratch,
    ).output,
  );

  const languages = packSamples.samples.map((sample) => sample.code);
  const named = Object.keys(NAMES);
  const missing = languages.filter((code) => !named.includes(code));
  const extra = named.filter((code) => !languages.includes(code));
  if (missing.length || extra.length) {
    throw new Error(`NAMES must have one row per Language Pack; missing: ${missing.join(', ') || 'none'}; not a pack: ${extra.join(', ') || 'none'}`);
  }

  // average.py written in one language.
  const write = (code) => {
    const work = join(scratch, `file-${code}`);
    mkdirSync(work);
    writeFileSync(join(work, 'english.py'), AVERAGE);
    let text = AVERAGE;
    if (code !== 'en') {
      const { output, exit } = sh(`legesher translate english.py --to ${code} --output keywords.py`, work);
      if (exit !== 0) throw new Error(`${code}: legesher translate exited ${exit}:\n${output}`);
      text = readFileSync(join(work, 'keywords.py'), 'utf-8');
    }
    const [name, argument, label] = NAMES[code];
    const { system, digits } = registry[code] ?? {};
    if (!digits) throw new Error(`${code}: the CLI's language registry has no digits for it`);
    const comma = ARABIC_SCRIPT_DIGITS.has(system) ? '، ' : ', ';
    const numbers = ['90', '85', '77'].map((number) => number.replace(/\d/g, (digit) => digits[Number(digit)]));
    text = text
      .split('"Average:", ')
      .join(`${JSON.stringify(label)}${comma}`)
      .replace(/\baverage\b/g, name)
      .replace(/\bscores\b/g, argument)
      .replace('[90, 85, 77]', `[${numbers.join(comma)}]`);
    return { work, text, label };
  };

  // Every language's average.py: written, run, and checked by the guard.
  const files = {};
  for (const code of languages) {
    const { work, text, label } = write(code);
    writeFileSync(join(work, FILE_NAME), text);
    const run = sh(`legesher run ${FILE_NAME} --lang ${code}`, work);
    const result = run.output.split('\n')[0];
    if (run.exit !== 1 || result !== `${label} ${RESULT}`) {
      throw new Error(
        `${code}: "legesher run ${FILE_NAME}" exited ${run.exit} and printed "${result}" (expected exit 1 after "${label} ${RESULT}"):\n${text}\n${run.output}`,
      );
    }
    const guard = sh(`legesher guard ${FILE_NAME} --language ${code}`, work);
    if (guard.exit !== 0) throw new Error(`${code}: legesher guard found something in ${FILE_NAME}:\n${guard.output}`);
    files[code] = { text, run: { exit: run.exit, result } };
  }

  // A session's own file written in a language: the English source with the
  // CLI's words for its keywords and built-ins (`legesher translate`, run for
  // real, in a folder of its own that no session shows), then the author's
  // words, each as a whole word. The guard must find nothing in it.
  let written = 0;
  const writtenIn = ({ source, language, words }, name) => {
    written += 1;
    const work = join(scratch, `written-${written}`);
    mkdirSync(work);
    writeFileSync(join(work, 'english.py'), source);
    const { output, exit } = sh(`legesher translate english.py --to ${language} --output keywords.py`, work);
    if (exit !== 0) throw new Error(`${name}: legesher translate exited ${exit}:\n${output}`);
    let text = readFileSync(join(work, 'keywords.py'), 'utf-8');
    for (const [english, own] of words) {
      const whole = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${escaped(english)}(?![\\p{L}\\p{M}\\p{N}_])`, 'gu');
      if (!whole.test(text)) throw new Error(`${name}: "${english}" is not in the file after legesher translate:\n${text}`);
      text = text.replace(whole, own);
    }
    writeFileSync(join(work, 'own.py'), text);
    const guard = sh(`legesher guard own.py --language ${language}`, work);
    if (guard.exit !== 0) throw new Error(`${name}: legesher guard found something in the file:\n${guard.output}`);
    return text;
  };

  const sessions = {};
  for (const [id, spec] of Object.entries(SESSIONS)) {
    const work = join(scratch, `work-${id}`);
    mkdirSync(work);
    for (const [name, content] of Object.entries(spec.files ?? {})) {
      mkdirSync(dirname(join(work, name)), { recursive: true });
      writeFileSync(join(work, name), typeof content === 'string' ? content : content.source ? writtenIn(content, name) : files[content.language].text);
    }
    for (const command of spec.setup ?? []) {
      const { output, exit } = sh(command, work);
      if (exit !== 0) throw new Error(`${id}: setup "${command}" exited ${exit}:\n${output}`);
    }
    const steps = spec.steps.map((step) => {
      const { output, exit } = sh(step.command, work);
      if (exit !== step.exit || !output.includes(step.includes ?? '')) {
        throw new Error(`${id}: "${step.command}" exited ${exit} (expected ${step.exit}, output containing "${step.includes ?? ''}"):\n${output}`);
      }
      const shown = output.split(work).join('~/demo').replace(/\n+$/, '');
      const leak = LEAKS.find((trace) => shown.includes(trace));
      if (leak) throw new Error(`${id}: "${step.command}" printed a throwaway path (${leak}):\n${shown}`);
      const recorded = { command: step.command, output: shown, exit };
      if (step.mark) {
        const marked = markedLines(shown, step.mark);
        if (!marked.length) throw new Error(`${id}: "${step.command}" printed no line its mark picks:\n${shown}`);
        Object.assign(recorded, { tone: step.mark.tone, marked });
      }
      return recorded;
    });
    sessions[id] = { label: spec.label, steps };
  }

  const record = {
    recorded: {
      cli: `legesher ${VERSION}`,
      python,
      platform: process.platform === 'darwin' ? 'macOS' : process.platform,
      date: new Date().toISOString().slice(0, 10),
      script: 'scripts/record-cli-sessions.mjs',
    },
    file: { name: FILE_NAME, language: FILE_LANGUAGE, languages: files },
    sessions,
  };

  writeFileSync(outPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(
    `Wrote ${outPath}: ${FILE_NAME} in ${languages.length} languages and ${Object.keys(sessions).length} sessions, from legesher ${VERSION} on Python ${python}.`,
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
