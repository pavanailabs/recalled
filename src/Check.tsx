import { useMutation } from "convex/react";
import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "../convex/_generated/api";
import { BUTTON, day, deviceId, FIELD, LINK, PANEL, problem, WORD } from "./lib";
import { KeepWatching, Watching } from "./Watching";

type Outcome = Awaited<ReturnType<ReturnType<typeof useMutation<typeof api.check.item>>>>;
type Result = Outcome["results"][number];

// Real items from real notices, so a first visit has something to try.
const EXAMPLES = [
  { label: "A recalled saw blade", name: "DeWalt circular saw blade", code: "DWA11060" },
  { label: "Same blade, one digit off", name: "DeWalt circular saw blade", code: "DWA11061" },
  { label: "A swing set, no code", name: "Vuly Play swing set", code: "" },
  { label: "Something not recalled", name: "bamboo cutting board", code: "XK-4410" },
];

export function Check() {
  const check = useMutation(api.check.item);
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
      setError(problem(err, "That check did not go through. Try again."));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() || code.trim()) void run(name, code);
  }

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Is it recalled?</h1>
      <p className="mt-3 max-w-xl text-lg text-stone-700">
        Type what it is and the model number on its label. The answer comes from the official US
        product recall notices, and only a number written in a notice can make it “Recalled”.
      </p>

      <form onSubmit={submit} className="mt-8 grid gap-4 rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
        <label className="grid gap-1.5 text-sm font-semibold">
          What is it?
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Brand and thing, such as Graco stroller"
            className={FIELD}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Model number on the label, if you can see one
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Such as DWA11060"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className={`${FIELD} font-mono`}
          />
        </label>
        <button type="submit" disabled={busy || (!name.trim() && !code.trim())} className={BUTTON}>
          {busy ? "Checking…" : "Check it"}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-stone-600">Or try a real one:</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            onClick={() => {
              setName(ex.name);
              setCode(ex.code);
              void run(ex.name, ex.code);
            }}
            className="rounded-full border border-stone-300 bg-white px-3 py-1.5 hover:border-stone-900"
          >
            {ex.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-6 font-medium text-red-800">
          {error}
        </p>
      )}

      {outcome && (
        <section aria-live="polite" className="mt-10 grid gap-4">
          <div className={`rounded-xl border-l-8 p-5 ${PANEL[outcome.answer]}`}>
            <h2 className="text-3xl font-bold tracking-tight">{WORD[outcome.answer]}</h2>
            <p className="mt-1.5 text-base">
              {outcome.answer === "recalled" && "The number you gave is written in a recall notice."}
              {outcome.answer === "possible" &&
                "Something about it is close to a recall, but that is not enough to say it is recalled. Look at the notice below and decide."}
              {outcome.answer === "no_match" &&
                `Nothing in the US product recall list matched this on ${day(outcome.checkedAt)}. That is not the same as safe: the list holds recalls only.`}
            </p>
          </div>
          <KeepWatching
            key={`${asked.name}|${asked.code}|${outcome.checkedAt}`}
            name={asked.name}
            code={asked.code}
          />
          {outcome.results.map((r) => (
            <Notice key={r.recall.number} r={r} />
          ))}
        </section>
      )}

      <Watching />
    </>
  );
}

function Notice({ r }: { r: Result }) {
  const { recall } = r;
  return (
    <article className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
        {r.answer === "recalled" ? "Matched notice" : "Possible notice"} · {recall.date} · No.{" "}
        {recall.number}
      </p>
      <h3 className="mt-1.5 text-lg font-semibold leading-snug">{recall.title}</h3>
      <p className="mt-2 font-medium">{r.why}</p>

      {recall.images.length > 0 && (
        <div className="mt-4 flex gap-2 overflow-x-auto">
          {recall.images.slice(0, 4).map((img) => (
            <img
              key={img.url}
              src={img.url}
              alt={img.caption || "Photo from the recall notice"}
              loading="lazy"
              className="h-36 w-auto rounded-md border border-stone-200"
            />
          ))}
        </div>
      )}

      {recall.remedy && (
        <p className="mt-4 rounded-md bg-stone-100 p-3">
          <span className="font-semibold">What to do: </span>
          {recall.remedy}
        </p>
      )}

      <details className="mt-4" open={r.answer === "recalled"}>
        <summary className="cursor-pointer text-sm font-semibold">What the notice says</summary>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-stone-700">
          {marked(recall.description, r.matchedCode)}
        </p>
      </details>

      <a href={recall.url} target="_blank" rel="noreferrer" className={`mt-4 inline-block text-sm ${LINK}`}>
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
      <mark className="rounded bg-yellow-200 px-1 font-mono font-semibold text-stone-900">
        {text.slice(hit.start, hit.end)}
      </mark>
      {short(text.slice(hit.end))}
    </>
  );
}
