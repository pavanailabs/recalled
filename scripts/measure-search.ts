// Measures the search on a running Convex deployment that has the feed loaded:
// if a person types only the maker and the product, is the right notice among
// the five shown? And how much of the database does one check read?
//
//   node scripts/measure-search.ts            200 notices, fixed order
//   node scripts/measure-search.ts 400
//
// Needs .cache/cpsc-all.json, which scripts/measure.ts downloads.

import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { brandOf, brandWords } from "../shared/codes.ts";

type Recall = {
  RecallNumber: string;
  Title: string;
  Products: Array<{ Name: string }>;
  Manufacturers: Array<{ Name: string }>;
  Importers?: Array<{ Name: string }>;
};
type Row = { name: string; answer: string; place: number; bytesRead: number };

const all: Recall[] = JSON.parse(
  readFileSync(new URL("../.cache/cpsc-all.json", import.meta.url), "utf8"),
);
const size = Number(process.argv[2] ?? 200);

let s = 20261231;
const rand = () => {
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  return s / 2 ** 32;
};

// What a person would type: the first word of the maker's name, then the
// product as the notice names it, cut to its first four words.
const items = all
  .filter((r) => r.Products?.[0]?.Name && r.RecallNumber)
  .map((r) => {
    const makers = [...(r.Manufacturers ?? []), ...(r.Importers ?? [])].map((m) => m.Name ?? "");
    const brand = brandWords(brandOf(r.Title ?? "", makers))[0] ?? "";
    const thing = r.Products[0].Name.split(/\s+/).slice(0, 4).join(" ");
    return { order: rand(), brand, name: `${brand} ${thing}`.trim(), want: r.RecallNumber };
  })
  .filter((x) => x.brand)
  .sort((a, b) => a.order - b.order)
  .slice(0, size)
  .map(({ name, want }) => ({ name, want }));

// Four batches at a time, so this takes seconds and does not swamp the machine.
const run = promisify(execFile);
const batches: Array<typeof items> = [];
for (let i = 0; i < items.length; i += 20) batches.push(items.slice(i, i + 20));
const answers: Row[][] = [];
let next = 0;
async function worker() {
  while (next < batches.length) {
    const n = next++;
    const { stdout } = await run("npx", [
      "convex", "run", "probe:many", JSON.stringify({ items: batches[n] }),
    ], { maxBuffer: 1e8 });
    answers[n] = JSON.parse(stdout) as Row[];
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
const rows = answers.flat();

const share = (n: number) => `${n} of ${rows.length} (${((100 * n) / rows.length).toFixed(1)}%)`;
const bytes = rows.map((r) => r.bytesRead).sort((a, b) => a - b);
console.log("Maker and product typed, no code:");
console.log(`  right notice shown first: ${share(rows.filter((r) => r.place === 1).length)}`);
console.log(`  right notice among the five shown: ${share(rows.filter((r) => r.place > 0).length)}`);
console.log(`  answered "no match": ${share(rows.filter((r) => r.answer === "no_match").length)}`);
console.log("Database read by one check:");
console.log(`  median ${kb(bytes[Math.floor(bytes.length / 2)])}, most ${kb(bytes[bytes.length - 1])}`);
for (const [i, r] of rows.entries()) {
  if (r.place === 0) console.log(`    missed: ${r.name} (No. ${items[i].want}) -> ${r.answer}`);
}

function kb(n: number): string {
  return `${Math.round(n / 1024)} KB`;
}
