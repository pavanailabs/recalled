import { vOnCompleteArgs } from "@convex-dev/workpool";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import {
  decide,
  normalizeCode,
  type Decision,
  type FoundCode,
  type RecallFacts,
} from "../shared/codes";
import { limits } from "./limits";
import { matchItem } from "./match";
import { tellPhones } from "./phone";
import { matchPool } from "./pools";
import { MAX_CODES } from "./recalls";

const MAX_ITEMS = 200;

// Watched things read in one pass of a new notice. It has to stay above what
// one list can hold (MAX_ITEMS and the sample), so that a pass always gets
// through at least one whole list.
const PAGE = 500;

/** A list's key is a long random id from the browser. Anything else is refused. */
export function listKey(list: string): string {
  if (!/^[A-Za-z0-9-]{20,64}$/.test(list)) {
    throw new ConvexError({ kind: "bad_list" as const });
  }
  return list;
}

/**
 * Is this match worth telling the person about? "Recalled" always is. A match
 * by name alone is not, when the person gave a code and the notice lists whole
 * codes: the two codes were compared and they differ.
 */
function worthTelling(
  d: Pick<Decision, "answer"> & { matchedCode?: unknown },
  itemHasCode: boolean,
  noticeListsCodes: boolean,
): boolean {
  if (d.answer === "recalled") return true;
  if (d.answer === "no_match") return false;
  if (d.matchedCode) return true;
  return !(itemHasCode && noticeListsCodes);
}

const listsWholeCodes = (codes: Array<Pick<FoundCode, "kind">>) =>
  codes.some((c) => c.kind === "model" || c.kind === "upc");

/** Adds a thing to a list and records what already matches it. */
export const add = mutation({
  args: { list: v.string(), name: v.string(), code: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const name = args.name.trim().slice(0, 200);
    const code = args.code?.trim().slice(0, 60) || undefined;
    if (!name) throw new ConvexError({ kind: "need_name" as const });

    for (const [limit, key] of [
      ["addToList", owner],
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

    const mine = await ctx.db
      .query("items")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(MAX_ITEMS);
    const norm = code ? normalizeCode(code) : "";
    const codeNorm = norm.length >= 3 ? norm : undefined;
    const same = mine.find(
      (i) =>
        i.name.toLowerCase() === name.toLowerCase() && i.codeNorm === codeNorm,
    );
    if (same) return { itemId: same._id, already: true };
    if (mine.length >= MAX_ITEMS) {
      throw new ConvexError({ kind: "list_full" as const, most: MAX_ITEMS });
    }

    const now = Date.now();
    const itemId = await ctx.db.insert("items", {
      owner,
      name,
      code,
      codeNorm,
      addedAt: now,
    });
    const { top } = await matchItem(ctx, name, code);
    for (const t of top) {
      const listsCodes = t.recall.codesToLookFor.length > 0;
      if (!worthTelling(t, codeNorm !== undefined, listsCodes)) continue;
      await ctx.db.insert("alerts", {
        owner,
        itemId,
        recallId: t.recallId,
        answer: t.answer === "recalled" ? "recalled" : "possible",
        why: t.why,
        matchedCode: t.matchedCode?.raw,
        source: "added",
        foundAt: now,
        // The person is looking at this result as they add the item.
        seenAt: now,
      });
    }
    return { itemId, already: false };
  },
});

/** A list, with what matches each thing on it. Live: it changes as notices arrive. */
export const mine = query({
  args: { list: v.string() },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const items = await ctx.db
      .query("items")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(MAX_ITEMS);
    let unseen = 0;
    const out = [];
    for (const item of items) {
      const alerts = await ctx.db
        .query("alerts")
        .withIndex("by_item_recall", (q) => q.eq("itemId", item._id))
        .take(20);
      const shown = [];
      for (const a of alerts) {
        if (a.dismissedAt) continue;
        const r = await ctx.db.get("recalls", a.recallId);
        if (!r) continue;
        if (!a.seenAt) unseen++;
        shown.push({
          id: a._id,
          answer: a.answer,
          why: a.why,
          source: a.source,
          foundAt: a.foundAt,
          seen: a.seenAt !== undefined,
          recall: {
            number: r.number,
            date: r.date,
            title: r.title,
            url: r.url,
            remedy: r.remedy,
            contact: r.contact ?? null,
            alsoCheck: a.answer === "recalled" ? (r.alsoCheck ?? null) : null,
            image: r.images[0]?.url ?? null,
          },
        });
      }
      shown.sort(
        (a, b) =>
          Number(a.answer !== "recalled") - Number(b.answer !== "recalled") ||
          b.foundAt - a.foundAt,
      );
      out.push({
        id: item._id,
        name: item.name,
        code: item.code ?? null,
        addedAt: item.addedAt,
        sample: item.sample ?? false,
        alerts: shown,
      });
    }
    out.sort((a, b) => b.addedAt - a.addedAt);
    return { items: out, unseen };
  },
});

async function ownAlert(ctx: MutationCtx, list: string, id: Id<"alerts">) {
  const owner = listKey(list);
  const alert = await ctx.db.get("alerts", id);
  // The same answer whether it is missing or someone else's.
  if (!alert || alert.owner !== owner) {
    throw new ConvexError({ kind: "not_found" as const });
  }
  return alert;
}

/** The person has looked at their new alerts. */
export const markSeen = mutation({
  args: { list: v.string() },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(1000);
    const now = Date.now();
    let marked = 0;
    for (const a of alerts) {
      if (a.seenAt) continue;
      await ctx.db.patch("alerts", a._id, { seenAt: now });
      marked++;
    }
    return marked;
  },
});

