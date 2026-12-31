import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { Boundary } from "./Boundary";
import { Check } from "./Check";
import { How } from "./How";
import { day, useHash } from "./lib";
import { Record } from "./Record";
import { Shelf } from "./Shelf";

export default function App() {
  const hash = useHash();
  const [page, id = ""] = hash.split("/");
  const status = useQuery(api.recalls.status);
  const onShelf = page === "shelf" || page === "record";
  const onHow = page === "how";
  const onCheck = !onShelf && !onHow;

  const tab = (on: boolean) =>
    `whitespace-nowrap rounded-full px-2 py-1.5 text-sm font-semibold sm:px-3 ${on ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-200"}`;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 print:bg-white">
      <header className="border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <a href="#/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <span aria-hidden className="inline-block h-3 w-3 rounded-full bg-red-700" />
            Recalled
          </a>
          <nav aria-label="Pages" className="-mx-2 flex flex-wrap sm:mx-0 sm:gap-1">
            <a href="#/" aria-current={onCheck ? "page" : undefined} className={tab(onCheck)}>
              Check one thing
            </a>
            <a href="#/shelf" aria-current={onShelf ? "page" : undefined} className={tab(onShelf)}>
              Check a shelf
            </a>
            <a href="#/how" aria-current={onHow ? "page" : undefined} className={tab(onHow)}>
              How it works
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 print:max-w-none print:p-0 sm:py-14">
        {/* A new page starts clean, even after the last one broke. */}
        <Boundary key={hash}>
          {page === "shelf" ? (
            <Shelf id={id} />
          ) : page === "record" ? (
            <Record id={id} />
          ) : onHow ? (
            <How />
          ) : (
            <Check />
          )}
        </Boundary>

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
