// The words on /products/mcp. Its windows draw mcp-sessions.json, which
// scripts/record-mcp-sessions.mjs writes by running the published server;
// rerun it (npm run record:mcp) at each server release.
import { LINKS } from '../links';
import recording from './mcp-sessions.json';
import type { ProductPage, Recording } from './types';

// The package's page on PyPI. Its README holds the setup for every client the
// server documents, and the docs have no guide for the server yet, so the
// page links it for setting up and for reading on. When the docs gain that
// guide, both links point at it.
export const MCP_PYPI = 'https://pypi.org/project/legesher-mcp/';

// How many tools the server listed when it was recorded.
const tools = recording.exchanges.offers.steps[0].reply.tools.length;

export const MCP: ProductPage = {
  slug: 'mcp',
  name: 'Legesher MCP server',
  meta: {
    title: 'Legesher MCP server | Legesher',
    description:
      'The Legesher MCP server gives your AI assistant Legesher: it translates Python into your language and back, on your machine, with no account and no key.',
  },
  headline: ['Python in your language,', 'inside your AI assistant.'],
  install: {
    // The command every client config on this page runs; the recording was
    // made from the server it starts.
    command: recording.recorded.command,
    platforms: 'Your AI client runs this command. Needs uv.',
    other: { label: 'Setup for each client, on PyPI', href: MCP_PYPI },
  },
  hero: { kind: 'exchange', session: 'hero', window: 'legesher-mcp' },
  stepsHeading: 'Add it, see what it offers, use it in your language.',
  steps: [
    {
      title: 'Add it to your AI client',
      text: 'Your AI client starts the server itself, on your machine, with no account and no key. Add this entry to its config file. Choose your client to see its file.',
      kind: 'config',
    },
    {
      title: 'See what it offers',
      text: `Your assistant asks the server what it can do. The server answers with ${tools} tools, each with a description the assistant reads to decide when to use it.`,
      kind: 'exchange',
      session: 'offers',
      window: 'tools/list',
    },
    {
      title: 'Use it in your language',
      text: "Here a client calls `translate_to_native` to put `average.py` into Hindi: Python's keywords and built-ins become Hindi, and your own names and text stay as you wrote them. Then `translate_to_source` returns the same English file, byte for byte.",
      kind: 'exchange',
      session: 'use',
      window: 'average.py',
    },
  ],
  handoff: {
    heading: 'Start in your language',
    text: 'The MCP server is open source, free, and runs on your machine without an account. Create an account when you want the Legesher Bridge API and the rest of your plan.',
    learn: { label: 'Read the setup guide', href: MCP_PYPI },
    start: { label: 'Create an account', href: LINKS.appSignup },
  },
  recordedWith: recording.recorded.server,
  recording: recording as Recording,
};
