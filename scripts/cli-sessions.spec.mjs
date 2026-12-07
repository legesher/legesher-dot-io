// What scripts/record-cli-sessions.mjs records for /products/cli: the CLI
// version, the files each session starts with, and the commands it runs.
// It has no side effects, so src/lib/products.test.ts imports it too and
// holds the recording to it: the same sessions, labels, commands in order and
// exit statuses. Change a session here, then rerun `npm run record:cli`.

export const VERSION = '0.28.3';
export const PYTHON = '3.12';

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
// line reads one way and runs another (CVE-2021-42574). Written as escapes, so
// this source file carries no such character itself.
const ACCESS = 'def is_admin(user):\n    if user.role == "user\u202e \u2066":  # admins only\n        return True\n    return False\n';

const PYPROJECT = '[project]\nname = "my-project"\nrequires-python = ">=3.12"\n';

// Each session: files written before it starts (not shown), setup commands
// run before it starts (not shown), then the steps the page types out. Each
// step names the exit status it must end with and a piece of text its output
// must contain; the script stops instead of recording a run that does not
// show what the card says it shows.
export const SESSIONS = {
  hero: {
    label: 'Translating greet.py into Arabic, printing the Arabic file, then running it',
    files: { 'greet.py': GREET },
    steps: [
      { command: 'legesher translate greet.py --to ar --output greet_ar.py', exit: 0 },
      { command: 'cat greet_ar.py', exit: 0 },
      { command: 'legesher run greet_ar.py --lang ar', exit: 0, includes: 'Hello, Amina' },
    ],
  },
  setup: {
    label: 'legesher init setting up a project for Spanish and Arabic with git, then a commit of a file with two hidden direction-control characters, refused by legesher guard',
    files: { 'pyproject.toml': PYPROJECT, 'access.py': ACCESS },
    setup: ['git init -q'],
    steps: [
      { command: 'legesher init -l es -l ar --git --no-ai-context', exit: 0, includes: 'Installed the guard hook' },
      { command: 'git add access.py && git commit -m "Add an access check"', exit: 1, includes: 'U+202E RIGHT-TO-LEFT OVERRIDE' },
    ],
  },
  write: {
    label: 'A Python file written with Arabic keywords and built-ins',
    files: { 'average.py': AVERAGE },
    setup: ['legesher translate average.py --to ar --output average_ar.py'],
    steps: [{ command: 'cat average_ar.py', exit: 0, includes: 'تعريف average' }],
  },
  run: {
    label: 'Running the Arabic file: it prints one result, then fails, and the error message is in Arabic',
    files: { 'average.py': AVERAGE },
    setup: ['legesher translate average.py --to ar --output average_ar.py'],
    steps: [{ command: 'legesher run average_ar.py --lang ar', exit: 1, includes: 'القسمة على صفر' }],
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
};
