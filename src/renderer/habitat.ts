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

const ROOM_IMAGE_PATHS: Record<RoomThemeId, string> = {
  studio: './rooms/studio.webp',
  sakura: './rooms/sakura.webp',
  observatory: './rooms/observatory.webp',
  terrarium: './rooms/terrarium.webp',
};

const roomCache = new Map<RoomThemeId, HTMLImageElement>();

export function preloadRoomBackdrops(): void {
  if (typeof Image === 'undefined') return;
  for (const id of Object.keys(ROOM_IMAGE_PATHS) as RoomThemeId[]) {
    if (roomCache.has(id)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = ROOM_IMAGE_PATHS[id];
    roomCache.set(id, img);
  }
}

export function getLoadedRoomBackdrop(room: RoomThemeId): HTMLImageElement | null {
  if (!roomCache.has(room)) preloadRoomBackdrops();
  const img = roomCache.get(room);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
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
    preloadRoomBackdrops();

    for (let i = 0; i < 34; i += 1) {
      this.ambient.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.03 + Math.random() * 0.065,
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
      this.petTargetXRatio = Math.max(0.24, Math.min(0.76, x / rect.width));
    }
  }

  public isOverCompanion(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const petX = w * this.petXRatio;
    const petY = h * 0.65;
    return Math.hypot(x - petX, y - petY) < Math.min(w, h) * 0.34;
  }

  public spawnToyBall(): void {
    const { width, height } = this.getCssSize();
    this.toyBall = {
      x: width * (0.25 + Math.random() * 0.5),
      y: height * 0.26,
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
    const py = height * 0.64;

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

      if (this.toyBall && Math.hypot(x - this.toyBall.x, y - this.toyBall.y) < 42) {
        this.toyBall.vy = -340;
        this.toyBall.vx = (this.toyBall.x - x) * 6 + (Math.random() - 0.5) * 80;
        this.toyBall.bouncesLeft = Math.min(8, this.toyBall.bouncesLeft + 2);
        soundEngine.playBounce();
        return;
      }

      const floorY = h * 0.77;
      for (const mess of this.state.messes) {
        const mx = w * mess.xRatio;
        if (Math.hypot(x - mx, y - floorY) < 34) {
          this.onMessTap();
          return;
        }
      }

      const petX = w * this.petXRatio;
      const petY = h * 0.65;
      if (Math.hypot(x - petX, y - petY) < Math.min(w, h) * 0.28) {
        this.pointerDownOnPet = true;
        this.onPetTap();
      } else if (!this.state.isSleeping && this.state.stage !== 'egg' && !this.isFocusing) {
        this.petTargetXRatio = Math.max(0.24, Math.min(0.76, x / w));
        this.facing = this.petTargetXRatio >= this.petXRatio ? 1 : -1;
      }
    };

    const handlePointerMove = (ev: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);

      const nx = (x / w - this.petXRatio) * 2;
      this.tiltAngle = Math.max(-0.075, Math.min(0.075, nx * 0.075));

      if (this.pointerDownOnPet && ev.buttons > 0) {
        const d = Math.hypot(x - this.lastPointerX, y - this.lastPointerY);
        this.strokeDistance += d;
        this.lastPointerX = x;
        this.lastPointerY = y;

        if (this.strokeDistance > 55) {
          this.strokeDistance = 0;
          this.squashX = 1.09;
          this.squashY = 0.92;
          this.spawnBurst(w * this.petXRatio, h * 0.56, 'heart', '#E86A4A', 3);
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

    if (this.toyBall) {
      const ball = this.toyBall;
      const floorY = height * 0.77 - ball.radius;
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

      if (!this.state.isSleeping && this.state.stage !== 'egg') {
        this.petTargetXRatio = Math.max(0.24, Math.min(0.76, ball.x / width));
        const petX = width * this.petXRatio;
        const petY = height * 0.65;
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

    if (this.state.stage === 'egg' || this.state.isSleeping || this.isFocusing) {
      this.petTargetXRatio = 0.5;
    } else if (!this.toyBall && !this.draggedFood && timeSec > this.nextWanderAt) {
      this.petTargetXRatio = 0.34 + Math.random() * 0.32;
      this.nextWanderAt = timeSec + 5 + Math.random() * 5;
    }

    const dx = this.petTargetXRatio - this.petXRatio;
    if (Math.abs(dx) > 0.008) {
      const speed = this.toyBall ? 0.46 : 0.13;
      const step = Math.sign(dx) * Math.min(Math.abs(dx), dt * speed);
      this.petXRatio += step;
      this.facing = dx >= 0 ? 1 : -1;
      if (this.bounceY === 0 && !this.state.isSleeping) {
        this.tiltAngle = Math.sin(timeSec * 14) * 0.04;
      }
    }

    if (this.state.isSleeping && Math.random() < dt * 1.1) {
      this.particles.push({
        x: width * this.petXRatio + 28,
        y: height * 0.52,
        vx: 10 + Math.random() * 10,
        vy: -24 - Math.random() * 12,
        life: 0,
        maxLife: 1.9,
        size: 14,
        kind: 'zzz',
        color: '#FFF7E8',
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

  private drawDioramaRoom(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    timeSec: number,
    room: RoomThemeId
  ): { isNight: boolean } {
    const sky = getSkyPalette(new Date(), this.state.isSleeping);
    const isNight = sky.phase === 'night' || room === 'observatory';
    const img = getLoadedRoomBackdrop(room);

    if (img) {
      // Crisp aspect-ratio cover fit aligned slightly lower so woven circular rug sits cleanly at y ~ 0.77
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const viewRatio = w / h;
      let drawW: number;
      let drawH: number;
      let drawX = 0;
      let drawY = 0;

      if (viewRatio > imgRatio) {
        drawW = w;
        drawH = w / imgRatio;
        drawY = (h - drawH) * 0.62;
      } else {
        drawH = h;
        drawW = h * imgRatio;
        drawX = (w - drawW) * 0.5;
      }
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    } else {
      const fallback = ctx.createLinearGradient(0, 0, 0, h);
      fallback.addColorStop(0, '#EFE6D8');
      fallback.addColorStop(1, '#D9C8B2');
      ctx.fillStyle = fallback;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle real-time atmospheric color grading over the 3D diorama (keeps daylight rooms warm & airy!)
    if (room !== 'observatory') {
      if (this.state.isSleeping) {
        ctx.fillStyle = 'rgba(15, 22, 38, 0.54)';
        ctx.fillRect(0, 0, w, h);
        // Warm cozy bedside glow when sleeping
        const lamp = ctx.createRadialGradient(w * 0.5, h * 0.68, 20, w * 0.5, h * 0.68, w * 0.7);
        lamp.addColorStop(0, 'rgba(255, 214, 145, 0.22)');
        lamp.addColorStop(1, 'rgba(15, 22, 38, 0)');
        ctx.fillStyle = lamp;
        ctx.fillRect(0, 0, w, h);
      } else if (sky.phase === 'dusk') {
        ctx.fillStyle = 'rgba(232, 145, 95, 0.13)';
        ctx.fillRect(0, 0, w, h);
      } else if (sky.phase === 'night') {
        // Gentle evening calm tint (preserves 3D diorama clarity & warmth, never muddy dark!)
        ctx.fillStyle = 'rgba(22, 34, 58, 0.24)';
        ctx.fillRect(0, 0, w, h);
      }
    }

    // Dynamic ambient atmosphere particles (sakura petals, rain, snow, warm dust motes)
    const weather = this.getEffectiveWeather();
    ctx.save();
    for (const m of this.ambient) {
      const mx = m.x * w;
      const my = m.y * h * 0.82;
      if (weather === 'rain') {
        ctx.strokeStyle = 'rgba(225, 240, 255, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - 3, my + 14);
        ctx.stroke();
      } else if (weather === 'snow') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.beginPath();
        ctx.arc(mx, my, m.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (room === 'sakura') {
        ctx.fillStyle = 'rgba(248, 186, 206, 0.8)';
        ctx.beginPath();
        ctx.ellipse(mx, my, m.size * 1.15, m.size * 0.55, m.phase + timeSec, 0, Math.PI * 2);
        ctx.fill();
      } else if (weather === 'starfall') {
        const a = 0.28 + 0.35 * Math.sin(timeSec * 2 + m.phase);
        ctx.fillStyle = `rgba(255, 234, 158, ${a})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (weather === 'breeze') {
        const a = 0.16 + 0.18 * Math.sin(timeSec * 1.6 + m.phase);
        ctx.fillStyle = `rgba(255, 250, 232, ${a})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    return { isNight };
  }

  private drawMesses(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const floorY = h * 0.77;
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

    ctx.strokeStyle = 'rgba(255, 248, 236, 0.85)';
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
    const by = Math.max(76, petTopY - 26);

    ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
    ctx.shadowColor = 'rgba(20, 24, 30, 0.16)';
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

    const { isNight } = this.drawDioramaRoom(ctx, width, height, timeSec, this.state.activeRoom);
    this.drawMesses(ctx, width, height);

    const petX = width * this.petXRatio;
    const baselineY = height * 0.77;
    const baseSize = Math.min(width * 0.56, height * 0.3);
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
      nightTint: isNight ? 0.35 : 0,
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
