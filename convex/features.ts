import { env, query } from "./_generated/server";

/**
 * What this deployment can do, so the page offers only what works. A Sentry
 * DSN is an address that events are sent to, not a secret: every page that
 * uses Sentry carries one.
 */
export const on = query({
  args: {},
  handler: async () => ({
    voice: Boolean(env.ASSEMBLYAI_API_KEY),
    photo: Boolean(env.HEDRA_API_KEY),
    site: Boolean(env.FIRECRAWL_API_KEY),
    sentryDsn: env.SENTRY_DSN ?? null,
  }),
});
