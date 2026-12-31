import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import { matchItem } from "./match";

/**
 * For measuring, never called by the app: checks some items and reports how
 * much of the database that read, and where the notice each item was taken
 * from was placed (0 when it is not among the five shown).
 * `scripts/measure-search.ts` runs it.
 */
export const many = internalQuery({
  args: {
    items: v.array(
      v.object({
        name: v.string(),
        code: v.optional(v.string()),
        want: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, { items }) => {
    const out = [];
    for (const { name, code, want } of items) {
      const before = await ctx.meta.getTransactionMetrics();
      const { overall, top } = await matchItem(ctx, name, code);
      const after = await ctx.meta.getTransactionMetrics();
      out.push({
        name,
        answer: overall,
        place: top.findIndex((t) => t.recall.number === want) + 1,
        bytesRead: after.bytesRead.used - before.bytesRead.used,
        top: top.map(
          (t) => `${t.answer} ${t.recall.date} ${t.recall.title.slice(0, 80)}`,
        ),
      });
    }
    return out;
  },
});
