// Runs the home page's file (src/lib/home-example-file.mjs) with the published Legesher, in English and in each
// language of the page, and writes the files and their runs to src/lib/home-example.recorded.json. The home page's
// editor shows that recording and nothing else, and src/lib/home-example.test.ts holds it to it. Run it again at each
// release:
//
//     npm run record:home
//
// Needs uv (https://docs.astral.sh/uv/). It installs `legesher==VERSION`, with the Legesher packages it brings pinned
// to PACKAGES, into a throwaway virtual environment, sets HOME to an empty folder, and works in a fresh folder for
// each version, all at once:
//
// 1. For each language, `legesher translate` puts Python's words into the author's file, and stops if one of the
//    author's names is such a word. The numbers and commas are then typed in the language's own characters.
// 2. Every version is run with the command the page shows under it. Each must print its own words, and the same number.
//
// If a version ends in another way, the script says which one and why, and writes nothing.
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FILE_NAME, LANGUAGES, PACKAGES, PYTHON, VERSION, draftText, fileText, localizeCommand, outputOf, runCommand } from '../src/lib/home-example-file.mjs';

const outPath = join(import.meta.dirname, '..', 'src', 'lib', 'home-example.recorded.json');
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'legesher-record-')));

try {
  const venv = join(scratch, 'venv');
  const home = join(scratch, 'home');
  mkdirSync(home);
  execFileSync('uv', ['venv', '-q', '--python', PYTHON, venv], { stdio: 'inherit' });
  const pins = Object.entries({ legesher: VERSION, ...PACKAGES }).map(([name, release]) => `${name}==${release}`);
  execFileSync('uv', ['pip', 'install', '-q', '--python', join(venv, 'bin', 'python'), ...pins], { stdio: 'inherit' });

  const env = { PATH: `${join(venv, 'bin')}:/usr/bin:/bin`, HOME: home, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', PYTHONIOENCODING: 'utf-8', NO_COLOR: '1' };
  const must = (id, command, cwd) =>
    new Promise((resolve, reject) => {
      execFile('/bin/sh', ['-c', command], { cwd, env, encoding: 'utf-8' }, (error, stdout, stderr) =>
        error ? reject(new Error(`${id}: "${command}" exited ${error.code}:\n${stdout}${stderr}`)) : resolve({ command, output: stdout.replace(/\n+$/, ''), exit: 0 }),
      );
    });

  const python = (await must('python', 'python --version', scratch)).output.replace(/^Python /, '');
  const listed = await must(
    'packages',
    'python -c "import importlib.metadata as m, json; print(json.dumps({d.metadata[\'Name\'].lower().replace(\'_\', \'-\'): d.version for d in m.distributions()}))"',
    scratch,
  );
  const sorted = (packages) => Object.fromEntries(Object.entries(packages).filter(([name]) => name.startsWith('legesher')).sort(([a], [b]) => (a < b ? -1 : 1)));
  const packages = sorted(JSON.parse(listed.output));
  const pinned = sorted({ legesher: VERSION, ...PACKAGES });
  if (JSON.stringify(packages) !== JSON.stringify(pinned)) throw new Error(`expected the Legesher packages ${JSON.stringify(pinned)}, got: ${JSON.stringify(packages)}`);

  const record = async (code) => {
    const work = join(scratch, `work-${code}`);
    mkdirSync(work);
    const path = join(work, FILE_NAME);
    writeFileSync(path, draftText(code));
    const localize = code === 'en' ? undefined : await must(code, localizeCommand(code), work);
    const file = localize ? fileText(localize.output, code) : draftText(code);
    writeFileSync(path, file);
    const run = await must(code, runCommand(code), work);
    if (run.output !== outputOf(code)) throw new Error(`${code}: expected\n${outputOf(code)}\ngot\n${run.output}`);
    return [code, { localize, file, run }];
  };
  // Every version ends before a failure is reported: the folder they work in is then free to be removed.
  const settled = await Promise.allSettled(['en', ...LANGUAGES].map(record));
  const failed = settled.find(({ status }) => status === 'rejected');
  if (failed) throw failed.reason;
  const versions = Object.fromEntries(settled.map(({ value }) => value));

  const recorded = {
    cli: `legesher ${VERSION}`,
    packages,
    python,
    platform: process.platform === 'darwin' ? 'macOS' : process.platform,
    date: new Date().toISOString().slice(0, 10),
    script: 'scripts/record-home-example.mjs',
  };
  writeFileSync(outPath, `${JSON.stringify({ recorded, versions }, null, 2)}\n`);
  console.log(`Wrote ${outPath}: ${Object.keys(versions).length} versions from legesher ${VERSION} on Python ${python}, each of them run.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
