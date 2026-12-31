import type { PickupKind, PowerUps } from "../components/components";
import { PICKUP_COLORS, POWER_UPS, POWER_UP_HUD } from "../config";
import { POWER_UP_KINDS } from "../systems/power-ups";
import type { ButtonRect } from "./overlay";

// Points of each white symbol, on a grid from -10 to 10. Each kind differs in
// shape as well as colour.
const SYMBOLS: Record<PickupKind, [number, number][][]> = {
  // An upright bar, like the slot of a coin
  coin: [[[-1.8, -4.5], [1.8, -4.5], [1.8, 4.5], [-1.8, 4.5]]],
  // A plus
  health: [
    [[-2, -6], [2, -6], [2, -2], [6, -2], [6, 2], [2, 2], [2, 6], [-2, 6], [-2, 2], [-6, 2], [-6, -2], [-2, -2]],
  ],
  // Two arrowheads
  speed: [
    [[-6, -5], [-3, -5], [1, 0], [-3, 5], [-6, 5], [-2, 0]],
    [[0, -5], [3, -5], [7, 0], [3, 5], [0, 5], [4, 0]],
  ],
  // An eight-pointed burst
  damage: [
    Array.from({ length: 16 }, (_, i): [number, number] => {
      const radius = i % 2 === 0 ? 7.5 : 3.2;
      const angle = (i * Math.PI) / 8;
      return [radius * Math.sin(angle), -radius * Math.cos(angle)];
    }),
  ],
};

// A round badge with a symbol, for a pickup in the level or an active power-up.
// A coin is gold to the edge, with no white.
export function drawPickupIcon(
  ctx: CanvasRenderingContext2D,
  kind: PickupKind,
  x: number,
  y: number,
  size: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  const disc = (radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  // Dark and light rings stand out from any background.
  const isCoin = kind === "coin";
  disc(10, "#1a1a1a");
  disc(9.2, isCoin ? "#ffe97a" : "#ffffff");
  disc(isCoin ? 7 : 8.2, PICKUP_COLORS[kind]);

  ctx.fillStyle = isCoin ? "#8a5a00" : "#ffffff";
  for (const [start, ...rest] of SYMBOLS[kind]) {
    ctx.beginPath();
    ctx.moveTo(...start);
    for (const point of rest) ctx.lineTo(...point);
    ctx.fill();
  }
  ctx.restore();
}

// Where power-up number `index` of the active ones is shown.
export function powerUpHudRect(index: number): ButtonRect {
  const { x, y, iconSize, gap, barWidth, spacing } = POWER_UP_HUD;
  const width = iconSize + gap + barWidth;
  return { x: x + index * (width + spacing), y, width, height: iconSize };
}

// The active power-ups, each with a bar for the time left.
export function drawActivePowerUps(
  ctx: CanvasRenderingContext2D,
  active: PowerUps[number],
): void {
  const { iconSize, barWidth, barHeight } = POWER_UP_HUD;
  let index = 0;
  for (const kind of POWER_UP_KINDS) {
    const timer = active[kind];
    if (!timer) continue;
    const { x, y, width, height } = powerUpHudRect(index++);
    drawPickupIcon(ctx, kind, x + iconSize / 2, y + iconSize / 2, iconSize);

    const { remaining, duration } = timer;
    const flash =
      remaining < POWER_UPS.warningMs &&
      Math.floor(remaining / POWER_UPS.flashMs) % 2 === 0;
    const barX = x + width - barWidth;
    const barY = y + (height - barHeight) / 2;
    ctx.save();
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(barX, barY, barWidth, barHeight);
    ctx.fillStyle = flash ? "#ffffff" : PICKUP_COLORS[kind];
    ctx.fillRect(barX, barY, barWidth * (remaining / duration), barHeight);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barWidth, barHeight);
    ctx.restore();
  }
}

// Behind a fast player, in world coordinates.
export function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  { x, y }: { x: number; y: number },
  facingRight: boolean,
): void {
  const back = facingRight ? -1 : 1;
  ctx.save();
  ctx.lineCap = "round";
  for (const [width, color] of [[6, "#ffffff"], [3, PICKUP_COLORS.speed]] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    for (const [dy, length] of [[-6, 26], [12, 40], [30, 26]]) {
      ctx.beginPath();
      ctx.moveTo(x + back * 28, y + dy);
      ctx.lineTo(x + back * (28 + length), y + dy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Around a shot that does more damage.
export function drawPowerShotGlow(
  ctx: CanvasRenderingContext2D,
  { x, y }: { x: number; y: number },
): void {
  ctx.save();
  ctx.fillStyle = PICKUP_COLORS.damage;
  ctx.strokeStyle = "#ffd84d";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
