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
  recalled: "bg-red-700 text-white print:bg-transparent print:text-red-800",
  possible: "bg-amber-400 text-amber-950 print:bg-transparent",
  no_match: "bg-stone-200 text-stone-800 print:bg-transparent",
};

export const PANEL: Record<Answer, string> = {
  recalled: "border-red-700 bg-red-50 text-red-950",
  possible: "border-amber-500 bg-amber-50 text-amber-950",
  no_match: "border-stone-400 bg-white text-stone-900",
};

export const FIELD =
  "w-full rounded-md border border-stone-400 bg-white px-3 py-2.5 text-base font-normal text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/20";
export const BUTTON =
  "rounded-md bg-stone-900 px-4 py-2.5 font-semibold text-white hover:bg-stone-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 disabled:opacity-40";
export const QUIET =
  "rounded-md border border-stone-400 bg-white px-4 py-2.5 font-semibold text-stone-900 hover:bg-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 disabled:opacity-40";
export const LINK = "font-semibold underline decoration-stone-400 underline-offset-2 hover:decoration-stone-900";
