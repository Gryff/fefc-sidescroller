import { VIEW } from "../config";

// How the level and the on-screen controls fit the window. The level is drawn
// `zoom` times its own size; the HUD, controls and overlay are drawn in CSS
// pixels and ignore the zoom.
export interface View {
  width: number; // CSS pixels
  height: number;
  zoom: number;
  worldWidth: number; // how much of the level is visible, in world units
  groundY: number; // from the top of the view to world y = 0, in world units
}

// A window too short for a jump from a platform shows the level smaller.
export function computeView(width: number, height: number): View {
  // At least 1 px, as a hidden window can report 0.
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const zoom = Math.min(1, h / VIEW.minWorldHeight);
  return {
    width: w,
    height: h,
    zoom,
    worldWidth: w / zoom,
    groundY: h / zoom - VIEW.groundOffset,
  };
}
