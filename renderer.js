(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.bgTime = 0;

      // Pre-seeded floating geometric shapes & ambient particles
      this.shapes = Array.from({ length: 16 }, (_, i) => ({
        x: ((i * 197) % 1220) + 30,
        y: ((i * 131) % 620) + 50,
        size: 14 + (i % 4) * 10,
        sides: i % 3 === 0 ? 6 : i % 3 === 1 ? 4 : 3,
        speedY: -8 - (i % 5) * 3,
        rot: i * 0.7,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.2 + (i % 3) * 0.12),
        depth: 0.35 + (i % 4) * 0.15,
        color: i % 2 === 0 ? '#00f5ff' : '#b84dff',
      }));

      this.ambientDots = Array.from({ length: 42 }, (_, i) => ({
        x: (i * 89) % 1280,
        y: (i * 53) % 700,
        r: 1 + (i % 3) * 0.7,
        speed: 10 + (i % 5) * 5,
        alpha: 0.18 + (i % 4) * 0.1,
      }));
    }

    updateBackground(dt, playerX) {
      this.bgTime += dt;
      const C = Pulse.CONSTANTS;
      for (let i = 0; i < this.shapes.length; i++) {
        const s = this.shapes[i];
        s.y += s.speedY * dt;
        s.rot += s.rotSpeed * dt;
        if (s.y < -40) {
          s.y = C.HEIGHT + 40;
          s.x = ((s.x + 173) % (C.WIDTH - 60)) + 30;
        }
      }
      for (let i = 0; i < this.ambientDots.length; i++) {
        const d = this.ambientDots[i];
        d.y -= d.speed * dt;
        if (d.y < 0) d.y = C.HEIGHT;
      }
      this.parallaxOffset = ((playerX || 0) - C.WIDTH * 0.5) * 0.025;
    }

    renderFrame(state) {
      const ctx = this.ctx;
      const C = Pulse.CONSTANTS;
      const {
        level,
        clock,
        platforms,
        obstacles,
        player,
        particles,
        checkpointReached,
        shakeOffset,
        beatFlash,
      } = state;

      ctx.save();
      ctx.clearRect(0, 0, C.WIDTH, C.HEIGHT);

      if (shakeOffset && (shakeOffset.x !== 0 || shakeOffset.y !== 0)) {
        ctx.translate(shakeOffset.x, shakeOffset.y);
      }

      this._renderBackground(ctx, clock, beatFlash);

      if (level) {
        this._renderHints(ctx, level.hints);
        this._renderPlatforms(ctx, platforms, clock);
        this._renderCheckpoint(ctx, level.checkpoint, checkpointReached, clock, player);
        this._renderGoal(ctx, level.goal, clock, player);
        obstacles.render(ctx, clock.beatPulseAlpha);
        particles.render(ctx);
        player.render(ctx);
      }

      this._renderVoidDangerZone(ctx, clock);
      ctx.restore();
    }

    _renderBackground(ctx, clock, beatFlash) {
      const C = Pulse.CONSTANTS;
      const pulse = clock ? clock.beatPulseAlpha : 0;

      // Cleaner, higher-contrast deep obsidian backdrop
      const grad = ctx.createLinearGradient(0, 0, 0, C.HEIGHT);
      grad.addColorStop(0, '#010205');
      grad.addColorStop(0.6, '#040710');
      grad.addColorStop(1, '#060a14');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);

      // Subtle beat-synchronized radial glow
      if (pulse > 0.02 || beatFlash > 0.01) {
        const glowAlpha = Math.min(0.16, pulse * 0.1 + (beatFlash || 0) * 0.08);
        const radial = ctx.createRadialGradient(C.WIDTH * 0.5, C.HEIGHT * 0.45, 40, C.WIDTH * 0.5, C.HEIGHT * 0.45, 680);
        radial.addColorStop(0, `rgba(0, 245, 255, ${glowAlpha})`);
        radial.addColorStop(0.55, `rgba(184, 77, 255, ${glowAlpha * 0.45})`);
        radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
      }

      // Parallax drifting grid lines
      const gridSize = 64;
      const shiftX = ((-this.bgTime * 12) - (this.parallaxOffset || 0)) % gridSize;
      const shiftY = (this.bgTime * 8) % gridSize;

      ctx.strokeStyle = `rgba(0, 245, 255, ${0.045 + pulse * 0.035})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = shiftX; x < C.WIDTH; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, C.HEIGHT);
      }
      for (let y = shiftY; y < C.HEIGHT; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(C.WIDTH, y);
      }
      ctx.stroke();

      // Floating geometric background shapes (subtle, never obscuring gameplay)
      for (let i = 0; i < this.shapes.length; i++) {
        const s = this.shapes[i];
        const sx = s.x - (this.parallaxOffset || 0) * s.depth;
        const scale = 1 + pulse * 0.08;
        ctx.save();
        ctx.translate(sx, s.y);
        ctx.rotate(s.rot);
        ctx.scale(scale, scale);
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = 0.08 + pulse * 0.05;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k <= s.sides; k++) {
          const ang = (k / s.sides) * Math.PI * 2;
          const px = Math.cos(ang) * s.size;
          const py = Math.sin(ang) * s.size;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Atmospheric floating dots
      ctx.fillStyle = '#9beeff';
      for (let i = 0; i < this.ambientDots.length; i++) {
        const d = this.ambientDots[i];
        ctx.globalAlpha = d.alpha;
        ctx.fillRect(d.x - (this.parallaxOffset || 0) * 0.3, d.y, d.r, d.r);
      }
      ctx.globalAlpha = 1;
    }

    _renderHints(ctx, hints) {
      if (!hints || !hints.length) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 11px "Cascadia Code", Consolas, monospace';
      for (let i = 0; i < hints.length; i++) {
        const h = hints[i];
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = h.color || '#00f5ff';
        ctx.fillText(h.text, h.x, h.y);
      }
      ctx.restore();
    }

    _renderPlatforms(ctx, platforms, clock) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        const color = p.glowColor || '#00f5ff';

        if (p.isActive) {
          ctx.save();
          // Neon pulse glow on activation, plus smooth warning glow before disappearing
          const pulseBoost = p.pulseTimer > 0 ? p.pulseTimer * 18 : 0;
          const warnPulse = p.isWarning ? 0.5 + 0.5 * Math.sin(p.warning * Math.PI * 6) : 0;
          ctx.shadowColor = p.isWarning ? '#ffd166' : color;
          ctx.shadowBlur = 12 + pulseBoost + (p.isWarning ? 10 * warnPulse : 0);

          // Body fill
          ctx.fillStyle = p.solid ? '#0d1b3e' : '#081430';
          ctx.globalAlpha = p.isWarning
            ? Math.max(0.45, p.alphaAnim * (0.65 + 0.35 * warnPulse))
            : Math.max(0.75, p.alphaAnim);
          ctx.fillRect(p.x, p.y, p.w, p.h);

          // Glowing top energy bar (smooth blink warning before disappearing)
          ctx.fillStyle = p.isWarning && warnPulse > 0.5 ? '#ffd166' : color;
          ctx.fillRect(p.x, p.y, p.w, 4);

          // Warning countdown bar when about to deactivate
          if (p.isWarning) {
            const remainW = Math.max(0, p.w * (1 - p.warning));
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(p.x, p.y + 4, remainW, 2);
          }

          // Outline
          ctx.strokeStyle = p.isWarning ? '#ffd166' : color;
          ctx.lineWidth = p.pulseTimer > 0 ? 2.8 : p.isWarning ? 2.2 : 1.8;
          ctx.strokeRect(p.x, p.y, p.w, p.h);

          // Pattern badge on rhythmic platforms
          if (p.patternDef && p.patternDef.type !== 'always') {
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 0.82;
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 9px "Cascadia Code", Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.patternDef.label, p.x + p.w * 0.5, p.y + p.h * 0.5 + 1.5);
          }
          ctx.restore();
        } else {
          // Clear inactive non-collidable visual state
          ctx.save();
          const antPulse = p.isAnticipating ? Math.sin(this.bgTime * 14) : 0;
          ctx.globalAlpha = 0.22 + (p.isAnticipating ? p.anticipation * 0.38 + antPulse * 0.08 : 0);
          ctx.shadowColor = color;
          ctx.shadowBlur = p.isAnticipating ? 6 + antPulse * 4 + p.anticipation * 8 : 0;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.4;
          ctx.setLineDash([6, 5]);
          ctx.strokeRect(p.x, p.y, p.w, p.h);
          ctx.setLineDash([]);

          // Anticipation shrink frame right before materializing
          if (p.isAnticipating) {
            const pad = (1 - p.anticipation) * 14;
            ctx.globalAlpha = 0.35 + p.anticipation * 0.5;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(p.x - pad, p.y - pad * 0.4, p.w + pad * 2, p.h + pad * 0.8);
          }

          // Countdown pips showing beats remaining until activation
          if (p.beatsUntilActive > 0) {
            ctx.globalAlpha = 0.7;
            const totalPips = Math.min(3, p.beatsUntilActive);
            const pipGap = 9;
            const startX = p.x + p.w * 0.5 - ((totalPips - 1) * pipGap) * 0.5;
            const cy = p.y + p.h * 0.5;
            for (let k = 0; k < totalPips; k++) {
              ctx.fillStyle = k === 0 && p.isAnticipating ? '#ffffff' : color;
              ctx.beginPath();
              ctx.arc(startX + k * pipGap, cy, 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }
    }

    _renderCheckpoint(ctx, cp, reached, clock, player) {
      if (!cp) return;
      let prox = 0;
      if (player) {
        const dx = (player.x + player.w * 0.5) - cp.x;
        const dy = (player.y + player.h * 0.5) - cp.y;
        prox = Math.max(0, 1 - Math.hypot(dx, dy) / 160);
      }
      ctx.save();
      const color = reached ? '#14f195' : '#4cc9f0';
      const pulse = (reached ? 1 + clock.beatPulseAlpha * 0.18 : 1) + prox * 0.08;

      ctx.shadowColor = color;
      ctx.shadowBlur = (reached ? 18 : 10) + prox * 14;

      // Pole
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y + 44);
      ctx.lineTo(cp.x, cp.y - 6);
      ctx.stroke();

      // Floating diamond beacon
      ctx.translate(cp.x, cp.y - 12);
      ctx.scale(pulse, pulse);
      ctx.rotate(this.bgTime * (reached ? 2.4 : 0.9));
      ctx.fillStyle = reached ? '#14f195' : 'rgba(76, 201, 240, 0.35)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-11, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      ctx.save();
      ctx.font = '800 9px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.fillText(reached ? 'CP ACTIVE' : 'CHECKPOINT', cp.x, cp.y - 28);
      ctx.restore();
    }

    _renderGoal(ctx, goal, clock, player) {
      if (!goal) return;
      let prox = 0;
      if (player) {
        const dx = (player.x + player.w * 0.5) - goal.x;
        const dy = (player.y + player.h * 0.5) - goal.y;
        prox = Math.max(0, 1 - Math.hypot(dx, dy) / 180);
      }
      ctx.save();
      const pulse = 1 + clock.beatPulseAlpha * 0.14 + prox * 0.08;
      ctx.translate(goal.x, goal.y);
      ctx.scale(pulse, pulse);

      // Outer portal ring
      ctx.shadowColor = '#00f5ff';
      ctx.shadowBlur = 22 + prox * 16;
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, goal.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating inner arcs
      ctx.rotate(this.bgTime * 2.2);
      ctx.strokeStyle = '#b84dff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, goal.radius - 7, 0, Math.PI * 1.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, goal.radius - 7, Math.PI, Math.PI * 1.9);
      ctx.stroke();

      // Core glow
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, goal.radius - 8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, 'rgba(0, 245, 255, 0.7)');
      grad.addColorStop(1, 'rgba(184, 77, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, goal.radius - 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.font = '800 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('GOAL PORTAL', goal.x, goal.y - goal.radius - 10);
      ctx.restore();
    }

    _renderVoidDangerZone(ctx, clock) {
      const C = Pulse.CONSTANTS;
      const pulse = clock ? clock.beatPulseAlpha : 0;
      const grad = ctx.createLinearGradient(0, C.HEIGHT - 36, 0, C.HEIGHT);
      grad.addColorStop(0, 'rgba(255, 59, 127, 0)');
      grad.addColorStop(1, `rgba(255, 59, 127, ${0.18 + pulse * 0.14})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, C.HEIGHT - 36, C.WIDTH, 36);
    }
  }

  Pulse.Renderer = Renderer;
})(window);
