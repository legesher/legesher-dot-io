# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Legesher MCP server page.** A page at `/products/mcp` with a layout of its own: one window that
  shows a conversation with an AI assistant beside the program it writes, in Arabic, Hindi or
  Spanish, then four things building in your own language changes, each with a recorded example,
  and one closing block with the command that starts the server or the way to an account. The
  conversations are recordings (`npm run record:mcp-chats`), and every answer, program and setup is
  checked against the published server and CLI (`npm run record:mcp`);
  `src/lib/mcp-page.test.ts` holds the page to both. An install button opens the server in VS Code.
  The header's and footer's Products lists now link it.
- **Legesher Bridge API page.** A page at `/products/api`, built from the product page template: a
  request to copy, then three steps (translate a file, check it, explain it), each beside a window
  that sets out the request and the reply field by field, with the code in its own language and
  direction. Every request and reply is recorded from the API in production
  (`npm run record:api`), without a key, and `src/lib/products-requests.test.ts` holds the page to
  that recording. The page names usage in the pricing page's words and links the API guide, sign-up
  and `/pricing`. The header's and footer's Products lists now link it.
- **Features page.** A page at `/features` that shows what each plan localizes in one Python file,
  Community, Pro, then Team: the file beside the list of the plan's features, then the error the file
  prints beside the plan's error features. The visitor reads it in English, Hindi, Spanish, Arabic
  (right to left) or Amharic, and can switch any window back to English. The Language Packs' words,
  native digits and errors are recorded from the published CLI (`npm run record:features`), and
  `src/lib/features/model.test.ts` holds the page to that recording. The header's Products menu and
  the footer's Products group list it as All Features after the product pages, and `/pricing`
  links to it under the plan steps ("Explore the features in your language"). The plan steps on
  `/pricing` pass the tax rate by name on their last line. The page closes with one editor window
  that stays still while a part of the file, with its names, comment and docstring localized, turns
  from one language into the next.
- **Pricing page.** A page at `/pricing` with the Community, Pro, and Team and Enterprise plans,
  monthly and annual billing (annual saves 20%), the Founding Member offer as a badge on Pro, a
  feature table by category with a short note on each feature, and an FAQ. Every
  price, plan and promise comes from `src/lib/pricing.ts`, and `src/lib/pricing.test.ts` holds the
  page to it: the decided figures only, live features only in the Community and Pro columns, one
  name per product, and the scripts and styles inside the Content Security Policy.
- **One layout for the legal pages.** The Terms of Service, Privacy Policy, Usage Policy and Cookie
  Policy are written in Markdown (`src/content/legal`) and share one layout: the title and a
  "Download PDF" button at the top, a numbered list of sections beside the text, and the document's
  details (the effective date, type with its icon, an "All users" audience tag and language). On a phone the list folds into "On
  this page", and a table wider than the text scrolls inside its own box. Each document opens with
  its introduction and no heading above it.
- **Usage Policy.** A third legal document at `/usage-policy`, part of the Terms: what you may not do
  when you use Legesher, and how to report misuse. The footer links it beside the other two.
- **Cookie Policy.** A fourth legal document at `/cookies`: how Legesher uses cookies (necessary
  cookies for signing in to the account app, cookieless analytics, no marketing cookies), how to
  manage them, and Do Not Track and Global Privacy Control. The footer links it.
  `analytics-loader.test.ts` and `privacy-signals.test.ts` now check its sentences against the
  analytics scripts. The Privacy Policy's cookie paragraphs and its table of cookie names are
  removed.
- **Subscriptions, fees and payments in the Terms (Section 4).** Fees and billing, additional fees,
  and subscriptions: their content, automatic renewal, cancellation at least 24 hours before a
  renewal, and fees paid up front with at least 30 days' notice of an increase. Payments are
  non-refundable except as the Terms say or the law requires. `/refunds` redirects to Section 4.
  `src/lib/page-dates.test.ts` guards that
  every dated page reads its own `LAST_UPDATED` entry and that every entry is an ISO date the
  formatter renders.
