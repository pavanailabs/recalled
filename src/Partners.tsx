import { usePartners, type Partner } from "./features";
import { LINK } from "./lib";

const NAME: Record<Partner, string> = {
  convex: "Convex",
  sentry: "Sentry",
  photon: "Photon",
  assemblyai: "AssemblyAI",
  firecrawl: "Firecrawl",
};
// Official files, only with their empty margin removed. Height is set for each
// so that the names look the same size side by side.
const HEIGHT: Record<Partner, string> = {
  convex: "h-[1.45rem]",
  sentry: "h-[1.75rem]",
  photon: "h-[1.6rem]",
  assemblyai: "h-[1.55rem]",
  firecrawl: "h-[1.85rem]",
};

export function Logo({ of }: { of: Partner }) {
  return (
    <span className="flex h-9 items-center">
      <img
        src={`/logos/${of}-dark.svg`}
        alt={NAME[of]}
        className={`on-dark w-auto ${HEIGHT[of]}`}
      />
      <img
        src={`/logos/${of}-light.svg`}
        alt={NAME[of]}
        className={`on-light w-auto ${HEIGHT[of]}`}
      />
    </span>
  );
}

const JOB: Record<Partner, string> = {
  convex: "Holds every notice and matches each new one against every list.",
  sentry: "Raises an alarm if the daily update fails or never runs.",
  photon: "Brings the alert to your phone.",
  assemblyai: "Writes down the model number you say.",
  firecrawl: "Reads a shop’s page, so all of it is checked at once.",
};

export function BuiltWith() {
  const on = usePartners();
  return (
    <section
      aria-labelledby="built"
      className="grid gap-8 border-t border-line pt-14"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id="built" className="wide text-3xl md:text-4xl">
          Built with
        </h2>
        <a href="#/how" className={LINK}>
          What each one does here
        </a>
      </div>
      <ul className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-5">
        {(Object.keys(JOB) as Partner[])
          .filter((p) => on[p])
          .map((p) => (
            <li key={p} className="grid content-start gap-2.5">
              <Logo of={p} />
              <p className="text-soft">{JOB[p]}</p>
            </li>
          ))}
      </ul>
    </section>
  );
}
