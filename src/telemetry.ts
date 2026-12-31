// Sentry in the browser. It loads only when this deployment has a Sentry
// project, and after the page is up, so it never delays a check.
//
// Session replay is left out on purpose: a recording carries the page address,
// and a record's address is all it takes to read that record.

import type * as SentrySdk from "@sentry/react";
import { scrub } from "../shared/scrub";

let sentry: typeof SentrySdk | null = null;
let starting = false;
let early: unknown[] = [];

export async function startSentry(dsn: string) {
  if (starting) return;
  starting = true;
  const S = await import("@sentry/react");
  S.init({
    dsn,
    environment: "browser",
    integrations: [S.browserTracingIntegration()],
    tracesSampleRate: 1,
    // Whole transactions, so the scrubbing below sees every span.
    traceLifecycle: "static",
    // Convex is reached over a WebSocket; the trace is passed as an argument.
    tracePropagationTargets: [],
    dataCollection: { userInfo: false },
  });
  // Runs on errors, traces and feedback alike.
  S.addEventProcessor((event) => {
    for (const key of Object.keys(event) as Array<keyof typeof event>) {
      if (key === "sdkProcessingMetadata") continue;
      (event as Record<string, unknown>)[key] = scrub(event[key]);
    }
    return event;
  });
  sentry = S;
  for (const err of early) S.captureException(err);
  early = [];
}

export function report(err: unknown) {
  if (sentry) sentry.captureException(err);
  else if (early.length < 5) early.push(err);
}

/** Times one thing a person did. `work` gets a header that joins the trace. */
export async function traced<T>(
  name: string,
  work: (trace: string | undefined) => Promise<T>,
  note?: (result: T) => Record<string, string | number | boolean>,
): Promise<T> {
  const S = sentry;
  if (!S) return await work(undefined);
  return await S.startSpan(
    { name, op: "ui.action", forceTransaction: true },
    async (span) => {
      const result = await work(S.getTraceData()["sentry-trace"]);
      if (note) span.setAttributes(note(result));
      return result;
    },
  );
}

/** A person says an answer is wrong. Sends what they see on the button's form. */
export function sayWrong(input: {
  message: string;
  asked: { name: string; code: string };
  answer: string;
  notice?: string;
}): boolean {
  if (!sentry) return false;
  sentry.captureFeedback(
    { message: input.message, source: "wrong_answer" },
    {
      captureContext: {
        tags: {
          answer: input.answer,
          notice: input.notice ?? "none",
          asked_name: input.asked.name.slice(0, 180) || "none",
          asked_code: input.asked.code.slice(0, 60) || "none",
        },
      },
    },
  );
  return true;
}
