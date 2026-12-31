# Audio Plan

Sound effects and looping music, using Web Audio and no dependencies. **Status: implemented.** See "Deviations" for what differs from the approved plan.

## What changed from the first draft and why

| First draft | Now | Why |
|---|---|---|
| Download assets from freesound.org and opengameart.org | A committed script generates original WAV files | The sites are not reachable from the build environment, and downloads need licence checks. |
| `.mp3` files | `.wav` files | WAV has no encoder padding, which can leave a gap in a loop. The script can also write it without an encoder. |
| Systems call `audio.playSfx()` through `gameCtx` | Systems return events and the game loop plays the sounds | Systems and their tests stay free of audio. `updateHealthDamage` and `updatePickups` already return events. |
| Hit sound in `projectile-hits.ts` | `updateHealthDamage` | That file no longer exists. |
| Landing detected inside `updatePlatformCollision` | Time in the air, measured after `resolveWorldGround` | Platform collision never sees landings on the floor, and it clears `grounded` every tick. See "Landing". |
| Boot waits for `loadAudio()` | `createAudio()` returns at once and loads in the background | A slow or failed download must not delay or stop the game. |
| Unlock once, with `{ once: true }` | Listeners stay for the life of the page | If the first resume fails, a one-shot listener is already gone. iOS can also interrupt audio later. |
| Unlock on `touchstart` or `pointerdown` | Unlock on `keydown`, `touchend` and `click` | A touch only counts as user activation when the finger lifts. |
| `stopMusic()`, two gain buses, volume setters | One music channel, a volume constant per sound, one master gain | Nothing would call the setters, and per-sound volumes make replacement recordings easy to balance. |
| Overlapping shots "are what we want" | At most one of each sound every 80 ms | Holding Space fires on every key repeat, about 30 times a second. |
| Mute left open | M key, on-screen button, saved choice | Players of web games expect it. |
| No win, lose, coin, health or jump sounds | Added | Those events now exist, or were missed. |

Out of scope: positional audio, music per level, volume sliders.

## Deviations
Small additions made during implementation. The text below includes them.

- **Noise is reseeded for each sound.** With one shared sequence, deleting a sound from the script would have changed the noise in other files.
- **Audio is suspended at startup if the page is already hidden.** Otherwise a browser that allows autoplay could start the music in a background tab.
- **The button ignores the right and middle mouse buttons.**
- **`createAudio()` runs after every image has loaded, not just before the input setup.** The browser opens about 6 connections per host over HTTP/1.1. With a 10 s delay on the sound files, sounds held all of them and the first frame took 10 s to appear.
- **The coin and win tunes were replaced.** The coin used the two pitches of the Super Mario coin (B5, E6), and the win jingle began with the "Charge!" fanfare (G C E G, E G). The lose jingle gained a C, the note that makes it minor.
- **Volumes were rebalanced by measured loudness.** The win jingle was 8 dB louder than the music it replaced, and held shooting was 5 dB louder than the music. These are now 4 dB and 3 dB. See "Loudness".

- **Pause was added later.** The level music starts when the player starts the game, not at boot, and pausing suspends all sound. See `src/screen-actions.ts`.

## Sounds

| Sound | Trigger | Volume |
|---|---|---|
| `shoot` | a projectile is spawned | 0.25 |
| `enemyHit` | a projectile hits a walker, killing it or not | 0.4 |
| `bossHit` | a projectile hits the boss, including the last hit | 0.45 |
| `playerHurt` | the player loses health, including the last hit | 0.5 |
| `jump` | jump impulse applied | 0.2 |
| `land` | the player lands after at least 100 ms in the air | 0.25 |
| `coin` | coin collected | 0.3 |
| `health` | health pickup collected | 0.3 |
| `powerUp` | speed or damage pickup collected | 0.2 |

Music is one channel: starting a track fades out the previous one over 150 ms.

| Track | When | Loops | Volume |
|---|---|---|---|
| `level` | leaving the start screen, and at the start of every level or restart (from the beginning) | yes | 0.4 |
| `won` | win | no, then silence | 0.4 |
| `lost` | loss | no, then silence | 0.45 |

