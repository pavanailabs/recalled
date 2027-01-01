import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { passHash } from "../shared/pass";
import { AlertMyPhone } from "./Phone";
import {
  BADGE,
  BUTTON,
  CARD,
  CHIP,
  ERROR,
  FIELD,
  LINK,
  listKey,
  problem,
  QUIET,
  SMALL_LINK,
  WORD,
} from "./lib";

/** The button under a check result. */
export function KeepWatching({ name, code }: { name: string; code: string }) {
  const add = useMutation(api.watch.add);
  const [state, setState] = useState<"idle" | "busy" | "done" | "already">(
    "idle",
  );
  const [error, setError] = useState("");
  const list = listKey();
  if (!list) return null;

  if (!name.trim()) {
    return (
      <p className="text-soft">
        To keep watching this, say what it is in the first box and check again.
      </p>
    );
  }
  if (state === "done" || state === "already") {
    return (
      <p className="rounded-xl border border-edge px-4 py-3 font-semibold">
        {state === "done" ? "Watching it." : "Already on your list."} It is
        listed below, and a new recall that matches it will show there.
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
      <button
        type="button"
        onClick={() => void keep()}
        disabled={state === "busy"}
        className={BUTTON}
      >
        {state === "busy" ? "Saving…" : "Keep watching this"}
      </button>
      <span className="text-soft">
        Recalls are announced after you buy. No account needed.
      </span>
      {error && (
        <p role="alert" className={`w-full ${ERROR}`}>
          {error}
        </p>
      )}
    </div>
  );
}

/** A link to send with a thing that is sold or given away. */
function PassOn({ name, code }: { name: string; code: string | null }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}${passHash(name, code)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // The link is in the box to copy by hand.
    }
  }

  return (
    <details className="group">
      <summary className={`cursor-pointer ${SMALL_LINK}`}>Pass it on</summary>
      <div className="mt-3 grid gap-3 rounded-2xl bg-well p-4">
        <p>
          Selling it or giving it away? Send this link along. It carries the{" "}
          {code ? "name and number" : "name"}, not your list.
        </p>
        <div className="flex flex-wrap gap-3">
          <input
            readOnly
            value={link}
            aria-label={`Link to pass on with ${name}`}
            onFocus={(e) => e.target.select()}
            className={`${FIELD} min-w-0 flex-1 font-mono text-sm`}
          />
          <button type="button" className={QUIET} onClick={() => void copy()}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      </div>
    </details>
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
        document
          .getElementById("watching")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 400);
      setTimeout(() => setState("idle"), (seconds + 3) * 1000);
    } catch (err) {
      setState("idle");
      setError(problem(err, "That did not start. Try again."));
    }
  }

  return (
    <section
      className="relative isolate grid items-center gap-10 overflow-hidden rounded-3xl border border-line bg-raise p-7 md:grid-cols-[1fr_1.25fr] md:p-12"
      aria-labelledby="catch"
    >
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(38rem_26rem_at_18%_55%,var(--light-a),transparent)]"
      />
      <img
        src="/things/power-bank.webp"
        alt="Anker PowerCore 10000 power bank, from its recall notice"
        className="mx-auto w-3/4 max-w-80 -rotate-6 drop-shadow-[0_30px_30px_rgb(0_0_0/0.45)]"
      />
      <div className="grid justify-items-start gap-5">
        <h2 id="catch" className="wide text-3xl md:text-5xl">
          See it catch one
        </h2>
        <p className="max-w-xl text-lg text-soft">
          Say you bought an Anker power bank before June 12, 2025, the day it
          was recalled. This puts one on your list, then delivers that day’s
          real notice to it. Only the timing is staged.
        </p>
        <button
          type="button"
          onClick={() => void replay()}
          disabled={state === "waiting"}
          className={`${BUTTON} ${state === "waiting" ? "reading" : ""}`}
        >
          {state === "waiting"
            ? "The notice is on its way…"
            : "Replay a real recall"}
        </button>
        {error && (
          <p role="alert" className={ERROR}>
            {error}
          </p>
        )}
      </div>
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
    <section aria-labelledby="watching" className="grid gap-5">
      <h2 id="watching" className="wide scroll-mt-6 text-3xl md:text-4xl">
        Things you are watching
      </h2>

      {mine.unseen > 0 && (
        <div
          role="status"
          className="arrive flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-recalled-solid p-5 text-white md:px-8"
        >
          <p className="text-xl font-bold">
            {mine.unseen === 1
              ? "1 new recall notice matches something on your list."
              : `${mine.unseen} new recall notices match things on your list.`}
          </p>
          <button
            type="button"
            onClick={() => void markSeen({ list })}
            className="rounded-xl bg-white px-5 py-3 font-semibold text-[#171411] hover:opacity-85"
          >
            I have seen these
          </button>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_21rem]">
        <ul className="grid gap-4">
          {mine.items.map((item) => {
            const worst = item.alerts.length > 0 ? item.alerts[0].answer : null;
            return (
              <li key={item.id} className={`${CARD} p-6 md:p-7`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xl font-bold tracking-tight">
                      {item.name}
                      {item.sample && (
                        <span className="ml-2.5 rounded-md bg-ink/12 px-2 py-0.5 align-middle text-sm font-semibold">
                          Sample
                        </span>
                      )}
                    </p>
                    {item.code && (
                      <p className="mt-1 font-mono text-sm text-soft">
                        {item.code}
                      </p>
                    )}
                  </div>
                  <span
                    className={`${CHIP} ${worst ? BADGE[worst] : BADGE.no_match}`}
                  >
                    {worst ? WORD[worst] : "Nothing so far"}
                  </span>
                </div>

                {item.alerts.map((a) => (
                  <div
                    key={a.id}
                    className="arrive mt-5 grid gap-2 border-t border-line pt-5"
                  >
                    <p className="text-soft">
                      {a.source === "replay"
                        ? "Replay of the notice of"
                        : "Notice of"}{" "}
                      {a.recall.date}
                      {!a.seen && (
                        <span className="ml-2.5 rounded-md bg-recalled-solid px-2 py-0.5 text-sm font-semibold text-white">
                          New
                        </span>
                      )}
                    </p>
                    <p className="text-lg font-semibold leading-snug">
                      {a.recall.title}
                    </p>
                    <p>{a.why}</p>
                    {a.recall.alsoCheck && (
                      <p>
                        <strong>Check one more thing.</strong> “
                        {a.recall.alsoCheck}”
                      </p>
                    )}
                    {a.answer === "recalled" && a.recall.remedy && (
                      <details className="rounded-2xl bg-well p-4">
                        <summary className="font-bold">What to do</summary>
                        <p className="mt-2">{a.recall.remedy}</p>
                        {a.recall.contact && (
                          <p className="mt-2 text-sm text-soft">
                            <span className="font-semibold text-ink">
                              Contact:{" "}
                            </span>
                            {a.recall.contact}
                          </p>
                        )}
                      </details>
                    )}
                    <p className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-2">
                      <a
                        href={a.recall.url}
                        target="_blank"
                        rel="noreferrer"
                        className={LINK}
                      >
                        Read the official notice
                      </a>
                      <button
                        type="button"
                        onClick={() => void dismiss({ list, alertId: a.id })}
                        className={SMALL_LINK}
                      >
                        This is not mine
                      </button>
                    </p>
                  </div>
                ))}

                <div className="mt-5 grid gap-3">
                  {!item.sample && (
                    <PassOn name={item.name} code={item.code} />
                  )}
                  <button
                    type="button"
                    onClick={() => void remove({ list, itemId: item.id })}
                    className={`justify-self-start ${SMALL_LINK}`}
                  >
                    Stop watching
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="grid gap-4 max-lg:order-first">
          <AlertMyPhone list={list} />
          <p className="px-1 text-sm text-soft">
            This list is kept under a key stored in this browser, with no
            account. Clearing the browser’s data loses the list.
          </p>
        </div>
      </div>
    </section>
  );
}
