import { loadAssets } from "./assets";
import { createAudio } from "./audio";
import { startGameLoop } from "./game-loop";
import { createGameState, restartGame } from "./game-state";
import { setupAudioControls } from "./input/audio-controls";
import { setupKeyboardInput } from "./input/keyboard";
import { detectTouchDevice, setupTouchInput } from "./input/touch";
import { loadLevel, spawnLevel } from "./level/level-loader";
import { createCanvas } from "./rendering/canvas";
import type { GameContext } from "./types";
import { createSprite } from "./components/components";

// Bootstrap
const { canvas, ctx, view } = createCanvas();
const level = await loadLevel("/levels/level-1.json");
const world = await spawnLevel(level);
const projectileSpriteTemplate = await createSprite("/sprites/donut.png", 48, 48, 1);

const isTouchDevice = detectTouchDevice();

const state = createGameState(world);
// For playtest scripts. Vite leaves this out of production builds.
if (import.meta.env.DEV) Object.assign(window, { __game: state });

const assets = await loadAssets();
console.log("All assets loaded");

// Sounds load in the background. Create this after every image has loaded:
// browsers open about 6 connections per host, and slow sounds would fill them.
const audio = createAudio();
audio.playMusic("level");
setupAudioControls(
  audio,
  document.getElementById("soundButton") as HTMLButtonElement,
);

const gameCtx: GameContext = {
  ctx,
  view,
  projectileSpriteTemplate,
  isTouchDevice,
  audio,
};

// Input
const onRestart = async () => {
  await restartGame(state, () => spawnLevel(level));
  // Not "playing" if the restart failed.
  if (state.phase === "playing") audio.playMusic("level");
};

setupKeyboardInput(state, () => void onRestart());
if (isTouchDevice) {
  setupTouchInput(canvas, view, state, () => void onRestart());
}

startGameLoop(gameCtx, state, assets);
