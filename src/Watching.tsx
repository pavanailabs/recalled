import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { api } from "../convex/_generated/api";

/**
 * The key of this browser's list. It is made here, kept here, and works like a
 * password for the list: whoever has it can read and change the list. There is
 * no account behind it. Returns "" when the browser will not store anything.
 */
function listKey(): string {
  try {
    let key = localStorage.getItem("recalled-list");
    if (!key) {
      key = crypto.randomUUID();
      localStorage.setItem("recalled-list", key);
    }
    return key;
  } catch {
    return "";
  }
}

const WORD = { recalled: "Recalled", possible: "Possible match" } as const;
const CHIP = {
  recalled: "bg-red-700 text-white",
  possible: "bg-amber-500 text-slate-900",
  none: "bg-slate-200 text-slate-700",
} as const;

/** The button under a check result. */
export function KeepWatching({ name, code }: { name: string; code: string }) {
  const add = useMutation(api.watch.add);
  const [state, setState] = useState<"idle" | "busy" | "done" | "already">("idle");
  const [problem, setProblem] = useState("");
  const list = listKey();
  if (!list) return null;

  if (!name.trim()) {
    return (
      <p className="text-sm text-slate-600">
        To keep watching this, say what it is in the first box and check again.
      </p>
    );
  }
  if (state === "done" || state === "already") {
    return (
      <p className="text-sm font-medium text-slate-800">
        {state === "done" ? "Watching it." : "Already on your list."} It is listed below, and a new
        recall that matches it will show there.
      </p>
    );
  }

  async function keep() {
    setState("busy");
    setProblem("");
    try {
      const out = await add({ list, name, code: code || undefined });
      setState(out.already ? "already" : "done");
    } catch (err) {
      setState("idle");
      const data = err instanceof ConvexError ? (err.data as { kind?: string; seconds?: number; most?: number }) : null;
      setProblem(
        data?.kind === "slow_down"
          ? `Too many at once. Try again in ${data.seconds ?? 5} seconds.`
          : data?.kind === "list_full"
            ? `A list holds ${data.most ?? 200} things. Remove one first.`
            : "That did not save. Try again.",
      );
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void keep()}
        disabled={state === "busy"}
        className="rounded border border-slate-900 bg-white px-4 py-2 font-semibold disabled:opacity-40"
      >
        {state === "busy" ? "Saving…" : "Keep watching this"}
      </button>
      <span className="ml-3 text-sm text-slate-600">
        Recalls are announced after you buy. No account needed.
      </span>
      {problem && <p role="alert" className="mt-2 text-sm text-red-800">{problem}</p>}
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
    <section className="mt-10" aria-labelledby="watching">
      <h2 id="watching" className="text-xl font-bold">
        Things you are watching
      </h2>

      {mine.unseen > 0 && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border-l-8 border-red-700 bg-red-50 p-3 text-red-900"
        >
          <p className="font-semibold">
            {mine.unseen === 1
              ? "1 new recall notice matches something on your list."
              : `${mine.unseen} new recall notices match things on your list.`}
          </p>
          <button
            type="button"
            onClick={() => void markSeen({ list })}
            className="rounded border border-red-800 bg-white px-3 py-1 text-sm font-semibold"
          >
            I have seen these
          </button>
        </div>
      )}

      <ul className="mt-3 grid gap-3">
        {mine.items.map((item) => {
          const worst: keyof typeof CHIP = item.alerts.length > 0 ? item.alerts[0].answer : "none";
          return (
            <li key={item.id} className="rounded-lg border border-slate-300 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{item.name}</p>
                  {item.code && <p className="font-mono text-sm text-slate-600">{item.code}</p>}
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-semibold ${CHIP[worst]}`}>
                  {worst === "none" ? "Nothing so far" : WORD[worst]}
                </span>
              </div>

              {item.alerts.map((a) => (
                <div key={a.id} className="mt-3 border-t border-slate-200 pt-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {WORD[a.answer]} · notice of {a.recall.date}
                    {!a.seen && <span className="ml-2 rounded bg-red-700 px-1.5 py-0.5 text-white">New</span>}
                  </p>
                  <p className="mt-1 font-medium">{a.recall.title}</p>
                  <p className="mt-1 text-slate-700">{a.why}</p>
                  {a.answer === "recalled" && a.recall.remedy && (
                    <p className="mt-1">
                      <span className="font-semibold">What to do: </span>
                      {a.recall.remedy}
                    </p>
                  )}
                  <p className="mt-2 flex flex-wrap gap-4">
                    <a href={a.recall.url} target="_blank" rel="noreferrer" className="font-semibold underline">
                      Read the official notice
                    </a>
                    <button
                      type="button"
                      onClick={() => void dismiss({ list, alertId: a.id })}
                      className="text-slate-600 underline"
                    >
                      This is not mine
                    </button>
                  </p>
                </div>
              ))}

              <button
                type="button"
                onClick={() => void remove({ list, itemId: item.id })}
                className="mt-3 text-sm text-slate-600 underline"
              >
                Stop watching
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-slate-600">
        This list is kept under a key stored in this browser, with no account. Clearing the
        browser's data loses the list.
      </p>
    </section>
  );
}
