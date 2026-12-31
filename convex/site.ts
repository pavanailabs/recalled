import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction, internalMutation, mutation } from "./_generated/server";
import { extractCodes } from "../shared/codes";
import { takePaid } from "./limits";
import { reportError, Trace } from "./sentry";
import { MAX_SHELVES, writeLine } from "./shelf";
import { listKey } from "./watch";

const FIRECRAWL = "https://api.firecrawl.dev/v2/scrape";
const MAX_PRODUCTS = 60;
const BATCH = 5;
// Longer than the read can take, so this only fires when it died.
const GIVE_UP_MS = 5 * 60 * 1000;

/** A public web address, without anything after "#", or null. */
export function pageAddress(typed: string): string | null {
  const text = typed.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  // A name with a dot and a real ending: no "localhost", no bare numbers.
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname)) return null;
  if (/\.(local|internal|localhost|test)$/i.test(url.hostname)) return null;
  // Shops use the query for the page and the category, so it is kept.
  url.hash = "";
  return url.toString().slice(0, 500);
}

type Listed = { name: string; code?: string; maker?: string };

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Keeps only what the page itself says. The model that reads the page may
 * invent a product or a number, so a name counts only when it is on the page,
 * and a number only when it is there character for character.
 */
export function onThePage(
  products: Array<{ name?: unknown; brand?: unknown; model_number?: unknown }>,
  page: string,
): Listed[] {
  const words = ` ${flat(page)} `;
  const exact = page.toLowerCase();
  const out: Listed[] = [];
  const seen = new Set<string>();
  for (const p of products) {
    const text = (x: unknown) => (typeof x === "string" ? x.trim() : "");
    let name = text(p.name).slice(0, 160);
    if (!name || !words.includes(` ${flat(name)} `)) continue;
    const said = text(p.brand).slice(0, 40);
    const brand = said && words.includes(` ${flat(said)} `) ? said : undefined;
    if (brand && !flat(name).includes(flat(brand))) {
      name = `${brand} ${name}`;
    }
    const given = text(p.model_number).slice(0, 60);
    const code =
      given && /\d/.test(given) && exact.includes(given.toLowerCase())
        ? given
        : // Many listings put the number in the name: "Anker PowerCore A1263".
          extractCodes(`Model ${name}`).find((c) => /[A-Z]/.test(c.norm) && c.norm.length >= 4)?.raw;
    const key = `${flat(name)}|${code ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, code, maker: brand });
  }
  return out;
}

/** Starts a shelf check that fills itself from a shop's web page. */
export const start = mutation({
  args: { list: v.string(), url: v.string(), device: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    if (!env.FIRECRAWL_API_KEY) throw new ConvexError({ kind: "switched_off" as const });
    const url = pageAddress(args.url);
    if (!url) throw new ConvexError({ kind: "bad_address" as const });
    const mine = await ctx.db
      .query("shelves")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(MAX_SHELVES);
    if (mine.length >= MAX_SHELVES) {
      throw new ConvexError({ kind: "too_many" as const, most: MAX_SHELVES });
    }
    await takePaid(ctx, "site", args.device);
    const now = Date.now();
    const host = new URL(url).hostname.replace(/^www\./, "");
    const shelfId = await ctx.db.insert("shelves", {
      owner,
      title: `${host}, ${new Date(now).toISOString().slice(0, 10)}`,
      startedAt: now,
      recalled: 0,
      possible: 0,
      noMatch: 0,
      page: { url, state: "reading" },
    });
    await ctx.scheduler.runAfter(0, internal.site.read, { shelfId, url });
    await ctx.scheduler.runAfter(GIVE_UP_MS, internal.site.giveUp, { shelfId });
    return shelfId;
  },
});

export const read = internalAction({
  args: { shelfId: v.id("shelves"), url: v.string() },
  handler: async (ctx, { shelfId, url }): Promise<void> => {
    const trace = new Trace("site.read", "function.convex");
    try {
      const data = await trace.step(
        "http.client",
        "Firecrawl scrape",
        async () => {
          const res = await fetch(FIRECRAWL, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${env.FIRECRAWL_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              url,
              onlyMainContent: true,
              timeout: 120_000,
              formats: [
                "markdown",
                {
                  type: "json",
                  prompt:
                    "List every product offered for sale on this page. Copy names and model numbers exactly as the page prints them, and leave a field empty when the page does not give it.",
                  schema: {
                    type: "object",
                    required: ["products"],
                    properties: {
                      products: {
                        type: "array",
                        items: {
                          type: "object",
                          required: ["name"],
                          properties: {
                            name: { type: "string" },
                            brand: { type: "string" },
                            model_number: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
              ],
            }),
            signal: AbortSignal.timeout(130_000),
          });
          const body = (await res.json().catch(() => ({}))) as {
            success?: boolean;
            data?: { markdown?: string; json?: { products?: unknown } };
          };
          if (!res.ok || !body.success) throw new Error(`Firecrawl answered ${res.status}`);
          return body.data ?? {};
        },
        (d) => ({ "page.characters": d.markdown?.length ?? 0 }),
      );
      const claimed = Array.isArray(data.json?.products) ? data.json.products : [];
      const printed = onThePage(claimed as Array<{ name?: unknown }>, data.markdown ?? "");
      const products = printed.slice(0, MAX_PRODUCTS);
      await trace.step("function.convex", "match products", async () => {
        for (let i = 0; i < products.length; i += BATCH) {
          await ctx.runMutation(internal.site.addFound, {
            shelfId,
            products: products.slice(i, i + BATCH),
          });
        }
      });
      await ctx.runMutation(internal.site.finish, {
        shelfId,
        state: products.length > 0 ? "done" : "empty",
        dropped: claimed.length - printed.length,
        unchecked: printed.length - products.length,
      });
      await trace.finish(true, { partner: "firecrawl", products: products.length });
    } catch (err) {
      await ctx.runMutation(internal.site.finish, { shelfId, state: "failed", dropped: 0 });
      await reportError("site.read", err, { partner: "firecrawl" }, trace);
      await trace.finish(false, { partner: "firecrawl" });
    }
  },
});

/** Checks a few products and writes their lines. The open page fills in live. */
export const addFound = internalMutation({
  args: {
    shelfId: v.id("shelves"),
    products: v.array(
      v.object({
        name: v.string(),
        code: v.optional(v.string()),
        maker: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, { shelfId, products }) => {
    for (const p of products) {
      // Read again each time: the line before has changed its counts.
      const shelf = await ctx.db.get("shelves", shelfId);
      if (!shelf || shelf.closedAt) return;
      await writeLine(ctx, shelf, p.name, p.code, p.maker);
    }
  },
});

/** Convex does not retry an action that dies, and a shelf still "reading" cannot be finished. */
export const giveUp = internalMutation({
  args: { shelfId: v.id("shelves") },
  handler: async (ctx, { shelfId }) => {
    const shelf = await ctx.db.get("shelves", shelfId);
    if (shelf?.page?.state !== "reading") return;
    await ctx.db.patch("shelves", shelfId, { page: { url: shelf.page.url, state: "failed" } });
  },
});

export const finish = internalMutation({
  args: {
    shelfId: v.id("shelves"),
    state: v.union(v.literal("done"), v.literal("empty"), v.literal("failed")),
    dropped: v.number(),
    unchecked: v.optional(v.number()),
  },
  handler: async (ctx, { shelfId, state, dropped, unchecked }) => {
    const shelf = await ctx.db.get("shelves", shelfId);
    if (!shelf?.page) return;
    await ctx.db.patch("shelves", shelfId, {
      page: { url: shelf.page.url, state, dropped: Math.max(0, dropped), unchecked },
    });
  },
});
