import { OVERLAY, PAUSE_BUTTON } from "../config";
import { isLastLevel } from "../game-state";
import type { GameContext, GameOutcome, GameState } from "../types";

export interface ButtonRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// A text screen over the level. To add one, return it from `currentScreen` and
// say what its button does in `screen-actions.ts`.
export interface Screen {
  title: string;
  titleColor: string;
  lines: string[];
  hint: string;
  button: string;
}

const KEY_CONTROLS = [
  "Move: arrow keys or A and D",
  "Jump: up arrow or W",
  "Shoot: Space",
  "Pause: P or Esc. Sound: M",
];
// A laptop with a touchscreen is a touch device too, so the keys are named. Only
// three lines fit above the button on a small phone held sideways.
const TOUCH_CONTROLS = [
  "Joystick: move, jump. FIRE: shoot",
  "Keys: arrows, WASD. Space: shoot",
  "Pause: P or Esc. Sound: M",
];

// The screen to show, or null during play.
export function currentScreen(
  state: GameState,
  isTouchDevice: boolean,
): Screen | null {
  const { phase, outcome } = state;
  const { titleColor, lostColor } = OVERLAY;
  const controls = isTouchDevice ? TOUCH_CONTROLS : KEY_CONTROLS;
  if (phase === "start") {
    return {
      title: "FEFC SIDESCROLLER",
      titleColor,
      lines: controls,
      hint: isTouchDevice
        ? "Tap START or press Enter"
        : "Press Enter or Space to start",
      button: "START",
    };
  }
  if (phase === "paused") {
    return {
      title: "PAUSED",
      titleColor,
      lines: controls,
      hint: isTouchDevice
        ? "Tap RESUME or press Enter"
        : "Press P or Enter to resume",
      button: "RESUME",
    };
  }
  if (outcome) {
    const { title, button, keyHint } = endScreen(state, outcome);
    const hint = isTouchDevice
      ? `Tap ${button} or press Enter`
      : `Press Enter ${keyHint}`;
    return {
      title,
      titleColor: outcome === "won" ? titleColor : lostColor,
      lines: [
        scoreLine(state),
        ...(state.loadFailed ? ["The level did not load. Try again."] : []),
      ],
      hint: phase === "loading" ? "Loading..." : hint,
      button,
    };
  }
  return null;
}

// One line, as a short window has no room for another.
function scoreLine({ score, best }: GameState): string {
  if (best.beaten) return `New best score: ${score}!`;
  return best.score > 0
    ? `Score: ${score}. Best: ${best.score}`
    : `Score: ${score}`;
}

function endScreen(state: GameState, outcome: GameOutcome) {
  if (outcome === "lost") {
    return { title: "GAME OVER", button: "RESTART", keyHint: "to restart" };
  }
  if (isLastLevel(state)) {
    return { title: "YOU WIN!", button: "PLAY AGAIN", keyHint: "to play again" };
  }
  return {
    title: `LEVEL ${state.level + 1} CLEAR!`,
    button: "NEXT LEVEL",
    keyHint: "for the next level",
  };
}

export interface OverlayLayout {
  centerX: number;
  titleY: number; // of the middle of the text, as are the others
  titleSize: number;
  lineYs: number[];
  hintY: number;
  button: ButtonRect;
}

// Used for both drawing and hit testing, so the two cannot disagree.
export function overlayLayout(
  width: number,
  height: number,
  { title, lines }: Screen,
): OverlayLayout {
  const { gap, lineHeight } = OVERLAY;
  const centerX = width / 2;
  const titleSize = Math.min(
    OVERLAY.titleMaxSize,
    width * OVERLAY.titleWidthRatio,
    (width - 2 * OVERLAY.sideMargin) / (title.length * OVERLAY.titleCharWidth),
  );
  const linesHeight = lines.length * lineHeight;
  const total =
    titleSize + gap + linesHeight + gap + lineHeight + gap + OVERLAY.buttonHeight;

  // Centred, but below the buttons at the top. In a very short window, keeping
  // the button on screen matters more.
  const top = Math.max(
    0,
    Math.min(Math.max(OVERLAY.minTop, (height - total) / 2), height - total),
  );
  const linesTop = top + titleSize + gap;
  const hintTop = linesTop + linesHeight + gap;
  return {
    centerX,
    titleY: top + titleSize / 2,
    titleSize,
    lineYs: lines.map((_, i) => linesTop + (i + 0.5) * lineHeight),
    hintY: hintTop + lineHeight / 2,
    button: {
      x: centerX - OVERLAY.buttonWidth / 2,
      y: hintTop + lineHeight + gap,
      width: OVERLAY.buttonWidth,
      height: OVERLAY.buttonHeight,
    },
  };
}

export function pauseButtonRect(width: number): ButtonRect {
  const { size, top, right } = PAUSE_BUTTON;
  return { x: width - right - size, y: top, width: size, height: size };
}

export function isInRect(x: number, y: number, rect: ButtonRect): boolean {
  return (
    x >= rect.x &&
    x <= rect.x + rect.width &&
    y >= rect.y &&
    y <= rect.y + rect.height
  );
}

export function drawOverlay(gameCtx: GameContext, screen: Screen): void {
  const { ctx, view } = gameCtx;
  const layout = overlayLayout(view.width, view.height, screen);
  const { centerX, button } = layout;

  ctx.save();
  ctx.fillStyle = OVERLAY.dimColor;
  ctx.fillRect(0, 0, view.width, view.height);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = `bold ${layout.titleSize}px sans-serif`;
  ctx.fillStyle = screen.titleColor;
  ctx.fillText(screen.title, centerX, layout.titleY);

  ctx.fillStyle = OVERLAY.textColor;
  ctx.font = `${OVERLAY.textSize}px sans-serif`;
  screen.lines.forEach((line, i) => ctx.fillText(line, centerX, layout.lineYs[i]));
  ctx.font = `bold ${OVERLAY.textSize}px sans-serif`;
  ctx.fillText(screen.hint, centerX, layout.hintY);

  ctx.fillStyle = OVERLAY.buttonColor;
  ctx.fillRect(button.x, button.y, button.width, button.height);
  ctx.strokeStyle = OVERLAY.textColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(button.x, button.y, button.width, button.height);
  ctx.font = `bold ${OVERLAY.buttonTextSize}px sans-serif`;
  ctx.fillStyle = OVERLAY.textColor;
  ctx.fillText(screen.button, centerX, button.y + button.height / 2);
  ctx.restore();
}
