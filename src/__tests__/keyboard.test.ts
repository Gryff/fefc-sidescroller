import { describe, expect, it } from "vitest";
import { isAdvanceKey, isPauseKey } from "../input/keyboard";

const press = (code: string, key = "", fields: object = {}) => ({
  code,
  key,
  repeat: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...fields,
});
const PHASES = ["start", "paused", "won", "lost"] as const;

describe("isAdvanceKey", () => {
  describe.each(PHASES)("on %s", (phase) => {
    it.each(["Enter", "NumpadEnter"])("accepts %s, but no repeat", (code) => {
      expect(isAdvanceKey(phase, press(code))).toBe(true);
      expect(isAdvanceKey(phase, press(code, "", { repeat: true }))).toBe(false);
    });

    it.each([
      ["KeyM", "m"],
      ["KeyR", "r"],
      ["ArrowUp", "ArrowUp"],
    ])("rejects %s", (code, key) => {
      expect(isAdvanceKey(phase, press(code, key))).toBe(false);
    });
  });

  it("accepts Space only on the start screen", () => {
    const accepted = PHASES.filter((phase) => isAdvanceKey(phase, press("Space", " ")));
    expect(accepted).toEqual(["start"]);
    expect(isAdvanceKey("start", press("Space", " ", { repeat: true }))).toBe(false);
  });

  it.each([
    ["KeyP", "p"],
    ["Escape", "Escape"],
  ])("accepts %s only while paused", (code, key) => {
    const accepted = PHASES.filter((phase) => isAdvanceKey(phase, press(code, key)));
    expect(accepted).toEqual(["paused"]);
  });
});

describe("isPauseKey", () => {
  it.each([
    ["KeyP", "p"],
    ["KeyP", "P"],
    ["KeyR", "p"], // Dvorak
    ["Escape", "Escape"],
  ])("accepts %s giving %s", (code, key) => {
    expect(isPauseKey(press(code, key))).toBe(true);
  });

  it.each(["repeat", "ctrlKey", "metaKey", "altKey"])("rejects P with %s", (field) => {
    expect(isPauseKey(press("KeyP", "p", { [field]: true }))).toBe(false);
  });
});
