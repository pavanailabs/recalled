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
import type * as features from "../features.js";
import type * as feeds from "../feeds.js";
import type * as http from "../http.js";
import type * as limits from "../limits.js";
import type * as listen from "../listen.js";
import type * as match from "../match.js";
import type * as phone from "../phone.js";
import type * as pools from "../pools.js";
import type * as probe from "../probe.js";
import type * as recalls from "../recalls.js";
import type * as sentry from "../sentry.js";
import type * as shelf from "../shelf.js";
import type * as site from "../site.js";
import type * as watch from "../watch.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  check: typeof check;
  crons: typeof crons;
  features: typeof features;
  feeds: typeof feeds;
  http: typeof http;
  limits: typeof limits;
  listen: typeof listen;
  match: typeof match;
  phone: typeof phone;
  pools: typeof pools;
  probe: typeof probe;
  recalls: typeof recalls;
  sentry: typeof sentry;
  shelf: typeof shelf;
  site: typeof site;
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
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  matchPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"matchPool">;
  photon: import("@photon-ai/convex/_generated/component.js").ComponentApi<"photon">;
};
