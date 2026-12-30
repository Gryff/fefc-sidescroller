import { describe, expect, it } from "vitest";
import type { GameEvent } from "../game-events";
import { resolveOutcome } from "../game-phase";

describe("resolveOutcome", () => {
  it.each([
    [false, false, null],
    [true, false, "lost"],
    [false, true, "won"],
    [true, true, "won"],
  ])("playerDied=%s, bossDied=%s → %s", (playerDied, bossDied, expected) => {
    const events: GameEvent[] = [
      { type: "hit", target: "player", died: playerDied },
      { type: "hit", target: "boss", died: bossDied },
    ];
    expect(resolveOutcome(events)).toBe(expected);
  });

  it("ignores a walker's death and a tick without events", () => {
    expect(
      resolveOutcome([{ type: "hit", target: "walker", died: true }]),
    ).toBeNull();
    expect(resolveOutcome([])).toBeNull();
  });
});
