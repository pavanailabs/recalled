import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction, internalQuery } from "./_generated/server";
import { photon } from "./phone";

const http = httpRouter();
const STALE_AFTER_MS = 48 * 60 * 60 * 1000;

export const lastRead = internalQuery({
  args: {},
  handler: async (ctx): Promise<number | null> => {
    const run = await ctx.db
      .query("feedRuns")
      .withIndex("by_source_status", (q) => q.eq("source", "cpsc").eq("status", "ok"))
      .order("desc")
      .first();
    return run?.finishedAt ?? null;
  },
});

/**
 * For an uptime monitor. It answers 503 not only when the app is down but when
 * the recall list is more than two days old, because a page that is up and
 * answering from an old list is the failure nobody would notice.
 */
http.route({
  path: "/health",
  method: "GET",
  handler: httpAction(async (ctx) => {
    const at = await ctx.runQuery(internal.http.lastRead);
    const fresh = at !== null && Date.now() - at < STALE_AFTER_MS;
    return new Response(
      JSON.stringify({
        ok: fresh,
        recallListLastRead: at === null ? null : new Date(at).toISOString(),
      }),
      {
        status: fresh ? 200 : 503,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      },
    );
  }),
});

// Photon delivers chat messages to /api/photon/webhook. It is always there, and
// refuses everything until the signing secret is set.
photon().registerRoutes(http);

export default http;
