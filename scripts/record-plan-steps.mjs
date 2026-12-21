// Records what the published Legesher CLI does with the example file of the
// plan steps (CORE-3083), and writes it to src/lib/plan-steps.recorded.json.
// The steps a visitor watches on /pricing are held to that file by
// src/lib/plan-steps.test.ts, so a step never shows a word or an output the
// CLI did not produce. Run it again at each CLI release:
//
//     npm run record:plan-steps
//
// Needs uv (https://docs.astral.sh/uv/). It installs `legesher==VERSION`, with
// the packages it brings pinned to PACKAGES, into a throwaway virtual
// environment, sets HOME to an empty folder, and runs each command with
// /bin/sh in a fresh working folder that holds invoice.py. Standard error is
// merged into standard output, as a terminal shows them. The output file names
// every Legesher package the run used, and the script stops if the install
// holds one at another release or one PACKAGES does not pin.
//
// Two things differ from a visitor's own run, and both are recorded in the
// output file:
// - huggingface_hub is a two-line stand-in module, so no run needs the network.
// - The throwaway working folder's absolute path is shown as ~/demo. The script
//   stops if any other trace of the throwaway folder reaches the output.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FILE_NAME, PACKAGE, fileText } from '../src/lib/plan-steps-file.mjs';

/** The published CLI the recording is made from. Raise it at each release, then run this script. */
export const VERSION = '0.28.3';
export const PYTHON = '3.12';
/**
 * The packages the CLI brings with it, among them the Language Packs (legesher-i18n), at the releases the
 * recording is made from. The CLI accepts any release of them below 1.0, so without a pin a later run would
 * take newer pack words without saying so. Raise them with VERSION; src/lib/features/example-recording.mjs
 * pins the same releases.
 */
export const PACKAGES = { 'legesher-core': '0.31.1', 'legesher-i18n': '0.31.1', 'legesher-runtime': '0.1.0' };

const root = join(import.meta.dirname, '..');
const outPath = join(root, 'src', 'lib', 'plan-steps.recorded.json');

// The categories the Language Packs localize, and every category a plan
// localizes in the file a visitor can have today.
const PACKS = ['kw', 'bi', 'ex', 'ip'];
const TODAY = [...PACKS, 'dg', 'nm', 'cm', 'ds', 'rg'];

const STAND_IN = 'def snapshot_download(repo_id):\n    return repo_id\n';

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));
const LEAKS = [scratch, tmpdir(), realpathSync(tmpdir()), 'legesher-record-'];

