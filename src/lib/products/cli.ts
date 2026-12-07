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
      `The Legesher command line: run Python written in your language, translate a file into any of ${NATURAL_LANGUAGE_COUNT} languages and back, catch hidden characters before a commit, and set up a project in one command.`,
  },
  headline: ['Python in your language,', 'from your terminal.'],
  install: {
    command: CLI_INSTALL,
    platforms: 'For macOS and Linux.',
    other: { label: 'Other ways to install, from PyPI', href: CLI_PYPI },
  },
  hero: { session: 'hero', window: 'greet.py' },
  cards: [
    {
      title: 'Run code written in your language',
      text: 'Run your file as you wrote it. When it fails, the error comes back in your language too.',
      session: 'run',
      window: 'average_ar.py',
    },
    {
      title: 'Translate a file, and back again',
      text: 'Keywords and built-ins change language. Your names, comments and strings stay as you wrote them, so the round trip gives back the same file.',
      session: 'translate',
      window: 'greet.py',
    },
    {
      title: 'Catch hidden characters',
      text: 'Find characters that make code read differently than it runs, before they reach your repository.',
      session: 'guard',
      window: 'access.py',
    },
    {
      title: 'Set up a project in one command',
      text: 'legesher init picks your languages, sets up git, and checks every commit with legesher guard.',
      session: 'init',
      window: 'my-project',
    },
  ],
  handoff: {
    heading: 'Start in your language',
    text: 'The CLI is open source, free, and works without an account. Create an account when you want the Legesher Bridge API and the rest of your plan.',
    learn: { label: 'Read the docs', href: LINKS.docs },
    start: { label: 'Create an account', href: LINKS.appSignup },
  },
  recording: recording as Recording,
};
