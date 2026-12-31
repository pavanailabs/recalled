import { describe, expect, test } from "vitest";
import {
  alsoCheck,
  brandOf,
  decide,
  extractCodes,
  keyWords,
  normalizeCode,
  singular,
} from "../shared/codes";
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

// Sentences copied from notices that the hand-check of 29 December 2026 found
// the first rules got wrong. The notice number is in each test's name.
describe("extractCodes, mistakes found by reading notices", () => {
  const found = (text: string) =>
    extractCodes(text).map((c) => `${c.kind}:${c.raw}`);

  test("the start and end of a code are parts, not codes (17017)", () => {
    expect(
      found(
        "Model numbers starting with 3RC and ending in 3010S, 3020S, 3434, 5020 and 9010S are included in the recall.",
      ),
    ).toEqual(["part:3RC", "part:3010S", "part:3020S", "part:3434", "part:5020", "part:9010S"]);
  });

  test("a range of years in a table is not a code (26339)", () => {
    expect(
      found("Model No. Brush Description Distribution Dates 530-0024 19-Inch Grill Brush 2015-2026"),
    ).toEqual(["model:530-0024"]);
  });

  test("a battery's rating is not a code (12219)", () => {
    expect(
      found(`The battery pack's model number "EN-EL15" and "7.0V 1900mAh 14Wh" are printed on the back.`),
    ).toEqual(["model:EN-EL15"]);
  });

  test("a height range is not a code (26487)", () => {
    expect(
      found("The SIMBA models are designed for children between 110 and 160 cm tall."),
    ).toEqual([]);
  });

  test("a product name with a digit is not a code (13745, 09231)", () => {
    expect(found("the Black Edition, Ultegra and Ultegra Di2 bicycles. Model")).toEqual([]);
    expect(found(`have a model number of 797300. A red "Step2" logo plate`)).toEqual([
      "model:797300",
    ]);
  });

  test("a phone number is not a code (88023)", () => {
    expect(
      found("(Schaper Model No. 61106) models sold. Call its toll-free number, 800-257-7728"),
    ).toEqual(["model:61106"]);
  });

  test("a range of vehicle numbers is a serial, not a model (09713)", () => {
    expect(
      found("snowmobiles within the Vin number range of 103896 through 118441."),
    ).toEqual(["serial:103896", "serial:118441"]);
  });

  test("a production date after the model is a date, not a model code (02069)", () => {
    expect(
      found("have the model number (#26224) and production date (09-01 or older) located"),
    ).toEqual(["model:26224", "batch:09-01"]);
  });

  test("a size after the code is not a code (13173)", () => {
    expect(found("printed with SKU number 417662, size 6-18M, fiber content")).toEqual([
      "model:417662",
    ]);
  });
});