- The jingles are tracks, not effects, so an early restart cuts them off instead of playing the level music over them.
- Restart has no sound of its own; the music starting again is the feedback.
- If a restart or the next level fails to load, the overlay returns and the music stays off.

## Design

### Assets: generated files
`scripts/generate-audio.mjs` is a plain Node script with no dependencies. It synthesises every sound and writes 16-bit mono 22.05 kHz WAV files to `public/audio/`. The script and the files are both committed. The build does not run it.

Synthesis at runtime was rejected. It would save about 1.5 MB of downloads, but it adds synthesis code to the game, runs on the player's main thread, and would need a second code path for real recordings.

- **To swap in a recording:** put the file in `public/audio/`, then change its `url` and `volume` in `src/audio.ts`. Any format the browser decodes will work. Delete its entry from the script, or the next run writes the old file again.
- **Same output every run:** noise comes from a seeded generator, not `Math.random`. The seed is reset for each sound, so removing one does not change the others.
- **Levels:** every file is normalised to a peak of 0.9. The script throws if a file is near silent, peaks above 0.95, or does not start and end near zero.

**Music:** original, 16 bars of 4/4 at 128 BPM, exactly 30 s. It has a melody, a bass line, an arpeggio and light drums. The chords are Am F C G, Am F G Am, Dm Am F C, Dm F G E; the last chord leads back to the first. The only note outside A minor is the G#, which belongs to that E chord.

