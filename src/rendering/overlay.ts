import { OVERLAY } from "../config";
import type { GameContext, GameOutcome } from "../types";

export interface ButtonRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OverlayLayout {
  centerX: number;
  titleY: number;
  titleSize: number;
  scoreY: number;
  hintY: number;
  button: ButtonRect;
}

// Used for both drawing and hit testing, so the two cannot disagree.
export function overlayLayout(width: number, height: number): OverlayLayout {
  const centerX = width / 2;
  const centerY = height / 2;
  return {
    centerX,
    titleY: centerY - OVERLAY.titleOffset,
    titleSize: Math.min(OVERLAY.titleMaxSize, width * OVERLAY.titleWidthRatio),
    scoreY: centerY - OVERLAY.scoreOffset,
    hintY: centerY - OVERLAY.hintOffset,
    button: {
      x: centerX - OVERLAY.buttonWidth / 2,
      y: centerY,
      width: OVERLAY.buttonWidth,
      height: OVERLAY.buttonHeight,
    },
  };
}

export function isInRect(x: number, y: number, rect: ButtonRect): boolean {
  return (
    x >= rect.x &&
    x <= rect.x + rect.width &&
    y >= rect.y &&
    y <= rect.y + rect.height
  );
}

export function drawOverlay(
  gameCtx: GameContext,
  outcome: GameOutcome,
  score: number,
): void {
  const { canvas, ctx, isTouchDevice } = gameCtx;
  const layout = overlayLayout(canvas.width, canvas.height);
  const { centerX, button } = layout;

  ctx.save();
  ctx.fillStyle = OVERLAY.dimColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = `bold ${layout.titleSize}px sans-serif`;
  ctx.fillStyle = outcome === "won" ? OVERLAY.wonColor : OVERLAY.lostColor;
  ctx.fillText(outcome === "won" ? "YOU WIN!" : "GAME OVER", centerX, layout.titleY);

  ctx.font = `bold ${OVERLAY.scoreSize}px sans-serif`;
  ctx.fillStyle = OVERLAY.textColor;
  ctx.fillText(`Score: ${score}`, centerX, layout.scoreY);

  ctx.font = `${OVERLAY.hintSize}px sans-serif`;
  ctx.fillText(
    isTouchDevice ? "Tap RESTART or press Enter" : "Press Enter to restart",
    centerX,
    layout.hintY,
  );

  if (isTouchDevice) {
    ctx.fillStyle = OVERLAY.buttonColor;
    ctx.fillRect(button.x, button.y, button.width, button.height);
    ctx.strokeStyle = OVERLAY.textColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(button.x, button.y, button.width, button.height);
    ctx.font = `bold ${OVERLAY.buttonTextSize}px sans-serif`;
    ctx.fillStyle = OVERLAY.textColor;
    ctx.fillText("RESTART", centerX, button.y + button.height / 2);
  }
  ctx.restore();
}
