import { expect, it } from "vitest";
import { soundFor } from "../game-events";
import type { GameEvent } from "../game-events";

it.each<[GameEvent, string]>([
  [{ type: "shot" }, "shoot"],
  [{ type: "jump" }, "jump"],
  [{ type: "land" }, "land"],
  [{ type: "hit", target: "player", died: false }, "playerHurt"],
  [{ type: "hit", target: "boss", died: true }, "bossHit"],
  [{ type: "hit", target: "walker", died: false }, "enemyHit"],
  [{ type: "pickup", kind: "coin", value: 0 }, "coin"],
  [{ type: "pickup", kind: "health", value: 1 }, "health"],
  [{ type: "pickup", kind: "speed", value: 5 }, "powerUp"],
  [{ type: "pickup", kind: "damage", value: 10 }, "powerUp"],
])("%o plays %s", (event, sound) => {
  expect(soundFor(event)).toBe(sound);
});
