import { getMood, getThoughtPrompt } from '../engine/simulation';
import { getSkyPalette } from '../engine/time';
import type { CompanionState, RoomThemeId } from '../engine/types';
import { drawCompanionSprite } from './sprites';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  kind: 'heart' | 'star' | 'bubble' | 'crumb' | 'zzz' | 'ring';
  color: string;
}

interface AmbientFlake {
  x: number;
  y: number;
  speed: number;
  drift: number;
  size: number;
  phase: number;
}

export class HabitatRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private state: CompanionState;
  private rafId: number | null = null;
  private lastFrameMs = 0;

  private petXRatio = 0.5;
  private petTargetXRatio = 0.5;
  private facing: 1 | -1 = 1;
  private nextWanderAt = 0;

  private bounceY = 0;
  private bounceVy = 0;
  private squashX = 1;
  private squashY = 1;
  private eatingTimer = 0;
  private lookX = 0;
  private lookY = 0;

  private particles: Particle[] = [];
  private ambient: AmbientFlake[] = [];
  private onPetTap: () => void;
  private onMessTap: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialState: CompanionState,
    callbacks: { onPetTap: () => void; onMessTap: () => void }
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.state = initialState;
    this.onPetTap = callbacks.onPetTap;
    this.onMessTap = callbacks.onMessTap;

    for (let i = 0; i < 24; i += 1) {
      this.ambient.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.04 + Math.random() * 0.08,
        drift: (Math.random() - 0.5) * 0.04,
        size: 2 + Math.random() * 3.5,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.bindPointerEvents();
  }

  public setState(nextState: CompanionState): void {
    this.state = nextState;
  }

  public triggerEffect(
    kind: 'eat' | 'pet' | 'clean' | 'heal' | 'evolve' | 'hatch' | 'sleep' | 'wake'
  ): void {
    const { width, height } = this.getCssSize();
    const px = width * this.petXRatio;
    const py = height * 0.66;

    if (kind === 'pet') {
      this.bounceVy = 190;
      this.squashX = 1.18;
      this.squashY = 0.84;
      this.spawnBurst(px, py - 24, 'heart', '#E86A4A', 7);
    } else if (kind === 'eat') {
      this.eatingTimer = 1.25;
      this.bounceVy = 120;
      this.spawnBurst(px, py - 10, 'crumb', '#E5A93B', 10);
    } else if (kind === 'clean') {
      this.bounceVy = 160;
      this.spawnBurst(px, py - 15, 'bubble', '#7BC4F0', 14);
    } else if (kind === 'heal') {
      this.bounceVy = 170;
      this.spawnBurst(px, py - 20, 'star', '#4E9A6F', 12);
    } else if (kind === 'evolve' || kind === 'hatch') {
      this.bounceVy = 260;
      this.squashX = 1.25;
      this.squashY = 0.76;
      this.spawnBurst(px, py - 20, 'star', '#F4C44E', 22);
      this.particles.push({
        x: px,
        y: py - 20,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.9,
        size: 16,
        kind: 'ring',
        color: '#F4C44E',
      });
    } else if (kind === 'wake') {
      this.bounceVy = 150;
      this.spawnBurst(px, py - 30, 'star', '#F4C44E', 6);
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    kind: Particle['kind'],
    color: string,
    count: number
  ): void {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 35 + Math.random() * 85;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.55,
        size: 5 + Math.random() * 5,
        kind,
        color,
      });
    }
  }

  private getCssSize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      width: Math.max(240, rect.width || 360),
      height: Math.max(200, rect.height || 280),
    };
  }

  private resizeIfNeeded(): { width: number; height: number } {
    const { width, height } = this.getCssSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  private bindPointerEvents(): void {
    const handlePointerMove = (ev: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      this.lookX = Math.max(-1, Math.min(1, nx));
      this.lookY = Math.max(-1, Math.min(1, ny));
    };

    const handlePointerDown = (ev: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);

      // Check if user tapped a floor mess first
      const floorY = h * 0.82;
      for (const mess of this.state.messes) {
        const mx = w * mess.xRatio;
        if (Math.hypot(x - mx, y - floorY) < 30) {
          this.onMessTap();
          return;
        }
      }

      // Check if user tapped the companion (generous hit area for touch!)
      const petX = w * this.petXRatio;
      const petY = h * 0.68;
      if (Math.hypot(x - petX, y - petY) < Math.min(w, h) * 0.34) {
        this.onPetTap();
      } else if (!this.state.isSleeping && this.state.stage !== 'egg') {
        // Companion walks curiously toward tapped spot!
        this.petTargetXRatio = Math.max(0.2, Math.min(0.8, x / w));
        this.facing = this.petTargetXRatio >= this.petXRatio ? 1 : -1;
      }
    };

    this.canvas.addEventListener('pointermove', handlePointerMove);
    this.canvas.addEventListener('pointerdown', handlePointerDown);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;
      this.update(dt, nowMs / 1000);
      this.render(nowMs / 1000);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private update(dt: number, timeSec: number): void {
    // Spring bounce physics
    if (this.bounceY > 0 || this.bounceVy !== 0) {
      this.bounceY += this.bounceVy * dt;
      this.bounceVy -= 760 * dt;
      if (this.bounceY <= 0) {
        this.bounceY = 0;
        if (Math.abs(this.bounceVy) > 70) {
          this.bounceVy = -this.bounceVy * 0.25;
          this.squashX = 1.12;
          this.squashY = 0.89;
        } else {
          this.bounceVy = 0;
        }
      }
    }

    // Relax squash & stretch smoothly
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 11);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 11);

    if (this.eatingTimer > 0) {
      this.eatingTimer = Math.max(0, this.eatingTimer - dt);
    }

    // Gentle autonomous wandering when awake
    if (this.state.stage === 'egg' || this.state.isSleeping) {
      this.petTargetXRatio = 0.5;
    } else if (timeSec > this.nextWanderAt) {
      this.petTargetXRatio = 0.26 + Math.random() * 0.48;
      this.nextWanderAt = timeSec + 4 + Math.random() * 5;
    }

    const dx = this.petTargetXRatio - this.petXRatio;
    if (Math.abs(dx) > 0.008) {
      const step = Math.sign(dx) * Math.min(Math.abs(dx), dt * 0.16);
      this.petXRatio += step;
      this.facing = dx >= 0 ? 1 : -1;
    }

    // Periodic sleep Zzz particle
    if (this.state.isSleeping && Math.random() < dt * 1.1) {
      const { width, height } = this.getCssSize();
      this.particles.push({
        x: width * this.petXRatio + 20,
        y: height * 0.52,
        vx: 10 + Math.random() * 10,
        vy: -24 - Math.random() * 14,
        life: 0,
        maxLife: 1.8,
        size: 13,
        kind: 'zzz',
        color: '#E9EEF9',
      });
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      if (!p) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') {
        p.size += dt * 165;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'crumb') p.vy += 210 * dt;
        if (p.kind === 'bubble') p.vy -= 18 * dt;
      }
    }

    // Update ambient weather particles
    for (const flake of this.ambient) {
      flake.y += flake.speed * dt;
      flake.x += (flake.drift + Math.sin(timeSec + flake.phase) * 0.015) * dt;
      if (flake.y > 1.05) {
        flake.y = -0.05;
        flake.x = Math.random();
      }
      if (flake.x < -0.05) flake.x = 1.05;
      if (flake.x > 1.05) flake.x = -0.05;
    }
  }

  private drawSkyAndWindow(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    timeSec: number,
    room: RoomThemeId
  ): void {
    const forceNight = this.state.isSleeping || room === 'observatory';
    const sky = getSkyPalette(new Date(), forceNight);

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.76);
    skyGrad.addColorStop(0, sky.top);
    skyGrad.addColorStop(0.55, sky.mid);
    skyGrad.addColorStop(1, sky.bottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Stars at dusk/night or observatory
    if (sky.starOpacity > 0.05) {
      ctx.save();
      for (let i = 0; i < 28; i += 1) {
        const sx = ((i * 73.7) % 1) * w;
        const sy = ((i * 41.3) % 1) * h * 0.56;
        const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 2.2 + i * 1.9);
        ctx.fillStyle = `rgba(255, 251, 232, ${sky.starOpacity * twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 2 : 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Sun or Moon
    ctx.save();
    const cx = w * 0.78;
    const cy = h * 0.22;
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
    glow.addColorStop(0, sky.celestialColor);
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = sky.celestialColor;
    if (sky.phase === 'night') {
      // Clean geometric crescent moon without halo cutout artifact
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0.28 * Math.PI, 1.72 * Math.PI, false);
      ctx.quadraticCurveTo(
        cx - 2,
        cy,
        cx + Math.cos(0.28 * Math.PI) * 17,
        cy + Math.sin(0.28 * Math.PI) * 17
      );
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Soft distant hills / horizon
    ctx.fillStyle =
      sky.phase === 'night'
        ? 'rgba(20, 32, 54, 0.72)'
        : room === 'sakura'
          ? 'rgba(204, 152, 166, 0.45)'
          : 'rgba(94, 142, 118, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.28, h * 0.56, w * 0.56, h * 0.68);
    ctx.quadraticCurveTo(w * 0.82, h * 0.76, w, h * 0.62);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Room-specific architectural frame & decor
    this.drawRoomDecor(ctx, w, h, room, sky.phase === 'night');
  }

  private drawRoomDecor(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    room: RoomThemeId,
    isNight: boolean
  ): void {
    const floorY = h * 0.74;

    if (room === 'studio') {
      // Cozy oak floor
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
      floorGrad.addColorStop(0, isNight ? '#3D342F' : '#D9BC99');
      floorGrad.addColorStop(1, isNight ? '#28221F' : '#C3A079');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, w, h - floorY);

      // Subtle baseboard
      ctx.fillStyle = isNight ? '#4E433C' : '#EFE5D6';
      ctx.fillRect(0, floorY - 5, w, 6);

      // Potted ceramic fern on left
      ctx.fillStyle = '#D0694A';
      ctx.beginPath();
      ctx.roundRect(w * 0.08, floorY - 26, 26, 26, [3, 3, 8, 8]);
      ctx.fill();
      ctx.fillStyle = isNight ? '#2E6A49' : '#4E9A6F';
      ctx.beginPath();
      ctx.ellipse(w * 0.08 + 7, floorY - 35, 11, 6, -0.5, 0, Math.PI * 2);
      ctx.ellipse(w * 0.08 + 19, floorY - 37, 11, 6, 0.5, 0, Math.PI * 2);
      ctx.ellipse(w * 0.08 + 13, floorY - 43, 6, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (room === 'sakura') {
      // Tatami loft floor
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
      floorGrad.addColorStop(0, isNight ? '#3B3642' : '#E7D8BE');
      floorGrad.addColorStop(1, isNight ? '#26232D' : '#D3C09E');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, w, h - floorY);

      // Blossom branch top-left
      ctx.strokeStyle = '#6D4B43';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.14);
      ctx.quadraticCurveTo(w * 0.18, h * 0.2, w * 0.34, h * 0.12);
      ctx.stroke();

      ctx.fillStyle = '#F7B8C8';
      for (const [bx, by] of [
        [0.09, 0.16],
        [0.18, 0.18],
        [0.26, 0.15],
        [0.33, 0.12],
      ]) {
        ctx.beginPath();
        ctx.arc(w * (bx ?? 0), h * (by ?? 0), 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (room === 'observatory') {
      // Dark slate observatory deck with brass rail
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
      floorGrad.addColorStop(0, '#222E44');
      floorGrad.addColorStop(1, '#141B29');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, w, h - floorY);

      // Subtle aurora ribbon
      const aurora = ctx.createLinearGradient(0, h * 0.15, w, h * 0.38);
      aurora.addColorStop(0, 'rgba(78, 194, 152, 0)');
      aurora.addColorStop(0.45, 'rgba(78, 194, 152, 0.24)');
      aurora.addColorStop(0.75, 'rgba(74, 143, 231, 0.22)');
      aurora.addColorStop(1, 'rgba(74, 143, 231, 0)');
      ctx.fillStyle = aurora;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.25);
      ctx.quadraticCurveTo(w * 0.45, h * 0.08, w, h * 0.32);
      ctx.lineTo(w, h * 0.46);
      ctx.quadraticCurveTo(w * 0.45, h * 0.22, 0, h * 0.38);
      ctx.closePath();
      ctx.fill();

      // Brass deck trim
      ctx.fillStyle = '#C9A154';
      ctx.fillRect(0, floorY - 3, w, 3);
    } else {
      // Terrarium mossy glasshouse
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
      floorGrad.addColorStop(0, isNight ? '#244132' : '#6DA47B');
      floorGrad.addColorStop(1, isNight ? '#192D22' : '#4E825D');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, w, h - floorY);

      // Glass dome mullions
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.5, floorY, w * 0.56, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // Soft warm bedside lamp glow when sleeping
    if (this.state.isSleeping) {
      const lx = w * 0.86;
      const ly = floorY - 18;
      const lampGlow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 80);
      lampGlow.addColorStop(0, 'rgba(255, 214, 130, 0.52)');
      lampGlow.addColorStop(1, 'rgba(255, 214, 130, 0)');
      ctx.fillStyle = lampGlow;
      ctx.beginPath();
      ctx.arc(lx, ly, 80, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFF0C2';
      ctx.beginPath();
      ctx.arc(lx, ly, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#735B4A';
      ctx.fillRect(lx - 7, ly + 8, 14, 10);
    }
  }

  private drawWeather(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    room: RoomThemeId
  ): void {
    const mode = this.state.settings.weatherMode;
    const isRain = mode === 'rain';
    const isStarfall = mode === 'starfall' || room === 'observatory';
    const isPetals = room === 'sakura' && !isRain;

    if (mode === 'clear' && !isPetals && !isStarfall) return;

    ctx.save();
    for (const f of this.ambient) {
      const x = f.x * w;
      const y = f.y * h * 0.78;
      if (isRain) {
        ctx.strokeStyle = 'rgba(205, 228, 255, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 11);
        ctx.stroke();
      } else if (isPetals) {
        ctx.fillStyle = 'rgba(250, 198, 214, 0.78)';
        ctx.beginPath();
        ctx.ellipse(x, y, f.size * 1.2, f.size * 0.65, f.phase, 0, Math.PI * 2);
        ctx.fill();
      } else if (isStarfall) {
        ctx.fillStyle = 'rgba(248, 224, 142, 0.72)';
        ctx.beginPath();
        ctx.arc(x, y, f.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (mode === 'breeze' || room === 'terrarium') {
        ctx.fillStyle = 'rgba(255, 252, 232, 0.45)';
        ctx.beginPath();
        ctx.arc(x, y, f.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawMesses(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const floorY = h * 0.83;
    for (const mess of this.state.messes) {
      const x = w * mess.xRatio;
      ctx.save();
      ctx.translate(x, floorY);
      ctx.fillStyle = '#8A6748';
      ctx.beginPath();
      ctx.ellipse(0, 4, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -2, 8.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -7, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Tiny wavy stink lines
      ctx.strokeStyle = 'rgba(138, 103, 72, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.quadraticCurveTo(-7, -18, -3, -22);
      ctx.moveTo(4, -14);
      ctx.quadraticCurveTo(7, -18, 3, -22);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawThoughtBubble(
    ctx: CanvasRenderingContext2D,
    w: number,
    petX: number,
    petTopY: number,
    text: string
  ): void {
    ctx.save();
    ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
    const textW = ctx.measureText(text).width;
    const padX = 12;
    const bw = textW + padX * 2;
    const bh = 28;
    const bx = Math.max(12, Math.min(w - bw - 12, petX - bw / 2));
    const by = Math.max(12, petTopY - 40);

    ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
    ctx.shadowColor = 'rgba(26, 33, 43, 0.14)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 14);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#232825';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);

      if (p.kind === 'heart') {
        ctx.fillStyle = p.color;
        const s = p.size * 0.6;
        ctx.beginPath();
        ctx.moveTo(0, s);
        ctx.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 0.8, -s * 1.5, 0, -s * 0.5);
        ctx.bezierCurveTo(s * 0.8, -s * 1.5, s * 1.4, -s * 0.2, 0, s);
        ctx.fill();
      } else if (p.kind === 'star') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let k = 0; k < 8; k += 1) {
          const rad = k % 2 === 0 ? p.size : p.size * 0.42;
          const a = (k * Math.PI) / 4;
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'bubble') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.8;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'zzz') {
        ctx.font = `700 ${Math.round(p.size)}px "Space Grotesk", sans-serif`;
        ctx.fillStyle = p.color;
        ctx.fillText('Z', 0, 0);
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private render(timeSec: number): void {
    const { width, height } = this.resizeIfNeeded();
    const ctx = this.ctx;

    this.drawSkyAndWindow(ctx, width, height, timeSec, this.state.activeRoom);
    this.drawWeather(ctx, width, height, this.state.activeRoom);
    this.drawMesses(ctx, width, height);

    const petX = width * this.petXRatio;
    const baselineY = height * 0.81;
    const radius = Math.min(width, height) * (this.state.stage === 'baby' ? 0.165 : 0.195);
    const mood = getMood(this.state);

    drawCompanionSprite(ctx, petX, baselineY, radius, {
      species: this.state.species,
      mood,
      accessory: this.state.activeAccessory,
      timeSec,
      eggWarmth: this.state.eggWarmth,
      lookX: this.lookX,
      lookY: this.lookY,
      bounceY: this.bounceY,
      squashX: this.squashX,
      squashY: this.squashY,
      eatingPhase: this.eatingTimer > 0 ? 1 - this.eatingTimer / 1.25 : 0,
      facing: this.facing,
    });

    const thought = getThoughtPrompt(this.state);
    if (thought) {
      this.drawThoughtBubble(ctx, width, petX, baselineY - radius * 1.85 - this.bounceY, thought);
    }

    this.drawParticles(ctx);
  }
}
