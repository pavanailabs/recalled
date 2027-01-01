import rateLimiter from "@convex-dev/rate-limiter/test";
import workpool from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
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

// Notice 27141: DEWALT saw blades, which lists the code DWA11060.
const BLADE = "27141";
const blade = incoming.find((r) => r.number === BLADE)!;
const others = incoming.filter((r) => r.number !== BLADE);

const MINE = "list-aaaaaaaa-1111-2222-3333";
const THEIRS = "list-bbbbbbbb-4444-5555-6666";

function fresh() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workpool.register(t, "matchPool");
  return t;
}

/** Runs the queued matching jobs to the end. */
async function settle(t: ReturnType<typeof fresh>) {
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

const refusal = async (p: Promise<unknown>) => {
  const err = await p.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(ConvexError);
  return (err as ConvexError<{ kind: string }>).data.kind;
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("adding a thing to watch", () => {
  test("what already matches is recorded, and counts as seen", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "dwa 11060" });
    const { items, unseen } = await t.query(api.watch.mine, { list: MINE });
    expect(items).toHaveLength(1);
    expect(items[0].alerts[0]).toMatchObject({
      answer: "recalled",
      source: "added",
      seen: true,
      recall: { number: BLADE },
    });
    expect(unseen).toBe(0);
  });

  test("adding the same thing twice keeps one", async () => {
    const t = fresh();
    await t.mutation(api.watch.add, { list: MINE, name: "Crib", code: "AB-1234" });
    const again = await t.mutation(api.watch.add, { list: MINE, name: "crib", code: "ab1234" });
    expect(again.already).toBe(true);
    expect((await t.query(api.watch.mine, { list: MINE })).items).toHaveLength(1);
  });

  test("a key that is too short to be a list key is refused", async () => {
    const t = fresh();
    expect(await refusal(t.mutation(api.watch.add, { list: "abc", name: "Crib" }))).toBe("bad_list");
    expect(await refusal(t.query(api.watch.mine, { list: "abc" }))).toBe("bad_list");
  });
});

describe("a notice that arrives later", () => {
  test("alerts the person watching the item it names", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: others });
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
    expect((await t.query(api.watch.mine, { list: MINE })).items[0].alerts).toEqual([]);

    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);

    const after = await t.query(api.watch.mine, { list: MINE });
    expect(after.unseen).toBe(1);
    expect(after.items[0].alerts[0]).toMatchObject({
      answer: "recalled",
      source: "feed",
      seen: false,
      recall: { number: BLADE },
    });

    expect(await t.mutation(api.watch.markSeen, { list: MINE })).toBe(1);
    expect((await t.query(api.watch.mine, { list: MINE })).unseen).toBe(0);
  });

  test("does not alert when the item's code and the notice's codes differ", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: others });
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA99999" });
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    const { items, unseen } = await t.query(api.watch.mine, { list: MINE });
    expect(items[0].alerts).toEqual([]);
    expect(unseen).toBe(0);
  });

  test("alerts as possible when the item has no code to compare", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: others });
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade" });
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    const { items } = await t.query(api.watch.mine, { list: MINE });
    expect(items[0].alerts[0]).toMatchObject({ answer: "possible", source: "feed" });
  });

  test("an edited notice that now lists the code raises possible to recalled", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: others });
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
    // First published with no codes in it.
    await t.mutation(internal.recalls.upsertBatch, {
      recalls: [{ ...blade, description: "This recall involves certain saw blades.", lastPublished: "first" }],
    });
    await settle(t);
    let now = await t.query(api.watch.mine, { list: MINE });
    expect(now.items[0].alerts[0]).toMatchObject({ answer: "possible" });
    await t.mutation(api.watch.dismiss, { list: MINE, alertId: now.items[0].alerts[0].id });
    expect((await t.query(api.watch.mine, { list: MINE })).items[0].alerts).toEqual([]);

    // Then edited to list them.
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    now = await t.query(api.watch.mine, { list: MINE });
    expect(now.items[0].alerts).toHaveLength(1);
    expect(now.items[0].alerts[0]).toMatchObject({ answer: "recalled", seen: false });
  });

  test("loading the same notice again does not alert twice", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: others });
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    await t.mutation(internal.recalls.upsertBatch, {
      recalls: [{ ...blade, lastPublished: "edited again" }],
    });
    await settle(t);
    expect((await t.query(api.watch.mine, { list: MINE })).items[0].alerts).toHaveLength(1);
  });
});

