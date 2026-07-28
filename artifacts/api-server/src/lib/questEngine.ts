/**
 * Quest generation + scoring engine.
 *
 * MVP IMPLEMENTATION NOTE: there is no LLM API key configured yet, so both
 * suggestion/checkpoint generation and OES scoring run on a deterministic,
 * heuristic implementation instead of a real model call. Everything in this
 * file is written behind the same two function signatures
 * (`generateSuggestions` / `generateCheckpoints` / `scoreQuest`) so swapping
 * in a real LLM later is a drop-in replacement of the function bodies, not a
 * rewrite of any caller. To wire in a real model: set QUEST_ENGINE_API_KEY
 * in the environment and replace the body of each function below with the
 * actual model call — do not hardcode a key here.
 *
 * Resolved product decisions this file implements:
 *  - Suggestion mapping: "category-weighted tags" (framework section 12,
 *    resolved) — questionnaire answers bias which category's quests surface
 *    more often, rather than a fixed personality archetype or raw prompt
 *    passthrough.
 *  - OES: novelty/effort/specificity/locality are weighted EQUALLY into a
 *    single 0-100 number. No tier label is derived or shown.
 */

export type QuestCategory = "outdoors" | "creative" | "random";

export interface QuestTemplate {
  name: string;
  category: QuestCategory;
  checkpoints: string[];
  total_seconds: number;
}

/**
 * Curated example quests — includes the three canonical examples from the
 * approved SideQuest UX explorations doc, plus a few more per category for
 * variety. This is the Phase 2 stand-in for an LLM-generated suggestion.
 */
const TEMPLATE_BANK: QuestTemplate[] = [
  {
    name: "Sketch three strangers at a café without them noticing",
    category: "creative",
    checkpoints: ["Find your first subject", "Sketch #2", "Sketch #3"],
    total_seconds: 3600,
  },
  {
    name: "Take one photo a stranger would stop scrolling for",
    category: "creative",
    checkpoints: ["Scout a location", "Take the shot", "Caption it honestly"],
    total_seconds: 2700,
  },
  {
    name: "Write a tiny poem about the first thing that annoys you today",
    category: "creative",
    checkpoints: ["Notice the annoyance", "Write the poem"],
    total_seconds: 1200,
  },
  {
    name: "Walk to a neighborhood you've never set foot in",
    category: "outdoors",
    checkpoints: ["Leave your usual radius", "Find a new corner"],
    total_seconds: 2700,
  },
  {
    name: "Find the highest point you can reach on foot before breakfast",
    category: "outdoors",
    checkpoints: ["Start the climb", "Reach the top", "Capture the view"],
    total_seconds: 5400,
  },
  {
    name: "Sit somewhere outside with no phone for 20 minutes",
    category: "outdoors",
    checkpoints: ["Pick your spot", "Prove you survived it"],
    total_seconds: 1800,
  },
  {
    name: "Let a coin flip decide every turn for one hour",
    category: "random",
    checkpoints: ["First flip", "Second flip", "Third flip", "Final flip"],
    total_seconds: 3600,
  },
  {
    name: "Order the weirdest thing on the menu",
    category: "random",
    checkpoints: ["Find the weirdest item", "Order and eat it"],
    total_seconds: 2700,
  },
  {
    name: "Ask a stranger for a restaurant recommendation and go eat there",
    category: "random",
    checkpoints: ["Ask a stranger", "Go eat there"],
    total_seconds: 4500,
  },
];

interface QuestionnaireProfile {
  q1?: string;
  q2?: string;
  q3?: string[];
  [key: string]: unknown;
}

/**
 * Category-weighted tags: maps the Phase 1 draft questionnaire's answers
 * (q1 single-select "ideal Saturday", q2 single-select "when you're out...",
 * q3 multi-select interest chips) to a weight per quest category. Answers
 * that don't map cleanly to a solo-quest category (e.g. "Social", "Hanging
 * out with people" — those relate to together-mode, not built until Phase 4)
 * are simply not counted.
 *
 * This mapping is a first pass — the resolved decision was the *mechanism*
 * (category-weighted tags), not these exact weights. Tune freely as real
 * completion/engagement data comes in.
 */
export function computeCategoryWeights(
  profile: QuestionnaireProfile | null | undefined,
): Record<QuestCategory, number> {
  const weights: Record<QuestCategory, number> = {
    outdoors: 1,
    creative: 1,
    random: 1,
  };
  if (!profile) return weights;

  const bump = (cat: QuestCategory, amount: number) => {
    weights[cat] += amount;
  };

  switch (profile.q1) {
    case "Exploring somewhere new":
      bump("outdoors", 0.6);
      break;
    case "Making something with my hands":
      bump("creative", 0.6);
      break;
    case "A lazy day at home":
      bump("random", 0.2);
      break;
    default:
      break;
  }

  switch (profile.q2) {
    case "Discover a hidden gem":
      bump("outdoors", 0.4);
      break;
    case "Try something I've never eaten":
      bump("random", 0.4);
      break;
    case "Get some exercise":
      bump("outdoors", 0.4);
      break;
    case "Take photos of interesting things":
      bump("creative", 0.4);
      break;
    default:
      break;
  }

  const chipMap: Record<string, Partial<Record<QuestCategory, number>>> = {
    Outdoors: { outdoors: 1 },
    Fitness: { outdoors: 0.5 },
    "Local History": { outdoors: 0.5 },
    Creative: { creative: 1 },
    Photography: { creative: 0.7 },
    "Food & Drink": { random: 0.3, creative: 0.3 },
    "Random / Spontaneous": { random: 1 },
    // "Social" intentionally omitted — relates to together-mode (Phase 4).
  };

  for (const chip of profile.q3 ?? []) {
    const bumps = chipMap[chip];
    if (!bumps) continue;
    for (const [cat, amount] of Object.entries(bumps) as [
      QuestCategory,
      number,
    ][]) {
      bump(cat, amount);
    }
  }

  return weights;
}

