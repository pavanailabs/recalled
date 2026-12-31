import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { BADGE, day, LINK, QUIET, WORD } from "./lib";

/** The record of a finished shelf check. Anyone with the address can read it. */
export function Record({ id }: { id: string }) {
  const rec = useQuery(api.shelf.record, { record: id });

  if (rec === undefined) return <p className="text-stone-600">Loading…</p>;
  if (rec === null) {
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">No record at this address</h1>
        <p className="mt-3 max-w-xl text-lg text-stone-700">
          Either the address is mistyped, or the shelf check it belongs to was never finished.
        </p>
      </>
    );
  }
  const total = rec.recalled + rec.possible + rec.noMatch;

  return (
    <article className="rounded-xl border border-stone-300 bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none sm:p-10">
      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
        Record of a recall check
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{rec.title}</h1>

      <dl className="mt-6 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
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

      <p className="mt-6 text-lg">
        {total} {total === 1 ? "thing was" : "things were"} checked:{" "}
        <strong>{rec.recalled} recalled</strong>, <strong>{rec.possible} possible</strong>,{" "}
        <strong>{rec.noMatch} with no match</strong>.
      </p>

      <div className="mt-6">
        {/* On a phone each row becomes a short block; on paper it is a table. */}
        <table className="block w-full border-collapse text-left text-sm sm:table sm:wrap-break-word print:table print:wrap-break-word">
          <thead className="hidden sm:table-header-group print:table-header-group">
            <tr className="border-b-2 border-stone-900 align-bottom">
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
                className="block border-b border-stone-200 py-3 align-top sm:table-row sm:py-0 print:table-row"
              >
                <td className="hidden py-2.5 pr-3 tabular-nums text-stone-600 sm:table-cell print:table-cell">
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
                      <a href={l.notices[0].url} target="_blank" rel="noreferrer" className={LINK}>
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

      <section className="mt-8 rounded-md bg-stone-100 p-4 text-sm print:bg-transparent print:p-0">
        <h2 className="font-semibold">What this record does not say</h2>
        <ul className="mt-2 grid list-disc gap-1 pl-5">
          <li>
            “No match” means nothing in the list matched on that date. It does not mean the thing is
            safe.
          </li>
          <li>
            “Possible match” means a person has to compare the thing with the notice. This record
            does not say what they found.
          </li>
          <li>
            The names and model numbers are what the person checking entered{rec.page ? ", or what the web page prints" : ""}. Nobody
            verified them against the things themselves.
          </li>
          <li>
            It covers US consumer product recalls only: not vehicles, food, medicines or recalls in
            other countries.
          </li>
        </ul>
        <p className="mt-3">
          This record was closed when it was made and cannot be changed since. Anyone can read it at
          this address.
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
