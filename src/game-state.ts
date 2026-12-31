import { bestForNewRun } from "./best-score";
import { LEVELS } from "./config";
import type { World } from "./ecs/world";
import { isGameOver } from "./game-phase";
import { setAnimation } from "./systems/sprite-animation";
import type {
  BestScore,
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

interface LevelEntry {
  level: number;
  score: number;
}

export function createGameState(
  world: World,
  phase: GamePhase = "playing",
  { level, score }: LevelEntry = { level: 0, score: 0 },
  best: BestScore = bestForNewRun(0),
): GameState {
  return {
    world,
    player: {
      facingRight: true, // levels run from left to right
      isMoving: false,
      isAttacking: false,
      attackTimer: 0,
    },
    camera: { x: 0 },
    ...releasedControls(),
    phase,
    outcome: null,
    loadFailed: false,
    level,
    score,
    entryScore: score,
    best,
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

export function isLastLevel({ level }: GameState): boolean {
  return level === LEVELS.length - 1;
}

// Where the end screen leads: a loss repeats the level, a win goes to the next
// one, and winning the last one starts the game again.
function nextEntry(state: GameState, outcome: GameOutcome): LevelEntry {
  if (outcome === "lost") return { level: state.level, score: state.entryScore };
  if (isLastLevel(state)) return { level: 0, score: 0 };
  return { level: state.level + 1, score: state.score };
}

// Leaves the end screen. The old World stays in place until the new one is
// built, so a failure loses nothing and can be tried again. The phase changes
// synchronously, so a second call while the first is still building does nothing.
export async function enterNextLevel(
  state: GameState,
  buildLevel: (level: number) => Promise<World>,
): Promise<void> {
  const outcome = state.phase;
  if (!isGameOver(outcome)) return;

  const entry = nextEntry(state, outcome);
  state.phase = "loading";
  state.loadFailed = false;
  try {
    const world = await buildLevel(entry.level);
    const best = entry.level === 0 ? bestForNewRun(state.best.score) : state.best;
    // Replaces the World and the nested objects, so nothing may hold on to the
    // old ones.
    Object.assign(state, createGameState(world, "playing", entry, best));
  } catch (error) {
    console.error("Could not load the level", error);
    state.phase = outcome;
    state.loadFailed = true;
  }
}