function weightedSample<T>(
  items: T[],
  weightOf: (item: T) => number,
  count: number,
): T[] {
  const pool = [...items];
  const picked: T[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const weights = pool.map(weightOf);
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (; idx < weights.length; idx++) {
      r -= weights[idx]!;
      if (r <= 0) break;
    }
    idx = Math.min(idx, pool.length - 1);
    picked.push(pool[idx]!);
    pool.splice(idx, 1);
  }
  return picked;
}

/**
 * Returns ~3 suggested quests, biased toward the user's highest-weighted
 * categories, while still favoring category variety (framework section 5.1:
 * "category variety").
 */
export function generateSuggestions(
  profile: QuestionnaireProfile | null | undefined,
  count = 3,
): QuestTemplate[] {
  const weights = computeCategoryWeights(profile);

  // First pass: sample one template per distinct category, weighted by
  // category score, to guarantee variety when possible.
  const byCategory = new Map<QuestCategory, QuestTemplate[]>();
  for (const t of TEMPLATE_BANK) {
    const list = byCategory.get(t.category) ?? [];
    list.push(t);
    byCategory.set(t.category, list);
  }

  const categories = Array.from(byCategory.keys());
  const orderedCategories = weightedSample(
    categories,
    (c) => weights[c],
    Math.min(count, categories.length),
  );

  const results: QuestTemplate[] = [];
  for (const cat of orderedCategories) {
    const options = byCategory.get(cat) ?? [];
    const [pick] = weightedSample(options, () => 1, 1);
    if (pick) results.push(pick);
  }

  // If we still need more (count > distinct categories available), fill
  // from the full bank weighted by category.
  while (results.length < count) {
    const remaining = TEMPLATE_BANK.filter((t) => !results.includes(t));
    if (remaining.length === 0) break;
    const [pick] = weightedSample(remaining, (t) => weights[t.category], 1);
    if (!pick) break;
    results.push(pick);
  }

  return results;
}

const GENERIC_CHECKPOINT_TEMPLATES: Record<QuestCategory, string[]> = {
  outdoors: ["Head out", "Reach the spot", "Capture the moment"],
  creative: ["Gather what you need", "Make the thing", "Step back and look at it"],
  random: ["Take the first step", "Follow through", "See it to the end"],
};

/**
 * Generates 2-4 checkpoint prompts for a self-authored quest. If the name
 * closely matches a known template, reuse its checkpoints; otherwise fall
 * back to a generic category-shaped checklist.
 */
export function generateCheckpoints(
  name: string,
  category: string,
): string[] {
  const normalizedName = name.trim().toLowerCase();
  const match = TEMPLATE_BANK.find(
    (t) => t.name.toLowerCase() === normalizedName,
  );
  if (match) return match.checkpoints;

  const cat: QuestCategory =
    category === "outdoors" || category === "creative" || category === "random"
      ? category
      : "random";
  return GENERIC_CHECKPOINT_TEMPLATES[cat];
}

export interface ScoreBreakdown {
  novelty: number;
  effort: number;
  specificity: number;
  locality: number;
  value: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Heuristic OES scorer. Equal-weighted average of the four sub-scores per
 * the resolved decision (no weighting toward novelty/effort, no tier label
 * — callers only surface the number + breakdown bars).
 */
export function scoreQuest(input: {
  category: string;
  checkpointCount: number;
  caption: string;
  breakdownText?: string | null;
  location?: string | null;
}): ScoreBreakdown {
  const categoryBase: Record<string, number> = {
    random: 82,
    creative: 76,
    outdoors: 70,
  };
  const base = categoryBase[input.category] ?? 72;

  const captionWords = input.caption.trim().split(/\s+/).filter(Boolean);
  const uniqueRatio =
    captionWords.length > 0
      ? new Set(captionWords.map((w) => w.toLowerCase())).size /
        captionWords.length
      : 0;

  const novelty = clamp(
    base + uniqueRatio * 15 + (Math.random() * 10 - 5),
    30,
    98,
  );

  const effort = clamp(
    50 + input.checkpointCount * 8 + Math.min(captionWords.length, 30),
    30,
    98,
  );

  const specificity = clamp(
    30 + Math.min(captionWords.length * 2.5, 40) +
      (input.breakdownText ? 25 : 0),
    20,
    98,
  );

  const locality = clamp(input.location ? 88 : 45, 15, 98);

  const value = Math.round((novelty + effort + specificity + locality) / 4);

  return {
    novelty: Math.round(novelty),
    effort: Math.round(effort),
    specificity: Math.round(specificity),
    locality: Math.round(locality),
    value,
  };
}