/** "This one is not mine": hide a match the person has ruled out. */
export const dismiss = mutation({
  args: { list: v.string(), alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const alert = await ownAlert(ctx, args.list, args.alertId);
    const now = Date.now();
    await ctx.db.patch("alerts", alert._id, {
      dismissedAt: now,
      seenAt: alert.seenAt ?? now,
    });
  },
});

async function forgetItem(ctx: MutationCtx, itemId: Id<"items">) {
  const alerts = await ctx.db
    .query("alerts")
    .withIndex("by_item_recall", (q) => q.eq("itemId", itemId))
    .take(500);
  for (const a of alerts) await ctx.db.delete("alerts", a._id);
  await ctx.db.delete("items", itemId);
}

/** Stops watching a thing and forgets what matched it. */
export const remove = mutation({
  args: { list: v.string(), itemId: v.id("items") },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const item = await ctx.db.get("items", args.itemId);
    if (!item || item.owner !== owner) {
      throw new ConvexError({ kind: "not_found" as const });
    }
    await forgetItem(ctx, item._id);
  },
});

/**
 * Matches one item against one notice and writes the alert, if there is
 * something to tell. Returns the alert, if it is new or raised.
 */
async function tell(
  ctx: MutationCtx,
  item: Doc<"items">,
  recall: Doc<"recalls">,
  facts: RecallFacts,
  source: "feed" | "replay",
): Promise<Id<"alerts"> | null> {
  const d = decide({ name: item.name, code: item.code }, facts);
  if (
    !worthTelling(d, item.codeNorm !== undefined, listsWholeCodes(facts.codes))
  ) {
    return null;
  }
  const alert = {
    owner: item.owner,
    itemId: item._id,
    recallId: recall._id,
    answer: d.answer === "recalled" ? ("recalled" as const) : ("possible" as const),
    why: d.why,
    matchedCode: d.matchedCode?.raw,
    source,
    foundAt: Date.now(),
  };
  const existing = await ctx.db
    .query("alerts")
    .withIndex("by_item_recall", (q) =>
      q.eq("itemId", item._id).eq("recallId", recall._id),
    )
    .unique();
  if (!existing) {
    return await ctx.db.insert("alerts", alert);
  }
  if (existing.answer === "possible" && alert.answer === "recalled") {
    // An edited notice now lists this item's code. Tell the person again,
    // even if they had put the earlier "possible" aside.
    await ctx.db.replace("alerts", existing._id, alert);
    return existing._id;
  }
  return null;
}

/**
 * Matches one notice against every watched item. Queued by `upsertBatch` for
 * each notice it saves. Returns how many alerts this pass made or raised.
 *
 * Every item is read and put to the same rule that answers a check, so no list
 * can be left out for being one of many. Items are read in order of list, a
 * page at a time, and a list is never split between two pages, which keeps its
 * phone to one message. The work is notices times items: fine for the daily
 * feed, and the thing to change before reloading the whole archive for a great
 * many lists.
 */
