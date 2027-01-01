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
//   into the pieces, every letter in place from the first, and leave them
//   whole.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { stripTags } from './html-text';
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
      text: decode(stripTags(match[1]!)),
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

  // terminal-replay.js marks the letters still to come with two classes and has no style of its own.
  // Were either rule missing from the page, those letters would show, or be copied with a selection.
  it('gives the CLI page the two rules its script hides the letters to come with, and a caret that cannot be selected', () => {
    const html = readFileSync(join(output, 'products', 'cli', 'index.html'), 'utf-8');
    const script = readFileSync(join(root, 'public', 'scripts', 'terminal-replay.js'), 'utf-8');
    expect(script).toContain(`var REST = 'invisible select-none';`);
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)].map((match) => readFileSync(join(output, match[1]!), 'utf-8')).join('\n');
    expect(sheets).toMatch(/\.invisible\{visibility:hidden\}/);
    expect(sheets).toMatch(/\.select-none\{[^}]*user-select:none\}/);
    const carets = [...html.matchAll(/<span class="([^"]*)" data-caret/g)].map((match) => match[1]!.split(' '));
    expect(carets.length).toBe(shownOn[join('products', 'cli', 'index.html')]!.length);
    for (const classes of carets) expect(classes).toEqual(expect.arrayContaining(['replay-caret', 'invisible', 'select-none']));
  });

  it('keeps --to es whole on the home page and --lang es whole on the CLI page', () => {
    expect(typed('index.html').flatMap((command) => command.whole)).toContain('--to es');
    expect(typed(join('products', 'cli', 'index.html')).flatMap((command) => command.whole)).toContain('--lang es');
  });
});

// -------------------------------------------- public/scripts/terminal-replay.js

// What the script marks letters still to come with, and the caret's own class.
const TO_COME = 'invisible';
const CARET = 'replay-caret';

/** A stand-in for one terminal window on a product page, enough for terminal-replay.js to run against. */
function terminal(commands: string[], { reduce = false }: { reduce?: boolean } = {}) {
  const steps = commands.map((command) => {
    const typed = typedSpan(command);
    const caret = new StandInNode(1, '▌');
    caret.className = `${CARET} invisible select-none`;
    // The line as TerminalReplay.astro writes it: the typed span, then the caret.
    const line = Object.assign(new StandInNode(), {
      getAttribute: (name: string) => (name === 'data-command' ? command : null),
      querySelector: (selector: string) => (selector === '[data-typed]' ? typed : selector === '[data-caret]' ? caret : null),
    });
    line.appendChild(typed);
    line.appendChild(caret);
    return { typed, caret, line, querySelector: (selector: string) => (selector === '[data-command]' ? line : null), querySelectorAll: () => [] };
  });
  const screen = { scrollTop: 0, scrollHeight: 0, toggleAttribute: () => false };
  const panel = {
    querySelector: (selector: string) => (selector === '[data-replay-screen]' ? screen : null),
    querySelectorAll: (selector: string) =>
      selector === '[data-step]' ? steps : selector === '[data-caret]' ? steps.map((step) => step.caret) : selector.includes('[data-command]') ? steps.map((step) => step.line) : [],
  };
  let timers: { id: number; run: () => void }[] = [];
  let ids = 0;
  const context = {
    document: {
      querySelectorAll: (selector: string) => (selector === '[data-replay]' ? [panel] : []),
      createTextNode: (text: string) => new StandInNode(3, text),
      createElement: () => new StandInNode(),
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
    steps,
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
  /** What a reader sees typed of a command: not the letters still to come, not the caret. */
  const typedSoFar = (typed: StandInNode) => typed.textOutside(TO_COME, CARET);

  it('leaves each command as the page wrote it for a visitor who asks for reduced motion', () => {
    const window = terminal(shown, { reduce: true });
    window.steps.forEach((step, at) => {
      expect(step.typed.textContent).toBe(shown[at]);
      expect(wholePieces(step.typed)).toEqual(whole(shown[at]!));
      expect(step.typed.descendants().filter((node) => node.classList.contains(TO_COME)), 'nothing see-through is left').toEqual([]);
      // The caret is back after the typed span, hidden.
      expect(step.line.childNodes).toEqual([step.typed, step.caret]);
      expect(step.caret.classList.contains('invisible')).toBe(true);
    });
  });

  // A line's breaks depend on the text in it and on the pieces that hold it. Were the script to grow a
  // command a letter at a time, a piece would start on one line and drop to the next when it grew too
  // wide, up to 23 characters at once. So every letter is in place from the first: what is typed shows,
  // the letters to come follow it see-through, and the pieces never change. This has no layout to
  // measure with; it holds what the layout depends on.
  it('keeps the whole command in place from the first letter, so a line breaks where the finished page breaks it', () => {
    const window = terminal(shown);
    const seen = shown.map(() => new Set<string>());
    let ticks = 0;
    const look = () =>
      window.steps.forEach((step, at) => {
        const command = shown[at]!;
        const so = typedSoFar(step.typed);
        seen[at]!.add(so);
        expect(command.startsWith(so), `"${so}" is the start of the command`).toBe(true);
        expect(step.typed.textOutside(CARET), `after "${so}": every letter of the command is in place`).toBe(command);
        expect(wholePieces(step.typed), `after "${so}": the pieces are the finished ones`).toEqual(whole(command));
        expect(step.typed.childNodes.every((node) => node === step.caret || node.className === 'win-arg' || /^ *$/.test(node.textContent)), `after "${so}": only spaces outside the pieces`).toBe(true);
        // What is still to come can be neither seen nor selected.
        for (const node of step.typed.descendants().filter((node) => node.classList.contains(TO_COME) && node !== step.caret))
          expect(node.classList.contains('select-none'), `after "${so}": "${node.textContent}" cannot be selected`).toBe(true);
        // The caret, while it shows, sits right after the last letter typed: all that comes before it
        // in the line is what is typed, and none of what is still to come.
        if (!step.caret.classList.contains('invisible')) expect(step.line.textBefore(step.caret), `the caret after "${so}"`).toBe(so);
        // Once its last letter is typed the command is the page's own markup again, the caret after it.
        if (so === command) {
          expect(step.line.childNodes, `"${so}" typed in full: the caret is back after the command`).toEqual([step.typed, step.caret]);
          expect(step.typed.descendants().filter((node) => node.classList.contains(TO_COME)), `"${so}" typed in full: nothing see-through is left`).toEqual([]);
        } else {
          expect(step.typed.descendants().includes(step.caret), `after "${so}": the caret is in the command`).toBe(true);
        }
      });
    look();
    // One pass over the session: until the last command is typed in full.
    while (typedSoFar(window.steps[shown.length - 1]!.typed) !== shown[shown.length - 1] && ticks < 10000 && window.tick()) {
      ticks += 1;
      look();
    }
    window.steps.forEach((step, at) => {
      expect(typedSoFar(step.typed)).toBe(shown[at]);
      expect(step.typed.descendants().filter((node) => node.classList.contains(TO_COME) && node !== step.caret && node.textContent !== ''), 'nothing is still to come').toEqual([]);
    });
    // It was typed a character at a time, not written at once.
    shown.forEach((command, at) => expect(seen[at]!.size, command).toBeGreaterThan(command.length));
  });
});
