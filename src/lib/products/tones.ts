// How a product page's terminal draws the output lines a recording marks
// (SessionStep.tone): a guard finding is highlighted, an error is red. The CLI
// prints no colour. TerminalReplay.astro draws with these classes and
// products.test.ts holds the built page to them.
export const TONE_CLASSES = {
  finding: '-mx-2 rounded-sm bg-win-find px-2 text-win-find-ink',
  error: 'text-win-error',
} as const;
