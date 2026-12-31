import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// public/scripts/code-morph.js, run against a stand-in window with a clock the test moves by hand: the order its
// versions play in, everything that makes it hold still, and how one version turns into the next. The home page's
// editor, the same editor in the hero of Legesher for Education, and the picture that closes /features and
// /products/cli all run on it.

const root = join(import.meta.dirname, '..', '..');
const source = readFileSync(join(root, 'public', 'scripts', 'code-morph.js'), 'utf-8');

type Frame = { opacity?: number; transform?: string };
/** As much of an element as the script uses. A piece of code is as wide as its letters, ten pixels each. */
class Element {
  attributes = new Map<string, string>();
  children: Element[] = [];
  parentNode: Element | null = null;
  hidden = false;
  inert = false;
  dir = '';
  left = 0;
  code: Element | null = null;
  moves: Frame[][] = [];
  times: number[] = [];
  clicks: (() => void)[] = [];
  constructor(public textContent = '') {}
  hasAttribute(name: string) { return this.attributes.has(name); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  toggleAttribute(name: string, on: boolean) { if (on) this.attributes.set(name, ''); else this.attributes.delete(name); }
  addEventListener(_type: string, fn: () => void) { this.clicks.push(fn); }
  querySelector(_dir: string) { return this.code; }
  getBoundingClientRect() { return { left: this.left, right: this.left + this.textContent.length * 10 }; }
  animate?(frames: Frame[], { duration }: { duration: number }) { this.moves.push(frames); this.times.push(duration); }
}

const put = (parent: Element, children: Element[]) => {
  parent.children = children;
  for (const child of children) child.parentNode = parent;
  return parent;
};
/** One version of some code: its lines and their pieces, from the left edge, or from the right one (600px) in a right-to-left file. */
const version = (lines: string[][], dir = 'ltr') => {
  const element = new Element();
  element.code = put(new Element(), lines.map((line) => {
    let used = 0;
    return put(new Element(line.join('')), line.map((text) => {
      const piece = new Element(text);
      const width = text.length * 10;
      piece.left = dir === 'rtl' ? 600 - used - width : used;
      used += width;
      return piece;
    }));
  }));
  element.code.dir = dir;
  return element;
};

const FILES: { code: string; dir?: string; lines: string[][] }[] = [
  { code: 'en', lines: [['def', ' ', 'add', '(', 'name', '):'], []] },
  { code: 'es', lines: [['definir', ' ', 'añadir', '(', 'nombre', '):'], []] },
  { code: 'hi', lines: [['परिभाषितकरना', ' ', 'शामिल_करना', '(', 'नाम', '):'], []] },
  { code: 'ar', dir: 'rtl', lines: [['تعريف', ' ', 'إضافة', '(', 'الاسم', '):'], []] },
];

/** A window as the home page opens it, or (once and wait off) as /features does: with every version in place from the
    start. With ownFiles it is the education page's: each version has a file name of its own in the title bar, all of
    them in place from the start, beside the language's name. */
const unloaded = ({ reduce = false, once = true, wait = true, animates = true, readyState = 'loading', ownFiles = false } = {}) => {
  const place = (versions: Element[]) => {
    put(new Element(), versions);
    versions.forEach((one, i) => {
      one.hidden = wait && i > 0;
      one.inert = i > 0;
      if (i === 0) one.setAttribute('data-on', '');
    });
    return versions;
  };
  const files = place(FILES.map(({ lines, dir }) => version(lines, dir)));
  const commands = place(FILES.map(({ code }) => version([['$ ', 'legesher run team.py --lang ', code]])));
  const names = place(FILES.map(({ code }) => new Element(code)));
  const fileNames = ownFiles ? place(FILES.map(({ code }) => new Element(`${code === 'hi' ? 'नमस्ते' : code === 'ar' ? 'تَرْحِيب' : 'hello'}.py`))) : [];
  fileNames.forEach((one) => { one.hidden = false; });
  if (once) files[0]!.setAttribute('data-cycle-once', '');
  const toggle = new Element();
  if (!animates) toggle.animate = undefined;
  /** Where the visitor is: what hover is on, what the keyboard is on, and where the text they selected is. */
  const visitor = { hover: false, keyboard: null as Element | null, selected: null as 'in the window' | 'elsewhere' | null };
  const pointers: ((event: { pointerType: string }) => void)[] = [];
  const cycle = {
    querySelectorAll: (selector: string) => ({ '[data-cycle-item]': [...files, ...commands], '[data-cycle-name]': [...fileNames, ...names] })[selector],
    querySelector: (selector: string) => ({ '[data-cycle-toggle]': toggle, ':focus-visible': visitor.keyboard })[selector],
    matches: (selector: string) => selector === ':hover' && visitor.hover,
    addEventListener: (type: string, fn: (event: { pointerType: string }) => void) => void (type === 'pointerover' && pointers.push(fn)),
  };
  const selection = {
    get isCollapsed() { return !visitor.selected; },
    containsNode: (node: unknown, inPart: boolean) => node === cycle && inPart && visitor.selected === 'in the window',
    removeAllRanges: () => { visitor.selected = null; },
  };
  const motion = { matches: reduce, changes: [] as (() => void)[], addEventListener: (_type: string, fn: () => void) => void motion.changes.push(fn) };
  const document = { readyState, hidden: false, fonts: { status: 'loaded' }, querySelectorAll: (selector: string) => (selector === '[data-cycle]' ? [cycle] : []) };
  const loaded: (() => void)[] = [];
  const clock: { fn: () => void; ms: number }[] = [];
  runInNewContext(source, {
    window: { matchMedia: () => motion, getSelection: () => selection, addEventListener: (type: string, fn: () => void) => void (type === 'load' && loaded.push(fn)) },
    document,
    setInterval: (fn: () => void, ms: number) => void clock.push({ fn, ms }),
  });
  const all = [...files, ...commands, ...names, ...fileNames, ...[...files, ...commands].flatMap((one) => one.code!.children.flatMap((line) => [line, ...line.children]))];
  /** The version on show: the same one in every place, and the only one the keyboard can reach. */
  const shown = () => {
    const [on, ...others] = [files, commands, names, ...(ownFiles ? [fileNames] : [])].map((versions) => versions.map((one, i) => (one.hasAttribute('data-on') ? i : -1)).filter((i) => i >= 0));
    expect(others).toEqual(others.map(() => on));
    expect(on).toHaveLength(1);
    expect(files[on![0]!]!.hidden).toBe(false);
    for (const place of [files, commands]) expect(place.map((one) => one.inert)).toEqual(place.map((_, i) => i !== on![0]));
    return FILES[on![0]!]!.code;
  };
  const step = (times = 1) => {
    for (let i = 0; i < times; i += 1) clock[0]!.fn();
    return shown();
  };
  return {
    load: () => loaded.forEach((fn) => fn()),
    files, commands, names, fileNames, toggle, visitor, document, clock, shown, step,
    press: () => toggle.clicks.forEach((fn) => fn()),
    /** A mouse or a finger comes onto the window. A finger leaves its hover behind when it is gone. */
    point: (pointerType: 'mouse' | 'touch') => { pointers.forEach((fn) => fn({ pointerType })); visitor.hover = true; },
    setReduce: (value: boolean) => { motion.matches = value; motion.changes.forEach((fn) => fn()); },
    moved: () => all.filter((one) => one.moves.length > 0).length,
    times: () => all.flatMap((one) => one.times),
    still: () => all.forEach((one) => { one.moves = []; }),
  };
};

const open = (options?: Parameters<typeof unloaded>[0]) => {
  const page = unloaded(options);
  page.load();
  return page;
};

/** What an element did in a change. */
const did = (element: Element) =>
  element.moves.map((frames) => {
    const [first, last] = [frames[0]!, frames.at(-1)!];
    if (first.transform) return `slides ${first.transform} to ${last.transform}`.replace(/translateX|\(|\)|px/g, '');
    if (first.opacity === last.opacity) return first.opacity ? 'stays' : 'is not drawn';
    return first.opacity ? 'fades out' : 'fades in';
  });

describe('code-morph.js: the order', () => {
  it('opens on the version that plays once, then goes round the others', () => {
    const { shown, step, clock } = open();
    expect(clock.map(({ ms }) => ms)).toEqual([2800]);
    expect([shown(), ...Array.from({ length: 7 }, () => step())]).toEqual(['en', 'es', 'hi', 'ar', 'es', 'hi', 'ar', 'es']);
  });

  it('goes round all of them where none plays once', () => {
    const { shown, step } = open({ once: false, wait: false });
    expect([shown(), ...Array.from({ length: 5 }, () => step())]).toEqual(['en', 'es', 'hi', 'ar', 'en', 'es']);
  });
});

describe('code-morph.js: holding still', () => {
  it('moves nothing for a visitor who asks for reduced motion, and rests on the version after the opening one', () => {
    const { shown, step, moved, toggle, files } = open({ reduce: true });
    expect(shown()).toBe('es');
    expect(step(5)).toBe('es');
    expect(moved()).toBe(0);
    // No button to pause what does not move, and no fonts for versions that never come.
    expect(toggle.hasAttribute('data-ready')).toBe(false);
    expect(files.map((one) => one.hidden)).toEqual([false, false, true, true]);
    // Nor where every version is ready to come in.
    const ready = open({ reduce: true, once: false, wait: false });
    expect(ready.step(5)).toBe('en');
    expect(ready.moved()).toBe(0);
  });

  it('follows the setting when it changes', () => {
    const { shown, step, setReduce, toggle } = open();
    expect(toggle.hasAttribute('data-ready')).toBe(true);
    setReduce(true);
    expect(shown()).toBe('es');
    expect(toggle.hasAttribute('data-ready')).toBe(false);
    expect(step(3)).toBe('es');
    setReduce(false);
    expect(toggle.hasAttribute('data-ready')).toBe(true);
    expect(step()).toBe('hi');
  });

  it('stops at the button and goes on from there', () => {
    const { step, press, toggle, moved, still } = open();
    expect(step()).toBe('es');
    still();
    press();
    expect(toggle.attributes.get('aria-pressed')).toBe('true');
    expect(step(4)).toBe('es');
    expect(moved()).toBe(0);
    press();
    expect(toggle.attributes.get('aria-pressed')).toBe('false');
    expect(step()).toBe('hi');
  });

  it('holds under the mouse, while the keyboard is in the code, and in a background tab', () => {
    const { step, point, visitor, document, files, toggle } = open();
    point('mouse');
    expect(step(2)).toBe('en');
    visitor.hover = false;
    visitor.keyboard = files[0]!;
    expect(step(2)).toBe('en');
    visitor.keyboard = null;
    document.hidden = true;
    expect(step(2)).toBe('en');
    document.hidden = false;
    // The button takes focus too, and pressing play must not hold the window still.
    visitor.keyboard = toggle;
    expect(step()).toBe('es');
  });

  it('plays on after a tap, which leaves its hover behind', () => {
    const { step, point, press } = open();
    point('touch');
    expect(step()).toBe('es');
    press();
    expect(step(2)).toBe('es');
    press();
    expect(step()).toBe('hi');
    // A mouse on the same screen holds it as ever.
    point('mouse');
    expect(step(2)).toBe('hi');
  });

  it('holds while some of its text is selected, and lets go of that text on play', () => {
    const { step, press, visitor } = open();
    visitor.selected = 'in the window';
    expect(step(3)).toBe('en');
    press();
    expect(visitor.selected).toBe('in the window');
    press();
    expect(visitor.selected).toBeNull();
    expect(step()).toBe('es');
    // Text selected anywhere else is not the window's business.
    visitor.selected = 'elsewhere';
    expect(step()).toBe('hi');
    press();
    press();
    expect(visitor.selected).toBe('elsewhere');
  });

  it("brings the next version in a step ahead, and waits for its script's fonts", () => {
    const { step, load, files, document } = unloaded();
    expect(step(3)).toBe('en');
    expect(files.map((one) => one.hidden)).toEqual([false, true, true, true]);
    load();
    expect(files.map((one) => one.hidden)).toEqual([false, false, true, true]);
    document.fonts.status = 'loading';
    expect(step(3)).toBe('en');
    document.fonts.status = 'loaded';
    expect(step()).toBe('es');
    expect(files.map((one) => one.hidden)).toEqual([false, false, false, true]);
    // Where the page has loaded before the script runs, there is no load to wait for.
    expect(unloaded({ readyState: 'complete' }).files.map((one) => one.hidden)).toEqual([false, false, true, true]);
  });

  it('stays on the first version, without a button, where the browser cannot animate', () => {
    const { shown, toggle, clock, files } = open({ animates: false });
    expect(shown()).toBe('en');
    expect(clock).toEqual([]);
    expect(toggle.hasAttribute('data-ready')).toBe(false);
    expect(files.map((one) => one.hidden)).toEqual([false, true, true, true]);
  });
});

describe('code-morph.js: one version turning into the next', () => {
  it('is over before the next change, between two files of one direction and between two directions', () => {
    const { step, times, clock } = open();
    step(4);
    expect(times().length).toBeGreaterThan(50);
    expect(Math.max(...times())).toBeLessThan(clock[0]!.ms / 2);
  });

  it('fades each word into its own word, and slides what stays the same to its new place', () => {
    const { step, files, commands, names } = open();
    step();
    const [from, to] = [files[0]!, files[1]!].map((file) => file.code!.children[0]!.children.map(did));
    // def, a space, add, (, name, ): and then definir, a space, añadir, (, nombre, ):
    expect(from).toEqual([['fades out'], ['is not drawn', 'slides 0 to 40'], ['fades out', 'slides 0 to 40'], ['is not drawn', 'slides 0 to 70'], ['fades out', 'slides 0 to 70'], ['is not drawn', 'slides 0 to 90']]);
    expect(to).toEqual([['fades in'], ['slides -40 to 0'], ['fades in', 'slides -40 to 0'], ['slides -70 to 0'], ['fades in', 'slides -70 to 0'], ['slides -90 to 0']]);
    // The version that leaves stays on show until its words have faded.
    expect(did(files[0]!)).toEqual(['stays']);
    // In the command only the language's code changes, and so does its name in the title bar.
    expect(commands[1]!.code!.children[0]!.children.map(did)).toEqual([[], [], ['fades in']]);
    expect([names[0]!, names[1]!].map(did)).toEqual([['fades out'], ['fades in']]);
  });

  it('leaves a name alone that reads the same in both', () => {
    const { step, names } = open();
    names[1]!.textContent = names[0]!.textContent;
    expect(step()).toBe('es');
    expect([names[0]!, names[1]!].map(did)).toEqual([[], []]);
  });

  it('changes a file name that each version has its own of, in step with the code, and only where it reads differently', () => {
    const { step, fileNames, names, shown, still } = open({ once: false, ownFiles: true });
    // hello.py in English and in Spanish, then one in Devanagari and one in vocalised Arabic.
    expect(fileNames.map((one) => one.textContent)).toEqual(['hello.py', 'hello.py', 'नमस्ते.py', 'تَرْحِيب.py']);
    expect(shown()).toBe('en');
    expect(step()).toBe('es');
    expect([fileNames[0]!, fileNames[1]!].map(did)).toEqual([[], []]);
    expect([names[0]!, names[1]!].map(did)).toEqual([['fades out'], ['fades in']]);
    still();
    expect(step()).toBe('hi');
    expect([fileNames[1]!, fileNames[2]!].map(did)).toEqual([['fades out'], ['fades in']]);
    still();
    expect(step()).toBe('ar');
    expect([fileNames[2]!, fileNames[3]!].map(did)).toEqual([['fades out'], ['fades in']]);
    // Round to the first again: every place is on the same version.
    expect(step()).toBe('en');
  });

  it('moves a line across the window whole between a left-to-right and a right-to-left file', () => {
    const { step, files, still } = open();
    step(2);
    still();
    expect(step()).toBe('ar');
    const [from, to] = [files[2]!, files[3]!].map((file) => file.code!.children[0]!);
    expect(from!.children.flatMap(did)).toEqual([]);
    expect(to!.children.flatMap(did)).toEqual([]);
    // From the middle of the line on the left to the middle of the line on the right.
    const middle = (line: Element) => (Math.min(...line.children.map((piece) => piece.left)) + Math.max(...line.children.map((piece) => piece.getBoundingClientRect().right))) / 2;
    const way = middle(to!) - middle(from!);
    expect(way).toBeGreaterThan(200);
    expect(did(from!)).toEqual(['fades out', `slides 0 to ${way}`]);
    expect(did(to!)).toEqual(['fades in', `slides ${-way} to 0`]);
  });
});

describe('code-morph.js: the styles it counts on', () => {
  const css = readFileSync(join(root, 'src', 'styles', 'globals.css'), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (selector: string) => {
    const at = css.indexOf(`\n  ${selector} {`);
    return at < 0 ? undefined : css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)).split(';').map((line) => line.trim()).filter(Boolean);
  };

  it('stacks the versions in one place, and draws only the one on show', () => {
    expect(rule('.win-turns')).toEqual(['display: grid']);
    expect(rule('.win-turns > *')).toEqual(['grid-area: 1 / 1', 'opacity: 0']);
    expect(rule('.win-turns > [data-on]')).toEqual(['opacity: 1']);
  });

  it('makes a box of what moves: a line, and in a left-to-right file each piece of it', () => {
    expect(rule('.win-turns > * [dir] > *')).toEqual(['width: max-content']);
    expect(rule(".win-turns > * [dir='ltr'] > * > *")).toEqual(['display: inline-block']);
  });
});

