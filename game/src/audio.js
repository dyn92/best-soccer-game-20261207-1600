// All sound is synthesised with the Web Audio API — no audio files, no
// network. A kick thump, a pass blip, the referee's whistle, a goal cheer
// built from crowd noise and a little rising melody, and a UI click.
export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    crowdGain: null,
    crowdOn: false,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return audio.ctx;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audio.ctx = new Ctx();
    } catch {
      return null;
    }
    return audio.ctx;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    const ctx = ensure();
    if (!ctx || audio.muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, when = 0, filterFreq = 1200) {
    const ctx = ensure();
    if (!ctx || audio.muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
  }

  return {
    get muted() {
      return audio.muted;
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.crowdGain) audio.crowdGain.gain.value = audio.muted ? 0 : 0.035;
      return audio.muted;
    },
    unlock() {
      ensure();
    },
    click() {
      tone(660, 0.07, 'triangle', 0.12);
    },
    kick(power) {
      tone(150, 0.1, 'sine', 0.25 + 0.2 * power, 0, 55);
      noise(0.06, 0.12 + 0.15 * power, 0, 900);
    },
    pass() {
      tone(520, 0.07, 'triangle', 0.1, 0, 760);
    },
    bounce() {
      tone(220, 0.05, 'sine', 0.08, 0, 140);
    },
    whistle(long) {
      // A pea whistle: two close tones beating against each other.
      for (const f of [2350, 2480]) {
        tone(f, long ? 0.9 : 0.35, 'square', 0.045, 0);
        if (long) tone(f, 0.9, 'square', 0.045, 1.0);
      }
    },
    goalCheer() {
      noise(1.6, 0.22, 0, 1400);
      noise(1.2, 0.14, 0.15, 2400);
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, 0.1 + i * 0.09));
    },
    crowdBed(on) {
      const ctx = ensure();
      if (!ctx) return;
      if (on && !audio.crowdOn) {
        audio.crowdOn = true;
        const len = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.value = audio.muted ? 0 : 0.035;
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start();
        audio.crowdGain = gain;
        audio.crowdSrc = src;
      } else if (!on && audio.crowdOn) {
        audio.crowdOn = false;
        try {
          audio.crowdSrc.stop();
        } catch {
          // Already stopped.
        }
        audio.crowdGain = null;
        audio.crowdSrc = null;
      }
    },
  };
}
