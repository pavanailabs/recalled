import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { AlertMyPhone } from "./Phone";
import { BADGE, LINK, listKey, problem, QUIET, WORD } from "./lib";

/** The button under a check result. */
export function KeepWatching({ name, code }: { name: string; code: string }) {
  const add = useMutation(api.watch.add);
  const [state, setState] = useState<"idle" | "busy" | "done" | "already">("idle");
  const [error, setError] = useState("");
  const list = listKey();
  if (!list) return null;

  if (!name.trim()) {
    return (
      <p className="text-sm text-stone-600">
        To keep watching this, say what it is in the first box and check again.
      </p>
    );
  }
  if (state === "done" || state === "already") {
    return (
      <p className="font-medium">
        {state === "done" ? "Watching it." : "Already on your list."} It is listed below, and a new
        recall that matches it will show there.
      </p>
    );
  }

  async function keep() {
    setState("busy");
    setError("");
    try {
      const out = await add({ list, name, code: code || undefined });
      setState(out.already ? "already" : "done");
    } catch (err) {
      setState("idle");
      setError(problem(err, "That did not save. Try again."));
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="button" onClick={() => void keep()} disabled={state === "busy"} className={QUIET}>
        {state === "busy" ? "Saving…" : "Keep watching this"}
      </button>
      <span className="text-sm text-stone-600">
        Recalls are announced after you buy. No account needed.
      </span>
      {error && (
        <p role="alert" className="w-full text-sm font-medium text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * An alert normally comes days or years later, so this replays a real one on
 * this list only.
 */
export function SeeItCatchOne() {
  const start = useMutation(api.watch.startReplay);
  const list = listKey();
  const [state, setState] = useState<"idle" | "waiting">("idle");
  const [error, setError] = useState("");
  if (!list) return null;

  async function replay() {
    setState("waiting");
    setError("");
    try {
      const { seconds } = await start({ list });
      // The list may only now be appearing, so give it a moment to be drawn.
      setTimeout(() => {
        document.getElementById("watching")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 400);
      setTimeout(() => setState("idle"), (seconds + 3) * 1000);
    } catch (err) {
      setState("idle");
      setError(problem(err, "That did not start. Try again."));
    }
  }

  return (
    <section className="mt-14 rounded-xl border border-stone-300 bg-white p-5" aria-labelledby="catch">
      <h2 id="catch" className="text-xl font-bold tracking-tight">
        See it catch one
      </h2>
      <p className="mt-1.5 max-w-xl text-stone-700">
        Say you bought an Anker power bank before June 12, 2025, the day it was recalled. This puts
        one on your list, then delivers that day’s real notice to it. Only the timing is staged.
      </p>
      <button
        type="button"
        onClick={() => void replay()}
        disabled={state === "waiting"}
        className={`mt-3 ${QUIET}`}
      >
        {state === "waiting" ? "The notice is on its way…" : "Replay a real recall"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-800">
          {error}
        </p>
      )}
    </section>
  );
}

/** Everything this browser is watching, live. */
export function Watching() {
  const list = listKey();
  const mine = useQuery(api.watch.mine, list ? { list } : "skip");
  const markSeen = useMutation(api.watch.markSeen);
  const dismiss = useMutation(api.watch.dismiss);
  const remove = useMutation(api.watch.remove);

  if (!list || mine === undefined || mine.items.length === 0) return null;

  return (
    <section className="mt-14" aria-labelledby="watching">
      <h2 id="watching" className="scroll-mt-4 text-2xl font-bold tracking-tight">
        Things you are watching
      </h2>

      {mine.unseen > 0 && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-l-8 border-red-700 bg-red-50 p-4 text-red-950"
        >
          <p className="font-semibold">
            {mine.unseen === 1
              ? "1 new recall notice matches something on your list."
              : `${mine.unseen} new recall notices match things on your list.`}
          </p>
          <button type="button" onClick={() => void markSeen({ list })} className={QUIET}>
            I have seen these
          </button>
        </div>
      )}

      <AlertMyPhone list={list} />

      <ul className="mt-4 grid grid-cols-1 gap-3">
        {mine.items.map((item) => {
          const worst = item.alerts.length > 0 ? item.alerts[0].answer : null;
          return (
            <li key={item.id} className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-semibold">
                    {item.name}
                    {item.sample && (
                      <span className="ml-2 rounded bg-stone-200 px-1.5 py-0.5 align-middle text-xs font-semibold text-stone-700">
                        Sample
                      </span>
                    )}
                  </p>
                  {item.code && <p className="font-mono text-sm text-stone-600">{item.code}</p>}
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-sm font-semibold ${worst ? BADGE[worst] : BADGE.no_match}`}
                >
                  {worst ? WORD[worst] : "Nothing so far"}
                </span>
              </div>

              {item.alerts.map((a) => (
                <div key={a.id} className="mt-4 border-t border-stone-200 pt-4 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    {WORD[a.answer]} · {a.source === "replay" && "replay of the "}notice of{" "}
                    {a.recall.date}
                    {!a.seen && (
                      <span className="ml-2 rounded bg-red-700 px-1.5 py-0.5 tracking-normal text-white">
                        New
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-base font-medium leading-snug">{a.recall.title}</p>
                  <p className="mt-1 text-stone-700">{a.why}</p>
                  {a.recall.alsoCheck && (
                    <p className="mt-1 text-stone-700">
                      <span className="font-semibold">Check one more thing: </span>“
                      {a.recall.alsoCheck}”
                    </p>
                  )}
                  {a.answer === "recalled" && a.recall.remedy && (
                    <p className="mt-2 rounded-md bg-stone-100 p-3">
                      <span className="font-semibold">What to do: </span>
                      {a.recall.remedy}
                      {a.recall.contact && (
                        <span className="mt-1 block break-words text-stone-700">
                          <span className="font-semibold">Contact: </span>
                          {a.recall.contact}
                        </span>
                      )}
                    </p>
                  )}
                  <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                    <a href={a.recall.url} target="_blank" rel="noreferrer" className={LINK}>
                      Read the official notice
                    </a>
                    <button
                      type="button"
                      onClick={() => void dismiss({ list, alertId: a.id })}
                      className="text-stone-600 underline underline-offset-2"
                    >
                      This is not mine
                    </button>
                  </p>
                </div>
              ))}

              <button
                type="button"
                onClick={() => void remove({ list, itemId: item.id })}
                className="mt-4 text-sm text-stone-600 underline underline-offset-2"
              >
                Stop watching
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-stone-600">
        This list is kept under a key stored in this browser, with no account. Clearing the
        browser’s data loses the list.
      </p>
    </section>
  );
}
