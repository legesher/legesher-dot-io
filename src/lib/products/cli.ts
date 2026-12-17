// The words on /products/cli. The terminals replay cli-sessions.json, which
// scripts/record-cli-sessions.mjs writes by running the published CLI; rerun
// it (npm run record:cli) at each CLI release.
import { LINKS } from '../links';
import { NATURAL_LANGUAGE_COUNT } from '../pricing';
import recording from './cli-sessions.json';
import type { ProductPage, Recording } from './types';

// The one-line installer for macOS and Linux, published from the legesher
// repository. It installs uv when it is missing, then the CLI and the
// language server on Python 3.12, each pinned to a checked version.
export const CLI_INSTALL = 'curl -LsSf https://raw.githubusercontent.com/legesher/legesher/main/install/install.sh | sh';

// The docs have no command-line guide yet, so the page links the PyPI
// project for other ways to install (pip and uv install the same package the
// one-liner does) and the docs' home for reading on. When the command-line
// guide exists, both point at it, and the install link can name Windows once
// the Windows installer has been run.
export const CLI_PYPI = 'https://pypi.org/project/legesher/';

export const CLI: ProductPage = {
  slug: 'cli',
  name: 'Legesher CLI',
  meta: {
    title: 'Legesher CLI | Legesher',
    description:
      `The Legesher command line: write and run Python in any of ${NATURAL_LANGUAGE_COUNT} languages, translate a file's keywords into yours, catch hidden characters before a commit, and set up a project in one command.`,
  },
  headline: ['Python in your language,', 'from your terminal.'],
  install: {
    command: CLI_INSTALL,
    platforms: 'For macOS and Linux.',
    other: { label: 'Other ways to install, from PyPI', href: CLI_PYPI },
  },
  hero: { session: 'hero', window: 'greet.py' },
  stepsHeading: 'Set it up, write in your language, run it.',
  steps: [
    {
      title: 'Set up your project',
      text: '`legesher init` picks your languages and sets up git. From then on, Legesher guard checks every commit for hidden characters that make code read differently than it runs. Here it finds two and refuses the commit.',
      session: 'setup',
      window: 'my-project',
    },
    {
      title: 'Write code in your language',
      text: `Write Python in the language you think in: its keywords, your own names and text, even its digits, right to left when your language reads that way. Choose any of the ${NATURAL_LANGUAGE_COUNT} languages to see the same program written in it.`,
      kind: 'file',
    },
    {
      title: 'Run it',
      text: "`legesher run` runs your file as you wrote it, digits included. The Arabic and the Hindi versions print the same result and stop at the same error, named in each file's language.",
      session: 'run',
      window: 'average.py',
    },
  ],
  handoff: {
    heading: 'Start in your language',
    text: 'The CLI is open source, free, and works without an account. Create an account when you want the Legesher Bridge API and the rest of your plan.',
    learn: { label: 'Read the docs', href: LINKS.docs },
    start: { label: 'Create an account', href: LINKS.appSignup },
  },
  recordedWith: recording.recorded.cli,
  recording: recording as Recording,
};
