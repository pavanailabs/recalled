import { describe, expect, test } from "vitest";
import { passHash, readPass } from "../shared/pass";
import { scrub } from "../shared/scrub";

describe("a link that goes with a thing", () => {
  test("gives back the name and number it was made from", () => {
    const hash = passHash("Bob & Co stroller, 3/4 size #2", "AB-1/2+C");
    expect(readPass(hash)).toEqual({ name: "Bob & Co stroller, 3/4 size #2", code: "AB-1/2+C" });
    // The page is chosen from the part before the first slash.
    expect(hash.slice(2)).not.toContain("/");
  });

  test("works for a thing with no number", () => {
    expect(readPass(passHash("kids helmet", null))).toEqual({ name: "kids helmet", code: "" });
  });

  test("any other address, or an empty link, is not one", () => {
    for (const hash of ["", "#/", "#/shelf", "#/record/abc", "#/got", "#/got?", "#/got?name=+"]) {
      expect(readPass(hash)).toBeNull();
    }
  });

  test("a made-up link cannot put more in a box than the box takes", () => {
    const out = readPass(passHash("n".repeat(900), "9".repeat(900)))!;
    expect(out.name).toHaveLength(200);
    expect(out.code).toHaveLength(60);
  });

  test("the product is taken out of anything sent to the error monitor", () => {
    const url = `https://example.com/${passHash("Anker power bank", "A1263")}`;
    expect(scrub({ request: { url } }).request.url).toBe("https://example.com/#/got?[item]");
  });
});
