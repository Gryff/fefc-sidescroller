import { loadAssets } from "./assets";
import { createAudio } from "./audio";
import { bestForNewRun } from "./best-score";
import { LEVELS } from "./config";
import type { World } from "./ecs/world";
import { startGameLoop } from "./game-loop";
import { createGameState } from "./game-state";
import { setupAudioControls } from "./input/audio-controls";
import { setupAutoPause } from "./input/auto-pause";
import { setupKeyboardInput } from "./input/keyboard";
import { setupMouseInput } from "./input/screen-buttons";
import { detectTouchDevice, setupTouchInput } from "./input/touch";
import { loadLevel, spawnLevel } from "./level/level-loader";
import type { LevelData } from "./level/level-schema";
import { createCanvas } from "./rendering/canvas";
import { createScreenActions } from "./screen-actions";
import type { GameContext } from "./types";
import { createSprite } from "./components/components";

// Loaded files are kept, so repeating a level does not download it again.
const levels: LevelData[] = [];

async function buildLevel(index: number): Promise<World> {
  levels[index] ??= await loadLevel(LEVELS[index]);
  return spawnLevel(levels[index]);
}

async function boot(): Promise<void> {
  const { canvas, ctx, view } = createCanvas();
  const world = await buildLevel(0);
  const projectileSpriteTemplate = await createSprite("/sprites/donut.png", 48, 48, 1);

  const isTouchDevice = detectTouchDevice();

  const state = createGameState(world, "start", undefined, bestForNewRun());
  // For playtest scripts. Vite leaves this out of production builds.
  if (import.meta.env.DEV) Object.assign(window, { __game: state });

  const assets = await loadAssets();
  console.log("All assets loaded");

  // Sounds load in the background. Create this after every image has loaded:
  // browsers open about 6 connections per host, and slow sounds would fill them.
  const audio = createAudio();
  setupAudioControls(
    audio,
    document.getElementById("soundButton") as HTMLButtonElement,
    () => state.phase === "paused",
  );

  const gameCtx: GameContext = {
    ctx,
    view,
    projectileSpriteTemplate,
    isTouchDevice,
    audio,
  };

  // Input
  const actions = createScreenActions(state, audio, buildLevel);
  setupAutoPause(actions);
  setupKeyboardInput(state, actions);
  setupMouseInput(canvas, view, state, actions, isTouchDevice);
  if (isTouchDevice) {
    setupTouchInput(canvas, view, state, actions);
  }

  startGameLoop(gameCtx, state, assets);
}

boot().catch((error: unknown) => {
  console.error(error);
  // Nothing else works yet, so this is plain HTML. Reloading tries everything
  // again.
  const screen = document.getElementById("loadError");
  const retry = screen?.querySelector("button");
  if (!screen || !retry) return;
  screen.hidden = false;
  retry.addEventListener("click", () => location.reload());
  retry.focus();
});
