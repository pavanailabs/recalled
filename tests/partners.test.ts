import rateLimiter from "@convex-dev/rate-limiter/test";
import workpool from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { parseDsn } from "../convex/sentry";
import { onThePage, pageAddress } from "../convex/site";
import notices from "./fixtures/notices.json";

// Every partner's reply here is made up. These tests show what the app does
// with a reply, not that the partner sends one.

const modules = import.meta.glob("../convex/**/*.ts");
const LIST = "list-aaaaaaaa-1111-2222-3333";
const DSN = "https://abc123@o1.ingest.sentry.io/42";

const incoming = notices.map((r) => ({
  number: r.RecallNumber,
  date: r.RecallDate.slice(0, 10),
  lastPublished: r.LastPublishDate,
  title: r.Title,
  url: r.URL,
  description: r.Description,
  productNames: r.Products.map((p) => p.Name),
  makers: r.Manufacturers.map((m) => m.Name),
  hazard: "",
  remedy: "",
  remedyOptions: [],
  images: [],
}));

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];

/** Answers each request by the first matching piece of its address. */
function partners(answers: Record<string, () => Response>) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const hit = Object.keys(answers).find((k) => String(url).includes(k));
    if (!hit) throw new Error(`Unexpected request to ${url}`);
    return answers[hit]();
  });
}
const json = (body: unknown, status = 200) => () =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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

const sound = () => new Uint8Array([1, 2, 3]).buffer;

beforeEach(() => {
  calls = [];
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("without a key", () => {
  test("every partner feature is switched off, and none is called", async () => {
    partners({});
    const t = await loaded();
    expect(await t.query(api.features.on)).toEqual({
      voice: false,
      site: false,
      telegramBot: null,
      sentryDsn: null,
    });
    expect(await refusal(t.action(api.listen.hear, { audio: sound(), type: "audio/webm" }))).toBe("switched_off");
    expect(await refusal(t.mutation(api.site.start, { list: LIST, url: "shop.com" }))).toBe("switched_off");
    expect(calls).toEqual([]);
  });
});

describe("voice", () => {
  beforeEach(() => vi.stubEnv("ASSEMBLYAI_API_KEY", "test-key"));

  test("what was said comes back as a name and a code", async () => {
    partners({
      "assemblyai.com": json({ text: "Anker power bank, model A one two six three.", confidence: 0.9, audio_duration_ms: 3000 }),
    });
    const t = await loaded();
    const out = await t.action(api.listen.hear, { audio: sound(), type: "audio/webm;codecs=opus" });
    expect(out).toMatchObject({ name: "Anker power bank", code: "A1263" });
    const form = calls[0].init.body as FormData;
    const config = JSON.parse(await (form.get("config") as Blob).text()) as { keyterms_prompt: string[] };
    expect(config.keyterms_prompt.length).toBeLessThanOrEqual(100);
    // A maker known only from a notice in the list.
    expect(config.keyterms_prompt.join("|")).toMatch(/Red Toolbox/);
  });

  test("a sound file of another kind is refused before it costs anything", async () => {
    partners({});
    const t = await loaded();
    expect(await refusal(t.action(api.listen.hear, { audio: sound(), type: "text/html" }))).toBe("bad_audio");
    expect(calls).toEqual([]);
  });

  test("one device cannot use up the day's allowance", async () => {
    partners({ "assemblyai.com": json({ text: "crib" }) });
    const t = await loaded();
    const say = () => t.action(api.listen.hear, { audio: sound(), type: "audio/webm", device: "device-aaaa-1111" });
    for (let i = 0; i < 6; i++) await say();
    expect(await refusal(say())).toBe("slow_down");
    expect(calls).toHaveLength(6);
  });

  test("when the partner fails, the person is told and Sentry gets the reason, not the key", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    partners({ "assemblyai.com": json({ title: "Capacity Exceeded" }, 503), "sentry.io": json({}) });
    const t = await loaded();
    expect(await refusal(t.action(api.listen.hear, { audio: sound(), type: "audio/webm" }))).toBe("partner_down");
    const sent = calls.filter((c) => c.url.includes("sentry.io")).map((c) => String(c.init.body)).join("\n");
    expect(sent).toContain("AssemblyAI answered 503 Capacity Exceeded");
    expect(sent).not.toContain("test-key");
  });

  test("the steps join the trace the browser started", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    partners({ "assemblyai.com": json({ text: "crib" }), "sentry.io": json({}) });
    const t = await loaded();
    const id = "0123456789abcdef0123456789abcdef";
    await t.action(api.listen.hear, { audio: sound(), type: "audio/webm", trace: `${id}-0123456789abcdef-1` });
    const body = String(calls.find((c) => c.url.includes("sentry.io"))!.init.body).split("\n");
    const transaction = JSON.parse(body[2]) as { contexts: { trace: { trace_id: string; parent_span_id: string } }; spans: unknown[] };
    expect(transaction.contexts.trace).toMatchObject({ trace_id: id, parent_span_id: "0123456789abcdef" });
    expect(transaction.spans).toHaveLength(1);
  });
});

