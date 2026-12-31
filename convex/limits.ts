import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { internalMutation, type MutationCtx } from "./_generated/server";

/**
 * Nobody signs in to check an item, so there are two limits.
 *
 * `checkPerDevice` is keyed by an id the browser makes up. A person can change
 * it, so it only stops a stuck page or a held-down key. `checkEveryone` is the
 * real cap: however many devices ask, the app does no more than this.
 */
export const limits = new RateLimiter(components.rateLimiter, {
  checkPerDevice: {
    kind: "token bucket",
    rate: 20,
    period: MINUTE,
    capacity: 10,
  },
  checkEveryone: { kind: "fixed window", rate: 600, period: MINUTE },
  // Adding to one watch list.
  addToList: { kind: "token bucket", rate: 30, period: MINUTE, capacity: 15 },
  // Lines on one list's shelf checks. A person at a shelf is quick, so this
  // is looser than the public check.
  shelfLine: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },

  // Linking a phone. A wrong code is counted twice over, so that nobody can
  // try codes until one opens a list.
  phoneCode: { kind: "token bucket", rate: 6, period: MINUTE, capacity: 4 },
  phoneMessage: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 8 },
  phoneWrongCode: { kind: "token bucket", rate: 5, period: HOUR, capacity: 5 },
  phoneWrongCodeEveryone: { kind: "fixed window", rate: 200, period: HOUR },

  // Calls that cost money or credits. Anyone can make them without signing in,
  // so each has a cap for the whole app per day as well as one per device.
  voicePerDevice: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 6 },
  voiceEveryone: { kind: "fixed window", rate: 400, period: DAY },
  sitePerDevice: { kind: "token bucket", rate: 4, period: HOUR, capacity: 2 },
  // About 5 credits a page, from 1,000 free a month.
  siteEveryone: { kind: "fixed window", rate: 8, period: DAY },
});

/** A browser's made-up id, or one shared bucket for anything else. */
export function deviceKey(device: string | undefined): string {
  return device && /^[A-Za-z0-9-]{8,64}$/.test(device) ? device : "no-id";
}

const PAID = {
  voice: ["voicePerDevice", "voiceEveryone"],
  site: ["sitePerDevice", "siteEveryone"],
} as const;

/** Takes one from both caps for a paid call, or refuses before it is made. */
export async function takePaid(
  ctx: MutationCtx,
  what: keyof typeof PAID,
  device: string | undefined,
) {
  const [perDevice, everyone] = PAID[what];
  const mine = await limits.limit(ctx, perDevice, { key: deviceKey(device) });
  if (!mine.ok) {
    throw new ConvexError({
      kind: "slow_down" as const,
      seconds: Math.max(1, Math.ceil(mine.retryAfter / 1000)),
    });
  }
  const all = await limits.limit(ctx, everyone);
  if (!all.ok) throw new ConvexError({ kind: "used_up" as const });
}

export const spend = internalMutation({
  args: {
    what: v.literal("voice"),
    device: v.optional(v.string()),
  },
  handler: async (ctx, { what, device }) => {
    await takePaid(ctx, what, device);
  },
});