// ------------------------------------------------------------ the built pages

const output = join(root, '.vercel', 'output', 'static');
const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
const built = existsSync(output) ? htmlFiles(output).map((path) => ({ page: relative(output, path), html: readFileSync(path, 'utf-8') })) : [];
const builtSuite = built.length > 0 || process.env.CI ? describe : describe.skip;

builtSuite('the built pages with a window that changes language (needs npm run build)', () => {
  const count = (html: string, attribute: string) => html.match(new RegExp(`<[^>]*\\s${attribute}(?=[\\s=>])[^>]*>`, 'g'))?.length ?? 0;
  const pages = built.filter(({ html }) => count(html, 'data-cycle') > 0);

  it('are the home page, Legesher for Education, /features and /products/cli, which closes as /features does', () => {
    expect(pages.map(({ page }) => page).sort()).toEqual(['features/index.html', 'for/education/index.html', 'index.html', 'products/cli/index.html']);
  });

  it('have the script once, a button for each window, and several versions to go through', () => {
    for (const { page, html } of pages) {
      expect(html.match(/<script\b[^>]*\ssrc="\/scripts\/code-morph\.js"/g), page).toHaveLength(1);
      expect(count(html, 'data-cycle-toggle'), page).toBe(count(html, 'data-cycle'));
      expect(count(html, 'data-cycle-item'), page).toBeGreaterThan(count(html, 'data-cycle'));
      // Every place holds all the versions, stacked, and opens with one of them on show: the code in one or more
      // places, and in the title bar the language's name and, where each version has its own, the file's.
      const versions = html.match(/<[^>]*\sdata-cycle-(?:item|name)(?=[\s=>])[^>]*>/g) ?? [];
      const places = versions.filter((tag) => /\sdata-on(?=[\s=>])/.test(tag)).length;
      expect(places, page).toBeGreaterThanOrEqual(2 * count(html, 'data-cycle'));
      expect(versions.length % places, page).toBe(0);
      expect(html.match(/<\w+ class="(?:[^"]*\s)?win-turns(?:\s[^"]*)?"[^>]*>\s*<\w+\b[^>]*\sdata-cycle-(?:item|name)(?=[\s=>])/g), page).toHaveLength(places);
    }
  });
});
