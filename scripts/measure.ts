// Measures the matching rules against the full public product-recall feed.
//
//   node scripts/measure.ts            use the saved copy, or download it
//   node scripts/measure.ts --fresh    download again
//   node scripts/measure.ts --sample 40   also print 40 notices to check by hand
//
// The feed copy is kept in .cache/, which is not committed.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  brandOf,
  decide,
  extractCodes,
  type FoundCode,
} from "../shared/codes.ts";

const FEED = "https://www.saferproducts.gov/RestWebServices/Recall?format=json";
const CACHE = new URL("../.cache/cpsc-all.json", import.meta.url);

type Recall = {
  RecallNumber: string;
  RecallDate: string;
  Title: string;
  Description: string;
  Products: Array<{ Name: string }>;
  Manufacturers: Array<{ Name: string }>;
  Importers?: Array<{ Name: string }>;
};

async function load(fresh: boolean): Promise<Recall[]> {
  if (!fresh && existsSync(CACHE)) {
    return JSON.parse(readFileSync(CACHE, "utf8"));
  }
  const res = await fetch(FEED, { headers: { "User-Agent": "recall-check" } });
  if (!res.ok) throw new Error(`Feed answered ${res.status}`);
  const text = await res.text();
  mkdirSync(new URL("../.cache/", import.meta.url), { recursive: true });
  writeFileSync(CACHE, text);
  return JSON.parse(text);
}

// A fixed pseudo-random order, so every run tests the same items.
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// The same makers convex/feeds.ts keeps: manufacturers and importers.
function makers(r: Recall): string[] {
  return [...(r.Manufacturers ?? []), ...(r.Importers ?? [])]
    .map((m) => (m.Name ?? "").trim())
    .filter(Boolean);
}

function nameText(r: Recall): string {
  return [
    r.Title ?? "",
    ...(r.Products ?? []).map((p) => p.Name ?? ""),
    ...makers(r),
  ].join(" ");
}

