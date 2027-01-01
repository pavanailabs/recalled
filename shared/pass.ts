// A link that goes with a thing when it changes hands. It carries what is
// printed on the thing and nothing about who had it, and never a list's key.

export function passHash(name: string, code?: string | null): string {
  const q = new URLSearchParams({ name });
  if (code) q.set("code", code);
  return `#/got?${q.toString()}`;
}

/** What such a link says, or null for any other address. */
export function readPass(hash: string): { name: string; code: string } | null {
  const query = hash.match(/^#?\/?got\?(.*)$/)?.[1];
  if (query === undefined) return null;
  const q = new URLSearchParams(query);
  const name = (q.get("name") ?? "").trim().slice(0, 200);
  const code = (q.get("code") ?? "").trim().slice(0, 60);
  return name || code ? { name, code } : null;
}
