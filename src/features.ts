import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

const NONE = {
  voice: false,
  site: false,
  telegramBot: null as string | null,
  sentryDsn: null as string | null,
};

/** What this deployment can do. Nothing is offered until it is known to be on. */
export const useFeatures = () => useQuery(api.features.on) ?? NONE;

export type Partner =
  "convex" | "sentry" | "photon" | "assemblyai" | "firecrawl";

/** Which partners are switched on here. Nothing is listed that is not. */
export function usePartners(): Record<Partner, boolean> {
  const { voice, site, telegramBot, sentryDsn } = useFeatures();
  return {
    convex: true,
    sentry: Boolean(sentryDsn),
    photon: Boolean(telegramBot),
    assemblyai: voice,
    firecrawl: site,
  };
}
