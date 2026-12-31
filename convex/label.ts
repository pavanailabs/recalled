import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env } from "./_generated/server";
import { normalizeCode } from "../shared/codes";
import { reportError, Trace } from "./sentry";

const HEDRA = "https://api.hedra.com/v3/chat/completions";
const MODEL = "glm-5.3-flash";
const MAX_BYTES = 3 * 1024 * 1024; // The page shrinks the photo first.
const TYPES = ["image/jpeg", "image/png", "image/webp"];

const ASK = `This is a photo of the label on a consumer product. Copy what is printed.
Copy each model, item, style or part number character by character, exactly as printed. Do not complete, correct or guess one. If you cannot read every character of a number, leave that number out.
Do not list serial numbers, dates, certifications, voltages, weights or phone numbers as model numbers.
If the photo does not show a label, return empty values.`;

const SHAPE = {
  type: "object",
  additionalProperties: false,
  required: ["brand", "product", "model_numbers"],
  properties: {
    brand: { type: "string", description: "The brand printed on the label, or empty." },
    product: { type: "string", description: "What the product is, in a few words, or empty." },
    model_numbers: { type: "array", items: { type: "string" } },
  },
};

type Read = { name: string; codes: string[] };

/** Keeps what could be a code and drops the rest. Exported for its test. */
export function shapeLabel(raw: string): Read {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end < start) throw new Error("Hedra's answer was not JSON");
  const said = JSON.parse(raw.slice(start, end + 1)) as {
    brand?: unknown;
    product?: unknown;
    model_numbers?: unknown;
  };
  const words = (x: unknown) => (typeof x === "string" ? x.trim().slice(0, 80) : "");
  const brand = words(said.brand);
  const product = words(said.product);
  const name = product.toLowerCase().startsWith(brand.toLowerCase())
    ? product
    : `${brand} ${product}`.trim();
  const codes: string[] = [];
  for (const c of Array.isArray(said.model_numbers) ? said.model_numbers : []) {
    if (typeof c !== "string") continue;
    const norm = normalizeCode(c);
    if (!/\d/.test(norm) || norm.length < 3 || norm.length > 24) continue;
    if (!codes.some((x) => normalizeCode(x) === norm)) codes.push(c.trim());
  }
  return { name, codes: codes.slice(0, 4) };
}

function base64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < view.length; i += 0x8000) {
    out += String.fromCharCode(...view.subarray(i, i + 0x8000));
  }
  return btoa(out);
}

/**
 * Reads a photo of a label with a vision model on Hedra. What it reads is only
 * a proposal: the page puts it in the boxes next to the photo, and the person
 * compares the two before checking. The photo is passed on and not kept.
 */
export const read = action({
  args: {
    image: v.bytes(),
    type: v.string(),
    device: v.optional(v.string()),
    trace: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<Read> => {
    const key = env.HEDRA_API_KEY;
    if (!key) throw new ConvexError({ kind: "switched_off" as const });
    if (!TYPES.includes(args.type) || args.image.byteLength === 0) {
      throw new ConvexError({ kind: "bad_photo" as const });
    }
    if (args.image.byteLength > MAX_BYTES) throw new ConvexError({ kind: "too_long" as const });
    await ctx.runMutation(internal.limits.spend, { what: "photo", device: args.device });

    const trace = new Trace("label.read", "function.convex", args.trace);
    try {
      const answer = await trace.step(
        "gen_ai.chat",
        `chat ${MODEL}`,
        async () => {
          const res = await fetch(HEDRA, {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: MODEL,
              // Hedra holds the price of the most a request could write, and
              // this model always thinks first, so keep both short.
              max_tokens: 2000,
              reasoning_effort: "low",
              response_format: {
                type: "json_schema",
                json_schema: { name: "label", strict: true, schema: SHAPE },
              },
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: ASK },
                    {
                      type: "image_url",
                      image_url: { url: `data:${args.type};base64,${base64(args.image)}` },
                    },
                  ],
                },
              ],
            }),
            signal: AbortSignal.timeout(60_000),
          });
          const body = (await res.json().catch(() => ({}))) as {
            error?: { code?: string };
            choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
          if (!res.ok) throw new Error(`Hedra answered ${res.status} ${body.error?.code ?? ""}`.trim());
          return body;
        },
        (r) => ({
          "gen_ai.operation.name": "chat",
          "gen_ai.system": "hedra",
          "gen_ai.request.model": MODEL,
          "gen_ai.usage.input_tokens": r.usage?.prompt_tokens ?? 0,
          "gen_ai.usage.output_tokens": r.usage?.completion_tokens ?? 0,
        }),
      );
      const out = shapeLabel(answer.choices?.[0]?.message?.content ?? "");
      await trace.finish(true, { partner: "hedra", codes: out.codes.length });
      return out;
    } catch (err) {
      await reportError("label.read", err, { partner: "hedra" }, trace);
      await trace.finish(false, { partner: "hedra" });
      throw new ConvexError({ kind: "partner_down" as const });
    }
  },
});
