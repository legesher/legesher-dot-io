// A stand-in for the few DOM nodes the typing scripts touch
// (public/scripts/product-demos.js and public/scripts/terminal-replay.js), so
// their tests can run the scripts without a browser: an element or a text
// node that holds text or children, and the typed span of a command set out
// as the templates set it out.
import { commandPieces } from './products/command-pieces';

export class StandInNode {
  className = '';
  private text: string;
  private kids: StandInNode[] = [];
  private parent?: StandInNode;

  /** 1 is an element and 3 a text node, as in a browser. */
  constructor(
    readonly nodeType: 1 | 3 = 1,
    text = '',
  ) {
    this.text = text;
  }

  get childNodes(): StandInNode[] {
    return [...this.kids];
  }

  get textContent(): string {
    return this.kids.length ? this.kids.map((kid) => kid.textContent).join('') : this.text;
  }

  set textContent(value: string) {
    this.kids = [];
    this.text = value;
  }

  get previousSibling(): StandInNode | null {
    const siblings = this.parent?.kids ?? [];
    return siblings[siblings.indexOf(this) - 1] ?? null;
  }

  /** The classes as a browser's classList gives them, kept in className. */
  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    return {
      add: (...added: string[]) => void (this.className = [...new Set([...names(), ...added])].join(' ')),
      remove: (...removed: string[]) => void (this.className = names().filter((name) => !removed.includes(name)).join(' ')),
      contains: (name: string) => names().includes(name),
    };
  }

  /** A node has one parent: appending it somewhere else takes it from where it was. */
  appendChild(child: StandInNode): StandInNode {
    if (child.parent) child.parent.kids = child.parent.kids.filter((kid) => kid !== child);
    child.parent = this;
    this.text = '';
    this.kids.push(child);
    return child;
  }

  replaceChild(next: StandInNode, old: StandInNode): StandInNode {
    const at = this.kids.indexOf(old);
    if (at < 0) throw new Error('replaceChild: not a child of this node');
    next.parent = this;
    this.kids[at] = next;
    return old;
  }

  /** A copy without its children: all the scripts ask for. */
  cloneNode(): StandInNode {
    const copy = new StandInNode(this.nodeType, this.nodeType === 3 ? this.text : '');
    copy.className = this.className;
    return copy;
  }

  /** Every node under this one, in page order. */
  descendants(): StandInNode[] {
    return this.kids.flatMap((kid) => [kid, ...kid.descendants()]);
  }

  /** The text a reader sees: everything but what sits in an element with one of these classes. */
  textOutside(...classNames: string[]): string {
    if (classNames.some((name) => this.classList.contains(name))) return '';
    return this.kids.length ? this.kids.map((kid) => kid.textOutside(...classNames)).join('') : this.text;
  }

  /** The text that comes before `target` in page order, outside those classes; undefined when `target` is not under this node. */
  textBefore(target: StandInNode, ...classNames: string[]): string | undefined {
    let text = '';
    for (const kid of this.kids) {
      if (kid === target) return text;
      const inside = kid.textBefore(target, ...classNames);
      if (inside !== undefined) return text + inside;
      text += kid.textOutside(...classNames);
    }
    return undefined;
  }
}

/** The typed span of a command as Products.astro and TerminalReplay.astro write it: each argument in a .win-arg element, the spaces between as text. */
export function typedSpan(command: string): StandInNode {
  const typed = new StandInNode();
  for (const piece of commandPieces(command)) {
    const node = new StandInNode(piece.whole ? 1 : 3, piece.text);
    if (piece.whole) node.className = 'win-arg';
    typed.appendChild(node);
  }
  return typed;
}

/** The arguments a typed span holds, each with all of its text, typed or still to come: what stays on one line. A caret inside one is not its text. */
export function wholePieces(typed: StandInNode): string[] {
  return typed.childNodes.filter((node) => node.className === 'win-arg').map((node) => node.textOutside('replay-caret'));
}
