import type { World } from "./ecs/world";
import { isGameOver } from "./game-phase";
import { setAnimation } from "./systems/sprite-animation";
import type {
  FireButtonState,
  GameOutcome,
  GamePhase,
  GameState,
  JoystickState,
} from "./types";

function releasedControls(): { joystick: JoystickState; fireButton: FireButtonState } {
  return {
    joystick: {
      touchId: null,
      active: false,
      dir: { left: false, right: false, up: false },
    },
    fireButton: {
      touchId: null,
      active: false,
    },
  };
}

export function createGameState(
  world: World,
  phase: GamePhase = "playing",
): GameState {
  return {
    world,
    player: {
      facingRight: false,
      isMoving: false,
      isAttacking: false,
      attackTimer: 0,
    },
    camera: { x: 0 },
    ...releasedControls(),
    phase,
    outcome: null,
    score: 0,
  };
}

// Lets go of everything the player holds, and drops a shot not yet fired.
function dropInput(state: GameState): void {
  Object.assign(state, releasedControls());
  const { world } = state;
  for (const id of world.query("playerTag", "input")) {
    world.stores.input[id] = {
      left: false,
      right: false,
      up: false,
      fire: false,
    };
  }
}

export function endGame(state: GameState, outcome: GameOutcome): void {
  const { world } = state;
  state.phase = outcome;
  state.outcome = outcome;

  // Movement and firing keep running after the end, so a held key or a pending
  // shot must not carry over.
  dropInput(state);
  if (outcome !== "lost") return;
  for (const id of world.query("playerTag")) setAnimation(world, id, "death");
}

// Only play can be paused. A key or finger held through a pause does nothing
// afterwards until it is pressed again.
export function pauseGame(state: GameState): void {
  if (state.phase !== "playing") return;
  state.phase = "paused";
  dropInput(state);
}

// `buildWorld` builds the level again. The old World stays in place until the new
// one is ready, so a failure loses nothing. The phase changes synchronously, so a
// second call while the first is still building does nothing.
export async function restartGame(
  state: GameState,
  buildWorld: () => Promise<World>,
): Promise<void> {
  const outcome = state.phase;
  if (!isGameOver(outcome)) return;

  state.phase = "restarting";
  try {
    // Replaces the World and the nested objects, so nothing may hold on to the
    // old ones.
    Object.assign(state, createGameState(await buildWorld()));
  } catch (error) {
    console.error("Restart failed", error);
    state.phase = outcome;
  }
}
