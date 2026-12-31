import { defineApp } from "convex/server";
import { v } from "convex/values";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";
import workpool from "@convex-dev/workpool/convex.config.js";
import photon from "@photon-ai/convex/convex.config";

// Every key is optional. Without one, its feature is switched off and the page
// does not offer it: see `features.ts`.
// The site itself is served from the root, and `http.ts` under /api.
const app = defineApp({
  httpPrefix: "/api",
  env: {
    SENTRY_DSN: v.optional(v.string()),
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    FIRECRAWL_API_KEY: v.optional(v.string()),
    PHOTON_PROJECT_ID: v.optional(v.string()),
    PHOTON_API_KEY: v.optional(v.string()),
    PHOTON_WEBHOOK_SECRET: v.optional(v.string()),
    // The bot's public name, for the link on the page. Not a secret.
    TELEGRAM_BOT: v.optional(v.string()),
  },
});
app.use(staticHosting, { httpPrefix: "/" });
app.use(rateLimiter);
// Matches each new or edited notice against the things people are watching.
app.use(workpool, { name: "matchPool" });
// Keeps chat messages in and out, and retries the ones that do not go.
app.use(photon);

export default app;
