import type { GameEvent } from "./game-events";
import type { GameOutcome, GamePhase } from "./types";

export function isGameOver(phase: GamePhase): phase is GameOutcome {
  return phase === "won" || phase === "lost";
}

// Whether the level moves and its timers count.
export function isRunning(phase: GamePhase): boolean {
  return phase === "playing" || isGameOver(phase);
}

// A win takes priority: projectile damage is applied before contact damage, so
// when both die on one tick the winning shot landed first.
export function resolveOutcome(events: GameEvent[]): GameOutcome | null {
  const died = (target: "boss" | "player") =>
    events.some((e) => e.type === "hit" && e.target === target && e.died);
  if (died("boss")) return "won";
  if (died("player")) return "lost";
  return null;
}
