import { PhotonComponent } from "@photon-ai/convex";
import { ConvexError, v } from "convex/values";
import { fromSpeech } from "../shared/spoken";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  env,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { limits } from "./limits";
import { matchItem } from "./match";
import { listKey } from "./watch";

/**
 * Alerts by chat message, through Photon.
 *
 * A person links a chat to their list by sending us a code from the page, so
 * nobody is ever written to first. From then on a recall that matches the list
 * is sent there, and they can send a product to have it checked.
 */

const CODE_LASTS_MS = 10 * 60 * 1000;
// Photon's own retries are over within about nine minutes.
const LOOK_AGAIN_MS = 10 * 60 * 1000;
const CODE = /^(?:\/start(?:@\w+)?\s+)?(RC-?[0-9A-F]{10})$/i;

/** Made when needed: it reads the keys when it is made. */
export const photon = () =>
  new PhotonComponent(components.photon, {
    projectId: env.PHOTON_PROJECT_ID,
    apiKey: env.PHOTON_API_KEY,
    webhookSecret: env.PHOTON_WEBHOOK_SECRET,
    onTurn: internal.phone.heard,
  });

const canSend = () => Boolean(env.PHOTON_PROJECT_ID && env.PHOTON_API_KEY);

const cut = (s: string, most: number) =>
  s.length <= most ? s : `${s.slice(0, most - 1).trimEnd()}…`;

const chatOf = (ctx: MutationCtx, owner: string) =>
  ctx.db
    .query("phones")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .unique();

/** Whether this list has a phone, and whether the last alert got there. */
export const state = query({
  args: { list: v.string() },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const phone = await ctx.db
      .query("phones")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .unique();
    // The chat's id stays here: the page has no use for it.
    return phone
      ? { linked: true, failed: phone.failedAt !== undefined }
      : { linked: false, failed: false };
  },
});

