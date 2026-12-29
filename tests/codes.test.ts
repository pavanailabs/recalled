import { describe, expect, test } from "vitest";
import { decide, extractCodes, keyWords, normalizeCode } from "../shared/codes";
import notices from "./fixtures/notices.json";

// Real notices from the public feed, saved on 29 December 2026.
const byNumber = (n: string) => notices.find((r) => r.RecallNumber === n)!;
const facts = (n: string) => {
  const r = byNumber(n);
  return {
    nameText: [r.Title, ...r.Products.map((p) => p.Name)].join(" "),
    codes: extractCodes(r.Description),
  };
};
const raws = (n: string) => facts(n).codes.map((c) => `${c.kind}:${c.raw}`);

describe("normalizeCode", () => {
  test("ignores case, spaces and punctuation", () => {
    expect(normalizeCode("cr-04-13")).toBe("CR0413");
    expect(normalizeCode(" CR 04/13 ")).toBe("CR0413");
  });
});

describe("extractCodes on real notices", () => {
  test("finds a single model number", () => {
    expect(raws("23775")).toEqual(["model:2850473"]);
  });

  test("finds every model in a list, each once", () => {
    expect(raws("24373")).toEqual([
      "model:4843351B",
      "model:4843351A",
      "model:4843351D",
    ]);
  });

  test("keeps a date code apart from the model, and reads both date codes", () => {
    expect(raws("21115")).toEqual(["model:CR-04-13", "batch:2520", "batch:3220"]);
  });

  test("every code is a piece of the notice at its stated position", () => {
    for (const r of notices) {
      for (const c of extractCodes(r.Description)) {
        expect(r.Description.slice(c.start, c.end)).toBe(c.raw);
      }
    }
  });

  test("does not take years, prices or sizes for codes", () => {
    const text =
      "Model number AB-1200 was sold from March 14, 2021 through 2023 for $129. " +
      "The 12-inch lamp weighs 3.5 pounds and comes in 4 colors.";
    expect(extractCodes(text).map((c) => c.raw)).toEqual(["AB-1200"]);
  });
});

describe("decide", () => {
  test("a matching code is recalled, however it is typed", () => {
    for (const code of ["CR-04-13", "cr0413", "CR 04 13"]) {
      const d = decide({ name: "Nesco coffee roaster", code }, facts("21115"));
      expect(d.answer).toBe("recalled");
      expect(d.matchedCode?.raw).toBe("CR-04-13");
    }
  });

  test("a code one character off is never recalled", () => {
    const d = decide(
      { name: "Nesco coffee bean roaster", code: "CR-04-18" },
      facts("21115"),
    );
    expect(d.answer).toBe("possible");
    expect(d.why).toContain("CR-04-13");
  });

  test("a name alone is never recalled", () => {
    const d = decide(
      { name: "Pottery Barn Kids Penny convertible crib" },
      facts("23775"),
    );
    expect(d.answer).toBe("possible");
  });

  test("a date code does not count as a model code", () => {
    const d = decide({ name: "Nesco coffee roaster", code: "3220" }, facts("21115"));
    expect(d.answer).not.toBe("recalled");
  });

  test("a short code shared by an unrelated product is not recalled", () => {
    // Both notices list the code "100". One is a scooter, one a surge protector.
    const scooter = { name: "Glion electric scooter", code: "100" };
    expect(decide(scooter, facts("17700")).answer).toBe("recalled");
    expect(decide(scooter, facts("21013")).answer).not.toBe("recalled");
  });

  test("an unrelated item is no match", () => {
    const d = decide({ name: "garden hose", code: "ZZ-999" }, facts("23775"));
    expect(d.answer).toBe("no_match");
  });
});

describe("keyWords", () => {
  test("keeps brand and thing, drops filler", () => {
    expect(keyWords("Pottery Barn Kids Recalls Penny Convertible Cribs")).toEqual([
      "pottery",
      "barn",
      "penny",
      "convertible",
      "cribs",
    ]);
  });
});
