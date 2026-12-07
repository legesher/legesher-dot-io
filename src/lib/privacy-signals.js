// Do Not Track and Global Privacy Control for Vercel's analytics.
//
// The Cookie Policy says that when your browser sends either signal, our
// analytics records nothing. The PostHog loader (public/scripts/analytics.js)
// keeps that for PostHog. Vercel Web Analytics and Speed Insights check neither
// signal, so this gives each of them a beforeSend that drops every event while
// a signal is present. Their Astro components read window.webAnalyticsBeforeSend
// and window.speedInsightsBeforeSend when they start.
//
// Layout.astro calls this from a <script> that Astro builds into the page
// itself, before both components, so there is no separate request that could
// fail and leave the hooks unset. src/lib/privacy-signals.test.ts runs this
// against each signal; src/lib/built-analytics-once.test.ts checks every built
// page sets the hooks from its own text, inside the Content Security Policy.

/**
 * Sets the two Vercel `beforeSend` hooks on `win`.
 * @param {Window} win
 */
export function setPrivacySignalHooks(win) {
  const nav = win.navigator || {};
  const optedOut =
    nav.globalPrivacyControl === true ||
    nav.doNotTrack === '1' ||
    nav.doNotTrack === 'yes' ||
    nav.msDoNotTrack === '1' ||
    win.doNotTrack === '1';

  const beforeSend = (event) => (optedOut ? null : event);

  win.webAnalyticsBeforeSend = beforeSend;
  win.speedInsightsBeforeSend = beforeSend;
}
