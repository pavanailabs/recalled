import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { deviceKey, limits } from "./limits";
import { matchItem } from "./match";

/**
 * Checks one item against every notice. A mutation, not a query, because each
 * check is written down.
 * The matching itself is in `match.ts`.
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

    const { overall, top: found } = await matchItem(ctx, name, code);
    const top = found.map(({ recallId: _id, ...rest }) => rest);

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