describe("a shop's page", () => {
  const page = "# Used gear\n\n**Anker PowerCore 10000** Model A1263 $12\n\nBamboo cutting board $5\n\nFitbit Ionic FB503 $40";

  test("only what the page prints is kept", () => {
    expect(
      onThePage(
        [
          { name: "Anker PowerCore 10000", brand: "Anker", model_number: "A1263" },
          { name: "Bamboo cutting board", brand: "KitchenCo", model_number: "KC-100" },
          { name: "Fitbit Ionic FB503", brand: "", model_number: "" },
          { name: "Peloton Bike", brand: "Peloton", model_number: "PL01" },
          { name: "Bamboo cutting board" },
        ],
        page,
      ),
    ).toEqual([
      { name: "Anker PowerCore 10000", code: "A1263", maker: "Anker" },
      { name: "Bamboo cutting board", code: undefined, maker: undefined },
      { name: "Fitbit Ionic FB503", code: "FB503", maker: undefined },
    ]);
  });

  test.each([
    ["shop.example.com/used?page=2#top", "https://shop.example.com/used?page=2"],
    ["http://shop.example.com", "http://shop.example.com/"],
    ["localhost:3000", null],
    ["https://127.0.0.1/", null],
    ["https://user:pass@shop.com/", null],
    ["file:///etc/passwd", null],
    ["printer.local", null],
    ["not an address", null],
  ])("%s", (typed, out) => expect(pageAddress(typed)).toBe(out));

  test("the page becomes a shelf check, one line per product", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    partners({
      "firecrawl.dev": json({
        success: true,
        data: {
          markdown: page,
          json: {
            products: [
              { name: "Anker PowerCore 10000", model_number: "A1263" },
              { name: "Bamboo cutting board" },
              { name: "Made-up toaster", model_number: "T-1000" },
            ],
          },
        },
      }),
    });
    const t = await loaded();
    const shelfId = await t.mutation(api.site.start, { list: LIST, url: "shop.example.com/used" });
    expect((await t.query(api.shelf.open, { list: LIST, shelfId }))?.page?.state).toBe("reading");
    expect(await refusal(t.mutation(api.shelf.close, { list: LIST, shelfId }))).toBe("still_reading");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const shelf = (await t.query(api.shelf.open, { list: LIST, shelfId }))!;
    expect(shelf.page).toMatchObject({ state: "done", dropped: 1 });
    expect(shelf.lines.map((l) => [l.name, l.answer]).sort()).toEqual([
      ["Anker PowerCore 10000", "recalled"],
      ["Bamboo cutting board", "no_match"],
    ]);
  });

  test("another maker's recall of a like thing is not brought up, but a matching number is", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    partners({
      "firecrawl.dev": json({
        success: true,
        data: {
          markdown: "Mompush power bank $9. Anker power bank $8. Mompush charger A1263 $7.",
          json: {
            products: [
              { name: "Mompush power bank", brand: "Mompush" },
              { name: "Anker power bank", brand: "Anker" },
              { name: "Mompush charger", brand: "Mompush", model_number: "A1263" },
            ],
          },
        },
      }),
    });
    const t = await loaded();
    const shelfId = await t.mutation(api.site.start, { list: LIST, url: "shop.example.com" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const shelf = (await t.query(api.shelf.open, { list: LIST, shelfId }))!;
    const answers = Object.fromEntries(shelf.lines.map((l) => [l.name, l.answer]));
    expect(answers["Mompush power bank"]).toBe("no_match");
    expect(answers["Anker power bank"]).toBe("possible");
    expect(answers["Mompush charger"]).not.toBe("no_match");
  });

  test("a page with more products than one check takes says how many were left", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    const names = Array.from({ length: 70 }, (_, i) => `Oak stool number ${i + 1}`);
    partners({
      "firecrawl.dev": json({
        success: true,
        data: { markdown: names.join(". "), json: { products: names.map((name) => ({ name })) } },
      }),
    });
    const t = await loaded();
    const shelfId = await t.mutation(api.site.start, { list: LIST, url: "shop.example.com" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const shelf = (await t.query(api.shelf.open, { list: LIST, shelfId }))!;
    expect(shelf.lines).toHaveLength(60);
    expect(shelf.page).toMatchObject({ dropped: 0, unchecked: 10 });
    const { record } = await t.mutation(api.shelf.close, { list: LIST, shelfId });
    expect((await t.query(api.shelf.record, { record }))?.unchecked).toBe(10);
  });

  test("a read that dies does not leave the shelf stuck", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    partners({ "firecrawl.dev": json({ success: true, data: { markdown: page, json: { products: [] } } }) });
    const t = await loaded();
    const shelfId = await t.mutation(api.site.start, { list: LIST, url: "shop.example.com" });
    // As if the read had never reported back.
    await t.mutation(internal.site.giveUp, { shelfId });
    expect((await t.query(api.shelf.open, { list: LIST, shelfId }))?.page?.state).toBe("failed");
    // After a read that did report back, giving up changes nothing.
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await t.query(api.shelf.open, { list: LIST, shelfId }))?.page?.state).toBe("empty");
  });

  test("a page that cannot be read says so", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-key");
    partners({ "firecrawl.dev": json({ success: false }, 500) });
    const t = await loaded();
    const shelfId = await t.mutation(api.site.start, { list: LIST, url: "shop.example.com" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await t.query(api.shelf.open, { list: LIST, shelfId }))?.page?.state).toBe("failed");
  });
});

