import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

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
});

/** A browser's made-up id, or one shared bucket for anything else. */
export function deviceKey(device: string | undefined): string {
  return device && /^[A-Za-z0-9-]{8,64}$/.test(device) ? device : "no-id";
}
