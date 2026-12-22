(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  /**
   * Computes smooth ping-pong with dwell pauses at endpoints so hazards
   * telegraph before moving across paths.
   */
  function pingPongWithDwell(t01) {
    // 0.00 -> 0.14: dwell at 0 (telegraph before moving to 1)
    // 0.14 -> 0.50: move 0 -> 1
    // 0.50 -> 0.64: dwell at 1 (telegraph before moving to 0)
    // 0.64 -> 1.00: move 1 -> 0
    const p = ((t01 % 1) + 1) % 1;
    let pos = 0;
    let warning = 0;

    if (p < 0.14) {
      pos = 0;
      warning = p / 0.14;
    } else if (p < 0.5) {
      const m = (p - 0.14) / 0.36;
      pos = m * m * m * (m * (m * 6 - 15) + 10);
    } else if (p < 0.64) {
      pos = 1;
      warning = (p - 0.5) / 0.14;
    } else {
      const m = (p - 0.64) / 0.36;
      pos = 1 - m * m * m * (m * (m * 6 - 15) + 10);
    }

    return { pos, warning };
  }

  function distPointToSegmentSq(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    return (px - cx) * (px - cx) + (py - cy) * (py - cy);
  }

  class ObstacleManager {
    constructor() {
      this.obstacles = [];
    }

    load(defs) {
      this.obstacles = (defs || []).map((d) => ({
        ...d,
        x: d.x || d.x1 || 0,
        y: d.y || d.y1 || 0,
        angle: 0,
        warning: 0,
      }));
    }

    update(clock) {
      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        const cycleDur = (ob.beatsPerCycle || 4) * clock.beatDuration;
        const phase = (clock.elapsed / cycleDur) + (ob.phaseOffset || 0);

        if (ob.type === 'horizontal') {
          const res = pingPongWithDwell(phase);
          ob.x = ob.x1 + (ob.x2 - ob.x1) * res.pos;
          ob.y = ob.y;
          ob.warning = res.warning;
        } else if (ob.type === 'vertical') {
          const res = pingPongWithDwell(phase);
          ob.x = ob.x;
          ob.y = ob.y1 + (ob.y2 - ob.y1) * res.pos;
          ob.warning = res.warning;
        } else if (ob.type === 'rotator') {
          const revDur = (ob.beatsPerRev || 6) * clock.beatDuration;
          const exactRev = (clock.elapsed / revDur) + (ob.phaseOffset || 0);
          ob.angle = exactRev * Math.PI * 2;
          // Subtle pulse warning right on each beat
          ob.warning = clock.beatPhase > 0.72 ? (clock.beatPhase - 0.72) / 0.28 : 0;
        }
      }
    }

    checkCollision(playerRect) {
      // Slightly forgiving arcade hitbox (3px inset) for fair collision feel
      const px = playerRect.x + 3;
      const py = playerRect.y + 3;
      const pw = Math.max(4, playerRect.w - 6);
      const ph = Math.max(4, playerRect.h - 6);
      const pcx = px + pw * 0.5;
      const pcy = py + ph * 0.5;
      const pRadius = Math.min(pw, ph) * 0.45;

      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        if (ob.type === 'horizontal' || ob.type === 'vertical') {
          if (
            px < ob.x + ob.w &&
            px + pw > ob.x &&
            py < ob.y + ob.h &&
            py + ph > ob.y
          ) {
            return ob;
          }
        } else if (ob.type === 'rotator') {
          // Center hub check
          const hubRadius = ob.hubRadius || 10;
          const dxHub = pcx - ob.cx;
          const dyHub = pcy - ob.cy;
          if (dxHub * dxHub + dyHub * dyHub < (hubRadius + pRadius) * (hubRadius + pRadius)) {
            return ob;
          }

          // Check each rotating laser arm
          const arms = ob.arms || 2;
          const thickness = (ob.bladeThickness || 7) * 0.5 + pRadius;
          const threshSq = thickness * thickness;
          for (let a = 0; a < arms; a++) {
            const ang = ob.angle + (Math.PI * 2 * a) / arms;
            const bx = ob.cx + Math.cos(ang) * ob.radius;
            const by = ob.cy + Math.sin(ang) * ob.radius;
            if (distPointToSegmentSq(pcx, pcy, ob.cx, ob.cy, bx, by) <= threshSq) {
              return ob;
            }
          }
        }
      }
      return null;
    }

    render(ctx, beatPulseAlpha) {
      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        if (ob.type === 'horizontal' || ob.type === 'vertical') {
          this._renderMover(ctx, ob);
        } else if (ob.type === 'rotator') {
          this._renderRotator(ctx, ob, beatPulseAlpha);
        }
      }
    }

    _renderMover(ctx, ob) {
      ctx.save();
      // Draw track rail first so movement path is always predictable
      ctx.strokeStyle = 'rgba(255, 59, 127, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      if (ob.type === 'horizontal') {
        const cy = ob.y + ob.h * 0.5;
        ctx.moveTo(ob.x1 + ob.w * 0.5, cy);
        ctx.lineTo(ob.x2 + ob.w * 0.5, cy);
      } else {
        const cx = ob.x + ob.w * 0.5;
        ctx.moveTo(cx, ob.y1 + ob.h * 0.5);
        ctx.lineTo(cx, ob.y2 + ob.h * 0.5);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Warning halo before reversal/launch
      if (ob.warning > 0) {
        ctx.strokeStyle = `rgba(255, 209, 102, ${0.35 + ob.warning * 0.55})`;
        ctx.lineWidth = 2.5;
        const pad = 4 + (1 - ob.warning) * 6;
        ctx.strokeRect(ob.x - pad, ob.y - pad, ob.w + pad * 2, ob.h + pad * 2);
      }

      // Main hazard block
      ctx.fillStyle = '#2b091c';
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);

      // Diagonal hazard stripes
      ctx.save();
      ctx.beginPath();
      ctx.rect(ob.x, ob.y, ob.w, ob.h);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 59, 127, 0.45)';
      ctx.lineWidth = 4;
      for (let sx = -ob.h; sx < ob.w + ob.h; sx += 12) {
        ctx.beginPath();
        ctx.moveTo(ob.x + sx, ob.y + ob.h);
        ctx.lineTo(ob.x + sx + ob.h, ob.y);
        ctx.stroke();
      }
      ctx.restore();

      // Glowing border
      ctx.shadowColor = ob.warning > 0.2 ? '#ffd166' : '#ff3b7f';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = ob.warning > 0.2 ? '#ffd166' : '#ff3b7f';
      ctx.lineWidth = 2;
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);

      // Center core pulse
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ob.x + ob.w * 0.5 - 3, ob.y + ob.h * 0.5 - 3, 6, 6);
      ctx.restore();
    }

    _renderRotator(ctx, ob, beatPulseAlpha) {
      ctx.save();
      // Outer danger orbit guide (predictable visual indicator)
      ctx.strokeStyle = `rgba(255, 59, 127, ${0.16 + beatPulseAlpha * 0.14})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.arc(ob.cx, ob.cy, ob.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const arms = ob.arms || 2;
      ctx.shadowColor = '#ff3b7f';
      ctx.shadowBlur = 14;

      for (let a = 0; a < arms; a++) {
        const ang = ob.angle + (Math.PI * 2 * a) / arms;
        const bx = ob.cx + Math.cos(ang) * ob.radius;
        const by = ob.cy + Math.sin(ang) * ob.radius;

        // Outer beam
        ctx.strokeStyle = '#ff3b7f';
        ctx.lineWidth = ob.bladeThickness || 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ob.cx, ob.cy);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Inner white hot core
        ctx.strokeStyle = '#ffe3ee';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ob.cx, ob.cy);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // Hub
      ctx.fillStyle = '#180515';
      ctx.strokeStyle = ob.warning > 0.2 ? '#ffd166' : '#ff3b7f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ob.cx, ob.cy, ob.hubRadius || 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  Pulse.ObstacleManager = ObstacleManager;
})(window);
