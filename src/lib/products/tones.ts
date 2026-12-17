// How a product page's terminal draws the output lines a recording marks
// (SessionStep.tone): a guard finding is highlighted, an error is red. The CLI
// prints no colour. TerminalReplay.astro draws with these classes and
// products.test.ts holds the built page to them.
export const TONE_CLASSES = {
  finding: '-mx-1 rounded-sm bg-wash-yellow px-1 text-ink-emphasis',
  error: 'text-status-danger',
} as const;

// How a window draws the lines of an exchange with a server (ScreenLine.kind
// in screen.ts): a field's name and a tool's description are quiet, a line of
// code and a tool's name stand out.
export const LINE_CLASSES = {
  key: 'text-ink-subtle',
  code: 'text-ink-emphasis',
  name: 'font-medium text-ink-emphasis',
  note: 'text-ink-subtle',
} as const;

// How far in from the window's edge a line of an exchange sits
// (ScreenLine.indent). Padding, not spaces, so a line that wraps stays in.
export const INDENT_CLASSES = { 1: 'pl-[2ch]', 2: 'pl-[4ch]' } as const;
