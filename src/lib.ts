import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";
import { report } from "./telemetry";

function stored(name: string): string {
  try {
    let id = localStorage.getItem(name);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(name, id);
    }
    return id;
  } catch {
    return "";
  }
}

/**
 * A made-up id for this browser, sent with each check so the server can slow
 * down one stuck page. It is not an account and names nobody.
 */
export const deviceId = () => stored("recalled-device");

/**
 * The key of this browser's list and shelf checks. It is made here, kept here,
 * and works like a password for them: whoever has it can read and change them.
 * There is no account behind it. "" when the browser will not store anything.
 */
export const listKey = () => stored("recalled-list");

export function day(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** The part of the address after "#/", which says which page to show. */
export function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash.replace(/^#\/?/, "");
}

/** Says what went wrong in words a person can act on. */
export function problem(err: unknown, otherwise: string): string {
  const data =
    err instanceof ConvexError
      ? (err.data as { kind?: string; seconds?: number; most?: number })
      : null;
  switch (data?.kind) {
    case "slow_down":
      return `Too many at once. Try again in ${data.seconds ?? 5} seconds.`;
    case "list_full":
      return `A list holds ${data.most ?? 200} things. Remove one first.`;
    case "shelf_full":
      return `One shelf check holds ${data.most ?? 300} things. Finish this one and start another.`;
    case "too_many":
      return `This browser already has ${data.most ?? 100} shelf checks.`;
    case "closed":
      return "This shelf check is finished and can no longer be changed.";
    case "empty":
      return "Check at least one thing before finishing.";
    case "need_name":
      return "Say what the thing is.";
    case "not_found":
      return "That is not on this browser's list.";
    case "used_up":
      return "This is switched off until tomorrow: today's allowance is used up. Typing still works.";
    case "switched_off":
      return "This is not switched on here. Type it instead.";
    case "partner_down":
      return "The service that reads this did not answer. Type it instead, or try again.";
    case "too_long":
      return "That is too big to send. Try a shorter one.";
    case "bad_address":
      return "That is not a public web address. Try one such as shop.com/used.";
    case "still_reading":
      return "The page is still being read. Finish when it is done.";
    default:
      report(err);
      return otherwise;
  }
}

export type Answer = "recalled" | "possible" | "no_match";

export const WORD: Record<Answer, string> = {
  recalled: "Recalled",
  possible: "Possible match",
  no_match: "No match",
};

// The word is always shown with the colour, so the colour is never the only sign.
export const BADGE: Record<Answer, string> = {
  recalled:
    "bg-recalled-solid text-white print:bg-transparent print:text-red-800",
  possible: "bg-[#ffbe45] text-[#2a1b00] print:bg-transparent",
  no_match: "border border-edge text-soft print:border-0",
};

export const TINT: Record<Answer, string> = {
  recalled: "border-recalled/50 bg-recalled-wash",
  possible: "border-possible/40 bg-possible-wash",
  no_match: "border-line bg-raise",
};

export const CARD = "rounded-3xl border border-line bg-raise shadow-lift";
export const CHIP =
  "inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold";
export const FIELD =
  "w-full rounded-xl border border-edge bg-well px-4 py-3 text-base text-ink placeholder:text-soft/80 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/30";
export const BUTTON =
  "rounded-xl bg-act px-6 py-3 font-semibold text-act-ink transition hover:opacity-85 disabled:opacity-40 disabled:hover:opacity-40";
export const QUIET =
  "rounded-xl border border-edge px-5 py-3 font-semibold text-ink transition hover:border-ink hover:bg-ink/8 disabled:opacity-40";
export const LINK =
  "font-semibold text-ink underline decoration-edge decoration-2 underline-offset-4 hover:decoration-ink";
export const SMALL_LINK =
  "text-sm text-soft underline decoration-edge underline-offset-4 hover:text-ink";
export const ERROR =
  "rounded-xl border border-edge bg-raise px-4 py-3 font-semibold text-ink";
