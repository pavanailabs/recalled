import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { RULES_VERSION, type Answer } from "../shared/codes";
import { limits } from "./limits";
import { matchItem } from "./match";
import { listKey } from "./watch";

export const MAX_SHELVES = 100;
const MAX_LINES = 300;

const COUNT = { recalled: "recalled", possible: "possible", no_match: "noMatch" } as const;

/** The shelf, if it belongs to this list. The same refusal if it is missing or someone else's. */
async function ownShelf(
  ctx: QueryCtx | MutationCtx,
  list: string,
  shelfId: Id<"shelves">,
): Promise<Doc<"shelves">> {
  const owner = listKey(list);
  const shelf = await ctx.db.get("shelves", shelfId);
  if (!shelf || shelf.owner !== owner) {
    throw new ConvexError({ kind: "not_found" as const });
  }
  return shelf;
}

/** Starts a shelf check. */
export const start = mutation({
  args: { list: v.string(), title: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const mine = await ctx.db
      .query("shelves")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(MAX_SHELVES);
    if (mine.length >= MAX_SHELVES) {
      throw new ConvexError({ kind: "too_many" as const, most: MAX_SHELVES });
    }
    const now = Date.now();
    const title =
      args.title?.trim().slice(0, 80) ||
      `Shelf check of ${new Date(now).toISOString().slice(0, 10)}`;
    return await ctx.db.insert("shelves", {
      owner,
      title,
      startedAt: now,
      recalled: 0,
      possible: 0,
      noMatch: 0,
    });
  },
});

/** Checks one thing and writes its line and the shelf's new count. */
export async function writeLine(
  ctx: MutationCtx,
  shelf: Doc<"shelves">,
  name: string,
  code: string | undefined,
  maker?: string,
): Promise<Answer> {
  if (shelf.recalled + shelf.possible + shelf.noMatch >= MAX_LINES) {
    throw new ConvexError({ kind: "shelf_full" as const, most: MAX_LINES });
  }
  const { overall, top } = await matchItem(ctx, name, code, maker);
  await ctx.db.insert("shelfLines", {
    shelfId: shelf._id,
    name: name || code!,
    code,
    answer: overall,
    why: top[0]?.why ?? "Nothing in the recall list matched this when it was checked.",
    alsoCheck: top[0]?.alsoCheck,
    notices: top.slice(0, 3).map((t) => ({
      number: t.recall.number,
      date: t.recall.date,
      title: t.recall.title,
      url: t.recall.url,
      answer: t.answer === "recalled" ? ("recalled" as const) : ("possible" as const),
    })),
    at: Date.now(),
  });
  const field = COUNT[overall];
  await ctx.db.patch("shelves", shelf._id, { [field]: shelf[field] + 1 });
  return overall;
}

