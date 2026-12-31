import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import {
  brandWords,
  decide,
  keyWords,
  normalizeCode,
  plural,
  type Answer,
  type Decision,
} from "../shared/codes";

const RANK: Record<Answer, number> = { recalled: 0, possible: 1, no_match: 2 };
// How many notices each of the two name searches may bring in.
const CLOSE = 24;

/** How well the words fit. Naming the maker counts for one more word. */
const fit = (d: Decision) =>
  d.sharedWords.length + (d.sharedBrand.length > 0 ? 1 : 0);

/**
 * Matches one item against every notice and returns the five best.
 *
 * Candidates come from three places: notices that list the same code, notices
 * whose name is close, and notices whose maker is named. `decide` then gives
 * the answer for each, and only a code written in the notice can make it
 * "recalled". Everything up to that point reads the light `recallNames` rows;
 * only the five notices shown are opened.
 *
 * `maker` is for a list that prints the maker beside each thing. A notice that
 * never mentions that maker is then left out, unless it lists the code.
 */
export async function matchItem(
  ctx: QueryCtx,
  name: string,
  code: string | undefined,
  maker?: string,
) {
  const rows = new Map<Id<"recalls">, Doc<"recallNames">>();
  const hits = new Map<Id<"recalls">, Array<Doc<"recallCodes">>>();

  const norm = code ? normalizeCode(code) : "";
  if (norm.length >= 3) {
    const sameCode = await ctx.db
      .query("recallCodes")
      .withIndex("by_norm", (q) => q.eq("norm", norm))
      .take(25);
    for (const c of sameCode) {
      const already = hits.get(c.recallId);
      if (already) {
        already.push(c);
        continue;
      }
      hits.set(c.recallId, [c]);
      const row = await ctx.db
        .query("recallNames")
        .withIndex("by_recall", (q) => q.eq("recallId", c.recallId))
        .unique();
      if (row) rows.set(c.recallId, row);
    }
  }
  // The index does not know plurals and takes 16 words, so ask for eight, both
  // ways: "bike bikes".
  const words = keyWords(name).slice(0, 8);
  if (words.length > 0) {
    const asked = words.flatMap((w) => [w, plural(w)]).join(" ");
    const [byName, byBrand] = await Promise.all([
      ctx.db
        .query("recallNames")
        .withSearchIndex("search_name", (q) => q.search("nameText", asked))
        .take(CLOSE),
      ctx.db
        .query("recallNames")
        .withSearchIndex("search_brand", (q) => q.search("brandText", asked))
        .take(CLOSE),
    ]);
    for (const row of [...byName, ...byBrand]) rows.set(row.recallId, row);
  }

  const makerWords = brandWords(maker);
  const found = [];
  for (const row of rows.values()) {
    const d = decide(
      { name, code },
      {
        nameText: row.nameText,
        brandText: row.brandText,
        codes: [...(hits.get(row.recallId) ?? []), ...row.parts],
        lookFor: row.lookFor,
      },
    );
    if (d.answer === "no_match") continue;
    if (makerWords.length > 0 && !d.matchedCode) {
      const says = new Set(keyWords(`${row.nameText} ${row.brandText}`));
      if (!makerWords.some((w) => says.has(w))) continue;
    }
    found.push({ row, d });
  }
  found.sort(
    (a, b) =>
      RANK[a.d.answer] - RANK[b.d.answer] ||
      // A notice that lists the code comes before one found by name alone.
      Number(b.d.matchedCode !== undefined) -
        Number(a.d.matchedCode !== undefined) ||
      fit(b.d) - fit(a.d) ||
      b.row.date.localeCompare(a.row.date),
  );

  const top = [];
  for (const { row, d } of found.slice(0, 5)) {
    const r = await ctx.db.get("recalls", row.recallId);
    if (!r) continue;
    top.push({
      recallId: r._id,
      answer: d.answer,
      why: d.why,
      sharedWords: d.sharedWords,
      // Only worth saying once the code itself matched.
      alsoCheck: d.answer === "recalled" ? r.alsoCheck : undefined,
      matchedCode: d.matchedCode
        ? {
            raw: d.matchedCode.raw,
            start: d.matchedCode.start,
            end: d.matchedCode.end,
          }
        : null,
      recall: {
        number: r.number,
        date: r.date,
        title: r.title,
        url: r.url,
        description: r.description,
        hazard: r.hazard,
        remedy: r.remedy,
        remedyOptions: r.remedyOptions,
        contact: r.contact,
        images: r.images,
        codesToLookFor: row.lookFor,
      },
    });
  }
  const overall: Answer = top.length > 0 ? top[0].answer : "no_match";
  return { overall, top };
}
