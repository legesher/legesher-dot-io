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
// a traceback names a short, stable path. Nothing else is edited.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const VERSION = '0.28.3';
const PYTHON = '3.12';
const root = join(import.meta.dirname, '..');
const outPath = join(root, 'src', 'lib', 'products', 'cli-sessions.json');

const GREET = `def greet(names):
    for name in names:
        if len(name) > 3:
            print("Hello,", name)
        else:
            print(name)

greet(["Amina", "Li", "Ravi"])
`;

const AVERAGE = `def average(scores):
    return sum(scores) / len(scores)

print(average([90, 85, 77]))
print(average([]))
`;

// A right-to-left override and a left-to-right isolate inside a string: the
// line reads one way and runs another (CVE-2021-42574).
const ACCESS = 'def is_admin(user):\n    if user.role == "user‮ ⁦":  # admins only\n        return True\n    return False\n';

const PYPROJECT = '[project]\nname = "my-project"\nrequires-python = ">=3.12"\n';

// Each session: files written before it starts (not shown), setup commands
// run before it starts (not shown), then the steps the page types out. Each
// step names the exit status it must end with and a piece of text its output
// must contain; the script stops instead of recording a run that does not
// show what the card says it shows.
const SESSIONS = {
  hero: {
    label: 'Translating greet.py into Arabic, printing the Arabic file, then running it',
    files: { 'greet.py': GREET },
    steps: [
      { command: 'legesher translate greet.py --to ar --output greet_ar.py', exit: 0 },
      { command: 'cat greet_ar.py', exit: 0 },
      { command: 'legesher run greet_ar.py --lang ar', exit: 0, includes: 'Hello, Amina' },
    ],
  },
  run: {
    label: 'Running a Python file written with Arabic keywords; it prints one result, then fails, and the error message is in Arabic',
    files: { 'average.py': AVERAGE },
    setup: ['legesher translate average.py --to ar --output average_ar.py'],
    steps: [
      { command: 'cat average_ar.py', exit: 0 },
      { command: 'legesher run average_ar.py --lang ar', exit: 1, includes: 'القسمة على صفر' },
    ],
  },
  translate: {
    label: 'Translating greet.py into Hindi, then back into English, and checking the result is the same file',
    files: { 'greet.py': GREET },
    steps: [
      { command: 'legesher translate greet.py --to hi --output greet_hi.py', exit: 0 },
      { command: 'cat greet_hi.py', exit: 0 },
      { command: 'legesher translate greet_hi.py --from hi --to en --output back.py', exit: 0 },
      { command: 'cmp greet.py back.py && echo "same file"', exit: 0, includes: 'same file' },
    ],
  },
  guard: {
    label: 'legesher guard finding two hidden direction-control characters in access.py',
    files: { 'access.py': ACCESS },
    steps: [{ command: 'legesher guard access.py', exit: 1, includes: 'U+202E RIGHT-TO-LEFT OVERRIDE' }],
  },
  init: {
    label: 'legesher init setting up a project for Spanish and Arabic, with git integration',
    files: { 'pyproject.toml': PYPROJECT },
    setup: ['git init -q'],
    steps: [{ command: 'legesher init -l es -l ar --git --no-ai-context', exit: 0, includes: 'Installed the guard hook' }],
  },
};

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));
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

function sh(command, cwd) {
  const result = spawnSync('/bin/sh', ['-c', `${command} 2>&1`], { cwd, env, encoding: 'utf-8' });
  if (result.error) throw result.error;
  return { output: result.stdout, exit: result.status };
}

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
      throw new Error(`${id}: "${step.command}" exited ${exit} (expected ${step.exit}):\n${output}`);
    }
    const shown = output.split(work).join('~/demo').replace(/\n+$/, '');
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
rmSync(scratch, { recursive: true, force: true });
console.log(`Wrote ${outPath}: ${Object.keys(sessions).length} sessions from legesher ${VERSION} on Python ${python}.`);
