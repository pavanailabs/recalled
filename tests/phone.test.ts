import photonTest from "@photon-ai/convex/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workpool from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";
import { Webhook } from "standardwebhooks";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import notices from "./fixtures/notices.json";

const modules = import.meta.glob("../convex/**/*.ts");
const SECRET = `whsec_${btoa("a test signing secret, 32 bytes!!")}`;
const MINE = "list-aaaaaaaa-1111-2222-3333";
const THEIRS = "list-bbbbbbbb-4444-5555-6666";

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
  images: [],
}));
// Notice 27141: DEWALT saw blades, which lists the code DWA11060.
const blade = incoming.find((r) => r.number === "27141")!;

/** Every message handed to Photon: which chat, and what it said. */
let sent: Array<{ space: string; text: string }> = [];
/** Everything reported to Sentry. */
let reported: string[] = [];
let photonAnswers = 202;

function fresh() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workpool.register(t, "matchPool");
  photonTest.register(t);
  return t;
}
type T = ReturnType<typeof fresh>;
const settle = (t: T) => t.finishAllScheduledFunctions(vi.runAllTimers);

let n = 0;
/** One message, signed the way Photon signs it, through the real webhook. */
async function deliver(t: T, space: string, text: string, over: Record<string, unknown> = {}) {
  const id = `pho_msg_${++n}`;
  const body = JSON.stringify({
    id: `evt_${n}`,
    apiVersion: "2026-07-01",
    type: "message.received",
    data: {
      object: {
        id,
        platform: "telegram",
        space: { id: space, kind: "direct" },
        receivedBy: { id: "pho_usr_bot", kind: "agent" },
        sentBy: { id: `pho_usr_${space}`, kind: "human" },
        content: { type: "text", format: "plain", text },
        ...over,
      },
    },
  });
  const at = new Date();
  const res = await t.fetch("/photon/webhook", {
    method: "POST",
    body,
    headers: {
      "webhook-id": id,
      "webhook-timestamp": String(Math.floor(at.getTime() / 1000)),
      "webhook-signature": new Webhook(SECRET).sign(id, at, body),
    },
  });
  expect(res.status).toBe(200);
}

/** Delivers a message and gives back what was answered. */
async function say(t: T, space: string, text: string, over: Record<string, unknown> = {}) {
  await deliver(t, space, text, over);
  const before = sent.length;
  await settle(t);
  return sent.slice(before).map((s) => s.text);
}

