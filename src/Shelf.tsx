import { useMutation, useQuery } from "convex/react";
import { useRef, useState, type FormEvent } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { useSay } from "./Assist";
import { useFeatures } from "./features";
import {
  type Answer,
  BADGE,
  BUTTON,
  CARD,
  CHIP,
  day,
  deviceId,
  ERROR,
  FIELD,
  LINK,
  listKey,
  problem,
  SMALL_LINK,
  TINT,
  WORD,
} from "./lib";

// The US Consumer Product Safety Commission's own pages, read December 31, 2026.
const RESALE =
  "https://www.cpsc.gov/Business--Manufacturing/Business-Education/ResaleThrift-Stores-Information-Center";
const RESALE_LAW = `${RESALE}/Stop-Online-Sale-of-Recalled-Products`;
const WHO_IT_COVERS = RESALE;

/** The shelf-check pages: the list of checks, or one check when `id` is given. */
export function Shelf({ id }: { id: string }) {
  const list = listKey();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 md:px-8">
      {!list ? (
        <p className="text-lg">
          This browser will not store anything, so a shelf check cannot be kept
          here. Allow site data for this page and reload.
        </p>
      ) : id ? (
        <OneShelf list={list} shelfId={id as Id<"shelves">} />
      ) : (
        <Shelves list={list} />
      )}
    </div>
  );
}

function Counts({
  s,
}: {
  s: { recalled: number; possible: number; noMatch: number };
}) {
  return (
    <span className="flex flex-wrap gap-2">
      <span className={`${CHIP} ${BADGE.recalled}`}>{s.recalled} recalled</span>
      <span className={`${CHIP} ${BADGE.possible}`}>{s.possible} possible</span>
      <span className={`${CHIP} ${BADGE.no_match}`}>{s.noMatch} no match</span>
    </span>
  );
}

/** The three totals, large enough to read from across a stock room. */
function Totals({
  s,
}: {
  s: { recalled: number; possible: number; noMatch: number };
}) {
  const one = (n: number, answer: Answer, colour: string) => (
    <div>
      <dd
        className={`wide text-[clamp(3.5rem,10vw,7.5rem)] tabular-nums ${n > 0 ? colour : "text-soft/50"}`}
      >
        {n}
      </dd>
      <dt className="mt-1 text-lg font-semibold">{WORD[answer]}</dt>
    </div>
  );
  return (
    <dl className="grid grid-cols-3 gap-4 *:flex *:flex-col">
      {one(s.recalled, "recalled", "text-recalled")}
      {one(s.possible, "possible", "text-possible")}
      {one(s.noMatch, "no_match", "text-ink")}
    </dl>
  );
}