- **PostHog newsletter funnel, behind a build-time key.** `public/scripts/analytics.js` is rendered
  by the layout only when the build carries `PUBLIC_POSTHOG_KEY`, and the Content Security Policy
  gains PostHog's origin only in that case. Memory-only persistence (no cookie, no client-side
  storage), no autocapture, pageviews, session recording, surveys or feature flags, Do Not Track
  respected, PostHog's own campaign and first-touch collection off. Five events: the newsletter form
  in view, the submit, the successful subscription (no visitor is ever identified), a Docs link
  click, and a corpus link click that no link carries yet. Two guards: `src/lib/analytics-csp.test.ts`
  (every built page has the loader exactly when the policy allows it) and
  `src/lib/analytics-loader.test.ts` (each Cookie Policy promise pinned to the option that keeps it). Without the key the built pages
  differ only by a `data-track` attribute on the two Docs links. `tsconfig.json` now includes the
  generated `.astro/types.d.ts`, so `astro check` can type `astro:env` imports.
- **Do Not Track and Global Privacy Control turn analytics off.** When a browser sends either
  signal, the page drops every Vercel Web Analytics and Speed Insights event, and
  `public/scripts/analytics.js` returns before loading PostHog. The Vercel hooks are set by
  `src/lib/privacy-signals.js`, which Astro builds into every page ahead of both components, so no
  failed request can leave them unset. `src/lib/privacy-signals.test.ts` runs it against each
  signal, and `src/lib/built-analytics-once.test.ts` checks every built page sets the hooks inline,
  inside the Content Security Policy, before the components start.

### Changed

- **Two page titles.** The Privacy Policy and Terms of Service titles, on the page and in the PDF,
  use a pipe.
- **Legesher for Education: the hero's editor and the languages window.** The window in the hero is
  an editor like the home page's, with the page's own program, a greeting in eight languages, each
  under its own file name: every word turns into its own word in the next language, and between a
  left-to-right and a right-to-left language each line crosses the window whole. It fills its
  column and is as tall as the program. The window of the "languages and counting" section changes
  language the same way, with a pause button in its title bar; a language's button under it still
  shows that language and holds it. Each window holds a language for 2.8 seconds (the hero held
  3.5, the languages window 2.2), and both are shorter, since the button's row under the code is
  gone. The hero's first change no longer waits for the whole page to load: it comes one hold
  after its script runs, once every font the page has started to load is there, so on a slow
  connection it waits for those fonts. The page's editor is a component of its own
  (`EducationEditor`): the home page, `/features` and `/products/cli` are as they were. Under
  reduced motion nothing moves, and a language's button shows it at once
  (`src/lib/education-example.test.ts`, `src/lib/language-pack-window.test.ts`,
  `src/lib/code-morph.test.ts`).
- **CLI terminals in Spanish, a home CLI card that translates a file, and a shared closing.** The
  first terminal on `/products/cli` prints `greet.py`, written in Spanish, then runs it with
  `legesher run greet.py --lang es`; the page's terminals show Spanish and Hindi, since a terminal
  draws every line left to right, and the file window opens in Spanish with all 56 languages in its
  menu. The home page's CLI card shows `legesher translate odd.py --to es` and the file it prints,
  from a recorded session of its own. No file is named after its language, on a page or in a
  recording; `src/lib/file-names.test.ts` holds that. A command in these windows wraps only between
  whole arguments, a flag staying with its value, and keeps its line breaks while it is typed: the
  letters still to come hold their place, unseen (`src/lib/command-pieces.test.ts`). In dark, the
  copy button beside a command on the three product pages has no edge, face or shadow at rest, a
  soft face under the pointer and the same focus ring. `/products/cli` closes with the section to
  sign up that closes `/features`, in place of its own card: the "Read the docs" button and the
  sentence that the CLI is open source, free and works without an account are no longer on the
  page. Below 375px wide the home page's product cards set their code at 11px with less padding.
- **Closing section and newsletter sign-up.** The home page's closing section is a charcoal band of
  keyboard keys, dark in both themes, with its line at the start and the button at the end, and no
  "See plans" link. The newsletter sign-up is a card at the top of the shared footer, so it is on
  every page with that footer and the home page has no newsletter section of its own; the form, its
  fields and its messages are the same. A letter sits as a small mark at the end of the word
  "Newsletter" in the card's heading; it waves every few seconds and stays still under reduced
  motion. The confirm paragraph is 11px; an error stays 14px. The messages the form
  shows while it works, on success and on failure now have a colour each, and the message is a
  polite live region, so a screen reader says each one. `--newsletter-band` is
  gone. `src/lib/footer-newsletter.test.ts` holds the built pages to one form each.