async function linkTo(t: T, list: string, space: string) {
  const { code } = await t.mutation(api.phone.ask, { list });
  return await say(t, space, `/start ${code}`);
}

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  reported = [];
  photonAnswers = 202;
  vi.stubEnv("PHOTON_PROJECT_ID", "pho_prj_test");
  vi.stubEnv("PHOTON_API_KEY", "pho_sk_test");
  vi.stubEnv("PHOTON_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("TELEGRAM_BOT", "@recalled_test_bot");
  vi.stubEnv("SENTRY_DSN", "https://abc@o1.ingest.sentry.io/2");
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const body = await req.text();
    if (req.url.includes("sentry.io")) {
      reported.push(body);
      return new Response("{}");
    }
    if (photonAnswers >= 400) {
      return new Response(JSON.stringify({ title: "no", status: photonAnswers }), {
        status: photonAnswers,
        headers: { "Content-Type": "application/problem+json" },
      });
    }
    const m = JSON.parse(body) as { spaceId: string; content: { text: string } };
    sent.push({ space: m.spaceId, text: m.content.text });
    return new Response(JSON.stringify({ id: `pho_msg_out_${sent.length}`, status: "dispatched" }), {
      status: 202,
      headers: { "Content-Type": "application/json" },
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("linking a chat", () => {
  test("the code from the page links the chat it is sent from", async () => {
    const t = fresh();
    expect(await t.query(api.phone.state, { list: MINE })).toEqual({ linked: false, failed: false });
    expect((await linkTo(t, MINE, "chat-a"))[0]).toContain("Linked");
    expect(await t.query(api.phone.state, { list: MINE })).toEqual({ linked: true, failed: false });
  });

  test("a code typed by hand works, in small letters and without its dash", async () => {
    const t = fresh();
    const { code } = await t.mutation(api.phone.ask, { list: MINE });
    const [out] = await say(t, "chat-a", ` ${code.toLowerCase().replace("-", "")} `);
    expect(out).toContain("Linked");
  });

  test("a code works once", async () => {
    const t = fresh();
    const { code } = await t.mutation(api.phone.ask, { list: MINE });
    await say(t, "chat-a", code);
    expect((await say(t, "chat-b", code))[0]).toContain("run out");
    const phones = await t.run((ctx) => ctx.db.query("phones").collect());
    expect(phones.map((p) => p.spaceId)).toEqual(["chat-a"]);
  });

  test("a code runs out after ten minutes, and a new one replaces the old", async () => {
    const t = fresh();
    const first = await t.mutation(api.phone.ask, { list: MINE });
    const second = await t.mutation(api.phone.ask, { list: MINE });
    expect((await say(t, "chat-a", first.code))[0]).toContain("run out");
    vi.setSystemTime(second.expiresAt + 1);
    expect((await say(t, "chat-a", second.code))[0]).toContain("run out");
    expect(await t.query(api.phone.state, { list: MINE })).toMatchObject({ linked: false });
  });

  test("somebody trying codes stops getting answers", async () => {
    const t = fresh();
    let answers = 0;
    for (let i = 0; i < 8; i++) answers += (await say(t, "chat-x", `RC-00000000${10 + i}`)).length;
    expect(answers).toBe(5);
  });

  test("the page is never given the chat's id", async () => {
    const t = fresh();
    await linkTo(t, MINE, "chat-secret");
    expect(JSON.stringify(await t.query(api.phone.state, { list: MINE }))).not.toContain("chat-secret");
  });
});

describe("a new notice", () => {
  test("goes to the chat linked to the list, and to no other", async () => {
    const t = fresh();
    await linkTo(t, MINE, "chat-a");
    await linkTo(t, THEIRS, "chat-b");
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
    sent = [];
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect(sent).toHaveLength(1);
    expect(sent[0].space).toBe("chat-a");
    expect(sent[0].text).toContain("RECALLED: DeWalt saw blade, DWA11060");
    expect(sent[0].text).toContain(blade.url);
    expect(sent[0].text).toContain("STOP");
    expect(sent[0].text.length).toBeLessThan(4096);
  });

  test("that matches two things on a list makes one message", async () => {
    const t = fresh();
    await linkTo(t, MINE, "chat-a");
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
    await t.mutation(api.watch.add, { list: MINE, name: "Spare DeWalt blade", code: "DWA11060" });
    sent = [];
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("Spare DeWalt blade");
    // The same notice again, unchanged, says nothing new.
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect(sent).toHaveLength(1);
  });

  test("makes one message for a list that falls where one pass ends", async () => {
    const t = fresh();
    const last = "list-zzzzzzzz-1111-2222-3333";
    await linkTo(t, last, "chat-a");
    // 499 other lists sort first, so this list's two things would be split.
    await t.run(async (ctx) => {
      for (let i = 0; i < 499; i++) {
        await ctx.db.insert("items", {
          owner: `list-aaaa-${String(i).padStart(14, "0")}`,
          name: "porcelain teapot",
          addedAt: Date.now(),
        });
      }
    });
    await t.mutation(api.watch.add, { list: last, name: "DeWalt saw blade", code: "DWA11060" });
    await t.mutation(api.watch.add, { list: last, name: "Spare DeWalt blade", code: "DWA11060" });
    sent = [];
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("Spare DeWalt blade");
  });

  test.each(["PHOTON_API_KEY", "PHOTON_PROJECT_ID"])(
    "still shows on the page when %s is missing",
    async (key) => {
      const t = fresh();
      await linkTo(t, MINE, "chat-a");
      await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
      sent = [];
      vi.stubEnv(key, undefined);
      await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
      await settle(t);
      expect(sent).toHaveLength(0);
      expect((await t.query(api.watch.mine, { list: MINE })).unseen).toBe(1);
    },
  );

  test("that Photon will not take is reported and shown on the page", async () => {
    const t = fresh();
    await linkTo(t, MINE, "chat-a");
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
    photonAnswers = 422;
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect((await t.query(api.watch.mine, { list: MINE })).unseen).toBe(1);
    expect(await t.query(api.phone.state, { list: MINE })).toEqual({ linked: true, failed: true });
    expect(reported.join()).toContain("not accepted by Photon");
    expect(reported.join()).not.toContain("chat-a");
    expect(reported.join()).not.toContain("DeWalt");
  });
});

describe("stopping", () => {
  test.each(["STOP", "stop.", "/stop"])("%s ends alerts and keeps the list", async (word) => {
    const t = fresh();
    await linkTo(t, MINE, "chat-a");
    await t.mutation(api.watch.add, { list: MINE, name: "DeWalt saw blade", code: "DWA11060" });
    expect((await say(t, "chat-a", word))[0]).toContain("Stopped");
    sent = [];
    await t.mutation(internal.recalls.upsertBatch, { recalls: [blade] });
    await settle(t);
    expect(sent).toHaveLength(0);
    expect((await t.query(api.watch.mine, { list: MINE })).unseen).toBe(1);
  });

  test("the page can end them too, for its own list only", async () => {
    const t = fresh();
    await linkTo(t, MINE, "chat-a");
    await linkTo(t, THEIRS, "chat-b");
    await t.mutation(api.phone.off, { list: MINE });
    expect(await t.query(api.phone.state, { list: MINE })).toMatchObject({ linked: false });
    expect(await t.query(api.phone.state, { list: THEIRS })).toMatchObject({ linked: true });
  });
});

describe("checking a product by message", () => {
  test("gives the same three answers as the page", async () => {
    const t = fresh();
    await t.mutation(internal.recalls.upsertBatch, { recalls: incoming });
    await settle(t);
    const [recalled] = await say(t, "chat-a", "DeWalt saw blade DWA11060");
    expect(recalled).toContain("RECALLED: DeWalt saw blade, number DWA11060");
    expect(recalled).toContain(blade.url);
    const [possible] = await say(t, "chat-a", "DeWalt saw blade");
    expect(possible).toContain("Possible match");
    expect(possible).toContain("proves nothing");
    const [none] = await say(t, "chat-a", "porcelain teapot ZZ99887");
    expect(none).toContain("No match");
    expect(none).toContain("never means safe");
  });

  test("a greeting, a picture and a bare /start are answered with what to do", async () => {
    const t = fresh();
    expect((await say(t, "chat-a", "hi"))[0]).toContain("Send me a product");
    expect((await say(t, "chat-a", "/start"))[0]).toContain("Send me a product");
    expect((await say(t, "chat-a", "", { content: { type: "attachment" } }))[0]).toContain("only read text");
  });

  test("a group and another bot get no answer", async () => {
    const t = fresh();
    expect(await say(t, "g", "DeWalt DWA11060", { space: { id: "g", kind: "group" } })).toEqual([]);
    expect(await say(t, "b", "DeWalt DWA11060", { sentBy: { id: "x", kind: "agent" } })).toEqual([]);
  });

  test("one chat sending a flood stops getting answers", async () => {
    const t = fresh();
    for (let i = 0; i < 14; i++) await deliver(t, "chat-a", "hi");
    // STOP always gets through, however many came before it.
    await deliver(t, "chat-a", "STOP");
    await settle(t);
    expect(sent.filter((s) => s.text.includes("Send me a product"))).toHaveLength(8);
    expect(sent.at(-1)!.text).toContain("No alerts were being sent here");
  });
});

describe("the webhook", () => {
  test("refuses a message that is not signed by Photon", async () => {
    const t = fresh();
    const res = await t.fetch("/photon/webhook", { method: "POST", body: "{}" });
    expect(res.status).toBe(401);
  });

  test("the page offers phone alerts only when every key is there", async () => {
    const t = fresh();
    expect((await t.query(api.features.on)).telegramBot).toBe("recalled_test_bot");
    vi.stubEnv("PHOTON_WEBHOOK_SECRET", undefined);
    expect((await t.query(api.features.on)).telegramBot).toBeNull();
  });
});