/** How a person might type a code: other case, other punctuation. */
function retype(raw: string, n: number): string {
  const forms = [
    raw.toLowerCase(),
    raw.replace(/[-/. #]/g, ""),
    raw.replace(/[-/.]/g, " ").toLowerCase(),
    " " + raw + " ",
  ];
  return forms[n % forms.length];
}

/** Changes one character so the code is a near miss. */
function nearMiss(norm: string, rand: () => number): string {
  const i = Math.floor(rand() * norm.length);
  const ch = norm[i];
  const pool = /\d/.test(ch) ? "0123456789" : "ABCDEFGHJKLMNPRSTUVWXYZ";
  let swap = ch;
  while (swap === ch) swap = pool[Math.floor(rand() * pool.length)];
  return norm.slice(0, i) + swap + norm.slice(i + 1);
}

const args = process.argv.slice(2);
const recalls = await load(args.includes("--fresh"));
const sampleAt = args.indexOf("--sample");
const sampleSize = sampleAt === -1 ? 0 : Number(args[sampleAt + 1] ?? 40);

// 1. What the notices give us.
const facts = recalls.map((r) => ({
  r,
  nameText: nameText(r),
  brandText: brandOf(r.Title ?? "", makers(r)),
  codes: extractCodes(r.Description ?? ""),
}));
const modelOf = (codes: FoundCode[]) => codes.filter((c) => c.kind === "model");
const withModel = facts.filter((f) => modelOf(f.codes).length > 0);
const allModelCodes = facts.flatMap((f) => modelOf(f.codes));

// Which recalls list each code. One code can sit in several notices.
const byCode = new Map<string, Set<number>>();
facts.forEach((f, i) => {
  for (const c of f.codes) {
    if (c.kind !== "model" && c.kind !== "upc") continue;
    if (!byCode.has(c.norm)) byCode.set(c.norm, new Set());
    byCode.get(c.norm)!.add(i);
  }
});
const shared = [...byCode.values()].filter((s) => s.size > 1).length;

console.log("Feed");
console.log(`  notices: ${recalls.length}`);
console.log(
  `  notices with at least one model code: ${withModel.length} (${pct(withModel.length, recalls.length)})`,
);
console.log(`  model codes found: ${allModelCodes.length}`);
console.log(
  `  of those, short or digits-only (need a matching word too): ${allModelCodes.filter((c) => c.weak).length}`,
);
console.log(`  distinct codes: ${byCode.size}, listed in more than one notice: ${shared}`);

// 2. Every code must be a piece of its own notice.
let offsetErrors = 0;
for (const f of facts) {
  for (const c of f.codes) {
    if ((f.r.Description ?? "").slice(c.start, c.end) !== c.raw) offsetErrors++;
  }
}
console.log(`  codes not found word for word at their position: ${offsetErrors}`);

// 3. Items that should come back "recalled": a real notice, its product name,
//    and one of its codes retyped the way a person might.
const rand = seeded(20261229);
const pool = withModel.slice().sort(() => rand() - 0.5).slice(0, 1000);
//    Twice: once named the way the notice names the product ("Snowmobiles"),
//    once with the maker in front, as a person reading a label would say it.
const plainName = (r: Recall) => r.Products?.[0]?.Name || r.Title;
const makerName = (f: { r: Recall; brandText: string }) =>
  `${f.brandText} ${plainName(f.r)}`;
let shouldHit = 0;
let didHit = 0;
let didHitNamed = 0;
let wrongWay = 0;
const missed: string[] = [];
pool.forEach((f, n) => {
  const codes = modelOf(f.codes);
  const code = codes[Math.floor(rand() * codes.length)];
  const typed = retype(code.raw, n);
  shouldHit++;
  const d = decide({ name: plainName(f.r), code: typed }, f);
  if (d.answer === "recalled") didHit++;
  else if (d.answer === "no_match") wrongWay++;
  const named = decide({ name: makerName(f), code: typed }, f);
  if (named.answer === "recalled") didHitNamed++;
  else if (missed.length < 5) missed.push(`${makerName(f)} / ${typed} -> ${named.answer}`);
});

// 4. Look-alikes that must NOT come back "recalled": the same product name
//    with a code one character off, which no notice lists.
let lookAlikes = 0;
let falseAlarms = 0;
let lookAlikePossible = 0;
const alarms: string[] = [];
for (const f of pool) {
  const codes = modelOf(f.codes).filter((c) => c.norm.length >= 4);
  if (!codes.length) continue;
  const code = codes[Math.floor(rand() * codes.length)];
  let fake = nearMiss(code.norm, rand);
  let tries = 0;
  while (byCode.has(fake) && tries++ < 20) fake = nearMiss(code.norm, rand);
  if (byCode.has(fake)) continue;
  lookAlikes++;
  const item = { name: f.r.Products?.[0]?.Name || f.r.Title, code: fake };
  const d = decide(item, f);
  if (d.answer === "recalled") {
    falseAlarms++;
    if (alarms.length < 5) alarms.push(`${item.name} / ${fake}`);
  }
  if (d.answer === "possible") lookAlikePossible++;
}

// 5. A real code checked against every OTHER notice: how often would an
//    unrelated notice also say "recalled"?
let crossChecks = 0;
let crossAlarms = 0;
const crossShown: string[] = [];
for (const f of pool.slice(0, 300)) {
  const codes = modelOf(f.codes);
  const code = codes[0];
  const item = { name: makerName(f), code: code.raw };
  const others = byCode.get(code.norm) ?? new Set<number>();
  for (const i of others) {
    if (facts[i] === f) continue;
    crossChecks++;
    if (decide(item, facts[i]).answer === "recalled") {
      crossAlarms++;
      if (crossShown.length < 6) {
        crossShown.push(`${code.raw}: "${f.r.Title.slice(0, 60)}" vs "${facts[i].r.Title.slice(0, 60)}"`);
      }
    }
  }
}

console.log("\nTest set (fixed order, 1,000 notices that list a model code)");
console.log(
  `  real item, maker named, code retyped: ${didHitNamed} of ${shouldHit} came back "recalled"`,
);
console.log(
  `  same items with no maker named: ${didHit} "recalled", ${shouldHit - didHit - wrongWay} "possible", ${wrongWay} "no match"`,
);
for (const m of missed) console.log(`    missed: ${m}`);
console.log(
  `  look-alike, code one character off: ${falseAlarms} of ${lookAlikes} came back "recalled" (should be 0); ${lookAlikePossible} came back "possible"`,
);
for (const a of alarms) console.log(`    false alarm: ${a}`);
console.log(
  `  real code, maker named, against other notices that list the same code: ${crossAlarms} of ${crossChecks} also said "recalled"`,
);
for (const c of crossShown) console.log(`    both: ${c}`);

// 6. Notices to read by hand. Its own fixed order, so the sample does not
//    change when the tests above do.
//      --sample 40 --with-codes     is each code really a model code?
//      --sample 40 --without-codes  did we miss codes the notice lists?
if (sampleSize > 0) {
  const want = args.includes("--with-codes")
    ? true
    : args.includes("--without-codes")
      ? false
      : null;
  const seedAt = args.indexOf("--seed");
  const order = seeded(seedAt === -1 ? 7 : Number(args[seedAt + 1]));
  const pick = facts
    .filter((f) => want === null || modelOf(f.codes).length > 0 === want)
    .map((f) => [order(), f] as const)
    .sort((a, b) => a[0] - b[0])
    .slice(0, sampleSize)
    .map((x) => x[1]);
  console.log(`\nHand-check sample (${sampleSize} notices, fixed order)`);
  for (const f of pick) {
    const text = (f.r.Description ?? "").replace(/\s/g, " ");
    console.log(`\n#${f.r.RecallNumber} ${f.r.RecallDate?.slice(0, 10)} ${f.r.Title.slice(0, 90)}`);
    if (want === false) {
      // Show anything that looks like a code, to judge whether we missed one.
      const like = [...text.matchAll(/\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9][A-Z0-9-]{3,}\b/g)];
      if (like.length === 0) console.log("  (nothing that looks like a code)");
      for (const m of like.slice(0, 2)) {
        const at = m.index ?? 0;
        console.log(`  ...${text.slice(Math.max(0, at - 90), at)}[[${m[0]}]]${text.slice(at + m[0].length, at + m[0].length + 40)}...`);
      }
      const others = f.codes.filter((c) => c.kind !== "model");
      if (others.length) console.log(`  other kinds found: ${others.slice(0, 5).map((c) => c.kind + ":" + c.raw).join(" | ")}`);
      continue;
    }
    const models = modelOf(f.codes);
    for (const c of models.slice(0, 8)) {
      const before = text.slice(Math.max(0, c.start - 70), c.start);
      const after = text.slice(c.end, c.end + 40);
      console.log(`  ${c.weak ? "weak" : "    "} ...${before}[[${c.raw}]]${after}...`);
    }
    if (models.length > 8) console.log(`  (+${models.length - 8} more codes)`);
  }
}

function pct(a: number, b: number): string {
  return ((100 * a) / b).toFixed(1) + "%";
}
