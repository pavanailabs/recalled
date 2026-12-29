import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { decide, normalizeCode, type Answer } from "../shared/codes";
import { deviceKey, limits } from "./limits";
import { MAX_CODES } from "./recalls";

const RANK: Record<Answer, number> = { recalled: 0, possible: 1, no_match: 2 };

/**
 * Checks one item against every notice. A mutation, not a query, because each
 * check is written down.
 *
 * Candidates come from two places: notices that list the same code, and
 * notices whose name is close. `decide` then gives the answer for each, and
 * only a code written in the notice can make it "recalled".
 */
export const item = mutation({
  args: {
    name: v.string(),
    code: v.optional(v.string()),
    // An id the browser makes up, used only to slow one device down.
    device: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim().slice(0, 200);
    const code = args.code?.trim().slice(0, 60) || undefined;
    if (!name && !code) throw new Error("Say what the item is, or give its code.");

    for (const [limit, key] of [
      ["checkPerDevice", deviceKey(args.device)],
      ["checkEveryone", undefined],
    ] as const) {
      const { ok, retryAfter } = await limits.limit(ctx, limit, { key });
      if (!ok) {
        throw new ConvexError({
          kind: "slow_down" as const,
          seconds: Math.max(1, Math.ceil(retryAfter / 1000)),
        });
      }
    }

    const candidates = new Map<Id<"recalls">, Doc<"recalls">>();

    const norm = code ? normalizeCode(code) : "";
    if (norm.length >= 3) {
      const sameCode = await ctx.db
        .query("recallCodes")
        .withIndex("by_norm", (q) => q.eq("norm", norm))
        .take(25);
      for (const c of sameCode) {
        if (candidates.has(c.recallId)) continue;
        const r = await ctx.db.get("recalls", c.recallId);
        if (r) candidates.set(r._id, r);
      }
    }
    if (name) {
      const close = await ctx.db
        .query("recalls")
        .withSearchIndex("search_name", (q) => q.search("nameText", name))
        .take(12);
      for (const r of close) candidates.set(r._id, r);
    }

    const results = [];
    for (const r of candidates.values()) {
      const codes = await ctx.db
        .query("recallCodes")
        .withIndex("by_recall", (q) => q.eq("recallId", r._id))
        .take(MAX_CODES);
      const d = decide(
        { name, code },
        { nameText: r.nameText, brandText: r.brandText, codes },
      );
      if (d.answer === "no_match") continue;
      results.push({
        answer: d.answer,
        why: d.why,
        sharedWords: d.sharedWords,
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
          images: r.images,
          codesToLookFor: codes
            .filter((c) => c.kind === "model")
            .slice(0, 12)
            .map((c) => c.raw),
        },
      });
    }
    results.sort(
      (a, b) =>
        RANK[a.answer] - RANK[b.answer] ||
        // A notice that lists the code comes before one found by name alone.
        Number(b.matchedCode !== null) - Number(a.matchedCode !== null) ||
        b.sharedWords.length - a.sharedWords.length ||
        b.recall.date.localeCompare(a.recall.date),
    );
    const top = results.slice(0, 5);
    const overall: Answer = top.length > 0 ? top[0].answer : "no_match";

    const at = Date.now();
    await ctx.db.insert("checks", {
      name,
      code,
      answer: overall,
      recallNumbers: top.map((t) => t.recall.number),
      at,
    });
    return { answer: overall, checkedAt: at, results: top };
  },
});
