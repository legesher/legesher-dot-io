// Records the terminal sessions shown on /products/cli by running the
// published Legesher CLI for real, and writes what it printed to
// src/lib/products/cli-sessions.json. The page replays that file; it never
// makes up output. Run it again at each CLI release:
//
//     npm run record:cli
//
// Needs uv (https://docs.astral.sh/uv/). It installs `legesher==VERSION` into
// a throwaway virtual environment on Python 3.12, sets HOME to an empty
// folder, and runs each step with /bin/sh in a fresh working folder. Standard
// error is merged into standard output, as a terminal shows them, and Python
// runs unbuffered so the two keep their order.
//
// One change is made to what the CLI printed: the throwaway working folder's
// absolute path (for example /private/var/folders/...) is shown as ~/demo, so
// a traceback names a short, stable path. Nothing else is edited, and the
// script stops if any other trace of the throwaway folder reaches the output.
// The sessions themselves are in scripts/cli-sessions.spec.mjs.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PYTHON, SESSIONS, VERSION } from './cli-sessions.spec.mjs';

const root = join(import.meta.dirname, '..');
const outPath = join(root, 'src', 'lib', 'products', 'cli-sessions.json');

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));
// Every spelling of the throwaway folder that could reach the output. The
// working folder is shown as ~/demo; any other trace of these stops the run.
const LEAKS = [scratch, tmpdir(), realpathSync(tmpdir()), 'legesher-record-'];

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

  const sessions = {};
  for (const [id, spec] of Object.entries(SESSIONS)) {
    const work = join(scratch, `work-${id}`);
    mkdirSync(work);
    for (const [name, text] of Object.entries(spec.files ?? {})) writeFileSync(join(work, name), text);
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
      return { command: step.command, output: shown, exit };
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
    sessions,
  };

  writeFileSync(outPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Wrote ${outPath}: ${Object.keys(sessions).length} sessions from legesher ${VERSION} on Python ${python}.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
