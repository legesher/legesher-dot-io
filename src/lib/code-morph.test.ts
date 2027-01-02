import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// public/scripts/code-morph.js, run against a stand-in window with a clock the test moves by hand: the order its
// versions play in, everything that makes it hold still, and how one version turns into the next. The home page's
// editor, the same editor in the hero of Legesher for Education, the window of every language with a pack further down
// that page, whose buttons pick a language, and the picture that closes /features and /products/cli all run on it.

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
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  closest(selector: string) { return selector === '[data-cycle-pick]' && this.attributes.has('data-cycle-pick') ? this : null; }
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
    them in place from the start, beside the language's name. With picks it has an id, and the page a button for each
    version, and one more that belongs to another window. With late it is further down the page than the script, so
    it is not there when the script runs: read() is the page having been read to its end. With early it carries
    data-cycle-early, as the hero of Legesher for Education does and no other window. */
const unloaded = ({ reduce = false, once = true, wait = true, animates = true, readyState = 'loading', ownFiles = false, picks = false, late = false, early = false } = {}) => {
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
  const button = (controls: string, index: number) => {
    const one = new Element();
    one.setAttribute('data-cycle-pick', '');
    one.setAttribute('aria-controls', controls);
    one.setAttribute('data-index', String(index));
    one.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
    return one;
  };
  const buttons = picks ? FILES.map((_, index) => button('window', index)) : [];
  const stray = button('another-window', 1);
  let ended = 0;
  const cycle = {
    id: picks ? 'window' : '',
    hasAttribute: (name: string) => early && name === 'data-cycle-early',
    getAnimations: ({ subtree }: { subtree: boolean }) => (subtree ? [{ cancel: () => { ended += 1; } }] : []),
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
  let there = !late;
  const heard: Record<string, ((event: { target: Element }) => void)[]> = {};
  const document = {
    readyState, hidden: false, fonts: { status: 'loaded' },
    querySelectorAll: (selector: string) => (selector === '[data-cycle]' ? (there ? [cycle] : []) : selector === '[data-cycle-pick]' ? [...buttons, stray] : []),
    addEventListener: (type: string, fn: (event: { target: Element }) => void) => void (heard[type] ??= []).push(fn),
  };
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
  const click = (target: Element) => (heard.click ?? []).forEach((fn) => fn({ target }));
  return {
    load: () => loaded.forEach((fn) => fn()),
    waitsForLoad: () => loaded.length > 0,
    /** The page has been read to its end. */
    read: () => { there = true; (heard.DOMContentLoaded ?? []).forEach((fn) => fn({ target: toggle })); },
    /** A press on the button of a version, on the other window's button, or on something that is no such button. */
    pick: (index: number) => click(buttons[index]!),
    pickElsewhere: () => { click(stray); click(toggle); },
    buttons,
    pressed: () => buttons.map((one) => one.attributes.get('aria-pressed')).join(' '),
    ended: () => ended,
    /** How many times the script listens to the page for a kind of event. */
    hears: (type: string) => (heard[type] ?? []).length,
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

  it('brings the next version in as soon as it runs only for a window that asks with data-cycle-early', () => {
    // No other window asks: the next version waits for the page to load, and so does the first change.
    const plain = unloaded();
    expect(plain.waitsForLoad()).toBe(true);
    expect(plain.files.map((one) => one.hidden)).toEqual([false, true, true, true]);
    expect(plain.step(3)).toBe('en');
    // The window that asks does not wait for the page. Its first change still waits for the fonts on their way.
    const { step, load, waitsForLoad, files, document } = unloaded({ early: true });
    expect(waitsForLoad()).toBe(false);
    expect(files.map((one) => one.hidden)).toEqual([false, false, true, true]);
    document.fonts.status = 'loading';
    expect(step(3)).toBe('en');
    document.fonts.status = 'loaded';
    expect(step()).toBe('es');
    expect(files.map((one) => one.hidden)).toEqual([false, false, false, true]);
    // The page having loaded changes nothing.
    load();
    expect(files.map((one) => one.hidden)).toEqual([false, false, false, true]);
  });

  it('starts a window that is further down the page than the script once the page has been read, and starts none twice', () => {
    const below = unloaded({ late: true });
    expect(below.clock).toEqual([]);
    expect(below.toggle.hasAttribute('data-ready')).toBe(false);
    below.read();
    expect(below.clock.map(({ ms }) => ms)).toEqual([2800]);
    expect(below.toggle.hasAttribute('data-ready')).toBe(true);
    below.load();
    expect(below.step()).toBe('es');
    below.read();
    expect(below.clock).toHaveLength(1);
    // A window above the script has started already when the page has been read.
    const above = unloaded();
    above.read();
    expect(above.clock).toHaveLength(1);
    expect(above.toggle.clicks).toHaveLength(1);
    // A page that has been read before the script runs has nothing more to wait for.
    const ready = unloaded({ readyState: 'interactive', late: true });
    ready.read();
    expect(ready.clock).toEqual([]);
  });

  it('stays on the first version, without a button, where the browser cannot animate', () => {
    const { shown, toggle, clock, files } = open({ animates: false });
    expect(shown()).toBe('en');
    expect(clock).toEqual([]);
    expect(toggle.hasAttribute('data-ready')).toBe(false);
    expect(files.map((one) => one.hidden)).toEqual([false, true, true, true]);
  });
});

describe('code-morph.js: a button that picks a version', () => {
  it('turns the window into that version, holds it there, and play goes on from it', () => {
    const { pick, pressed, shown, step, press, toggle, files, names, ended } = open({ once: false, picks: true });
    expect(pressed()).toBe('true false false false');
    // Hindi is two steps on, and not in the page's fonts yet.
    expect(files[2]!.hidden).toBe(true);
    pick(2);
    expect(shown()).toBe('hi');
    expect(pressed()).toBe('false false true false');
    expect(toggle.attributes.get('aria-pressed')).toBe('true');
    // The same change as from one step to the next: each word into its own word, and the name in the title bar.
    expect([files[0]!, files[2]!].map((file) => did(file.code!.children[0]!.children[0]!))).toEqual([['fades out'], ['fades in']]);
    expect([names[0]!, names[2]!].map(did)).toEqual([['fades out'], ['fades in']]);
    // A change that was on its way ends there.
    expect(ended()).toBe(1);
    // The version after it is brought in, a step ahead as ever.
    expect(files[3]!.hidden).toBe(false);
    expect(step(3)).toBe('hi');
    press();
    expect(toggle.attributes.get('aria-pressed')).toBe('false');
    expect(step()).toBe('ar');
    expect(pressed()).toBe('false false false true');
  });

  it('marks the button of the version on show as the window plays', () => {
    const { step, pressed } = open({ once: false, picks: true });
    expect(step()).toBe('es');
    expect(pressed()).toBe('false true false false');
    expect(step(3)).toBe('en');
    expect(pressed()).toBe('true false false false');
  });

  it('only pauses on the button of the version on show', () => {
    const { pick, shown, moved, toggle, pressed, ended } = open({ once: false, picks: true });
    pick(0);
    expect(shown()).toBe('en');
    expect(moved()).toBe(0);
    expect(ended()).toBe(0);
    expect(toggle.attributes.get('aria-pressed')).toBe('true');
    expect(pressed()).toBe('true false false false');
  });

  it('shows the picked version at once, with nothing moving, for a visitor who asks for reduced motion', () => {
    const { pick, shown, moved, pressed, step, files } = open({ reduce: true, once: false, picks: true });
    expect(shown()).toBe('en');
    pick(3);
    expect(shown()).toBe('ar');
    expect(files[3]!.hidden).toBe(false);
    expect(moved()).toBe(0);
    expect(pressed()).toBe('false false false true');
    expect(step(3)).toBe('ar');
  });

  it('leaves the window alone for another window\u2019s button, a press elsewhere, and a place it does not have', () => {
    const { pickElsewhere, pick, buttons, shown, moved, toggle, pressed, step } = open({ once: false, picks: true });
    pickElsewhere();
    buttons[1]!.setAttribute('data-index', '4');
    pick(1);
    buttons[2]!.setAttribute('data-index', 'hi');
    pick(2);
    expect(shown()).toBe('en');
    expect(moved()).toBe(0);
    expect(toggle.attributes.has('aria-pressed')).toBe(false);
    expect(pressed()).toBe('true false false false');
    expect(step()).toBe('es');
  });

  it('listens for a button only where the window has an id for one to name', () => {
    expect(open({ once: false, picks: true }).hears('click')).toBe(1);
    const plain = open({ once: false });
    expect(plain.hears('click')).toBe(0);
    expect(plain.step()).toBe('es');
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

  it('use what the script has for Legesher for Education on that page alone: the early start, a button that picks a version, a window below the script', () => {
    // Each of the three changes what the script does for a window. A page without them gets the script's first
    // behaviour: the next version comes in when the page has loaded, nothing on the page picks a version, and every
    // window is there when the script runs.
    const uses = ({ html }: { html: string }) => {
      const script = html.search(/<script\b[^>]*\ssrc="\/scripts\/code-morph\.js"/);
      return { early: count(html, 'data-cycle-early'), picks: count(html, 'data-cycle-pick'), named: (html.match(/<[^>]*\sdata-cycle(?=[\s=>])[^>]*>/g) ?? []).filter((tag) => /\sid=/.test(tag)).length, below: count(html.slice(script), 'data-cycle') };
    };
    const education = pages.filter(({ page }) => page === 'for/education/index.html');
    expect(education).toHaveLength(1);
    const there = uses(education[0]!);
    expect({ early: there.early, named: there.named, below: there.below }).toEqual({ early: 1, named: 1, below: 1 });
    expect(there.picks).toBeGreaterThan(1);
    const others = pages.filter(({ page }) => page !== 'for/education/index.html');
    expect(others.length).toBeGreaterThan(0);
    for (const other of others) expect(uses(other), other.page).toEqual({ early: 0, picks: 0, named: 0, below: 0 });
  });
});
