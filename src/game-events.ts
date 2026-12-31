import type { SfxName } from "./audio";
import type { PickupKind } from "./components/components";

// What happened during a tick. Systems return these; the game loop derives the
// score, the outcome and the sounds from them.
export type GameEvent =
  | { type: "shot" }
  | { type: "jump" }
  | { type: "land" }
  | { type: "hit"; target: "player" | "boss" | "walker"; died: boolean }
  | { type: "pickup"; kind: PickupKind; value: number };

const HIT_SOUND = {
  player: "playerHurt",
  boss: "bossHit",
  walker: "enemyHit",
} as const;

export function soundFor(event: GameEvent): SfxName {
  switch (event.type) {
    case "shot":
      return "shoot";
    case "jump":
      return "jump";
    case "land":
      return "land";
    case "hit":
      return HIT_SOUND[event.target];
    case "pickup":
      return event.kind === "speed" || event.kind === "damage"
        ? "powerUp"
        : event.kind;
  }
}
