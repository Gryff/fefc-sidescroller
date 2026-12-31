import type { GameAssets, GameContext, GameState } from "./types";
import { recordScore } from "./best-score";
import { soundFor } from "./game-events";
import type { GameEvent } from "./game-events";
import { isRunning, resolveOutcome } from "./game-phase";
import { endGame } from "./game-state";
import { applyJoystickInput } from "./input/touch";
import { render } from "./rendering/renderer";
import { updateCollision } from "./systems/collision";
import { updateEnemyAI } from "./systems/enemy-ai";
import { updateFiring } from "./systems/firing";
import { updatePlayerInput } from "./systems/player-input";
import { updateMovement } from "./systems/movement";
import { updatePlayerAnimation } from "./systems/player-animation";
import { updateSpriteAnimation } from "./systems/sprite-animation";
import { updateProjectiles } from "./systems/projectile";
import { updateHealthDamage } from "./systems/health-damage";
import { updateInvulnerability } from "./systems/invulnerability";
import { updatePickups } from "./systems/pickups";
import { updatePowerUps } from "./systems/power-ups";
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
  const { view, isTouchDevice, audio } = gameCtx;
  const { world } = state;
  const playing = state.phase === "playing";
  const events: GameEvent[] = [];

  // Input. After the end a held joystick is ignored, and the input cleared by
  // endGame stops the player. Firing comes first: a shot starts where the player
  // was drawn, in the direction they faced.
  if (playing) applyJoystickInput(world, state.joystick, isTouchDevice);
  events.push(
    ...updateFiring(world, state.player, gameCtx.projectileSpriteTemplate),
  );
  updatePlayerInput(world, state.player);

  // Movement & physics. These keep running after the game ends, so a player
  // killed in mid-air still falls.
  updateEnemyAI(world);
  events.push(...updateMovement(world, delta));
  updateProjectiles(world, state.camera.x, view.worldWidth);

  // Always counts down, or a player who wins during i-frames could stay hidden
  // by the blink.
  updateInvulnerability(world, delta);
  updatePowerUps(world, delta);

  // Collision detection & reactions. Off after the end, so health, score and
  // the outcome are final.
  if (playing) {
    updateCollision(world);
    events.push(...updateHealthDamage(world), ...updatePickups(world));
  }

  // Animation. A lost game keeps the death animation set by endGame.
  if (state.phase !== "lost") updatePlayerAnimation(world, state.player, delta);
  // Note: updateSpriteAnimation takes raw delta (ms), not normalised dt,
  // because AnimationDef.frameDuration is specified in milliseconds.
  updateSpriteAnimation(world, delta);

  // Camera
  updateCamera(world, state.camera, view.worldWidth);

  // Reactions to what happened. Each sound plays at most once per tick.
  for (const event of events) {
    if (event.type === "pickup" && event.kind === "coin") {
      state.score += event.value;
    }
  }
  for (const sound of new Set(events.map(soundFor))) audio.playSfx(sound);

  // Phase change. After the animation step, which would replace the death
  // animation.
  const outcome = resolveOutcome(events);
  if (outcome) {
    endGame(state, outcome);
    recordScore(state);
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

      if (isRunning(state.phase)) {
        update(delta, gameCtx, state);
      } else {
        // The level stands still before the start, while paused, and until
        // the next level is ready. Only the window can change, which moves the camera's
        // limits.
        updateCamera(state.world, state.camera, gameCtx.view.worldWidth);
      }
      render(gameCtx, state, assets);

      gameLoop(ts);
    });
  }

  gameLoop();
}
