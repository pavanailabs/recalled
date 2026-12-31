import { defineApp } from "convex/server";
import { v } from "convex/values";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";
import workpool from "@convex-dev/workpool/convex.config.js";

// Every key is optional. Without one, its feature is switched off and the page
// does not offer it: see `features.ts`.
// The site itself is served from the root, and `http.ts` under /api.
const app = defineApp({
  httpPrefix: "/api",
  env: {
    SENTRY_DSN: v.optional(v.string()),
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    HEDRA_API_KEY: v.optional(v.string()),
    FIRECRAWL_API_KEY: v.optional(v.string()),
  },
});
app.use(staticHosting, { httpPrefix: "/" });
app.use(rateLimiter);
// Matches each new or edited notice against the things people are watching.
app.use(workpool, { name: "matchPool" });

export default app;
