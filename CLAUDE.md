# legesher-dot-io

The public website at legesher.io: an Astro 7 static site with React islands,
Tailwind 3, one server route (`/api/subscribe`) and the Vercel adapter. It is
not the docs site and not the product; it holds no engine code and no pack
data. Page and layout changes are visual work and are reviewed as such.

## Layout

- `src/pages/`: `index.astro`, `for/education.astro` (the education page; its old address
  `/legesher-for-education` redirects to it in `vercel.json`), `pricing.astro` (renders
  `src/lib/pricing.ts`), `features.astro` (one block per plan: the example file in each page language
  beside the list of what the plan localizes, then the error the CLI printed beside its list; renders
  `src/lib/features/`), `life-of-a-language.astro` (the eight steps a language takes from a request to
  an official pack, with one language the visitor follows; renders `LifeOfALanguage` from
  `src/lib/life-of-a-language/`), `products/cli.astro` and `products/api.astro` (the product pages: each one
  line that renders `src/components/product/ProductPage.astro` with its content file,
  `src/lib/products/cli.ts` or `src/lib/products/api.ts`; a product with no `handoff` in its content
  file, today the CLI, passes its closing to the template's `closing` slot: `cli.astro` passes
  `StartInYourLanguage`, the section that closes `/features`, so only that page loads its stylesheet), `products/mcp.astro`
  (the MCP server's page, with its own layout: a conversation window from
  `src/components/product/ConversationWindow.astro`, what building in your own language changes (each
  example in `src/components/product/ExampleWindow.astro`, the code window or the terminal of the other
  product pages), and one closing block with the command or the way to an account, with its words in
  `src/lib/products/mcp.ts`; the page names no AI assistant), the four legal pages (`privacy.astro`, `terms.astro`, `usage-policy.astro`,
  `cookies.astro`, each a thin page that renders one entry of `src/content/legal`), and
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
- `src/components/`: page sections (`Header`, `Hero`, `Products`, `Features`, `ClosingAction`,
  `CodeEditor`, `LanguageRow`, `Newsletter`, `Footer`, `ButtonLink`; `CodeEditor` is the window in the home page's
  hero, one Python file and under it the command that runs it, in one language after another),
  `StartInYourLanguage` (the section to sign up that closes `/features` and `/products/cli`: its
  words, the main action, and the features page's window whose words change from language to
  language; it brings `FeaturesStyles` and `code-morph.js` with it, so a page mounts it once and adds
  nothing; `src/lib/start-in-your-language.test.ts` holds its words to that one file and its markup
  to the same on every built page that has it),
  `FoundingPatch` (the pricing page's Founding Member badge, SVG),
  `PlanSteps` (the pricing page's plan steps: one Python file in a code editor, localized step by
  step beside the list of steps; a page about one feature mounts it with `only`),
  `LegalTable` (a legal document's table in its own sideways scroll box),
  `features/` (the features page's parts: `PlanTabs`, `LanguageMenu`, `PlanWindow`, `CodeWindow` (the sign-up picture's),
  `CodeLines` and `CodeSegs` for the file, `TraceLines` for the error, `PlanFeatures` for each plan's
  lists, `FeaturePops` for the pop-up of each feature, and `FeaturesStyles`, the page's stylesheet,
  whose own variables are `--ft-*`),
  `product/` (the product page template, `ProductPage`; `TerminalReplay`, a terminal window that
  types out one recorded session; `FileWindow`, a still code window showing the example file in every
  language with a language menu and the pricing editor's syntax colours; and `RequestWindow`, a still
  window that sets out one recorded request to the Legesher Bridge API and its reply field by field,
  code as code and a list of rows as a table, with no script), `WindowDots` (a window's three gray
  dots) and `ui/`, the shadcn-style React primitives. A demo window takes its colours from the
  `--win-*` and `--syntax-*` tokens, which follow the theme, its sizes from `.win-bar` and
  `.win-code` in `globals.css`, and a terminal's command from `.win-cmd`;
  `src/styles/demo-windows.test.ts` holds every window to that. In dark every surface, edge and
  shadow is a plain grey or a brand colour, never navy or a blue-tinted grey: a window's shadow is
  `--win-shade` and the wash behind it takes `--win-ground` and `--win-ground-end` (never
  `--shade-navy`, `--wash-cyan` or `--wash-coral` directly), and `src/styles/dark-neutrals.test.ts` reads the dark tokens and holds them to it.
  `LifeOfALanguage` is the life-of-a-language page's sections. The window in its step 4 is
  `LifeOfALanguageWindow`, a file of its own because a file that draws a demo window may name no
  band colour and the page's closing block sits on the band.
- `src/lib/`: `links.ts` (single source of outbound links), `site-nav.ts` (the header's and footer's link
  lists; live pages only, held to every built page by `site-nav.test.ts`), `subscribe.ts` (the subscribe
  endpoint's validation, payload and Buttondown call, so the route stays thin), `attribution.ts`,
  `validation.ts`, `page-dates.mjs` (sitemap `lastmod`), `utils.ts`, `html-text.ts` (comment and tag
  stripping for the tests that read HTML), `pricing.ts` (every price, plan, feature row and FAQ answer
  on `/pricing`; `pricing.test.ts` holds the page to it), `pack-samples.json` (the education
  page's sample program in every Python pack, generated with `legesher translate`; the pricing
  page's FAQ reads its language count and list from it, so regenerate it when a pack ships),
  `plan-steps.ts` (every step of the plan steps, its plan, its row of the feature table, its timing,
  and `PLAN_STEP_FLAGS`, the switches for steps the product cannot do yet), `plan-steps-file.mjs`
  (the example file, token by token), `plan-steps.recorded.json` (what the published CLI printed for
  that file; see Gotchas), `home-example-file.mjs` (the file in the home page's window, piece by piece,
  with its author's words in every language), `home-example.recorded.json` (that file as the published
  CLI localized and ran it; see Gotchas) and `home-example.ts`, which reads the window's versions out of
  the recording, `products/` (each product page's words, `types.ts` for their shape,
  `index.ts` listing every product page, `cli-sessions.json`, the terminal sessions `/products/cli`
  replays and its example file in every language, `highlight.ts`, which colours each version by lining
  it up token by token with the English one, and `tones.ts`, the terminal tones; `products.test.ts`
  holds every page that replays a terminal to its recording; `api-requests.json`, the requests
  `/products/api` shows and the replies production gave, `request-view.ts`, which sets one of them
  out for `RequestWindow`, and `products-requests.test.ts`, which holds every page that shows
  requests to its recording; `/products/mcp` is not one of those: its words are
  `mcp.ts`, `conversation.ts` works out what its window shows from `mcp-chats.json` and
  `mcp-sessions.json`, and `mcp-page.test.ts` holds it to them), `features/` (the features page: `index.ts`, the six
  features and what each says; `example.ts`, the plan steps' example file in every page language,
  with the own-code words in Arabic, Amharic and one Spanish name written by hand; `model.ts`, what
  each plan shows in each language, its error and its words; `traceback.ts`, the error laid out line
  by line; `example-recording.mjs` and `example.recorded.json`, see Gotchas),
  `language-registry.json` (each registry language's code, tag, direction, letter case and pack
  status, generated by `scripts/generate-language-registry.mjs`), `life-of-a-language/` (the
  life-of-a-language page's words in `copy.ts`, its name fill, where a pack status sits on the
  path, and how a requested language is matched to a pack), and the co-located `*.test.ts` suites.
- `scripts/generate-language-registry.mjs`: writes `src/lib/language-registry.json` from
  `legesher_i18n/languages.json` in legesher/legesher
  (`node scripts/generate-language-registry.mjs <path to languages.json>`). Regenerate it with
  `pack-samples.json` when a pack ships or changes status.
- `src/styles/globals.css`: Tailwind directives, the Noto font imports, the theme tokens and the
  controls (`.btn` and its variants, `.field`, `.select`, `.menu`, `.seg`, `.chip`). A control
  takes these classes; `ui/button.tsx` and `ButtonLink.astro` map their variants onto them.
- `public/`: static images (`pricing/lead-in-bubbles.webp` is the speech bubbles behind the pricing
  page's lead-in, exported from its design), `robots.txt`, `legal/` (the legal documents' PDFs, made by
  `npm run legal:pdf`), and `scripts/` (plain JS the components load, including
  `analytics.js`, the PostHog loader the layout renders only when the build carries
  `PUBLIC_POSTHOG_KEY`, and the pricing page's `pricing-billing.js` (the billing switch),
  `pricing-tips.js` (the feature tips), `pricing-patch.js` (the patch's pause control),
  `pricing-parallax.js` (the speech-bubble band's parallax, off under reduced motion) and
  `plan-steps.js` (plays the plan steps' frames; no timer under reduced motion)), and the
  product pages' `terminal-replay.js` (types each recorded session out while it is on screen, with a
  pause button; still under reduced motion), `copy-command.js` (the install command's copy button),
  `file-language.js` (the file window's language menu), `conversation.js` (plays the conversation
  window on `/products/mcp` and gives it its language menu; see Gotchas), the features page's `features.js` (one
  state engine for its language, plan and English switches, the pop-ups, and the lists that open one item at
  a time as the block scrolls), and `code-morph.js` (a still window whose words change from language to
  language, with a pause button in its title bar and no movement under reduced motion: the home page's
  window and the picture in `StartInYourLanguage`, which closes the features page and `/products/cli`. Every version has the same pieces on the same
  lines, and the versions stack in one place, `.win-turns` in `globals.css`;
  `src/lib/code-morph.test.ts` runs it against a stand-in window, for the order, everything that holds
  it still, and what moves, and checks the three built pages). `product-demos.js` plays the three small
  windows in the home page's products section once, each when it comes on screen; without it, or
  under reduced motion, every line is already there.
- `.astro/`: Astro-generated type files; tracked, see Gotchas.
- `astro.config.mjs`: CSP directives (widened to PostHog's origin only when `PUBLIC_POSTHOG_KEY` is
  set), `env.schema`, sitemap, Vercel adapter, `output: 'static'`, `trailingSlash: 'never'`,
  `build.format: 'file'`.
- `tailwind.config.ts`, `postcss.config.js`, `components.json`, `vitest.config.ts`.
- `vercel.json`: the `/go/*` redirects, the apex to `www` redirect, `/refunds` to `/terms#payments`,
  and `/legesher-for-education` to `/for/education` (permanent; the old address was shared).
  `src/lib/page-redirects.test.ts` checks the redirects within the site.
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

Summary lines to expect (counts as of 2027-01-02). They grow with new tests and shrink only when a
page, a source file or a row of button links is removed: four built-page guards run once per built
page (the analytics one once per page and Vercel product), the legal-page
guards once per document in `src/content/legal`, the runtime-secret guard once per source file
under `src/`, and the button-row guard once per row it finds.

- `npm test`: ` Test Files  47 passed (47)` then `      Tests  3011 passed (3011)` after `npm run build`; without build output the built-page guards skip by name and the lines read
  ` Test Files  41 passed | 6 skipped (47)` then `      Tests  2194 passed | 369 skipped (2563)`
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
- Fonts are Noto (Noto Sans, Noto Sans Display, Noto Sans Mono, Noto Sans Arabic), served from the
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
  extension, `.env` not ignored or tracked, or a raw bidirectional control character (U+202A to
  U+202E, U+2066 to U+2069) in any tracked text file; a test fixture writes one as an escape.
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
- `src/lib/button-rows.test.ts` reads every built page (comments removed) and holds each `<div>`
  whose only children are two or more `<a>` links carrying `whitespace-nowrap` to an unprefixed
  `flex-wrap` or `flex-col`, so the row can wrap or stack on a 320px phone; it fails if it stops
  finding the CLI page's Start Building and Read the docs row (the home page hero has one button). It does not prove a row fits (one very long
  label still overflows) and does not see buttons wrapped in another element, `<button>`s or
  `<ul>`/`<li>` rows, so a page or layout change still needs a browser check at 320 to 767px.
- `src/lib/home-page.test.ts` reads the built home page and holds its sections to their copy and
  order: the hero's paragraph, its one button and its count of supported languages (read from the
  Language Packs, never typed), the row of languages under the count (every pack once, in its own
  name with its `lang` and direction, in the list a screen reader reads; a hidden repeat for the
  loop; no control in the row, which holds still under the pointer, while the keyboard is on it and
  after a tap, and can be scrolled by hand while the keyboard or a tap holds it; still as built and
  under reduced motion; the
  count line and the names with no ground, fill, border or shadow of their own, in the strongest ink, at 4.5:1 or more
  over the hero's glow in light and dark, with the glow moved behind the foot of the window in dark under 768px), one level-1 heading and the four level-2 headings, the "Code in"
  block opening on a bold sentence and ending on one text link whose arrow a screen reader skips, each product's window built from the recordings under `src/lib/products/` with
  nothing hidden in the markup, the five rows with a heading each, and the
  closing section: its charcoal band of keys, the band's text at 7:1 or more, its one link, and
  nothing after it in `<main>`. It also holds the two sign-up labels, the header's on every
  built page and a page's own wherever it has one (the pricing page's Community and Pro cards say
  Get Started, the one named exception), and runs `public/scripts/product-demos.js` against a stand-in row to
  prove each window plays once, when it is on screen, and that reduced motion, at load or turned on
  later, leaves every line showing. It runs `public/scripts/language-row.js` the same way: the row
  is armed only where motion is welcome, a tap by finger or pen holds it and the next lets it go
  from its start, a mouse click does nothing, and the script sets no class.
- `src/lib/footer-newsletter.test.ts` reads every built page and holds the newsletter sign-up to
  the shared footer: one form on each page that has that footer, at its top, and none on the page
  with a footer of its own; no id used twice on a page; the card's words, the fields
  `public/scripts/newsletter.js` reads, the letter hidden from screen readers, placed past the end
  of the heading's last word and still under reduced motion, the confirm paragraph sized by its id
  and at 4.5:1 or more against the card in each colour it takes, a colour in the page's styles
  for every state class the script puts on the message, an error at the 14px of `text-sm`, and the
  message as one polite live region. Without build output it still runs the script against a
  stand-in page and holds each result to one write into the message after the line shown while it
  works.
- `src/styles/controls.test.ts` holds the controls to their look: 8px corners on a control and 4px on
  a piece inside one (no other corner, and no `@apply` corner utility, on a control class or a
  button variant in `globals.css`), the main action painted from `--primary` as the brand cyan with
  dark text in light, dark and on a band, coral only on Delete and the header's Get Started
  (`.btn-signup`, dark action text at 4.5:1 or more), Login as an outline, the main button's focus (its deep
  cyan edge, a transparent outline for forced colours, and the ring on a dark band and on the pale
  cyan wash, `.on-wash`), the copy button beside a command (`.btn-copy` on a secondary icon button:
  in dark no edge, face, top light or shadow, a soft face under the pointer, the secondary focus
  ring kept, light unchanged, and every `data-copy` button on a built page carrying it), and the
  reduced-motion, reduced-transparency, no-blur and more-contrast fallbacks. On every built page
  each `<button>`, `<select>` and visible `<input>` must carry a control class or sit in its named
  ledger, no control may carry a `rounded*` utility, and a button that paints its own face over a
  variant (`bg-*`) pins that face on hover and press (`hover:!bg-*`, `active:!bg-*`). In every template, no pill, square or 6px
  corner utility, with or without a variant prefix, except the round artwork it names. A page in
  its pending ledger (each entry cites a ticket) is left out until it moves, and the entry fails once
  it is no longer needed. Each built page has a cyan main button of its own, counted outside the
  header and the shared footer (whose Subscribe is on nearly every page), except the legal pages,
  whose one main action is the header's. It reads
  source and markup, so a colour or layout change still needs a browser look in light and dark.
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
  `src/lib/privacy-signals.test.ts` runs `src/lib/privacy-signals.js` against each Do Not Track
  and Global Privacy Control signal and checks that `Layout.astro` calls it from a bundled `<script>`
  (no `src`, no `is:inline`) before the two Vercel components, whose `beforeSend` hooks it sets. The
  signal cases live in `src/lib/privacy-signal-cases.ts`, shared with the built-page guard. Exercise the keyed branch locally with
  `PUBLIC_POSTHOG_KEY=phc_SENTINEL npm run build && npm test`; CI builds without a key.
- `src/lib/built-analytics-once.test.ts` reads every built page and, for Vercel Web Analytics and
  Speed Insights each, asserts that exactly one script loads the product, that it is the Astro
  component (it defines the custom element and reads the `beforeSend` hook), that the element
  appears once, and that one script sets the hook in a way no failed request can stop: inline in the
  page (no `src`, no import), allowed by its hash in `script-src`, before the component and not
  async, and, run as built, dropping every event under each signal. A separate file would fail open
  when its request fails, and an `is:inline` script with a body is not hashed by Astro, so the
  browser refuses it and the hooks stay unset. Astro bundles the layout's `<script>` only while it
  carries no attribute but `type="module"` (any other leaves the raw import in the page, unhashed),
  and inlines the bundle only while it imports nothing another script shares and stays under Vite's
  `assetsInlineLimit` (4096 bytes by default); otherwise it becomes a separate `/_astro/*.js` file.
  Either way this guard fails. A script counts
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
  prove no timer starts under reduced motion, whatever is clicked and whenever the setting changes,
  and that a pause keeps the time left so the line under the step being shown stays with the steps.
  The component takes no switches of its own: `PLAN_STEP_FLAGS` is the one way a step that is not
  live reaches a page. A switch goes on when its feature works for a customer on production: change
  `PLAN_STEP_FLAGS` and the pin in the test together. `/features` does not mount the plan steps and
  does not read the switches: it shows every plan's features from `STEPS`, built or not, and marks
  none of them as unreleased.
- The life-of-a-language page reads two generated files, so `src/lib/language-registry.test.ts`
  fails when `language-registry.json` and `pack-samples.json` stop describing the same languages
  (codes, writing direction, the words the page shows). `life-of-a-language/path.test.ts` fails on a
  pack status in the registry that no stage of the copy carries; the component also stops the build
  on one. `life-of-a-language/match.test.ts` fails when a browser language would match a pack in
  another script (`zh-TW` is not the `zh-Hans` pack) or miss one in its likely script (`zh-CN` is).
  `life-of-a-language/path.test.ts` also holds `idFromHash`: a fragment that cannot be decoded
  names no step and throws nothing.
  `life-of-a-language/copy.test.ts` holds the words: a language is asked for in the Legesher profile
  and no GitHub form is named for it, the contribution repository is never named by its old name,
  each card that states numbers says they are a first version, no plan from `PLANS` is named, no
  length of time is promised, no number of languages or packs is typed, a number of people,
  requests or reviews stands only in the reviewed and official steps, and only the computed count
  may say a language is reviewed or official. `src/lib/built-life-of-a-language.test.ts` reads the
  built page: no unfilled `{lang}`, the language count from the registry, the eight steps in order,
  the default language placed by its status in the steps and in the overview, the program in the
  language's tag and direction, every step open with the picker and its label hidden before any
  script runs, the request links equal to `LINKS.appLanguages`, every GitHub link in the
  contribution repository, the first-version line with its link in the reviewed and official steps,
  and no count of people, requests or reviews that `copy.ts` does not state in fixed words.
  The page's script is inline in the component and no test runs it. After changing it, check in a
  browser: the fold below 1024px, the picker, a link to a step, and every language at 320px.
  The thresholds on the reviewed and official cards are section 9 of the contribution repository's
  review guide (`REVIEWING.md`), which is the record. When that section changes, change `copy.ts`
  to match; nothing in this repository reads the guide.

## Gotchas

- The terminals and the example file on `/products/cli` come from `src/lib/products/cli-sessions.json`,
  which `npm run record:cli` (`scripts/record-cli-sessions.mjs`) writes by installing the pinned CLI
  with uv into a throwaway environment and running each command for real; it needs uv and the network.
  The sessions, their commands, the lines each step marks (a highlighted guard finding, a red error;
  the CLI prints no colour), the example file, each language's names for it (`NAMES`, drafted, not
  reviewed by native speakers) and the pinned `VERSION` are in `scripts/cli-sessions.spec.mjs`; at a
  CLI release, change `VERSION` there, then rerun the recorder. When a pack ships, add its row to
  `NAMES` first: the recorder stops when a pack in `pack-samples.json` has none. Each language's file
  takes its keywords from `legesher translate` and its digits from the CLI's language registry, and
  must run to the same result and pass `legesher guard`. A terminal draws every line left to right,
  as the CLI prints it, so the sessions translate into and run languages written left to right
  (Spanish and Hindi today) and the file window, which sets each version in its own direction, opens
  in one of them (`FILE_LANGUAGE`); `src/lib/products.test.ts` fails on a right-to-left letter in a
  session. The page's first terminal prints a file written in Spanish and runs it by its own name
  with `--lang es`: a session file given as `{ source, language, words }` is written by the recorder
  (keywords from `legesher translate`, then the author's names and text from `words`, `GREET_WORDS`
  in the spec, drafted, not reviewed by native speakers), and must pass `legesher guard`. A file is
  never named after its language (a language code before `.py`, after an underscore, a hyphen or a
  dot, in either case): `src/lib/file-names.test.ts` reads
  the codes from the language registry and fails on such a name in the sources, the recorders, the
  recordings, this file or a built page. The home page's CLI card has a session of its own, `card`
  (`CLI.card.session`), which the CLI page does not show: `legesher translate odd.py --to es`
  printing the file in Spanish. `legesher translate` leaves an author's own names and text as
  written, so `ODD` in the spec holds only keywords, built-in names, numbers and a one-letter name;
  `src/lib/products.test.ts` fails if a line comes back as it was given or an English word is left.
  The command is 35 characters with its prompt: the card's code is 11px below 375px wide, where the
  tile and the terminal also give up padding, so it stays on one line from 320px (from 1024 to 1145px
  wide, three cards in a row, it takes two lines, `--to es` on the second). A command in these
  windows wraps only between whole arguments: `src/lib/products/command-pieces.ts` splits it into
  pieces (an argument, or a flag with its value), `Products.astro` and `TerminalReplay.astro` draw
  each as a `.win-arg` element (`globals.css`) with the spaces between as text, and
  `product-demos.js` and `terminal-replay.js` type into those pieces; a script that writes a command
  back as plain text brings the break inside `--to es` back once the window has played. Both scripts
  keep the whole command in place while it is typed, the letters still to come see-through after the
  typed ones (`.pd-rest` on the card; the classes `invisible select-none` in the terminals, which
  have no style of their own), so a line breaks where the finished page breaks it from the first
  letter; a script that grows a piece a letter at a time drops it to the next line part way.
  `src/lib/command-pieces.test.ts` holds the pieces, the rule, the built pages and
  `terminal-replay.js`; `home-page.test.ts` holds `product-demos.js`. Those tests have no layout:
  after a change to either script, watch a terminal type in a browser at 320 and 356px. The
  terminal's caret takes no room on its line, cannot be selected, is moved to sit right after the
  last letter typed, and is back after the command once it is whole. The recorder pins the CLI, not the Language Packs, so a new recording shows what the
  newest packs print: read the diff before it is committed. Never edit the JSON by hand:
  `src/lib/products.test.ts` fails when its sessions, labels, commands, exit statuses or marked lines
  differ from the spec, a language's file lacks its names, label or result, the version differs, or a
  throwaway path shows; edited output, keywords and digits are caught only by recording again. The recorder stops instead of recording a step whose exit status or
  output differs from what its step claims, or that prints a throwaway path. A new recording can also
  stop the build: step 2's colours (`src/lib/products/highlight.ts`) line each version up with the
  English one, and a version whose words split differently (a pack word of two words, or a character
  Python does not allow in a name) fails with `The file has N tokens and its English version M, so they
  cannot be lined up` (or `Token N (...) does not line up` when the count matches but a token differs).
  Fix the tokenizer or the pack, never the recording.
- `/products/mcp` shows two recordings, and neither is edited by hand. `src/lib/products/mcp-chats.json`
  holds real conversations with an AI assistant whose only tools are the published MCP server's:
  `npm run record:mcp-chats -- --language <code>` (`scripts/record-mcp-chats.mjs`) runs the two
  requests of one language through the `claude` command line, signed in on the machine that runs it,
  and keeps the person's words, each call to the server with what the page shows of its answer, and
  the reply. It needs uv, the network and that sign-in, and it refuses another model, another tool, a
  reply without exactly one program, or a path of the machine. An assistant answers differently each
  time, so a new recording is new content: read it before it is committed.
  `src/lib/products/mcp-sessions.json` comes from `npm run record:mcp`
  (`scripts/record-mcp-sessions.mjs`), which needs no account: it reads each assistant's setup from
  the README of the pinned package and proves each one starts the server (the page shows only VS
  Code's button, under the headline, and the one command they all run, in the closing block), sends every request in
  the conversations to the server again and stops unless each answer is the recorded one, asks the
  two requests behind the page's examples, and runs every program in the conversations with the
  pinned CLI. Languages, prompts, the failing programs, the paragraph of each reply the window shows
  (`EXCERPTS`, a heading in the reply or `null` for its first paragraph) and both pinned versions are
  in `scripts/mcp-sessions.spec.mjs`; the prompts are drafted, not reviewed by native speakers. At a
  server or CLI release, change the version there and rerun `record:mcp`; when it reports an answer
  that differs, record the conversations again. A language is added in the spec (`LANGUAGES`,
  `PROMPTS`, `BROKEN`, `EXCERPTS`), then recorded with both commands. `src/lib/mcp-page.test.ts`
  fails when a recording differs from the spec, names a folder of the recording machine or lost a
  character, when a sentence the page writes about an answer is not true of it (a new kind of answer
  stops the build with `The page does not say what "..." does`), when the install button's address is
  not the recorded VS Code setup, and when the built page lacks any part of any conversation. Of an
  edited reply, the tests catch a changed program or amount; other edits, and edited program output,
  are caught only by recording again.
- The conversation window on `/products/mcp` plays only on a screen at least 1024 pixels wide whose
  visitor has not asked for reduced motion (`public/scripts/conversation.js`); everywhere else, and
  without the script, it shows the first language's two exchanges one under the other. While it
  plays, a part that has not come in is made see-through and nothing is taken out of the page, so a
  screen reader reads the whole conversation; the styles that do it are in the component, under
  `.cw[data-playing]`, inside `@media screen` so a printed page is the HTML in full. A paused window
  that is given a new language, or comes back to a wide screen, shows the first exchange finished.
  `src/lib/mcp-page.test.ts` runs the script against the built window through a stand-in page tree
  with its own clock, screen and motion setting (no browser), so a change to how the window plays is
  made with its test there. A full-page screenshot resizes the screen and restarts the window, so
  capture a playing window with a tall screen or by element.
- The windows on `/products/api` come from `src/lib/products/api-requests.json`, which
  `npm run record:api` (`scripts/record-api-requests.mjs`) writes by sending each request to the
  Legesher Bridge API in production and keeping the reply; it needs the network and nothing else.
  The recorder sends no key and reads no environment variable, and it records no headers, so no key
  can reach the file. The requests, their order, how each body is built (the checked file is the
  translated file from the reply before it, without its first colon) and what each reply must show
  are in `scripts/api-requests.spec.mjs`; the recorder stops instead of recording a status or a
  reply that differs from what its step says. Rerun it when the API or a Language Pack changes, and
  never edit the JSON by hand: `src/lib/products-requests.test.ts` fails when the requests, labels,
  addresses, statuses or bodies differ from the spec, a reply no longer shows what its step says, a
  field other than the request and its reply is present, or anything reads as a key; an edited word
  inside a reply is caught only where a later request is built from it, so record again. The command
  in the copy box is written from the recorded first request (`curlFor` in `src/lib/products/api.ts`)
  with the key as the variable the docs use. The page names usage in the pricing page's words, read
  from `PLANS`, and says no price, no limit and no paid mode. The same test file holds its own
  sentences, its title and its descriptions to that: a list of words they may not use, no number but
  the count of languages, and the word "usage" only in the pricing page's phrases. A claim worded
  around all three still needs a reader.
  Code in a window is coloured by lining it up with its English text (`highlight.ts`), so a reply
  whose words split differently stops the build, as on `/products/cli`.
- The Noto fonts are served from the site: `src/styles/globals.css` imports the
  `@fontsource-variable` packages (exact-pinned), and the families are named `Noto Sans Variable`,
  `Noto Sans Display Variable`, `Noto Sans Arabic Variable` and `Noto Sans Mono Variable`. The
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
  example file of the plan steps, and writes what it printed (each localized file is what
  `legesher translate` printed to standard output, so no second file is written or named). It reads the CLI version, the Python
  version and `PACKAGES` (the packages the CLI brings, the Language Packs among them, which the CLI
  accepts at any release below 1.0) from `src/lib/features/example-recording.mjs`, the one place both
  recorders take them from, and the file names every Legesher package the run used. Raise them there and
  run both recorders at each release; never edit the file by hand. A word of the example that the CLI
  writes differently then fails `plan-steps.test.ts` until `plan-steps-file.mjs` follows.
- `src/lib/features/example.recorded.json` is generated: `npm run record:features`
  (`scripts/record-feature-example.mjs`) installs the CLI and the package releases pinned in
  `src/lib/features/example-recording.mjs` with `uv`, localizes the plan steps' example file into each
  recorded language, runs it with native digits where the script has them, and runs it with the
  mistake of the error steps, which must fail as the page says (its numbers typed in the script's own
  digits too, so the quoted line matches the editor). Never edit it by hand. A change to
  `plan-steps-file.mjs` needs both recordings run again (`record:plan-steps`, then `record:features`).
  `src/lib/features/model.test.ts` fails until every word of your own code a plan localizes reads in
  every page language, so a new recorded language needs its words in `example.ts` first.
- `src/lib/home-example.recorded.json`, the home page's window, is generated: `npm run record:home`
  (`scripts/record-home-example.mjs`) installs the CLI and the package releases pinned in
  `src/lib/home-example-file.mjs` with `uv`, puts the Language Packs' words into the file in each
  language, types its numbers and commas in the language's own characters where it has them, and runs
  every version with the command the page shows under it. Raise the pins there and rerun it at each
  release; never edit the JSON by hand. The names, texts and comment are in `WORDS` in the same file,
  drafted and not yet reviewed by native speakers: a change to one needs a new recording, and the recorder
  stops when a name is a word the language's pack uses. `src/lib/home-example.test.ts` fails when the page and the
  recording differ, a word is left in English, a number is missing or in the wrong digits, or the
  versions no longer have the same pieces on each line, which `code-morph.js` needs. A line longer than
  its language's longest today fails there too: look at the window at 320px wide in a browser, where the
  text is smallest, before raising that language's number in the test.
- The `/go/*` short links in `vercel.json` are static JSON and cannot import `src/lib/links.ts`.
  Update both when a link rotates; the parity test catches a miss.
- `output: 'static'` is the default for every page. A route that needs the server must opt out
  with `export const prerender = false`, and the sitemap then excludes it automatically.
- `astro check` prints hints (33 at the time of writing); only errors fail the command.
