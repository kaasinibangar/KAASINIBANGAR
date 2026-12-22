(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.musicVolume = 0.65;
      this.sfxVolume = 0.8;
      this.muted = false;
      this.initialized = false;
      this.lastOffbeatStep = -1;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.initialized = true;
        this.applyVolumes();
      } catch (e) {
        // Audio unavailable; gameplay continues cleanly without audio
        this.initialized = false;
      }
    }

    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMusicVolume(val01) {
      this.musicVolume = Math.max(0, Math.min(1, val01));
      this.applyVolumes();
    }

    setSfxVolume(val01) {
      this.sfxVolume = Math.max(0, Math.min(1, val01));
      this.applyVolumes();
    }

    setMuted(muted) {
      this.muted = !!muted;
      this.applyVolumes();
    }

    applyVolumes() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.015);
      this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.48, now, 0.015);
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.55, now, 0.015);
    }

    resetMusicSteps() {
      this.lastOffbeatStep = -1;
    }

    /**
     * Triggered synchronously from the central BeatClock so music never drifts.
     */
    onBeat(beatIndex, levelIndex) {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      // Kick drum on every beat
      this._playKick(now);

      // Beat pulse tick
      this._playBeatTick(now, beatIndex % 4 === 0);

      // Snare on beats 2 & 4
      if (beatIndex % 2 === 1) {
        this._playSnare(now);
      }

      // Synthwave bassline progression
      const bassPatternL1 = [55.0, 55.0, 65.41, 73.42, 55.0, 55.0, 82.41, 65.41];
      const bassPatternL2 = [65.41, 65.41, 77.78, 87.31, 98.0, 87.31, 77.78, 58.27];
      const pat = levelIndex === 1 ? bassPatternL2 : bassPatternL1;
      const bassFreq = pat[beatIndex % pat.length];
      this._playBass(now, bassFreq, levelIndex === 1 ? 0.24 : 0.3);

      // Arpeggio synth accent
      const arpNotesL1 = [220, 261.63, 329.63, 392.0, 329.63, 261.63, 293.66, 392.0];
      const arpNotesL2 = [261.63, 311.13, 392.0, 466.16, 523.25, 466.16, 392.0, 349.23];
      const arp = levelIndex === 1 ? arpNotesL2 : arpNotesL1;
      this._playSynthNote(now, arp[beatIndex % arp.length], 0.14, 'triangle', 0.16);
    }

    /**
     * Called each frame with beat clock to fire crisp off-beat hi-hats & driving arps.
     */
    updateOffbeat(beatClock, levelIndex) {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const stepIndex = Math.floor(beatClock.elapsed / (beatClock.beatDuration * 0.5));
      if (stepIndex > this.lastOffbeatStep) {
        this.lastOffbeatStep = stepIndex;
        if (stepIndex % 2 === 1) {
          const now = this.ctx.currentTime;
          this._playHiHat(now, levelIndex === 1 ? 0.12 : 0.08);
          if (levelIndex === 1) {
            const highArp = [523.25, 622.25, 783.99, 698.46];
            this._playSynthNote(now, highArp[stepIndex % highArp.length], 0.08, 'sine', 0.09);
          }
        }
      }
    }

    _playKick(t) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      gain.gain.setValueAtTime(0.85, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.17);
    }

    _playSnare(t) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.09);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.11);
    }

    _playHiHat(t, vol = 0.09) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(6200, t);
      osc.frequency.exponentialRampToValueAtTime(3400, t + 0.03);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.04);
    }

    _playBass(t, freq, duration) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.exponentialRampToValueAtTime(160, t + duration);

      gain.gain.setValueAtTime(0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    }

    _playSynthNote(t, freq, duration, type = 'triangle', vol = 0.15) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + duration + 0.01);
    }

    _playBeatTick(t, accent) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 880 : 660, t);
      gain.gain.setValueAtTime(accent ? 0.13 : 0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.05);
    }

    playJump() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.13);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }

    playLand(rating) {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = rating === 'PERFECT' ? 520 : rating === 'GOOD' ? 380 : 180;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, t + 0.09);
      gain.gain.setValueAtTime(rating === 'PERFECT' ? 0.25 : 0.17, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.11);
    }

    playPlatformPulse() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, t);
      osc.frequency.exponentialRampToValueAtTime(1120, t + 0.07);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.09);
    }

    playCheckpoint() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + i * 0.055);
        gain.gain.setValueAtTime(0.2, t + i * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.2);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t + i * 0.055);
        osc.stop(t + i * 0.055 + 0.22);
      });
    }

    playHit() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.26);
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    }

    playVictory() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const start = t + i * 0.085;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.25, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.4);
      });
    }

    playGameOver() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const notes = [392.0, 349.23, 293.66, 220.0];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        const start = t + i * 0.12;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.2, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.32);
      });
    }
  }

  Pulse.AudioEngine = AudioEngine;
})(window);
