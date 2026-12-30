import type { GameAssets, GameContext, GameState } from "./types";
import { endGame, resolveOutcome } from "./game-state";
import { applyJoystickInput } from "./input/touch";
import { render } from "./rendering/renderer";
import { updateBossAnimation } from "./systems/boss-animation";
import { updateCollision } from "./systems/collision";
import { updateEnemyAI } from "./systems/enemy-ai";
import { updatePlayerInput } from "./systems/player-input";
import { updateLanding } from "./systems/landing";
import { updatePlatformCollision } from "./systems/platform-collision";
import { updatePlayerAnimation } from "./systems/player-animation";
import { resolveWorldGround, updatePhysics } from "./systems/physics";
import { updateSpriteAnimation } from "./systems/sprite-animation";
import { updateProjectiles } from "./systems/projectile";
import { updateHealthDamage } from "./systems/health-damage";
import { updateInvulnerability } from "./systems/invulnerability";
import { updatePickups } from "./systems/pickups";
import { updateCamera } from "./systems/camera";

// Target frame duration for 60fps. dt=1.0 at 60fps, 0.5 at 120fps, 2.0 at 30fps.
const TARGET_FRAME_MS = 1000 / 60;
// Cap delta to prevent a huge jump after the tab is backgrounded.
const MAX_DELTA_MS = 100;

function update(
  delta: number,
  gameCtx: GameContext,
  state: GameState,
): void {
  const { canvas, isTouchDevice, audio } = gameCtx;
  const dt = delta / TARGET_FRAME_MS;

  // Input
  if (state.phase === "playing") {
    applyJoystickInput(state.joystick, isTouchDevice);
    updatePlayerInput(state.player);
  }

  // Movement & physics. These keep running after the game ends, so a player
  // killed in mid-air still falls.
  updateEnemyAI();
  if (updatePhysics(dt).playerJumped) audio.playSfx("jump");
  updatePlatformCollision();
  resolveWorldGround();
  if (updateLanding(state.player, delta)) audio.playSfx("land");
  updateProjectiles(state.camera.x, canvas.width);

  // Always counts down, or a player who wins during i-frames could stay hidden
  // by the blink.
  updateInvulnerability(delta);

  // Collision detection & reactions. Off after the end, so health, score and
  // the outcome are final.
  if (state.phase === "playing") {
    updateCollision();
    const damageResult = updateHealthDamage();
    if (damageResult.enemyHit) audio.playSfx("enemyHit");
    if (damageResult.bossHit) audio.playSfx("bossHit");
    if (damageResult.playerHit) audio.playSfx("playerHurt");

    const pickupResult = updatePickups();
    state.score += pickupResult.scoreDelta;
    if (pickupResult.coinCollected) audio.playSfx("coin");
    if (pickupResult.healthCollected) audio.playSfx("health");

    const outcome = resolveOutcome(damageResult);
    if (outcome) {
      endGame(state, outcome);
      audio.playMusic(outcome);
    }
  }

  // Animation. A lost game keeps the death animation set by endGame.
  if (state.phase !== "lost") updatePlayerAnimation(state.player, delta);
  updateBossAnimation(state.boss, delta);
  // Note: updateSpriteAnimation takes raw delta (ms), not normalised dt,
  // because AnimationDef.frameDuration is specified in milliseconds.
  updateSpriteAnimation(delta);

  // Camera
  updateCamera(state.camera, canvas.width);
}

export function startGameLoop(
  gameCtx: GameContext,
  state: GameState,
  assets: GameAssets,
): void {
  console.log("Game initialized");

  function gameLoop(lastTimestamp?: number): void {
    requestAnimationFrame((ts) => {
      const delta =
        lastTimestamp != null ? Math.min(ts - lastTimestamp, MAX_DELTA_MS) : 0;

      // While the level respawns, leave the last frame on screen.
      if (state.phase !== "restarting") {
        update(delta, gameCtx, state);
        render(gameCtx, state, assets);
      }

      gameLoop(ts);
    });
  }

  gameLoop();
}
