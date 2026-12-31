import rateLimiter from "@convex-dev/rate-limiter/test";
import workpool from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, test } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import notices from "./fixtures/notices.json";

const modules = import.meta.glob("../convex/**/*.ts");

// The same shape convex/feeds.ts builds from the public feed.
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

async function loaded() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workpool.register(t, "matchPool");
  await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
  return t;
}

describe("saving notices", () => {
  test("saves each notice with the codes found in it", async () => {
    const t = await loaded();
    const rows = await t.run(async (ctx) => {
      const crib = await ctx.db
        .query("recalls")
        .withIndex("by_source_number", (q) => q.eq("source", "cpsc").eq("number", "23775"))
        .unique();
      const codes = await ctx.db
        .query("recallCodes")
        .withIndex("by_recall", (q) => q.eq("recallId", crib!._id))
        .take(10);
      return { crib, codes };
    });
    expect(rows.crib?.modelCodeCount).toBe(1);
    expect(rows.codes.map((c) => c.norm)).toEqual(["2850473"]);
  });

  test("loading the same notices twice changes nothing", async () => {
    const t = await loaded();
    const again = await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    expect(again).toEqual({ added: 0, changed: 0 });
  });

  test("the first page shows the newest notices, and only those with a photo", async () => {
    const t = await loaded();
    await t.mutation(internal.recalls.upsertBatch, {
      recalls: [
        { ...incoming[0], number: "99001", date: "2030-01-02", images: [] },
        { ...incoming[0], number: "99002", date: "2030-01-01", images: [{ url: "https://x.test/a.jpg", caption: "" }] },
      ],
    });
    const latest = await t.query(api.recalls.latest);
    expect(latest[0].number).toBe("99002");
    expect(latest.length).toBeLessThanOrEqual(10);
    expect(latest.every((r) => r.image.url.startsWith("https://"))).toBe(true);
    expect(latest.map((r) => r.date)).toEqual(latest.map((r) => r.date).sort().reverse());
  });

  test("an edited notice replaces its old codes", async () => {
    const t = await loaded();
    const edited = incoming
      .filter((r) => r.number === "23775")
      .map((r) => ({
        ...r,
        lastPublished: "2027-01-01T00:00:00",
        description: "This recall involves the crib with model number 9990001.",
      }));
    const out = await t.mutation(internal.recalls.upsertBatch, { recalls: edited });
    expect(out).toEqual({ added: 0, changed: 1 });
    const oldCode = await t.mutation(api.check.item, { name: "crib", code: "2850473" });
    expect(oldCode.answer).not.toBe("recalled");
    const newCode = await t.mutation(api.check.item, {
      name: "Pottery Barn Kids Penny crib",
      code: "9990001",
    });
    expect(newCode.answer).toBe("recalled");
  });
});

describe("when the rules change", () => {
  test("a notice read by older rules gets its codes found again", async () => {
    const t = await loaded();
    // Make one notice look as if older rules had read it, and had found a
    // code the present rules would not.
    await t.run(async (ctx) => {
      const crib = await ctx.db
        .query("recalls")
        .withIndex("by_source_number", (q) => q.eq("source", "cpsc").eq("number", "23775"))
        .unique();
      await ctx.db.patch("recalls", crib!._id, { rules: 1 });
      await ctx.db.insert("recallCodes", {
        recallId: crib!._id,
        norm: "STALE1",
        raw: "STALE-1",
        kind: "model",
        start: 0,
        end: 7,
        weak: false,
      });
    });
    const out = await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    expect(out).toEqual({ added: 0, changed: 1 });
    const stale = await t.run(async (ctx) =>
      ctx.db
        .query("recallCodes")
        .withIndex("by_norm", (q) => q.eq("norm", "STALE1"))
        .take(5),
    );
    expect(stale).toEqual([]);
  });
});

describe("checking an item", () => {
  test("a code on the label finds its notice, with no name given", async () => {
    const t = await loaded();
    const out = await t.mutation(api.check.item, { name: "", code: "cr 04-13" });
    expect(out.answer).toBe("recalled");
    expect(out.results[0].recall.number).toBe("21115");
    expect(out.results[0].matchedCode?.raw).toBe("CR-04-13");
  });

  test("a code that is in no notice is not recalled", async () => {
    const t = await loaded();
    const out = await t.mutation(api.check.item, { name: "", code: "CR-04-99" });
    expect(out.answer).toBe("no_match");
    expect(out.results).toEqual([]);
  });

  test("every check is written down", async () => {
    const t = await loaded();
    await t.mutation(api.check.item, { name: "", code: "2850473" });
    const log = await t.run((ctx) => ctx.db.query("checks").take(5));
    expect(log).toHaveLength(1);
    expect(log[0].answer).toBe("recalled");
    expect(log[0].recallNumbers).toEqual(["23775"]);
  });

  test("an empty check is refused", async () => {
    const t = await loaded();
    await expect(t.mutation(api.check.item, { name: "  " })).rejects.toThrow();
  });
});

describe("limits on checking", () => {
  const blade = { name: "saw blade", code: "DWA11060" };

  test("one device is slowed down after ten checks in a row", async () => {
    const t = await loaded();
    for (let i = 0; i < 10; i++) {
      await t.mutation(api.check.item, { ...blade, device: "device-aaaa-1111" });
    }
    const eleventh = await t
      .mutation(api.check.item, { ...blade, device: "device-aaaa-1111" })
      .then(() => null, (err: unknown) => err);
    expect(eleventh).toBeInstanceOf(ConvexError);
    const data = (eleventh as ConvexError<{ kind: string; seconds: number }>).data;
    expect(data.kind).toBe("slow_down");
    expect(data.seconds).toBeGreaterThan(0);
  });

  test("a refused check is not written down, and another device still gets through", async () => {
    const t = await loaded();
    for (let i = 0; i < 10; i++) {
      await t.mutation(api.check.item, { ...blade, device: "device-aaaa-1111" });
    }
    await t.mutation(api.check.item, { ...blade, device: "device-aaaa-1111" }).catch(() => null);
    const other = await t.mutation(api.check.item, { ...blade, device: "device-bbbb-2222" });
    expect(other.answer).toBe("recalled");
    const written = await t.run(async (ctx) => ctx.db.query("checks").take(50));
    expect(written.length).toBe(11);
  });
});

describe("what comes with the answer", () => {
  test("a notice limited to some serial numbers says so, and only when the code matched", async () => {
    const t = await loaded();
    const hit = await t.mutation(api.check.item, { name: "Anker power bank", code: "A1263" });
    expect(hit.answer).toBe("recalled");
    expect(hit.results[0].alsoCheck).toContain("qualifying serial numbers");
    const near = await t.mutation(api.check.item, { name: "Anker power bank", code: "A1264" });
    expect(near.answer).toBe("possible");
    expect(near.results[0].alsoCheck).toBeUndefined();
  });

  test("a barcode listed beside the notice counts as written in it", async () => {
    const t = await loaded();
    const crib = incoming.filter((r) => r.number === "23775");
    await t.mutation(internal.recalls.upsertBatch, {
      recalls: crib.map((r) => ({ ...r, lastPublished: "2027-01-02", upcs: ["840059614922"] })),
    });
    const out = await t.mutation(api.check.item, { name: "", code: "8 40059 61492 2" });
    expect(out.answer).toBe("recalled");
    expect(out.results[0].why).toContain("barcode");
  });
});
