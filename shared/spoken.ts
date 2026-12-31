// Turns what a person said into the two things a check needs: what it is, and
// the code on its label. Plain code, so the same words always give the same
// two boxes, and the person sees both before anything is checked.
//
//   "DeWalt saw blade, model number D W A one one zero six zero"
//     -> name "DeWalt saw blade", code "DWA11060"

const DIGIT: Record<string, string> = {
  zero: "0", oh: "0", o: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};
const TEEN: Record<string, string> = {
  ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14",
  fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19",
};
const TENS: Record<string, string> = {
  twenty: "2", thirty: "3", forty: "4", fifty: "5", sixty: "6", seventy: "7",
  eighty: "8", ninety: "9",
};
const REPEAT: Record<string, number> = { double: 2, triple: 3 };
const JOIN: Record<string, string> = {
  dash: "-", hyphen: "-", minus: "-", slash: "/", point: ".", dot: ".",
};

// "model number", "model no.", "item number is", "code", "serial number"...
const CUE =
  /[\s,.;:(]*\b(?:(?:the|with|its|and)\s+)*(?:(?:model|item|part|style|product|catalog|label|serial)(?:\s+(?:number|no\.?|code|#))?|code|number|SKU|UPC|barcode)\b\s*(?:number|is|says|reads|it's)?\s*[:,.]?\s*/gi;

const strip = (w: string) => w.replace(/^[("'“”]+|[)"'“”,.;:!?]+$/g, "");

/** One spoken word as a piece of a code, or null when it cannot be one. */
function piece(word: string): string | null {
  const w = strip(word);
  if (!w) return null;
  const low = w.toLowerCase();
  if (low in DIGIT) return DIGIT[low];
  if (low in TEEN) return TEEN[low];
  // "sixty-three" is written as one word.
  const pair = low.split("-");
  if (pair.length === 2 && pair[0] in TENS && pair[1] in DIGIT) {
    return TENS[pair[0]] + DIGIT[pair[1]];
  }
  if (/^[a-z]$/i.test(w)) return w.toUpperCase();
  // Letters said one at a time: "D-W-A", "D.W.A".
  if (/^[a-z]([-.][a-z0-9])+$/i.test(w)) return w.replace(/[-.]/g, "").toUpperCase();
  // Anything with a digit in it: "11060", "DWA11060", "XK-4410".
  if (/\d/.test(w) && /^[a-z0-9][a-z0-9\-/.#]*$/i.test(w)) return w.toUpperCase();
  // "DWA" before digits. Only capitals, so ordinary words are left alone.
  if (/^[A-Z]{2,5}$/.test(w)) return w;
  return null;
}

/** Reads words as one code, from the first word, until one does not fit. */
function readCode(words: string[]): { code: string; used: number } {
  let code = "";
  let i = 0;
  while (i < words.length) {
    const low = strip(words[i]).toLowerCase();
    if (low in REPEAT && i + 1 < words.length) {
      const next = piece(words[i + 1]);
      if (next && next.length === 1) {
        code += next.repeat(REPEAT[low]);
        i += 2;
        continue;
      }
    }
    if (low in JOIN && code && i + 1 < words.length && piece(words[i + 1]) !== null) {
      code += JOIN[low];
      i++;
      continue;
    }
    if (low in TENS) {
      const next = strip(words[i + 1] ?? "").toLowerCase();
      if (next in DIGIT && next !== "zero" && next !== "oh" && next !== "o") {
        code += TENS[low] + DIGIT[next];
        i += 2;
      } else {
        code += TENS[low] + "0";
        i++;
      }
      continue;
    }
    const p = piece(words[i]);
    if (p === null) break;
    code += p;
    i++;
  }
  return { code, used: i };
}

const good = (code: string) =>
  /\d/.test(code) && code.replace(/[^A-Z0-9]/g, "").length >= 3;

const tidy = (s: string) =>
  s
    .replace(/^(?:\s*(?:um+|uh+|okay|ok|so|hi|hello|check|this is|it's|it is|i have|i've got|a|an|the)\b[\s,.]*)+/i, "")
    .replace(/[\s,.;:!?-]+$/, "")
    .trim();

export function fromSpeech(text: string): { name: string; code: string } {
  const said = text.replace(/\s+/g, " ").trim();

  // With a cue, the code is what follows the cue.
  for (const m of said.matchAll(CUE)) {
    const after = said.slice(m.index + m[0].length).split(" ");
    const { code, used } = readCode(after);
    if (!good(code)) continue;
    const before = tidy(said.slice(0, m.index));
    const rest = tidy(after.slice(used).join(" "));
    return { name: before || rest, code };
  }

  // Without one, it is the longest run at the end that reads as a code.
  const words = said.split(" ");
  for (let i = 0; i < words.length; i++) {
    const { code, used } = readCode(words.slice(i));
    if (i + used === words.length && good(code)) {
      return { name: tidy(words.slice(0, i).join(" ")), code };
    }
  }
  return { name: tidy(said), code: "" };
}
