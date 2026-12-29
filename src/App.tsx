import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../convex/_generated/api";
import { KeepWatching, Watching } from "./Watching";

type Outcome = Awaited<ReturnType<ReturnType<typeof useMutation<typeof api.check.item>>>>;
type Result = Outcome["results"][number];

// Real items from real notices, so a first visit has something to try.
const EXAMPLES = [
  { label: "A recalled saw blade", name: "DeWalt circular saw blade", code: "DWA11060" },
  { label: "Same blade, code one digit off", name: "DeWalt circular saw blade", code: "DWA11061" },
  { label: "A swing set, no code", name: "Vuly Play swing set", code: "" },
  { label: "Something not recalled", name: "bamboo cutting board", code: "XK-4410" },
];

const HEADLINE = {
  recalled: "Recalled",
  possible: "Possible match",
  no_match: "No match",
} as const;

const TONE = {
  recalled: "border-red-700 bg-red-50 text-red-900",
  possible: "border-amber-600 bg-amber-50 text-amber-900",
  no_match: "border-slate-400 bg-white text-slate-900",
} as const;

function day(ms: number) {
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// A made-up id for this browser. It is sent with each check so the server can
// slow down one stuck page. It is not an account and names nobody.
function deviceId(): string {
  try {
    let id = localStorage.getItem("recalled-device");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("recalled-device", id);
    }
    return id;
  } catch {
    return "";
  }
}

export default function App() {
  const check = useMutation(api.check.item);
  const status = useQuery(api.recalls.status);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // What was asked for the result on screen, which may differ from the boxes.
  const [asked, setAsked] = useState({ name: "", code: "" });
  const [error, setError] = useState("");

  async function run(n: string, c: string) {
    setBusy(true);
    setError("");
    try {
      setOutcome(await check({ name: n, code: c || undefined, device: deviceId() }));
      setAsked({ name: n.trim(), code: c.trim() });
    } catch (err) {
      setOutcome(null);
      const data = err instanceof ConvexError ? (err.data as { kind?: string; seconds?: number }) : null;
      setError(
        data?.kind === "slow_down"
          ? `Too many checks at once. Try again in ${data.seconds ?? 5} seconds.`
          : "That check did not go through. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() || code.trim()) void run(name, code);
  }

  return (
    <div className="min-h-screen bg-stone-100 text-slate-900">
      <main className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">Recalled</h1>
        <p className="mt-2 text-lg text-slate-700">
          Is it recalled? Type what it is and the code on its label.
        </p>

        <form onSubmit={submit} className="mt-6 grid gap-3 rounded-lg border border-slate-300 bg-white p-4">
          <label className="grid gap-1 text-sm font-medium">
            What is it?
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Brand and thing, such as Graco stroller"
              className="rounded border border-slate-400 px-3 py-2 text-base font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Model number on the label, if you can see one
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Such as DWA11060"
              autoCapitalize="characters"
              className="rounded border border-slate-400 px-3 py-2 font-mono text-base font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={busy || (!name.trim() && !code.trim())}
            className="rounded bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {busy ? "Checking…" : "Check it"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="py-1 text-slate-600">Or try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => {
                setName(ex.name);
                setCode(ex.code);
                void run(ex.name, ex.code);
              }}
              className="rounded-full border border-slate-400 bg-white px-3 py-1 hover:bg-slate-50"
            >
              {ex.label}
            </button>
          ))}
        </div>

        {error && <p role="alert" className="mt-6 text-red-800">{error}</p>}

        {outcome && (
          <section aria-live="polite" className="mt-8 grid gap-4">
            <div className={`rounded-lg border-l-8 p-4 ${TONE[outcome.answer]}`}>
              <h2 className="text-2xl font-bold">{HEADLINE[outcome.answer]}</h2>
              {outcome.answer === "no_match" && (
                <p className="mt-1">
                  Nothing in the US product recall list matched this on {day(outcome.checkedAt)}.
                  That is not the same as safe: the list covers recalls only, and only the ones
                  loaded here.
                </p>
              )}
              {outcome.answer === "possible" && (
                <p className="mt-1">
                  The name is close to a recall, but no code matched. Look at the notice below and
                  decide.
                </p>
              )}
              {outcome.answer === "recalled" && (
                <p className="mt-1">The code you gave is written in a recall notice.</p>
              )}
            </div>
            <KeepWatching key={`${asked.name}|${asked.code}|${outcome.checkedAt}`} name={asked.name} code={asked.code} />
            {outcome.results.map((r) => (
              <Notice key={r.recall.number} r={r} />
            ))}
          </section>
        )}

        <Watching />

        <footer className="mt-10 border-t border-slate-300 pt-4 text-sm text-slate-600">
          {status === undefined
            ? "Loading…"
            : status.lastCheckedAt
              ? `US consumer product recalls from ${status.oldestNotice} to ${status.newestNotice}. List last checked ${day(status.lastCheckedAt)}.`
              : "No recall list has been loaded yet."}{" "}
          Vehicles, food and medicines are not covered yet.
        </footer>
      </main>
    </div>
  );
}

function Notice({ r }: { r: Result }) {
  const { recall } = r;
  return (
    <article className="rounded-lg border border-slate-300 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {r.answer === "recalled" ? "Matched notice" : "Possible notice"} · {recall.date} · No.{" "}
        {recall.number}
      </p>
      <h3 className="mt-1 text-lg font-semibold">{recall.title}</h3>
      <p className="mt-2 font-medium">{r.why}</p>

      {recall.images.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {recall.images.slice(0, 4).map((img) => (
            <img
              key={img.url}
              src={img.url}
              alt={img.caption || "Photo from the recall notice"}
              loading="lazy"
              className="h-32 w-auto rounded border border-slate-200"
            />
          ))}
        </div>
      )}

      {recall.remedy && (
        <p className="mt-3">
          <span className="font-semibold">What to do: </span>
          {recall.remedy}
        </p>
      )}

      <details className="mt-3" open={r.answer === "recalled"}>
        <summary className="cursor-pointer text-sm font-semibold">What the notice says</summary>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {marked(recall.description, r.matchedCode)}
        </p>
      </details>

      <a
        href={recall.url}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-block text-sm font-semibold underline"
      >
        Read the official notice
      </a>
    </article>
  );
}

/** The notice text with the matched code marked where it is written. */
function marked(text: string, hit: Result["matchedCode"]): ReactNode {
  const short = (s: string) => (s.length > 900 ? s.slice(0, 900) + "…" : s);
  if (!hit) return short(text);
  const from = Math.max(0, hit.start - 400);
  return (
    <>
      {from > 0 && "…"}
      {text.slice(from, hit.start)}
      <mark className="rounded bg-yellow-200 px-1 font-mono font-semibold">
        {text.slice(hit.start, hit.end)}
      </mark>
      {short(text.slice(hit.end))}
    </>
  );
}
