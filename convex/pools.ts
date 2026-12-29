import { Workpool } from "@convex-dev/workpool";
import { components } from "./_generated/api";

/**
 * One job per new or edited notice: match it against every watched item.
 * Reloading the whole archive makes ten thousand of these at once, so they
 * run four at a time instead of all together.
 */
export const matchPool = new Workpool(components.matchPool, {
  maxParallelism: 4,
});
