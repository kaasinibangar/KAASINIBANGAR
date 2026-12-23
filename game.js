(function (global) {
  'use strict';

    const Pulse = (global.Pulse = global.Pulse || {});

    class Game {
      constructor() {
        const C = Pulse.CONSTANTS;
        this.canvas = document.getElementById('gameCanvas');
        this.renderer = new Pulse.Renderer(this.canvas);
        this.audio = new Pulse.AudioEngine();
        this.clock = new Pulse.BeatClock(90);
        this.particles = new Pulse.ParticleSystem();
        this.obstacles = new Pulse.ObstacleManager();
        this.player = new Pulse.Player(this.particles);

        this.state = 'menu'; // menu | level_select | settings | playing | paused | victory | gameover
        this.settingsReturnState = 'menu';

        this.currentLevelIndex = 0;
        this.currentLevel = null;
        this.platforms = [];

        // Gameplay run stats
        this.cores = C.STARTING_CORES;
        this.score = 0;
        this.combo = 1;
        this.maxCombo = 1;
        this.accuracySum = 0;
        this.timedLandings = 0;
        this.checkpointReached = false;
        this.levelTime = 0;
        const limit = this._getLevelDuration();
        this.timeRemaining = limit;
        this.lastDisplayedSecond = limit;
        this.isTimeUp = false;
        this.lastScoredPlatformId = null;
        this.pendingRespawn = false;
        this.accumulator = 0;

        // Visual effects state
        this.shakeTime = 0;
        this.shakeIntensity = 0;
        this.beatFlash = 0;

        // Fixed-timestep loop state
        this.lastFrameTime = 0;
        this.accumulator = 0;

        // Input state
        this.input = {
          left: false,
          right: false,
          jumpHeld: false,
          jumpJustPressed: false,
          jumpJustReleased: false,
        };
        this.jumpEdgePressed = false;
        this.jumpEdgeReleased = false;

        // Persistent settings & records
        this.saveData = this._loadSaveData();

        this._bindDom();
        this._applySettingsToAudioAndUi();
        this._refreshLevelSelectStats();
        this._initPatternHudPips();

        // Load background preview level so menu backdrop looks alive
        this._preparePreviewLevel(0);

        this._rafCallback = this._loop.bind(this);
        requestAnimationFrame(this._rafCallback);
      }

      _loadSaveData() {
        const defaults = {
          musicVol: 65,
          sfxVol: 80,
          muted: false,
          screenShake: true,
          touchMode: 'auto', // auto | on | off
          levelDuration: Pulse.CONSTANTS.LEVEL_TIME_LIMIT,
          blinkSpeed: 1.0,
          records: {
            0: { score: 0, grade: '—' },
            1: { score: 0, grade: '—' },
          },
        };
        try {
          const raw = localStorage.getItem(Pulse.CONSTANTS.STORAGE_KEY);
          if (!raw) return defaults;
          const parsed = JSON.parse(raw);
          return {
            ...defaults,
            ...parsed,
            records: { ...defaults.records, ...(parsed.records || {}) },
          };
        } catch (e) {
          return defaults;
        }
      }

      _persistSaveData() {
        try {
          localStorage.setItem(Pulse.CONSTANTS.STORAGE_KEY, JSON.stringify(this.saveData));
        } catch (e) {
          // Ignore storage errors in restricted contexts
        }
      }

      _bindDom() {
        const $ = (id) => document.getElementById(id);
        this.dom = {
          hud: $('hud'),
          hudLevelName: $('hudLevelName'),
          hudCores: $('hudCores'),
          hudTimerCard: $('hudTimerCard'),
          hudTimer: $('hudTimer'),
          hudCheckpointBadge: $('hudCheckpointBadge'),
          hudBpm: $('hudBpm'),
          hudBeatOrb: $('hudBeatOrb'),
          hudBeatRing: $('hudBeatRing'),
          hudBarBeat: $('hudBarBeat'),
          hudBeatTotal: $('hudBeatTotal'),
          hudBeatProgress: $('hudBeatProgress'),
          hudScore: $('hudScore'),
          hudCombo: $('hudCombo'),
          hudAccuracy: $('hudAccuracy'),
          laneAltA: $('laneAltA'),
          laneAltB: $('laneAltB'),
          laneConsec: $('laneConsec'),
          laneThird: $('laneThird'),
          iconSoundOn: $('iconSoundOn'),
          iconSoundOff: $('iconSoundOff'),
          touchControls: $('touchControls'),

          screens: {
            menu: $('screenMainMenu'),
            level_select: $('screenLevelSelect'),
            settings: $('screenSettings'),
            paused: $('screenPause'),
            victory: $('screenVictory'),
            gameover: $('screenGameOver'),
          },

          optMusicVol: $('optMusicVol'),
          valMusicVol: $('valMusicVol'),
          optSfxVol: $('optSfxVol'),
          valSfxVol: $('valSfxVol'),
          optTimeLimit: $('optTimeLimit'),
          valTimeLimit: $('valTimeLimit'),
          optBlinkSpeed: $('optBlinkSpeed'),
          valBlinkSpeed: $('valBlinkSpeed'),
          optMute: $('optMute'),
          optShake: $('optShake'),
          optTouch: $('optTouch'),

          victoryTitle: $('victoryTitle'),
          victoryGrade: $('victoryGrade'),
          victoryScore: $('victoryScore'),
          victoryAccuracy: $('victoryAccuracy'),
          victoryMaxCombo: $('victoryMaxCombo'),
          victoryTime: $('victoryTime'),
          btnVictoryContinue: $('btnVictoryContinue'),

          goScore: $('goScore'),
          goAccuracy: $('goAccuracy'),
          goMaxCombo: $('goMaxCombo'),
          goBeats: $('goBeats'),
          gameOverBadge: $('gameOverBadge'),
          gameOverTitle: $('gameOverTitle'),
          gameOverReason: $('gameOverReason'),
          btnGoContinue: $('btnGoContinue'),
        };

        const unlockAnd = (fn) => () => {
          this.audio.unlock();
          fn();
        };

        // Menu buttons
        $('btnPlay').addEventListener('click', unlockAnd(() => this.startLevel(0)));
        $('btnLevelSelect').addEventListener('click', unlockAnd(() => this.setState('level_select')));
        $('btnMainSettings').addEventListener('click', unlockAnd(() => this.openSettings('menu')));

        // Level Select buttons
        $('btnStartLevel1').addEventListener('click', unlockAnd(() => this.startLevel(0)));
        $('btnStartLevel2').addEventListener('click', unlockAnd(() => this.startLevel(1)));
        $('btnLevelBack').addEventListener('click', unlockAnd(() => this.setState('menu')));

        // Settings controls
        this.dom.optMusicVol.addEventListener('input', (e) => {
          this.saveData.musicVol = Number(e.target.value);
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        });
        this.dom.optSfxVol.addEventListener('input', (e) => {
          this.saveData.sfxVol = Number(e.target.value);
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        });
        this.dom.optTimeLimit.addEventListener('input', (e) => {
          this.saveData.levelDuration = Number(e.target.value);
          if (this.state === 'playing' || this.state === 'paused') {
            this.timeRemaining = Math.min(this.timeRemaining, this.saveData.levelDuration);
            this._updateTimerHud(false);
          }
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        });
        this.dom.optBlinkSpeed.addEventListener('input', (e) => {
          this.saveData.blinkSpeed = Number(e.target.value);
          if (this.currentLevel) {
            this.clock.setBpm(this._getEffectiveBpm(this.currentLevel.bpm));
            this.dom.hudBpm.textContent = String(Math.round(this.clock.bpm));
          }
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        });
        this.dom.optMute.addEventListener('click', unlockAnd(() => {
          this.saveData.muted = !this.saveData.muted;
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        }));
        this.dom.optShake.addEventListener('click', () => {
          this.saveData.screenShake = !this.saveData.screenShake;
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        });
        this.dom.optTouch.addEventListener('click', () => {
          const order = ['auto', 'on', 'off'];
          const next = order[(order.indexOf(this.saveData.touchMode) + 1) % order.length];
          this.saveData.touchMode = next;
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        });
        $('btnSettingsBack').addEventListener('click', unlockAnd(() => {
          this.setState(this.settingsReturnState || 'menu');
        }));

        // HUD Quick Actions
        $('btnHudMute').addEventListener('click', unlockAnd(() => {
          this.saveData.muted = !this.saveData.muted;
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        }));
        $('btnHudRestart').addEventListener('click', unlockAnd(() => this.restartLevel()));
        $('btnHudPause').addEventListener('click', unlockAnd(() => this.togglePause()));

        // Pause Menu buttons
        $('btnResume').addEventListener('click', unlockAnd(() => this.togglePause()));
        $('btnPauseRestart').addEventListener('click', unlockAnd(() => this.restartLevel()));
        $('btnPauseSettings').addEventListener('click', unlockAnd(() => this.openSettings('paused')));
        $('btnPauseMenu').addEventListener('click', unlockAnd(() => this.returnToMenu()));

        // Victory buttons
        this.dom.btnVictoryContinue.addEventListener('click', unlockAnd(() => {
          if (this.currentLevelIndex + 1 < Pulse.LEVELS.length) {
            this.startLevel(this.currentLevelIndex + 1);
          } else {
            this.setState('level_select');
          }
        }));
        $('btnVictoryReplay').addEventListener('click', unlockAnd(() => this.restartLevel()));
        $('btnVictoryMenu').addEventListener('click', unlockAnd(() => this.returnToMenu()));

        // Game Over buttons
        $('btnGoRestart').addEventListener('click', unlockAnd(() => this.restartLevel()));
        this.dom.btnGoContinue.addEventListener('click', unlockAnd(() => this.continueFromCheckpoint()));
        $('btnGoMenu').addEventListener('click', unlockAnd(() => this.returnToMenu()));

        // Keyboard controls
        window.addEventListener('keydown', (e) => this._onKeyDown(e));
        window.addEventListener('keyup', (e) => this._onKeyUp(e));
        window.addEventListener('blur', () => this._clearInputs());

        // Touch controls
        this._bindTouchButton($('touchLeft'), 'left');
        this._bindTouchButton($('touchRight'), 'right');
        this._bindTouchJump($('touchJump'));
      }

      _bindTouchButton(el, prop) {
        const setState = (val) => (ev) => {
          ev.preventDefault();
          this.audio.unlock();
          this.input[prop] = val;
          el.classList.toggle('pressed', val);
        };
        el.addEventListener('pointerdown', setState(true));
        el.addEventListener('pointerup', setState(false));
        el.addEventListener('pointercancel', setState(false));
        el.addEventListener('pointerleave', setState(false));
      }

      _bindTouchJump(el) {
        el.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          this.audio.unlock();
          if (!this.input.jumpHeld) {
            this.jumpEdgePressed = true;
          }
          this.input.jumpHeld = true;
          el.classList.add('pressed');
        });
        const release = (ev) => {
          ev.preventDefault();
          if (this.input.jumpHeld) {
            this.jumpEdgeReleased = true;
          }
          this.input.jumpHeld = false;
          el.classList.remove('pressed');
        };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
        el.addEventListener('pointerleave', release);
      }

      _onKeyDown(e) {
        this.audio.unlock();
        const code = e.code;

        if (code === 'ArrowLeft' || code === 'KeyA') {
          this.input.left = true;
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          this.input.right = true;
        } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
          if (this.state === 'playing') e.preventDefault();
          if (!e.repeat && !this.input.jumpHeld) {
            this.jumpEdgePressed = true;
          }
          this.input.jumpHeld = true;
        } else if (code === 'KeyP' || code === 'Escape') {
          if (this.state === 'playing' || this.state === 'paused') {
            this.togglePause();
          }
        } else if (code === 'KeyR' && !e.repeat) {
          if (this.state === 'playing' || this.state === 'paused' || this.state === 'gameover') {
            this.restartLevel();
          }
        } else if (code === 'KeyM' && !e.repeat) {
          this.saveData.muted = !this.saveData.muted;
          this._applySettingsToAudioAndUi();
          this._persistSaveData();
        }
      }

      _onKeyUp(e) {
        const code = e.code;
        if (code === 'ArrowLeft' || code === 'KeyA') {
          this.input.left = false;
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          this.input.right = false;
        } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
          if (this.input.jumpHeld) {
            this.jumpEdgeReleased = true;
          }
          this.input.jumpHeld = false;
        }
      }

      _clearInputs() {
        this.input.left = false;
        this.input.right = false;
        this.input.jumpHeld = false;
        this.jumpEdgePressed = false;
        this.jumpEdgeReleased = false;
      }

      _applySettingsToAudioAndUi() {
        const s = this.saveData;
        this.audio.setMusicVolume(s.musicVol / 100);
        this.audio.setSfxVolume(s.sfxVol / 100);
        this.audio.setMuted(s.muted);

        this.dom.optMusicVol.value = s.musicVol;
        this.dom.valMusicVol.textContent = `${s.musicVol}%`;
        this.dom.optSfxVol.value = s.sfxVol;
        this.dom.valSfxVol.textContent = `${s.sfxVol}%`;
        const duration = Number(s.levelDuration) || Pulse.CONSTANTS.LEVEL_TIME_LIMIT;
        this.dom.optTimeLimit.value = duration;
        this.dom.valTimeLimit.textContent = `${duration}s`;
        const speed = this._getBlinkSpeed();
        this.dom.optBlinkSpeed.value = speed;
        this.dom.valBlinkSpeed.textContent = `${speed.toFixed(1)}x`;

        this.dom.optMute.textContent = s.muted ? 'ON' : 'OFF';
        this.dom.optMute.classList.toggle('active', s.muted);
        this.dom.optMute.setAttribute('aria-pressed', String(s.muted));

        this.dom.optShake.textContent = s.screenShake ? 'ON' : 'OFF';
        this.dom.optShake.classList.toggle('active', s.screenShake);
        this.dom.optShake.setAttribute('aria-pressed', String(s.screenShake));

        this.dom.optTouch.textContent = s.touchMode.toUpperCase();
        this.dom.optTouch.classList.toggle('active', s.touchMode === 'on');

        this.dom.iconSoundOn.classList.toggle('hidden', s.muted);
        this.dom.iconSoundOff.classList.toggle('hidden', !s.muted);

        this._updateTouchVisibility();
      }

      _updateTouchVisibility() {
        const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        const shouldShow =
          this.state === 'playing' &&
          (this.saveData.touchMode === 'on' || (this.saveData.touchMode === 'auto' && hasTouch));
        this.dom.touchControls.classList.toggle('hidden', !shouldShow);
      }

      _initPatternHudPips() {
        const createPips = (container) => {
          container.innerHTML = '';
          for (let i = 0; i < 4; i++) {
            const pip = document.createElement('span');
            pip.className = 'lane-pip' + (i === 0 ? ' now' : '');
            container.appendChild(pip);
          }
        };
        createPips(this.dom.laneAltA);
        createPips(this.dom.laneAltB);
        createPips(this.dom.laneConsec);
        createPips(this.dom.laneThird);
      }

      _preparePreviewLevel(index) {
        const level = Pulse.LEVELS[index];
        this.currentLevel = level;
        this.clock.setBpm(this._getEffectiveBpm(level.bpm));
        this.clock.reset(0);
        this.platforms = Pulse.createRuntimePlatforms(level);
        this.obstacles.load(level.obstacles);
        this.player.spawn(level.spawn.x, level.spawn.y);
        this.particles.clear();
      }

      openSettings(returnTo) {
        this.settingsReturnState = returnTo;
        this.setState('settings');
      }

      setState(newState) {
        this.state = newState;
        Object.keys(this.dom.screens).forEach((key) => {
          this.dom.screens[key].classList.toggle('active', key === newState);
        });
        const showHud = newState === 'playing' || newState === 'paused';
        this.dom.hud.classList.toggle('hidden', !showHud);
        this._updateTouchVisibility();
        if (newState === 'level_select') {
          this._refreshLevelSelectStats();
        }
      }

      startLevel(index) {
        this.currentLevelIndex = index;
        this.restartLevel();
      }

      restartLevel() {
        const C = Pulse.CONSTANTS;
        const level = Pulse.LEVELS[this.currentLevelIndex];
        this.currentLevel = level;

        this.clock.setBpm(this._getEffectiveBpm(level.bpm));
        this.clock.reset(0);
        this.audio.resetMusicSteps();

        this.platforms = Pulse.createRuntimePlatforms(level);
        this.obstacles.load(level.obstacles);
        this.particles.clear();

        this.cores = C.STARTING_CORES;
        this.score = 0;
        this.combo = 1;
        this.maxCombo = 1;
        this.accuracySum = 0;
        this.timedLandings = 0;
        this.checkpointReached = false;
        this.levelTime = 0;
        const limit = this._getLevelDuration();
        this.timeRemaining = limit;
        this.lastDisplayedSecond = limit;
        this.isTimeUp = false;
        this.lastScoredPlatformId = null;
        this.pendingRespawn = false;
        this.accumulator = 0;

        this.player.spawn(level.spawn.x, level.spawn.y);
        this.player.invulnTimer = 0;
        this._clearInputs();

        this._syncPlatformsWithClock(true);
        this.obstacles.update(this.clock);
        this._updateAllHud(true);
        this.setState('playing');
      }

      continueFromCheckpoint() {
        const C = Pulse.CONSTANTS;
        this.cores = C.STARTING_CORES;
        this.combo = 1;
        const limit = this._getLevelDuration();
        this.timeRemaining = limit;
        this.lastDisplayedSecond = limit;
        this.isTimeUp = false;
        this.pendingRespawn = false;
        this.accumulator = 0;
        this.clock.reset(0);
        this.audio.resetMusicSteps();
        this.obstacles.load(this.currentLevel.obstacles);
        this.particles.clear();

        const spawnPos = this.checkpointReached
          ? { x: this.currentLevel.checkpoint.respawnX, y: this.currentLevel.checkpoint.respawnY }
          : this.currentLevel.spawn;
        this.player.spawn(spawnPos.x, spawnPos.y);
        this.player.invulnTimer = C.RESPAWN_INVULN;
        this._clearInputs();

        this._syncPlatformsWithClock(true);
        this.obstacles.update(this.clock);
        this._updateAllHud(true);
        this.setState('playing');
      }

      togglePause() {
        if (this.state === 'playing') {
          this._clearInputs();
          this.setState('paused');
        } else if (this.state === 'paused') {
          this.lastFrameTime = performance.now();
          this.setState('playing');
        }
      }

      returnToMenu() {
        this._clearInputs();
        this._preparePreviewLevel(this.currentLevelIndex);
        this.setState('menu');
      }

      _loop(timestamp) {
        if (!this.lastFrameTime) this.lastFrameTime = timestamp;
        let frameDt = (timestamp - this.lastFrameTime) / 1000;
        this.lastFrameTime = timestamp;

        const C = Pulse.CONSTANTS;
        if (frameDt > C.MAX_FRAME_DT) frameDt = C.MAX_FRAME_DT;
        if (frameDt < 0) frameDt = 0;

        if (this.state === 'playing') {
          this.accumulator += frameDt;
          while (this.accumulator >= C.FIXED_DT) {
            this._stepSimulation(C.FIXED_DT);
            this.accumulator -= C.FIXED_DT;
          }
          this.renderer.updateBackground(frameDt, this.player.x);
          this._updateSmoothVisuals(frameDt);
          this._updateHudTick();
        } else if (this.state === 'menu' || this.state === 'level_select') {
          // Gentle ambient animation on menu background
          this.clock.update(frameDt);
          this._syncPlatformsWithClock(true);
          this.obstacles.update(this.clock);
          this.renderer.updateBackground(frameDt, C.WIDTH * 0.5);
          this._updateSmoothVisuals(frameDt);
        }

        const shakeOffset = this._getShakeOffset();
        this.renderer.renderFrame({
          level: this.currentLevel,
          clock: this.clock,
          platforms: this.platforms,
          obstacles: this.obstacles,
          player: this.player,
          particles: this.particles,
          checkpointReached: this.checkpointReached,
          shakeOffset,
          beatFlash: this.beatFlash,
        });

        requestAnimationFrame(this._rafCallback);
      }

      _stepSimulation(dt) {
        // Capture per-tick input edges cleanly
        this.input.jumpJustPressed = this.jumpEdgePressed;
        this.input.jumpJustReleased = this.jumpEdgeReleased;
        this.jumpEdgePressed = false;
        this.jumpEdgeReleased = false;

        if (!this.player.isDead) {
          this.levelTime += dt;
        }

        // 0. Advance 60-second level countdown timer (only while actively playing)
        if (!this.isTimeUp) {
          this.timeRemaining = Math.max(0, this.timeRemaining - dt);
          const displaySec = Math.ceil(this.timeRemaining);
          if (displaySec !== this.lastDisplayedSecond) {
            this.lastDisplayedSecond = displaySec;
            this._updateTimerHud(displaySec <= 10 && displaySec > 0);
          }
          if (this.timeRemaining <= 0) {
            this._triggerTimeUp();
            return;
          }
        }

        // 1. Advance central BeatClock
        this.clock.update(dt);
        if (this.clock.beatJustTriggered) {
          this.beatFlash = 1;
          this.audio.onBeat(this.clock.totalBeats, this.currentLevelIndex);
          this._triggerHudBeatPulse();
          this.particles.spawnShockwave(
            this.currentLevel.goal.x,
            this.currentLevel.goal.y,
            56,
            '#00f5ff',
            0.38,
            1.8
          );
        }
        this.audio.updateOffbeat(this.clock, this.currentLevelIndex);

        // 2. Sync platforms strictly from BeatClock BEFORE physics & collision
        this._syncPlatformsWithClock(false);

        // 3. Update moving obstacles deterministically from BeatClock
        this.obstacles.update(this.clock);

        // 4. Update particles
        this.particles.update(dt);

        // 5. Handle death/respawn timer if player died
        if (this.player.isDead) {
          this.player.update(dt, this.input, this.platforms);
          if (this.player.deathTimer <= 0 && this.pendingRespawn) {
            this.pendingRespawn = false;
            this._finishDeathSequence();
          }
          return;
        }

        // 6. Step player physics & collision
        const moveRes = this.player.update(dt, this.input, this.platforms);
        if (moveRes.jumped) {
          this.audio.playJump();
        }
        if (moveRes.landedPlatform) {
          this._triggerScreenShake(0.08, 2.5);
          this._handlePlatformLanding(moveRes.landedPlatform);
        }

        // 7. Check Checkpoint trigger
        if (!this.checkpointReached && this.currentLevel.checkpoint) {
          const cp = this.currentLevel.checkpoint;
          const pcx = this.player.x + this.player.w * 0.5;
          const pcy = this.player.y + this.player.h * 0.5;
          if (Math.abs(pcx - cp.x) < 34 && Math.abs(pcy - cp.y) < 48) {
            this.checkpointReached = true;
            this.score += 250;
            this.audio.playCheckpoint();
            this._triggerScreenShake(0.14, 4.5);
            this.particles.emitBurst(cp.x, cp.y, 20, '#14f195', 50, 210, 3.5, 0.5, 180);
            this.particles.emitBurst(cp.x, cp.y - 10, 10, '#ffffff', 40, 160, 2.4, 0.38, 140);
            this.particles.emitBurst(cp.x, cp.y - 14, 12, '#00f5ff', 30, 140, 2.8, 0.48, -60);
            this.player.scaleX = 0.86;
            this.player.scaleY = 1.18;
            this.particles.spawnFloatingText(cp.x, cp.y - 34, 'CHECKPOINT +250!', '#14f195');
            this._updateAllHud(true);
          }
        }

        // 8. Check Goal Portal reached
        if (this.currentLevel.goal) {
          const g = this.currentLevel.goal;
          const pcx = this.player.x + this.player.w * 0.5;
          const pcy = this.player.y + this.player.h * 0.5;
          const dx = pcx - g.x;
          const dy = pcy - g.y;
          if (dx * dx + dy * dy <= (g.radius + 14) * (g.radius + 14)) {
            this._triggerVictory();
            return;
          }
        }

        // 9. Check Obstacle Collision or Bottom Void Fall
        if (moveRes.fellOut) {
          this._onPlayerDamaged('void');
        } else if (this.player.invulnTimer <= 0) {
          const hitObstacle = this.obstacles.checkCollision({
            x: this.player.x,
            y: this.player.y,
            w: this.player.w,
            h: this.player.h,
          });
          if (hitObstacle) {
            this._onPlayerDamaged('obstacle');
          }
        }
      }

      _syncPlatformsWithClock(silent) {
        let anyActivated = false;
        for (let i = 0; i < this.platforms.length; i++) {
          const p = this.platforms[i];
          const st = this.clock.getPatternState(p.patternDef);
          p.wasActive = p.isActive;
          p.isActive = st.isActive;
          p.isAnticipating = st.isAnticipating;
          p.anticipation = st.anticipation;
          p.isWarning = st.isWarning;
          p.warning = st.warning;
          p.beatsUntilActive = st.beatsUntilActive;
          p.justActivated = !p.wasActive && p.isActive;

          if (p.justActivated) {
            p.pulseTimer = 1;
            p.lastActivatedBeat = this.clock.totalBeats;
            anyActivated = true;
            if (!silent) {
              this.particles.emitPlatformActivate(p, p.glowColor);
            }
          }
        }
        if (anyActivated && !silent && this.state === 'playing') {
          this.audio.playPlatformPulse();
        }
      }

      _handlePlatformLanding(platform) {
        const isRhythmic = platform.patternDef && platform.patternDef.type !== 'always';
        if (!isRhythmic) {
          this.audio.playLand('SOLID');
          this.lastScoredPlatformId = platform.id;
          return;
        }

        // Anti-exploit: prevent farming score by hopping repeatedly on the same platform
        const isSamePlatformBounce = this.lastScoredPlatformId === platform.id;
        const alreadyScoredThisCycle = platform.lastScoredActivationBeat === platform.lastActivatedBeat;

        const recentlyActivated = this.clock.totalBeats - platform.lastActivatedBeat <= 0;
        const timing = this.clock.evaluateTiming(recentlyActivated);
        this.audio.playLand(timing.rating);

        if (isSamePlatformBounce || alreadyScoredThisCycle) {
          return;
        }

        this.lastScoredPlatformId = platform.id;
        platform.lastScoredActivationBeat = platform.lastActivatedBeat;

        // Update accuracy & combo
        this.timedLandings += 1;
        this.accuracySum += timing.accuracyWeight;

        if (timing.rating === 'PERFECT' || timing.rating === 'GOOD') {
          this.combo = Math.min(Pulse.CONSTANTS.MAX_COMBO, this.combo + 1);
        } else {
          this.combo = Math.max(1, this.combo);
        }
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        const gained = timing.scoreBonus * this.combo;
        this.score += gained;

        const color =
          timing.rating === 'PERFECT' ? '#00f5ff' : timing.rating === 'GOOD' ? '#14f195' : '#ffd166';
        this.particles.spawnFloatingText(
          this.player.x + this.player.w * 0.5,
          this.player.y - 10,
          `${timing.rating} +${gained}`,
          color
        );

        this._updateAllHud(true);
      }

      _onPlayerDamaged() {
        if (this.player.isDead) return;
        this.cores = Math.max(0, this.cores - 1);
        this.combo = 1;
        this.lastScoredPlatformId = null;
        this.player.triggerDeath();
        this.audio.playHit();
        this._triggerScreenShake(0.26, 9);
        this.beatFlash = 0.9;
        const px = this.player.x + this.player.w * 0.5;
        const py = this.player.y + this.player.h * 0.5;
        this.particles.emitBurst(px, py, 20, '#ff3b7f', 70, 260, 3.6, 0.45, 220);
        this.particles.emitBurst(px, py, 10, '#ffffff', 50, 180, 2.4, 0.3, 180);
        this._updateAllHud(false);
        this.pendingRespawn = true;
      }

      _finishDeathSequence() {
        if (this.cores <= 0) {
          this.audio.playGameOver();
          this._showGameOver();
          return;
        }

        // Clean synchronized respawn at Checkpoint or Level Start
        this.clock.reset(0);
        this.audio.resetMusicSteps();
        this.obstacles.load(this.currentLevel.obstacles);

        const spawnPos = this.checkpointReached
          ? { x: this.currentLevel.checkpoint.respawnX, y: this.currentLevel.checkpoint.respawnY }
          : this.currentLevel.spawn;
        this.player.spawn(spawnPos.x, spawnPos.y);
        this.player.invulnTimer = Pulse.CONSTANTS.RESPAWN_INVULN;
        this._syncPlatformsWithClock(true);
        this.obstacles.update(this.clock);

        this.particles.emitBurst(
          spawnPos.x + 13,
          spawnPos.y + 19,
          14,
          '#00f5ff',
          40,
          150,
          3,
          0.4,
          120
        );
        this._updateAllHud(false);
      }

      _getAccuracyPercent() {
        if (this.timedLandings === 0) return 100;
        return Math.round((this.accuracySum / this.timedLandings) * 100);
      }

      _computeGrade(accuracy) {
        if (accuracy >= 90 && this.cores === Pulse.CONSTANTS.STARTING_CORES) return 'S';
        if (accuracy >= 82) return 'A';
        if (accuracy >= 66) return 'B';
        if (accuracy >= 50) return 'C';
        return 'D';
      }

      _triggerVictory() {
        const acc = this._getAccuracyPercent();
        const coreBonus = this.cores * 250;
        const finalScore = this.score + coreBonus + Math.round(acc * 5);
        this.score = finalScore;
        const grade = this._computeGrade(acc);

        this.audio.playVictory();
        this._triggerScreenShake(0.2, 6);
        this.particles.emitBurst(this.currentLevel.goal.x, this.currentLevel.goal.y, 34, '#00f5ff', 60, 320, 4, 0.7, 160);
        this.particles.emitBurst(this.currentLevel.goal.x, this.currentLevel.goal.y, 18, '#b84dff', 50, 260, 3.2, 0.55, 130);
        this.particles.emitBurst(this.currentLevel.goal.x, this.currentLevel.goal.y, 12, '#ffffff', 40, 200, 2.4, 0.45, 100);
        this.player.scaleX = 0.84;
        this.player.scaleY = 1.22;

        // Save best record
        const prev = this.saveData.records[this.currentLevelIndex] || { score: 0, grade: '—' };
        const gradeRank = { S: 5, A: 4, B: 3, C: 2, D: 1, '—': 0 };
        this.saveData.records[this.currentLevelIndex] = {
          score: Math.max(prev.score, finalScore),
          grade: gradeRank[grade] >= gradeRank[prev.grade] ? grade : prev.grade,
        };
        this._persistSaveData();

        this.dom.victoryTitle.textContent =
          this.currentLevelIndex === 0 ? 'TRAINING COMPLETE!' : 'CHALLENGE CONQUERED!';
        this.dom.victoryGrade.textContent = grade;
        this.dom.victoryScore.textContent = String(finalScore);
        this.dom.victoryAccuracy.textContent = `${acc}%`;
        this.dom.victoryMaxCombo.textContent = `x${this.maxCombo}`;
        this.dom.victoryTime.textContent = `${this.levelTime.toFixed(1)}s`;
        this.dom.btnVictoryContinue.textContent =
          this.currentLevelIndex + 1 < Pulse.LEVELS.length ? 'NEXT LEVEL →' : 'ALL LEVELS';

        this.setState('victory');
      }

      _triggerTimeUp() {
        if (this.isTimeUp) return;
        this.isTimeUp = true;
        this._clearInputs();
        this.audio.playGameOver();
        this._triggerScreenShake(0.28, 8);
        this._updateTimerHud(false);
        this._showGameOver('timeup');
      }

      _showGameOver(reason = 'cores') {
        const acc = this._getAccuracyPercent();
        if (reason === 'timeup') {
          this.dom.gameOverBadge.textContent = 'TIME EXPIRED';
          this.dom.gameOverTitle.textContent = 'TIME UP!';
          this.dom.gameOverReason.textContent = `${this._getLevelDuration()}-second timer reached 0. Re-sync and try again!`;
        } else {
          this.dom.gameOverBadge.textContent = 'SIGNAL LOST';
          this.dom.gameOverTitle.textContent = 'GAME OVER';
          this.dom.gameOverReason.textContent = 'All energy cores depleted. Re-sync and try again!';
        }
        this.dom.goScore.textContent = String(this.score);
        this.dom.goAccuracy.textContent = `${acc}%`;
        this.dom.goMaxCombo.textContent = `x${this.maxCombo}`;
        this.dom.goBeats.textContent = String(this.clock.totalBeats);
        this.dom.btnGoContinue.textContent = this.checkpointReached
          ? 'CONTINUE FROM CHECKPOINT'
          : 'RETRY WITH 3 CORES';
        this.setState('gameover');
      }

      _triggerScreenShake(duration, intensity) {
        if (!this.saveData.screenShake) return;
        this.shakeTime = Math.max(this.shakeTime, duration);
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      }

      _getShakeOffset() {
        if (!this.saveData.screenShake || this.shakeTime <= 0) {
          return { x: 0, y: 0 };
        }
        return {
          x: (Math.random() - 0.5) * 2 * this.shakeIntensity,
          y: (Math.random() - 0.5) * 2 * this.shakeIntensity,
        };
      }

      _updateSmoothVisuals(dt) {
        if (this.shakeTime > 0) {
          this.shakeTime = Math.max(0, this.shakeTime - dt);
          this.shakeIntensity *= Math.pow(0.05, dt);
        }
        if (this.beatFlash > 0) {
          this.beatFlash = Math.max(0, this.beatFlash - dt * 4.5);
        }
        for (let i = 0; i < this.platforms.length; i++) {
          const p = this.platforms[i];
          if (p.pulseTimer > 0) {
            p.pulseTimer = Math.max(0, p.pulseTimer - dt * 3.8);
          }
          const targetAlpha = p.isActive ? 1 : 0.2;
          p.alphaAnim += (targetAlpha - p.alphaAnim) * Math.min(1, dt * 14);
        }
      }

      _triggerHudBeatPulse() {
        const orb = this.dom.hudBeatOrb;
        const ring = this.dom.hudBeatRing;
        orb.classList.remove('pulse');
        ring.classList.remove('pulse');
        void orb.offsetWidth; // trigger CSS animation cleanly
        orb.classList.add('pulse');
        ring.classList.add('pulse');
        setTimeout(() => orb.classList.remove('pulse'), 130);
      }

      _updateHudTick() {
        this.dom.hudBarBeat.textContent = String(this.clock.barBeat);
        this.dom.hudBeatTotal.textContent = String(this.clock.totalBeats + 1).padStart(3, '0');
        this.dom.hudBeatProgress.style.width = `${Math.round(this.clock.beatPhase * 100)}%`;

        // Update upcoming 4-beat preview lanes synchronized with Pulse.PATTERNS
        const b = this.clock.totalBeats;
        const isPatActive = (patKey, beat) => {
          const pat = Pulse.PATTERNS && Pulse.PATTERNS[patKey];
          if (!pat || !pat.period) return true;
          const cb = ((beat % pat.period) + pat.period) % pat.period;
          return pat.activeBeats.indexOf(cb) !== -1;
        };
        this._updateLanePips(this.dom.laneAltA, 'cyan', (beat) => isPatActive('altA', beat), b);
        this._updateLanePips(this.dom.laneAltB, 'purple', (beat) => isPatActive('altB', beat), b);
        this._updateLanePips(this.dom.laneConsec, 'teal', (beat) => isPatActive('consecutive', beat), b);
        this._updateLanePips(this.dom.laneThird, 'gold', (beat) => isPatActive('everyThird', beat), b);
      }

      _updateLanePips(container, colorClass, predicate, currentBeat) {
        const pips = container.children;
        for (let i = 0; i < pips.length; i++) {
          const active = predicate(currentBeat + i);
          pips[i].className = `lane-pip ${i === 0 ? 'now ' : ''}${active ? `on ${colorClass}` : ''}`;
        }
      }

      _getLevelDuration() {
        const val = Number(this.saveData && this.saveData.levelDuration);
        return Number.isFinite(val) && val >= 15 ? val : Pulse.CONSTANTS.LEVEL_TIME_LIMIT;
      }

      _getBlinkSpeed() {
        const val = Number(this.saveData && this.saveData.blinkSpeed);
        return Number.isFinite(val) && val >= 0.5 && val <= 1.5 ? val : 1.0;
      }

      _getEffectiveBpm(baseBpm) {
        return Math.round(baseBpm * this._getBlinkSpeed());
      }

      _updateTimerHud(animateTick) {
        if (!this.dom.hudTimer || !this.dom.hudTimerCard) return;
        const sec = Math.max(0, Math.ceil(this.timeRemaining));
        this.dom.hudTimer.textContent = `${sec}s`;
        const isWarning = sec <= 10 && sec > 0;
        this.dom.hudTimerCard.classList.toggle('warning', isWarning);

        if (animateTick) {
          this.dom.hudTimer.classList.remove('timer-tick');
          void this.dom.hudTimer.offsetWidth;
          this.dom.hudTimer.classList.add('timer-tick');
        }
      }

      _updateAllHud(animateScore) {
        if (!this.currentLevel) return;
        this.dom.hudLevelName.textContent = this.currentLevel.code;
        this.dom.hudBpm.textContent = String(Math.round(this.clock.bpm));
        this.dom.hudScore.textContent = String(this.score).padStart(5, '0');
        this.dom.hudCombo.textContent = `x${this.combo}`;
        this.dom.hudAccuracy.textContent = `${this._getAccuracyPercent()}%`;
        this.dom.hudCheckpointBadge.classList.toggle('hidden', !this.checkpointReached);
        this._updateTimerHud(false);

        const coreEls = this.dom.hudCores.children;
        for (let i = 0; i < coreEls.length; i++) {
          coreEls[i].className = i < this.cores ? 'core-dot active' : 'core-dot lost';
        }

        if (animateScore) {
          this.dom.hudScore.classList.remove('score-pop');
          void this.dom.hudScore.offsetWidth;
          this.dom.hudScore.classList.add('score-pop');
        }
      }

      _refreshLevelSelectStats() {
        for (let i = 0; i < Pulse.LEVELS.length; i++) {
          const rec = this.saveData.records[i] || { score: 0, grade: '—' };
          const sEl = document.getElementById(`bestScore${i}`);
          const gEl = document.getElementById(`bestGrade${i}`);
          if (sEl) sEl.textContent = String(rec.score);
          if (gEl) gEl.textContent = rec.grade;
        }
      }
    }

    window.addEventListener('DOMContentLoaded', () => {
      Pulse.game = new Game();
    });
  })(window);
