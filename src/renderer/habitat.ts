import { soundEngine } from '../engine/audio';
import { getMood, getThoughtPrompt } from '../engine/simulation';
import { getSkyPalette } from '../engine/time';
import type { CompanionState, FoodItem, RoomThemeId } from '../engine/types';
import { drawCompanionSprite, preloadAllSprites } from './sprites';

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

interface AmbientMote {
  x: number;
  y: number;
  speed: number;
  drift: number;
  size: number;
  phase: number;
}

interface ToyBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rot: number;
  bouncesLeft: number;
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
  private tiltAngle = 0;
  private eatingTimer = 0;

  private isFocusing = false;
  private pointerDownOnPet = false;
  private strokeDistance = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private draggedFood: { food: FoodItem; x: number; y: number } | null = null;
  private toyBall: ToyBall | null = null;
  private ballCooldown = 0;

  private particles: Particle[] = [];
  private ambient: AmbientMote[] = [];

  private onPetTap: () => void;
  private onMessTap: () => void;
  private onBallHit: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialState: CompanionState,
    callbacks: { onPetTap: () => void; onMessTap: () => void; onBallHit: () => void }
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.state = initialState;
    this.onPetTap = callbacks.onPetTap;
    this.onMessTap = callbacks.onMessTap;
    this.onBallHit = callbacks.onBallHit;

    preloadAllSprites();

    for (let i = 0; i < 32; i += 1) {
      this.ambient.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.03 + Math.random() * 0.07,
        drift: (Math.random() - 0.5) * 0.035,
        size: 2 + Math.random() * 4,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.bindPointerEvents();
  }

  public setState(nextState: CompanionState): void {
    this.state = nextState;
  }

  public setFocusMode(active: boolean): void {
    this.isFocusing = active;
    if (active) {
      this.petTargetXRatio = 0.5;
      this.toyBall = null;
    }
  }

  public setDraggedFood(food: FoodItem | null, clientX = 0, clientY = 0): void {
    if (!food) {
      this.draggedFood = null;
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    this.draggedFood = { food, x, y };
    if (rect.width > 0 && !this.state.isSleeping && this.state.stage !== 'egg') {
      this.petTargetXRatio = Math.max(0.22, Math.min(0.78, x / rect.width));
    }
  }

  public isOverCompanion(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const petX = w * this.petXRatio;
    const petY = h * 0.62;
    return Math.hypot(x - petX, y - petY) < Math.min(w, h) * 0.34;
  }

  public spawnToyBall(): void {
    const { width, height } = this.getCssSize();
    this.toyBall = {
      x: width * (0.25 + Math.random() * 0.5),
      y: height * 0.24,
      vx: (Math.random() > 0.5 ? 1 : -1) * (110 + Math.random() * 70),
      vy: -60,
      radius: 17,
      rot: 0,
      bouncesLeft: 8,
    };
    soundEngine.playBounce();
  }

  public triggerEffect(
    kind: 'eat' | 'pet' | 'clean' | 'heal' | 'evolve' | 'hatch' | 'sleep' | 'wake'
  ): void {
    const { width, height } = this.getCssSize();
    const px = width * this.petXRatio;
    const py = height * 0.61;

    if (kind === 'pet') {
      this.bounceVy = 210;
      this.squashX = 1.14;
      this.squashY = 0.87;
      this.spawnBurst(px, py - 45, 'heart', '#E86A4A', 7);
    } else if (kind === 'eat') {
      this.eatingTimer = 1.3;
      this.bounceVy = 140;
      this.spawnBurst(px, py - 24, 'crumb', '#E5A93B', 11);
    } else if (kind === 'clean') {
      this.bounceVy = 170;
      this.spawnBurst(px, py - 30, 'bubble', '#7BC4F0', 18);
    } else if (kind === 'heal') {
      this.bounceVy = 180;
      this.spawnBurst(px, py - 35, 'star', '#4E9A6F', 14);
    } else if (kind === 'evolve' || kind === 'hatch') {
      this.bounceVy = 280;
      this.squashX = 1.22;
      this.squashY = 0.78;
      this.spawnBurst(px, py - 35, 'star', '#F4C44E', 24);
      this.particles.push({
        x: px,
        y: py - 35,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.95,
        size: 24,
        kind: 'ring',
        color: '#F4C44E',
      });
    } else if (kind === 'wake') {
      this.bounceVy = 160;
      this.spawnBurst(px, py - 42, 'star', '#F4C44E', 8);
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
      const speed = 38 + Math.random() * 92;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 50,
        life: 0,
        maxLife: 0.8 + Math.random() * 0.6,
        size: 6 + Math.random() * 5,
        kind,
        color,
      });
    }
  }

  private getCssSize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      width: Math.max(280, rect.width || 412),
      height: Math.max(420, rect.height || 820),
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
    const handlePointerDown = (ev: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      this.lastPointerX = x;
      this.lastPointerY = y;
      this.strokeDistance = 0;

      // Tap bouncing toy ball to bat it!
      if (this.toyBall && Math.hypot(x - this.toyBall.x, y - this.toyBall.y) < 42) {
        this.toyBall.vy = -340;
        this.toyBall.vx = (this.toyBall.x - x) * 6 + (Math.random() - 0.5) * 80;
        this.toyBall.bouncesLeft = Math.min(8, this.toyBall.bouncesLeft + 2);
        soundEngine.playBounce();
        return;
      }

      // Tap floor mess to clean
      const floorY = h * 0.725;
      for (const mess of this.state.messes) {
        const mx = w * mess.xRatio;
        if (Math.hypot(x - mx, y - floorY) < 34) {
          this.onMessTap();
          return;
        }
      }

      const petX = w * this.petXRatio;
      const petY = h * 0.61;
      if (Math.hypot(x - petX, y - petY) < Math.min(w, h) * 0.28) {
        this.pointerDownOnPet = true;
        this.onPetTap();
      } else if (!this.state.isSleeping && this.state.stage !== 'egg' && !this.isFocusing) {
        this.petTargetXRatio = Math.max(0.2, Math.min(0.8, x / w));
        this.facing = this.petTargetXRatio >= this.petXRatio ? 1 : -1;
      }
    };

    const handlePointerMove = (ev: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);

      // Gentle tilt toward cursor/finger
      const nx = (x / w - this.petXRatio) * 2;
      this.tiltAngle = Math.max(-0.08, Math.min(0.08, nx * 0.08));

      // Stroke-to-pet gesture when dragging smoothly over the companion
      if (this.pointerDownOnPet && ev.buttons > 0) {
        const d = Math.hypot(x - this.lastPointerX, y - this.lastPointerY);
        this.strokeDistance += d;
        this.lastPointerX = x;
        this.lastPointerY = y;

        if (this.strokeDistance > 55) {
          this.strokeDistance = 0;
          this.squashX = 1.09;
          this.squashY = 0.92;
          this.spawnBurst(w * this.petXRatio, h * 0.54, 'heart', '#E86A4A', 3);
          soundEngine.vibrate(10);
        }
      }
    };

    const handlePointerUp = (): void => {
      this.pointerDownOnPet = false;
    };

    this.canvas.addEventListener('pointerdown', handlePointerDown);
    this.canvas.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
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
    const { width, height } = this.getCssSize();

    // Spring bounce physics
    if (this.bounceY > 0 || this.bounceVy !== 0) {
      this.bounceY += this.bounceVy * dt;
      this.bounceVy -= 820 * dt;
      if (this.bounceY <= 0) {
        this.bounceY = 0;
        if (Math.abs(this.bounceVy) > 75) {
          this.bounceVy = -this.bounceVy * 0.28;
          this.squashX = 1.12;
          this.squashY = 0.89;
        } else {
          this.bounceVy = 0;
        }
      }
    }

    this.squashX += (1 - this.squashX) * Math.min(1, dt * 11);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 11);
    this.tiltAngle *= Math.max(0, 1 - dt * 4);

    if (this.eatingTimer > 0) this.eatingTimer = Math.max(0, this.eatingTimer - dt);
    if (this.ballCooldown > 0) this.ballCooldown = Math.max(0, this.ballCooldown - dt);

    // Toy ball physics & companion chasing!
    if (this.toyBall) {
      const ball = this.toyBall;
      const floorY = height * 0.725 - ball.radius;
      ball.vy += 680 * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.rot += ball.vx * dt * 0.04;

      if (ball.x < ball.radius + 16) {
        ball.x = ball.radius + 16;
        ball.vx = Math.abs(ball.vx) * 0.86;
      } else if (ball.x > width - ball.radius - 16) {
        ball.x = width - ball.radius - 16;
        ball.vx = -Math.abs(ball.vx) * 0.86;
      }

      if (ball.y > floorY) {
        ball.y = floorY;
        ball.vy = -Math.abs(ball.vy) * 0.72;
        ball.vx *= 0.92;
        ball.bouncesLeft -= 1;
        if (Math.abs(ball.vy) > 90) soundEngine.playBounce();
      }

      // Companion eagerly chases the bouncing ball
      if (!this.state.isSleeping && this.state.stage !== 'egg') {
        this.petTargetXRatio = Math.max(0.18, Math.min(0.82, ball.x / width));
        const petX = width * this.petXRatio;
        const petY = height * 0.62;
        if (Math.hypot(ball.x - petX, ball.y - petY) < 64 && this.ballCooldown <= 0) {
          ball.vy = -380;
          ball.vx = (Math.random() > 0.5 ? 1 : -1) * (130 + Math.random() * 90);
          this.bounceVy = 190;
          this.ballCooldown = 0.75;
          this.spawnBurst(ball.x, ball.y, 'star', '#F4C44E', 6);
          soundEngine.playBounce();
          this.onBallHit();
        }
      }

      if (ball.bouncesLeft <= 0 && Math.abs(ball.vy) < 40) {
        this.toyBall = null;
      }
    }

    // Autonomous wandering
    if (this.state.stage === 'egg' || this.state.isSleeping || this.isFocusing) {
      this.petTargetXRatio = 0.5;
    } else if (!this.toyBall && !this.draggedFood && timeSec > this.nextWanderAt) {
      this.petTargetXRatio = 0.28 + Math.random() * 0.44;
      this.nextWanderAt = timeSec + 4.5 + Math.random() * 5;
    }

    const dx = this.petTargetXRatio - this.petXRatio;
    if (Math.abs(dx) > 0.008) {
      const speed = this.toyBall ? 0.46 : 0.14;
      const step = Math.sign(dx) * Math.min(Math.abs(dx), dt * speed);
      this.petXRatio += step;
      this.facing = dx >= 0 ? 1 : -1;
      // Gentle walk bob
      if (this.bounceY === 0 && !this.state.isSleeping) {
        this.tiltAngle = Math.sin(timeSec * 14) * 0.045;
      }
    }

    // Periodic sleep Zzz
    if (this.state.isSleeping && Math.random() < dt * 1.1) {
      this.particles.push({
        x: width * this.petXRatio + 28,
        y: height * 0.48,
        vx: 10 + Math.random() * 10,
        vy: -24 - Math.random() * 12,
        life: 0,
        maxLife: 1.9,
        size: 14,
        kind: 'zzz',
        color: '#F5EFE2',
      });
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      if (!p) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') {
        p.size += dt * 185;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'crumb') p.vy += 240 * dt;
        if (p.kind === 'bubble') p.vy -= 20 * dt;
      }
    }

    for (const m of this.ambient) {
      m.y += m.speed * dt;
      m.x += (m.drift + Math.sin(timeSec + m.phase) * 0.012) * dt;
      if (m.y > 1.05) {
        m.y = -0.05;
        m.x = Math.random();
      }
      if (m.x < -0.05) m.x = 1.05;
      if (m.x > 1.05) m.x = -0.05;
    }
  }

  private getEffectiveWeather(): 'clear' | 'breeze' | 'rain' | 'snow' | 'starfall' {
    if (this.state.settings.liveWeatherEnabled && this.state.liveWeather) {
      const cond = this.state.liveWeather.condition;
      if (cond === 'rain' || cond === 'storm') return 'rain';
      if (cond === 'snow') return 'snow';
      if (cond === 'cloudy') return 'breeze';
      return 'clear';
    }
    const mode = this.state.settings.weatherMode;
    if (mode === 'auto') {
      if (this.state.activeRoom === 'observatory') return 'starfall';
      return 'breeze';
    }
    return mode;
  }

  private drawSanctuaryArchitecture(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    timeSec: number,
    room: RoomThemeId
  ): { isNight: boolean } {
    const forceNight = this.state.isSleeping || room === 'observatory';
    const sky = getSkyPalette(new Date(), forceNight);
    const isNight = sky.phase === 'night';
    const floorY = h * 0.67;

    // 1. Minimalist architectural interior wall backdrop
    const wallPalette: Record<RoomThemeId, { top: string; bot: string }> = {
      studio: isNight ? { top: '#1E232E', bot: '#2A2D36' } : { top: '#F5EFE5', bot: '#EAE1D2' },
      sakura: isNight ? { top: '#241F2D', bot: '#31293A' } : { top: '#F7EFEF', bot: '#EFE1E3' },
      observatory: { top: '#131A29', bot: '#1C2538' },
      terrarium: isNight ? { top: '#182622', bot: '#21332C' } : { top: '#E9F0EA', bot: '#DAE5DC' },
    };

    const wall = wallPalette[room];
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    wallGrad.addColorStop(0, wall.top);
    wallGrad.addColorStop(1, wall.bot);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, floorY);

    // 2. Large panoramic arched sanctuary window
    const winW = Math.min(w * 0.78, 340);
    const winH = h * 0.42;
    const winX = (w - winW) / 2;
    const winY = h * 0.14;
    const archR = winW * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(winX, winY + winH);
    ctx.lineTo(winX, winY + archR * 0.78);
    ctx.quadraticCurveTo(winX, winY, winX + archR, winY);
    ctx.quadraticCurveTo(winX + winW, winY, winX + winW, winY + archR * 0.78);
    ctx.lineTo(winX + winW, winY + winH);
    ctx.closePath();
    ctx.clip();

    // Sky inside the arched panoramic window
    const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + winH);
    skyGrad.addColorStop(0, sky.top);
    skyGrad.addColorStop(0.58, sky.mid);
    skyGrad.addColorStop(1, sky.bottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(winX, winY, winW, winH);

    // Twinkling stars at dusk/night
    if (sky.starOpacity > 0.05) {
      for (let i = 0; i < 30; i += 1) {
        const sx = winX + ((i * 73.7) % 1) * winW;
        const sy = winY + ((i * 41.3) % 1) * winH * 0.65;
        const twinkle = 0.4 + 0.6 * Math.sin(timeSec * 2.1 + i * 1.7);
        ctx.fillStyle = `rgba(255, 250, 232, ${sky.starOpacity * twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 1.9 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Observatory aurora veil
    if (room === 'observatory') {
      const aurora = ctx.createLinearGradient(winX, winY + 30, winX + winW, winY + winH * 0.6);
      aurora.addColorStop(0, 'rgba(84, 210, 168, 0)');
      aurora.addColorStop(0.45, 'rgba(84, 210, 168, 0.28)');
      aurora.addColorStop(0.8, 'rgba(88, 154, 240, 0.24)');
      aurora.addColorStop(1, 'rgba(88, 154, 240, 0)');
      ctx.fillStyle = aurora;
      ctx.beginPath();
      ctx.moveTo(winX, winY + winH * 0.36);
      ctx.quadraticCurveTo(
        winX + winW * 0.5,
        winY + winH * (0.14 + Math.sin(timeSec * 0.6) * 0.04),
        winX + winW,
        winY + winH * 0.42
      );
      ctx.lineTo(winX + winW, winY + winH * 0.62);
      ctx.quadraticCurveTo(winX + winW * 0.5, winY + winH * 0.36, winX, winY + winH * 0.54);
      ctx.closePath();
      ctx.fill();
    }

    // Sun or clean geometric crescent moon
    const cx = winX + winW * 0.72;
    const cy = winY + winH * 0.28;
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 46);
    halo.addColorStop(0, sky.celestialColor);
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = sky.celestialColor;
    if (isNight) {
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0.28 * Math.PI, 1.72 * Math.PI, false);
      ctx.quadraticCurveTo(
        cx - 2,
        cy,
        cx + Math.cos(0.28 * Math.PI) * 15,
        cy + Math.sin(0.28 * Math.PI) * 15
      );
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft layered minimalist hills outside window
    ctx.fillStyle = isNight ? 'rgba(20, 30, 52, 0.72)' : 'rgba(116, 152, 134, 0.35)';
    ctx.beginPath();
    ctx.moveTo(winX, winY + winH);
    ctx.quadraticCurveTo(
      winX + winW * 0.32,
      winY + winH * 0.68,
      winX + winW * 0.68,
      winY + winH * 0.84
    );
    ctx.quadraticCurveTo(winX + winW * 0.88, winY + winH * 0.9, winX + winW, winY + winH * 0.76);
    ctx.lineTo(winX + winW, winY + winH);
    ctx.closePath();
    ctx.fill();

    // Window weather (rain / snow / drifting petals inside window)
    const weather = this.getEffectiveWeather();
    for (const m of this.ambient) {
      const mx = winX + m.x * winW;
      const my = winY + m.y * winH;
      if (weather === 'rain') {
        ctx.strokeStyle = 'rgba(218, 236, 255, 0.58)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - 3, my + 13);
        ctx.stroke();
      } else if (weather === 'snow') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(mx, my, m.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (room === 'sakura') {
        ctx.fillStyle = 'rgba(250, 198, 214, 0.82)';
        ctx.beginPath();
        ctx.ellipse(mx, my, m.size * 1.1, m.size * 0.55, m.phase + timeSec, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Architectural window mullions for Sakura / Terrarium
    if (room === 'sakura') {
      ctx.strokeStyle = isNight ? 'rgba(240, 224, 215, 0.2)' : 'rgba(130, 96, 86, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.5, winY);
      ctx.lineTo(winX + winW * 0.5, winY + winH);
      ctx.moveTo(winX, winY + winH * 0.62);
      ctx.lineTo(winX + winW, winY + winH * 0.62);
      ctx.stroke();
    } else if (room === 'terrarium') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.33, winY);
      ctx.lineTo(winX + winW * 0.33, winY + winH);
      ctx.moveTo(winX + winW * 0.67, winY);
      ctx.lineTo(winX + winW * 0.67, winY + winH);
      ctx.stroke();
    }

    ctx.restore();

    // Soft window arch reveal bevel
    ctx.save();
    ctx.strokeStyle =
      room === 'observatory'
        ? 'rgba(216, 178, 100, 0.42)'
        : isNight
          ? 'rgba(255, 255, 255, 0.1)'
          : 'rgba(165, 146, 120, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(winX, winY + winH);
    ctx.lineTo(winX, winY + archR * 0.78);
    ctx.quadraticCurveTo(winX, winY, winX + archR, winY);
    ctx.quadraticCurveTo(winX + winW, winY, winX + winW, winY + archR * 0.78);
    ctx.lineTo(winX + winW, winY + winH);
    ctx.stroke();
    ctx.restore();

    // 3. Minimalist warm floor plane
    const floorColors: Record<RoomThemeId, [string, string]> = {
      studio: isNight ? ['#2E2926', '#1E1B1A'] : ['#E5D2B8', '#D3B896'],
      sakura: isNight ? ['#302B36', '#201C25'] : ['#EAE0CE', '#D9CBB2'],
      observatory: ['#1F293D', '#131926'],
      terrarium: isNight ? ['#22362C', '#16241D'] : ['#C4D8C2', '#A8C4A6'],
    };
    const [fTop, fBot] = floorColors[room];
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, fTop);
    floorGrad.addColorStop(1, fBot);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    // Clean architectural baseboard line
    ctx.fillStyle = isNight ? 'rgba(255,255,255,0.06)' : 'rgba(255,252,246,0.55)';
    ctx.fillRect(0, floorY - 3, w, 4);

    // 4. Soft volumetric daylight / moonlight shaft onto the sanctuary floor
    ctx.save();
    const beamGrad = ctx.createLinearGradient(
      winX + winW * 0.5,
      winY + winH * 0.4,
      w * 0.35,
      h * 0.82
    );
    beamGrad.addColorStop(0, isNight ? 'rgba(220, 232, 255, 0.08)' : 'rgba(255, 248, 226, 0.24)');
    beamGrad.addColorStop(1, 'rgba(255, 248, 226, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(winX + 12, winY + winH);
    ctx.lineTo(winX + winW - 12, winY + winH);
    ctx.lineTo(w * 0.82, h * 0.86);
    ctx.lineTo(w * 0.08, h * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 5. Minimalist round woven sanctuary rug right under companion
    ctx.save();
    ctx.fillStyle = isNight ? 'rgba(255, 248, 236, 0.06)' : 'rgba(255, 252, 245, 0.42)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.725, Math.min(w * 0.36, 155), 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. Subtle room accent prop (minimal ceramic planter or warm sleep lamp)
    if (this.state.isSleeping) {
      const lx = w * 0.84;
      const ly = floorY - 22;
      const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 90);
      glow.addColorStop(0, 'rgba(255, 214, 134, 0.45)');
      glow.addColorStop(1, 'rgba(255, 214, 134, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 90, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFF0C6';
      ctx.beginPath();
      ctx.arc(lx, ly, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6B584A';
      ctx.beginPath();
      ctx.roundRect(lx - 7, ly + 8, 14, 14, 4);
      ctx.fill();
    } else if (room === 'studio' || room === 'terrarium') {
      const px = w * 0.13;
      const py = floorY;
      ctx.fillStyle = '#D57554';
      ctx.beginPath();
      ctx.roundRect(px - 13, py - 24, 26, 26, [3, 3, 9, 9]);
      ctx.fill();
      ctx.fillStyle = isNight ? '#336A4C' : '#539B71';
      ctx.beginPath();
      ctx.ellipse(px - 7, py - 34, 10, 5.5, -0.55, 0, Math.PI * 2);
      ctx.ellipse(px + 8, py - 36, 10, 5.5, 0.55, 0, Math.PI * 2);
      ctx.ellipse(px, py - 42, 5.5, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating sunlit dust motes / firefly bokeh across the room
    if (weather === 'breeze' || weather === 'starfall') {
      ctx.save();
      for (let i = 0; i < 14; i += 1) {
        const m = this.ambient[i];
        if (!m) continue;
        const alpha = 0.2 + 0.22 * Math.sin(timeSec * 1.8 + m.phase);
        ctx.fillStyle =
          weather === 'starfall'
            ? `rgba(248, 224, 142, ${alpha + 0.18})`
            : `rgba(255, 250, 232, ${alpha})`;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h * 0.78, m.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    return { isNight };
  }

  private drawMesses(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const floorY = h * 0.725;
    for (const mess of this.state.messes) {
      const x = w * mess.xRatio;
      ctx.save();
      ctx.translate(x, floorY);
      ctx.fillStyle = '#8A6748';
      ctx.beginPath();
      ctx.ellipse(0, 4, 12, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -2, 8.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -7, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawToyBall(ctx: CanvasRenderingContext2D): void {
    if (!this.toyBall) return;
    const b = this.toyBall;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);

    const grad = ctx.createRadialGradient(-5, -5, 2, 0, 0, b.radius);
    grad.addColorStop(0, '#FFF5E8');
    grad.addColorStop(0.35, '#EB7354');
    grad.addColorStop(1, '#C44D31');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();

    // Minimalist cream stripe
    ctx.strokeStyle = 'rgba(255, 248, 236, 0.82)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius * 0.65, -0.4, Math.PI - 0.4);
    ctx.stroke();
    ctx.restore();
  }

  private drawDraggedFood(ctx: CanvasRenderingContext2D): void {
    if (!this.draggedFood) return;
    const { food, x, y } = this.draggedFood;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255, 252, 247, 0.94)';
    ctx.shadowColor = 'rgba(22, 28, 36, 0.22)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.font = '26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(food.emoji, 0, 2);
    ctx.restore();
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
    const bw = textW + 26;
    const bh = 30;
    const bx = Math.max(16, Math.min(w - bw - 16, petX - bw / 2));
    const by = Math.max(76, petTopY - 32);

    ctx.fillStyle = 'rgba(255, 253, 249, 0.9)';
    ctx.shadowColor = 'rgba(20, 24, 30, 0.14)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 15);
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
        const s = p.size * 0.62;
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
        ctx.arc(0, 0, p.size * 0.9, 0, Math.PI * 2);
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

    const { isNight } = this.drawSanctuaryArchitecture(
      ctx,
      width,
      height,
      timeSec,
      this.state.activeRoom
    );
    this.drawMesses(ctx, width, height);

    const petX = width * this.petXRatio;
    const baselineY = height * 0.725;
    const baseSize = Math.min(width * 0.58, height * 0.31);
    const mood = getMood(this.state);

    drawCompanionSprite(ctx, petX, baselineY, baseSize, {
      species: this.state.species,
      mood,
      accessory: this.state.activeAccessory,
      timeSec,
      eggWarmth: this.state.eggWarmth,
      tiltAngle: this.tiltAngle,
      bounceY: this.bounceY,
      squashX: this.squashX,
      squashY: this.squashY,
      eatingPhase: this.eatingTimer > 0 ? 1 - this.eatingTimer / 1.3 : 0,
      facing: this.facing,
      isFocusing: this.isFocusing,
      nightTint: isNight ? 0.6 : 0,
    });

    this.drawToyBall(ctx);

    const thought = this.isFocusing ? 'Focusing together...' : getThoughtPrompt(this.state);
    if (thought && !this.draggedFood) {
      this.drawThoughtBubble(ctx, width, petX, baselineY - baseSize * 0.94 - this.bounceY, thought);
    }

    this.drawParticles(ctx);
    this.drawDraggedFood(ctx);
  }
}
