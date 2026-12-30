import { computeView, type View } from "./view";

// `view` is updated in place when the window changes size, so read it when
// needed instead of copying values out of it. The context is scaled so that
// everything is drawn in CSS pixels, at the screen's full resolution.
export function createCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  view: View;
} {
  const canvas = document.getElementById("gameCanvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('The page has no <canvas id="gameCanvas"> element');
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw on a 2D canvas");

  const view = computeView(window.innerWidth, window.innerHeight);

  const resizeCanvas = (): void => {
    Object.assign(view, computeView(window.innerWidth, window.innerHeight));
    canvas.style.width = `${view.width}px`;
    canvas.style.height = `${view.height}px`;
    // Setting the size resets the context, scale and smoothing included.
    canvas.width = Math.round(view.width * window.devicePixelRatio);
    canvas.height = Math.round(view.height * window.devicePixelRatio);
    ctx.scale(canvas.width / view.width, canvas.height / view.height);
    ctx.imageSmoothingEnabled = false;
  };

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  return { canvas, ctx, view };
}
