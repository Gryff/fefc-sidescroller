export function createCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.getElementById("gameCanvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('The page has no <canvas id="gameCanvas"> element');
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw on a 2D canvas");

  const resizeCanvas = (): void => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    // Setting the size resets the context, which turns smoothing back on.
    ctx.imageSmoothingEnabled = false;
  };

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  return { canvas, ctx };
}
