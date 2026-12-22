(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  class ParticleSystem {
    constructor(maxParticles = 320, maxRings = 48, maxTexts = 24) {
      this.particles = Array.from({ length: maxParticles }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 3,
        color: '#00f5ff',
        gravity: 0,
        glow: false,
      }));

      this.rings = Array.from({ length: maxRings }, () => ({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        maxRadius: 80,
        life: 0,
        maxLife: 0.4,
        color: '#00f5ff',
        lineWidth: 2,
        isRect: false,
        w: 0,
        h: 0,
      }));

      this.texts = Array.from({ length: maxTexts }, () => ({
        active: false,
        x: 0,
        y: 0,
        vy: -48,
        life: 0,
        maxLife: 0.85,
        text: '',
        color: '#00f5ff',
      }));
    }

    clear() {
      for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
      for (let i = 0; i < this.rings.length; i++) this.rings[i].active = false;
      for (let i = 0; i < this.texts.length; i++) this.texts[i].active = false;
    }

    spawnParticle(x, y, vx, vy, size, color, maxLife = 0.45, gravity = 0, glow = false) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active) {
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = vx;
          p.vy = vy;
          p.size = size;
          p.color = color;
          p.life = 0;
          p.maxLife = maxLife;
          p.gravity = gravity;
          p.glow = glow;
          return;
        }
      }
    }

    emitBurst(x, y, count, color, speedMin = 40, speedMax = 190, size = 3.2, life = 0.42, gravity = 280) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        this.spawnParticle(
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          size * (0.7 + Math.random() * 0.6),
          color,
          life * (0.8 + Math.random() * 0.4),
          gravity,
          true
        );
      }
    }

    emitLanding(x, y, color) {
      for (let i = 0; i < 10; i++) {
        const dir = i < 5 ? -1 : 1;
        const vx = dir * (35 + Math.random() * 115);
        const vy = -(25 + Math.random() * 90);
        this.spawnParticle(x + (Math.random() - 0.5) * 14, y, vx, vy, 2.8, color, 0.34, 340, true);
      }
    }

    emitPlatformActivate(platform, color) {
      // Expanding rectangular neon ring around platform
      this.spawnRectRing(platform.x, platform.y, platform.w, platform.h, color, 0.36);
      // Small edge sparks
      for (let i = 0; i < 6; i++) {
        const px = platform.x + Math.random() * platform.w;
        const py = platform.y + (Math.random() > 0.5 ? 0 : platform.h);
        this.spawnParticle(px, py, (Math.random() - 0.5) * 50, -(20 + Math.random() * 55), 2.5, color, 0.32, 80, true);
      }
    }

    spawnShockwave(x, y, maxRadius, color, maxLife = 0.48, lineWidth = 2.5) {
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (!r.active) {
          r.active = true;
          r.isRect = false;
          r.x = x;
          r.y = y;
          r.radius = 8;
          r.maxRadius = maxRadius;
          r.life = 0;
          r.maxLife = maxLife;
          r.color = color;
          r.lineWidth = lineWidth;
          return;
        }
      }
    }

    spawnRectRing(x, y, w, h, color, maxLife = 0.35) {
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (!r.active) {
          r.active = true;
          r.isRect = true;
          r.x = x;
          r.y = y;
          r.w = w;
          r.h = h;
          r.life = 0;
          r.maxLife = maxLife;
          r.color = color;
          r.lineWidth = 2;
          return;
        }
      }
    }

    spawnFloatingText(x, y, text, color = '#00f5ff') {
      for (let i = 0; i < this.texts.length; i++) {
        const t = this.texts[i];
        if (!t.active) {
          t.active = true;
          t.x = x;
          t.y = y;
          t.vy = -52;
          t.life = 0;
          t.maxLife = 0.85;
          t.text = text;
          t.color = color;
          return;
        }
      }
    }

    update(dt) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (!r.active) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.active = false;
        }
      }

      for (let i = 0; i < this.texts.length; i++) {
        const t = this.texts[i];
        if (!t.active) continue;
        t.life += dt;
        if (t.life >= t.maxLife) {
          t.active = false;
          continue;
        }
        t.y += t.vy * dt;
        t.vy *= 0.96;
      }
    }

    render(ctx) {
      ctx.save();
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (!r.active) continue;
        const t = r.life / r.maxLife;
        const alpha = (1 - t) * 0.85;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * (1 - t * 0.5);

        if (r.isRect) {
          const pad = t * 18;
          ctx.strokeRect(r.x - pad, r.y - pad * 0.6, r.w + pad * 2, r.h + pad * 1.2);
        } else {
          const radius = r.radius + (r.maxRadius - r.radius) * t;
          ctx.beginPath();
          ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        const t = p.life / p.maxLife;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = p.color;
        const sz = p.size * (1 - t * 0.45);
        ctx.fillRect(p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
      }

      ctx.textAlign = 'center';
      ctx.font = '800 14px "Cascadia Code", Consolas, monospace';
      for (let i = 0; i < this.texts.length; i++) {
        const ft = this.texts[i];
        if (!ft.active) continue;
        const t = ft.life / ft.maxLife;
        ctx.globalAlpha = Math.min(1, (1 - t) * 1.4);
        ctx.fillStyle = '#030611';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }
  }

  Pulse.ParticleSystem = ParticleSystem;
})(window);
