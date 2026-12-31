// Volumes are for files normalised to a 0.9 peak.
const SFX = {
  shoot: { url: "/audio/shoot.wav", volume: 0.25 },
  enemyHit: { url: "/audio/enemy-hit.wav", volume: 0.4 },
  bossHit: { url: "/audio/boss-hit.wav", volume: 0.45 },
  playerHurt: { url: "/audio/player-hurt.wav", volume: 0.5 },
  jump: { url: "/audio/jump.wav", volume: 0.2 },
  land: { url: "/audio/land.wav", volume: 0.25 },
  coin: { url: "/audio/coin.wav", volume: 0.3 },
  health: { url: "/audio/health.wav", volume: 0.3 },
  powerUp: { url: "/audio/power-up.wav", volume: 0.2 },
} as const;

// One track plays at a time, so the jingles are tracks that do not loop.
const MUSIC = {
  level: { url: "/audio/level-1.wav", volume: 0.4, loop: true },
  won: { url: "/audio/win.wav", volume: 0.4, loop: false },
  lost: { url: "/audio/lose.wav", volume: 0.45, loop: false },
} as const;

// Holding Space fires on every key repeat, about 30 times a second.
const SFX_MIN_GAP_S = 0.08;
const MUSIC_FADE_S = 0.15;
const MUTED_KEY = "fefc-muted";

export type SfxName = keyof typeof SFX;
export type MusicName = keyof typeof MUSIC;

export interface GameAudio {
  playSfx(name: SfxName): void;
  playMusic(name: MusicName): void;
  resume(): void;
  suspend(): void;
  isMuted(): boolean;
  toggleMuted(): void;
}

// Reading `localStorage` itself can throw when storage is blocked.
function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {
    // The choice still holds until the page is closed.
  }
}

// Returns at once; sounds load in the background and are silent until loaded.
export function createAudio(): GameAudio {
  let muted = readMuted();
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
  } catch (error) {
    console.warn("Audio unavailable", error);
    return {
      playSfx: () => {},
      playMusic: () => {},
      resume: () => {},
      suspend: () => {},
      isMuted: () => muted,
      toggleMuted() {
        muted = !muted;
        writeMuted(muted);
      },
    };
  }

  // source → volume → master (mute) → compressor (stops stacked sounds clipping)
  const master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);

  const buffers = new Map<string, AudioBuffer>();
  const lastPlayed = new Map<SfxName, number>();
  let wanted: MusicName | null = null;
  let current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  function start(buffer: AudioBuffer, volume: number, loop: boolean) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(master);
    source.start();
    return { source, gain };
  }

  function startWantedMusic(): void {
    if (!wanted || current) return;
    const { url, volume, loop } = MUSIC[wanted];
    const buffer = buffers.get(url);
    if (buffer) current = start(buffer, volume, loop);
  }

  async function load(url: string): Promise<void> {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      buffers.set(url, await ctx.decodeAudioData(await response.arrayBuffer()));
      startWantedMusic();
    } catch (error) {
      console.warn(`Sound not loaded: ${url}`, error);
    }
  }
  for (const { url } of [...Object.values(SFX), ...Object.values(MUSIC)]) {
    void load(url);
  }

  // A refused resume or suspend is harmless: the next gesture tries again.
  const ignore = (): void => {};

  return {
    playSfx(name) {
      // Sounds started while suspended would all play at once on resume.
      if (ctx.state !== "running") return;
      const buffer = buffers.get(SFX[name].url);
      const last = lastPlayed.get(name) ?? -Infinity;
      if (!buffer || ctx.currentTime - last < SFX_MIN_GAP_S) return;
      lastPlayed.set(name, ctx.currentTime);
      start(buffer, SFX[name].volume, false);
    },
    // Restarts the track if it is already playing. May be called before unlock
    // or load: the track starts when both are done.
    playMusic(name) {
      if (current) {
        const now = ctx.currentTime;
        const { source, gain } = current;
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + MUSIC_FADE_S);
        source.stop(now + MUSIC_FADE_S);
        current = null;
      }
      wanted = name;
      startWantedMusic();
    },
    // No state check: a suspend that has not finished still reads "running".
    resume: () => void ctx.resume().catch(ignore),
    suspend: () => void ctx.suspend().catch(ignore),
    isMuted: () => muted,
    toggleMuted() {
      muted = !muted;
      master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.01);
      writeMuted(muted);
    },
  };
}
