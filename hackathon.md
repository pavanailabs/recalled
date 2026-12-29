# Hackathon log

- **Project:** Recalled
- **Event:** Build Break
- **What it does:** Tells you whether a consumer product has been recalled in the United States: type what it is and the model code on its label, and it answers "recalled", "possible" or "no match" from the official recall notices, with the notice, its photos and what to do.
- **Live app:** not deployed
- **Repo:** private
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex
- **Convex features:** schema, tables, indexes, full-text search, queries, mutations, actions, crons, scheduled functions, realtime queries
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-29T07:13:21Z
- **Last updated:** 2026-12-29T07:13:21Z

## Partner evidence

- **Convex:** stores every recall notice and the model codes found in it, checks an item against them inside one mutation and writes each check down, loads the feed by action a year at a time through the scheduler, re-reads it daily by cron, and searches notice names with a full-text index. The page reads the feed's status from a live query (`convex/schema.ts`, `convex/recalls.ts`, `convex/check.ts`, `convex/feeds.ts`, `convex/crons.ts`, `src/App.tsx`)

## Log

### 2026-12-29 - 4f35e5c
First working version, started from Convex's React and Vite starter. Type an item
and the code on its label and get one of three answers. Only a code written word
for word in a notice can make it "recalled"; a close name is "possible", and the
page shows the notice's own photos (`convex/check.ts`, `shared/codes.ts`,
`src/App.tsx`). The model codes are found by plain code in the same transaction
that saves each notice (`convex/recalls.ts`). Loaded all 10,144 notices of the US
product recall feed, 1973 to December 2026, into a local Convex backend; nothing
is deployed. A script measures the rules on the whole feed: 994 of 1,000 real
items with a retyped code came back "recalled", and 0 of 957 look-alikes with a
code one character off did. Those codes come from the same extractor, so this
tests the lookup, not whether every extracted code is right; about half the
notices list no model code at all (`scripts/measure.ts`, `tests/`). Convex
features: schema, indexes, full-text search, queries, mutations, actions, cron,
scheduled functions, realtime query.
