// Records what the published Legesher CLI does with the example file of the
// feature pages (CORE-3092), and writes it to
// src/lib/features/example.recorded.json. Every localized word a feature page
// shows outside the plan steps comes from that file, and
// src/lib/features.test.ts holds the pages to it. Run it again at each CLI
// release, together with the plan steps' own recording:
//
//     npm run record:plan-steps
//     npm run record:features
//
// Needs uv (https://docs.astral.sh/uv/). It installs `legesher==VERSION` into
// a throwaway virtual environment, sets HOME to an empty folder, and runs each
// command with /bin/sh in a fresh working folder that holds invoice.py.
// Standard error is merged into standard output, as a terminal shows them.
//
// For each language in RECORDED_LANGUAGES (src/lib/features/example-recording.mjs) it
// records `legesher translate invoice.py --to <language>`, which prints the
// localized file. For a language whose script has its own digits it then
// types the numbers of that file in those digits and records
// `legesher run invoice.py --lang <language>`: the CLI reads native digits and
// never writes them, so the run is what shows a file with them works.
//
// One thing differs from a visitor's own run, and it is recorded in the output
// file: huggingface_hub is a two-line stand-in module, so no run needs the
// network. The script stops if any trace of the throwaway folder reaches the
// output.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FILE_NAME, PACKAGE, fileText } from '../src/lib/plan-steps-file.mjs';
import { NATIVE_DIGITS, PYTHON, RECORDED_LANGUAGES, VERSION, localizeCommand, localizedFile, runCommand } from '../src/lib/features/example-recording.mjs';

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
  execFileSync('uv', ['pip', 'install', '-q', '--python', join(venv, 'bin', 'python'), `legesher==${VERSION}`], { stdio: 'inherit' });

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

  /** Runs one command in a fresh folder holding invoice.py, and checks how it ended. */
  const run = (id, file, command) => {
    const work = join(scratch, `work-${id}`);
    mkdirSync(work);
    writeFileSync(join(work, FILE_NAME), file);
    writeFileSync(join(work, `${PACKAGE.module}.py`), STAND_IN);
    const result = sh(command, work);
    if (result.exit !== 0) throw new Error(`${id}: "${command}" exited ${result.exit}:\n${result.output}`);
    const shown = result.output.replace(/\n+$/, '');
    const leak = LEAKS.find((trace) => shown.includes(trace));
    if (leak) throw new Error(`${id}: "${command}" printed a throwaway path (${leak}):\n${shown}`);
    return { file, command, output: shown, exit: result.exit };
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
  }

  const record = {
    recorded: {
      cli: `legesher ${VERSION}`,
      python,
      platform: process.platform === 'darwin' ? 'macOS' : process.platform,
      date: new Date().toISOString().slice(0, 10),
      script: 'scripts/record-feature-example.mjs',
      standIn: `${PACKAGE.module} is a two-line stand-in module beside the file, so no run needs the network.`,
    },
    languages,
  };

  writeFileSync(outPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Wrote ${outPath}: ${Object.keys(languages).length} languages from legesher ${VERSION} on Python ${python}.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
