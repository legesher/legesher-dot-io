// The shape every feature page fills in (CORE-3092).
// src/components/feature/FeaturePage.astro lays it out; one content file per
// page (src/lib/features/reserved-words.ts) holds the words that are the
// page's own. What a page says about plans, feature numbers and feature names
// is not typed here: it is read from the plan steps (src/lib/plan-steps.ts)
// and the feature table (COMPARE in src/lib/pricing.ts), by the ids of the
// steps the page is about. No localized word is typed in a content file: a
// word of the packs comes from a recording of the published CLI
// (src/lib/features/example.recorded.json), and a word of your own code from
// the example file (src/lib/plan-steps-file.mjs), where it was written by
// hand. (The plan steps mount in the hero is the component's own markup; see
// the template's header.)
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

/**
 * Whether a customer can use the page's features today. A page that is not
 * released says so beside its plan and in its last section, offers one
 * action, Contact Sales, mounts no plan steps, and makes no claim that the
 * feature can be used (CORE-3095). Each state has its own words; a page that
 * may be drawn in either holds both.
 */
export type Availability = 'live' | 'not-released';

/** How a live page ends: a command to try, or an account to create. */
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
  | { kind: 'account'; heading: string; text: string; actions: readonly [Link, Link] };

/** The words of a page that depend on whether its features can be used. */
export interface StateWords {
  meta: { title: string; description: string };
  lead: string;
  /** Under the plans heading: which plans the features belong to, in a sentence. */
  plansText: string;
  /** Said once, beside the file, when the page shows example words that were written by hand. */
  byHand?: string;
}

export interface FeaturePage {
  /** The slug of the page's entry in FEATURE_CATALOG. */
  slug: string;
  /** The headline, line by line: each entry is a line of its own on every screen. Read together they are one sentence. */
  headline: readonly string[];
  availability: Availability;
  /**
   * The page as a customer can use its features: its words, the plan steps in
   * its hero (`opening` is a step to show before the page's own, the file as
   * written; without it the steps open on the file as the plans before them
   * leave it), the two buttons under the lead, and how the page ends.
   */
  live?: StateWords & { hero: { kind: 'steps'; opening?: string }; actions: readonly [Link, Link]; cta: CallToAction };
  /**
   * The page while its features are not released: its words, a hero that
   * plays nothing ('file' is the page's own file view, in the language it
   * opens in; 'view' is a picture of the page's own, passed to the template's
   * `hero` slot), and how to ask for the features. Contact Sales is then the only action on
   * the page; `contact` holds the subject of the mail and the words of the
   * last section. No word of the other state is shown.
   */
  notReleased?: StateWords & { hero: { kind: 'file' } | { kind: 'view' }; contact: { subject: string; heading: string; text: string } };
  /** The languages of the page, by code. The first is the language the file is written in. */
  languages: readonly string[];
  /** The language the views open in: the one the plan steps play. */
  shown: string;
  /**
   * The hover view: a run of lines of the file (counted from 1). `kept` says
   * what the plan leaves as written. A page whose features are not single
   * words of the file has no hover view: it draws sections of its own through
   * the template's `sections` slot, and its hero is a picture (CORE-3097).
   */
  find?: { heading: string; lead: string; lines: readonly [number, number]; kept?: string };
  /** The before and after: a run of lines of the file. */
  compare?: { heading: string; lead: string; lines: readonly [number, number] };
  /**
   * Which plans include the page's features. features.test.ts holds
   * `includedIn` to the feature table. `alsoRow` names another row of the
   * table to quote under a plan below the page's own, where that row gives the
   * plan a part of the feature.
   */
  plans: { heading: string; includedIn: readonly PlanKey[]; link: Link; alsoRow?: string };
}
