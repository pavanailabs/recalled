import { useMutation } from "convex/react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { api } from "../convex/_generated/api";
import { readPass } from "../shared/pass";
import { BuiltWith } from "./Partners";
import { Latest } from "./Latest";
import { BUTTON, CARD, day, deviceId, ERROR, LINK, problem, WORD } from "./lib";
import { useSay } from "./Assist";
import { traced } from "./telemetry";
import { Things } from "./Things";
import { Wrong } from "./Wrong";
import { KeepWatching, SeeItCatchOne, Watching } from "./Watching";

type Outcome = Awaited<
  ReturnType<ReturnType<typeof useMutation<typeof api.check.item>>>
>;
type Result = Outcome["results"][number];

// More to try than the products hanging in the picture.
const EXAMPLES = [
  { label: "Anker A1263", name: "Anker power bank", code: "A1263" },
  { label: "The same, one digit off", name: "Anker power bank", code: "A1264" },
  {
    label: "Something not recalled",
    name: "bamboo cutting board",
    code: "XK-4410",
  },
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
  const top = useRef<HTMLDivElement>(null);
  const say = useSay((n, c) => {
    setName(n);
    setCode(c);
  });
  // Set when the address is a link that came with a second-hand thing.
  const [passed] = useState(() => readPass(window.location.hash));
  const opened = useRef(false);

  async function run(n: string, c: string) {
    setName(n);
    setCode(c);
    setBusy(true);
    setError("");
    try {
      setOutcome(
        await traced(
          "check an item",
          () => check({ name: n, code: c || undefined, device: deviceId() }),
          (o) => ({ answer: o.answer, notices: o.results.length }),
        ),
      );
      setAsked({ name: n.trim(), code: c.trim() });
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      setOutcome(null);
      setError(problem(err, "That check did not go through. Try again."));
    } finally {
      setBusy(false);
    }
  }

  // Whoever opens such a link sees the recalls already out without pressing
  // anything. Nothing is put on their list until they ask.
  useEffect(() => {
    if (!passed || opened.current) return;
    opened.current = true;
    void run(passed.name, passed.code);
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() || code.trim()) void run(name, code);
  }

  const bar = (
    <form
      onSubmit={submit}
      className={`${CARD} relative z-10 grid w-full grid-cols-[1fr_auto] items-center gap-1 p-2 text-left md:grid-cols-[1.25fr_1fr_auto_auto] ${busy ? "reading" : ""}`}
    >
      <label className="grid gap-0.5 rounded-2xl px-4 py-2.5 focus-within:bg-ink/6 max-md:col-span-2">
        <span className="text-sm font-semibold text-soft">What is it?</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Brand and thing"
          className="w-full bg-transparent text-lg text-ink placeholder:text-soft/70 focus:outline-none"
        />
      </label>
      <label className="grid gap-0.5 rounded-2xl border-line px-4 py-2.5 focus-within:bg-ink/6 max-md:rounded-t-none max-md:border-t md:rounded-l-none md:border-l">
        <span className="text-sm font-semibold text-soft">
          Model number on the label
        </span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="If you can see one"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="w-full bg-transparent font-mono text-base leading-7 text-ink placeholder:font-sans placeholder:text-lg placeholder:text-soft/70 focus:outline-none"
        />
      </label>
      {say.button}
      <button
        type="submit"
        disabled={busy || (!name.trim() && !code.trim())}
        className={`${BUTTON} text-lg max-md:col-span-2 md:py-4`}
      >
        {busy ? "Checking…" : "Check it"}
      </button>
    </form>
  );

  const examples = (
    <p
      className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-soft ${outcome ? "" : "justify-center"}`}
    >
      <span>Try</span>
      {EXAMPLES.map((ex) => (
        <button
          key={ex.label}
          type="button"
          onClick={() => void run(ex.name, ex.code)}
          className="font-semibold text-ink underline decoration-edge decoration-2 underline-offset-4 hover:decoration-ink"
        >
          {ex.label}
        </button>
      ))}
    </p>
  );

  return (
    <div
      ref={top}
      data-answer={outcome?.answer}
      className="relative isolate scroll-mt-0"
    >
      <div className="lamps" />

      {!outcome ? (
        <section className="relative flex min-h-[max(46rem,100svh)] flex-col items-center justify-center overflow-hidden px-4 pb-24 pt-32 max-md:pb-52 max-md:pt-64 text-center">
          <div className="pointer-events-none relative z-10 grid w-full max-w-4xl justify-items-center gap-6 *:pointer-events-auto">
            <h1 className="wide pointer-events-none! text-[clamp(3rem,8.6vw,7.4rem)]">
              Is it recalled?
            </h1>
            <p className="pointer-events-none! max-w-xl text-lg text-ink md:text-xl">
              Pick a product, or type the number on yours. It is compared with
              every US consumer product recall since 1973.
            </p>
            {bar}
            {say.status}
            {error ? (
              <p role="alert" className={ERROR}>
                {error}
              </p>
            ) : (
              examples
            )}
          </div>
          {/* After the form, so the keyboard reaches the boxes first. */}
          <Things onPick={(n, c) => void run(n, c)} />
        </section>
      ) : (
        <section
          aria-live="polite"
          className="mx-auto grid max-w-6xl gap-10 px-4 pb-6 pt-28 max-sm:pt-36 md:px-8"
        >
          <div className="grid gap-4">
            {bar}
            {say.status}
            {error && (
              <p role="alert" className={ERROR}>
                {error}
              </p>
            )}
            {examples}
          </div>
          {passed?.name === asked.name && passed.code === asked.code && (
            <p className="rounded-2xl border border-line bg-raise p-5">
              <strong>This link came with the thing.</strong>{" "}
              {passed.code
                ? "Compare the number with its label. Then"
                : "It has no model number: if the label shows one, add it and check again. Then"}{" "}
              press “Keep watching this” to follow it on your own list.
            </p>
          )}
          <Verdict key={outcome.checkedAt} outcome={outcome} asked={asked} />
        </section>
      )}

      <div className="relative mx-auto grid max-w-6xl gap-24 px-4 pb-24 pt-14 md:px-8">
        <Watching />
        <Latest />
        <SeeItCatchOne />
        <section
          className="grid gap-8 md:grid-cols-[1fr_1.4fr]"
          aria-labelledby="why"
        >
          <h2 id="why" className="wide text-3xl md:text-4xl">
            Why not just look on cpsc.gov?
          </h2>
          <p className="max-w-xl text-lg text-soft">
            You can, today. This compares your exact number with every notice
            since 1973 and says when a match is not certain. Then it keeps
            looking after you close the page. Recalls come months or years after
            you buy.
          </p>
        </section>
        <BuiltWith />
      </div>
    </div>
  );
}

// Each verdict fills the width on one line, so its size follows its length.
const SIZE = {
  recalled: "text-[clamp(3.4rem,15.6vw,11.6rem)]",
  possible: "text-[clamp(2.3rem,9.4vw,7rem)]",
  no_match: "text-[clamp(3rem,12.6vw,9.4rem)]",
};

function Verdict({
  outcome,
  asked,
}: {
  outcome: Outcome;
  asked: { name: string; code: string };
}) {
  const first = outcome.results[0];
  const hit = outcome.answer === "recalled" ? first?.matchedCode : undefined;
  const photo = first?.recall.images[0];
  // Once a number has matched, notices that are only close stay out of the way.
  const sure = outcome.answer === "recalled";
  const near = sure
    ? outcome.results.filter((r) => r.answer === "recalled")
    : outcome.results;
  const others = sure
    ? outcome.results.filter((r) => r.answer !== "recalled")
    : [];
  const colour = {
    recalled: "text-recalled",
    possible: "text-possible",
    no_match: "text-ink",
  }[outcome.answer];

  return (
    <>
      <div className="grid gap-8">
        <div className="grid gap-4">
          <p className="text-lg text-soft">
            {asked.name || "Something with no name"}
            {asked.code && (
              <span className="ml-3 font-mono text-base text-ink">
                {asked.code}
              </span>
            )}
          </p>
          <h1
            className={`verdict wide whitespace-nowrap ${SIZE[outcome.answer]} ${colour}`}
          >
            {WORD[outcome.answer]}
          </h1>
        </div>
        <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="grid gap-7">
            <p className="max-w-2xl text-xl leading-snug md:text-2xl">
              {outcome.answer === "recalled" &&
                "The number you gave is written in a recall notice."}
              {outcome.answer === "possible" &&
                "Something about it is close to a recall, but that is not enough to say it is recalled. Look at the notice below and decide."}
              {outcome.answer === "no_match" &&
                `Nothing in the US product recall list matched this on ${day(outcome.checkedAt)}. That is not the same as safe: the list holds recalls only.`}
            </p>
            {hit && asked.code && (
              <Plate typed={asked.code} printed={hit.raw} />
            )}
            {first?.alsoCheck && (
              <p className="max-w-2xl rounded-2xl border border-line bg-raise p-5">
                <strong>Check one more thing.</strong> The notice also says: “
                {first.alsoCheck}”
              </p>
            )}
            <KeepWatching name={asked.name} code={asked.code} />
          </div>
          {photo && (
            <img
              src={photo.url}
              alt={photo.caption || "Photo from the recall notice"}
              className="arrive max-h-96 w-full rounded-3xl bg-white object-contain p-5 shadow-lift max-lg:max-h-72"
            />
          )}
        </div>
      </div>

      <div className="grid gap-5">
        {near.map((r, i) => (
          <Notice key={r.recall.number} r={r} wait={i * 90} />
        ))}
        {others.length > 0 && (
          <details className="group">
            <summary className="rounded-2xl border border-line px-6 py-4 font-semibold hover:border-edge">
              {others.length === 1
                ? "1 other notice has"
                : `${others.length} other notices have`}{" "}
              a similar name
            </summary>
            <div className="mt-5 grid gap-5">
              {others.map((r) => (
                <Notice key={r.recall.number} r={r} wait={0} />
              ))}
            </div>
          </details>
        )}
        <Wrong
          asked={asked}
          answer={outcome.answer}
          notice={first?.recall.number}
        />
      </div>
    </>
  );
}

/** The number from the label above the number in the notice, letter by letter. */
function Plate({ typed, printed }: { typed: string; printed: string }) {
  const letters = (s: string) =>
    s
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .split("");
  const row = (s: string, hit: boolean) => (
    <span aria-hidden className="flex flex-wrap gap-1">
      {letters(s).map((c, i) => (
        <span
          key={i}
          style={{ "--i": i } as CSSProperties}
          className={`grid h-11 w-9 place-items-center rounded-md font-mono text-lg font-semibold sm:h-14 sm:w-12 sm:text-2xl ${
            hit ? "cell bg-recalled-solid text-white" : "border border-edge"
          }`}
        >
          {c}
        </span>
      ))}
    </span>
  );
  return (
    <div className="grid w-fit gap-x-5 gap-y-1.5 sm:grid-cols-[auto_auto] sm:items-center">
      <span className="text-soft">On your label</span>
      {row(typed, false)}
      <span className="text-soft max-sm:mt-2">In the notice</span>
      {row(printed, true)}
      <span className="sr-only">
        {typed} matches {printed}
      </span>
    </div>
  );
}

function Notice({ r, wait }: { r: Result; wait: number }) {
  const { recall } = r;
  return (
    <article
      className={`arrive ${CARD} grid gap-8 p-6 md:p-9 lg:grid-cols-[1fr_1.15fr]`}
      style={{ "--wait": `${wait}ms` } as CSSProperties}
    >
      <div className="grid content-start gap-4">
        <p className="text-soft">
          {r.answer === "recalled" ? "Matched notice" : "Possible notice"}{" "}
          {recall.number}, {recall.date}
        </p>
        <h2 className="text-2xl font-bold leading-tight tracking-tight">
          {recall.title}
        </h2>
        <p>{r.why}</p>
        {recall.images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {recall.images.slice(1, 5).map((img) => (
              <img
                key={img.url}
                src={img.url}
                alt={img.caption || "Photo from the recall notice"}
                loading="lazy"
                className="h-28 min-w-28 rounded-xl bg-white object-contain p-1"
              />
            ))}
          </div>
        )}
        <a
          href={recall.url}
          target="_blank"
          rel="noreferrer"
          className={`justify-self-start ${LINK}`}
        >
          Read the official notice
        </a>
      </div>
      <div className="grid content-start gap-5">
        {recall.remedy && (
          <div className="grid gap-2">
            <h3 className="text-lg font-bold">What to do</h3>
            <p>{recall.remedy}</p>
            {recall.contact && (
              <p className="text-sm text-soft">
                <span className="font-semibold text-ink">Contact: </span>
                {recall.contact}
              </p>
            )}
          </div>
        )}
        <details
          open={r.answer === "recalled"}
          className="border-t border-line pt-4"
        >
          <summary className="font-bold">What the notice says</summary>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-soft">
            {marked(recall.description, r.matchedCode)}
          </p>
        </details>
      </div>
    </article>
  );
}

/** The notice text with the matched code marked where it is written. */
function marked(text: string, hit: Result["matchedCode"]): ReactNode {
  const short = (s: string) => (s.length > 900 ? s.slice(0, 900) + "…" : s);
  // A barcode listed beside the notice has no place in its text to mark.
  if (!hit || hit.end <= hit.start) return short(text);
  const from = Math.max(0, hit.start - 400);
  return (
    <>
      {from > 0 && "…"}
      {text.slice(from, hit.start)}
      <mark className="rounded bg-[#ffd84d] px-1.5 py-0.5 font-mono font-semibold text-[#171411]">
        {text.slice(hit.start, hit.end)}
      </mark>
      {short(text.slice(hit.end))}
    </>
  );
}
