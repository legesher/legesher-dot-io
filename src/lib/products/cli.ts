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
  stepsHeading: 'Set it up, write in your language, run it, share it.',
  steps: [
    {
      title: 'Set up your project',
      text: '`legesher init` picks your languages and sets up git. From then on, every commit is checked for hidden characters that make code read differently than it runs.',
      session: 'setup',
      window: 'my-project',
    },
    {
      title: 'Write in your language',
      text: 'Write Python with the keywords and built-ins of your language. This file is written in Arabic.',
      session: 'write',
      window: 'average_ar.py',
      kind: 'file',
    },
    {
      title: 'Run it',
      text: '`legesher run` runs your file as you wrote it. When it fails, the error comes back in your language too.',
      session: 'run',
      window: 'average_ar.py',
    },
    {
      title: 'Share it in any language',
      text: 'Translate a file for someone who reads another language, and back again. Keywords and built-ins change; your names, comments and strings stay as you wrote them, so the round trip gives back the same file.',
      session: 'translate',
      window: 'greet.py',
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
