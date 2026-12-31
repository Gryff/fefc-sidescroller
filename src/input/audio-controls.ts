import type { GameAudio } from "../audio";

export function setupAudioControls(
  audio: GameAudio,
  button: HTMLButtonElement,
  isPaused: () => boolean,
): void {
  // A key press or tap on the pause screen must not bring the sound back.
  // Resuming the game does that.
  function resumeUnlessPaused(): void {
    if (!isPaused()) audio.resume();
  }

  // Browsers only allow sound after a user gesture. These listeners stay for
  // good, because a resume can fail and iOS can interrupt audio at any time.
  for (const type of ["keydown", "touchend", "click"]) {
    window.addEventListener(type, resumeUnlessPaused, { capture: true });
  }

  // The page may have been opened in a background tab.
  if (document.hidden) audio.suspend();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) audio.suspend();
    else resumeUnlessPaused();
  });

  function updateLabel(): void {
    button.textContent = audio.isMuted() ? "Sound off" : "Sound on";
  }

  function toggle(): void {
    audio.toggleMuted();
    updateLabel();
  }

  window.addEventListener("keydown", (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "m") toggle();
  });

  // Not `click`: browsers send none for a second finger, so it would fail while
  // the joystick is held.
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault(); // keeps focus off the button
    toggle();
  });

  updateLabel();
}