**Jingles:** win climbs in C major (C E D F E G C). Lose falls through A minor (A G# E C A). When changing a tune, check that it is not a known one.

**Loop seam:** every note must start at zero, and end at zero no later than the last sample. This matters because the browser resamples the file to the device rate, which distorts the first and last samples. A continuous tone that loops perfectly in the file clicked after resampling: the jump at the seam was 0.24, against a normal step of 0.014. With notes that start and end at zero, the track has a seam step of 0.007 (its largest normal step is 0.14) and 0.2 ms of quiet.

### `src/audio.ts`
```ts
export interface GameAudio {
  playSfx(name: SfxName): void;
  playMusic(name: MusicName): void;
  resume(): void;
  suspend(): void;
  isMuted(): boolean;
  toggleMuted(): void;
}
export function createAudio(): GameAudio; // synchronous, never throws
```

Two `as const` tables, `SFX` and `MUSIC`, hold `url` and `volume` (plus `loop` for music). `SfxName` and `MusicName` are their keys.

Signal path: source → volume gain → master gain (0 when muted) → `DynamicsCompressorNode` with default settings → destination.

- **No `AudioContext`:** construct it in a `try`. On failure, warn once and return an object whose playback methods do nothing. Mute still toggles and saves.
- **Loading:** fetch and decode each file separately, each with its own `catch` that warns. One missing file silences one sound. Vite answers an unknown path with `index.html` and status 200, so the decode error must be caught too.
- **`playSfx`** does nothing if the context is not `running`, the sound is not loaded, or it last played under 80 ms ago by `ctx.currentTime`. The `running` check matters: sounds started while suspended would all play together on resume.
- **`playMusic`** records the wanted track, fades out the current one, and starts the new one if it is loaded. Otherwise the track starts when its load finishes, provided it is still wanted. It may be called before unlock: a source started on a suspended context begins when the context resumes.
- **`resume`** always calls `ctx.resume()` and ignores rejection. Do not skip it when `state` is `"running"`: a suspend still in progress reads as running, and the game would stay silent.
- **Mute** changes only the master gain, with `setTargetAtTime` to avoid a click. Music keeps its place.
- **Saved choice:** `localStorage` key `fefc-muted`, `"1"` or `"0"`. Merely reading `window.localStorage` can throw, so wrap both the read and the write. Default is not muted.

### `src/input/audio-controls.ts`
`setupAudioControls(audio, button, isPaused)` registers everything once. While the game is paused, none of it resumes the sound; `advance()` in `src/screen-actions.ts` does that when the player resumes.

- `keydown`, `touchend` and `click` on `window`, in the capture phase: `audio.resume()`. Never removed.
- `visibilitychange`: `suspend()` when hidden, `resume()` when visible. Also `suspend()` at startup if the page is already hidden. If the browser refuses, the next gesture resumes.
- M toggles mute in every phase. Use `event.key`, since M is a mnemonic and moves with the keyboard layout. Ignore repeats and presses with Ctrl, Cmd or Alt.
- The button toggles on `pointerdown` (main button only), with `preventDefault()`. A `click` handler fails while another finger holds the joystick: Chromium sends no `click` for a second finger. `preventDefault()` also keeps focus off the button, so Space and Enter cannot press it.
- The label is `Sound on` or `Sound off`, set at startup and after each toggle.

The button is a DOM element, not drawn on the canvas. That needs no hit testing, works for mouse and touch, and stays available over every screen.

The first shot may be silent if that key press is also what unlocks audio: it plays on the next tick, and the context may not be running yet. On touch, sound starts when the first finger lifts, so a player who holds the joystick hears nothing until then. Both are accepted.

### Landing
After `resolveWorldGround`, `grounded` is reliable: running `updatePhysics`, `updatePlatformCollision` and `resolveWorldGround` for 300 ticks on the floor and on a platform showed no flicker, at frame rates from 10 to 240 fps. A plain "was in the air, now grounded" check still misfires twice:
- on the first tick after a spawn, because `grounded` starts empty;
- on a platform after any tick with a zero delta, which includes the first tick of the game.

So count air time instead. `updateLanding(world, delta)` adds `delta` to the player's `airborne` component while the player is not grounded. Once grounded, it removes the component and returns true if the count had reached 100 ms. In simulated runs this counted every landing and gave no false ones. A restart starts with a new `World`, so nothing carries over.

### Clipping
Measured in Chromium with `OfflineAudioContext`, using the volumes above:

| Mix | Peak without compressor | Peak with |
|---|---|---|
| Music alone | 0.36 | 0.46 |
| Boss fight with Space held | 1.12 | 0.88 |
| Every effect and the win jingle at the same instant | 1.80 | 1.05 |

The last row would clip, but cannot happen in play: a jump and a landing never share a tick. The compressor raises quiet passages slightly, which is why music alone peaks higher with it.

### Loudness
Measured after the compressor with ffmpeg's `ebur128`, in LUFS. "Loudest" is the loudest 400 ms, so sounds much shorter than that seem louder to the ear than the figure suggests.

| Sound | Average | Loudest |
|---|---|---|
| Music | -24.6 | -21.2 |
| Win, lose | -20.4, -20.5 | -17.4, -18.2 |
| `playerHurt` | | -20.1 |
| `coin`, `health` | | -20.9, -19.8 |
| `bossHit`, `enemyHit` | | -24.5, -26.7 |
| `jump`, `shoot`, `land` | | -26.7, -28.1, -29.9 |
| Space held, without music | -21.8 | -21.3 |

Volumes were balanced by measurement, not by ear.

## Changes by file

- **`scripts/generate-audio.mjs`**, **`public/audio/*.wav`** (new): `shoot`, `enemy-hit`, `boss-hit`, `player-hurt`, `jump`, `land`, `coin`, `health`, `power-up`, `win`, `lose`, `level-1`.
- **`src/audio.ts`**, **`src/input/audio-controls.ts`** (new): as above.
- **`src/systems/landing.ts`** (new): `updateLanding(world: World, delta: number): boolean`.
- **`src/components/components.ts`**, **`src/ecs/world.ts`**: the `airborne` store, `{ ms }` per entity.
- **`src/types.ts`**: `audio: GameAudio` in `GameContext`.
- **`src/config.ts`**: `LANDING = { minAirMs: 100 }`.
- **`src/systems/physics.ts`**: `updatePhysics` returns `{ playerJumped: boolean }`.
- **`src/game-events.ts`**: the `GameEvent` union that systems return, and `soundFor(event)`, which maps each event to its sound.
- **`src/systems/health-damage.ts`**: return a `hit` event per hit. Read `bossTag` before `destroyEntity`. The player is hit only when health is lost, not during i-frames.
- **`src/systems/pickups.ts`**: return a `pickup` event per collected item, including a coin worth 0.
- **`src/systems/firing.ts`**: turn `input.fire` into a projectile and a `shot` event. The input handlers only set `input.fire`.
- **`src/game-loop.ts`**: play the sounds of the tick's events in one place, each at most once per tick, and call `audio.playMusic(outcome)` next to `endGame` (track names match the outcomes). `updateMovement` in `src/systems/movement.ts` calls `updateLanding` after `resolveWorldGround`.
- **`src/main.ts`**:
  - Call `loadAssets()`, then `createAudio()` and `setupAudioControls`, then set up the input. By then every image has loaded, so slow sounds cannot hold it up.
- **`src/screen-actions.ts`**: `playMusic("level")` on start, and after `enterNextLevel` resolves if `state.phase === "playing"`. `suspend()` on pause and `resume()` on resuming.
- **`index.html`**: `<button id="soundButton" type="button" tabindex="-1">`, fixed at the top right, at least 44 px high, with `touch-action: manipulation`.

## Tests (vitest, no DOM)

Stub `AudioContext`, `fetch` and `localStorage` with `vi.stubGlobal`.

`audio.test.ts`
- No `AudioContext`, or a constructor that throws: every method is safe, and mute still toggles.
- One failed fetch and one failed decode: other sounds still play.
- `playSfx`: silent while suspended; a second call within 80 ms is dropped and a later one plays; different sounds do not block each other.
- `playMusic` before loading starts once loaded; if a different track was requested meanwhile, only that one starts.
- `playMusic` stops the previous track; `level` loops and the jingles do not.
- A rejected `resume()` causes no unhandled rejection, and a later call tries again.
- Mute: starts from the saved value, sets the master gain, saves; works when `localStorage` throws.

`audio-controls.test.ts`: with fake targets, M toggles once and ignores repeats and Ctrl/Cmd/Alt; a second gesture still resumes after a failed first one; hiding suspends and showing resumes; starting hidden suspends; nothing resumes while paused; the button ignores a right click.

`landing.test.ts`: silent on spawn, while standing, and after a one-tick gap; true once after a real fall, on the floor and on a platform.

`game-loop.test.ts`: with rendering mocked, each event plays its sound, and each outcome its jingle, once.

Existing files
- `health-damage.test.ts`: cases for the `hit` events, including i-frames and killing hits.
- `pickups.test.ts` and `physics.test.ts`: cases for the new return values.

## Browser checklist

Launch Chromium with `--autoplay-policy=document-user-activation-required`. Playwright's `page.evaluate` counts as a user gesture and unlocks audio, so for the unlock checks inject code with `addInitScript` and read results from the console. To measure the output, wrap `AudioContext` in an init script and attach an `AnalyserNode` to the compressor. Read exactly `fftSize` samples; a shorter read returns the oldest ones.

**Files** (`OfflineAudioContext`, at 44.1 and 48 kHz)
1. Every file decodes, is not silent, and peaks below 1.
2. Music lasts 30 s. Render 31 s looped: the largest step within 50 samples of the seam is no bigger than elsewhere, with under 5 ms of quiet.
3. The boss fight mix in "Clipping", through the compressor, stays below 1.

**In the game**
4. Before any gesture the context is suspended. The key press that starts the game starts the music. On touch, lifting the finger from START does.
5. Each event in the tables plays its sound once. Record `AudioBufferSourceNode.start` calls and compare them with the game events.
6. Holding Space for 3 s plays at most 13 `shoot` sounds a second, and the output stays below 1.
7. Standing still for 10 s, on the floor and on a platform, plays no `land`.
8. Win and lose: level music stops and the jingle plays once. Restart during the jingle: only level music remains. Five restarts leave one looping source.
9. Mute with M and with the button: output falls to 0. Check during play, on the overlay, after a reload, and with another finger on the joystick. Space still fires afterwards and does not toggle mute.
10. Hidden tab during play: the game pauses and the context suspends. Visible again: both stay so until the player resumes. On the other screens, the sound continues once visible. Playwright always reports pages as visible; use headed Chromium and raw CDP to switch tabs.
11. Block `/audio/*`; delay it by 10 s; remove `AudioContext`; make `localStorage` throw. Each time the game starts as fast as usual and can be played, with no uncaught errors. Delay the files in a real server: a delay added with Playwright's `route` leaves the browser's connections free and hides the problem.
12. The button does not cover the score, RESTART or the touch controls at 320x568 and 568x320.

Automation cannot check how it sounds, or behaviour on iOS and Safari. Those need a person with a real device. On iPhones the silent switch may mute the game.
