import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { Boundary } from "./Boundary";
import { Check } from "./Check";
import { How } from "./How";
import { Moon, Sun } from "./icons";
import { day, useHash } from "./lib";
import { Record } from "./Record";
import { Shelf } from "./Shelf";

function Theme() {
  const [light, setLight] = useState(
    () => document.documentElement.dataset.theme === "light",
  );
  function flip() {
    const next = light ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    setLight(!light);
    try {
      localStorage.setItem("recalled-theme", next);
    } catch {
      // The choice lasts until the page closes.
    }
  }
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={light ? "Use the dark look" : "Use the light look"}
      className="grid h-10 w-10 place-items-center rounded-full text-ink hover:bg-ink/10"
    >
      {light ? <Moon /> : <Sun />}
    </button>
  );
}

export default function App() {
  const hash = useHash();
  const [page, id = ""] = hash.split("/");
  const status = useQuery(api.recalls.status);
  const onShelf = page === "shelf" || page === "record";
  const onHow = page === "how";
  const onCheck = !onShelf && !onHow;

  const tab = (on: boolean) =>
    `whitespace-nowrap rounded-full px-3 py-2 text-[0.95rem] font-semibold transition sm:px-4 ${on ? "bg-ink/14 text-ink" : "text-soft hover:text-ink"}`;

  return (
    <div className="relative isolate min-h-screen print:bg-white print:text-black">
      {!onCheck && <div className="lamps print:hidden" />}
      <header className="absolute inset-x-0 top-0 z-20 print:hidden">
        <div className="mx-auto flex max-w-[96rem] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-4 md:px-8">
          <a
            href="#/"
            className="flex items-center gap-2.5 text-xl font-bold tracking-tight"
          >
            <img src="/icon.svg" alt="" className="h-8 w-8 rounded-lg" />
            Recalled
          </a>
          <div className="contents sm:flex sm:items-center sm:gap-1">
            <nav
              aria-label="Pages"
              className="flex max-sm:order-last max-sm:-mx-2 max-sm:w-full"
            >
              <a
                href="#/"
                aria-current={onCheck ? "page" : undefined}
                className={tab(onCheck)}
              >
                Check one
              </a>
              <a
                href="#/shelf"
                aria-current={onShelf ? "page" : undefined}
                className={tab(onShelf)}
              >
                Check a shelf
              </a>
              <a
                href="#/how"
                aria-current={onHow ? "page" : undefined}
                className={tab(onHow)}
              >
                How it works
              </a>
            </nav>
            <Theme />
          </div>
        </div>
      </header>

      <main className={onCheck ? "" : "pt-28 max-sm:pt-36 print:p-0"}>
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
      </main>

      <footer className="border-t border-line text-sm text-soft print:hidden">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
          {status === undefined
            ? "Loading…"
            : status.lastCheckedAt
              ? `US consumer product recall notices from ${status.oldestNotice} to ${status.newestNotice}. List last read from the agency ${day(status.lastCheckedAt)}.`
              : "No recall list has been loaded yet."}{" "}
          Vehicles, food and medicines are not covered. Product photos come from
          the notices.
        </div>
      </footer>
    </div>
  );
}
