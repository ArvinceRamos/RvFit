// A meal's name is what is in it: "Oats, banana, Greek yogurt". Used on Today and Food, web and phone.

// Food names that keep their capital in the middle of a sentence.
const properWord = /^(Greek|Brussels)\b/;
const shownFoods = 3;

/** The everyday part of a food's name: "Chicken breast, roasted" is "Chicken breast", "Milkfish (bangus), cooked" is "Milkfish". */
export function shortFoodName(name: string): string {
  // A user's own food can be called anything, also "(leftovers)".
  return name.split(",")[0].replace(/\s*\(.*$/, "").trim() || name;
}

/** Empty when the meal has no foods; the caller then shows its label. own: the user's own food keeps the user's capitals. */
export function mealName(items: readonly { name: string; own?: boolean }[]): string {
  // "Rice, white" and "Rice, brown" are both "Rice", so it is said once.
  const own = new Set(items.filter((item) => item.own).map((item) => shortFoodName(item.name)));
  const names = [...new Set(items.map((item) => shortFoodName(item.name)))].map((name, index) =>
    index === 0 || own.has(name) || properWord.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1),
  );
  const more = names.length - shownFoods;
  // One food more is named: "and 1 more" is no shorter.
  return more > 1 ? `${names.slice(0, shownFoods).join(", ")} and ${more} more` : names.join(", ");
}
