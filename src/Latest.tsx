import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

const when = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
  });

/** The newest notices, live: one that arrives while the page is open slides in. */
export function Latest() {
  const latest = useQuery(api.recalls.latest);
  if (!latest || latest.length === 0) return null;
  return (
    <section aria-labelledby="latest" className="grid gap-6">
      <h2 id="latest" className="wide text-3xl md:text-4xl">
        Just recalled
      </h2>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 md:-mx-8 md:scroll-px-8 md:px-8">
        {latest.map((r) => (
          <li key={r.number} className="w-64 shrink-0 snap-start md:w-72">
            <a
              href={r.url}
              target="_blank"
              rel="noreferrer"
              className="group grid gap-3"
            >
              <img
                src={r.image.url}
                alt={r.image.caption || "Photo from the recall notice"}
                loading="lazy"
                className="aspect-square w-full rounded-3xl bg-white object-contain p-4 transition group-hover:opacity-85"
              />
              <span className="text-soft">{when(r.date)}</span>
              <span className="line-clamp-4 font-semibold leading-snug underline-offset-4 group-hover:underline">
                {r.title}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