- **Dark mode has no navy.** In dark, a demo window's frame, inner lines, title bar and three text
  greys are plain greys the page already uses (`74 74 74`, `38 38 38`, `229 229 229`,
  `163 163 163`, `115 115 115`) where they were blue-tinted, and the shadow under a window is
  black. The shadow under a window, and the middle and the far corner of the wash it stands on,
  are three themed tokens, `--win-shade`, `--win-ground` and `--win-ground-end`: Light keeps the
  navy shadow and the pale cyan and coral washes, and Dark takes black, the deeper cyan step and
  the brand coral (`236 103 86`), so a window reads against its ground and the corner of the wash
  reads as coral. The assistant window takes the window edge in dark. Light is unchanged.
  `src/styles/dark-neutrals.test.ts` reads the dark tokens and fails on a blue-tinted one, a tinted
  grey, a navy shade in a template, a wash that leaves the themed tokens, or a corner that leaves
  the brand coral's hue (CORE-3455)
- **Home page hero and pricing card labels.** The hero paragraph ends "rewriting who gets to build
  the digital future." and the hero has one button, "Start Building in Your Language"; View on
  GitHub is gone from it. Its small line reads "Code in any of our 56 supported languages today!",
  with the number counted from the Language Packs. In the "Code in [language]" block the first
  sentence is bold and the link reads "See our supported languages" with an arrow. The Education
  row no longer opens its link with "Teaching?". The Community and Pro buttons on `/pricing` say
  "Get Started" again; the button that closes `/features` keeps "Start Building in Your Language".
  Under the hero's count, a row of every supported language in its own name moves sideways in
  place of four still names. It has no control: it holds still under the pointer, while the
  keyboard is on it and after a tap, and the keyboard or a finger can scroll it while it is held.
  It does not move under reduced motion, where it is a row to scroll by hand.
  A screen reader gets the names once, as a list. The count and the row sit straight on the hero,
  in the page's strongest ink. In dark under 768px the hero's glow is drawn behind the foot of the
  code window and no longer behind the text, which keeps the hero's text at 4.5:1 or more.
- **Legal pages (CORE-3235).** Privacy Policy, Terms of Service and Usage Policy updated: model training
  on Inputs and Outputs is opt-in, a new Enhanced Mode section, and corrections to retention, contact,
  payment, sharing and reporting wording.