/** Checks one thing and writes the answer on the shelf check, in one transaction. */
export const addLine = mutation({
  args: {
    list: v.string(),
    shelfId: v.id("shelves"),
    name: v.string(),
    code: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const shelf = await ownShelf(ctx, args.list, args.shelfId);
    if (shelf.closedAt) throw new ConvexError({ kind: "closed" as const });
    const name = args.name.trim().slice(0, 200);
    const code = args.code?.trim().slice(0, 60) || undefined;
    if (!name && !code) throw new ConvexError({ kind: "need_name" as const });

    for (const [limit, key] of [
      ["shelfLine", shelf.owner],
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
    return { answer: await writeLine(ctx, shelf, name, code) };
  },
});

/** Takes a mistyped line off an open shelf check. */
export const removeLine = mutation({
  args: { list: v.string(), lineId: v.id("shelfLines") },
  handler: async (ctx, args) => {
    const line = await ctx.db.get("shelfLines", args.lineId);
    if (!line) throw new ConvexError({ kind: "not_found" as const });
    const shelf = await ownShelf(ctx, args.list, line.shelfId);
    if (shelf.closedAt) throw new ConvexError({ kind: "closed" as const });
    const field = COUNT[line.answer];
    await ctx.db.patch("shelves", shelf._id, { [field]: Math.max(0, shelf[field] - 1) });
    await ctx.db.delete("shelfLines", line._id);
  },
});

/**
 * Closes a shelf check and gives its record a public id. The record states
 * what the recall list covered at that moment. Nothing changes it afterwards.
 */
export const close = mutation({
  args: { list: v.string(), shelfId: v.id("shelves") },
  handler: async (ctx, args): Promise<{ record: string }> => {
    const shelf = await ownShelf(ctx, args.list, args.shelfId);
    if (shelf.closedAt && shelf.record) return { record: shelf.record };
    if (shelf.page?.state === "reading") {
      throw new ConvexError({ kind: "still_reading" as const });
    }
    if (shelf.recalled + shelf.possible + shelf.noMatch === 0) {
      throw new ConvexError({ kind: "empty" as const });
    }
    const newest = await ctx.db.query("recalls").withIndex("by_date").order("desc").first();
    const lastOk = await ctx.db
      .query("feedRuns")
      .withIndex("by_source_status", (q) => q.eq("source", "cpsc").eq("status", "ok"))
      .order("desc")
      .first();
    const record = crypto.randomUUID();
    await ctx.db.patch("shelves", shelf._id, {
      closedAt: Date.now(),
      record,
      listNewest: newest?.date,
      listCheckedAt: lastOk?.finishedAt,
      rules: RULES_VERSION,
    });
    return { record };
  },
});

/** This list's shelf checks, newest first. */
export const mine = query({
  args: { list: v.string() },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const shelves = await ctx.db
      .query("shelves")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .order("desc")
      .take(MAX_SHELVES);
    return shelves.map((s) => ({
      id: s._id,
      title: s.title,
      startedAt: s.startedAt,
      closedAt: s.closedAt ?? null,
      record: s.record ?? null,
      recalled: s.recalled,
      possible: s.possible,
      noMatch: s.noMatch,
    }));
  },
});

async function linesOf(ctx: QueryCtx, shelfId: Id<"shelves">) {
  const lines = await ctx.db
    .query("shelfLines")
    .withIndex("by_shelf", (q) => q.eq("shelfId", shelfId))
    .take(MAX_LINES);
  return lines.map((l) => ({
    id: l._id,
    name: l.name,
    code: l.code ?? null,
    answer: l.answer,
    why: l.why,
    alsoCheck: l.alsoCheck ?? null,
    notices: l.notices,
    at: l.at,
  }));
}

/** One shelf check with its lines, for the person doing it. Live. */
export const open = query({
  // Text, because it comes from the page address, which can be mistyped.
  args: { list: v.string(), shelfId: v.string() },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const id = ctx.db.normalizeId("shelves", args.shelfId);
    const shelf = id && (await ctx.db.get("shelves", id));
    // The same answer whether it is missing or on someone else's list.
    if (!shelf || shelf.owner !== owner) return null;
    return {
      id: shelf._id,
      title: shelf.title,
      startedAt: shelf.startedAt,
      closedAt: shelf.closedAt ?? null,
      record: shelf.record ?? null,
      recalled: shelf.recalled,
      possible: shelf.possible,
      noMatch: shelf.noMatch,
      page: shelf.page ?? null,
      lines: (await linesOf(ctx, shelf._id)).reverse(),
    };
  },
});

/**
 * The record of a closed shelf check, for anyone who has its id: a buyer, an
 * inspector, an insurer. It shows what was checked and says nothing about who.
 */
export const record = query({
  args: { record: v.string() },
  handler: async (ctx, args) => {
    if (!/^[A-Za-z0-9-]{20,64}$/.test(args.record)) return null;
    const shelf = await ctx.db
      .query("shelves")
      .withIndex("by_record", (q) => q.eq("record", args.record))
      .unique();
    if (!shelf || !shelf.closedAt) return null;
    return {
      record: args.record,
      title: shelf.title,
      startedAt: shelf.startedAt,
      closedAt: shelf.closedAt,
      listNewest: shelf.listNewest ?? null,
      listCheckedAt: shelf.listCheckedAt ?? null,
      rules: shelf.rules ?? null,
      recalled: shelf.recalled,
      possible: shelf.possible,
      noMatch: shelf.noMatch,
      // Where the lines came from, when a page was read instead of typed.
      page: shelf.page?.url ?? null,
      unchecked: shelf.page?.unchecked ?? 0,
      lines: await linesOf(ctx, shelf._id),
    };
  },
});
