// Small sounds (made with Web Audio, no file to load) and vibrations at the key moments of a
// round. Browsers only allow sound after a touch, so `unlockAudio` is called on the first one.
const KEY = 'paris-villa-muted';

const stored = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export const sound = $state({ muted: stored() });

export function toggleMute(): void {
  sound.muted = !sound.muted;
  try {
    localStorage.setItem(KEY, sound.muted ? '1' : '0');
  } catch {
    /* private browsing: the choice lasts until reload */
  }
}

let ctx: AudioContext | null = null;
let unlocked = false;

export function unlockAudio(): void {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    if (!unlocked) {
      // iOS Safari needs a (silent) sound played inside the touch.
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 22050);
      src.connect(ctx.destination);
      src.start(0);
      unlocked = true;
    }
  } catch {
    /* no audio: the game goes on without it */
  }
}

function notes(seq: [freq: number, at: number][], dur = 0.14, gain = 0.07, type: OscillatorType = 'triangle'): void {
  if (!ctx || sound.muted) return;
  const t0 = ctx.currentTime;
  for (const [f, at] of seq) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(gain, t0 + at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0 + at);
    osc.stop(t0 + at + dur + 0.03);
  }
}

function buzz(pattern: number | number[]): void {
  if (sound.muted) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}

export type Cue = 'turn' | 'go' | 'win' | 'lose' | 'broke' | 'tick' | 'midnight' | 'draw';

export function cue(name: Cue): void {
  unlockAudio();
  switch (name) {
    case 'turn':
      notes([[660, 0], [880, 0.1]]);
      buzz(180);
      break;
    case 'draw':
      notes([[392, 0], [494, 0.08], [587, 0.16], [784, 0.26]], 0.12);
      break;
    case 'go':
      notes([[523, 0], [659, 0.1], [784, 0.2], [1046, 0.32]], 0.16);
      buzz([120, 50, 120]);
      break;
    case 'win':
      notes([[659, 0], [784, 0.09], [1046, 0.18], [1318, 0.3]], 0.18);
      buzz([80, 40, 80, 40, 160]);
      break;
    case 'lose':
      notes([[392, 0], [311, 0.12], [247, 0.26]], 0.2);
      buzz(280);
      break;
    case 'broke':
      notes([[196, 0], [175, 0.18]], 0.24, 0.08);
      buzz([200, 90, 200]);
      break;
    case 'tick':
      notes([[880, 0]], 0.07, 0.05, 'square');
      break;
    case 'midnight':
      notes([[523, 0], [659, 0.15], [784, 0.3], [1046, 0.45], [784, 0.6], [1046, 0.75], [1318, 0.95]], 0.3, 0.08);
      buzz([200, 80, 200, 80, 400]);
      break;
  }
}
