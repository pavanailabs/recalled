import { describe, expect, test } from "vitest";
import { fromSpeech } from "../shared/spoken";

describe("fromSpeech", () => {
  test.each([
    ["DeWalt saw blade, model number D W A one one zero six zero.", "DeWalt saw blade", "DWA11060"],
    ["DeWalt saw blade, model number DWA11060.", "DeWalt saw blade", "DWA11060"],
    ["DeWalt saw blade, D-W-A 11060.", "DeWalt saw blade", "DWA11060"],
    ["Anker power bank A 1263", "Anker power bank", "A1263"],
    ["Anker power bank. Model A twelve sixty-three.", "Anker power bank", "A1263"],
    ["Anker power bank, A twelve sixty three", "Anker power bank", "A1263"],
    ["This is a Fitbit Ionic, the model number is FB503", "Fitbit Ionic", "FB503"],
    ["Fitbit Ionic, F B five oh three", "Fitbit Ionic", "FB503"],
    ["Okay, bamboo cutting board, X K dash four four one zero", "bamboo cutting board", "XK-4410"],
    ["crib, item number double eight four two", "crib", "8842"],
    ["Graco stroller", "Graco stroller", ""],
    ["HP laptop battery.", "HP laptop battery", ""],
    ["", "", ""],
  ])("%s", (said, name, code) => {
    expect(fromSpeech(said)).toEqual({ name, code });
  });

  test("the code may come first", () => {
    expect(fromSpeech("Model number FB503, Fitbit Ionic watch")).toEqual({
      name: "Fitbit Ionic watch",
      code: "FB503",
    });
  });

  test("a product name with a number in the middle keeps it", () => {
    expect(fromSpeech("Little Tikes 2 in 1 snug swing")).toEqual({
      name: "Little Tikes 2 in 1 snug swing",
      code: "",
    });
  });
});
