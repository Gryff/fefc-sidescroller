import type { ScreenActions } from "../screen-actions";

// Pauses when the player leaves. Coming back does not resume.
export function setupAutoPause(actions: ScreenActions): void {
  window.addEventListener("blur", () => actions.pause());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) actions.pause();
  });
}
