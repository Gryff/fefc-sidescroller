import type { EntityId } from "../components/components";
import {
  BACKGROUND,
  DEBUG_COLLIDERS,
  FIRE_BUTTON,
  HEALTH_BAR,
  INVULNERABILITY,
  JOYSTICK,
  PAUSE_BUTTON,
  PICKUP_VISUAL,
  PROJECTILE,
} from "../config";
import type { World } from "../ecs/world";
import { isRunning } from "../game-phase";
import type { GameAssets, GameContext, GameState } from "../types";
import {
  drawActivePowerUps,
  drawPickupIcon,
  drawPowerShotGlow,
  drawSpeedLines,
} from "./power-ups";
import { currentScreen, drawOverlay, pauseButtonRect } from "./overlay";

function drawSprite(
  ctx: CanvasRenderingContext2D,
  world: World,
  entityId: EntityId,
  blinks = false,
): void {
  const { invulnerable, position, sprite } = world.stores;
  const spriteData = sprite[entityId];
  const pos = position[entityId];
  if (!spriteData || !spriteData.image.complete || !pos) return;

  const sx = spriteData.currentFrame * spriteData.width;
  const sy =
    spriteData.animations && spriteData.currentAnimation
      ? spriteData.animations[spriteData.currentAnimation].row *
        spriteData.height
      : 0;

  const scale = spriteData.scale ?? 1;
  const drawWidth = spriteData.width * scale;
  const drawHeight = spriteData.height * scale;
  const dx = pos.x - drawWidth / 2;
  const dy = pos.y - drawHeight / 2;
  const { width, height } = spriteData;

  ctx.save();

  // Blink while invulnerable: hide the sprite every other interval so the
  // post-hit immunity window reads as a strobe. Not while the timer stands
  // still, or a pause could keep the sprite hidden.
  const iframes = invulnerable[entityId];
  if (iframes && blinks) {
    const visible =
      Math.floor(iframes.remaining / INVULNERABILITY.blinkIntervalMs) % 2 === 0;
    if (!visible) {
      ctx.restore();
      return;
    }
  }

  // Mirror horizontally around its centre so the sprite stays centred after the flip.
  if (spriteData.flipX) {
    ctx.translate(pos.x, 0);
    ctx.scale(-1, 1);
    ctx.translate(-pos.x, 0);
  }

  ctx.drawImage(spriteData.image, sx, sy, width, height, dx, dy, drawWidth, drawHeight);

  if (spriteData.layers) {
    for (const layer of spriteData.layers) {
      if (layer.complete) {
        ctx.drawImage(layer, sx, sy, width, height, dx, dy, drawWidth, drawHeight);
      }
    }
  }

  ctx.restore();
}

// Screen-space, top-left. Squeezed if it would reach the pause button.
function drawScore(ctx: CanvasRenderingContext2D, text: string, pauseX: number): void {
  ctx.save();
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#000000";
  ctx.fillStyle = "#ffd84d";
  const maxWidth = pauseX - 16 - 8;
  ctx.strokeText(text, 16, 16, maxWidth);
  ctx.fillText(text, 16, 16, maxWidth);
  ctx.restore();
}

