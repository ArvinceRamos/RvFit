export const foodRoles = ["protein", "carb", "fat", "vegetable", "fruit", "other"] as const;
export const preparationStates = ["raw", "cooked", "other"] as const;

export type FoodRole = (typeof foodRoles)[number];
export type PreparationState = (typeof preparationStates)[number];

export const roleLabels: Record<FoodRole, string> = {
  protein: "Protein",
  carb: "Carb",
  fat: "Fat",
  vegetable: "Vegetable",
  fruit: "Fruit",
  other: "Other",
};

export const stateLabels: Record<PreparationState, string> = {
  raw: "Raw",
  cooked: "Cooked",
  other: "Other",
};

type FoodKind = { preparation_state: PreparationState; own?: boolean };

/** "Raw" or "Cooked". An own food has no such record, so it says whose it is. */
export function foodState(food: FoodKind): string {
  return food.own ? "Your food" : stateLabels[food.preparation_state];
}

/** The line under a food's name in a list: "Protein · Cooked", or "Your food". */
export function foodKind(food: FoodKind & { role: FoodRole }): string {
  return food.own ? foodState(food) : `${roleLabels[food.role]} · ${foodState(food)}`;
}

export type FoodFilters = {
  q: string;
  role: FoodRole | null;
  state: PreparationState | null;
  limit: number;
};

export const foodPageSize = 20;
const maxFoodLimit = 500;

const maxSearchLength = 60;

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function readFoodFilters(params: Record<string, string | string[] | undefined>): FoodFilters {
  const role = firstValue(params.role);
  const state = firstValue(params.state);
  return {
    q: firstValue(params.q).trim().slice(0, maxSearchLength),
    role: (foodRoles as readonly string[]).includes(role) ? (role as FoodRole) : null,
    state: (preparationStates as readonly string[]).includes(state) ? (state as PreparationState) : null,
    limit: readLimit(firstValue(params.limit)),
  };
}

function readLimit(value: string): number {
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < foodPageSize) return foodPageSize;
  return Math.min(limit, maxFoodLimit);
}

export function foodsHref(filters: FoodFilters, limit: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.role) params.set("role", filters.role);
  if (filters.state) params.set("state", filters.state);
  params.set("limit", String(limit));
  return `/foods?${params.toString()}`;
}

// Search text without a simple plural ending on its last word, so "eggs" finds "Egg" and "berry" finds
// "Strawberries" ("berr" is in both). Only shortens the text, so anything the full text matched still matches.
export function searchStem(query: string): string {
  const text = query.trim().toLowerCase();
  const word = text.match(/[a-z]+$/)?.[0] ?? "";
  if (word.length < 4) return text;
  const head = text.slice(0, text.length - word.length);
  let stem = word;
  if (word.endsWith("ies")) stem = word.slice(0, -3);
  else if (/[^aeiou]y$/.test(word)) stem = word.slice(0, -1);
  else if (/(oes|ches|shes|sses|xes)$/.test(word)) stem = word.slice(0, -2);
  else if (/[^su]s$/.test(word) && !word.endsWith("is")) stem = word.slice(0, -1);
  return head + stem;
}

// Type-ahead matches: names starting with the text first, then words starting with it, then any match.
// Plural endings are ignored (see searchStem).
export function suggestFoods<T extends { name: string }>(foods: T[], query: string, limit = 8): T[] {
  const text = searchStem(query);
  if (!text) return [];
  const ranked: { food: T; rank: number }[] = [];
  for (const food of foods) {
    const name = food.name.toLowerCase();
    const index = name.indexOf(text);
    if (index === -1) continue;
    const rank = index === 0 ? 0 : /[^a-z0-9]/.test(name[index - 1]) ? 1 : 2;
    ranked.push({ food, rank });
  }
  ranked.sort((a, b) => a.rank - b.rank || a.food.name.localeCompare(b.food.name));
  return ranked.slice(0, limit).map((entry) => entry.food);
}

// Letters to change, add or remove to turn one word into the other.
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 3);

/**
 * The closest foods when suggestFoods finds none: the words in another order ("white rice"), only some of
 * them ("chicken adobo"), or a small typo ("chiken"). Foods matching more of the words come first.
 */
export function nearestFoods<T extends { name: string }>(foods: T[], query: string, limit = 5): T[] {
  const wanted = words(query).map(searchStem);
  const ranked = foods.flatMap((food) => {
    const name = words(food.name);
    let score = 0;
    for (const word of wanted) {
      if (name.some((part) => part.startsWith(word))) score += 1;
      else if (word.length >= 4 && name.some((part) => editDistance(searchStem(part), word) <= (word.length >= 8 ? 2 : 1))) score += 0.5;
    }
    return score > 0 ? [{ food, score }] : [];
  });
  ranked.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));
  // Foods that match fewer words than the best one are noise.
  return ranked.filter((entry) => entry.score === ranked[0].score).slice(0, limit).map((entry) => entry.food);
}

// Escapes the characters that act as wildcards in a Postgres LIKE pattern.
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

// Missing fiber is shown as "Not listed", never as 0 g.
export function formatFiber(value: number | null): string {
  return value === null ? "Not listed" : `${value.toFixed(1)} g`;
}

export function formatMeasures(measures: { label: string; grams: number }[]): string {
  return measures.map((measure) => `${measure.label} (${measure.grams} g)`).join("; ");
}
