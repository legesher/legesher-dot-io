# legesher-dot-io

The public website at legesher.io: an Astro 7 static site with React islands,
Tailwind 3, one server route (`/api/subscribe`) and the Vercel adapter. It is
not the docs site and not the product; it holds no engine code and no pack
data. Page and layout changes are visual work and are reviewed as such.

## Layout

- `src/pages/`: `index.astro`, `legesher-for-education.astro`, `pricing.astro` (renders
  `src/lib/pricing.ts`), the four legal pages (`privacy.astro`, `terms.astro`, `usage-policy.astro`,
  `cookies.astro`, each a thin page that renders one entry of `src/content/legal`),
  `features/reserved-words.astro`, `features/enhanced-mode.astro`,
  `features/organization-registry.astro` and `features/legesher-map.astro` (the feature pages: each a
  thin page that hands one entry of `src/lib/features` to the feature page template; there is no
  `/features` overview yet), and
  `api/subscribe.ts`, the one route with `export const prerender = false`.
- `src/content/legal/`: the legal documents as MDX (`terms.mdx`, `privacy.mdx`, `usage-policy.mdx`,
  `cookies.mdx`), the
  `legal` collection declared in `src/content.config.ts`. Every level-2 heading carries a fixed id
  (`## 13. In Case of Disputes {#disputes}`); the date is `LAST_UPDATED` in `src/lib/page-dates.mjs`,
  read as `LAST_UPDATED.terms`, or `LAST_UPDATED['usage-policy']` for a slug with a hyphen.
  Each document opens with its introduction and no heading above it. Numbered sections run 1, 2, 3.
  Their clauses are paragraphs that open with a bold title (`**Minimum age**. You must be ...`) and
  carry no number; a paragraph that does open with one ("4.2 ") must run N.1, N.2. An unnumbered section (an appendix) carries no clause numbers,
  and the section list shows it without a number.
  Every "Section N" reference, "Terms, Section N" included, names a section or clause that exists
  (`src/lib/legal-content.test.ts`). A `vercel.json` redirect into a legal document must name a
  section it has, and `/refunds` (the refund policy's old address) must land on the Terms section
  that holds subscription cancellation and says which payments are refunded (`src/lib/legal-redirects.test.ts`).
  `pdfs.json` records what each downloadable PDF was made from (see Gotchas).
- `src/layouts/Layout.astro`: the single page shell; it imports `src/styles/globals.css`.
  `src/layouts/LegalLayout.astro` wraps it for the legal pages: the title and a "Download PDF" button
  at the top, a numbered section list on the left built from the level-2 headings, and the
  document's details (effective date, type, audience, language) on the right.
- `src/components/`: page sections (`Header`, `Hero`, `Features`, `CodeEditor`, `Newsletter`,
  `Footer`, `ButtonLink`), `FoundingPatch` (the pricing page's Founding Member badge, SVG),
  `PlanSteps` (the pricing page's plan steps: one Python file in a code editor, localized step by
  step beside the list of steps; a page about one feature mounts it with `only`),
  `LegalTable` (a legal document's table in its own sideways scroll box),
  `feature/FeaturePage` (the feature page template: a hero that mounts `PlanSteps` with the page's
  steps, the file with each feature's words marked in every language of the page, the same lines
  before and after, the plans that include the features, the way the page ends (a command to try
  or an account to create on a live page, Contact Sales alone on one that is not released), and the
  other feature groups; it lays out what `src/lib/features/model.ts` builds and holds no words of
  its own), `feature/CodeBlock` (a block of code that plays nothing: the lines of the example file
  as one language reads them, for a hero that is not the plan steps) and `feature/EntryBand` (one
  entry and the line that uses it as two teammates read it: the picture in the hero of the
  Organization registry page, passed to the template's `hero` slot), `feature/MapEntries` and
  `feature/MapPackages` (the two pictures of the Legesher Map page: two bands for the `hero` slot,
  and the packages you import as a section for the `sections` slot)
  and `ui/`, the shadcn-style React primitives.
- `src/lib/`: `links.ts` (single source of outbound links), `subscribe.ts` (the subscribe
  endpoint's validation, payload and Buttondown call, so the route stays thin), `attribution.ts`,
  `validation.ts`, `page-dates.mjs` (sitemap `lastmod`), `utils.ts`, `html-text.ts` (comment and tag
  stripping for the tests that read HTML), `pricing.ts` (every price, plan, feature row and FAQ answer
  on `/pricing`; `pricing.test.ts` holds the page to it), `pack-samples.json` (the education
  page's sample program in every Python pack, generated with `legesher translate`; the pricing
  page's FAQ reads its language count and list from it, so regenerate it when a pack ships),
  `plan-steps.ts` (every step of the plan steps, its plan, its row of the feature table, its timing,
  and `PLAN_STEP_FLAGS`, the switches for steps the product cannot do yet), `plan-steps-file.mjs`
  (the example file, token by token), `plan-steps.recorded.json` (what the published CLI printed for
  that file; see Gotchas), `features/` (the feature pages: `types.ts` is the shape a page fills in;
  `index.ts` holds `FEATURE_CATALOG`, every feature group by the plan steps it covers, and
  `FEATURE_PAGES`, the registry of pages that exist, so a group's name is a link only when its page is
  registered; `reserved-words.ts`, `enhanced-mode.ts`, `organization-registry.ts` and `legesher-map.ts` are each
  one page's own sentences (`entry-band.ts` builds the band in a hero that plays nothing, and
  `legesher-map-views.ts` the Legesher Map page's two pictures on the same source): its
  `availability` (`live` or `not-released`) and the words of each state it can be drawn in (`live`,
  `notReleased`); `model.ts` builds everything the
  template renders, reading plans, feature numbers and feature names from `plan-steps.ts` and
  `COMPARE`; `example.ts` and `example-recording.mjs` read the plan steps' example file in each
  language: what the packs localize out of `example.recorded.json`, what the published CLI printed,
  and the words of your own code (names, comments, docstrings) out of `plan-steps-file.mjs`, where
  they were written by hand in Hindi and Spanish; see Gotchas), and
  the co-located `*.test.ts` suites (`features.test.ts` covers the whole of `features/`).
- `src/styles/globals.css`: Tailwind directives, the Noto font imports and the theme tokens.
- `public/`: static images (`pricing/lead-in-bubbles.webp` is the speech bubbles behind the pricing
  page's lead-in, exported from its design), `robots.txt`, `legal/` (the legal documents' PDFs, made by
  `npm run legal:pdf`), and `scripts/` (plain JS the components load, including
  `analytics.js`, the PostHog loader the layout renders only when the build carries
  `PUBLIC_POSTHOG_KEY`, and the pricing page's `pricing-billing.js` (the billing switch),
  `pricing-tips.js` (the feature tips), `pricing-patch.js` (the patch's pause control),
  `pricing-parallax.js` (the speech-bubble band's parallax, off under reduced motion),
  `plan-steps.js` (plays the plan steps' frames; no timer under reduced motion) and
  `feature-page.js` (a feature page's language switch, and a tap that holds a feature's words
  marked; no timer at all)).
- `.astro/`: Astro-generated type files; tracked, see Gotchas.
- `astro.config.mjs`: CSP directives (widened to PostHog's origin only when `PUBLIC_POSTHOG_KEY` is
  set), `env.schema`, sitemap, Vercel adapter, `output: 'static'`, `trailingSlash: 'never'`,
  `build.format: 'file'`.
- `tailwind.config.ts`, `postcss.config.js`, `components.json`, `vitest.config.ts`.
- `vercel.json`: the `/go/*` redirects, the apex to `www` redirect, and `/refunds` to `/terms#payments`.
- `.github/`: `workflows/` (`ci.yml`, `security-audit.yml`, bot workflows), `dependabot.yml`,
  `PULL_REQUEST_TEMPLATE.md`, `SECURITY.md`, `CONTRIBUTING.md`, issue templates.

## Validate locally

```sh
nvm use                    # .nvmrc pins Node 22; package.json accepts 22.23.4 up to, not including, 23
npm ci --ignore-scripts    # exactly what the lockfile pins, no lifecycle scripts
npm test                   # vitest
npm run check              # astro check
npm run build              # astro build
```

Summary lines to expect (counts as of 2026-12-08). They grow with new tests and shrink only when a
page or a source file is removed: four built-page guards run once per built page (the analytics
one once per page and Vercel product), the legal-page
guards once per document in `src/content/legal`, the feature-page guards once per page in
`FEATURE_PAGES` (and several of them once per language of the page), and the runtime-secret guard
once per source file under `src/`.

- `npm test`: ` Test Files  25 passed (25)` then `      Tests  1540 passed | 2 expected fail (1542)` after `npm run build`; without build output the built-page guards skip by name and the lines read
  ` Test Files  21 passed | 4 skipped (25)` then `      Tests  1200 passed | 1 expected fail | 264 skipped (1465)`
- `npm run check`: `- 0 errors` and `- 0 warnings` (hints are reported and do not fail the run). The
  error line is singular when there is one (`- 1 error`), so grep for `error`, not `errors`.
- `npm run build`: `[build] Complete!` after the Vercel adapter copies static files

`.github/workflows/ci.yml` runs the same steps in the order install, build, test, check, under the
`.nvmrc` Node with `cache: "npm"`.

Facts behind those commands:

- `vitest.config.ts` collects only `src/**/*.test.ts`; tests sit beside the module they cover, and
  Astro ignores them because nothing under `src/pages` imports a test file.
- `tailwind.config.ts` scans `src/**` and excludes `!./src/**/*.test.ts`, so words in test prose
  never become utility classes in the shipped stylesheet. A change to the scan must keep the
  client bundle byte-identical to a build of `main`.
- Fonts are Noto (Noto Sans, Noto Sans Display, Noto Sans Mono, Noto Sans Arabic, Noto Sans
  Ethiopic), served from the
  site by the exact-pinned `@fontsource-variable` packages imported in `globals.css`. The CSP in
  `astro.config.mjs` allows fonts from the site only (`font-src 'self' data:`), and
  `src/lib/self-hosted-fonts.test.ts` fails if any source file or built page names Google Fonts. The policy is enforced:
  `style-src` carries Astro's hashes and no `'unsafe-inline'` (since Astro 7.2.5 a directive that lists
  it gets no hashes, which would allow any inline style), so an inline `style=""` attribute or an
  inline event handler is refused. The built HTML has none today.

## Merge evidence and PR conventions

- Branch `madi/core-####-slug` (or your own handle), one branch per unit of work.
- Squash merge. Subject `type(scope): summary [CORE-####] (#N)`; GitHub appends the `(#N)`.
- Quote the `npm test`, `npm run check` and `npm run build` summary lines in the PR body. CI may
  be queued; the local validate run is recorded in the PR body.
- A page or layout change needs a screenshot in the PR before merge.
- Vercel deploys from the repository independently of GitHub Actions: a merge ships whether or
  not the Actions run executed, so the local run is the gate.
- No em dashes in prose, commit messages or PR bodies.

## Testing contract

- Known failures are named `it.skip` / `it.fails` ledgers citing a ticket, never weakened
  assertions.
- Parametrize from the real data (`LINKS` in `src/lib/links.ts`, the redirect table in
  `vercel.json`), never a frozen list; `links.test.ts` checks the two against each other.
- Prove every new guard or validation test can fail in a throwaway copy before raising the PR,
  and record the probe (what was injected, which named failures fired) in the PR body.
- Latin identifiers prove nothing. Unicode assertions use combining-mark scripts: Devanagari,
  Sinhala with ZWJ, pointed Hebrew, vocalised Arabic, Thai, CJK.
- The repo-hygiene guard `src/lib/repo-hygiene.test.ts` runs in the default `npm test` and fails
  on a tracked folderOpen editor task, an automatic-tasks setting, non-font bytes under a font
  extension, or `.env` not ignored or tracked.
- The runtime-secret guard `src/lib/subscribe-secret.test.ts` bans the build-time environment
  accessor from every non-test source under `src/`, comments included,
  because Astro's build inlines every private variable named in a module that contains it. Secrets
  are declared in `env.schema` in `astro.config.mjs` and read with `getSecret` from `astro:env/server`.
  The build-time proof is a sentinel build with a unique value: `BUTTONDOWN_API_KEY=LEAKPROBE_<random> npm run build`
  then `grep -rIl LEAKPROBE_<random> dist .vercel/output` must print nothing (`-I` skips binary files).
- Two guards keep the Content Security Policy inside `<head>`: `src/lib/layout-head.test.ts` reads
  `Layout.astro` and allows only `meta`, `link`, `title`, `script`, `style`, `base`, `noscript` and
  `template` there, with the two Vercel analytics components after the slot in `<body>`;
  `src/lib/built-head.test.ts` reads every built page under `.vercel/output/static` and asserts the
  CSP meta sits inside `<head>` with nothing the parser would move to `<body>` before it. A custom
  element in `<head>` makes the parser close `<head>` early, and browsers ignore a CSP meta in
  `<body>`. CI builds before it tests; locally run `npm run build` before `npm test` to exercise it.
- `src/lib/built-style-and-spacing.test.ts` reads every built page and catches two Astro 7 defaults:
  `style-src` must stay hash-only with every inline `<style>` hashed (`'unsafe-inline'` in
  `styleDirective` drops the hashes), and `compressHTML` must stay `true` in `astro.config.mjs`
  (Astro 7's default `'jsx'` rules drop the space between text and an inline element; no page
  shows that shape today, so the setting itself is asserted).
- Two guards keep the PostHog loader honest: `src/lib/analytics-csp.test.ts` reads every built page
  and asserts the loader is present exactly when the policy carries PostHog's origin, sits in
  `<body>` after the content, and that a build without the key names PostHog nowhere, in a script or
  in prose;
  `src/lib/analytics-loader.test.ts` pins each promise the Cookie Policy makes (cookieless analytics
  with nothing stored, Do Not Track, Global Privacy Control) to the loader option that keeps it and
  the event schema to its five names, keeps session recording and autocapture off, and forbids any
  way to name a visitor; it also runs
  the loader against a stand-in page to prove Do Not Track and Global Privacy Control stop it before
  any request, and that a capture reaches PostHog as a capture with no address; and it runs
  `public/scripts/newsletter.js` against a stand-in form to prove the subscriber's address and name
  never reach analytics.
  `src/lib/privacy-signals.test.ts` runs `public/scripts/privacy-signals.js` against each Do Not Track
  and Global Privacy Control signal and checks that `Layout.astro` renders it before the two Vercel
  components, whose `beforeSend` hooks it sets. Exercise the keyed branch locally with
  `PUBLIC_POSTHOG_KEY=phc_SENTINEL npm run build && npm test`; CI builds without a key.
- `src/lib/built-analytics-once.test.ts` reads every built page and, for Vercel Web Analytics and
  Speed Insights each, asserts that exactly one script loads the product, that it is the Astro
  component (it defines the custom element and reads the `beforeSend` hook), that the element
  appears once, and that `privacy-signals.js` comes before it and is not async. A script counts
  with the served file it names and the modules that file imports; a hydrated island counts through
  the files its `<astro-island>` names; and a script that names the script address in the hosted
  build's client config counts as a loader. The layout guards read source,
  so they cannot see what an adapter or integration injects at build time: the Vercel adapter's
  `webAnalytics` option adds a second loader in `<head>` with no hook, which sends a page view
  under Do Not Track or Global Privacy Control. Keep `adapter: vercel()` free of analytics options.

- The plan steps on `/pricing` show live features only. `src/lib/plan-steps.test.ts` holds each step
  to its row of the feature table (the same name, and the first plan column that includes it), pins
  every switch of `PLAN_STEP_FLAGS` off, proves that a step behind a switch that is off reaches
  neither the model nor any built page that mounts the steps, holds the words of the example file to
  `plan-steps.recorded.json`, and runs `public/scripts/plan-steps.js` against a stand-in page to
  prove no timer starts under reduced motion, whatever is clicked and whenever the setting changes.
  The component takes no switches of its own: `PLAN_STEP_FLAGS` is the one way a step that is not
  live reaches a page. A switch goes on when its feature works for a customer on production: change
  `PLAN_STEP_FLAGS` and the pin in the test together.
- A feature page (`/features/<slug>`) is held to the plan steps, the feature table and a recording
  of the published CLI by `src/lib/features.test.ts`. Each feature it lists is a plan step with its
  number and the exact name of its `COMPARE` row; the plans its content file says include it
  (`plans.includedIn`) are the columns that check every one of those rows; and the catalog covers
  each numbered plan step once. Every localized word comes from `example.recorded.json`: the test
  rebuilds each code view in each language, from the model and again from the built page, and
  compares it with the recorded file line for line; a word listed under a feature must be the word
  that stands in the recorded file where its English word stands; and on the built page any run of
  letters outside ASCII must be one the recording holds. That last rule covers everything outside
  the plan steps mount, and only that. The mount is the component's own markup, held by
  `plan-steps.test.ts`, and it is the one exception: the component builds the whole example file
  whatever steps it is mounted with (it leaves a step's words out by switch, not by `only`), so on
  a feature page the built HTML still holds the Hindi of steps the page does not show (the names,
  the comment, the docstring and the organization term written by hand for the Pro and Team steps),
  each in an element that never shows there. `features.test.ts` carries that as an `it.fails`
  ledger; it comes out when `buildPlanSteps` leaves out what `only` leaves out. Native digits show
  only for a language whose recording ran the file with them typed, and the hover view's caption
  says they are typed, not localized. A page that shows your own code (names, comments, docstrings)
  has no recording for those words: they are read from `plan-steps-file.mjs`, token for token, never
  typed again, and the test holds each view to that file's own `fileText` for the categories the
  page shows. Such a page lists only the languages that file holds them in (English, Hindi,
  Spanish; a page asked for another throws rather than make a word up) and says once, beside the
  file, that they were written by hand (`byHand`). A page is about what its plan adds: its own
  words are marked, the words of an earlier plan read localized with no mark. Each plan's tint on a
  code window is held to 4.5:1 against every syntax colour the template uses, worked out from the
  tokens in `globals.css`. A page has an `availability`, and is drawn from the words of its state alone: `live` and
  `notReleased` each hold their own title, description, lead, plans sentence and by-hand sentence,
  and a page flipped to a state it has no words for stops the build. A `live` page must be about
  steps that are not behind a switch; it mounts the plan steps. A page that is `not-released`
  mounts none (the model refuses: the plan steps would play its step as if a customer could use it,
  and carry a terminal): its hero is the page's own file, playing nothing, or a picture of the
  page's own. It shows "Not released
  yet." beside its plan and again where it ends, offers Contact Sales alone (a mail to the address
  the pricing page's Team button uses, with a subject that names the feature), links to the app's
  sign-up nowhere, and names the plans it belongs to without a check mark. `enhanced-mode.ts` holds
  the words of both states and ships as `not-released`, since enhanced mode is not yet available to
  customers; one word draws it `live`, and the test pins the state such a page ships in, so the word
  and the pin change together. The state a page does not ship in is never built, so the test
  draws a page that holds both states' words in each state from the model: as live, the plan steps it
  would mount (their numbers and the file they open on), its two actions, its call to action and the
  links of its live words, read against the built site; as not released, everything that state would
  say (head, hero, sections, cards, captions), and no sentence of the other state.
  `organization-registry.ts` is `not-released` and has only `notReleased` words. On the built page of one
  that is not released the guards read the whole document: every word in it, in sight or not, the
  head (title, description, the social tags), and each `aria-label`, `title`, `alt` and
  `placeholder`. It holds no plan steps mount, no prompt and no command; no "Try It"; no claim; no
  check mark anywhere in its content; no link to the app's sign-up; and no button but Contact
  Sales, with every other link going to the comparison table or another feature page. A group
  whose page is not released carries "Not released yet." on its card and in the list beside the
  file on every page that names it; a group with no page yet is a live feature and carries none.
  A page whose features are not single words of the file has no file view (`find` is left out): the
  Legesher Map page passes the template two pictures of its own, one to the `hero` slot and one to
  the `sections` slot, and says under the first that the example was written by hand. The band for
  your own code is the Organization registry page's, built by the same function; each code block
  of the pictures is held to the example file line for line, from the model and again from the
  built page; nothing in them can be clicked; and a point about what the map will do starts with
  a dot and is said in the future tense, never with a check mark. No word that says a part of the
  map costs nothing (free, complimentary, gratis, zero or no cost, no charge, costs nothing, on
  every plan) is in the map's catalog entry or in the words of its page and pictures; on the built
  Legesher Map page none is in the whole document, head and attributes included; and on every
  other feature page none is in the map's card or list entry, nor within 160 characters of any
  place the document, its head or an attribute says "map" (a page about a feature of every plan
  may say so of its own feature). That list is a floor too. No word a
  not-released page says may be one of a list of claims (available, now, today, included, ships
  with, comes with, ready, launch, get started, sign up, install), a command line or "Try It". That
  list is a floor, not proof: it catches the words it names, and a sentence can claim the same in
  other words, so a person still reads a not-released page before it ships. The Enhanced mode page
  shows English and Hindi only: the example file's one Spanish word for `tax_rate` is the
  organization's own term, and the model refuses a page that would show a registry term as a word
  of its own features. No letter outside ASCII is typed in `src/lib/features/`, the feature
  components or the feature pages (the digits table in `example-recording.mjs` apart): a word in
  another script arrives from the recording or the example file only. The by-hand sentence must be
  in plain sight: no hiding class or attribute on it or on anything that encloses it. The registry and `src/pages/features/` must list the same
  pages, and a link in a page's `<main>` must reach a section of the page, a built page (and an id
  on it) or an address in `LINKS`. On the built page, with no script, only the opening language is
  not `hidden` and the switch is out of sight; every right-to-left word in code sits in its own
  `<bdi>`; every code view has a caption, the page's own file in the hero of a page that is not
  released included. `public/scripts/feature-page.js` runs against a stand-in
  page. In the template's stylesheet every `:hover` sits inside `@media (hover: hover)`: on a touch
  screen `:hover` stays on the last thing tapped, so a `:hover` outside it would keep a feature
  marked after a second tap let go of it; and a selector that needs `:has()` is never listed with
  one that does not, so a browser without `:has()` keeps the other colours. The stylesheet and policy rules here hold for every file in `src/components/feature/`. The template mounts `PlanSteps` with `only` and places its three parts in the hero's own
  grid by the component's `data-steps-*` names (and hides its plan heading, which the hero already
  shows); the test fails if the component stops carrying one of those names.

## Gotchas

- The Noto fonts are served from the site: `src/styles/globals.css` imports the
  `@fontsource-variable` packages (exact-pinned), and the families are named `Noto Sans Variable`,
  `Noto Sans Display Variable`, `Noto Sans Arabic Variable`, `Noto Sans Ethiopic Variable` and
  `Noto Sans Mono Variable`. Devanagari is a subset of Noto Sans itself, so Hindi needs no package
  of its own; a script the site starts to show needs its package added the same way. The
  privacy page lists no font service, so no page, stylesheet or Content Security Policy entry may
  name Google Fonts; `src/lib/self-hosted-fonts.test.ts` checks every source file and the build.
- `npm ci` must run under the `.nvmrc` Node (22). Since #203 `prettier` is declared in
  `package.json`, so the lockfile resolves under the npm 10 that Node 22 bundles.
- One Node major everywhere: `.nvmrc`, CI (which reads `.nvmrc`), the `engines` range in
  `package.json` (`>=22.23.4 <23`) and Vercel's Node version setting are all 22. An open-ended
  range makes Vercel ignore its setting and build on the newest Node. `.npmrc` sets
  `engine-strict=true`, so `npm ci` under another major fails. Moving to a new major means changing
  all four together.
- Dependabot writes the lockfile with a newer npm than Node 22 bundles, which adds `libc` fields to
  some platform packages. npm 10 drops them when it rewrites the lockfile; that churn is harmless,
  but keep it out of unrelated changes.
- `.astro/` is both tracked and listed in `.gitignore`. A build can regenerate files there (today
  it adds an untracked `content.d.ts` and `env.d.ts`, and since `astro.config.mjs` declares an
  `env.schema` it also adds an `env.d.ts` reference line to the tracked `types.d.ts`, so that file
  shows as modified after every `npm run check` or build). Never commit a change under `.astro/`.
  `tsconfig.json` includes `.astro/types.d.ts` on purpose: without it `astro check` cannot type an
  `astro:env/client` import and reports `- 1 error`.
- `npm run build` writes `dist/` and `.vercel/output/`; both are ignored and neither is committed.
- Markdown runs on Astro's default Satteri processor, configured in `astro.config.mjs` with
  `attributes: true` (fixed heading ids) and `smartPunctuation: false` (text renders as typed). It
  does not run remark or rehype plugins. In MDX, braces are expressions and a line that starts with a
  tag is a block of its own: write a review marker after the paragraph's first words, or wrap the
  paragraph in `<p>`. `src/lib/legal-content.test.ts` and `src/lib/legal-built.test.ts` guard both.
- Each legal document's PDF (`public/legal/<slug>.pdf`) is the page's print version, made by
  `npm run legal:pdf` (`scripts/legal-pdfs.mjs`: it builds, then prints each page with Playwright's
  Chromium; install it once with `npx playwright install chromium`). It is committed, not built on
  deploy. Rerun it whenever a document, its `LAST_UPDATED` date or `LegalLayout.astro` changes,
  including the date change on the day a document merges: `src/lib/legal-pdf.test.ts` compares
  `src/content/legal/pdfs.json` with a hash of those three, and with the PDF's own hash, and fails
  until you do. The script leaves a PDF alone when none of the three changed; after a change to the
  site's styles or the script's page settings, which the hash does not cover, run
  `npm run legal:pdf -- --all`. The script points every site link at `https://www.legesher.io`
  before printing, since it prints from a local server; the same test fails on any PDF link that is
  not `https://` or `mailto:`.
- `src/lib/plan-steps.recorded.json` is generated: `npm run record:plan-steps`
  (`scripts/record-plan-steps.mjs`) installs the published Legesher CLI with `uv`, runs it on the
  example file of the plan steps, and writes what it printed. Raise `VERSION` in the script and run
  it again at each CLI release; never edit the file by hand. A word of the example that the CLI
  writes differently then fails `plan-steps.test.ts` until `plan-steps-file.mjs` follows.
- `src/lib/features/example.recorded.json` is generated: `npm run record:features`
  (`scripts/record-feature-example.mjs`) installs the published Legesher CLI with `uv`, runs
  `legesher translate invoice.py --to <language>` for each language in `RECORDED_LANGUAGES`
  (`src/lib/features/example-recording.mjs`), and, for a script with digits of its own, runs the
  file with its numbers typed in them. The version it records is `VERSION` in
  `src/lib/features/example-recording.mjs`; that constant and `VERSION` in
  `scripts/record-plan-steps.mjs` are raised together and both recordings made again.
  `features.test.ts` fails while the two constants differ, while the two recorded files name
  different CLI versions, or while they word Hindi or Spanish differently. Never edit the file by hand. A
  feature page that shows a new language adds it to `RECORDED_LANGUAGES` first.
- The plan steps number a step by its place among the steps that are live (0, 1, 2 and so on), and
  a feature page numbers a feature by `feature` in `plan-steps.ts` (1 to 12). The two agree up to
  the first step behind a switch (Error messages, 6); after it the plan steps read one lower
  (Identifier names is their step 6 and feature 7). So that a page never gives one feature two
  numbers, the model works out whether they agree, and where they do not the template takes the
  digits out of the hero's badges (`.fp-hero-unnumbered`, by the component's `.ps-num` class): a
  badge is then a dot that shows the step's state. The component already hides its badges from
  screen readers (`aria-hidden`), so a screen reader hears no step number on any page, and still
  hears the page's own feature numbers beside the file. Numbering by feature belongs to the
  component (CORE-3100).
- The `/go/*` short links in `vercel.json` are static JSON and cannot import `src/lib/links.ts`.
  Update both when a link rotates; the parity test catches a miss.
- `output: 'static'` is the default for every page. A route that needs the server must opt out
  with `export const prerender = false`, and the sitemap then excludes it automatically.
- `astro check` prints hints (33 at the time of writing); only errors fail the command.
