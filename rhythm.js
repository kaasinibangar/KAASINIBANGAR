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
      const PT = Pulse.CONSTANTS.PULSE_TIMING;
      const minBpm = PT ? PT.MIN_BPM : 20;
      const maxBpm = PT ? PT.MAX_BPM : 240;
      const prevDuration = this.beatDuration || 60 / 45;
      const currentBeats = this.elapsed / prevDuration;
      this.bpm = Math.max(minBpm, Math.min(maxBpm, bpm));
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

      const PT = Pulse.CONSTANTS.PULSE_TIMING || {};
      const warnThresh = PT.WARNING_THRESHOLD !== undefined ? PT.WARNING_THRESHOLD : 0.5;
      const antThresh = PT.ANTICIPATION_THRESHOLD !== undefined ? PT.ANTICIPATION_THRESHOLD : 0.45;

      // Warning before turning off
      const isWarning = isActive && !isNextActive && phase >= warnThresh;
      const warning = isWarning ? (phase - warnThresh) / (1 - warnThresh) : 0;

      // Anticipation before activating
      const isAnticipating = !isActive && isNextActive && phase >= antThresh;
      const anticipation = isAnticipating ? (phase - antThresh) / (1 - antThresh) : 0;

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
   * Standard pattern presets sourced from centralized PULSE_TIMING config.
   */
  Pulse.PATTERNS = (Pulse.CONSTANTS.PULSE_TIMING && Pulse.CONSTANTS.PULSE_TIMING.PATTERNS) || {};

  Pulse.BeatClock = BeatClock;
})(window);
