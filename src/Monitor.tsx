import { useEffect } from "react";
import { useFeatures } from "./features";
import { startSentry } from "./telemetry";

/** Starts Sentry when this deployment has a Sentry project. Draws nothing. */
export function Monitor() {
  const { sentryDsn } = useFeatures();
  useEffect(() => {
    if (sentryDsn) void startSentry(sentryDsn);
  }, [sentryDsn]);
  return null;
}
