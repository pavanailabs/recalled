import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { Check } from "./Check";
import { day, useHash } from "./lib";
import { Record } from "./Record";
import { Shelf } from "./Shelf";

export default function App() {
  const hash = useHash();
  const [page, id = ""] = hash.split("/");
  const status = useQuery(api.recalls.status);
  const onShelf = page === "shelf" || page === "record";

  const tab = (on: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-200"}`;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 print:bg-white">
      <header className="border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <a href="#/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <span aria-hidden className="inline-block h-3 w-3 rounded-full bg-red-700" />
            Recalled
          </a>
          <nav aria-label="Pages" className="flex gap-1">
            <a href="#/" aria-current={onShelf ? undefined : "page"} className={tab(!onShelf)}>
              Check one thing
            </a>
            <a href="#/shelf" aria-current={onShelf ? "page" : undefined} className={tab(onShelf)}>
              Check a shelf
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 print:max-w-none print:p-0 sm:py-14">
        {page === "shelf" ? <Shelf id={id} /> : page === "record" ? <Record id={id} /> : <Check />}

        <footer className="mt-16 border-t border-stone-200 pt-5 text-sm text-stone-600 print:hidden">
          {status === undefined
            ? "Loading…"
            : status.lastCheckedAt
              ? `US consumer product recall notices from ${status.oldestNotice} to ${status.newestNotice}. List last read from the agency ${day(status.lastCheckedAt)}.`
              : "No recall list has been loaded yet."}{" "}
          Vehicles, food and medicines are not covered.
        </footer>
      </main>
    </div>
  );
}
