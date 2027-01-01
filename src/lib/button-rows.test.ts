// A row of button links on a built page. Each button keeps its label on one
// line (whitespace-nowrap), so a row of two or more is wider than a 320px
// phone unless it can wrap or stack: a flex row that does neither runs past
// the screen's edge and the page scrolls sideways (a home page row of Join our
// Newsletter and View on GitHub, since removed, did from 320 to 377px).
//
// What this checks is narrow: a <div> whose only children are two or more
// <a> links carrying whitespace-nowrap must carry an unprefixed flex-wrap or
// flex-col. It does not prove a row fits (one very long label still can't),
// and it does not see buttons wrapped in another element, <button>s, or rows
// built from <ul>/<li>. A browser sweep at 320 to 767px is the evidence that
// a page does not scroll sideways.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripHtmlComments, stripTags } from './html-text';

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
// Its contents may not open or close another <a> or <div>, so a match ends at
// its own </a> and never runs on into later markup.
const BUTTON = String.raw`<a\b[^>]*\bclass="[^"]*\bwhitespace-nowrap\b[^"]*"[^>]*>(?:(?!<\/?(?:a|div)\b)[\s\S])*?<\/a>`;
// A <div> whose only children are two or more such buttons.
const ROW = new RegExp(String.raw`<div\b[^>]*\bclass="([^"]*)"[^>]*>\s*(?:${BUTTON}\s*){2,}<\/div>`, 'g');

const label = (row: string) =>
  [...row.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => stripTags(m[1]).replace(/\s+/g, ' ').trim()).join(' + ');

built('rows of button links on the built pages (needs npm run build)', () => {
  // Comments removed first: Astro ships them, and one inside a row would
  // otherwise hide the row from the pattern.
  const rows = pages.flatMap((file) =>
    [...stripHtmlComments(readFileSync(join(output, file), 'utf-8')).matchAll(ROW)].map((m) => ({
      file,
      classes: m[1].split(/\s+/),
      buttons: label(m[0]),
    })),
  );

  // A row the guard must find (the home page hero's, which it was written
  // for, now has one button). If the pattern stops seeing it (a wrapper
  // around each button, a change of element), this fails instead of the row
  // quietly dropping out of the check below.
  // The API page's closing card holds it: the CLI page, which held the row
  // this looked for before, now closes with the section that closes /features.
  it("finds the API page's Start Building and Read the API guide row, so the check below is not vacuous", () => {
    const found = rows.filter((r) => r.file === join('products', 'api', 'index.html')).map((r) => r.buttons);
    expect(found.some((buttons) => buttons === 'Start Building in Your Language + Read the API guide'), `rows found on products/api/index.html: ${found.join(' | ') || 'none'}`).toBe(true);
  });

  // Unprefixed flex-wrap or flex-col: the row wraps or stacks on the
  // narrowest screen (a breakpoint may set it back to a single row).
  it.each(rows)('$file: the $buttons row can wrap or stack on a phone', ({ classes }) => {
    expect(classes.includes('flex-wrap') || classes.includes('flex-col'), `classes: ${classes.join(' ')}`).toBe(true);
  });
});
