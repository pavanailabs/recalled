import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";

// The US Consumer Product Safety Commission's public recall service. No key.
const CPSC = "https://www.saferproducts.gov/RestWebServices/Recall?format=json";
const BATCH = 15;
const FIRST_YEAR = 1973;

type CpscRecall = {
  RecallNumber?: string;
  RecallDate?: string;
  LastPublishDate?: string;
  Title?: string;
  URL?: string;
  Description?: string;
  Products?: Array<{ Name?: string }>;
  Manufacturers?: Array<{ Name?: string }>;
  Importers?: Array<{ Name?: string }>;
  Hazards?: Array<{ Name?: string }>;
  Remedies?: Array<{ Name?: string }>;
  RemedyOptions?: Array<{ Option?: string }>;
  ConsumerContact?: string;
  ProductUPCs?: Array<{ UPC?: string }>;
  Images?: Array<{ URL?: string; Caption?: string }>;
};

const names = (list?: Array<{ Name?: string }>) =>
  (list ?? []).map((x) => (x.Name ?? "").trim()).filter(Boolean);

function shape(r: CpscRecall) {
  return {
    number: r.RecallNumber ?? "",
    date: (r.RecallDate ?? "").slice(0, 10),
    lastPublished: r.LastPublishDate ?? "",
    title: r.Title ?? "",
    url: r.URL ?? "",
    description: r.Description ?? "",
    productNames: names(r.Products),
    makers: [...names(r.Manufacturers), ...names(r.Importers)],
    hazard: names(r.Hazards).join(" "),
    remedy: names(r.Remedies).join(" "),
    remedyOptions: (r.RemedyOptions ?? [])
      .map((o) => o.Option ?? "")
      .filter(Boolean),
    contact: (r.ConsumerContact ?? "").trim(),
    upcs: (r.ProductUPCs ?? []).map((u) => (u.UPC ?? "").trim()).filter(Boolean),
    images: (r.Images ?? [])
      .filter((i) => i.URL)
      .slice(0, 6)
      .map((i) => ({ url: i.URL!, caption: i.Caption ?? "" })),
  };
}

/** Reads one slice of the feed and saves it. `query` is a feed filter. */
export const load = internalAction({
  args: { query: v.string() },
  handler: async (ctx, { query }) => {
    const runId = await ctx.runMutation(internal.recalls.startRun, {
      window: query,
    });
    let fetched = 0;
    let added = 0;
    let changed = 0;
    try {
      const res = await fetch(`${CPSC}&${query}`, {
        headers: { "User-Agent": "recall-check" },
      });
      if (!res.ok) throw new Error(`The recall feed answered ${res.status}`);
      const list = ((await res.json()) as CpscRecall[])
        .map(shape)
        .filter((r) => r.number && r.date);
      fetched = list.length;
      for (let i = 0; i < list.length; i += BATCH) {
        const out = await ctx.runMutation(internal.recalls.upsertBatch, {
          recalls: list.slice(i, i + BATCH),
        });
        added += out.added;
        changed += out.changed;
      }
      await ctx.runMutation(internal.recalls.finishRun, {
        runId,
        fetched,
        added,
        changed,
      });
    } catch (err) {
      await ctx.runMutation(internal.recalls.finishRun, {
        runId,
        fetched,
        added,
        changed,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
    return { fetched, added, changed };
  },
});

/** The daily check: every notice published or edited in the last three weeks. */
export const daily = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    const since = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    await ctx.runAction(internal.feeds.load, {
      query: `LastPublishDateStart=${since}`,
    });
  },
});

/** Loads the whole archive, one year at a time, a few seconds apart. */
export const backfill = internalAction({
  args: { fromYear: v.optional(v.number()) },
  handler: async (ctx, { fromYear }) => {
    const thisYear = new Date().getUTCFullYear();
    let n = 0;
    for (let y = thisYear; y >= (fromYear ?? FIRST_YEAR); y--) {
      await ctx.scheduler.runAfter(n * 4000, internal.feeds.load, {
        query: `RecallDateStart=${y}-01-01&RecallDateEnd=${y}-12-31`,
      });
      n++;
    }
    return { years: n };
  },
});

/**
 * Shows a real notice arriving: forgets it, then reads its day from the feed
 * again, so it is saved and matched exactly as a new notice is. Nothing about
 * the notice is made up. Run by hand; the public cannot call it.
 */
export const replay = internalAction({
  args: { number: v.string() },
  handler: async (ctx, { number }): Promise<{ date: string | null }> => {
    const date = await ctx.runMutation(internal.recalls.forget, { number });
    if (!date) return { date: null };
    await ctx.runAction(internal.feeds.load, {
      query: `RecallDateStart=${date}&RecallDateEnd=${date}`,
    });
    return { date };
  },
});
