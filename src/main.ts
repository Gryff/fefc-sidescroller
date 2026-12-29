import { loadAssets } from "./assets";
import { startGameLoop } from "./game-loop";
import { createGameState, restartGame } from "./game-state";
import { setupKeyboardInput } from "./input/keyboard";
import { detectTouchDevice, setupTouchInput } from "./input/touch";
import { loadLevel, spawnLevel } from "./level/level-loader";
import { createCanvas } from "./rendering/canvas";
import { spawnProjectile } from "./systems/projectile";
import type { GameContext } from "./types";
import { createSprite } from "./components/components";

// Bootstrap
const { canvas, ctx } = createCanvas();
const level = await loadLevel("/levels/level-1.json");
await spawnLevel(level);
const projectileSpriteTemplate = await createSprite("/sprites/donut.png", 48, 48, 1);

const isTouchDevice = detectTouchDevice();

const state = createGameState();

const gameCtx: GameContext = {
  canvas,
  ctx,
  projectileSpriteTemplate,
  isTouchDevice,
};

// Input
const onFire = () =>
  spawnProjectile(projectileSpriteTemplate, state.player.facingRight);
const onRestart = () => void restartGame(state, () => spawnLevel(level));

setupKeyboardInput(state, onFire, onRestart);
if (isTouchDevice) {
  setupTouchInput(canvas, state, onFire, onRestart);
}

// Load assets and start
const assets = await loadAssets();
console.log("All assets loaded");
startGameLoop(gameCtx, state, assets);
