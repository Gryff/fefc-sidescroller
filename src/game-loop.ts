import type { GameAssets, GameContext, GameOutcome, GameState } from "./types";
import { resolveOutcome } from "./game-phase";
import { endGame } from "./game-state";
import { applyJoystickInput } from "./input/touch";
import { render } from "./rendering/renderer";
import { updateCollision } from "./systems/collision";
import { updateEnemyAI } from "./systems/enemy-ai";
import { updatePlayerInput } from "./systems/player-input";
import { updateMovement } from "./systems/movement";
import { updatePlayerAnimation } from "./systems/player-animation";
import { updateSpriteAnimation } from "./systems/sprite-animation";
import { updateProjectiles } from "./systems/projectile";
import { updateHealthDamage } from "./systems/health-damage";
import { updateInvulnerability } from "./systems/invulnerability";
import { updatePickups } from "./systems/pickups";
import { updateCamera } from "./systems/camera";

// Cap delta to prevent a huge jump after the tab is backgrounded.
const MAX_DELTA_MS = 100;

// One tick, while playing or after the end. The phase only changes in the last
// step, so every step before it sees the phase the tick started with.
function update(
  delta: number,
  gameCtx: GameContext,
  state: GameState,
): void {
  const { canvas, isTouchDevice, audio } = gameCtx;
  const playing = state.phase === "playing";
  let outcome: GameOutcome | null = null;

  // Input. After the end a held joystick is ignored, and the input cleared by
  // endGame stops the player.
  if (playing) applyJoystickInput(state.joystick, isTouchDevice);
  updatePlayerInput(state.player);

  // Movement & physics. These keep running after the game ends, so a player
  // killed in mid-air still falls.
  updateEnemyAI();
  const movement = updateMovement(state.player, delta);
  if (movement.playerJumped) audio.playSfx("jump");
  if (movement.playerLanded) audio.playSfx("land");
  updateProjectiles(state.camera.x, canvas.width);

  // Always counts down, or a player who wins during i-frames could stay hidden
  // by the blink.
  updateInvulnerability(delta);

  // Collision detection & reactions. Off after the end, so health, score and
  // the outcome are final.
  if (playing) {
    updateCollision();
    const damageResult = updateHealthDamage();
    if (damageResult.enemyHit) audio.playSfx("enemyHit");
    if (damageResult.bossHit) audio.playSfx("bossHit");
    if (damageResult.playerHit) audio.playSfx("playerHurt");

    const pickupResult = updatePickups();
    state.score += pickupResult.scoreDelta;
    if (pickupResult.coinCollected) audio.playSfx("coin");
    if (pickupResult.healthCollected) audio.playSfx("health");

    outcome = resolveOutcome(damageResult);
  }

  // Animation. A lost game keeps the death animation set by endGame.
  if (state.phase !== "lost") updatePlayerAnimation(state.player, delta);
  // Note: updateSpriteAnimation takes raw delta (ms), not normalised dt,
  // because AnimationDef.frameDuration is specified in milliseconds.
  updateSpriteAnimation(delta);

  // Camera
  updateCamera(state.camera, canvas.width);

  // Phase change. After the animation step, which would replace the death
  // animation.
  if (outcome) {
    endGame(state, outcome);
    audio.playMusic(outcome);
  }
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