export const matchNotice = internalMutation({
  args: { recallId: v.id("recalls"), after: v.optional(v.string()) },
  handler: async (ctx, { recallId, after }): Promise<number> => {
    const r = await ctx.db.get("recalls", recallId);
    if (!r) return 0;
    const codes = await ctx.db
      .query("recallCodes")
      .withIndex("by_recall", (q) => q.eq("recallId", recallId))
      .take(MAX_CODES);
    const facts = { nameText: r.nameText, brandText: r.brandText, codes };

    let items = await ctx.db
      .query("items")
      .withIndex("by_owner", (q) => q.gt("owner", after ?? ""))
      .take(PAGE);
    // A full page may stop partway through its last list, so that list waits
    // for the next one.
    let next: string | undefined;
    if (items.length === PAGE) {
      const cut = items[PAGE - 1].owner;
      items = items.filter((i) => i.owner !== cut);
      next = items[items.length - 1]?.owner;
    }

    const made = [];
    for (const item of items) {
      if (item.sample) continue;
      const alertId = await tell(ctx, item, r, facts, "feed");
      if (alertId) made.push({ owner: item.owner, alertId });
    }
    await tellPhones(ctx, recallId, made);
    if (next !== undefined) {
      // Through the pool, so a later page that fails is reported too.
      await matchPool.enqueueMutation(
        ctx,
        internal.watch.matchNotice,
        { recallId, after: next },
        { onComplete: internal.watch.matched },
      );
    }
    return made.length;
  },
});

// The notice that "see it catch one" delivers: Anker's PowerCore 10000 power
// bank, recalled on June 12, 2025.
const REPLAY = { number: "25338", name: "Anker power bank", code: "A1263" };
const REPLAY_AFTER_MS = 5000;

/**
 * "See it catch one." Puts a power bank on this list as if it had been added
 * before its recall, and queues the real notice to be matched against it a few
 * seconds later by the same code that handles a new notice. It touches this
 * list only, and the alert it makes is marked as a replay.
 */
export const startReplay = mutation({
  args: { list: v.string() },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const { ok, retryAfter } = await limits.limit(ctx, "addToList", { key: owner });
    if (!ok) {
      throw new ConvexError({
        kind: "slow_down" as const,
        seconds: Math.max(1, Math.ceil(retryAfter / 1000)),
      });
    }
    const mine = await ctx.db
      .query("items")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(MAX_ITEMS);
    for (const old of mine.filter((i) => i.sample)) await forgetItem(ctx, old._id);
    if (mine.filter((i) => !i.sample).length >= MAX_ITEMS) {
      throw new ConvexError({ kind: "list_full" as const, most: MAX_ITEMS });
    }
    const itemId = await ctx.db.insert("items", {
      owner,
      name: REPLAY.name,
      code: REPLAY.code,
      codeNorm: normalizeCode(REPLAY.code),
      addedAt: Date.now(),
      sample: true,
    });
    await ctx.scheduler.runAfter(REPLAY_AFTER_MS, internal.watch.deliverReplay, {
      itemId,
    });
    return { itemId, seconds: REPLAY_AFTER_MS / 1000 };
  },
});

export const deliverReplay = internalMutation({
  args: { itemId: v.id("items") },
  handler: async (ctx, { itemId }): Promise<boolean> => {
    const item = await ctx.db.get("items", itemId);
    if (!item) return false;
    const r = await ctx.db
      .query("recalls")
      .withIndex("by_source_number", (q) =>
        q.eq("source", "cpsc").eq("number", REPLAY.number),
      )
      .unique();
    if (!r) return false;
    const codes = await ctx.db
      .query("recallCodes")
      .withIndex("by_recall", (q) => q.eq("recallId", r._id))
      .take(MAX_CODES);
    const facts = { nameText: r.nameText, brandText: r.brandText, codes };
    const alertId = await tell(ctx, item, r, facts, "replay");
    if (alertId) await tellPhones(ctx, r._id, [{ owner: item.owner, alertId }]);
    return alertId !== null;
  },
});

/**
 * A matching job that failed means somebody may never hear about a recall, so
 * it is reported rather than left in a log.
 */
export const matched = internalMutation({
  args: vOnCompleteArgs(),
  handler: async (ctx, { result }) => {
    if (result.kind !== "failed") return;
    await ctx.scheduler.runAfter(0, internal.sentry.failure, {
      where: "watch.matchNotice",
      message: result.error.slice(0, 500),
    });
  },
});
