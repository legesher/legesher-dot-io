// How a product page's request window sets out one recorded request and its
// reply (src/components/product/RequestWindow.astro): each field by name, a
// field that holds code as code, a list of rows as a table. Nothing is added
// to what was recorded, and a field the drawing names that the recording lacks
// stops the build. The card on /features sets out its hand-written exchange
// (api-card.ts) the same way: nothing is added to what that file holds.
import { PACK_LANGUAGES } from '../pricing';
import { highlightLike, type HighlightedPart } from './highlight';
import type { CodeField, Exchange, Json, RequestDrawing } from './types';

type Direction = 'ltr' | 'rtl';

/** A field whose value is one word, number or yes-or-no: shown as JSON writes it. */
export interface ValueField {
  kind: 'value';
  name: string;
  text: string;
  type: 'string' | 'number' | 'boolean' | 'null' | 'list';
}

/** A field that holds code: its lines, coloured, in its language and direction. */
export interface CodeFieldView {
  kind: 'code';
  name: string;
  lang: string;
  dir: Direction;
  lines: HighlightedPart[][];
  /** The index of the line a reply points at. */
  marked?: number;
}

/** A field that holds a list of rows with the same names: a table. */
export interface RowsField {
  kind: 'rows';
  name: string;
  columns: { name: string; lang?: string; dir?: Direction }[];
  rows: string[][];
}

export type FieldView = ValueField | CodeFieldView | RowsField;

export interface RequestView {
  request: FieldView[];
  response: FieldView[];
  /** How many of the reply's fields the window does not show. */
  left: number;
}

const directionOf = (lang: string): Direction => PACK_LANGUAGES.find((language) => language.code === lang)?.dir ?? 'ltr';

/** Coloured parts as lines: a part that holds a line break is cut at it. A last line break ends the file and starts no line. */
function linesOf(parts: HighlightedPart[]): HighlightedPart[][] {
  const lines: HighlightedPart[][] = [[]];
  for (const part of parts) {
    part.text.split('\n').forEach((text, index) => {
      if (index > 0) lines.push([]);
      if (text) lines.at(-1)!.push({ text, role: part.role });
    });
  }
  if (lines.length > 1 && lines.at(-1)!.length === 0) lines.pop();
  return lines;
}

const isObject = (value: Json): value is { [name: string]: Json } => typeof value === 'object' && value !== null && !Array.isArray(value);
const isScalar = (value: Json) => value === null || typeof value !== 'object';

// A list of rows: one or more objects that all have the same names, each
// holding one word, number or yes-or-no.
const isRows = (value: Json): value is { [name: string]: Json }[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((row) => isObject(row) && Object.values(row).every(isScalar) && Object.keys(row).join() === Object.keys(value[0] as object).join());

const shown = (value: Json) => (typeof value === 'string' ? value : JSON.stringify(value));

function fieldsOf(name: string, value: Json, code: Record<string, CodeField>, columnLangs: Record<string, Record<string, string>>): FieldView[] {
  const drawn = code[name];
  if (drawn) {
    if (typeof value !== 'string') throw new Error(`The field "${name}" is drawn as code, and the recording holds no text there.`);
    const lines = linesOf(highlightLike(value, drawn.like));
    if (drawn.marked !== undefined && !lines[drawn.marked - 1]) throw new Error(`The field "${name}" has no line ${drawn.marked} to mark.`);
    return [{ kind: 'code', name, lang: drawn.lang, dir: directionOf(drawn.lang), lines, marked: drawn.marked === undefined ? undefined : drawn.marked - 1 }];
  }
  if (isRows(value)) {
    const langs = columnLangs[name] ?? {};
    const columns = Object.keys(value[0]).map((column) => (langs[column] ? { name: column, lang: langs[column], dir: directionOf(langs[column]) } : { name: column }));
    return [{ kind: 'rows', name, columns, rows: value.map((row) => Object.values(row).map(shown)) }];
  }
  // A group of fields is set out as its own fields, each named with its group's name.
  // A group or a list with nothing in it is shown as JSON writes it.
  if (isObject(value) && Object.keys(value).length > 0) return Object.entries(value).flatMap(([child, inner]) => fieldsOf(`${name}.${child}`, inner, code, columnLangs));
  if (typeof value === 'object' && value !== null) return [{ kind: 'value', name, text: JSON.stringify(value), type: 'list' }];
  const type = value === null ? 'null' : (typeof value as 'string' | 'number' | 'boolean');
  return [{ kind: 'value', name, text: JSON.stringify(value), type }];
}

/** One recorded request and its reply, set out as the drawing says. */
export function requestView(exchange: Exchange, drawing: RequestDrawing): RequestView {
  const reply = exchange.response.body;
  for (const name of Object.keys(drawing.requestCode)) {
    if (!(name in exchange.request.body)) throw new Error(`The request has no field "${name}" to draw as code.`);
  }
  for (const name of drawing.show) {
    if (!(name in reply)) throw new Error(`The reply has no field "${name}" to show.`);
  }
  for (const name of [...Object.keys(drawing.responseCode ?? {}), ...Object.keys(drawing.columnLangs ?? {})]) {
    if (!drawing.show.includes(name)) throw new Error(`The reply field "${name}" has a drawing and is not shown.`);
  }
  return {
    request: Object.entries(exchange.request.body).flatMap(([name, value]) => fieldsOf(name, value, drawing.requestCode, {})),
    response: drawing.show.flatMap((name) => fieldsOf(name, reply[name], drawing.responseCode ?? {}, drawing.columnLangs ?? {})),
    left: Object.keys(reply).filter((name) => !drawing.show.includes(name)).length,
  };
}

/** The text of a code field, as the window's lines hold it. */
export const codeText = (field: CodeFieldView) => field.lines.map((line) => line.map((part) => part.text).join('')).join('\n');
