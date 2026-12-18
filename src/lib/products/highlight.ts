// Syntax highlighting for a product page's example file.
//
// A version of the file in another language is lined up, token by token, with
// the English version of the same file, and each token takes the role its
// English counterpart has. So a word coloured as a keyword is the word the CLI
// wrote for `def` or `return`, and nothing is typed per language. Lining up
// fails loudly: a version whose tokens do not match the English ones throws,
// and the build and the tests stop on it.
//
// The roles and colours are the pricing page's code editor's
// (src/lib/plan-steps-file.mjs and PlanSteps.astro): keywords; built-ins and
// called functions; a parameter where it is defined; numbers; strings;
// operators. Everything else is plain.

export type SyntaxRole = 'keyword' | 'fn' | 'param' | 'number' | 'string' | 'op' | 'plain';

/** Tailwind finds classes by reading this file, so each is written out whole. */
export const SYNTAX_CLASSES = {
  keyword: 'text-syntax-keyword',
  fn: 'text-syntax-fn',
  param: 'text-syntax-param',
  number: 'text-syntax-brace',
  string: 'text-syntax-string',
  op: 'text-syntax-op',
} as const satisfies Record<Exclude<SyntaxRole, 'plain'>, string>;

export interface HighlightedPart {
  text: string;
  role: SyntaxRole;
}

// Python 3.12's keyword.kwlist.
const KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif',
  'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or',
  'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

// Built-ins an example file is likely to use. One not listed here is still
// coloured where it is called, as any called function is.
const BUILTINS = new Set([
  'abs', 'all', 'any', 'bool', 'dict', 'enumerate', 'filter', 'float', 'input', 'int', 'isinstance', 'len', 'list',
  'map', 'max', 'min', 'open', 'print', 'range', 'reversed', 'round', 'set', 'sorted', 'str', 'sum', 'tuple', 'type',
  'zip',
]);

const OPERATOR = /^[-+*/%=<>!&|^~@]$/;

// Commas a language writes in code that the CLI reads as a comma: the ASCII
// comma, the Arabic comma, and the fullwidth and ideographic commas.
const COMMAS = new Set([',', '،', '，', '、']);

type Kind = 'string' | 'word' | 'number' | 'space' | 'other';
interface Token {
  text: string;
  kind: Kind;
}

// In order: a string literal; a word, by Python's own rule for a name (a
// character that may start an identifier or an underscore, then characters
// that may continue one, so a Catalan middle dot stays inside its word); a
// run of decimal digits in any script; white space; any other character, one
// at a time.
const TOKEN = /("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|([\p{XID_Start}_][\p{XID_Continue}]*)|(\p{Nd}+)|(\s+)|([\s\S])/gu;
const KINDS: Kind[] = ['string', 'word', 'number', 'space', 'other'];

export function tokenize(text: string): Token[] {
  return [...text.matchAll(TOKEN)].map((match) => {
    const group = match.slice(1).findIndex((value) => value !== undefined);
    return { text: match[0], kind: KINDS[group] };
  });
}

/** The role of each token of an English Python file. */
function rolesOf(tokens: Token[]): SyntaxRole[] {
  const nextText = (index: number) => tokens.slice(index + 1).find((token) => token.kind !== 'space')?.text;
  let afterDef = false; // between `def` and the `(` that opens its parameters
  let inParameters = false; // between that `(` and its `)`
  return tokens.map((token, index): SyntaxRole => {
    switch (token.kind) {
      case 'string':
        return 'string';
      case 'number':
        return 'number';
      case 'space':
        return 'plain';
      case 'other':
        if (afterDef && token.text === '(') {
          afterDef = false;
          inParameters = true;
        } else if (inParameters && token.text === ')') {
          inParameters = false;
        }
        return OPERATOR.test(token.text) ? 'op' : 'plain';
      case 'word':
        if (KEYWORDS.has(token.text)) {
          if (token.text === 'def') afterDef = true;
          return 'keyword';
        }
        if (inParameters) return 'param';
        if (BUILTINS.has(token.text) || nextText(index) === '(') return 'fn';
        return 'plain';
    }
  });
}

/**
 * The file split into coloured parts, each part taking the role of the same
 * token in the English version `english`. Throws when the two do not line up.
 */
export function highlightLike(text: string, english: string): HighlightedPart[] {
  const ours = tokenize(text);
  const theirs = tokenize(english);
  const roles = rolesOf(theirs);
  if (ours.length !== theirs.length) {
    throw new Error(`The file has ${ours.length} tokens and its English version ${theirs.length}, so they cannot be lined up.`);
  }
  return ours.map((token, index) => {
    const counterpart = theirs[index];
    const lined =
      token.kind === counterpart.kind &&
      (token.kind === 'word' ||
        token.kind === 'string' ||
        token.kind === 'number' ||
        token.text === counterpart.text ||
        (COMMAS.has(token.text) && COMMAS.has(counterpart.text)));
    if (!lined) {
      throw new Error(`Token ${index + 1} ("${token.text}") does not line up with "${counterpart.text}" in the English version.`);
    }
    return { text: token.text, role: roles[index] };
  });
}

// In order: a string; a brace or bracket; anything else up to the next one.
const JSON_TOKEN = /("(?:[^"\\\n]|\\.)*")|([{}[\]])|([^"{}[\]]+)/g;

/**
 * A JSON file split into coloured parts, for a config file: a name before a
 * colon takes the colour a called function has in code, any other string the
 * string colour, and braces and brackets the number colour. Joined, the parts
 * are the file unchanged.
 */
export function highlightJson(text: string): HighlightedPart[] {
  const tokens = [...text.matchAll(JSON_TOKEN)];
  return tokens.map((match, index): HighlightedPart => {
    if (match[1]) return { text: match[0], role: /^\s*:/.test(tokens[index + 1]?.[0] ?? '') ? 'fn' : 'string' };
    return { text: match[0], role: match[2] ? 'number' : 'plain' };
  });
}

/** Coloured parts as lines: a part that holds a line break is cut at it. */
export function linesOf(parts: HighlightedPart[]): HighlightedPart[][] {
  const lines: HighlightedPart[][] = [[]];
  for (const part of parts) {
    part.text.split('\n').forEach((text, index) => {
      if (index > 0) lines.push([]);
      if (text) lines.at(-1)!.push({ text, role: part.role });
    });
  }
  return lines;
}
