import { expect, test } from "vitest";
import { scrub } from "../shared/scrub";

test("ids never leave, at any depth", () => {
  const id = "00139c57-4f59-45e3-b253-640cd2688869";
  const sent = scrub({
    request: { url: `https://x.site/#/record/${id}` },
    breadcrumbs: [{ data: { from: "/#/shelf/k57abc123def", to: "/#/shelf" } }],
    exception: { values: [{ value: `list ${id} was refused` }] },
    trace_id: "0123456789abcdef0123456789abcdef",
  });
  expect(JSON.stringify(sent)).not.toMatch(/00139c57|k57abc/);
  expect(sent.request.url).toBe("https://x.site/#/record/[id]");
  expect(sent.breadcrumbs[0].data.to).toBe("/#/shelf");
  expect(sent.trace_id).toBe("0123456789abcdef0123456789abcdef");
});
