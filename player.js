(function (global) {
  'use strict';

  const Pulse = (global.Pulse = global.Pulse || {});

  class Player {
    constructor(particles) {
      const C = Pulse.CONSTANTS;
      this.w = C.PLAYER_WIDTH;
      this.h = C.PLAYER_HEIGHT;
      this.particles = particles;

      this.x = 80;
      this.y = 500;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;

      this.grounded = false;
      this.standingPlatform = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumpHeld = false;

      // Visual & animation state
      this.animState = 'idle'; // idle | run | jump | fall | land | death
      this.animTime = 0;
      this.landAnimTimer = 0;
      this.deathTimer = 0;
      this.isDead = false;
      this.invulnTimer = 0;
      this.scaleX = 1;
      this.scaleY = 1;
      this.trail = [];
      this.trailTimer = 0;
    }

    spawn(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.grounded = false;
      this.standingPlatform = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.animState = 'idle';
      this.animTime = 0;
      this.landAnimTimer = 0;
      this.deathTimer = 0;
      this.isDead = false;
      this.scaleX = 1;
      this.scaleY = 1;
      this.trail.length = 0;
    }

    triggerDeath() {
      if (this.isDead) return;
      this.isDead = true;
      this.deathTimer = 0.55;
      this.animState = 'death';
      this.vx = 0;
      this.vy = 0;
      if (this.particles) {
        this.particles.emitBurst(
          this.x + this.w * 0.5,
          this.y + this.h * 0.5,
          26,
          '#ff3b7f',
          70,
          290,
          4.2,
          0.55,
          360
        );
        this.particles.spawnShockwave(this.x + this.w * 0.5, this.y + this.h * 0.5, 95, '#ff3b7f', 0.4, 3);
      }
    }

    /**
     * Step player physics & collision against active platforms only.
     * Returns { jumped, landedPlatform, fellOut }.
     */
    update(dt, input, platforms) {
      const C = Pulse.CONSTANTS;
      const result = {
        jumped: false,
        landedPlatform: null,
        fellOut: false,
      };

      this.animTime += dt;
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.landAnimTimer > 0) this.landAnimTimer = Math.max(0, this.landAnimTimer - dt);

      // Smooth squash & stretch recovery
      this.scaleX += (1 - this.scaleX) * Math.min(1, dt * 15);
      this.scaleY += (1 - this.scaleY) * Math.min(1, dt * 15);

      if (this.isDead) {
        this.deathTimer = Math.max(0, this.deathTimer - dt);
        return result;
      }

      // 1. Horizontal input & acceleration/friction
      const wasIdle = Math.abs(this.vx) < 10;
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveDir !== 0) {
        if (wasIdle && this.grounded) {
          this.scaleX = 1.12;
          this.scaleY = 0.9;
        }
        this.facing = moveDir;
        const accel = this.grounded ? C.MOVE_ACCEL : C.AIR_ACCEL;
        this.vx += moveDir * accel * dt;
        if (Math.abs(this.vx) > C.MAX_RUN_SPEED) {
          this.vx = Math.sign(this.vx) * C.MAX_RUN_SPEED;
        }
      } else {
        const decel = (this.grounded ? C.GROUND_FRICTION : C.AIR_DRAG) * dt;
        if (Math.abs(this.vx) <= decel) {
          this.vx = 0;
        } else {
          this.vx -= Math.sign(this.vx) * decel;
        }
      }

      // 2. Jump buffer & Coyote time (strictly prevents double jumping)
      if (input.jumpJustPressed) {
        this.jumpBufferTimer = C.JUMP_BUFFER_TIME;
      } else if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      // Verify standing platform is still active; if it deactivated, lose ground immediately without coyote grace
      if (this.grounded && this.standingPlatform && !this.standingPlatform.isActive) {
        this.grounded = false;
        this.standingPlatform = null;
        this.coyoteTimer = 0;
      }

      if (this.grounded) {
        this.coyoteTimer = C.COYOTE_TIME;
      } else if (this.coyoteTimer > 0) {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      // Execute jump only if grounded or within coyote window after walking off an active ledge
      if (this.jumpBufferTimer > 0 && (this.grounded || this.coyoteTimer > 0)) {
        this.vy = C.JUMP_VELOCITY;
        this.grounded = false;
        this.standingPlatform = null;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.scaleX = 0.78;
        this.scaleY = 1.24;
        result.jumped = true;

        if (this.particles) {
          this.particles.emitBurst(
            this.x + this.w * 0.5,
            this.y + this.h,
            8,
            '#00f5ff',
            35,
            120,
            2.8,
            0.28,
            200
          );
          this.particles.emitBurst(
            this.x + this.w * 0.5,
            this.y + this.h,
            4,
            '#7df9ff',
            50,
            140,
            2.0,
            0.22,
            160
          );
        }
      }

      // Variable jump height when jump button is released early
      if (input.jumpJustReleased && this.vy < -120) {
        this.vy *= C.JUMP_CUT_MULTIPLIER;
      }

      // 3. Apply Gravity
      this.vy = Math.min(C.MAX_FALL_SPEED, this.vy + C.GRAVITY * dt);

      // 4. Move X & resolve solid platform sides
      this.x += this.vx * dt;
      if (this.x < 8) {
        this.x = 8;
        this.vx = Math.max(0, this.vx);
      } else if (this.x + this.w > C.WIDTH - 8) {
        this.x = C.WIDTH - 8 - this.w;
        this.vx = Math.min(0, this.vx);
      }

      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (!p.isActive || !p.solid) continue;
        if (this._overlaps(this.x, this.y, this.w, this.h, p.x, p.y, p.w, p.h)) {
          if (this.vx > 0) {
            this.x = p.x - this.w;
            this.vx = 0;
          } else if (this.vx < 0) {
            this.x = p.x + p.w;
            this.vx = 0;
          }
        }
      }

      // 5. Move Y & resolve active platform landings
      const prevBottom = this.y + this.h;
      const wasGrounded = this.grounded;
      this.y += this.vy * dt;
      this.grounded = false;
      this.standingPlatform = null;

      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (!p.isActive) continue; // NEVER collide with inactive platforms

        const overlapsX = this.x + this.w > p.x + 2 && this.x < p.x + p.w - 2;
        if (!overlapsX) continue;

        if (this.vy >= 0) {
          const newBottom = this.y + this.h;
          if (prevBottom <= p.y + 8 && newBottom >= p.y) {
            this.y = p.y - this.h;
            if (!wasGrounded && this.vy > 140) {
              this.scaleX = 1.24;
              this.scaleY = 0.76;
              this.landAnimTimer = 0.14;
              result.landedPlatform = p;
              if (this.particles) {
                this.particles.emitLanding(this.x + this.w * 0.5, this.y + this.h, p.glowColor || '#00f5ff');
              }
            } else if (!wasGrounded) {
              result.landedPlatform = p;
            }
            this.vy = 0;
            this.grounded = true;
            this.standingPlatform = p;
            break;
          }
        } else if (p.solid && this._overlaps(this.x, this.y, this.w, this.h, p.x, p.y, p.w, p.h)) {
          // Head bump on solid structural blocks only
          this.y = p.y + p.h;
          this.vy = 0;
        }
      }

      // 6. Trail particles & ribbon when airborne or sprinting fast
      this.trailTimer += dt;
      if (this.trailTimer >= 0.024) {
        this.trailTimer = 0;
        this.trail.unshift({
          x: this.x + this.w * 0.5,
          y: this.y + this.h * 0.45,
          alpha: 0.75,
        });
        if (this.trail.length > 10) this.trail.pop();

        if (!this.grounded && this.particles && Math.abs(this.vy) > 90) {
          this.particles.spawnParticle(
            this.x + this.w * 0.5 + (Math.random() - 0.5) * 8,
            this.y + this.h - 4,
            -this.vx * 0.15,
            25,
            2.4,
            this.vy < 0 ? '#00f5ff' : '#b84dff',
            0.22,
            0,
            true
          );
        }
      }
      for (let i = 0; i < this.trail.length; i++) {
        this.trail[i].alpha *= 0.86;
      }

      // 7. Determine Animation State
      if (!this.grounded) {
        this.animState = this.vy < 0 ? 'jump' : 'fall';
      } else if (this.landAnimTimer > 0) {
        this.animState = 'land';
      } else if (Math.abs(this.vx) > 28) {
        this.animState = 'run';
      } else {
        this.animState = 'idle';
      }

      // 8. Bottom void fall check
      if (this.y > C.HEIGHT + 36) {
        result.fellOut = true;
      }

      return result;
    }

    _overlaps(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    render(ctx) {
      if (this.isDead) return;

      // Invulnerability blink
      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
        return;
      }

      ctx.save();

      // Render energy scarf / motion trail
      if (this.trail.length > 1) {
        for (let i = 0; i < this.trail.length - 1; i++) {
          const p0 = this.trail[i];
          const p1 = this.trail[i + 1];
          ctx.strokeStyle = `rgba(0, 245, 255, ${p0.alpha * 0.45})`;
          ctx.lineWidth = Math.max(1, 6 - i * 0.55);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      const cx = this.x + this.w * 0.5;
      const bottomY = this.y + this.h;
      ctx.translate(cx, bottomY);
      const idleBreath = this.animState === 'idle' ? Math.sin(this.animTime * 3.2) : 0;
      ctx.scale(
        this.facing * this.scaleX * (1 + idleBreath * 0.025),
        this.scaleY * (1 - idleBreath * 0.02)
      );

      const bob = this.animState === 'idle' ? idleBreath * 1.8 : 0;
      const stride = this.animState === 'run' ? Math.sin(this.animTime * 18) : 0;
      const lean = this.animState === 'run' ? 0.12 : this.animState === 'jump' ? -0.06 : this.animState === 'fall' ? 0.08 : 0;
      ctx.rotate(lean);

      // Subtle glowing outline aura
      ctx.shadowColor = '#00f5ff';
      ctx.shadowBlur = this.animState === 'idle' ? 14 + idleBreath * 3 : 14;

      // Legs
      ctx.strokeStyle = '#7df9ff';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      if (this.animState === 'jump') {
        // Tucked upward stride
        this._drawLimb(ctx, -4, -14, -7, -2);
        this._drawLimb(ctx, 4, -14, 7, -5);
      } else if (this.animState === 'fall') {
        this._drawLimb(ctx, -4, -14, -6, 0);
        this._drawLimb(ctx, 4, -14, 6, -2);
      } else if (this.animState === 'land') {
        this._drawLimb(ctx, -5, -12, -8, 0);
        this._drawLimb(ctx, 5, -12, 8, 0);
      } else {
        this._drawLimb(ctx, -3, -14, -3 + stride * 7, 0);
        this._drawLimb(ctx, 3, -14, 3 - stride * 7, 0);
      }

      // Torso armor
      ctx.fillStyle = '#0e1d42';
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 2;
      this._roundRect(ctx, -8, -28 + bob, 16, 15, 4);
      ctx.fill();
      ctx.stroke();

      // Chest neon reactor core
      ctx.fillStyle = '#b84dff';
      ctx.fillRect(-2, -23 + bob, 6, 5);

      // Trailing energy arm
      ctx.strokeStyle = '#b84dff';
      ctx.lineWidth = 3.2;
      const armSwing = this.animState === 'run' ? -stride * 6 : this.animState === 'jump' ? -7 : 2;
      this._drawLimb(ctx, -5, -24 + bob, -10, -15 + armSwing + bob);
      this._drawLimb(ctx, 5, -24 + bob, 9, -15 - armSwing + bob);

      // Futuristic cyber helmet
      ctx.fillStyle = '#122654';
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 2;
      this._roundRect(ctx, -8, -39 + bob, 16, 12, 5);
      ctx.fill();
      ctx.stroke();

      // Glowing visor slit
      ctx.fillStyle = '#00f5ff';
      ctx.fillRect(0, -35 + bob, 7, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(3, -34 + bob, 3, 2);

      ctx.restore();
    }

    _drawLimb(ctx, x1, y1, x2, y2) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  }

  Pulse.Player = Player;
})(window);