describe("a notice reaches every list, however many there are", () => {
  /** Puts things on many lists at once, past the limit on how fast one is added. */
  async function crowd(
    t: ReturnType<typeof fresh>,
    lists: number,
    thing: { name: string; code?: string; codeNorm?: string },
  ) {
    await t.run(async (ctx) => {
      for (let i = 0; i < lists; i++) {
        const owner = `list-crowd-${String(i).padStart(12, "0")}`;
        await ctx.db.insert("items", { owner, ...thing, addedAt: Date.now() });
      }
    });
  }

  const alerted = (t: ReturnType<typeof fresh>) =>
    t.run(async (ctx) => {
      const alerts = await ctx.db.query("alerts").collect();
      return { alerts: alerts.length, lists: new Set(alerts.map((a) => a.owner)).size };
    });

  test("more than fifty lists watching one model number", async () => {
    const t = fresh();
    await crowd(t, 120, { name: "saw blade", code: "DWA11060", codeNorm: "DWA11060" });
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect(await alerted(t)).toEqual({ alerts: 120, lists: 120 });
  });

  test("more lists than one pass reads, matched by name alone", async () => {
    const t = fresh();
    await crowd(t, 1203, { name: "DeWalt saw blade" });
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect(await alerted(t)).toEqual({ alerts: 1203, lists: 1203 });
  });
});

describe("one list cannot reach another", () => {
  test("another key sees nothing and can remove or dismiss nothing", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    const { itemId } = await t.mutation(api.watch.add, {
      list: MINE,
      name: "DeWalt saw blade",
      code: "DWA11060",
    });
    const mine = await t.query(api.watch.mine, { list: MINE });
    const alertId = mine.items[0].alerts[0].id;

    expect((await t.query(api.watch.mine, { list: THEIRS })).items).toEqual([]);
    expect(await refusal(t.mutation(api.watch.remove, { list: THEIRS, itemId }))).toBe("not_found");
    expect(await refusal(t.mutation(api.watch.dismiss, { list: THEIRS, alertId }))).toBe("not_found");
    expect((await t.query(api.watch.mine, { list: MINE })).items[0].alerts).toHaveLength(1);
  });

  test("removing a thing removes its alerts", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    const { itemId } = await t.mutation(api.watch.add, {
      list: MINE,
      name: "DeWalt saw blade",
      code: "DWA11060",
    });
    await t.mutation(api.watch.remove, { list: MINE, itemId });
    expect((await t.query(api.watch.mine, { list: MINE })).items).toEqual([]);
    const left = await t.run(async (ctx) => ctx.db.query("alerts").take(10));
    expect(left).toEqual([]);
  });
});

describe("see it catch one", () => {
  test("the real notice arrives on this list a few seconds later, marked as a replay", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    await t.mutation(api.watch.startReplay, { list: MINE });
    const before = await t.query(api.watch.mine, { list: MINE });
    expect(before.items).toHaveLength(1);
    expect(before.items[0]).toMatchObject({ sample: true, alerts: [] });

    await settle(t);
    const after = await t.query(api.watch.mine, { list: MINE });
    expect(after.unseen).toBe(1);
    expect(after.items[0].alerts[0]).toMatchObject({
      answer: "recalled",
      source: "replay",
      seen: false,
      recall: { number: "25338" },
    });
    expect(after.items[0].alerts[0].recall.alsoCheck).toContain("qualifying serial numbers");
  });

  test("it leaves the notice, other lists and the person's own things alone", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    await t.mutation(api.watch.add, { list: THEIRS, name: "Anker power bank", code: "A1263" });
    await t.mutation(api.watch.add, { list: MINE, name: "Anker power bank", code: "A1263" });
    const theirs = await t.query(api.watch.mine, { list: THEIRS });
    await t.mutation(api.watch.startReplay, { list: MINE });
    await settle(t);
    expect(await t.query(api.watch.mine, { list: THEIRS })).toEqual(theirs);
    const mine = await t.query(api.watch.mine, { list: MINE });
    expect(mine.items.filter((i) => !i.sample)).toHaveLength(1);
    const check = await t.mutation(api.check.item, { name: "Anker power bank", code: "A1263" });
    expect(check.answer).toBe("recalled");
  });

  test("running it twice keeps one sample", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    await t.mutation(api.watch.startReplay, { list: MINE });
    await t.mutation(api.watch.startReplay, { list: MINE });
    await settle(t);
    const { items, unseen } = await t.query(api.watch.mine, { list: MINE });
    expect(items).toHaveLength(1);
    expect(unseen).toBe(1);
  });
});
