import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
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
      <h2 id="watching" className="text-2xl font-bold tracking-tight">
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

      <ul className="mt-4 grid gap-3">
        {mine.items.map((item) => {
          const worst = item.alerts.length > 0 ? item.alerts[0].answer : null;
          return (
            <li key={item.id} className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-semibold">{item.name}</p>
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
                    {WORD[a.answer]} · notice of {a.recall.date}
                    {!a.seen && (
                      <span className="ml-2 rounded bg-red-700 px-1.5 py-0.5 tracking-normal text-white">
                        New
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-base font-medium leading-snug">{a.recall.title}</p>
                  <p className="mt-1 text-stone-700">{a.why}</p>
                  {a.answer === "recalled" && a.recall.remedy && (
                    <p className="mt-2 rounded-md bg-stone-100 p-3">
                      <span className="font-semibold">What to do: </span>
                      {a.recall.remedy}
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
