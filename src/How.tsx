import type { ReactNode } from "react";
import { useFeatures } from "./features";
import { LINK } from "./lib";

/** How it works and what it is built with. Lists only what is switched on here. */
export function How() {
  const { voice, site, telegramBot, sentryDsn } = useFeatures();
  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">How it works</h1>

      <h2 className="mt-8 text-2xl font-bold tracking-tight">How it decides</h2>
      <dl className="mt-4 grid max-w-xl gap-4">
        <Row term="Recalled">
          Every letter and digit of the number you gave is written in a recall notice. Spaces, dashes
          and capitals do not matter. The page marks the place. If the number is short enough for two makers to share, your words also
          have to name the maker.
        </Row>
        <Row term="Possible match">
          The name is close to a notice, or the number is close, but that proves nothing. You get
          the notice, its photos and the numbers to look for.
        </Row>
        <Row term="No match">
          Nothing in the list matched today. The list holds recalls only, so this never means safe.
        </Row>
      </dl>
      <p className="mt-4 max-w-xl text-stone-700">
        Plain code makes that decision, never an AI model. About half of all notices print no model
        number, and for those the answer can only ever be “Possible match”.
      </p>

      <h2 className="mt-10 text-2xl font-bold tracking-tight">What it is built with</h2>
      <dl className="mt-4 grid max-w-xl gap-4">
        <Row term="Convex">
          Holds every notice and finds its model numbers in the same transaction that saves it.
          Each new notice is matched against every list, and the alert shows on an open page without
          a reload. It also reads the agency’s feed each day.
        </Row>
        {sentryDsn && (
          <Row term="Sentry">
            Raises an alarm if the daily read of the recall feed fails or never runs. A recall list
            that silently stops updating would still look right on every page. It also times each
            step, and receives your reports of wrong answers.
          </Row>
        )}
        {telegramBot && (
          <Row term="Photon">
            Carries an alert to your phone, so you do not have to come back here to find out. It can
            also bring a product you text to the same check. The messages in that chat are stored.
          </Row>
        )}
        {voice && (
          <Row term="AssemblyAI">
            Writes down what you say, listening for the makers that are recalled most and the ones
            in this month’s notices. The recording is not kept.
          </Row>
        )}
        {site && (
          <Row term="Firecrawl">
            Reads the products off a shop’s web page, so a whole page of stock can be checked at
            once. A product or number the page does not print is thrown away.
          </Row>
        )}
      </dl>

      <h2 className="mt-10 text-2xl font-bold tracking-tight">Where the notices come from</h2>
      <p className="mt-3 max-w-xl text-stone-700">
        The US Consumer Product Safety Commission publishes them at{" "}
        <a href="https://www.saferproducts.gov/" target="_blank" rel="noreferrer" className={LINK}>
          saferproducts.gov
        </a>
        . This site is not run or endorsed by the agency.
      </p>
    </>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-semibold">{term}</dt>
      <dd className="mt-0.5 text-stone-700">{children}</dd>
    </div>
  );
}
