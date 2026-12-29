// The rules that decide a recall answer. Plain code, no model, so the same
// notice and the same item always give the same answer.
//
// Used by the Convex functions, the browser and the measuring script.

export type CodeKind = "model" | "upc" | "serial" | "batch";

export type FoundCode = {
  /** The code exactly as it is written in the notice. */
  raw: string;
  /** Upper case, letters and digits only. Two codes match when these are equal. */
  norm: string;
  kind: CodeKind;
  /** Where `raw` sits in the notice text, so the screen can point at it. */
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
};

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// A cue is the phrase a notice uses just before it lists codes.
const CUES: Array<{ kind: CodeKind; re: RegExp }> = [
  {
    kind: "upc",
    re: /\bUPCs?(?:\s+(?:codes?|numbers?|nos?\.?))?/gi,
  },
  {
    kind: "serial",
    re: /\bserial\s+(?:numbers?|nos?\.?|#)/gi,
  },
  {
    kind: "batch",
    re: /\b(?:lot|batch|date|manufactur(?:e|ing))\s+(?:codes?|numbers?|nos?\.?|#)/gi,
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
  type Cue = { kind: CodeKind; at: number; end: number };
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
    // Read from the cue to the end of its sentence, the next cue, or 320
    // characters, whichever comes first.
    let stop = Math.min(text.length, cue.end + 320);
    if (kept[i + 1]) stop = Math.min(stop, kept[i + 1].at);
    const window = text.slice(cue.end, stop);
    const sentenceEnd = window.search(/[.!?]\s+(?=[A-Z][a-z])/);
    const body = sentenceEnd === -1 ? window : window.slice(0, sentenceEnd);

    TOKEN.lastIndex = 0;
    for (let m = TOKEN.exec(body); m; m = TOKEN.exec(body)) {
      const tok = m[0].replace(/[.#]+$/, "");
      const start = cue.end + m.index;
      const before = text.slice(Math.max(0, start - 12), start);
      const after = text.slice(start + tok.length, start + tok.length + 24);
      if (!looksLikeCode(tok, before, after)) continue;
      const norm = normalizeCode(tok);
      const key = cue.kind + ":" + norm;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        raw: tok,
        norm,
        kind: cue.kind,
        start,
        end: start + tok.length,
        weak: isWeak(norm),
      });
    }
  }
  return out;
}

const STOP = new Set([
  "the", "and", "for", "with", "due", "risk", "recall", "recalls", "recalled",
  "hazard", "hazards", "injury", "serious", "death", "fire", "burn", "fall",
  "sold", "exclusively", "new", "set", "sets", "inc", "llc", "ltd", "corp",
  "company", "usa", "america", "products", "product", "children", "childrens",
  "kids", "home", "from", "this", "that", "model", "models", "black", "white",
  "blue", "red", "green", "gray", "grey", "pink", "large", "small", "mini",
]);

/** The words that identify a product: brand and thing, without filler. */
export function keyWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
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
  codes: FoundCode[];
};

/**
 * Decides one item against one recall.
 *
 * "recalled" needs a code on the item that equals a code written in the
 * notice. A short or digits-only code also needs two words in common, because
 * unrelated products share short codes. A name alone is never enough.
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

  // A short code needs two identifying words in common: one generic word such
  // as "electric" is shared by unrelated products.
  if (hit && (!hit.weak || sharedWords.length >= 2)) {
    return {
      answer: "recalled",
      why: `The code ${hit.raw} is written in this recall notice.`,
      matchedCode: hit,
      sharedWords,
    };
  }
  if (hit) {
    return {
      answer: "possible",
      why: `The code ${hit.raw} is in this notice, but it is a short code and nothing else about the item matches. Compare it with the photos.`,
      matchedCode: hit,
      sharedWords,
    };
  }
  // No code match. Two shared identifying words (usually brand and thing) are
  // worth a person's look, and one is too weak to bother them with.
  if (sharedWords.length >= 2) {
    const want = recall.codes.filter((c) => c.kind === "model").slice(0, 6);
    return {
      answer: "possible",
      why: want.length
        ? `The name is close. Check the label for one of these: ${want.map((c) => c.raw).join(", ")}.`
        : "The name is close and this notice lists no codes. Compare your item with the photos.",
      sharedWords,
    };
  }
  return {
    answer: "no_match",
    why: "Nothing in this notice matches the item.",
    sharedWords,
  };
}