function Shelves({ list }: { list: string }) {
  const mine = useQuery(api.shelf.mine, { list });
  const start = useMutation(api.shelf.start);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function begin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const id = await start({ list, title: title || undefined });
      window.location.hash = `#/shelf/${id}`;
    } catch (err) {
      setError(problem(err, "That did not start. Try again."));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="grid gap-6 pt-6">
        <h1 className="wide text-[clamp(2.8rem,8vw,6.6rem)]">Check a shelf</h1>
        <div className="grid gap-x-12 gap-y-4 text-lg md:grid-cols-2">
          <p className="max-w-xl">
            For a resale shop taking in stock, or a daycare going room by room.
            Check each thing, then finish to get a dated record of what was
            checked and what the recall list said.
          </p>
          <p className="max-w-xl text-soft">
            In the US it is{" "}
            <a
              href={RESALE_LAW}
              target="_blank"
              rel="noreferrer"
              className={LINK}
            >
              illegal to sell any recalled product
            </a>
            , and the agency says its laws cover{" "}
            <a
              href={WHO_IT_COVERS}
              target="_blank"
              rel="noreferrer"
              className={LINK}
            >
              thrift stores, consignment stores and charities
            </a>{" "}
            too.
          </p>
        </div>
      </div>

      <div className="mt-12 grid items-start gap-5 lg:grid-cols-2">
        <FromPage list={list} />
        <form
          onSubmit={(e) => void begin(e)}
          className={`${CARD} grid gap-5 p-6 md:p-8`}
        >
          <h2 className="text-2xl font-bold tracking-tight">
            Go through it by hand
          </h2>
          <label className="grid gap-2 font-semibold">
            A name for this check, if you want one
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Such as Monday intake, or Toddler room"
              maxLength={80}
              className={FIELD}
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className={`justify-self-start ${BUTTON}`}
          >
            {busy ? "Starting…" : "Start a shelf check"}
          </button>
          {error && (
            <p role="alert" className={ERROR}>
              {error}
            </p>
          )}
        </form>
      </div>

      {mine && mine.length > 0 && (
        <section className="mt-20" aria-labelledby="earlier">
          <h2 id="earlier" className="wide text-3xl md:text-4xl">
            Your shelf checks
          </h2>
          <ul className="mt-6 grid gap-4">
            {mine.map((s) => (
              <li key={s.id} className={`${CARD} p-6`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xl font-bold tracking-tight">
                      {s.title}
                    </p>
                    <p className="mt-1 text-soft">
                      {s.closedAt
                        ? `Finished ${day(s.closedAt)}`
                        : `Started ${day(s.startedAt)}, not finished`}
                    </p>
                  </div>
                  <Counts s={s} />
                </div>
                <p className="mt-3">
                  {s.record ? (
                    <a href={`#/record/${s.record}`} className={LINK}>
                      Open the record
                    </a>
                  ) : (
                    <a href={`#/shelf/${s.id}`} className={LINK}>
                      Carry on
                    </a>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Starts a shelf check from the products on a shop's own web page. */
function FromPage({ list }: { list: string }) {
  const { site } = useFeatures();
  const start = useMutation(api.site.start);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!site) return null;

  async function begin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const id = await start({ list, url, device: deviceId() });
      window.location.hash = `#/shelf/${id}`;
    } catch (err) {
      setError(problem(err, "That did not start. Try again."));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void begin(e)}
      className={`${CARD} grid gap-5 p-6 md:p-8`}
    >
      <h2 className="text-2xl font-bold tracking-tight">
        Check a whole web page
      </h2>
      <label className="grid gap-2 font-semibold">
        A page of your shop that lists products
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="shop.com/used"
          inputMode="url"
          autoComplete="off"
          className={FIELD}
        />
      </label>
      <button
        type="submit"
        disabled={busy || !url.trim()}
        className={`justify-self-start ${BUTTON}`}
      >
        {busy ? "Starting…" : "Read the page"}
      </button>
      <p className="text-soft">
        No shop page to hand?{" "}
        <button
          type="button"
          onClick={() => setUrl(`${window.location.origin}/sample-shop.html`)}
          className={LINK}
        >
          Use our sample shop page
        </button>
        , a made-up shop with eight things in it.
      </p>
      {error && (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      )}
    </form>
  );
}

function PageState({
  page,
}: {
  page: { url: string; state: string; dropped?: number; unchecked?: number };
}) {
  const host = new URL(page.url).hostname;
  return (
    <p role="status" className="max-w-2xl text-lg text-soft">
      {page.state === "reading" &&
        `Reading ${host}. This can take a minute or two. Each product shows here as it is checked.`}
      {page.state === "done" &&
        `Read from ${host}. Names and numbers are what the page prints; look at the label of anything that matches.`}
      {page.state === "empty" &&
        `No products were found on that page of ${host}. Try a page that lists products, or add things below.`}
      {page.state === "failed" &&
        `${host} could not be read. Add things below instead.`}
      {page.state === "done" && (page.dropped ?? 0) > 0 && (
        <> {page.dropped} left out: repeats, or not printed on the page.</>
      )}
      {(page.unchecked ?? 0) > 0 && (
        <strong className="text-ink">
          {" "}
          {page.unchecked} more on that page were not checked: one check takes
          60.
        </strong>
      )}
    </p>
  );
}

function OneShelf({ list, shelfId }: { list: string; shelfId: Id<"shelves"> }) {
  const shelf = useQuery(api.shelf.open, { list, shelfId });
  const addLine = useMutation(api.shelf.addLine);
  const removeLine = useMutation(api.shelf.removeLine);
  const close = useMutation(api.shelf.close);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const say = useSay((n, c) => {
    setName(n);
    setCode(c);
  });

  if (shelf === undefined) return <p className="text-soft">Loading…</p>;
  if (shelf === null) {
    return (
      <>
        <h1 className="wide text-4xl md:text-6xl">
          No shelf check at this address
        </h1>
        <p className="mt-4 max-w-xl text-lg text-soft">
          Either the address is mistyped, or it was started in another browser.{" "}
          <a href="#/shelf" className={LINK}>
            All shelf checks
          </a>
        </p>
      </>
    );
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() && !code.trim()) return;
    setBusy(true);
    setError("");
    try {
      await addLine({ list, shelfId, name, code: code || undefined });
      setName("");
      setCode("");
      // Hands stay on the keyboard: straight back to the first box.
      first.current?.focus();
    } catch (err) {
      setError(problem(err, "That check did not go through. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError("");
    try {
      const out = await close({ list, shelfId });
      window.location.hash = `#/record/${out.record}`;
    } catch (err) {
      setError(problem(err, "That did not finish. Try again."));
      setBusy(false);
    }
  }

  const total = shelf.recalled + shelf.possible + shelf.noMatch;
  const reading = shelf.page?.state === "reading";
  // What needs a person comes first.
  const order: Record<Answer, number> = {
    recalled: 0,
    possible: 1,
    no_match: 2,
  };
  const lines = [...shelf.lines].sort(
    (a, b) => order[a.answer] - order[b.answer],
  );

  return (
    <div className="grid gap-10">
      <div className="grid gap-6">
        <p>
          <a href="#/shelf" className={SMALL_LINK}>
            All shelf checks
          </a>
        </p>
        <div className="grid items-end gap-8 lg:grid-cols-[1fr_1.1fr]">
          <div className="grid gap-3">
            {/* A shop's address is one long word, so it gets smaller type instead of a break in the middle. */}
            <h1
              className={`wide ${/\S{16}/.test(shelf.title) ? "text-2xl md:text-3xl" : "text-3xl md:text-5xl"}`}
            >
              {shelf.title}
            </h1>
            <p className="text-soft">Started {day(shelf.startedAt)}</p>
          </div>
          <Totals s={shelf} />
        </div>
        {shelf.page && <PageState page={shelf.page} />}
        {reading && (
          <div aria-hidden className="reading h-1.5 rounded-full bg-ink/12" />
        )}
      </div>

      {shelf.record ? (
        <p className="text-xl">
          This check is finished.{" "}
          <a href={`#/record/${shelf.record}`} className={LINK}>
            Open the record
          </a>
        </p>
      ) : (
        <div className="grid gap-3">
          <form
            onSubmit={(e) => void add(e)}
            className={`${CARD} grid gap-3 p-4 sm:grid-cols-[1.6fr_1fr_auto_auto] sm:items-end sm:p-5`}
          >
            <label className="grid gap-2 font-semibold">
              What is it?
              <input
                ref={first}
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Brand and thing"
                className={FIELD}
              />
            </label>
            <label className="grid gap-2 font-semibold">
              Model number
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="From the label"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className={`${FIELD} font-mono placeholder:font-sans`}
              />
            </label>
            {say.button}
            <button
              type="submit"
              disabled={busy || (!name.trim() && !code.trim())}
              className={BUTTON}
            >
              Check
            </button>
          </form>
          {say.status}
        </div>
      )}

      {error && (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      )}

      <ol className="grid gap-3" aria-live="polite">
        {lines.map((l) => (
          <li
            key={l.id}
            className={`arrive rounded-2xl border p-5 md:px-7 ${TINT[l.answer]}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-lg font-bold tracking-tight">
                {l.name}
                {l.code && (
                  <span className="ml-3 font-mono text-sm font-normal text-soft">
                    {l.code}
                  </span>
                )}
              </p>
              <span className={`${CHIP} ${BADGE[l.answer]}`}>
                {WORD[l.answer]}
              </span>
            </div>
            <p className="mt-1.5 text-soft">{l.why}</p>
            {l.alsoCheck && (
              <p className="mt-2">
                <strong>Check one more thing.</strong> “{l.alsoCheck}”
              </p>
            )}
            <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 empty:hidden">
              {l.notices[0] && (
                <a
                  href={l.notices[0].url}
                  target="_blank"
                  rel="noreferrer"
                  className={LINK}
                >
                  {l.notices[0].title}
                </a>
              )}
              {!shelf.record && (
                <button
                  type="button"
                  onClick={() => void removeLine({ list, lineId: l.id })}
                  className={`ml-auto shrink-0 ${SMALL_LINK}`}
                >
                  Take off
                </button>
              )}
            </p>
          </li>
        ))}
      </ol>

      {!shelf.record && total > 0 && (
        <div
          className={`${CARD} flex flex-wrap items-center justify-between gap-5 p-6 md:p-8`}
        >
          <p className="max-w-xl">
            Finishing closes this check and makes its record. After that it
            cannot be changed, which is what makes the record worth showing to
            someone.
          </p>
          <button
            type="button"
            onClick={() => void finish()}
            disabled={busy || reading}
            className={BUTTON}
          >
            Finish and get the record
          </button>
        </div>
      )}
    </div>
  );
}
