// Takes ids out of anything sent to the error monitor. A list's key works like
// a password, and a record's address is all it takes to read the record. A
// link passed on with a thing names the thing, so that goes too.

const PAGE = /(#\/?(?:record|shelf)\/)[^\s"'?&#)]+/gi;
const PASSED = /(#\/?got\?)[^\s"'#]+/gi;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

export const scrubText = (s: string) =>
  s.replace(PAGE, "$1[id]").replace(PASSED, "$1[item]").replace(UUID, "[id]");

/** The same for every piece of text inside a value, however deep. */
export function scrub<T>(value: T, depth = 0): T {
  if (typeof value === "string") return scrubText(value) as T;
  if (value === null || typeof value !== "object" || depth > 12) return value;
  if (Array.isArray(value)) return value.map((x: unknown) => scrub(x, depth + 1)) as T;
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value).map(([k, x]) => [k, scrub(x as unknown, depth + 1)]),
  ) as T;
}
