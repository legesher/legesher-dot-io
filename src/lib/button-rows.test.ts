// A row of button links on a built page. Each button keeps its label on one
// line (whitespace-nowrap), so a row of two or more is wider than a 320px
// phone unless it can wrap or stack: a flex row that does neither runs past
// the screen's edge and the page scrolls sideways (the home page's Join our
// Newsletter and View on GitHub row did, from 320 to 377px).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripTags } from './html-text';

const root = join(import.meta.dirname, '..', '..');
const output = join(root, '.vercel', 'output', 'static');
function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}
const pages = existsSync(output) ? htmlFiles(output).map((path) => relative(output, path)) : [];
const built = pages.length > 0 || process.env.CI ? describe : describe.skip;

// A one-line button link: an <a> whose classes keep its label on one line.
const BUTTON = String.raw`<a\b[^>]*\bclass="[^"]*\bwhitespace-nowrap\b[^"]*"[^>]*>[\s\S]*?<\/a>`;
// A <div> whose only children are two or more such buttons.
const ROW = new RegExp(String.raw`<div\b[^>]*\bclass="([^"]*)"[^>]*>\s*(?:${BUTTON}\s*){2,}<\/div>`, 'g');

const label = (row: string) =>
  [...row.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => stripTags(m[1]).replace(/\s+/g, ' ').trim()).join(' + ');

built('rows of button links on the built pages (needs npm run build)', () => {
  const rows = pages.flatMap((file) =>
    [...readFileSync(join(output, file), 'utf-8').matchAll(ROW)].map((m) => ({ file, classes: m[1].split(/\s+/), buttons: label(m[0]) })),
  );

  it('finds the rows, so the check below is not vacuous', () => {
    expect(rows.map((r) => r.file)).toContain('index.html');
  });

  // Unprefixed flex-wrap or flex-col: the row wraps or stacks on the
  // narrowest screen (a breakpoint may set it back to a single row).
  it.each(rows)('$file: the $buttons row can wrap or stack on a phone', ({ classes }) => {
    expect(classes.includes('flex-wrap') || classes.includes('flex-col'), `classes: ${classes.join(' ')}`).toBe(true);
  });
});
