import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { brandOf, extractCodes, RULES_VERSION } from "../shared/codes";

// The most codes kept for one notice. A few notices list hundreds.
export const MAX_CODES = 600;

const incoming = v.object({
  number: v.string(),
  date: v.string(),
  lastPublished: v.string(),
  title: v.string(),
  url: v.string(),
  description: v.string(),
  productNames: v.array(v.string()),
  makers: v.array(v.string()),
  hazard: v.string(),
  remedy: v.string(),
  remedyOptions: v.array(v.string()),
  images: v.array(v.object({ url: v.string(), caption: v.string() })),
});

export const startRun = internalMutation({
  args: { window: v.string() },
  handler: async (ctx, { window }) => {
    return await ctx.db.insert("feedRuns", {
      source: "cpsc",
      window,
      status: "running",
      startedAt: Date.now(),
      fetched: 0,
      added: 0,
      changed: 0,
    });
  },
});

export const finishRun = internalMutation({
  args: {
    runId: v.id("feedRuns"),
    fetched: v.number(),
    added: v.number(),
    changed: v.number(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { runId, fetched, added, changed, error }) => {
    await ctx.db.patch("feedRuns", runId, {
      status: error ? "error" : "ok",
      finishedAt: Date.now(),
      fetched,
      added,
      changed,
      error,
    });
  },
});

/**
 * Saves a batch of notices. The codes are found here, by plain code, in the
 * same transaction as the notice, so a notice and its codes never disagree.
 */
export const upsertBatch = internalMutation({
  args: { recalls: v.array(incoming) },
  handler: async (ctx, { recalls }) => {
    let added = 0;
    let changed = 0;
    for (const r of recalls) {
      const existing = await ctx.db
        .query("recalls")
        .withIndex("by_source_number", (q) =>
          q.eq("source", "cpsc").eq("number", r.number),
        )
        .unique();
      // Nothing to do unless the notice was edited or the rules have changed.
      if (
        existing &&
        existing.lastPublished === r.lastPublished &&
        existing.rules === RULES_VERSION
      ) {
        continue;
      }

      const found = extractCodes(r.description);
      const kept = found.slice(0, MAX_CODES);
      const { makers, ...rest } = r;
      const doc = {
        source: "cpsc" as const,
        ...rest,
        nameText: [r.title, ...r.productNames, ...makers].join(" "),
        brandText: brandOf(r.title, makers),
        rules: RULES_VERSION,
        modelCodeCount: found.filter((c) => c.kind === "model").length,
        codesCut: found.length > kept.length,
      };

      let recallId;
      if (existing) {
        const id = existing._id;
        recallId = id;
        await ctx.db.replace("recalls", id, doc);
        const old = await ctx.db
          .query("recallCodes")
          .withIndex("by_recall", (q) => q.eq("recallId", id))
          .take(MAX_CODES);
        for (const c of old) await ctx.db.delete("recallCodes", c._id);
        changed++;
      } else {
        recallId = await ctx.db.insert("recalls", doc);
        added++;
      }
      for (const c of kept) {
        await ctx.db.insert("recallCodes", { recallId, ...c });
      }
    }
    return { added, changed };
  },
});

/** When the lists were last checked, and how far they reach. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const lastOk = await ctx.db
      .query("feedRuns")
      .withIndex("by_source_status", (q) =>
        q.eq("source", "cpsc").eq("status", "ok"),
      )
      .order("desc")
      .first();
    const newest = await ctx.db
      .query("recalls")
      .withIndex("by_date")
      .order("desc")
      .first();
    const oldest = await ctx.db.query("recalls").withIndex("by_date").first();
    return {
      lastCheckedAt: lastOk?.finishedAt ?? null,
      newestNotice: newest?.date ?? null,
      oldestNotice: oldest?.date ?? null,
    };
  },
});
