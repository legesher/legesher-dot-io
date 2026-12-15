// How a product page's terminal draws the output lines a recording marks
// (SessionStep.tone): a guard finding is highlighted, an error is red. The CLI
// prints no colour. TerminalReplay.astro draws with these classes and
// products.test.ts holds the built page to them.
export const TONE_CLASSES = {
  finding: '-mx-1 rounded-sm bg-wash-yellow px-1 text-ink-emphasis',
  error: 'text-status-danger',
} as const;