- **Home page layout for its copy.** The "Code in [language]" block is a level-2 heading and ends
  on one text link, "See the supported languages". The products section shows each product in a
  small window built from its recording (the CLI's command and output, a Bridge API request and
  reply, a prompt to an AI assistant and the server's first check); each window plays once when it
  comes on screen, and all are whole without a script or under reduced motion. The five cards are a
  list beside the title "Legesher's Localization Layer", each with its own heading, and Innovation
  has a new sentence. The closing section sits on a pale cyan ground in place of the dark band. The
  sign-up button on the CLI, Bridge API and MCP server pages reads "Start Building in Your
  Language", and the Bridge API page's description ends "to whatever you build".
  `src/lib/home-page.test.ts` holds the built pages to this.
- **Home page copy and buttons.** The hero has View on GitHub beside "Start Building in Your
  Language". The "Code in [language]" block has a new paragraph and no buttons. A products section,
  "Legesher, however you work", links the CLI, Bridge API and MCP server pages. The "Bridging
  Language Barriers" heading and paragraph are gone, the five cards under it are shorter, and
  Education links to `/for/education`. A closing section before the newsletter repeats the main
  button and links `/pricing`. The newsletter box has a new title and paragraph.
- **The home page's window shows one file, localized to the last word, and the command that runs it.**
  `team.py` is a short Python program with `self`, an exception of its own and numbers. It opens in
  English, then its words turn into Spanish, Hindi, Arabic (right to left), Chinese, Telugu and
  Amharic, one language after another, as in the picture that closes `/features`; the command under it
  names the language on show. Names, texts and the comment are in that language, and digits are the
  language's own where it has them. Python's words are the Language Packs', recorded from the published
  CLI, which ran every version (`npm run record:home`), and `src/lib/home-example.test.ts` holds the
  page to that recording. The window has a pause button, holds under the mouse, with the keyboard in
  it and while some of its text is selected, and does not move under reduced motion. Its movement and
  the one on `/features` are one script, `public/scripts/code-morph.js`; on a touch screen, play now
  starts it again there too.
- **The demo windows follow the page's theme.** Every code editor, terminal and Legesher Bridge API
  request window is light in the light theme and dark in the dark theme, where some stayed dark in
  both and one page could show the two together. They share one set of colours (`--win-*` and
  `--syntax-*` in `src/styles/globals.css`), one code size on any screen, one title bar height and
  gray dots (`WindowDots`). In a terminal the command is bold and cyan, apart from the response. The
  highlight on a check's finding is stronger in the dark theme.
  `src/styles/demo-windows.test.ts` holds the contrast, the sizes and the shared colours.
- **Product page headlines, closing buttons and one sign-up label.** `/products/api` is headed
  "Python in your language, for whatever you build." and `/products/mcp` "Python in your language,
  with your AI assistant.", the words of their home page cards. On the CLI, Bridge API and MCP
  server pages the closing block puts "Create an account" first. On `/products/api`, "See what each
  plan includes" has its own line. The Community and Pro buttons on `/pricing` and the button that
  closes `/features` say "Start Building in Your Language", as the home hero does; the header keeps
  Get Started.
- **The header's account buttons and the home hero's one button.** On every page, in the wide
  header and the phone menu, Get Started is the brand coral with dark text (lighter coral under the
  pointer) and Login is an outline in the bar's text colour, the same at the top of the page and
  once it scrolls. A cyan Get Started was lost on the home hero's cyan. The home hero has one
  button, "Start Building in Your Language", in the brand cyan, which opens the account sign-up;
  View Pricing is gone from the hero. Two button variants carry the look, `.btn-signup` and
  `.btn-outline`, and `src/styles/controls.test.ts` allows coral only on Delete and Get Started.
  The button that closes `/features` is the main button in the brand cyan, as on the other pages.
- **The home page says only what is live.** The hero's small line reads "Code in your language", and
  its button opens the account sign-up; GitHub stays on the lower block's button. The feature cards drop features that do not exist and the word
  "translation" for what Legesher does to code, Innovation names the Legesher Bridge API, and a
  Research card joins them, three to a row on wide screens. Each card carries a number and a line
  drawing in place of its emoji. The newsletter no longer promises a beta, and its hatching egg
  gives way to a card on a band with the faint keyboard from the Legesher for Education page: light
  cyan in the light theme, dark in the dark theme.
- **Links to the contribution repository use its new address.** The pricing FAQ and the Legesher
  for Education page link to `legesher/in-your-language`, renamed from `legesher/language-packs`.
  The words on both pages are unchanged, and the old address redirects.
- **The site builds and runs on Node 22 everywhere.** `engines` in `package.json` is now
  `>=22.23.4 <23`. The open-ended `>=22.23.4` made Vercel ignore its Node setting and build, and
  run `/api/subscribe`, on the newest Node (26), while local work and CI use the `.nvmrc` Node 22.
- **Terms of Service, rewritten.** A contract with Legesher Global Tech Ltd, governed by DIFC law
  with disputes in the DIFC Courts. The Terms open with a welcome line and an introduction, then run
  in 13 numbered sections whose paragraphs open with a bold title: who we are, account creation and
  access, use of our Services (under the Usage Policy), subscriptions, fees and payments, inputs,
  outputs, actions and materials (you keep your Inputs and own your Outputs; we may use Materials to
  improve the Services, including training models, unless you opt out), feedback, third-party
  services and links, content moderation, software, ownership of the Services, disclaimer of
  warranties, limitations of liability and indemnity, general terms (changes to the Services and the
  Terms, supplemental terms, termination, brand use and legal compliance), and in case of disputes.
  Support requests go to support@legesher.com and brand permission requests to
  marketing@legesher.com. Using the Services to build a competing product, to reverse engineer how
  they translate, or to train models to reproduce it is barred. The open-source software and
  datasets are covered by their own licenses.
- **Fonts served from the site.** The Noto fonts come from the `@fontsource-variable` packages
  (exact-pinned) in place of Google Fonts, so a page view sends nothing to a font service, and the
  Content Security Policy no longer allows Google's font and stylesheet origins.
  `src/lib/self-hosted-fonts.test.ts` fails if any source file or built page names Google Fonts.
- **Privacy Policy, rewritten.** Legesher Global Tech Ltd is responsible for personal data, under
  the DIFC Data Protection Law. The policy opens with the sentence about Legesher and an
  introduction, then has 10 sections: the personal data we collect (provided directly, received
  automatically, and collected to train our models unless you opt out in your account settings),
  the purposes we use it for, the third parties who receive it or provide it, your rights and
  choices, data transfers, retention, de-identified data and security, children, changes, contact
  information, and the legal bases for each purpose. One contact address, support@legesher.com.
- **Upgraded the site framework to Astro 6 and React 19** (astro ^6.4.8, react/react-dom ^19.2.7,
  @astrojs/react ^5, @astrojs/mdx ^6, @astrojs/vercel ^10, @vercel/analytics ^2; Node floor
  raised to >=22.12.0). One code change applied: CSP configuration graduated from
  `experimental.csp` to `security.csp`.
- Removed the `@astrojs/tailwind` integration (no release supports Astro 6); Tailwind 3 now
  loads through the repo's existing `postcss.config.js`, which Astro/Vite picks up natively —
  no CSS changes. The Tailwind 4 migration is deferred as its own project.

### Security

- **Cleared the 9 Dependabot alerts on `domutils` and `css-what`** (2 high, 7 moderate), both
  reached only through `svgo`, the SVG optimizer Astro carries. `svgo` 4.1.0 asks for
  `css-select` ^6, which asks for `domutils` 3, and the fixes are in `domutils` 4.1.0 and
  `css-what` 8.1.0. Two exact npm overrides under `svgo` move it to `css-select` 7.0.0 and
  `css-what` 8.1.0, and nine packages in the lockfile move in all (`domutils` to 4.1.2). The
  site sets no SVG option, so `svgo` does not run in the build: `npm audit` reports
  0 vulnerabilities and the built pages are byte-identical. Drop both overrides when an `svgo`
  release asks for `css-select` ^7.
- **Cleared the remaining 27 Dependabot alerts** (20 high, 7 moderate), all in packages the site
  does not depend on directly. `@vercel/nft`, the build-time file tracer the Vercel adapter uses,
  moves to 1.11.20, which brings `glob` 14.0.8 and `minimatch` 11.0.10. Two npm overrides cover
  what no upstream release fixes yet: `tar` ^8.0.2 under `@mapbox/node-pre-gyp`, which loads it only
  in install and packaging commands the build never runs, and `postcss-selector-parser` ^6.1.5 for
  Tailwind 3 and `@tailwindcss/typography`. `npm audit` reports 0 vulnerabilities and the built
  pages are byte-identical.
- **Cleared all 6 high and both moderate npm-audit advisories** (6 high / 2 moderate / 6 low →
  0 / 0 / 4). Includes five Astro HIGHs — the `define:vars` XSS (GHSA-j687-52p2-xcff),
  spread-props XSS, slot-name XSS, server-island replay, and SSRF — plus the `x-astro-path`
  override via @astrojs/vercel 10. Scoped npm overrides pin `path-to-regexp` to the patched
  6.3.0 (revisit at Astro 7) and `tmp` to ^0.2.6. The remaining 4 lows are the esbuild
  dev-server advisory pinned by astro itself; no fix exists in the 6.x line.

### Added

- **Campaign attribution on newsletter subscriptions.** When someone reaches the site through a
  link carrying `utm_source` / `utm_campaign`, those values are recorded with their subscription
  as `last_touch_channel` and `last_touch_release`, so an announcement can be credited with the
  signups it produced. Read from the subscribing page's address and never stored on the visitor's
  device, keeping the policy's no-client-side-storage commitment intact. A visit carrying no
  campaign parameters records nothing at all rather than a placeholder, so "not measured" stays
  distinguishable from "arrived directly". Disclosed in the Privacy Policy.
- Company-wide **Privacy Policy** at [/privacy](https://www.legesher.io/privacy) (CORE-542, CORE-581);
  its current text is described under Changed
- **Terms of Service** at [/terms](https://www.legesher.io/terms) (CORE-889); its current text is
  described under Changed
- Footer legal row linking to the Privacy Policy, Terms of Service, Usage Policy and Cookie Policy
  site-wide
- `/.well-known/security.txt` (RFC 9116) exposing `support@legesher.com` as the vulnerability
  reporting contact
- Canonical URL and `robots` meta tags on every page for consistent search-engine indexing
- Astro `site` configured to `https://www.legesher.io` (matches the CNAME and the hostname used by
  security.txt and the privacy/terms docs)
- **Mobile navigation** &mdash; a menu button below the `md` breakpoint opens the same links as the
  desktop nav. The header nav was previously hidden on phones with nothing in its place, leaving the
  footer as the only route to any page. Closes on `Esc` and returns focus to the button (CORE-1601)
- **XML sitemap** at [/sitemap-index.xml](https://www.legesher.io/sitemap-index.xml) listing every
  public content page, and a `Sitemap:` directive in `robots.txt`. `@astrojs/sitemap` had been a
  dependency for some time but was never registered, so no sitemap existed for any page (CORE-1530)
- **Social preview images** &mdash; `og:image`, `twitter:image`, `og:url` and alt text, so a shared
  link renders a card. `twitter:card` was already set to `summary_large_image` but no image was ever
  supplied (CORE-1530)

### Changed

- Newsletter subscription disclosure clarifies that the visitor IP address is forwarded (server-side) to
  Buttondown as part of the subscription payload for their spam prevention
- Layout passes `canonical` and `robots` meta through `Astro.site`; no per-page changes needed
- Pages are **static by default** (`output: 'static'`). `/`, `/privacy` and `/terms` are prerendered
  and served from the CDN rather than invoking a serverless function on every request;
  `/api/subscribe` stays server-rendered
- **`legesher.io` now redirects to `www.legesher.io`** (301). Both hosts previously answered 200, so
  every page existed at two addresses. www was already the canonical form in the CNAME and in the
  `<link rel="canonical">` both hosts served
- Sitemap `lastmod` for `/privacy` and `/terms` reflects each document's own last-updated date rather
  than the time of the build

### Removed

- Unused Upstash-based rate limiting from `src/pages/api/subscribe.ts`. The `UPSTASH_REDIS_REST_URL` and
  `UPSTASH_REDIS_REST_TOKEN` env vars were never configured, so the rate limiter silently fell back to
  "allow all" &mdash; dead code creating a misleading privacy disclosure. Follow-up tracked in CORE-882
  to re-add proper rate limiting if spam pressure appears.

### Fixed

- **Call-to-action buttons render as a single `<a>`** rather than a `<button>` nested inside one.
  Nesting one interactive element in another is invalid HTML5 and leaves keyboard focus order and
  activation semantics undefined for assistive technology. Appearance is unchanged (CORE-1600)
- Slack invite links in the header and footer pointed at a different Slack workspace than the one
  `/go/slack` redirects to; every copy now uses the same invite

### Security

- The website's analytics set no cookies and write nothing to browser storage; the Cookie Policy's
  Analytics row says so
- Terms of Service caps liability (the greater of the amount paid in the six months before the
  claim arose and US$100)

## [2.0.0] - 2025-12-18

### Added

- Complete website redesign with Astro 5 + React + Tailwind CSS
- Newsletter subscription powered by Buttondown API
- Interactive code editor demo
- Comprehensive security measures (rate limiting, honeypot, validation)
- CHANGELOG.md for tracking project history
- All-contributors integration with contributor photos

### Changed

- Migrated from legacy static site to Astro framework
- Discord community → Slack community
- Twitter → X branding
- GitHub Sponsors: personal → Legesher organization

### Removed

- Unused Vite configuration (Astro handles internally)
- Unused ESLint configuration
- Duplicate TypeScript configurations
- Legacy README

### Security

- Rate limiting on newsletter API (5 req/hour per IP and email)
- Honeypot field for bot protection
- Server-side input validation with XSS prevention
- GDPR-compliant consent messaging
- IP address forwarding to Buttondown for spam detection
