// A command in a terminal window wraps only between whole arguments.
//
// A terminal window is narrow on a phone and in the home page's row of three
// cards. A browser left to itself breaks a command after a hyphen or at any
// space, so a narrow window showed `--` then `to es`, or `--to ` then `es`.
// The windows now set a command out in pieces (./products/command-pieces.ts):
// each argument, and a flag with its value, is an element that stays on one
// line (.win-arg in globals.css), and a line breaks only at the spaces
// between them. This file holds every link of that:
//
// - the pieces of every recorded command join back to the command, and no
//   flag is parted from its value;
// - .win-arg is the rule that keeps a piece on one line;
// - the built home page and CLI page hold each command in those pieces, with
//   its text unchanged, so a copy gives the command as recorded;
// - the two scripts that type a command (public/scripts/product-demos.js is
//   held in home-page.test.ts, public/scripts/terminal-replay.js here) type
//   into the pieces and leave them whole.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { CLI } from './products/cli';
import { commandPieces } from './products/command-pieces';
import { showsRequests, type TerminalPage } from './products/types';
import { StandInNode, typedSpan, wholePieces } from './typed-stand-in';

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');

const PAGE: TerminalPage = (() => {
  if (showsRequests(CLI)) throw new Error('the CLI page has no terminal recording');
  return CLI;
})();
const SESSIONS = PAGE.recording.sessions;
// Every command the CLI recorder holds: the CLI page's terminals and the home page's card.
const COMMANDS = [...new Set(Object.values(SESSIONS).flatMap((session) => session.steps.map((step) => step.command)))];
const whole = (command: string) => commandPieces(command).filter((piece) => piece.whole).map((piece) => piece.text);
/** The arguments of a command when only its first `length` characters are typed: each piece as far as it is typed. */
function wholeSoFar(command: string, length: number): string[] {
  let left = length;
  return commandPieces(command).flatMap((piece) => {
    const text = left > 0 ? piece.text.slice(0, left) : undefined;
    left -= piece.text.length;
    return piece.whole && text !== undefined ? [text] : [];
  });
}

