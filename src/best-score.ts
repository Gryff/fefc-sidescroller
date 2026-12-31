import type { BestScore, GameState } from "./types";

const BEST_KEY = "fefc-best-score";

// Anything but a whole number of one to six digits is junk and counts as no
// best score. Reading `localStorage` itself can throw when storage is blocked.
function readBest(): number {
  try {
    const saved = localStorage.getItem(BEST_KEY) ?? "";
    return /^[1-9]\d{0,5}$/.test(saved) ? Number(saved) : 0;
  } catch {
    return 0;
  }
}

function writeBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // The best score still holds until the page is closed.
  }
}

// A run starts whenever level 1 does, with a score of 0.
export function bestForNewRun(score = readBest()): BestScore {
  return { score, toBeat: score, beaten: false };
}

// Call once when a level ends. A loss counts too. Only a best score from before
// this run can be beaten, so a first run never claims a record against itself.
export function recordScore(state: GameState): void {
  const { score, best } = state;
  // Another tab may have saved a higher one.
  const previous = Math.max(best.score, readBest());
  const higher = score > previous;
  state.best = {
    score: higher ? score : previous,
    toBeat: best.toBeat,
    beaten: higher && best.toBeat > 0,
  };
  if (higher) writeBest(score);
}
