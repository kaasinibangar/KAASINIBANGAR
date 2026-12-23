(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  const LEVELS = [
    {
      id: 0,
      code: '01 // TRAINING',
      name: 'TRAINING GRID',
      bpm: (Pulse.CONSTANTS.PULSE_TIMING && Pulse.CONSTANTS.PULSE_TIMING.LEVEL_BPM[0]) || 45,
      spawn: { x: 75, y: 560 },
      checkpoint: { x: 1135, y: 356, respawnX: 1110, respawnY: 352 },
      goal: { x: 125, y: 125, radius: 28 },
      hints: [
        { x: 132, y: 548, text: 'MOVE: A / D  •  JUMP: SPACE / W', color: '#00f5ff' },
        { x: 520, y: 455, text: 'PULSE PLATFORMS: STEP ON GLOWING CYAN', color: '#00f5ff' },
        { x: 720, y: 415, text: 'ALTERNATING RHYTHM: WATCH THE PIP COUNTDOWN', color: '#b84dff' },
        { x: 1135, y: 298, text: 'CHECKPOINT ZONE • CLIMB LEFT TO GOAL', color: '#14f195' },
        { x: 575, y: 196, text: '3RD-BEAT & DELAYED PULSES', color: '#ffd166' },
      ],
      platforms: [
        // Lower tier: Left -> Right
        { id: 'l1_start', x: 36, y: 610, w: 190, h: 24, pattern: 'always', solid: true },
        { id: 'l1_step1', x: 270, y: 560, w: 130, h: 20, pattern: 'always', solid: false },
        { id: 'l1_altA1', x: 455, y: 515, w: 135, h: 20, pattern: 'altSlowA', solid: false },
        { id: 'l1_altB1', x: 650, y: 475, w: 135, h: 20, pattern: 'altSlowB', solid: false },
        { id: 'l1_consec', x: 845, y: 440, w: 140, h: 20, pattern: 'consecutive', solid: false },
        { id: 'l1_cp', x: 1045, y: 400, w: 195, h: 24, pattern: 'always', solid: true },

        // Upper tier: Right -> Left
        { id: 'l1_altA2', x: 880, y: 335, w: 120, h: 20, pattern: 'altA', solid: false },
        { id: 'l1_altB2', x: 700, y: 290, w: 120, h: 20, pattern: 'altB', solid: false },
        { id: 'l1_third', x: 515, y: 250, w: 125, h: 20, pattern: 'everyThirdLong', solid: false },
        { id: 'l1_delay', x: 330, y: 215, w: 125, h: 20, pattern: 'delayed', solid: false },
        { id: 'l1_goal', x: 60, y: 185, w: 205, h: 24, pattern: 'always', solid: true },
      ],
      obstacles: [],
    },
    {
      id: 1,
      code: '02 // CHALLENGE',
      name: 'CYBER CHALLENGE',
      bpm: (Pulse.CONSTANTS.PULSE_TIMING && Pulse.CONSTANTS.PULSE_TIMING.LEVEL_BPM[1]) || 60,
      spawn: { x: 68, y: 565 },
      checkpoint: { x: 1110, y: 396, respawnX: 1085, respawnY: 392 },
      goal: { x: 84, y: 122, radius: 28 },
      hints: [
        { x: 140, y: 560, text: '60 BPM • WATCH OBSTACLE TELEGRAPHS', color: '#b84dff' },
        { x: 1110, y: 336, text: 'CHECKPOINT ZONE • ASCEND WITH PRECISION', color: '#14f195' },
      ],
      platforms: [
        // Lower tier: Left -> Right
        { id: 'l2_start', x: 32, y: 615, w: 150, h: 24, pattern: 'always', solid: true },
        { id: 'l2_altA1', x: 255, y: 575, w: 94, h: 18, pattern: 'everySecondA', solid: false },
        { id: 'l2_altB1', x: 435, y: 540, w: 94, h: 18, pattern: 'everySecondB', solid: false },
        { id: 'l2_delay1', x: 615, y: 505, w: 94, h: 18, pattern: 'delayed', solid: false },
        { id: 'l2_consec1', x: 825, y: 475, w: 92, h: 18, pattern: 'consecutive2', solid: false },
        { id: 'l2_cp', x: 1015, y: 440, w: 195, h: 24, pattern: 'always', solid: true },

        // Upper tier: Right -> Left
        { id: 'l2_altA2', x: 890, y: 365, w: 88, h: 18, pattern: 'altA', solid: false },
        { id: 'l2_third', x: 715, y: 325, w: 90, h: 18, pattern: 'everyThird', solid: false },
        { id: 'l2_altB2', x: 545, y: 285, w: 88, h: 18, pattern: 'altB', solid: false },
        { id: 'l2_delay2', x: 375, y: 245, w: 88, h: 18, pattern: 'delayed', solid: false },
        { id: 'l2_consec2', x: 205, y: 205, w: 88, h: 18, pattern: 'consecutive', solid: false },
        { id: 'l2_goal', x: 34, y: 175, w: 118, h: 24, pattern: 'always', solid: true },
      ],
      obstacles: [
        // Vertical piston between p1 & p2
        {
          type: 'vertical',
          x: 382,
          y1: 465,
          y2: 575,
          w: 18,
          h: 50,
          beatsPerCycle: 4,
          phaseOffset: 0,
        },
        // Rotating laser cross between p3 & p4
        {
          type: 'rotator',
          cx: 766,
          cy: 416,
          radius: 46,
          arms: 2,
          bladeThickness: 7,
          hubRadius: 10,
          beatsPerRev: 6,
          phaseOffset: 0.15,
        },
        // Horizontal sweeper patrolling above upper jump p6 -> p7
        {
          type: 'horizontal',
          x1: 722,
          x2: 862,
          y: 256,
          w: 44,
          h: 16,
          beatsPerCycle: 4,
          phaseOffset: 0.25,
        },
        // Vertical laser drone between p8 & p9
        {
          type: 'vertical',
          x: 495,
          y1: 178,
          y2: 285,
          w: 16,
          h: 46,
          beatsPerCycle: 3.5,
          phaseOffset: 0.5,
        },
      ],
    },
  ];

  function createRuntimePlatforms(levelDef) {
    const C = Pulse.CONSTANTS.COLORS;
    return levelDef.platforms.map((p) => {
      const pat = Pulse.PATTERNS[p.pattern] || Pulse.PATTERNS.always;
      const glowColor = C[pat.colorKey] || C.cyan;
      return {
        ...p,
        patternDef: pat,
        glowColor,
        isActive: pat.type === 'always',
        wasActive: pat.type === 'always',
        justActivated: false,
        isAnticipating: false,
        anticipation: 0,
        isWarning: false,
        warning: 0,
        beatsUntilActive: 0,
        alphaAnim: pat.type === 'always' ? 1 : 0.18,
        pulseTimer: 0,
        lastActivatedBeat: -1,
        lastScoredActivationBeat: -99,
      };
    });
  }

  Pulse.LEVELS = LEVELS;
  Pulse.createRuntimePlatforms = createRuntimePlatforms;
})(window);