describe('the pieces of a command', () => {
  it('finds the recorded commands, with flags that take a value among them', () => {
    expect(COMMANDS.length).toBeGreaterThan(3);
    expect(COMMANDS.filter((command) => / --?[a-z][\w-]* [^-\s]/.test(command)).length).toBeGreaterThan(2);
  });

  it.each(COMMANDS)('%s: the pieces joined are the command, character for character', (command) => {
    expect(commandPieces(command).map((piece) => piece.text).join('')).toBe(command);
  });

  it.each(COMMANDS)('%s: a line can break only at a single space between two arguments', (command) => {
    const pieces = commandPieces(command);
    pieces.forEach((piece, at) => {
      if (piece.whole) return;
      expect(piece.text, 'what is between two pieces').toBe(' ');
      expect(pieces[at - 1]?.whole && pieces[at + 1]?.whole, 'a space sits between two arguments').toBe(true);
    });
    expect(pieces[0]!.whole && pieces[pieces.length - 1]!.whole).toBe(true);
  });

  it.each(COMMANDS)('%s: no flag is parted from its value', (command) => {
    // Each flag followed by a word that is not a flag or a join between commands: the two are one piece.
    const pairs = [...command.matchAll(/(?<=^|\s)(--?[A-Za-z][\w-]*) (?!-|&&|\|)("[^"]*"|\S+)/g)].map((match) => `${match[1]} ${match[2]}`);
    for (const pair of pairs) expect(whole(command), `"${pair}" stays on one line`).toContain(pair);
  });

  it('keeps the flags the pages show with their values, and a quoted message whole', () => {
    expect(whole('legesher translate odd.py --to es')).toEqual(['legesher', 'translate', 'odd.py', '--to es']);
    expect(whole('legesher run greet.py --lang es')).toEqual(['legesher', 'run', 'greet.py', '--lang es']);
    expect(whole('legesher init -l es -l ar --git --no-ai-context')).toEqual(['legesher', 'init', '-l es', '-l ar', '--git', '--no-ai-context']);
    expect(whole('git add access.py && git commit -m "Add an access check"')).toEqual(['git', 'add', 'access.py', '&&', 'git', 'commit', '-m "Add an access check"']);
    // A flag that already holds its value, and one before another flag or a join, takes nothing more.
    expect(whole('tool --to=es file.py --quiet && next')).toEqual(['tool', '--to=es', 'file.py', '--quiet', '&&', 'next']);
    // Spaces the command has are kept as they are, never dropped or made one.
    expect(commandPieces('a  b').map((piece) => piece.text)).toEqual(['a', '  ', 'b']);
  });
});

describe('globals.css: an argument of a command stays on one line', () => {
  const css = readFileSync(join(root, 'src', 'styles', 'globals.css'), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/(?:^|[{};])\s*([^{};@]*\.win-arg\b[^{};]*)\{([^{}]*)\}/g)].map((match) => ({
    selector: match[1]!.trim(),
    body: match[2]!.replace(/\s+/g, ' ').trim(),
  }));

  // An inline block is one box on its line: the line breaks before or after it, never inside, unless the
  // box alone is wider than the window, and then max-width lets it wrap inside itself instead of running
  // past the edge.
  it('draws each piece as one box no wider than its window, in one rule', () => {
    expect(rules).toEqual([{ selector: '.win-arg', body: 'display: inline-block; max-width: 100%;' }]);
  });
});

// ------------------------------------------------------------- the built pages

const built = existsSync(output) || process.env.CI ? describe : describe.skip;

built('a command on a built page is set out in its pieces (needs npm run build)', () => {
  const decode = (text: string) =>
    text
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&amp;/g, '&');
  /** Each typed command on a page: its text, and the text of each element that holds an argument. */
  const typed = (page: string) => {
    const html = readFileSync(join(output, page), 'utf-8');
    return [...html.matchAll(/<span data-typed[^>]*>([\s\S]*?)<\/span>(?=<span class="replay-caret|<\/div>)/g)].map((match) => ({
      inside: match[1]!,
      text: decode(match[1]!.replace(/<[^>]+>/g, '')),
      whole: [...match[1]!.matchAll(/<span class="win-arg"[^>]*>([^<]*)<\/span>/g)].map((piece) => decode(piece[1]!)),
    }));
  };
  const shownOn = {
    'index.html': SESSIONS[PAGE.card.session]!.steps.map((step) => step.command),
    [join('products', 'cli', 'index.html')]: [PAGE.hero.session, ...PAGE.steps.flatMap((step) => ('session' in step ? [step.session] : []))].flatMap((id) =>
      SESSIONS[id]!.steps.map((step) => step.command),
    ),
  };

  it.each(Object.entries(shownOn))('%s: every command it types is a recorded one, its text unchanged', (page, commands) => {
    expect(commands.length).toBeGreaterThan(0);
    expect(typed(page).map(({ text }) => text)).toEqual(commands);
  });

  it.each(Object.entries(shownOn))('%s: each argument is an element of its own, and only spaces lie between them', (page) => {
    for (const { inside, text, whole: found } of typed(page)) {
      expect(found, text).toEqual(whole(text));
      expect(inside.replace(/<span class="win-arg"[^>]*>[^<]*<\/span>/g, ''), `${text}: what is left between the arguments`).toMatch(/^ *$/);
    }
  });

  it('keeps --to es whole on the home page and --lang es whole on the CLI page', () => {
    expect(typed('index.html').flatMap((command) => command.whole)).toContain('--to es');
    expect(typed(join('products', 'cli', 'index.html')).flatMap((command) => command.whole)).toContain('--lang es');
  });
});

// -------------------------------------------- public/scripts/terminal-replay.js

