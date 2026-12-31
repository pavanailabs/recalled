import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env, internalQuery } from "./_generated/server";
import { fromSpeech } from "../shared/spoken";
import { reportError, Trace } from "./sentry";

const ASSEMBLYAI = "https://sync.assemblyai.com/v1/transcribe";
const MODEL = "universal-3-6-pro";
const MAX_BYTES = 2 * 1024 * 1024; // The page stops recording at 20 seconds.
const FORMATS = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg", "audio/aac"];

// Makers with many recalls since 2010, counted from the feed itself.
const OFTEN_RECALLED = [
  "Polaris", "IKEA", "Yamaha", "John Deere", "Honda", "Fisher-Price", "Trek",
  "Kawasaki", "Kubota", "Briggs & Stratton", "Husqvarna", "STIHL", "Graco",
  "Dream On Me", "Huffy", "Goal Zero", "Vornado", "CFMOTO", "Lenovo", "HP",
  "Black & Decker", "DeWalt", "Skip Hop", "Kidde", "Toro", "Schneider Electric",
  "Cub Cadet", "West Elm", "Pottery Barn Kids", "Conair", "Cuisinart", "BISSELL",
  "Peloton", "Segway", "Samsung", "Shimano", "Whirlpool", "Gree", "Britax",
  "GE", "Gerber", "Coleman", "Bose", "Char-Broil", "Panasonic", "TOMY", "Anker",
  "Fitbit", "Onewheel", "Cannondale",
];

/**
 * Names for the transcriber to listen for: the makers recalled most often, and
 * the makers in the newest notices, so a brand that was in the news this week
 * is spelt the way its notice spells it.
 */
export const terms = internalQuery({
  args: {},
  handler: async (ctx): Promise<string[]> => {
    const newest = await ctx.db
      .query("recallNames")
      .withIndex("by_date")
      .order("desc")
      .take(80);
    const recent = newest
      .map((r) => r.brandText.split(/,| of | dba /)[0].trim())
      .filter((b) => b.length >= 2 && b.length <= 40);
    return [...new Set([...OFTEN_RECALLED, ...recent])].slice(0, 100);
  },
});

/**
 * Hears one spoken item. AssemblyAI writes down what was said; plain code
 * then splits it into a name and a code, and the page shows both for the
 * person to correct before anything is checked. The recording is passed on
 * and not kept.
 */
export const hear = action({
  args: {
    audio: v.bytes(),
    type: v.string(),
    device: v.optional(v.string()),
    trace: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ text: string; name: string; code: string }> => {
    const key = env.ASSEMBLYAI_API_KEY;
    if (!key) throw new ConvexError({ kind: "switched_off" as const });
    const type = args.type.split(";")[0].toLowerCase();
    if (!FORMATS.includes(type) || args.audio.byteLength === 0) {
      throw new ConvexError({ kind: "bad_audio" as const });
    }
    if (args.audio.byteLength > MAX_BYTES) {
      throw new ConvexError({ kind: "too_long" as const });
    }
    await ctx.runMutation(internal.limits.spend, { what: "voice", device: args.device });
    const keyterms = await ctx.runQuery(internal.listen.terms);

    const trace = new Trace("listen.hear", "function.convex", args.trace);
    try {
      const form = new FormData();
      form.append(
        "config",
        new Blob(
          [
            JSON.stringify({
              prompt:
                "A person reading out one household product and the model number on its label, sometimes letter by letter.",
              keyterms_prompt: keyterms,
              language_codes: "en",
            }),
          ],
          { type: "application/json" },
        ),
      );
      form.append("audio", new Blob([args.audio], { type }), "item");
      const heard = await trace.step(
        "http.client",
        "AssemblyAI transcribe",
        async () => {
          const res = await fetch(ASSEMBLYAI, {
            method: "POST",
            headers: { Authorization: key, "X-AAI-Model": MODEL },
            body: form,
            signal: AbortSignal.timeout(30_000),
          });
          if (!res.ok) {
            const problem = (await res.json().catch(() => ({}))) as { title?: string };
            throw new Error(`AssemblyAI answered ${res.status} ${problem.title ?? ""}`.trim());
          }
          return (await res.json()) as {
            text?: string;
            confidence?: number;
            audio_duration_ms?: number;
          };
        },
        (r) => ({
          "audio.seconds": (r.audio_duration_ms ?? 0) / 1000,
          "transcript.confidence": r.confidence ?? 0,
        }),
      );
      const text = (heard.text ?? "").trim();
      await trace.finish(true, { partner: "assemblyai" });
      return { text, ...fromSpeech(text) };
    } catch (err) {
      await reportError("listen.hear", err, { partner: "assemblyai" }, trace);
      await trace.finish(false, { partner: "assemblyai" });
      throw new ConvexError({ kind: "partner_down" as const });
    }
  },
});
