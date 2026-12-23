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