describe("decide with parts of codes", () => {
  const cooker = {
    nameText: "Sherwood Marketing Recalls 3 Squares Rice and Slow Cookers",
    codes: extractCodes(
      "Model numbers starting with 3RC and ending in 3010S, 3020S, 3434, 5020 and 9010S are included in the recall.",
    ),
  };

  test("a code that fits the stated start is possible, never recalled", () => {
    const d = decide({ name: "3 Squares rice cooker", code: "3RC-9010S" }, cooker);
    expect(d.answer).toBe("possible");
    expect(d.why).toContain("start or end with");
  });

  test("typing only the part is not recalled either", () => {
    expect(decide({ name: "rice cooker", code: "9010S" }, cooker).answer).not.toBe("recalled");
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

// "1000" is a model of off-highway vehicle from Honda and from Polaris.
describe("a short code and the maker", () => {
  const text = "This recall involves model year 2016 through 2021 Pioneer 1000 vehicles. Model 1000 is printed on the frame.";
  const honda = {
    nameText: "Recreational Off-Highway Vehicles Recalled by American Honda Due to Crash Hazard American Honda Motor",
    brandText: brandOf(
      "Recreational Off-Highway Vehicles Recalled by American Honda Due to Crash Hazard",
      ["American Honda Motor"],
    ),
    codes: extractCodes(text),
  };

  test("the company comes from the title, whichever way it is written", () => {
    expect(brandOf("Polaris Recalls Ranger Vehicles Due to Fire Hazard", [])).toBe("Polaris");
    expect(brandOf("Vacuum Cleaners Recalled by Sears", [])).toBe("Sears");
    expect(brandOf("CPSC, Kawasaki Announce Recall of ATVs", [])).toBe("CPSC, Kawasaki");
    expect(brandOf("Recall of Baby Walkers", [])).toBe("");
  });

  test("with the maker named, the short code is recalled", () => {
    const d = decide({ name: "Honda Pioneer off-highway vehicle", code: "1000" }, honda);
    expect(d.answer).toBe("recalled");
  });

  test("with no maker named, the short code is only possible", () => {
    const d = decide({ name: "recreational off-highway vehicle", code: "1000" }, honda);
    expect(d.answer).toBe("possible");
    expect(d.why).toContain("Add the brand name");
  });

  test("another maker's name does not make it recalled", () => {
    const d = decide({ name: "Polaris Ranger off-highway vehicle", code: "1000" }, honda);
    expect(d.answer).toBe("possible");
  });
});

describe("keyWords", () => {
  test("keeps brand and thing, drops filler", () => {
    expect(keyWords("Pottery Barn Kids Recalls Penny Convertible Cribs")).toEqual([
      "pottery",
      "barn",
      "penny",
      "convertible",
      "crib",
    ]);
  });
});

describe("the same thing said another way", () => {
  const model = (raw: string) => ({
    raw,
    norm: raw,
    kind: "model" as const,
    start: 0,
    end: raw.length,
    weak: true,
  });

  test("one bike matches a notice about bikes, so a short code counts", () => {
    const d = decide(
      { name: "Peloton bike", code: "PL01" },
      {
        nameText: "Peloton Recalls Two Million Exercise Bikes",
        brandText: "Peloton",
        codes: [model("PL01")],
      },
    );
    expect(d.answer).toBe("recalled");
  });

  test("a two-letter maker counts as a word", () => {
    const d = decide(
      { name: "HP laptop battery" },
      {
        nameText: "HP Recalls Batteries for Notebook Computers",
        brandText: "HP",
        codes: [],
      },
    );
    expect(d.answer).toBe("possible");
    expect(d.sharedBrand).toEqual(["hp"]);
  });

  test("other two-letter words still count for nothing", () => {
    expect(keyWords("Box of 12 in Ga")).toEqual(["box"]);
  });

  test.each([
    ["batteries", "battery"],
    ["bikes", "bike"],
    ["switches", "switch"],
    ["mattresses", "mattress"],
    ["glass", "glass"],
  ])("%s is %s", (many, one) => {
    expect(singular(many)).toBe(one);
  });
});

describe("alsoCheck", () => {
  test("quotes the sentence that limits a notice to some serial numbers", () => {
    expect(
      alsoCheck(
        "This recall involves power banks with model number A1263. Only model number A1263 power banks with qualifying serial numbers are included in the recall. Do not throw them away.",
      ),
    ).toBe(
      "Only model number A1263 power banks with qualifying serial numbers are included in the recall.",
    );
  });

  test("quotes a range of dates of manufacture", () => {
    expect(alsoCheck("The saws are yellow. They were manufactured between May 15 and August 20, 2012.")).toBe(
      "They were manufactured between May 15 and August 20, 2012.",
    );
  });

  test("what a thing is made from is not a limit", () => {
    expect(alsoCheck("The shirts are made from 80 percent cotton. They are green.")).toBeUndefined();
  });

  test("a long table is cut to the part that sets the limit", () => {
    const long = `${"Model AB 100 blue ".repeat(20)}serial numbers between 100 and 900 ${"XY 200 red ".repeat(40)}end.`;
    const out = alsoCheck(long)!;
    expect(out.length).toBeLessThan(270);
    expect(out).toContain("serial numbers between 100 and 900");
  });
});
