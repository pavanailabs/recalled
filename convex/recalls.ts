import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, query, type MutationCtx } from "./_generated/server";
import { matchPool } from "./pools";
import {
  alsoCheck,
  brandOf,
  extractCodes,
  normalizeCode,
  RULES_VERSION,
} from "../shared/codes";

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
  contact: v.optional(v.string()),
  upcs: v.optional(v.array(v.string())),
  images: v.array(v.object({ url: v.string(), caption: v.string() })),
});

function namesOf(ctx: MutationCtx, recallId: Id<"recalls">) {
  return ctx.db
    .query("recallNames")
    .withIndex("by_recall", (q) => q.eq("recallId", recallId))
    .unique();
}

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
  handler: async (
    ctx,
    { recalls },
  ): Promise<{ added: number; changed: number }> => {
    let added = 0;
    let changed = 0;
    const written: Id<"recalls">[] = [];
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
      // Barcodes the agency lists beside the text.
      const { makers, upcs, contact, ...rest } = r;
      const inText = new Set(found.map((c) => c.kind + c.norm));
      for (const raw of new Set(upcs ?? [])) {
        const norm = normalizeCode(raw);
        if (norm.length < 8 || inText.has("upc" + norm)) continue;
        found.push({ raw, norm, kind: "upc", start: 0, end: 0, weak: false });
      }
      const kept = found.slice(0, MAX_CODES);
      const doc = {
        source: "cpsc" as const,
        ...rest,
        nameText: [r.title, ...r.productNames, ...makers].join(" "),
        brandText: brandOf(r.title, makers),
        contact: contact || undefined,
        alsoCheck: alsoCheck(r.description),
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
      const light = {
        recallId,
        date: doc.date,
        nameText: doc.nameText,
        brandText: doc.brandText,
        parts: kept.filter((c) => c.kind === "part").slice(0, 20),
        lookFor: kept
          .filter((c) => c.kind === "model")
          .slice(0, 12)
          .map((c) => c.raw),
      };
      const names = await namesOf(ctx, recallId);
      if (names) await ctx.db.replace("recallNames", names._id, light);
      else await ctx.db.insert("recallNames", light);
      written.push(recallId);
    }
    // Every notice saved here is matched against the things people are
    // watching. The jobs are queued in this transaction, so a notice is never
    // saved without its match being on the way.
    if (written.length > 0 && (await ctx.db.query("items").first())) {
      for (const recallId of written) {
        await matchPool.enqueueMutation(
          ctx,
          internal.watch.matchNotice,
          { recallId },
          {
            onComplete: internal.watch.matched,
          },
        );
      }
    }
    return { added, changed };
  },
});

/**
 * Forgets one notice, its codes and any alerts it raised, as if it had never
 * been published. Used by `feeds.replay` to show a real notice arriving.
 */
export const forget = internalMutation({
  args: { number: v.string() },
  handler: async (ctx, { number }): Promise<string | null> => {
    const r = await ctx.db
      .query("recalls")
      .withIndex("by_source_number", (q) =>
        q.eq("source", "cpsc").eq("number", number),
      )
      .unique();
    if (!r) return null;
    const codes = await ctx.db
      .query("recallCodes")
      .withIndex("by_recall", (q) => q.eq("recallId", r._id))
      .take(MAX_CODES);
    for (const c of codes) await ctx.db.delete("recallCodes", c._id);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_recall", (q) => q.eq("recallId", r._id))
      .take(1000);
    for (const a of alerts) await ctx.db.delete("alerts", a._id);
    const names = await namesOf(ctx, r._id);
    if (names) await ctx.db.delete("recallNames", names._id);
    await ctx.db.delete("recalls", r._id);
    return r.date;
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

/** The newest notices that carry a photo, for the first page. */
export const latest = query({
  args: {},
  handler: async (ctx) => {
    const newest = await ctx.db
      .query("recalls")
      .withIndex("by_date")
      .order("desc")
      .take(30);
    return newest
      .filter((r) => r.images.length > 0)
      .slice(0, 10)
      .map((r) => ({
        number: r.number,
        date: r.date,
        title: r.title,
        url: r.url,
        hazard: r.hazard,
        image: r.images[0],
      }));
  },
});
