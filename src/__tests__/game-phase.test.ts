import { describe, expect, it } from "vitest";
import { resolveOutcome } from "../game-phase";

describe("resolveOutcome", () => {
  it.each([
    [false, false, null],
    [true, false, "lost"],
    [false, true, "won"],
    [true, true, "won"],
  ])("playerDied=%s, bossDied=%s → %s", (playerDied, bossDied, expected) => {
    expect(resolveOutcome({ playerDied, bossDied })).toBe(expected);
  });
});