/** A code that links the chat it is sent from to this list, once, for ten minutes. */
export const ask = mutation({
  args: { list: v.string() },
  handler: async (ctx, args) => {
    const owner = listKey(args.list);
    const { ok, retryAfter } = await limits.limit(ctx, "phoneCode", { key: owner });
    if (!ok) {
      throw new ConvexError({
        kind: "slow_down" as const,
        seconds: Math.max(1, Math.ceil(retryAfter / 1000)),
      });
    }
    const old = await ctx.db
      .query("phoneCodes")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(20);
    for (const c of old) await ctx.db.delete("phoneCodes", c._id);
    // The first twelve characters of a random UUID are all random.
    const code = `RC-${crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
    const expiresAt = Date.now() + CODE_LASTS_MS;
    await ctx.db.insert("phoneCodes", { code, owner, expiresAt });
    return { code, expiresAt };
  },
});

/** Stops alerts to the phone linked to this list. */
export const off = mutation({
  args: { list: v.string() },
  handler: async (ctx, args) => {
    const phone = await chatOf(ctx, listKey(args.list));
    if (phone) await ctx.db.delete("phones", phone._id);
  },
});

/** One recall that matches one or more things on a list, as a message. */
function alertText(
  r: Doc<"recalls">,
  found: Array<{ alert: Doc<"alerts">; item: Doc<"items"> }>,
): string {
  const recalled = found.some((f) => f.alert.answer === "recalled");
  const things = found.map((f) => [f.item.name, f.item.code].filter(Boolean).join(", "));
  const lines = [
    found.some((f) => f.alert.source === "replay")
      ? "REPLAY of a real recall, sent because you asked to see one."
      : null,
    recalled
      ? `RECALLED: ${cut(things.join("; "), 300)}`
      : `Possible recall match: ${cut(things.join("; "), 300)}`,
    `${r.title} (${r.date})`,
    recalled
      ? null
      : "The name or number is close, but that proves nothing. Compare your label with the notice.",
    recalled && r.alsoCheck ? `Check one more thing: ${cut(r.alsoCheck, 300)}` : null,
    recalled && r.remedy ? `What to do: ${cut(r.remedy, 700)}` : null,
    recalled && r.contact ? `Contact: ${cut(r.contact, 300)}` : null,
    `Official notice: ${r.url}`,
    "Send STOP to end these alerts.",
  ];
  return lines.filter(Boolean).join("\n\n");
}

/**
 * Sends one notice to one list's phone. Scheduled by `watch.ts` after the
 * alert is saved, never inside that transaction, so nothing that goes wrong
 * here can undo the alert on the page.
 */
export const send = internalMutation({
  args: {
    owner: v.string(),
    recallId: v.id("recalls"),
    alertIds: v.array(v.id("alerts")),
  },
  handler: async (ctx, args): Promise<boolean> => {
    if (!canSend()) return false;
    const phone = await chatOf(ctx, args.owner);
    const recall = await ctx.db.get("recalls", args.recallId);
    if (!phone || !recall) return false;
    const found = [];
    for (const id of args.alertIds) {
      const alert = await ctx.db.get("alerts", id);
      if (!alert || alert.dismissedAt || alert.owner !== args.owner) continue;
      const item = await ctx.db.get("items", alert.itemId);
      if (item) found.push({ alert, item });
    }
    if (found.length === 0) return false;
    const { idempotencyKey } = await photon().sendMessage(ctx, {
      spaceId: phone.spaceId,
      content: { type: "text", format: "plain", text: alertText(recall, found) },
    });
    if (idempotencyKey) {
      await ctx.scheduler.runAfter(LOOK_AGAIN_MS, internal.phone.arrived, {
        phoneId: phone._id,
        key: idempotencyKey,
      });
    }
    return true;
  },
});

/**
 * Looks at an alert once Photon's retries are over. The component does not say
 * when a message fails, and an alert that never left is what nobody would
 * notice, so it is reported and shown on the page.
 */
export const arrived = internalMutation({
  args: { phoneId: v.id("phones"), key: v.string() },
  handler: async (ctx, { phoneId, key }): Promise<boolean> => {
    const phone = await ctx.db.get("phones", phoneId);
    if (!phone) return true;
    const rows = await photon().listOutbox(ctx, { spaceId: phone.spaceId, limit: 100 });
    const row = rows.find((r) => r.idempotencyKey === key);
    if (!row || row.status === "sent") return true;
    await ctx.db.patch("phones", phoneId, { failedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.sentry.failure, {
      where: "phone.send",
      // Neither the chat nor the text. Photon's reason can quote either.
      message: `A phone alert was not accepted by Photon: ${row.status} after ${row.attempts} tries`,
    });
    return false;
  },
});

const HELP =
  "Send me a product and the model number on its label, such as “DeWalt saw blade DWA11060”, and I will look for it in the US recall list.\n\nTo get alerts for your list here, press “Alert my phone” on the Recalled page and send me the code it shows.\n\nSend STOP to end alerts.";

/** What a chat message gets back. */
async function reply(ctx: MutationCtx, spaceId: string, text: string): Promise<string | null> {
  const said = text.replace(/\s+/g, " ").trim().slice(0, 300);

  if (/^\/?(stop|unsubscribe|end|cancel|quit)[.!]?$/i.test(said)) {
    const linked = await ctx.db
      .query("phones")
      .withIndex("by_space", (q) => q.eq("spaceId", spaceId))
      .take(100);
    for (const p of linked) await ctx.db.delete("phones", p._id);
    return linked.length > 0
      ? "Stopped. No more alerts will come here. Your list is still on the page."
      : "No alerts were being sent here.";
  }

  const { ok } = await limits.limit(ctx, "phoneMessage", { key: spaceId });
  if (!ok) return null;

  const code = said.match(CODE)?.[1].toUpperCase().replace(/^RC-?/, "RC-");
  if (code) return await link(ctx, spaceId, code);

  if (!said || /^\/|^(help|hi|hello|hey|start)[.!?]?$/i.test(said)) return HELP;
  return await check(ctx, said);
}

async function link(ctx: MutationCtx, spaceId: string, code: string): Promise<string | null> {
  const row = await ctx.db
    .query("phoneCodes")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
  if (!row || row.expiresAt < Date.now()) {
    if (row) await ctx.db.delete("phoneCodes", row._id);
    // Nobody gets to try codes until one fits.
    const mine = await limits.limit(ctx, "phoneWrongCode", { key: spaceId });
    const all = await limits.limit(ctx, "phoneWrongCodeEveryone");
    if (!mine.ok || !all.ok) return null;
    return "That code has run out or was already used. Press “Alert my phone” on the page for a new one.";
  }
  await ctx.db.delete("phoneCodes", row._id);
  const old = await chatOf(ctx, row.owner);
  if (old) await ctx.db.delete("phones", old._id);
  await ctx.db.insert("phones", { owner: row.owner, spaceId, linkedAt: Date.now() });
  return "Linked. When a new recall matches something on your list, I will tell you here.\n\nYou can also send me a product and its model number to check it.\n\nSend STOP to end alerts.";
}

async function check(ctx: MutationCtx, said: string): Promise<string | null> {
  const { ok } = await limits.limit(ctx, "checkEveryone");
  if (!ok) return "Too many checks at once. Try again in a minute.";
  const heard = fromSpeech(said);
  const name = heard.name.slice(0, 200);
  const code = heard.code.slice(0, 60) || undefined;
  if (!name && !code) return HELP;

  const { overall, top } = await matchItem(ctx, name, code);
  await ctx.db.insert("checks", {
    name,
    code,
    answer: overall,
    recallNumbers: top.map((t) => t.recall.number),
    at: Date.now(),
  });
  // What was understood comes first, so a misread number is easy to see.
  const asked = [name, code && `number ${code}`].filter(Boolean).join(", ");
  if (overall === "no_match") {
    return [
      `No match: ${asked}`,
      "Nothing in the recall list matched today. The list holds recalls only, so this never means safe.",
      code ? null : "Add the model number from the label for a firmer answer.",
    ].filter(Boolean).join("\n\n");
  }
  const { recall: r, alsoCheck } = top[0];
  if (overall === "recalled") {
    return [
      `RECALLED: ${asked}`,
      `${r.title} (${r.date})`,
      alsoCheck ? `Check one more thing: ${cut(alsoCheck, 300)}` : null,
      r.remedy ? `What to do: ${cut(r.remedy, 700)}` : null,
      r.contact ? `Contact: ${cut(r.contact, 300)}` : null,
      `Official notice: ${r.url}`,
    ].filter(Boolean).join("\n\n");
  }
  const look = r.codesToLookFor.slice(0, 6).join(", ");
  return [
    `Possible match: ${asked}`,
    "The name or number is close to a notice, but that proves nothing. The closest one:",
    `${r.title} (${r.date})`,
    look ? `Numbers to look for on the label: ${cut(look, 300)}` : null,
    `Official notice: ${r.url}`,
  ].filter(Boolean).join("\n\n");
}

type Incoming = {
  space?: { kind?: string };
  sentBy?: { kind?: string };
  content?: { type?: string; text?: string };
};

/**
 * One incoming message. A mutation, so using up a code, linking the chat and
 * queueing the reply all happen or none do.
 */
export const heard = internalMutation({
  args: {
    spaceId: v.string(),
    turnId: v.string(),
    messages: v.array(v.any()),
    carried: v.array(v.any()),
  },
  handler: async (ctx, { spaceId, turnId, messages }): Promise<null> => {
    for (const m of messages as Incoming[]) {
      // Only a person, writing to us alone: never a group, never another bot.
      if (m.space?.kind !== "direct") continue;
      if (m.sentBy?.kind && m.sentBy.kind !== "human") continue;
      if (m.content?.type === "reaction") continue;
      const text =
        m.content?.type === "text"
          ? await reply(ctx, spaceId, m.content.text ?? "")
          : "I can only read text. Send me the product and the model number on its label.";
      if (text === null || !canSend()) continue;
      await photon().sendMessage(ctx, {
        spaceId,
        turnId,
        content: { type: "text", format: "plain", text },
      });
    }
    await photon().completeTurn(ctx, { spaceId, turnId });
    return null;
  },
});

/** Queues one message per list for the alerts one notice just made. */
export async function tellPhones(
  ctx: MutationCtx,
  recallId: Id<"recalls">,
  made: Array<{ owner: string; alertId: Id<"alerts"> }>,
) {
  const byOwner = new Map<string, Array<Id<"alerts">>>();
  for (const { owner, alertId } of made) {
    byOwner.set(owner, [...(byOwner.get(owner) ?? []), alertId]);
  }
  for (const [owner, alertIds] of byOwner) {
    if (!(await chatOf(ctx, owner))) continue;
    await ctx.scheduler.runAfter(0, internal.phone.send, { owner, recallId, alertIds });
  }
}
