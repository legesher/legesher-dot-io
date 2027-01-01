// The browser signals the Cookie Policy promises to honour, each as a stand-in
// navigator (and window), for the tests that run the code setting the Vercel
// beforeSend hooks: privacy-signals.test.ts runs src/lib/privacy-signals.js,
// and built-analytics-once.test.ts runs what each built page carries. One list,
// so the two cannot check different spellings.

export interface SignalCase {
  signal: string;
  navigator: Record<string, unknown>;
  window?: Record<string, unknown>;
}

export const OPT_OUT_SIGNALS: readonly SignalCase[] = [
  { signal: 'Global Privacy Control', navigator: { globalPrivacyControl: true } },
  { signal: 'Do Not Track', navigator: { doNotTrack: '1' } },
  { signal: 'Do Not Track (older spelling)', navigator: { doNotTrack: 'yes' } },
  { signal: 'Do Not Track (msDoNotTrack)', navigator: { msDoNotTrack: '1' } },
  { signal: 'Do Not Track (window.doNotTrack)', navigator: {}, window: { doNotTrack: '1' } },
];

/** A browser that states it does not object: it must still be counted. */
export const NO_SIGNAL: SignalCase = {
  signal: 'no signal',
  navigator: { doNotTrack: '0', globalPrivacyControl: false },
};

export const HOOKS = ['webAnalyticsBeforeSend', 'speedInsightsBeforeSend'] as const;

export type Hook = (event: unknown) => unknown;

/** Gives `run` a stand-in window for `signal`, then returns the two hooks as it left them. */
export function hooksAfter(run: (win: Record<string, unknown>) => void, signal: SignalCase) {
  const win: Record<string, unknown> = { navigator: { ...signal.navigator }, ...signal.window };
  run(win);
  return HOOKS.map((name) => [name, win[name] as Hook] as const);
}
