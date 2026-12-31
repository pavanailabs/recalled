// Reports to Sentry from Convex functions over plain HTTP. Convex's own Sentry
// integration needs a paid plan, and these few calls are all this app needs.
// Nothing here ever throws: a report that fails must not break the work.
//
// Never send a list key, a record id or a partner key. Pass only what a call
// below names.

import { v } from "convex/values";
import { env, internalAction } from "./_generated/server";

type Dsn = { origin: string; key: string; project: string };

export function parseDsn(dsn: string | undefined): Dsn | null {
  const m = dsn?.trim().match(/^(https?):\/\/([a-z0-9]+)@([a-z0-9.:-]+)\/(\d+)$/i);
  return m ? { key: m[2], origin: `${m[1]}://${m[3]}`, project: m[4] } : null;
}

const hex = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length / 2)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

const seconds = (ms: number) => ms / 1000;

async function send(url: string, body: string, type: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": type },
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.warn(`Sentry answered ${res.status}`);
    return res.ok;
  } catch (err) {
    console.warn("Sentry could not be reached", err instanceof Error ? err.name : "");
    return false;
  }
}

async function envelope(type: "event" | "transaction", payload: { event_id: string }) {
  const dsn = parseDsn(env.SENTRY_DSN);
  if (!dsn) return false;
  const body = [
    JSON.stringify({ event_id: payload.event_id, sent_at: new Date().toISOString() }),
    JSON.stringify({ type }),
    JSON.stringify(payload),
  ].join("\n");
  return await send(
    `${dsn.origin}/api/${dsn.project}/envelope/?sentry_key=${dsn.key}&sentry_version=7`,
    body,
    "application/x-sentry-envelope",
  );
}

type Attributes = Record<string, string | number | boolean>;

/** Records a failure, grouped by where it happened. */
export async function reportError(
  where: string,
  err: unknown,
  tags: Attributes = {},
  trace?: Trace,
) {
  const e = err instanceof Error ? err : new Error(String(err));
  return await envelope("event", {
    event_id: hex(32),
    timestamp: seconds(Date.now()),
    platform: "javascript",
    level: "error",
    environment: "convex",
    transaction: where,
    fingerprint: [where, e.name, e.message.replace(/\d+/g, "0")],
    tags: { ...tags, where },
    exception: { values: [{ type: e.name, value: e.message }] },
    ...(trace ? { contexts: { trace: trace.context() } } : {}),
  } as { event_id: string });
}

/** For a mutation, which cannot send anything itself: it schedules this. */
export const failure = internalAction({
  args: { where: v.string(), message: v.string() },
  handler: async (_ctx, { where, message }) => {
    await reportError(where, new Error(message));
  },
});

const FEED_MONITOR = "recall-feed";

/**
 * Tells Sentry that the daily feed check started, worked or failed. A recall
 * feed that quietly stops is the worst thing that can happen to this app:
 * every answer would still look right. The first check-in creates the monitor,
 * and Sentry raises an issue when a day goes by without one.
 */
export async function checkIn(
  status: "in_progress" | "ok" | "error",
  id: string,
) {
  const dsn = parseDsn(env.SENTRY_DSN);
  if (!dsn) return false;
  return await send(
    `${dsn.origin}/api/${dsn.project}/cron/${FEED_MONITOR}/${dsn.key}/`,
    JSON.stringify({
      check_in_id: id,
      status,
      monitor_config: {
        // The same time as in crons.ts.
        schedule: { type: "crontab", value: "30 15 * * *" },
        checkin_margin: 30,
        max_runtime: 20,
        failure_issue_threshold: 1,
        recovery_threshold: 1,
        timezone: "UTC",
      },
    }),
    "application/json",
  );
}

export const checkInId = () => hex(32);

type Span = {
  span_id: string;
  parent_span_id: string;
  trace_id: string;
  op: string;
  description: string;
  start_timestamp: number;
  timestamp: number;
  status: "ok" | "internal_error";
  data: Attributes;
};

/**
 * One piece of work and the steps inside it. When the browser passes its own
 * trace header along, the steps here join that trace, so Sentry shows one line
 * from the button press to the partner's answer.
 */
export class Trace {
  private spans: Span[] = [];
  private readonly started = Date.now();
  private readonly spanId = hex(16);
  private readonly traceId: string;
  private readonly parent: string | undefined;

  constructor(
    private readonly name: string,
    private readonly op: string,
    header?: string,
  ) {
    const m = header?.match(/^([0-9a-f]{32})-([0-9a-f]{16})(?:-[01])?$/);
    this.traceId = m ? m[1] : hex(32);
    this.parent = m ? m[2] : undefined;
  }

  context() {
    return {
      trace_id: this.traceId,
      span_id: this.spanId,
      ...(this.parent ? { parent_span_id: this.parent } : {}),
      op: this.op,
    };
  }

  /** Times one step. `note` adds facts learned from its result. */
  async step<T>(
    op: string,
    description: string,
    work: () => Promise<T>,
    note?: (result: T) => Attributes,
  ): Promise<T> {
    const start = Date.now();
    const add = (status: Span["status"], data: Attributes) =>
      this.spans.push({
        span_id: hex(16),
        parent_span_id: this.spanId,
        trace_id: this.traceId,
        op,
        description,
        start_timestamp: seconds(start),
        timestamp: seconds(Date.now()),
        status,
        data,
      });
    try {
      const result = await work();
      add("ok", note ? note(result) : {});
      return result;
    } catch (err) {
      add("internal_error", {});
      throw err;
    }
  }

  async finish(ok: boolean, tags: Attributes = {}) {
    return await envelope("transaction", {
      event_id: hex(32),
      type: "transaction",
      platform: "javascript",
      environment: "convex",
      transaction: this.name,
      transaction_info: { source: "custom" },
      start_timestamp: seconds(this.started),
      timestamp: seconds(Date.now()),
      tags,
      contexts: {
        trace: { ...this.context(), status: ok ? "ok" : "internal_error" },
      },
      spans: this.spans,
    } as unknown as { event_id: string });
  }
}
