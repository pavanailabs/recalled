import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { BADGE, day, LINK, QUIET, WORD } from "./lib";

/** The record of a finished shelf check. Anyone with the address can read it. */
export function Record({ id }: { id: string }) {
  const rec = useQuery(api.shelf.record, { record: id });

  if (rec === undefined)
    return <p className="mx-auto max-w-6xl px-4 text-soft md:px-8">Loading…</p>;
  if (rec === null) {
    return (
      <div className="mx-auto min-h-[50vh] max-w-6xl px-4 pt-6 md:px-8">
        <h1 className="wide text-4xl md:text-6xl">No record at this address</h1>
        <p className="mt-4 max-w-xl text-lg text-soft">
          Either the address is mistyped, or the shelf check it belongs to was
          never finished.
        </p>
      </div>
    );
  }
  const total = rec.recalled + rec.possible + rec.noMatch;

  return (
    // A record is paper: black on white in the dark look too.
    <article
      data-theme="light"
      className="mx-auto mb-24 max-w-4xl bg-white p-6 text-ink shadow-lift max-lg:mx-4 sm:p-14 print:m-0 print:max-w-none print:p-0 print:shadow-none"
    >
      <p className="flex items-center gap-2.5 text-lg font-bold">
        <img src="/icon.svg" alt="" className="h-7 w-7 rounded-md" />
        Record of a recall check
      </p>
      <h1 className="wide mt-7 text-3xl sm:text-5xl">{rec.title}</h1>

      <dl className="mt-8 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold">Finished</dt>
          <dd>{day(rec.closedAt)}</dd>
        </div>
        <div>
          <dt className="font-semibold">Started</dt>
          <dd>{day(rec.startedAt)}</dd>
        </div>
        <div>
          <dt className="font-semibold">Checked against</dt>
          <dd>
            US Consumer Product Safety Commission recall notices
            {rec.listNewest ? `, up to the notice of ${rec.listNewest}` : ""}
          </dd>
        </div>
        <div>
          <dt className="font-semibold">List last read from the agency</dt>
          <dd>{rec.listCheckedAt ? day(rec.listCheckedAt) : "Not recorded"}</dd>
        </div>
        {rec.page && (
          <div className="sm:col-span-2">
            <dt className="font-semibold">Read from the web page</dt>
            <dd className="break-all">{rec.page}</dd>
            {rec.unchecked > 0 && (
              <dd className="font-semibold">
                {rec.unchecked} more products on that page were not checked.
              </dd>
            )}
          </div>
        )}
        <div className="sm:col-span-2">
          <dt className="font-semibold">Record number</dt>
          <dd className="break-all font-mono">{rec.record}</dd>
        </div>
      </dl>

      <p className="mt-9 text-xl">
        {total} {total === 1 ? "thing was" : "things were"} checked:{" "}
        <strong>{rec.recalled} recalled</strong>,{" "}
        <strong>{rec.possible} possible</strong>,{" "}
        <strong>{rec.noMatch} with no match</strong>.
      </p>

      <div className="mt-6">
        {/* On a phone each row becomes a short block; on paper it is a table. */}
        <table className="block w-full border-collapse text-left text-sm sm:table sm:wrap-break-word print:table print:wrap-break-word">
          <thead className="hidden sm:table-header-group print:table-header-group">
            <tr className="border-b-2 border-ink align-bottom">
              <th className="py-2 pr-3 font-semibold">#</th>
              <th className="py-2 pr-3 font-semibold">Thing</th>
              <th className="py-2 pr-3 font-semibold">Model number given</th>
              <th className="py-2 pr-3 font-semibold">Answer</th>
              <th className="py-2 font-semibold">Why</th>
            </tr>
          </thead>
          <tbody className="block sm:table-row-group print:table-row-group">
            {rec.lines.map((l, i) => (
              <tr
                key={l.id}
                className="block border-b border-line py-3 align-top sm:table-row sm:py-0 print:table-row"
              >
                <td className="hidden py-2.5 pr-3 tabular-nums text-soft sm:table-cell print:table-cell">
                  {i + 1}
                </td>
                <td className="block pr-3 text-base font-medium sm:table-cell sm:py-2.5 sm:text-sm print:table-cell print:py-2.5">
                  {l.name}
                </td>
                <td className="block pr-3 font-mono sm:table-cell sm:py-2.5 print:table-cell print:py-2.5">
                  {l.code ?? "None given"}
                </td>
                <td className="block py-1.5 pr-3 sm:table-cell sm:py-2.5 print:table-cell">
                  <span
                    className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 font-semibold print:px-0 ${BADGE[l.answer]}`}
                  >
                    {WORD[l.answer]}
                  </span>
                </td>
                <td className="block sm:table-cell sm:py-2.5 print:table-cell print:py-2.5">
                  {l.why}
                  {l.alsoCheck && <> The notice also says: “{l.alsoCheck}”</>}
                  {l.notices[0] && (
                    <>
                      {" "}
                      <a
                        href={l.notices[0].url}
                        target="_blank"
                        rel="noreferrer"
                        className={LINK}
                      >
                        Notice No. {l.notices[0].number} of {l.notices[0].date}
                      </a>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="mt-8 rounded-2xl bg-well p-6 text-sm print:bg-transparent print:p-0">
        <h2 className="text-base font-bold">What this record does not say</h2>
        <ul className="mt-2 grid list-disc gap-1 pl-5">
          <li>
            “No match” means nothing in the list matched on that date. It does
            not mean the thing is safe.
          </li>
          <li>
            “Possible match” means a person has to compare the thing with the
            notice. This record does not say what they found.
          </li>
          <li>
            The names and model numbers are what the person checking entered
            {rec.page ? ", or what the web page prints" : ""}. Nobody verified
            them against the things themselves.
          </li>
          <li>
            It covers US consumer product recalls only: not vehicles, food,
            medicines or recalls in other countries.
          </li>
        </ul>
        <p className="mt-3">
          This record was closed when it was made and cannot be changed since.
          Anyone can read it at this address.
        </p>
      </section>

      <p className="mt-6 flex flex-wrap gap-3 print:hidden">
        <button type="button" onClick={() => window.print()} className={QUIET}>
          Print or save as PDF
        </button>
      </p>
    </article>
  );
}