try {
  const venv = join(scratch, 'venv');
  const home = join(scratch, 'home');
  mkdirSync(home);

  execFileSync('uv', ['venv', '-q', '--python', PYTHON, venv], { stdio: 'inherit' });
  const pins = [`legesher==${VERSION}`, ...Object.entries(PACKAGES).map(([name, release]) => `${name}==${release}`)];
  execFileSync('uv', ['pip', 'install', '-q', '--python', join(venv, 'bin', 'python'), ...pins], { stdio: 'inherit' });

  const sh = (command, cwd) => {
    const env = {
      PATH: `${join(venv, 'bin')}:/usr/bin:/bin`,
      HOME: home,
      LANG: 'en_US.UTF-8',
      LC_ALL: 'en_US.UTF-8',
      PYTHONUNBUFFERED: '1',
      PYTHONIOENCODING: 'utf-8',
      // The stand-in package sits beside the file.
      PYTHONPATH: cwd,
      NO_COLOR: '1',
    };
    const result = spawnSync('/bin/sh', ['-c', `exec 2>&1\n${command}`], { cwd, env, encoding: 'utf-8' });
    if (result.error) throw result.error;
    return { output: result.stdout, exit: result.status };
  };

  const python = sh('python --version', scratch).output.trim().replace(/^Python /, '');
  const cli = sh('legesher --version', scratch).output.trim();
  if (cli !== `legesher, version ${VERSION}`) throw new Error(`expected legesher ${VERSION}, got: ${cli}`);
  // Every Legesher package the install holds, by name and release: exactly the pinned ones.
  const packages = JSON.parse(
    sh(
      'python -c "import importlib.metadata as m, json; names = {d.metadata[\'Name\'].lower().replace(\'_\', \'-\'): d.version for d in m.distributions()}; '
        + 'print(json.dumps({n: v for n, v in sorted(names.items()) if n.startswith(\'legesher\')}))"',
      scratch,
    ).output,
  );
  const pinned = Object.fromEntries(Object.entries({ legesher: VERSION, ...PACKAGES }).sort(([a], [b]) => (a < b ? -1 : 1)));
  if (JSON.stringify(packages) !== JSON.stringify(pinned)) {
    throw new Error(`expected the Legesher packages ${JSON.stringify(pinned)}, got: ${JSON.stringify(packages)}`);
  }

  /** Runs one command in a fresh folder holding invoice.py, and checks how it ended. */
  const run = (id, file, command, exit, includes, written) => {
    const work = join(scratch, `work-${id}`);
    mkdirSync(work);
    writeFileSync(join(work, FILE_NAME), file);
    writeFileSync(join(work, `${PACKAGE.module}.py`), STAND_IN);
    const result = sh(command, work);
    if (result.exit !== exit || !result.output.includes(includes)) {
      throw new Error(`${id}: "${command}" exited ${result.exit} (expected ${exit}, output containing "${includes}"):\n${result.output}`);
    }
    const shown = result.output.split(`${work}/`).join('~/demo/').replace(/\n+$/, '');
    const leak = LEAKS.find((trace) => shown.includes(trace));
    if (leak) throw new Error(`${id}: "${command}" printed a throwaway path (${leak}):\n${shown}`);
    const record = { file, command, output: shown, exit: result.exit };
    return written ? { ...record, written: readFileSync(join(work, written), 'utf-8') } : record;
  };

  const english = fileText();
  const runs = {
    // The file as its author wrote it.
    english: run('english', english, `python ${FILE_NAME}`, 0, '118.0'),
    // What the Language Packs localize: keywords, built-in functions,
    // exception names and implicit parameters.
    localizeHindi: run('localize-hi', english, `legesher translate ${FILE_NAME} --to hi --output invoice_hi.py`, 0, 'invoice_hi.py', 'invoice_hi.py'),
    localizeSpanish: run('localize-es', english, `legesher translate ${FILE_NAME} --to es --output invoice_es.py`, 0, 'invoice_es.py', 'invoice_es.py'),
    // The Hindi file with every category a visitor can have today: it runs.
    hindi: run('hi', fileText({ on: TODAY }), `legesher run ${FILE_NAME} --lang hi`, 0, '118.0'),
    // The same file with the mistake, so the recording shows which parts of
    // an error the CLI words in Hindi today.
    hindiMistake: run('hi-mistake', fileText({ on: TODAY, mistake: true }), `legesher run ${FILE_NAME} --lang hi`, 1, "'int'"),
    // Spanish, as the Language Packs localize it, clean and with the mistake.
    spanish: run('es', fileText({ on: PACKS, view: 'es' }), `legesher run ${FILE_NAME} --lang es`, 0, '118.0'),
    spanishMistake: run('es-mistake', fileText({ on: PACKS, view: 'es', mistake: true }), `legesher run ${FILE_NAME} --lang es`, 1, "'int'"),
  };

  const record = {
    recorded: {
      cli: `legesher ${VERSION}`,
      packages,
      python,
      platform: process.platform === 'darwin' ? 'macOS' : process.platform,
      date: new Date().toISOString().slice(0, 10),
      script: 'scripts/record-plan-steps.mjs',
      standIn: `${PACKAGE.module} is a two-line stand-in module beside the file, so no run needs the network.`,
      paths: 'The working folder is shown as ~/demo.',
    },
    runs,
  };

  writeFileSync(outPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Wrote ${outPath}: ${Object.keys(runs).length} runs from legesher ${VERSION} on Python ${python}.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
