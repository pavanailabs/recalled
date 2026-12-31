import rateLimiter from "@convex-dev/rate-limiter/test";
import workpool from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, test } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import notices from "./fixtures/notices.json";

const modules = import.meta.glob("../convex/**/*.ts");

const incoming = notices.map((r) => ({
  number: r.RecallNumber,
  date: r.RecallDate.slice(0, 10),
  lastPublished: r.LastPublishDate,
  title: r.Title,
  url: r.URL,
  description: r.Description,
  productNames: r.Products.map((p) => p.Name),
  makers: r.Manufacturers.map((m) => m.Name),
  hazard: r.Hazards.map((h) => h.Name).join(" "),
  remedy: r.Remedies.map((x) => x.Name).join(" "),
  remedyOptions: r.RemedyOptions.map((o) => o.Option),
  images: r.Images.slice(0, 6).map((i) => ({ url: i.URL, caption: i.Caption ?? "" })),
}));

const SHOP = "list-shop-aaaa-1111-2222-3333";
const OTHER = "list-other-bbbb-4444-5555-6666";

async function loaded() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workpool.register(t, "matchPool");
  await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
  return t;
}

const refusal = async (p: Promise<unknown>) => {
  const err = await p.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(ConvexError);
  return (err as ConvexError<{ kind: string }>).data.kind;
};

async function threeLines(t: Awaited<ReturnType<typeof loaded>>) {
  const shelfId = await t.mutation(api.shelf.start, { list: SHOP, title: "Monday intake" });
  await t.mutation(api.shelf.addLine, { list: SHOP, shelfId, name: "DeWalt saw blade", code: "DWA11060" });
  await t.mutation(api.shelf.addLine, { list: SHOP, shelfId, name: "DeWalt saw blade" });
  await t.mutation(api.shelf.addLine, { list: SHOP, shelfId, name: "bamboo cutting board", code: "XK-4410" });
  return shelfId;
}

describe("a shelf check", () => {
  test("each line gets its answer and the counts add up", async () => {
    const t = await loaded();
    const shelfId = await threeLines(t);
    const shelf = (await t.query(api.shelf.open, { list: SHOP, shelfId }))!;
    expect(shelf).toMatchObject({ title: "Monday intake", recalled: 1, possible: 1, noMatch: 1 });
    // Newest first.
    expect(shelf.lines.map((l) => l.answer)).toEqual(["no_match", "possible", "recalled"]);
    expect(shelf.lines[2].notices[0]).toMatchObject({ number: "27141", answer: "recalled" });
    expect(shelf.lines[0].notices).toEqual([]);
  });

  test("a mistyped line can be taken off before closing", async () => {
    const t = await loaded();
    const shelfId = await threeLines(t);
    const before = (await t.query(api.shelf.open, { list: SHOP, shelfId }))!;
    await t.mutation(api.shelf.removeLine, { list: SHOP, lineId: before.lines[0].id });
    const after = (await t.query(api.shelf.open, { list: SHOP, shelfId }))!;
    expect(after.noMatch).toBe(0);
    expect(after.lines).toHaveLength(2);
  });

  test("an empty shelf check cannot be closed", async () => {
    const t = await loaded();
    const shelfId = await t.mutation(api.shelf.start, { list: SHOP });
    expect(await refusal(t.mutation(api.shelf.close, { list: SHOP, shelfId }))).toBe("empty");
  });
});

describe("the record of a closed shelf check", () => {
  test("anyone with its id can read it, and it does not say whose it is", async () => {
    const t = await loaded();
    const shelfId = await threeLines(t);
    const { record } = await t.mutation(api.shelf.close, { list: SHOP, shelfId });
    const seen = await t.query(api.shelf.record, { record });
    expect(seen).toMatchObject({
      title: "Monday intake",
      recalled: 1,
      possible: 1,
      noMatch: 1,
      // The newest notice among the fixtures.
      listNewest: "2026-12-17",
    });
    expect(seen!.rules).toBeGreaterThan(0);
    expect(seen!.lines).toHaveLength(3);
    expect(JSON.stringify(seen)).not.toContain(SHOP);
  });

  test("nothing changes a closed shelf check", async () => {
    const t = await loaded();
    const shelfId = await threeLines(t);
    const { record } = await t.mutation(api.shelf.close, { list: SHOP, shelfId });
    const shelf = (await t.query(api.shelf.open, { list: SHOP, shelfId }))!;
    expect(
      await refusal(t.mutation(api.shelf.addLine, { list: SHOP, shelfId, name: "Crib" })),
    ).toBe("closed");
    expect(
      await refusal(t.mutation(api.shelf.removeLine, { list: SHOP, lineId: shelf.lines[0].id })),
    ).toBe("closed");
    // Closing again gives the same record.
    expect(await t.mutation(api.shelf.close, { list: SHOP, shelfId })).toEqual({ record });
  });

  test("an open shelf check has no record, and a made-up id finds nothing", async () => {
    const t = await loaded();
    await threeLines(t);
    expect(await t.query(api.shelf.record, { record: "00000000-0000-4000-8000-000000000000" })).toBeNull();
    expect(await t.query(api.shelf.record, { record: "x" })).toBeNull();
  });
});

describe("one list cannot reach another's shelf checks", () => {
  test("another key cannot read, add to, or close it", async () => {
    const t = await loaded();
    const shelfId = await threeLines(t);
    expect(await t.query(api.shelf.mine, { list: OTHER })).toEqual([]);
    expect(await t.query(api.shelf.open, { list: OTHER, shelfId })).toBeNull();
    // A mistyped address gets the same answer, so neither says which it is.
    expect(await t.query(api.shelf.open, { list: OTHER, shelfId: "mistyped" })).toBeNull();
    expect(
      await refusal(t.mutation(api.shelf.addLine, { list: OTHER, shelfId, name: "Crib" })),
    ).toBe("not_found");
    expect(await refusal(t.mutation(api.shelf.close, { list: OTHER, shelfId }))).toBe("not_found");
  });
});