/** A stand-in for one terminal window on a product page, enough for terminal-replay.js to run against. */
function terminal(commands: string[], { reduce = false }: { reduce?: boolean } = {}) {
  const classes = () => {
    const names = new Set<string>();
    return { add: (...added: string[]) => added.forEach((name) => names.add(name)), remove: (...removed: string[]) => removed.forEach((name) => names.delete(name)), has: (name: string) => names.has(name) };
  };
  const steps = commands.map((command) => {
    const typed = typedSpan(command);
    const caret = { classList: classes() };
    const line = {
      classList: classes(),
      getAttribute: (name: string) => (name === 'data-command' ? command : null),
      querySelector: (selector: string) => (selector === '[data-typed]' ? typed : selector === '[data-caret]' ? caret : null),
    };
    return { typed, line, querySelector: (selector: string) => (selector === '[data-command]' ? line : null), querySelectorAll: () => [] };
  });
  const screen = { scrollTop: 0, scrollHeight: 0, toggleAttribute: () => false };
  const panel = {
    querySelector: (selector: string) => (selector === '[data-replay-screen]' ? screen : null),
    querySelectorAll: (selector: string) => (selector === '[data-step]' ? steps : selector.includes('[data-command]') ? steps.map((step) => step.line) : []),
  };
  let timers: { id: number; run: () => void }[] = [];
  let ids = 0;
  const context = {
    document: {
      querySelectorAll: (selector: string) => (selector === '[data-replay]' ? [panel] : []),
      createTextNode: (text: string) => new StandInNode(3, text),
    },
    // No IntersectionObserver: the script then counts the window as on screen.
    window: { matchMedia: () => ({ matches: reduce }) },
    setTimeout: (run: () => void) => {
      ids += 1;
      timers.push({ id: ids, run });
      return ids;
    },
    clearTimeout: (id: number) => {
      timers = timers.filter((timer) => timer.id !== id);
    },
  };
  runInNewContext(readFileSync(join(root, 'public', 'scripts', 'terminal-replay.js'), 'utf-8'), context);
  return {
    typed: steps.map((step) => step.typed),
    /** Runs one waiting timer, and says whether there was one. */
    tick: () => {
      const timer = timers.shift();
      timer?.run();
      return Boolean(timer);
    },
  };
}

describe('public/scripts/terminal-replay.js', () => {
  const shown = SESSIONS[PAGE.hero.session]!.steps.map((step) => step.command);

  it('leaves each command in its pieces for a visitor who asks for reduced motion', () => {
    const window = terminal(shown, { reduce: true });
    expect(window.typed.map((typed) => typed.textContent)).toEqual(shown);
    expect(window.typed.map(wholePieces)).toEqual(shown.map(whole));
  });

  // Were the script to write a command back as one run of text, a narrow window would break it inside
  // `--lang es` once it had played. It types into the pieces: at every step what is typed so far is the
  // start of the command, set out in the start of its pieces.
  it('types each command into its pieces, and leaves them whole when it is done', () => {
    const window = terminal(shown);
    expect(window.typed.map((typed) => typed.textContent), 'cleared before it plays').toEqual(shown.map(() => ''));
    const seen = shown.map(() => new Set<string>());
    let ticks = 0;
    // One pass over the session: until the last command is typed in full.
    while (window.typed[shown.length - 1]!.textContent !== shown[shown.length - 1] && ticks < 10000 && window.tick()) {
      ticks += 1;
      window.typed.forEach((typed, at) => {
        const text = typed.textContent;
        seen[at]!.add(text);
        expect(shown[at]!.startsWith(text), `"${text}" is the start of the command`).toBe(true);
        expect(wholePieces(typed), `"${text}" in its pieces`).toEqual(wholeSoFar(shown[at]!, text.length));
        expect(typed.childNodes.every((node) => node.className === 'win-arg' || /^ *$/.test(node.textContent)), `"${text}": only spaces outside the pieces`).toBe(true);
      });
    }
    expect(window.typed.map((typed) => typed.textContent)).toEqual(shown);
    expect(window.typed.map(wholePieces)).toEqual(shown.map(whole));
    // It was typed a character at a time, not written at once.
    shown.forEach((command, at) => expect(seen[at]!.size, command).toBeGreaterThanOrEqual(command.length));
  });
});
