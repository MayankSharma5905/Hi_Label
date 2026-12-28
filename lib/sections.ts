/**
 * Splits packet text into its ingredient list (with allergen statements), nutrition table and the rest.
 * Without this, a recipe on a masala box ("add ghee") or a table row ("Sugars 0 g") looks like an ingredient.
 */
const HEADINGS =
  /(?<list>\bingr[eé]dients?\b|सामग्री|घटक|अवयव|तत्(?:त्)?व\s*[:：])|(?<allergen>\b(?:may\s+)?contains?\b|\ballerg(?:y|ens?)\b)|(?<nutrition>\bnutrition(?:al)?\b|\btypical values\b|\bapprox(?:imate|\.)? values\b|\bcalculated (?:on|in)\b|\bbasis of\b|\bper serv(?:e|ing)\b|पोषण)|(?<rest>\brecipes?\b|\bdirections?\b|\bmethod\b|\bhow to (?:use|cook|prepare)\b|\bcooking\b|\bpreparation\b|\bserving suggestion|\bstor(?:e in|e at|age)\b|\bkeep (?:in|under|refrigerated|the)\b|\bmanufactured (?:by|&)|\bmarketed by\b|\bpacked by\b|\bnet (?:wt|weight|qty|quantity|content)|\bbest before\b|\bm\.?r\.?p\b|\bcustomer care\b|\bconsumer\b|\bfssai\b|विधि|निर्माता)|(?<gap>\n\s*\n)/gi;

export interface Sections {
  ingredients: string;
  nutrition: string;
  rest: string;
}

export function splitSections(text: string): Sections {
  const out: Sections = { ingredients: "", nutrition: "", rest: "" };
  const hasList = [...text.matchAll(HEADINGS)].some((m) => m.groups!.list);
  // With no "Ingredients" heading, assume plain text is the list: a false alarm beats a missed allergen.
  const fallback: keyof Sections = hasList ? "rest" : "ingredients";
  let current: keyof Sections = fallback;
  let from = 0;
  let sectionStart = 0;
  const moveTo = (next: keyof Sections, at: number) => {
    out[current] += text.slice(from, at) + "\n";
    if (next !== current) sectionStart = at;
    current = next;
    from = at;
  };
  for (const m of text.matchAll(HEADINGS)) {
    const g = m.groups!;
    if (g.list || g.allergen) moveTo("ingredients", m.index);
    else if (g.nutrition) moveTo("nutrition", m.index);
    else if (g.rest) moveTo("rest", m.index);
    // A blank line ends the list, unless it only follows the heading itself.
    else if (current === "ingredients" && m.index - sectionStart > 25) moveTo(fallback, m.index);
  }
  out[current] += text.slice(from);
  return out;
}

/** True when the text has an "Ingredients", "Contains" or allergen heading. */
export const hasListHeading = (text: string) => [...text.matchAll(HEADINGS)].some((m) => m.groups!.list || m.groups!.allergen);

/** True when part of the ingredient list was unreadable. */
export const hasUnreadIngredients = (text: string) => /\[unclear\]/i.test(splitSections(text).ingredients);
