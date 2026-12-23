(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  Pulse.CONSTANTS = {
    WIDTH: 1280,
    HEIGHT: 720,
    FIXED_DT: 1 / 120,
    MAX_FRAME_DT: 0.05,

    // Player physics (frame-rate independent)
    PLAYER_WIDTH: 26,
    PLAYER_HEIGHT: 38,
    GRAVITY: 1950,
    MAX_FALL_SPEED: 980,
    JUMP_VELOCITY: -730,
    JUMP_CUT_MULTIPLIER: 0.46,
    MOVE_ACCEL: 2700,
    AIR_ACCEL: 2100,
    GROUND_FRICTION: 2600,
    AIR_DRAG: 450,
    MAX_RUN_SPEED: 375,
    COYOTE_TIME: 0.095,
    JUMP_BUFFER_TIME: 0.115,

    // Gameplay rules
    STARTING_CORES: 3,
    LEVEL_TIME_LIMIT: 60,
    MAX_COMBO: 8,
    RESPAWN_INVULN: 0.9,

    // Centralized Pulse Timing Configuration (edit here to tune game speed & patterns)
    PULSE_TIMING: {
      LEVEL_BPM: {
        0: 45, // Level 1: Training Grid
        1: 60, // Level 2: Cyber Challenge
      },
      MIN_BPM: 20,
      MAX_BPM: 240,
      // Fraction of final active beat before disappearing (0.50 = warn during last 50% of final active beat)
      WARNING_THRESHOLD: 0.5,
      // Fraction of inactive beat before appearing (0.45 = telegraph during last 55% of inactive beat)
      ANTICIPATION_THRESHOLD: 0.45,
      PATTERNS: {
        always: { type: 'always', label: 'SOLID', colorKey: 'safe' },
        altA: { type: 'alternating', period: 4, activeBeats: [0, 1], label: '2-ON / 2-OFF A', colorKey: 'cyan' },
        altB: { type: 'alternating', period: 4, activeBeats: [2, 3], label: '2-ON / 2-OFF B', colorKey: 'purple' },
        altSlowA: { type: 'alternating', period: 6, activeBeats: [0, 1, 2], label: '3-ON / 3-OFF A', colorKey: 'cyan' },
        altSlowB: { type: 'alternating', period: 6, activeBeats: [3, 4, 5], label: '3-ON / 3-OFF B', colorKey: 'purple' },
        consecutive: { type: 'consecutive', period: 6, activeBeats: [0, 1, 2, 3, 4], label: '5-ON / 1-OFF', colorKey: 'teal' },
        consecutive2: { type: 'consecutive', period: 5, activeBeats: [0, 1, 2, 3], label: '4-ON / 1-OFF', colorKey: 'teal' },
        delayed: { type: 'delayed', period: 6, activeBeats: [1, 2, 3], phaseOffset: 0.35, label: 'DELAYED', colorKey: 'purple' },
        everySecondA: { type: 'every_second', period: 4, activeBeats: [0, 1], label: '2-BEAT A', colorKey: 'cyan' },
        everySecondB: { type: 'every_second', period: 4, activeBeats: [2, 3], label: '2-BEAT B', colorKey: 'purple' },
        everyThird: { type: 'every_third', period: 6, activeBeats: [0, 1, 2], label: '3-BEAT', colorKey: 'gold' },
        everyThirdLong: { type: 'every_third', period: 6, activeBeats: [0, 1, 2, 3], label: '4/6 BEAT', colorKey: 'gold' },
      },
    },

    // Palette
    COLORS: {
      bgDeep: '#040714',
      bgNavy: '#0a122c',
      cyan: '#00f5ff',
      cyanSoft: 'rgba(0, 245, 255, 0.25)',
      purple: '#b84dff',
      purpleSoft: 'rgba(184, 77, 255, 0.25)',
      teal: '#14f195',
      gold: '#ffd166',
      danger: '#ff3b7f',
      safe: '#4cc9f0',
      white: '#ffffff',
      textMuted: '#93a8cc',
    },

    STORAGE_KEY: 'pulse_platform_save_v1',
  };
})(window);
