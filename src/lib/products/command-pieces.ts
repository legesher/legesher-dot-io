// How a window sets out a command line so it wraps only between whole
// arguments. A terminal window is narrow on a phone and in the home page's
// row of three cards, and a browser left to itself breaks a line after a
// hyphen or at any space: `--` then `to es`, or `--to ` then `es`. Each
// argument is drawn as one piece that stays on a line (.win-arg in
// globals.css), a flag keeps the value after it, and a line breaks only at
// the spaces between pieces.
//
// The pieces joined are the command, character for character, so what a
// visitor selects and copies is the command as it was recorded.

/** One piece of a command line: an argument that stays whole, or the space between two. */
export interface CommandPiece {
  text: string;
  /** Whether the piece stays on one line. */
  whole: boolean;
}

// A word is a run of anything but spaces; a quoted stretch, spaces included, belongs to its word.
const WORD = /(?:"[^"]*"|'[^']*'|[^\s"']|["'])+|\s+/g;
// `-m`, `--lang`: a flag that can take the word after it. `--to=es` already holds its value.
const FLAG = /^--?[A-Za-z][\w-]*$/;
// A word that is not a value: another flag, or what joins two commands.
const NOT_A_VALUE = /^(?:-|&&|\|\||[|;<>&])/;

/** The pieces of a command: its arguments, a flag together with its value, and the spaces between them. */
export function commandPieces(command: string): CommandPiece[] {
  const parts = command.match(WORD) ?? [];
  const pieces: CommandPiece[] = [];
  for (let at = 0; at < parts.length; at += 1) {
    const part = parts[at]!;
    if (/^\s/.test(part)) {
      pieces.push({ text: part, whole: false });
      continue;
    }
    const gap = parts[at + 1];
    const value = parts[at + 2];
    if (FLAG.test(part) && gap === ' ' && value !== undefined && !NOT_A_VALUE.test(value)) {
      pieces.push({ text: part + gap + value, whole: true });
      at += 2;
      continue;
    }
    pieces.push({ text: part, whole: true });
  }
  return pieces;
}
