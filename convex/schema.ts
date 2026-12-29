import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const codeKind = v.union(
  v.literal("model"),
  v.literal("part"),
  v.literal("upc"),
  v.literal("serial"),
  v.literal("batch"),
);

export const answer = v.union(
  v.literal("recalled"),
  v.literal("possible"),
  v.literal("no_match"),
);

export default defineSchema({
  // One row per recall notice, as the agency published it.
  recalls: defineTable({
    source: v.literal("cpsc"),
    number: v.string(),
    date: v.string(), // YYYY-MM-DD
    lastPublished: v.string(),
    title: v.string(),
    url: v.string(),
    description: v.string(),
    // Title, product names and makers in one string, for search and matching.
    nameText: v.string(),
    // Who made or sold it, for telling makers apart when a code is short.
    brandText: v.optional(v.string()),
    productNames: v.array(v.string()),
    hazard: v.string(),
    remedy: v.string(),
    remedyOptions: v.array(v.string()),
    images: v.array(v.object({ url: v.string(), caption: v.string() })),
    // Which version of the code-finding rules read this notice.
    rules: v.optional(v.number()),
    modelCodeCount: v.number(),
    // True when the notice lists more codes than we keep.
    codesCut: v.boolean(),
  })
    .index("by_source_number", ["source", "number"])
    .index("by_date", ["date"])
    .searchIndex("search_name", { searchField: "nameText" }),

  // One row per code a notice lists. `norm` is what gets compared.
  recallCodes: defineTable({
    recallId: v.id("recalls"),
    norm: v.string(),
    raw: v.string(),
    kind: codeKind,
    start: v.number(),
    end: v.number(),
    weak: v.boolean(),
  })
    .index("by_norm", ["norm"])
    .index("by_recall", ["recallId"]),

  // One row per feed check, so the app can say when it last looked.
  feedRuns: defineTable({
    source: v.literal("cpsc"),
    window: v.string(),
    status: v.union(v.literal("running"), v.literal("ok"), v.literal("error")),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
    fetched: v.number(),
    added: v.number(),
    changed: v.number(),
    error: v.optional(v.string()),
  }).index("by_source_status", ["source", "status", "startedAt"]),

  // One row per check anyone runs. Later this becomes the compliance log.
  checks: defineTable({
    name: v.string(),
    code: v.optional(v.string()),
    answer,
    recallNumbers: v.array(v.string()),
    at: v.number(),
  }).index("by_at", ["at"]),
});
