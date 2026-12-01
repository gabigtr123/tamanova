import { soundEngine } from '../engine/audio';
import type { SpeciesId } from '../engine/types';
import { drawCompanionSprite } from '../renderer/sprites';

interface FallingItem {
  x: number;
  y: number;
  vy: number;
  kind: 'star' | 'superstar' | 'cloud';
  radius: number;
}

export class StarCatchGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private species: SpeciesId;
  private rafId: number | null = null;
  private lastMs = 0;

  private playerX = 0.5;
  private keys = { left: false, right: false };
  private items: FallingItem[] = [];
  private spawnTimer = 0;

  private score = 0;
  private combo = 0;
  private timeLeft = 28;
  private finished = false;

  private onHudUpdate: (hud: { score: number; combo: number; timeLeft: number }) => void;
  private onFinish: (score: number) => void;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPointer: (e: PointerEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    species: SpeciesId,
    callbacks: {
      onHudUpdate: (hud: { score: number; combo: number; timeLeft: number }) => void;
      onFinish: (score: number) => void;
    }
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unavailable');
    this.ctx = context;
    this.species = species;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onFinish = callbacks.onFinish;

    this.boundKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = true;
    };
    this.boundKeyUp = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = false;
    };
    this.boundPointer = (e: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      this.playerX = Math.max(0.1, Math.min(0.9, (e.clientX - rect.left) / rect.width));
    };
  }

  public start(): void {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.canvas.addEventListener('pointerdown', this.boundPointer);
    this.canvas.addEventListener('pointermove', this.boundPointer);

    this.lastMs = performance.now();
    this.onHudUpdate({ score: 0, combo: 0, timeLeft: this.timeLeft });

    const loop = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastMs) / 1000));
      this.lastMs = now;
      this.update(dt);
      this.render(now / 1000);
      if (!this.finished) {
        this.rafId = window.requestAnimationFrame(loop);
      }
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  public destroy(): void {
    this.finished = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.canvas.removeEventListener('pointerdown', this.boundPointer);
    this.canvas.removeEventListener('pointermove', this.boundPointer);
  }

  private update(dt: number): void {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finished = true;
      soundEngine.playFanfare();
      this.onHudUpdate({ score: this.score, combo: this.combo, timeLeft: 0 });
      this.onFinish(this.score);
      return;
    }

    if (this.keys.left) this.playerX = Math.max(0.1, this.playerX - dt * 0.9);
    if (this.keys.right) this.playerX = Math.min(0.9, this.playerX + dt * 0.9);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const roll = Math.random();
      const kind: FallingItem['kind'] = roll < 0.22 ? 'cloud' : roll > 0.86 ? 'superstar' : 'star';
      this.items.push({
        x: 0.1 + Math.random() * 0.8,
        y: -0.06,
        vy: 0.34 + Math.random() * 0.24 + (28 - this.timeLeft) * 0.007,
        kind,
        radius: kind === 'superstar' ? 14 : 12,
      });
      this.spawnTimer = Math.max(0.35, 0.72 - (28 - this.timeLeft) * 0.012);
    }

    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || 320);
    const h = Math.max(220, rect.height || 260);
    const px = this.playerX * w;
    const py = h * 0.82;

    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      if (!item) continue;
      item.y += item.vy * dt;

      const ix = item.x * w;
      const iy = item.y * h;
      if (Math.hypot(ix - px, iy - py) < 34) {
        if (item.kind === 'cloud') {
          this.combo = 0;
          this.score = Math.max(0, this.score - 2);
          soundEngine.playError();
        } else {
          this.combo += 1;
          this.score += item.kind === 'superstar' ? 3 : 1;
          soundEngine.playStarCatch(this.combo);
        }
        this.items.splice(i, 1);
        this.onHudUpdate({
          score: this.score,
          combo: this.combo,
          timeLeft: Math.ceil(this.timeLeft),
        });
        continue;
      }

      if (item.y > 1.1) {
        this.items.splice(i, 1);
      }
    }

    this.onHudUpdate({
      score: this.score,
      combo: this.combo,
      timeLeft: Math.ceil(this.timeLeft),
    });
  }

  private render(timeSec: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || 320);
    const h = Math.max(220, rect.height || 260);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Night arcade sky
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#131D33');
    bg.addColorStop(1, '#243658');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle ground
    ctx.fillStyle = '#19243B';
    ctx.fillRect(0, h * 0.88, w, h * 0.12);

    // Draw falling stars & storm clouds
    for (const item of this.items) {
      const ix = item.x * w;
      const iy = item.y * h;
      ctx.save();
      ctx.translate(ix, iy);
      if (item.kind === 'cloud') {
        ctx.fillStyle = '#6D7A94';
        ctx.beginPath();
        ctx.arc(-7, 2, 8, 0, Math.PI * 2);
        ctx.arc(6, 2, 8, 0, Math.PI * 2);
        ctx.arc(0, -4, 9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = item.kind === 'superstar' ? '#FF8B60' : '#F6CC55';
        ctx.beginPath();
        for (let k = 0; k < 10; k += 1) {
          const rad = k % 2 === 0 ? item.radius : item.radius * 0.45;
          const a = (k * Math.PI) / 5 - Math.PI / 2;
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Companion catching stars
    drawCompanionSprite(ctx, this.playerX * w, h * 0.91, 76, {
      species: this.species === 'egg' ? 'sproutling' : this.species,
      mood: 'happy',
      accessory: 'none',
      timeSec,
      eggWarmth: 100,
      tiltAngle: this.keys.left ? -0.1 : this.keys.right ? 0.1 : 0,
      bounceY: 0,
      squashX: 1,
      squashY: 1,
      eatingPhase: 0,
      facing: 1,
    });
  }
}
