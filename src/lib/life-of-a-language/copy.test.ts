import { describe, expect, it } from 'vitest';
import registry from '../language-registry.json';
import { PLANS } from '../pricing';
import { en, type Copy } from './copy';

// The words of the "life of a language" page. The page renders whatever this
// object holds, so the rules the page depends on are checked here.

/** Every string the copy can render, with its path. Functions are called with sample counts. */
function strings(value: unknown, path = 'en'): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    return [0, 1, 2, 8].flatMap((n) => strings((value as (...a: number[]) => unknown)(n, 8), `${path}(${n})`));
  }
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`));
  }
  return [];
}

const all = strings(en);

describe('the stages', () => {
  it('are eight, with unique ids', () => {
    expect(en.stages).toHaveLength(8);
    expect(new Set(en.stages.map((s) => s.id)).size).toBe(8);
  });

  it.each(en.stages.map((s) => [s.id, s] as const))('%s answers what happens, who does it and what you can do', (_, stage) => {
    for (const field of ['title', 'lead', 'what', 'who', 'you'] as const) {
      expect(stage[field].trim(), field).not.toBe('');
    }
  });

  it.each(Object.keys(en.tiers))('the %s tier belongs to exactly one stage', (tier) => {
    expect(en.stages.filter((s) => s.tier === tier)).toHaveLength(1);
  });
});

describe('the words', () => {
  it('hold no em dash or en dash', () => {
    const dashed = all.filter(([, text]) => /[\u2013\u2014]/.test(text)).map(([path]) => path);
    expect(dashed).toEqual([]);
  });

  it('never type a number of languages or packs; the page computes it from the registry', () => {
    const fixed = all.filter(([path]) => !path.includes('('));
    const typed = fixed.filter(([, text]) => /\b\d[\d,]*\s+(?:languages?|(?:language\s+)?packs?)\b/i.test(text));
    expect(typed.map(([path]) => path)).toEqual([]);
    // The computed line is the one place a count appears, and it reads the registry.
    expect(en.panels.experimental.packs(registry.languages.length)).toContain(String(registry.languages.length));
  });

  it('name only the contact addresses the site uses', () => {
    const addresses = all.flatMap(([, text]) => text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []);
    for (const address of addresses) {
      expect(['support@legesher.com', 'contribute@legesher.com', 'hello@legesher.com']).toContain(address);
    }
  });

  it('use the three public tier names', () => {
    const names = Object.values(en.tiers).map((t: Copy['tiers'][keyof Copy['tiers']]) => t.name);
    expect(names).toEqual(['Experimental', 'Reviewed', 'Official']);
  });
});

// What the page may not say, whatever else changes in the words.
describe('what the words leave out', () => {
  const askedFor = [
    ...strings(en.stages.find((s) => s.id === 'asked-for')),
    ...strings(en.panels.askedFor),
    ...strings(en.start.cards[0]),
  ];

  it('asks for a language in the Legesher profile, and names no GitHub form for it', () => {
    expect(askedFor.length).toBeGreaterThan(8);
    expect(askedFor.map(([, text]) => text).join(' ')).toMatch(/\bLegesher profile\b/);
    expect(askedFor.filter(([, text]) => /github|\bissues?\b|\bforms?\b/i.test(text)).map(([path]) => path)).toEqual([]);
  });

  it('names the contribution repository nowhere by its old name', () => {
    expect(all.filter(([, text]) => /language-packs/i.test(text)).map(([path]) => path)).toEqual([]);
  });

  // The numbers are section 9 of the review guide, which calls them a first
  // version. Each card that states numbers says so beside them.
  it.each(['reviewed', 'official'] as const)('marks the numbers of the %s card as a first version', (card) => {
    const panel = en.panels[card];
    expect(panel.rules.some(([n]) => /\d/.test(n)), 'the card states numbers').toBe(true);
    expect(panel.firstVersion).toMatch(/\bfirst version\b/);
    expect(panel.firstVersion).toMatch(/\bcan change\b/);
    expect(panel.firstVersionCta.trim()).not.toBe('');
  });

  it('names no plan', () => {
    // One entry can hold two names ("Team and Enterprise"); each is a plan name.
    const plans = PLANS.flatMap((plan) => plan.name.split(/\s+and\s+/));
    expect(plans.length).toBeGreaterThan(PLANS.length);
    const named = all.filter(([, text]) => plans.some((plan) => new RegExp(`\\b${plan}\\b`).test(text)));
    expect(named.map(([path]) => path)).toEqual([]);
  });

  it('promises no time: no number of minutes, hours, days, weeks or months', () => {
    const timed = all.filter(([, text]) =>
      /\b(?:\d+|one|two|three|four|five|six|seven|ten|a few|several)\s+(?:business\s+|working\s+)?(?:minutes?|hours?|days?|weeks?|months?)\b|\bwithin\s+(?:a|an|the)\s+(?:hour|day|week|month)\b/i.test(text),
    );
    expect(timed.map(([path]) => path)).toEqual([]);
  });

  // The page has no source yet for how many people asked for a language or how
  // many reviews it has. A number of people or reviews is a threshold of the
  // review guide, so it may stand only in the reviewed and official steps.
  it('states a number of people, requests or reviews only where the thresholds are', () => {
    const count =
      /\b(?:\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|(?:dozens|hundreds|thousands)\s+of)\s+(?:[a-z]+\s+){0,2}(?:people|persons|speakers|requests|reviews|reviewers|contributors|votes|endorsements)\b/i;
    const thresholdSteps = en.stages.flatMap((s, i) => (s.tier === 'reviewed' || s.tier === 'official' ? [`en.stages[${i}].`] : []));
    const allowed = [...thresholdSteps, 'en.panels.reviewed.', 'en.panels.official.'];
    expect(thresholdSteps).toHaveLength(2);
    const stated = all.filter(([, text]) => count.test(text));
    expect(stated.length, 'the copy states thresholds in words').toBeGreaterThanOrEqual(2);
    expect(stated.filter(([path]) => !allowed.some((prefix) => path.startsWith(prefix))).map(([path]) => path)).toEqual([]);
  });

  // Every pack is experimental until its speakers review it. Only the
  // computed lines may say a language is reviewed or official, and they say
  // it of a count the page reads from the registry.
  it('says no language is reviewed or official except through the computed count', () => {
    const computed = /^en\.panels\.(?:reviewed|official)\.(?:none|some\(\d+\))$/;
    // "until it is reviewed again" is about a word that went back, not a status held today.
    const claim = /\b(?:is|are|became|becomes|(?:has|have)\s+become)\s+(?:now\s+|already\s+)?(?:an?\s+|the\s+)?(?:reviewed|official)\b(?!\s+again)/i;
    expect(all.filter(([path]) => computed.test(path)).length).toBeGreaterThanOrEqual(8);
    expect(all.filter(([path, text]) => !computed.test(path) && claim.test(text)).map(([path]) => path)).toEqual([]);
    for (const card of ['reviewed', 'official'] as const) {
      expect(en.panels[card].none).toMatch(new RegExp(`^No language is ${card} yet\\.$`));
      expect(en.panels[card].some(1)).toMatch(new RegExp(`^1 language is ${card}\\.$`));
      expect(en.panels[card].some(3)).toMatch(new RegExp(`^3 languages are ${card}\\.$`));
    }
  });
});