describe("the feed and Sentry", () => {
  const states = () =>
    calls
      .filter((c) => c.url.includes("/cron/"))
      .map((c) => (JSON.parse(String(c.init.body)) as { status: string }).status);

  test("a good day checks in twice", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    partners({ "saferproducts.gov": json([]), "sentry.io": json({}) });
    const t = await loaded();
    await t.action(internal.feeds.daily, {});
    expect(states()).toEqual(["in_progress", "ok"]);
  });

  test("a feed that fails raises an error and a failed check-in", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    partners({ "saferproducts.gov": json({}, 500), "sentry.io": json({}) });
    const t = await loaded();
    await expect(t.action(internal.feeds.daily, {})).rejects.toThrow("answered 500");
    expect(states()).toEqual(["in_progress", "error"]);
    expect(calls.some((c) => String(c.init.body).includes("The recall feed answered 500"))).toBe(true);
  });

  test("a feed whose fields were renamed is a failure, not a quiet day", async () => {
    partners({ "saferproducts.gov": json([{ Number: "1" }, { Number: "2" }]) });
    const t = await loaded();
    await expect(t.action(internal.feeds.daily, {})).rejects.toThrow("no number or date");
  });

  test("a matching job that failed is reported, and one that worked is not", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    partners({ "sentry.io": json({}) });
    const t = await loaded();
    const done = (result: { kind: "failed"; error: string } | { kind: "success"; returnValue: null }) =>
      t.mutation(internal.watch.matched, { workId: "w1" as never, context: undefined, result });
    await done({ kind: "success", returnValue: null });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls).toEqual([]);
    await done({ kind: "failed", error: "Too many reads" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(String(calls[0].init.body)).toContain("Too many reads");
  });

  test("the drill sends a failed check-in and an error", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    partners({ "sentry.io": json({}) });
    const t = await loaded();
    expect(await t.action(internal.feeds.drill, {})).toEqual({ sent: true });
    expect(states()).toEqual(["in_progress", "error"]);
  });

  test("Sentry being down does not stop the feed", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    partners({ "saferproducts.gov": json([]), "sentry.io": () => { throw new Error("down"); } });
    const t = await loaded();
    await t.action(internal.feeds.daily, {});
    const status = await t.query(api.recalls.status);
    expect(status.lastCheckedAt).not.toBeNull();
  });

  test("the health address fails when the list is two days old", async () => {
    partners({ "saferproducts.gov": json([]) });
    const t = await loaded();
    expect((await t.fetch("/health")).status).toBe(503);
    await t.action(internal.feeds.daily, {});
    expect((await t.fetch("/health")).status).toBe(200);
    vi.setSystemTime(Date.now() + 49 * 60 * 60 * 1000);
    expect((await t.fetch("/health")).status).toBe(503);
  });

  test("a DSN is read, and anything else is ignored", () => {
    expect(parseDsn(DSN)).toEqual({ key: "abc123", origin: "https://o1.ingest.sentry.io", project: "42" });
    expect(parseDsn("nonsense")).toBeNull();
  });
});
