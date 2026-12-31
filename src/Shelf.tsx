import { useMutation, useQuery } from "convex/react";
import { useRef, useState, type FormEvent } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Assist } from "./Assist";
import { useFeatures } from "./features";
import {
  BADGE,
  BUTTON,
  day,
  deviceId,
  FIELD,
  LINK,
  listKey,
  problem,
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
  if (!list) {
    return (
      <p className="text-lg">
        This browser will not store anything, so a shelf check cannot be kept
        here. Allow site data for this page and reload.
      </p>
    );
  }
  return id ? (
    <OneShelf list={list} shelfId={id as Id<"shelves">} />
  ) : (
    <Shelves list={list} />
  );
}

function Counts({
  s,
}: {
  s: { recalled: number; possible: number; noMatch: number };
}) {
  return (
    <span className="flex flex-wrap gap-1.5 text-sm font-semibold">
      <span className={`rounded-full px-2.5 py-0.5 ${BADGE.recalled}`}>
        {s.recalled} recalled
      </span>
      <span className={`rounded-full px-2.5 py-0.5 ${BADGE.possible}`}>
        {s.possible} possible
      </span>
      <span className={`rounded-full px-2.5 py-0.5 ${BADGE.no_match}`}>
        {s.noMatch} no match
      </span>
    </span>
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
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        Check a shelf
      </h1>
      <p className="mt-3 max-w-xl text-lg text-stone-700">
        For a resale shop taking in stock, or a daycare going room by room.
        Check each thing, then finish to get a dated record of what was checked
        and what the recall list said.
      </p>
      <p className="mt-3 max-w-xl text-stone-700">
        In the US it is{" "}
        <a href={RESALE_LAW} target="_blank" rel="noreferrer" className={LINK}>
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

      <form
        onSubmit={(e) => void begin(e)}
        className="mt-8 grid gap-4 rounded-xl border border-stone-300 bg-white p-5 shadow-sm sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <label className="grid gap-1.5 text-sm font-semibold">
          A name for this check, if you want one
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Such as Monday intake, or Toddler room"
            maxLength={80}
            className={FIELD}
          />
        </label>
        <button type="submit" disabled={busy} className={BUTTON}>
          {busy ? "Starting…" : "Start a shelf check"}
        </button>
        {error && (
          <p role="alert" className="font-medium text-red-800 sm:col-span-2">
            {error}
          </p>
        )}
      </form>

      <FromPage list={list} />

      {mine && mine.length > 0 && (
        <section className="mt-12" aria-labelledby="earlier">
          <h2 id="earlier" className="text-2xl font-bold tracking-tight">
            Your shelf checks
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-3">
            {mine.map((s) => (
              <li
                key={s.id}
                className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold">{s.title}</p>
                    <p className="text-sm text-stone-600">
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
      className="mt-4 grid gap-4 rounded-xl border border-stone-300 bg-white p-5 shadow-sm sm:grid-cols-[1fr_auto] sm:items-end"
    >
      <label className="grid gap-1.5 text-sm font-semibold">
        Or check everything listed on a web page
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="A page of your shop that lists products"
          inputMode="url"
          autoComplete="off"
          className={FIELD}
        />
      </label>
      <button type="submit" disabled={busy || !url.trim()} className={BUTTON}>
        {busy ? "Starting…" : "Read the page"}
      </button>
      <p className="text-sm text-stone-600 sm:col-span-2">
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
        <p role="alert" className="font-medium text-red-800 sm:col-span-2">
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
    <p role="status" className="mt-4 max-w-xl text-stone-700">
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
        <strong>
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

  if (shelf === undefined) return <p className="text-stone-600">Loading…</p>;
  if (shelf === null) {
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">
          No shelf check at this address
        </h1>
        <p className="mt-3 max-w-xl text-lg text-stone-700">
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

  return (
    <>
      <p className="text-sm">
        <a href="#/shelf" className={LINK}>
          All shelf checks
        </a>
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        {shelf.title}
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Counts s={shelf} />
        <span className="text-sm text-stone-600">
          Started {day(shelf.startedAt)}
        </span>
      </div>

      {shelf.page && <PageState page={shelf.page} />}

      {shelf.record ? (
        <p className="mt-6 text-lg">
          This check is finished.{" "}
          <a href={`#/record/${shelf.record}`} className={LINK}>
            Open the record
          </a>
        </p>
      ) : (
        <form
          onSubmit={(e) => void add(e)}
          className="mt-6 grid gap-3 rounded-xl border border-stone-300 bg-white p-5 shadow-sm sm:grid-cols-[2fr_1fr_auto] sm:items-end"
        >
          <div className="empty:hidden sm:col-span-3">
            <Assist
              onFill={(n, c) => {
                setName(n);
                setCode(c);
              }}
            />
          </div>
          <label className="grid gap-1.5 text-sm font-semibold">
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
          <label className="grid gap-1.5 text-sm font-semibold">
            Model number
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="From the label"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className={`${FIELD} font-mono`}
            />
          </label>
          <button
            type="submit"
            disabled={busy || (!name.trim() && !code.trim())}
            className={BUTTON}
          >
            Check
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-4 font-medium text-red-800">
          {error}
        </p>
      )}

      <ol className="mt-6 grid grid-cols-1 gap-2" aria-live="polite">
        {shelf.lines.map((l) => (
          <li
            key={l.id}
            className={`rounded-xl border bg-white p-4 ${l.answer === "recalled" ? "border-red-700 border-l-8" : "border-stone-300"}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p>
                <span className="font-semibold">{l.name}</span>
                {l.code && (
                  <span className="ml-2 font-mono text-sm text-stone-600">
                    {l.code}
                  </span>
                )}
              </p>
              <span
                className={`rounded-full px-3 py-0.5 text-sm font-semibold ${BADGE[l.answer]}`}
              >
                {WORD[l.answer]}
              </span>
            </div>
            <p className="mt-1 text-sm text-stone-700">{l.why}</p>
            {l.alsoCheck && (
              <p className="mt-1 text-sm text-stone-700">
                <span className="font-semibold">Check one more thing: </span>“
                {l.alsoCheck}”
              </p>
            )}
            {l.notices[0] && (
              <p className="mt-1 text-sm">
                <a
                  href={l.notices[0].url}
                  target="_blank"
                  rel="noreferrer"
                  className={LINK}
                >
                  {l.notices[0].title}
                </a>
              </p>
            )}
            {!shelf.record && (
              <button
                type="button"
                onClick={() => void removeLine({ list, lineId: l.id })}
                className="mt-2 text-sm text-stone-600 underline underline-offset-2"
              >
                Take off
              </button>
            )}
          </li>
        ))}
      </ol>

      {!shelf.record && total > 0 && (
        <div className="mt-8 rounded-xl border border-stone-300 bg-stone-100 p-5">
          <p className="max-w-xl">
            Finishing closes this check and makes its record. After that it
            cannot be changed, which is what makes the record worth showing to
            someone.
          </p>
          <button
            type="button"
            onClick={() => void finish()}
            disabled={busy}
            className={`mt-3 ${BUTTON}`}
          >
            Finish and get the record
          </button>
        </div>
      )}
    </>
  );
}
