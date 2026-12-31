import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

const NONE = { voice: false, site: false, telegramBot: null as string | null, sentryDsn: null as string | null };

/** What this deployment can do. Nothing is offered until it is known to be on. */
export const useFeatures = () => useQuery(api.features.on) ?? NONE;
