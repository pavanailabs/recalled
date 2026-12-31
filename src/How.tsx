import type { ReactNode } from "react";
import { BADGE, CARD, CHIP, LINK, WORD, type Answer } from "./lib";
import { usePartners, type Partner } from "./features";
import { Logo } from "./Partners";

/** How it works and what it is built with. Lists only what is switched on here. */
export function How() {
  const on = usePartners();
  return (
    <div className="mx-auto grid max-w-6xl gap-24 px-4 pb-24 pt-6 md:px-8">
      <section className="grid gap-10">
        <h1 className="wide text-[clamp(2.8rem,7.5vw,6rem)]">How it decides</h1>
        <dl className="grid gap-4 lg:grid-cols-3">
          <Meaning answer="recalled">
            Every letter and digit of the number you gave is written in a recall
            notice. Spaces, dashes and capitals do not matter. The page marks
            the place. If the number is short enough for two makers to share,
            your words also have to name the maker.
          </Meaning>
          <Meaning answer="possible">
            The name is close to a notice, or the number is close, but that
            proves nothing. You get the notice, its photos and the numbers to
            look for.
          </Meaning>
          <Meaning answer="no_match">
            Nothing in the list matched today. The list holds recalls only, so
            this never means safe.
          </Meaning>
        </dl>
        <p className="max-w-3xl text-xl leading-relaxed text-soft">
          <strong className="text-ink">
            Plain code makes that decision, never an AI model.
          </strong>{" "}
          About half of all notices print no model number, and for those the
          answer can only ever be “Possible match”.
        </p>
      </section>

      <section className="grid gap-8" aria-labelledby="parts">
        <h2 id="parts" className="wide text-3xl md:text-5xl">
          What each part does
        </h2>
        <dl className="grid">
          <Part of="convex" title="Remembers, matches, alerts">
            Holds every notice and finds its model numbers in the same
            transaction that saves it. Each new notice is matched against every
            list, and the alert shows on an open page without a reload. It also
            reads the agency’s feed each day.
          </Part>
          {on.sentry && (
            <Part of="sentry" title="Watches the daily read">
              Raises an alarm if the daily read of the recall feed fails or
              never runs. A recall list that silently stops updating would still
              look right on every page. It also times each step, and receives
              your reports of wrong answers.
            </Part>
          )}
          {on.photon && (
            <Part of="photon" title="Reaches your phone">
              Carries an alert to your phone, so you do not have to come back
              here to find out. It can also bring a product you text to the same
              check. The messages in that chat are stored.
            </Part>
          )}
          {on.assemblyai && (
            <Part of="assemblyai" title="Writes down what you say">
              Listens for the makers that are recalled most and the ones in this
              month’s notices. The recording is not kept.
            </Part>
          )}
          {on.firecrawl && (
            <Part of="firecrawl" title="Reads a whole page of stock">
              Reads the products off a shop’s web page, so all of it can be
              checked at once. A product or number the page does not print is
              thrown away.
            </Part>
          )}
        </dl>
      </section>

      <section className="grid gap-4">
        <h2 className="wide text-3xl md:text-4xl">
          Where the notices come from
        </h2>
        <p className="max-w-2xl text-lg text-soft">
          The US Consumer Product Safety Commission publishes them at{" "}
          <a
            href="https://www.saferproducts.gov/"
            target="_blank"
            rel="noreferrer"
            className={LINK}
          >
            saferproducts.gov
          </a>
          . This site is not run or endorsed by the agency.
        </p>
      </section>
    </div>
  );
}

function Meaning({
  answer,
  children,
}: {
  answer: Answer;
  children: ReactNode;
}) {
  return (
    <div
      data-answer={answer}
      className={`${CARD} relative isolate overflow-hidden p-7`}
    >
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(26rem_16rem_at_50%_0%,var(--light-a),transparent)]"
      />
      <dt>
        <span className={`${CHIP} text-base ${BADGE[answer]}`}>
          {WORD[answer]}
        </span>
      </dt>
      <dd className="mt-5 leading-relaxed">{children}</dd>
    </div>
  );
}

function Part({
  of,
  title,
  children,
}: {
  of: Partner;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-x-10 gap-y-3 border-t border-line py-8 md:grid-cols-[13rem_1fr_1.6fr]">
      <dt className="contents">
        <Logo of={of} />
        <span className="text-xl font-bold tracking-tight">{title}</span>
      </dt>
      <dd className="leading-relaxed text-soft">{children}</dd>
    </div>
  );
}
