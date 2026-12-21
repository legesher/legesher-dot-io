// Records what the published Legesher CLI does with the example file of
// /features, and writes it to src/lib/features/example.recorded.json. Every
// word of the Language Packs that /features shows comes from that file, and
// src/lib/features/model.test.ts holds the page to it. Run it again at each CLI
// release, together with the plan steps' own recording:
//
//     npm run record:plan-steps
//     npm run record:features
//
// Needs uv (https://docs.astral.sh/uv/). It installs `legesher==VERSION`, with
// the packages it brings pinned to PACKAGES (example-recording.mjs), into a
// throwaway virtual environment, sets HOME to an empty folder, and runs each
// command with /bin/sh in a fresh working folder that holds invoice.py.
// Standard error is merged into standard output, as a terminal shows them. The
// output file names every Legesher package the run used, and the script stops
// if the install holds one at another release or one PACKAGES does not pin.
//
// For each language in RECORDED_LANGUAGES (src/lib/features/example-recording.mjs) it
// records `legesher translate invoice.py --to <language>`, which prints the
// localized file. For a language whose script has its own digits it then
// types the numbers of that file in those digits and records
// `legesher run invoice.py --lang <language>`: the CLI reads native digits and
// never writes them, so the run is what shows a file with them works.
//
// For the terminal of each plan it then puts the mistake of the
// error steps into the file (the number src/lib/plan-steps-file.mjs marks
// `mistake`, given as a string; in a script with its own digits, every number
// typed in them, as the editor shows the file), and records `legesher run
// invoice.py --lang <language>` of each language's file, and `python invoice.py` of the file as
// written. Each must fail the way the error steps say (checkMistake in
// src/lib/features/example-recording.mjs: exit code 1, a traceback through
// lines 17 and 9, a message about adding an int and a str), or the script
// stops.
//
// Two things differ from a visitor's own run, and both are recorded in the
// output file: huggingface_hub is a two-line stand-in module, so no run needs
// the network; and a traceback names the file by its absolute path, so the
// throwaway working folder is shown as ~/demo (SHOWN_FOLDER), as the CLI
// page's recording shows it. Nothing else is edited. The script stops if any
// other trace of the throwaway folder reaches the output.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FILE_NAME, PACKAGE, fileText } from '../src/lib/plan-steps-file.mjs';
import { NATIVE_DIGITS, PACKAGES, PYTHON, RECORDED_LANGUAGES, SHOWN_FOLDER, VERSION, checkMistake, englishRunCommand, localizeCommand, localizedFile, mistakeFile, runCommand } from '../src/lib/features/example-recording.mjs';

const root = join(import.meta.dirname, '..');
const outPath = join(root, 'src', 'lib', 'features', 'example.recorded.json');

const STAND_IN = 'def snapshot_download(repo_id):\n    return repo_id\n';
/** What the file prints, in English and in every language. */
const OUTPUT = '118.0';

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
      'python -c "import importlib.metadata as m, json, re; names = {re.sub(\'[-_.]+\', \'-\', d.metadata[\'Name\']).lower(): d.version for d in m.distributions()}; '
        + 'print(json.dumps({n: v for n, v in sorted(names.items()) if n.startswith(\'legesher\')}))"',
      scratch,
    ).output,
  );
  const pinned = Object.fromEntries(Object.entries({ legesher: VERSION, ...PACKAGES }).sort(([a], [b]) => (a < b ? -1 : 1)));
  if (JSON.stringify(packages) !== JSON.stringify(pinned)) {
    throw new Error(`expected the Legesher packages ${JSON.stringify(pinned)}, got: ${JSON.stringify(packages)}`);
  }

  /**
   * Runs one command in a fresh folder holding invoice.py, and checks how it ended: with exit code 0, or
   * for a run of the file with its mistake, the way checkMistake asks. The working folder's path is shown
   * as SHOWN_FOLDER; any other trace of the throwaway folder stops the script.
   */
  const run = (id, file, command, { mistake = false } = {}) => {
    const work = join(scratch, `work-${id}`);
    mkdirSync(work);
    writeFileSync(join(work, FILE_NAME), file);
    writeFileSync(join(work, `${PACKAGE.module}.py`), STAND_IN);
    const result = sh(command, work);
    if (!mistake && result.exit !== 0) throw new Error(`${id}: "${command}" exited ${result.exit}:\n${result.output}`);
    const shown = result.output.split(work).join(SHOWN_FOLDER).replace(/\n+$/, '');
    const leak = LEAKS.find((trace) => shown.includes(trace));
    if (leak) throw new Error(`${id}: "${command}" printed a throwaway path (${leak}):\n${shown}`);
    const recorded = { file, command, output: shown, exit: result.exit };
    if (mistake) checkMistake(recorded);
    return recorded;
  };

  const english = fileText();
  const languages = {};
  for (const code of RECORDED_LANGUAGES) {
    const localize = run(`localize-${code}`, english, localizeCommand(code));
    // What it printed must be the file with its pack words changed; this throws if not.
    localizedFile(`${localize.output}\n`, code);
    languages[code] = { localize };
    if (NATIVE_DIGITS[code]) {
      const typed = localizedFile(`${localize.output}\n`, code, { digits: true });
      const digits = run(`digits-${code}`, typed, runCommand(code));
      if (digits.output !== OUTPUT) throw new Error(`digits-${code}: expected ${OUTPUT}, got:\n${digits.output}`);
      languages[code].digits = digits;
    }
    // The file with the mistake of the error steps, as this language's pack wrote it, run until it fails.
    languages[code].mistake = run(`mistake-${code}`, mistakeFile(`${localize.output}\n`, code), runCommand(code), { mistake: true });
  }
  // And the file as written, with the same mistake, run by plain Python: what each language's traceback stands beside.
  const asWritten = { mistake: run('mistake-en', mistakeFile(), englishRunCommand, { mistake: true }) };

  const record = {
    recorded: {
      cli: `legesher ${VERSION}`,
      packages,
      python,
      platform: process.platform === 'darwin' ? 'macOS' : process.platform,
      date: new Date().toISOString().slice(0, 10),
      script: 'scripts/record-feature-example.mjs',
      standIn: `${PACKAGE.module} is a two-line stand-in module beside the file, so no run needs the network.`,
      folder: `Each run was made in a throwaway folder, which a traceback names as ${SHOWN_FOLDER}.`,
    },
    english: asWritten,
    languages,
  };

  writeFileSync(outPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Wrote ${outPath}: ${Object.keys(languages).length} languages from legesher ${VERSION} on Python ${python}.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
