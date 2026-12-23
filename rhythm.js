(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  class BeatClock {
    constructor(bpm = 90) {
      this.bpm = bpm;
      this.beatDuration = 60 / bpm;
      this.elapsed = 0;
      this.totalBeats = 0;
      this.beatPhase = 0;
      this.barBeat = 1;
      this.beatJustTriggered = false;
      this.beatPulseAlpha = 0;
    }

    setBpm(bpm) {
      const prevDuration = this.beatDuration || 60 / 90;
      const currentBeats = this.elapsed / prevDuration;
      this.bpm = Math.max(30, Math.min(240, bpm));
      this.beatDuration = 60 / this.bpm;
      if (this.elapsed > 0) {
        this.elapsed = currentBeats * this.beatDuration;
      }
    }

    reset(startBeat = 0) {
      this.elapsed = startBeat * this.beatDuration;
      this.totalBeats = Math.floor(this.elapsed / this.beatDuration);
      this.beatPhase = 0;
      this.barBeat = (this.totalBeats % 4) + 1;
      this.beatJustTriggered = true;
      this.beatPulseAlpha = 1;
    }

    /**
     * Advance the central beat clock using fixed simulation dt.
     * Guarantees deterministic synchronization across all frame rates.
     */
    update(dt) {
      const prevBeat = this.totalBeats;
      this.elapsed += dt;
      const exactBeats = this.elapsed / this.beatDuration;
      this.totalBeats = Math.floor(exactBeats);
      this.beatPhase = exactBeats - this.totalBeats;
      this.barBeat = (this.totalBeats % 4) + 1;

      if (this.totalBeats > prevBeat) {
        this.beatJustTriggered = true;
        this.beatPulseAlpha = 1;
      } else {
        this.beatJustTriggered = false;
        this.beatPulseAlpha = Math.max(0, this.beatPulseAlpha - dt * 3.4);
      }
    }

    /**
     * Evaluates a platform's exact rhythmic state from the central BeatClock.
     * Collision and rendering both read this exact output.
     */
    getPatternState(patternDef, beatOffset = 0) {
      if (!patternDef || patternDef.type === 'always') {
        return {
          isActive: true,
          isAnticipating: false,
          anticipation: 0,
          isWarning: false,
          warning: 0,
          beatsUntilActive: 0,
          cycleBeat: 0,
          period: 1,
        };
      }

      const period = patternDef.period || 2;
      const activeBeats = patternDef.activeBeats || [0];
      const offsetBeats = (patternDef.phaseOffset || 0) + beatOffset;

      const shiftedExact = Math.max(0, this.elapsed / this.beatDuration - offsetBeats);
      const shiftedBeat = Math.floor(shiftedExact);
      const phase = shiftedExact - shiftedBeat;
      const cycleBeat = ((shiftedBeat % period) + period) % period;
      const nextCycleBeat = (cycleBeat + 1) % period;

      const isActive = activeBeats.indexOf(cycleBeat) !== -1;
      const isNextActive = activeBeats.indexOf(nextCycleBeat) !== -1;

      // Warning during last 32% of final active beat before turning off
      const isWarning = isActive && !isNextActive && phase >= 0.68;
      const warning = isWarning ? (phase - 0.68) / 0.32 : 0;

      // Anticipation during last 50% of inactive beat right before activating
      const isAnticipating = !isActive && isNextActive && phase >= 0.5;
      const anticipation = isAnticipating ? (phase - 0.5) / 0.5 : 0;

      let beatsUntilActive = 0;
      if (!isActive) {
        for (let step = 1; step <= period; step++) {
          if (activeBeats.indexOf((cycleBeat + step) % period) !== -1) {
            beatsUntilActive = step;
            break;
          }
        }
      }

      return {
        isActive,
        isAnticipating,
        anticipation,
        isWarning,
        warning,
        beatsUntilActive,
        cycleBeat,
        period,
      };
    }

    /**
     * Evaluate timing quality relative to nearest beat boundary.
     */
    evaluateTiming(platformJustActivatedRecently = false) {
      const distBeats = Math.min(this.beatPhase, 1 - this.beatPhase);
      const distMs = distBeats * this.beatDuration * 1000;

      if (distMs <= 115 || (platformJustActivatedRecently && this.beatPhase <= 0.32)) {
        return { rating: 'PERFECT', scoreBonus: 150, accuracyWeight: 1.0 };
      }
      if (distMs <= 210 || (platformJustActivatedRecently && this.beatPhase <= 0.55)) {
        return { rating: 'GOOD', scoreBonus: 90, accuracyWeight: 0.7 };
      }
      return { rating: 'ON BEAT', scoreBonus: 50, accuracyWeight: 0.45 };
    }
  }

  /**
   * Standard pattern presets used by platforms & HUD preview lanes.
   */
  Pulse.PATTERNS = {
    always: { type: 'always', label: 'SOLID', colorKey: 'safe' },
    altA: { type: 'alternating', period: 2, activeBeats: [0], label: 'ODD (1,3)', colorKey: 'cyan' },
    altB: { type: 'alternating', period: 2, activeBeats: [1], label: 'EVEN (2,4)', colorKey: 'purple' },
    altSlowA: { type: 'alternating', period: 4, activeBeats: [0, 1], label: '2-BEAT A', colorKey: 'cyan' },
    altSlowB: { type: 'alternating', period: 4, activeBeats: [2, 3], label: '2-BEAT B', colorKey: 'purple' },
    consecutive: { type: 'consecutive', period: 4, activeBeats: [0, 1, 2], label: '3-ON / 1-OFF', colorKey: 'teal' },
    consecutive2: { type: 'consecutive', period: 3, activeBeats: [0, 1], label: '2-ON / 1-OFF', colorKey: 'teal' },
    delayed: { type: 'delayed', period: 4, activeBeats: [1, 2], phaseOffset: 0.35, label: 'DELAYED', colorKey: 'purple' },
    everySecondA: { type: 'every_second', period: 2, activeBeats: [0], label: 'EVERY 2ND', colorKey: 'cyan' },
    everySecondB: { type: 'every_second', period: 2, activeBeats: [1], label: 'EVERY 2ND B', colorKey: 'purple' },
    everyThird: { type: 'every_third', period: 3, activeBeats: [0], label: 'EVERY 3RD', colorKey: 'gold' },
    everyThirdLong: { type: 'every_third', period: 3, activeBeats: [0, 1], label: '2/3 BEAT', colorKey: 'gold' },
  };

  Pulse.BeatClock = BeatClock;
})(window);
