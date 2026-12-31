// The rules that decide a recall answer. Plain code, no model, so the same
// notice and the same item always give the same answer.
//
// Used by the Convex functions, the browser and the measuring script.

// Raise this when the rules below change. Convex stores it with each notice
// and finds a notice's codes again when its number is behind.
export const RULES_VERSION = 5;

// "part" is the start or end of a code, from notices that say "model numbers
// beginning with AB12". It can never make an item "recalled" by itself.
export type CodeKind = "model" | "part" | "upc" | "serial" | "batch";

export type FoundCode = {
  /** The code exactly as it is written in the notice. */
  raw: string;
  /** Upper case, letters and digits only. Two codes match when these are equal. */
  norm: string;
  kind: CodeKind;
  /**
   * Where `raw` sits in the notice text, so the screen can point at it. Both
   * are 0 for a barcode the agency lists beside the text instead of in it.
   */
  start: number;
  end: number;
  /** Short or digits-only codes are easy to share between unrelated products. */
  weak: boolean;
};

export type Answer = "recalled" | "possible" | "no_match";

export type Decision = {
  answer: Answer;
  /** One sentence a person can read. */
  why: string;
  matchedCode?: FoundCode;
  sharedWords: string[];
  /** The words in common that name the maker. Used to put its notices first. */
  sharedBrand: string[];
};

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// A cue is the phrase a notice uses just before it lists codes.
// A cue with no kind ends the list before it and starts nothing.
const CUES: Array<{ kind: CodeKind | null; re: RegExp }> = [
  {
    kind: null,
    re: /\bsizes?\b/gi,
  },
  {
    kind: "upc",
    re: /\bUPCs?(?:\s+(?:codes?|numbers?|nos?\.?))?/gi,
  },
  {
    kind: "serial",
    re: /\b(?:serial|VIN|vehicle\s+identification)\s+(?:numbers?|nos?\.?|#)/gi,
  },
  {
    kind: "batch",
    re: /\b(?:lot|batch|date|manufactur(?:e|ing))\s+(?:codes?|numbers?|nos?\.?|#)|\b(?:production|manufactur(?:e|ing)|manufactured)\s+dates?\b|\bdates?\s+of\s+(?:manufacture|production)\b/gi,
  },
  {
    kind: "model",
    re: /\b(?:model|item|style|sku|part|catalog|product|reference)s?\s*(?:numbers?|nos?\.?|#|codes?)|\bmodels?\b|\bSKUs?\b/gi,
  },
];

// A token that could be a code: starts and ends with a letter or digit.
const TOKEN = /[A-Za-z0-9](?:[A-Za-z0-9\-/.#]*[A-Za-z0-9])?/g;

// A number followed by one of these is a measurement, not a code.
const UNITS = new Set([
  "inch", "inches", "in", "feet", "foot", "ft", "lb", "lbs", "pound", "pounds",
  "oz", "ounce", "ounces", "volt", "volts", "v", "watt", "watts", "w", "mah",
  "mm", "cm", "m", "gallon", "gallons", "quart", "quarts", "liter", "liters",
  "ml", "piece", "pieces", "pack", "packs", "count", "year", "years", "month",
  "months", "units", "unit", "amp", "amps", "psi", "btu", "mph", "kg", "g",
  "percent", "degrees", "hours", "hour", "minutes", "sizes", "size", "colors",
  "models", "styles", "different",
]);

const RANGE_THEN_UNIT =
  /^\s*(?:and|to|through|-|–)\s*\d+(?:\.\d+)?\s*(?:cm|mm|inch|inches|in\.|feet|ft|lbs?|pounds|kg|oz|ounces|years|months|volts?|watts?|amps?|amperes?)\b/i;

// Words that say the codes after them are only the start or end of a code.
const PART_WORDS =
  /\b(?:start(?:s|ing)?\s+with|begin(?:s|ning)?(?:\s+with)?|end(?:s|ing)?\s+(?:in|with)|prefix(?:es)?|suffix(?:es)?|series)\b/i;

const MONTHS =
  /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*$/i;

function looksLikeCode(tok: string, before: string, after: string): boolean {
  if (!/\d/.test(tok)) return false;
  const norm = normalizeCode(tok);
  if (norm.length < 3 || norm.length > 24) return false;
  // Years, prices, dates, measurements and "3-in-1" style words.
  if (/^(19|20)\d\d$/.test(norm)) return false;
  if (/\$\s*$/.test(before)) return false;
  if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(tok)) return false;
  if (/^\d+(-|\s)?(in|to|on|x|by)-?\d+$/i.test(tok)) return false;
  if (/^\d+(st|nd|rd|th)$/i.test(tok)) return false;
  // A plain decimal such as "19.4" is a measurement.
  if (/^\d+\.\d+$/.test(tok)) return false;
  // A range of years: "2015-2026".
  if (/^(19|20)\d\d[-/](19|20)?\d\d$/.test(tok)) return false;
  // A number glued to a unit of power, charge or size: "14Wh", "1900mAh".
  if (/^\d+(\.\d+)?(wh|mah|hz|khz|mhz|gb|mb|kg|cc|rpm|psi|btu|mph)$/i.test(tok)) {
    return false;
  }
  // The tail of a quantity written with a comma: the "533" in "1,533".
  if (/^\d{3}$/.test(tok) && /\d,$/.test(before)) return false;
  // The first number of a measured range: "between 110 and 160 cm".
  if (/^\d+$/.test(tok) && RANGE_THEN_UNIT.test(after)) return false;
  // A short word with a digit in it is a product name: "Di2". So is any token
  // with three lower-case letters in a row: "Step2", "Teryx4".
  if (norm.length < 5 && /[a-z]/.test(tok) && /[A-Z]/.test(tok)) return false;
  if (/[a-z]{3,}/.test(tok)) return false;
  // A range of sizes: "57.87-62.59".
  if (/^\d+\.\d+[-/]\d+\.\d+$/.test(tok)) return false;
  // Part of an email address.
  if (/[@_]$/.test(before) || /^@/.test(after)) return false;
  // A phone number: "800-257-7728".
  if (/^(1-)?\d{3}[-.]\d{3}[-.]\d{4}$/.test(tok)) return false;
  // "1,200" style quantities arrive as "1" and "200" after the comma split,
  // and are followed by a unit or a plain word such as "units".
  const next = after.trimStart().split(/[\s,.;:)]/)[0]?.toLowerCase() ?? "";
  if (/^\d+(\.\d+)?$/.test(tok) && UNITS.has(next)) return false;
  // A digit glued to a unit: "12V", "20oz", "48-inch".
  if (/^\d+(\.\d+)?-?(inch|inches|in|ft|foot|oz|lb|lbs|v|w|mah|mm|cm|ml|qt|gal|pack|piece|count|year|quart|gallon|pound|volt|watt)s?$/i.test(tok)) {
    return false;
  }
  // A day of the month: "March 14".
  const prev = before.trimEnd().split(/\s/).pop() ?? "";
  if (/^\d{1,2}$/.test(tok) && MONTHS.test(prev)) return false;
  return true;
}

function isWeak(norm: string): boolean {
  return norm.length < 5 || (/^\d+$/.test(norm) && norm.length < 6);
}

/**
 * Finds the codes a recall notice lists. Every code returned is a piece of the
 * notice itself, with its position, never a guess.
 */
export function extractCodes(text: string): FoundCode[] {
  type Cue = { kind: CodeKind | null; at: number; end: number };
  const cues: Cue[] = [];
  for (const { kind, re } of CUES) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      cues.push({ kind, at: m.index, end: m.index + m[0].length });
    }
  }
  cues.sort((a, b) => a.at - b.at || b.end - a.end);
  // Drop a cue that sits inside a longer one ("model" inside "model number").
  const kept: Cue[] = [];
  for (const c of cues) {
    const last = kept[kept.length - 1];
    if (last && c.at < last.end) continue;
    kept.push(c);
  }

  const out: FoundCode[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < kept.length; i++) {
    const cue = kept[i];
    if (cue.kind === null) continue;
    // Read from the cue to the end of its sentence, the next cue, or 320
    // characters, whichever comes first.
    let stop = Math.min(text.length, cue.end + 320);
    if (kept[i + 1]) stop = Math.min(stop, kept[i + 1].at);
    const window = text.slice(cue.end, stop);
    const sentenceEnd = window.search(/[.!?]\s+(?=[A-Z][a-z])/);
    const body = sentenceEnd === -1 ? window : window.slice(0, sentenceEnd);
    // "Model numbers starting with 3RC and ending in 3010S" lists parts of
    // codes, not codes.
    const kind: CodeKind =
      cue.kind === "model" && PART_WORDS.test(body) ? "part" : cue.kind;

    TOKEN.lastIndex = 0;
    for (let m = TOKEN.exec(body); m; m = TOKEN.exec(body)) {
      const tok = m[0].replace(/[.#]+$/, "");
      const start = cue.end + m.index;
      const before = text.slice(Math.max(0, start - 12), start);
      const after = text.slice(start + tok.length, start + tok.length + 24);
      if (!looksLikeCode(tok, before, after)) continue;
      const norm = normalizeCode(tok);
      const key = kind + ":" + norm;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        raw: tok,
        norm,
        kind,
        start,
        end: start + tok.length,
        weak: isWeak(norm),
      });
    }
  }
  return out;
}

// A serial number, lot or date of manufacture next to words that set a limit.
const LIMIT_CODE =
  /\b(?:serial|lot|batch|date|production|manufactur(?:e|ing))\s+(?:numbers?|codes?|dates?|nos?\.)/i;
const LIMIT_WORD =
  /\b(?:only|between|through|qualifying|beginning|starting|ending|begins?|starts?|ends?|rang(?:e|es|ing)|prior|before|after|lower|higher|following|affected|includ(?:e|es|ed)|with\s+(?:an?\s+|the\s+)?(?:serial|lot|batch|date|production))\b/i;
const LIMIT_MADE =
  /\b(?:manufactured|made|produced)\s+(?:between|from|before|prior\s+to|after|during|in|on)\s+(?:the\s+)?(?:(?:19|20)\d\d|\d{1,2}[/-]\d|early|late|mid|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;

/**
 * Many notices cover only some of the things with a given model number: "only
 * with qualifying serial numbers", "manufactured between May and August 2012".
 * Returns the notice's own sentence that says so, so that a person who is told
 * "recalled" is also told what else to compare.
 */
export function alsoCheck(text: string): string | undefined {
  const sentences = text.replace(/\s+/g, " ").split(/(?<=[a-z0-9)][.!?])\s+(?=[A-Z])/);
  const found = sentences.find(
    (s) => (LIMIT_CODE.test(s) && LIMIT_WORD.test(s)) || LIMIT_MADE.test(s),
  );
  if (!found) return undefined;
  const s = found.trim();
  if (s.length <= 260) return s;
  // A long table of codes: keep the part that sets the limit.
  const at = Math.max(0, (LIMIT_CODE.exec(s) ?? LIMIT_MADE.exec(s))!.index - 90);
  const from = at === 0 ? 0 : s.indexOf(" ", at) + 1;
  const to = s.lastIndexOf(" ", from + 250);
  return `${from > 0 ? "…" : ""}${s.slice(from, to)}…`;
}

const STOP = new Set([
  "the", "and", "for", "with", "due", "risk", "recall", "recalls", "recalled",
  "hazard", "hazards", "injury", "serious", "death", "fire", "burn", "fall",
  "sold", "exclusively", "new", "set", "sets", "inc", "llc", "ltd", "corp",
  "company", "usa", "america", "products", "product", "children", "childrens",
  "kids", "home", "from", "this", "that", "model", "models", "black", "white",
  "blue", "red", "green", "gray", "grey", "pink", "large", "small", "mini",
]);

// Makers whose whole name is two characters. Every other two-letter word is
// filler ("of", "to") or a state ("Ga", "Pa").
const SHORT_BRANDS = new Set(["hp", "lg", "ge", "3m", "k2", "rh", "bj"]);

/** "bikes" and "bike" are the same word; so are "batteries" and "battery". */
export function singular(word: string): string {
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word;
  if (/[^aeiou]ies$/.test(word)) return word.slice(0, -3) + "y";
  if (/(ch|sh|x|ss|zz)es$/.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

/** The other way round, for asking a text index that does not know plurals. */
export function plural(word: string): string {
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + "ies";
  if (/(ch|sh|x|s|zz)$/.test(word)) return word + "es";
  return word + "s";
}

/**
 * The words that identify a product: brand and thing, without filler, each in
 * the singular so that "bike" and "Bikes" count as the same word.
 */
export function keyWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        (w.length >= 3 || SHORT_BRANDS.has(w)) &&
        !STOP.has(w) &&
        !/^\d+$/.test(w),
    )
    .map(singular)
    .filter((w) => !STOP.has(w));
  return [...new Set(words)];
}

export type ItemAsked = {
  /** What the person called it: "Graco stroller", "DeWalt saw blade". */
  name: string;
  /** The code read from the label, if they have one. */
  code?: string;
};

export type RecallFacts = {
  /** Title, product names and makers joined together. */
  nameText: string;
  /** Who made or sold it: see `brandOf`. Empty when the notice does not say. */
  brandText?: string;
  codes: FoundCode[];
  /** Model codes to suggest when only the name is close, if not all are given. */
  lookFor?: string[];
};

const NOT_A_BRAND = new Set([
  "cpsc", "announce", "announces", "voluntarily", "voluntary", "expands",
  "additional", "incidents", "prompt", "million", "about", "over", "more",
  "than", "china", "usa", "america", "american", "international", "industries",
  "company", "products", "group", "limited", "trading", "enterprises",
  "manufacturing", "distribution", "stores", "brands", "global", "north",
  "technology", "electronics", "shenzhen", "guangzhou", "import", "export",
]);

/**
 * The words that name who made or sold a recalled product: the makers the
 * notice lists, and the company its title names. Titles come two ways:
 * "Polaris Recalls ..." and "Vacuum Cleaners Recalled by Sears". In the second
 * the words before "Recalled" are the product, so they are left out.
 */
export function brandOf(title: string, makers: string[]): string {
  const active = title.match(
    /^(.+?)\s+(?:recalls?|announces?|expands?|re-?announces?)\b/i,
  );
  const passive = title.match(/\brecalled\s+by\s+(.+?)(?:\s+due\b|;|$)/i);
  const company = passive ? passive[1] : active ? active[1] : "";
  return [...makers, company].join(" ").trim();
}

const NOT_A_BRAND_WORD = new Set([...NOT_A_BRAND].map(singular));

export function brandWords(text: string | undefined): string[] {
  return keyWords(text ?? "").filter((w) => !NOT_A_BRAND_WORD.has(w));
}

/**
 * Decides one item against one recall.
 *
 * "recalled" needs a code on the item that equals a code written in the
 * notice. A short or digits-only code also needs two words in common, one of
 * them the maker's name, because different makers use the same short codes
 * ("1000" is a Honda and a Polaris). A name alone is never enough.
 */
export function decide(item: ItemAsked, recall: RecallFacts): Decision {
  const itemWords = keyWords(item.name);
  const recallWords = new Set(keyWords(recall.nameText));
  const sharedWords = itemWords.filter((w) => recallWords.has(w));

  const asked = item.code ? normalizeCode(item.code) : "";
  const hit =
    asked.length >= 3
      ? recall.codes.find(
          (c) => (c.kind === "model" || c.kind === "upc") && c.norm === asked,
        )
      : undefined;

  // A short code needs two identifying words in common, and one of them has
  // to be the maker when the notice names one: "electric" or "off-highway
  // vehicle" is shared by unrelated products.
  const brands = brandWords(recall.brandText);
  const sharedBrand = itemWords.filter((w) => brands.includes(w));
  const sameMaker = brands.length === 0 || sharedBrand.length > 0;
  if (hit && (!hit.weak || (sharedWords.length >= 2 && sameMaker))) {
    return {
      answer: "recalled",
      why:
        hit.end > hit.start
          ? `The code ${hit.raw} is written in this recall notice.`
          : `The barcode ${hit.raw} is listed for this recall.`,
      matchedCode: hit,
      sharedWords,
      sharedBrand,
    };
  }
  if (hit) {
    return {
      answer: "possible",
      why:
        sharedWords.length >= 2
          ? `The code ${hit.raw} is in this notice, but more than one maker uses a code that short. Add the brand name, or compare your item with the photos.`
          : `The code ${hit.raw} is in this notice, but it is a short code and nothing else about the item matches. Compare it with the photos.`,
      matchedCode: hit,
      sharedWords,
      sharedBrand,
    };
  }
  // The notice names only the start or end of its codes, and this one fits.
  const part =
    asked.length >= 4
      ? recall.codes.find(
          (c) =>
            c.kind === "part" &&
            c.norm.length >= 3 &&
            (asked.startsWith(c.norm) || asked.endsWith(c.norm)),
        )
      : undefined;
  if (part && sharedWords.length > 0) {
    return {
      answer: "possible",
      why: `This notice covers codes that start or end with ${part.raw}, and yours does. Read the notice to see whether yours is included.`,
      matchedCode: part,
      sharedWords,
      sharedBrand,
    };
  }
  // No code match. Two shared identifying words (usually brand and thing) are
  // worth a person's look, and one is too weak to bother them with.
  if (sharedWords.length >= 2) {
    const want = (
      recall.lookFor ??
      recall.codes.filter((c) => c.kind === "model").map((c) => c.raw)
    ).slice(0, 6);
    return {
      answer: "possible",
      why: want.length
        ? `The name is close. Check the label for one of these: ${want.join(", ")}.`
        : "The name is close and this notice lists no codes. Compare your item with the photos.",
      sharedWords,
      sharedBrand,
    };
  }
  return {
    answer: "no_match",
    why: "Nothing in this notice matches the item.",
    sharedWords,
    sharedBrand,
  };
}