export function render(
  gameCtx: GameContext,
  state: GameState,
  assets: GameAssets,
): void {
  const { ctx, view, isTouchDevice } = gameCtx;
  const { world } = state;
  const { collider, health, pickup, position, powerUps, projectile, sprite } = world.stores;

  ctx.clearRect(0, 0, view.width, view.height);

  // Background — parallax driven by camera position. Smoothed, as it is not
  // pixel art and is scaled by uneven amounts to fit the window.
  if (assets.backgroundImage.complete) {
    const sourceWidth = assets.backgroundImage.width / BACKGROUND.sourceWidthDivisor;
    const maxSourceOffset = assets.backgroundImage.width - sourceWidth;
    const maxCameraX = world.width - view.worldWidth;
    const backgroundSourceX = maxCameraX > 0
      ? (state.camera.x / maxCameraX) * maxSourceOffset
      : 0;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      assets.backgroundImage,
      backgroundSourceX,
      0,
      sourceWidth,
      assets.backgroundImage.height,
      0,
      0,
      view.width,
      view.height,
    );
    ctx.restore();
  }

  // Touch controls, below the level so that they never hide the player: on a
  // short screen the level starts behind the joystick.

  // Joystick UI. Smoothed, or its round edge is jagged.
  if (isTouchDevice && assets.joystickImage.complete) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = JOYSTICK.opacity;
    ctx.drawImage(
      assets.joystickImage,
      JOYSTICK.margin,
      view.height - JOYSTICK.size - JOYSTICK.margin,
      JOYSTICK.size,
      JOYSTICK.size,
    );
    ctx.restore();
  }

  // Fire button UI
  if (isTouchDevice) {
    const centerX = view.width - FIRE_BUTTON.margin - FIRE_BUTTON.size / 2;
    const centerY = view.height - FIRE_BUTTON.margin - FIRE_BUTTON.size / 2;
    const radius = FIRE_BUTTON.size / 2;
    ctx.save();
    ctx.globalAlpha = state.fireButton.active
      ? FIRE_BUTTON.opacity * 0.5
      : FIRE_BUTTON.opacity;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#ff4444";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FIRE", centerX, centerY);
    ctx.restore();
  }

  // The level, in world coordinates. Everything else is in CSS pixels.
  ctx.save();
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-state.camera.x, view.groundY);

  // Platforms (colored rects)
  ctx.save();
  ctx.fillStyle = "#6b4423";
  ctx.strokeStyle = "#3d2613";
  ctx.lineWidth = 2;
  for (const id of world.query("solid", "position", "collider")) {
    const p = position[id];
    const c = collider[id];
    const x = p.x + c.offsetX - c.width / 2;
    const y = p.y + c.offsetY - c.height / 2;
    ctx.fillRect(x, y, c.width, c.height);
    ctx.strokeRect(x, y, c.width, c.height);
  }
  ctx.restore();

  for (const id of world.query("playerTag", "sprite")) {
    if (powerUps[id]?.speed && state.player.isMoving) {
      drawSpeedLines(ctx, position[id], state.player.facingRight);
    }
    drawSprite(ctx, world, id, isRunning(state.phase));
  }
  for (const id of world.query("enemyTag")) {
    if (id in sprite) {
      drawSprite(ctx, world, id);
    } else if (id in collider && id in position) {
      const p = position[id];
      const c = collider[id];
      const x = p.x + c.offsetX - c.width / 2;
      const y = p.y + c.offsetY - c.height / 2;
      ctx.save();
      ctx.fillStyle = "#b03a2e";
      ctx.strokeStyle = "#6e1f17";
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, c.width, c.height);
      ctx.strokeRect(x, y, c.width, c.height);
      ctx.restore();
    }
  }

  // Obstacles (spikes)
  for (const id of world.query("obstacleTag", "sprite")) {
    drawSprite(ctx, world, id);
  }

  // Pickups
  for (const id of world.query("pickup", "position")) {
    const { kind } = pickup[id];
    if (kind === "coin") {
      drawSprite(ctx, world, id);
    } else {
      const { x, y } = position[id];
      drawPickupIcon(ctx, kind, x, y, PICKUP_VISUAL.collider.width);
    }
  }

  // Projectiles
  for (const projId in projectile) {
    if (projectile[projId] && projectile[projId].active) {
      if (projectile[projId].damage > PROJECTILE.damage) {
        drawPowerShotGlow(ctx, position[projId]);
      }
      drawSprite(ctx, world, Number(projId));
    }
  }

  // Health bars — floating above any entity with health
  for (const id of world.query("health", "position", "collider")) {
    const h = health[id];
    const p = position[id];
    const c = collider[id];
    const barWidth = c.width;
    const barX = p.x + c.offsetX - c.width / 2;
    const colliderTop = p.y + c.offsetY - c.height / 2;
    const barY = colliderTop - HEALTH_BAR.marginAboveCollider - HEALTH_BAR.height;
    const fillRatio = Math.max(0, Math.min(1, h.current / h.max));

    ctx.save();
    ctx.fillStyle = HEALTH_BAR.backgroundColor;
    ctx.fillRect(barX, barY, barWidth, HEALTH_BAR.height);
    ctx.fillStyle = HEALTH_BAR.fillColor;
    ctx.fillRect(barX, barY, barWidth * fillRatio, HEALTH_BAR.height);
    ctx.strokeStyle = HEALTH_BAR.borderColor;
    ctx.lineWidth = HEALTH_BAR.borderWidth;
    ctx.strokeRect(barX, barY, barWidth, HEALTH_BAR.height);
    ctx.restore();
  }

  // Debug collider wireframes
  if (DEBUG_COLLIDERS) {
    ctx.save();
    ctx.strokeStyle = "lime";
    ctx.lineWidth = 2;
    for (const id of world.query("position", "collider")) {
      const pos = position[id];
      const col = collider[id];
      const left = pos.x + col.offsetX - col.width / 2;
      const top = pos.y + col.offsetY - col.height / 2;
      ctx.strokeRect(left, top, col.width, col.height);
    }
    ctx.restore();
  }

  ctx.restore();

  // Score, or the best score on the start screen. There it is drawn on top of
  // the screen, as its lines leave no room in a short window.
  const pause = pauseButtonRect(view.width);
  const showBest = state.phase === "start" && state.best.score > 0;
  if (!showBest) drawScore(ctx, `Score: ${state.score}`, pause.x);

  // Not on the end screens, whose title may reach this high.
  if (!state.outcome) {
    for (const id of world.query("playerTag", "powerUps")) {
      drawActivePowerUps(ctx, powerUps[id]);
    }
  }

  // Pause button
  const { x, y, width, height } = pause;
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, width - 2, height - 2);
  ctx.fillStyle = "#ffffff";
  const bar = PAUSE_BUTTON.size / 8;
  ctx.fillRect(x + 2.5 * bar, y + 2 * bar, bar, 4 * bar);
  ctx.fillRect(x + 4.5 * bar, y + 2 * bar, bar, 4 * bar);
  ctx.restore();

  // Start, pause, win or lose screen, on top of everything
  const screen = currentScreen(state, isTouchDevice);
  if (screen) drawOverlay(gameCtx, screen);
  if (showBest) drawScore(ctx, `Best: ${state.best.score}`, pause.x);
}
