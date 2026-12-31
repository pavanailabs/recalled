/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as check from "../check.js";
import type * as crons from "../crons.js";
import type * as feeds from "../feeds.js";
import type * as limits from "../limits.js";
import type * as match from "../match.js";
import type * as pools from "../pools.js";
import type * as probe from "../probe.js";
import type * as recalls from "../recalls.js";
import type * as shelf from "../shelf.js";
import type * as watch from "../watch.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  check: typeof check;
  crons: typeof crons;
  feeds: typeof feeds;
  limits: typeof limits;
  match: typeof match;
  pools: typeof pools;
  probe: typeof probe;
  recalls: typeof recalls;
  shelf: typeof shelf;
  watch: typeof watch;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  matchPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"matchPool">;
};
