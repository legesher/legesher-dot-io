// The shape every feature page fills in (CORE-3092).
// src/components/feature/FeaturePage.astro lays it out; one content file per
// page (src/lib/features/reserved-words.ts) holds the words that are the
// page's own. What a page says about plans, feature numbers and feature names
// is not typed here: it is read from the plan steps (src/lib/plan-steps.ts)
// and the feature table (COMPARE in src/lib/pricing.ts), by the ids of the
// steps the page is about. Every localized word comes from a recording of the
// published CLI (src/lib/features/example.recorded.json), never from a content
// file. (The plan steps mount in the hero is the component's own markup and
// the one exception; see the template's header.)
import type { PlanKey } from '../plan-steps';

export interface Link {
  label: string;
  href: string;
}

/**
 * One group of features that has, or will have, a page of its own. The plan,
 * the feature numbers and the rows of the feature table all come from its
 * steps.
 */
export interface FeatureEntry {
  /** The address under /features/. */
  slug: string;
  name: string;
  /** The plan steps the group covers, by id, in order. */
  steps: readonly string[];
  /** One sentence for a card or a list entry that names the group. */
  text: string;
}

/** How a page ends: a command to try, or a conversation with sales. */
export type CallToAction =
  | {
      kind: 'command';
      heading: string;
      terminal: {
        title: string;
        /** The recorded language whose `legesher translate` run the terminal shows. */
        language: string;
        link: Link;
      };
      browser: { title: string; text: string; link: Link };
    }
  | { kind: 'contact'; heading: string; text: string; link: Link };

export interface FeaturePage {
  /** The slug of the page's entry in FEATURE_CATALOG. */
  slug: string;
  meta: { title: string; description: string };
  /** The headline, line by line: each entry is a line of its own on every screen. Read together they are one sentence. */
  headline: readonly string[];
  lead: string;
  /** The two buttons under the lead. Each points at a section of the page. */
  actions: readonly [Link, Link];
  /** The plan step the hero opens on, before the page's features: the file as written. */
  opening: string;
  /** The languages of the page, by code. The first is the language the file is written in. */
  languages: readonly string[];
  /** The language the views open in: the one the plan steps play. */
  shown: string;
  /** The hover view: a run of lines of the file (counted from 1), and what the plan leaves as written. */
  find: { heading: string; lead: string; lines: readonly [number, number]; kept: string };
  /** The before and after: a run of lines of the file, as `legesher translate` prints them. */
  compare: { heading: string; lead: string; lines: readonly [number, number] };
  /** Which plans include the page's features. features.test.ts holds `includedIn` to the feature table. */
  plans: { heading: string; text: string; includedIn: readonly PlanKey[]; link: Link };
  cta: CallToAction;
}
