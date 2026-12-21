// The localization features of /features, as groups. A group's plan steps (by
// id, from src/lib/plan-steps.ts) give its plan and the elements its list
// shows; its line is what the pop-up of one of its words says it does.
// src/lib/features/model.test.ts holds the groups to the plan steps and the
// feature table.
import { COMPARE } from '../pricing';

export type FeatureGroup = {
  /** The pop-up's id on /features (`pop-<slug>`). */
  slug: string;
  name: string;
  /** The plan steps the group covers, by id, in order. Its plan and its rows of the feature table come from them. */
  steps: readonly string[];
  /** What the group does, in one line. */
  text: string;
};

/** A row's short description in the feature table, so the page says what the table says. */
const detail = (feature: string) => {
  const row = COMPARE.groups.flatMap((group) => group.rows).find((entry) => entry.feature === feature);
  if (!row) throw new Error(`features: no row named "${feature}" in COMPARE`);
  return row.detail;
};

/** Every group, in the order of the plan steps. Together they cover each plan step that is a feature once. */
export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    slug: 'reserved-words',
    name: 'Reserved words',
    steps: ['keywords', 'built-in-functions', 'exception-names', 'implicit-parameters'],
    text: "Python's keywords, built-in functions and exception names, in your language.",
  },
  {
    slug: 'native-digits',
    name: 'Native digits',
    steps: ['native-digits'],
    text: detail('Native digits'),
  },
  {
    slug: 'error-messages',
    name: 'Error messages',
    steps: ['error-messages'],
    text: detail('Error messages'),
  },
  {
    slug: 'enhanced-mode',
    name: 'Enhanced mode',
    steps: ['identifier-names', 'comments', 'docstrings'],
    text: 'Your identifier names, comments and docstrings.',
  },
  {
    slug: 'organization-registry',
    name: 'Organization registry',
    steps: ['organization-registry'],
    text: detail('Organization registry configuration'),
  },
  {
    slug: 'legesher-map',
    name: 'Legesher Map',
    steps: ['package-vocabulary', 'shared-code-dictionary'],
    text: detail('Shared code dictionary'),
  },
];
