import type { GameAudio } from "./audio";
import type { World } from "./ecs/world";
import { enterNextLevel, pauseGame } from "./game-state";
import type { GameState } from "./types";

export interface ScreenActions {
  // What the current screen offers: start, resume, restart or
  // the next level.
  advance(): void;
  // Does nothing unless the game is being played.
  pause(): void;
}

// Phase changes made by the player, with the sound that goes with them. Input
// handlers call these for every key, tap and button.
export function createScreenActions(
  state: GameState,
  audio: GameAudio,
  buildLevel: (level: number) => Promise<World>,
): ScreenActions {
  function pause(): void {
    if (state.phase !== "playing") return;
    pauseGame(state);
    audio.suspend();
  }

  async function leaveEndScreen(): Promise<void> {
    await enterNextLevel(state, buildLevel);
    // Not "playing" if the load failed.
    if (state.phase !== "playing") return;
    audio.playMusic("level");
    // The player may have left while the level was built.
    if (document.hidden || !document.hasFocus()) pause();
  }

  return {
    advance() {
      switch (state.phase) {
        case "start":
          state.phase = "playing";
          audio.playMusic("level");
          break;
        case "paused":
          state.phase = "playing";
          audio.resume();
          break;
        case "won":
        case "lost":
          void leaveEndScreen();
          break;
      }
    },
    pause,
  };
}
