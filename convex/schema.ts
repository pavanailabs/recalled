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

export const foundCode = v.object({
  norm: v.string(),
  raw: v.string(),
  kind: codeKind,
  start: v.number(),
  end: v.number(),
  weak: v.boolean(),
});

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
    // How to reach the maker, as the notice prints it.
    contact: v.optional(v.string()),
    // The notice's sentence limiting it to some serial numbers or dates.
    alsoCheck: v.optional(v.string()),
    images: v.array(v.object({ url: v.string(), caption: v.string() })),
    // Which version of the code-finding rules read this notice.
    rules: v.optional(v.number()),
    modelCodeCount: v.number(),
    // True when the notice lists more codes than we keep.
    codesCut: v.boolean(),
  })
    .index("by_source_number", ["source", "number"])
    .index("by_date", ["date"]),

  // The few words of a notice that matching needs, kept apart from its long
  // text and photos. A check looks through dozens of these and then opens at
  // most five notices. Written in the same transaction as the notice.
  recallNames: defineTable({
    recallId: v.id("recalls"),
    date: v.string(),
    nameText: v.string(),
    brandText: v.string(),
    // Beginnings and endings of codes, for "model numbers starting with 3RC".
    parts: v.array(foundCode),
    // The first model codes, to tell a person what to look for on the label.
    lookFor: v.array(v.string()),
  })
    .index("by_recall", ["recallId"])
    .index("by_date", ["date"])
    .searchIndex("search_name", { searchField: "nameText" })
    .searchIndex("search_brand", { searchField: "brandText" }),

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

  // A thing somebody asked us to keep watching. `owner` is the key of their
  // list: a long random id their browser made, which works like a password
  // for the list until accounts exist.
  items: defineTable({
    owner: v.string(),
    name: v.string(),
    code: v.optional(v.string()),
    codeNorm: v.optional(v.string()),
    addedAt: v.number(),
    // A thing put on the list by "see it catch one", not by the person.
    sample: v.optional(v.boolean()),
  })
    .index("by_owner", ["owner"])
    .index("by_codeNorm", ["codeNorm"])
    .searchIndex("search_name", { searchField: "name" }),

  // A notice that matches a watched item. "added" means it was found when the
  // item was added; "feed" means the notice was published or edited later.
  alerts: defineTable({
    owner: v.string(),
    itemId: v.id("items"),
    recallId: v.id("recalls"),
    answer: v.union(v.literal("recalled"), v.literal("possible")),
    why: v.string(),
    matchedCode: v.optional(v.string()),
    source: v.union(
      v.literal("added"),
      v.literal("feed"),
      // An old notice delivered again to one list, to show what happens.
      v.literal("replay"),
    ),
    foundAt: v.number(),
    seenAt: v.optional(v.number()),
    dismissedAt: v.optional(v.number()),
  })
    .index("by_owner", ["owner"])
    .index("by_item_recall", ["itemId", "recallId"])
    .index("by_recall", ["recallId"]),

  // The chat that gets a list's alerts. One per list; a chat can have several.
  phones: defineTable({
    owner: v.string(),
    // Photon's id for the conversation. Never sent to the page.
    spaceId: v.string(),
    linkedAt: v.number(),
    // When an alert last failed to go out.
    failedAt: v.optional(v.number()),
  })
    .index("by_owner", ["owner"])
    .index("by_space", ["spaceId"]),

  // Codes waiting to link a chat to a list. Each works once, for ten minutes.
  phoneCodes: defineTable({
    code: v.string(),
    owner: v.string(),
    expiresAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_owner", ["owner"]),

  // A shelf check: a shop or daycare checks a batch of things in one sitting
  // and closes it to get a dated record. Once closed it is never changed.
  shelves: defineTable({
    owner: v.string(),
    title: v.string(),
    startedAt: v.number(),
    closedAt: v.optional(v.number()),
    // The public id of the record, made when the check is closed.
    record: v.optional(v.string()),
    // What the recall list covered when the check was closed.
    listNewest: v.optional(v.string()),
    listCheckedAt: v.optional(v.number()),
    rules: v.optional(v.number()),
    recalled: v.number(),
    possible: v.number(),
    noMatch: v.number(),
    // Set when the lines were read from a shop's web page.
    page: v.optional(
      v.object({
        url: v.string(),
        state: v.union(
          v.literal("reading"),
          v.literal("done"),
          v.literal("empty"),
          v.literal("failed"),
        ),
        // Products left out because the page does not print them.
        dropped: v.optional(v.number()),
        // Products on the page beyond the most one check takes.
        unchecked: v.optional(v.number()),
      }),
    ),
  })
    .index("by_owner", ["owner"])
    .index("by_record", ["record"]),

  shelfLines: defineTable({
    shelfId: v.id("shelves"),
    name: v.string(),
    code: v.optional(v.string()),
    answer,
    why: v.string(),
    alsoCheck: v.optional(v.string()),
    // The notices behind the answer, best first.
    notices: v.array(
      v.object({
        number: v.string(),
        date: v.string(),
        title: v.string(),
        url: v.string(),
        answer: v.union(v.literal("recalled"), v.literal("possible")),
      }),
    ),
    at: v.number(),
  }).index("by_shelf", ["shelfId"]),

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
