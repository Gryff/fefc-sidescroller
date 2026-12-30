import type { GameOutcome, GamePhase } from "./types";

export function isGameOver(phase: GamePhase): phase is GameOutcome {
  return phase === "won" || phase === "lost";
}

// A win takes priority: projectile damage is applied before contact damage, so
// when both die on one tick the winning shot landed first.
export function resolveOutcome(result: {
  playerDied: boolean;
  bossDied: boolean;
}): GameOutcome | null {
  if (result.bossDied) return "won";
  if (result.playerDied) return "lost";
  return null;
}
