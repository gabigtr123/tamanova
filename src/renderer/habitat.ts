import { soundEngine } from '../engine/audio';
import { DESTINATIONS } from '../engine/expeditions';
import { getThoughtPrompt } from '../engine/simulation';
import type {
  CompanionState,
  FoodItem,
  PlaydateVisitor,
  PropId,
  RoomThemeId,
} from '../engine/types';
import { getBreathingPhase } from '../engine/wellness';
import { SanctuaryStage3D } from './three/stage3d';

const ROOM_IMAGE_PATHS: Record<Exclude<RoomThemeId, 'oled'>, string> = {
  studio: './rooms/studio.webp',
  sakura: './rooms/sakura.webp',
  observatory: './rooms/observatory.webp',
  terrarium: './rooms/terrarium.webp',
};

const roomCache = new Map<string, HTMLImageElement>();

export function getLoadedRoomBackdrop(room: RoomThemeId): HTMLImageElement | null {
  if (room === 'oled' || typeof Image === 'undefined') return null;
  if (!roomCache.has(room)) {
    const img = new Image();
    img.decoding = 'async';
    img.src = ROOM_IMAGE_PATHS[room];
    roomCache.set(room, img);
  }
  const img = roomCache.get(room);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

export interface CompanionCaption {
  tag: string;
  text: string;
}

export class HabitatRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly stage: SanctuaryStage3D;
  private state: CompanionState;
  private rafId: number | null = null;
  private lastFrameMs = 0;

  private petWorldX = 0;
  private targetPetWorldX = 0;
  private nextWanderAt = 0;

  private bounceY = 0;
  private bounceVy = 0;
  private visitorBounceY = 0;
  private visitorBounceVy = 0;
  private squashX = 1;
  private squashY = 1;
  private spinBoost = 0;
  private eatingTimer = 0;
  private waveBoost = 0;
  private ballCooldown = 0;

  private lookX = 0;
  private lookY = 0;
  private isFocusing = false;
  private isBreathing = false;
  private breathingStartSec = 0;
  private playdateVisitor: PlaydateVisitor | null = null;
  private propPulse: Partial<Record<PropId, number>> = {};

  private pointerDownOnPet = false;
  private orbitDragging = false;
  private strokeDistance = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private draggedFood: { food: FoodItem; normX: number; normY: number } | null = null;
  private lastCaptionKey = '';

  private readonly onPetTap: () => void;
  private readonly onMessTap: () => void;
  private readonly onBallHit: () => void;
  private readonly onPropTap?: (propId: PropId) => void;
  private readonly onCaptionChange?: (caption: CompanionCaption | null) => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialState: CompanionState,
    callbacks: {
      onPetTap: () => void;
      onMessTap: () => void;
      onBallHit: () => void;
      onPropTap?: (propId: PropId) => void;
      onCaptionChange?: (caption: CompanionCaption | null) => void;
    }
  ) {
    this.canvas = canvas;
    this.state = initialState;
    this.onPetTap = callbacks.onPetTap;
    this.onMessTap = callbacks.onMessTap;
    this.onBallHit = callbacks.onBallHit;
    this.onPropTap = callbacks.onPropTap;
    this.onCaptionChange = callbacks.onCaptionChange;

    this.stage = new SanctuaryStage3D(canvas, initialState);
    this.resizeIfNeeded();
    this.bindPointerEvents();
  }

  public getCanvasElement(): HTMLCanvasElement {
    return this.canvas;
  }

  public setState(nextState: CompanionState): void {
    const roomChanged = nextState.activeRoom !== this.state.activeRoom;
    const sleepChanged = nextState.isSleeping !== this.state.isSleeping;
    this.state = nextState;
    if (roomChanged || sleepChanged) {
      this.stage.applyRoomTheme(nextState.activeRoom, nextState.isSleeping);
    }
  }

  public setFocusMode(active: boolean): void {
    this.isFocusing = active;
    if (active) {
      this.targetPetWorldX = 0;
    }
  }

  public setBreathingActive(active: boolean): void {
    this.isBreathing = active;
    if (active) {
      this.breathingStartSec = performance.now() / 1000;
      this.targetPetWorldX = 0;
    }
  }

  public setPlaydateVisitor(visitor: PlaydateVisitor | null): void {
    this.playdateVisitor = visitor;
    if (visitor) {
      this.visitorBounceVy = 2.4;
      this.waveBoost = 1;
      this.stage.spawnBurst(0, 1.35, 'heart', '#E86A4A', 9);
    }
  }

  public setDraggedFood(food: FoodItem | null, clientX = 0, clientY = 0): void {
    if (!food) {
      this.draggedFood = null;
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const normX = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const normY = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    this.draggedFood = { food, normX, normY };
  }

  public isOverCompanion(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const normX = (clientX - rect.left) / Math.max(1, rect.width);
    const normY = (clientY - rect.top) / Math.max(1, rect.height);
    const hit = this.stage.hitTest(normX, normY);
    if (hit.kind === 'companion') return true;
    return Math.hypot(normX - 0.5, normY - 0.62) < 0.28;
  }

  public spawnToyBall(): void {
    this.stage.spawnToyBall();
    soundEngine.playBounce();
  }

  public triggerEffect(
    kind: 'eat' | 'pet' | 'clean' | 'heal' | 'evolve' | 'hatch' | 'sleep' | 'wake'
  ): void {
    const x = this.playdateVisitor ? -0.62 : this.petWorldX;
    if (kind === 'pet') {
      this.bounceVy = 2.3;
      this.squashX = 1.13;
      this.squashY = 0.88;
      this.waveBoost = 1;
      this.stage.spawnBurst(x, 1.5, 'heart', '#E86A4A', 7);
    } else if (kind === 'eat') {
      this.eatingTimer = 1.3;
      this.bounceVy = 1.6;
      this.stage.spawnBurst(x, 1.25, 'crumb', '#E5A93B', 10);
    } else if (kind === 'clean') {
      this.bounceVy = 1.9;
      this.stage.spawnBurst(x, 1.35, 'bubble', '#8FD3F4', 16);
    } else if (kind === 'heal') {
      this.bounceVy = 2.0;
      this.stage.spawnBurst(x, 1.45, 'star', '#52B788', 12);
    } else if (kind === 'evolve' || kind === 'hatch') {
      this.bounceVy = 3.1;
      this.spinBoost = Math.PI * 2;
      this.squashX = 1.2;
      this.squashY = 0.8;
      this.stage.spawnBurst(x, 1.45, 'star', '#F4C44E', 20);
    } else if (kind === 'wake') {
      this.bounceVy = 1.8;
      this.waveBoost = 1;
      this.stage.spawnBurst(x, 1.45, 'star', '#F4C44E', 8);
    }
  }

  private resizeIfNeeded(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.stage.resize(rect.width || 412, rect.height || 820);
  }

  private isRainingNow(): boolean {
    if (this.state.settings.liveWeatherEnabled && this.state.liveWeather) {
      const cond = this.state.liveWeather.condition;
      return cond === 'rain' || cond === 'storm';
    }
    return this.state.settings.weatherMode === 'rain';
  }

  private bindPointerEvents(): void {
    const handlePointerDown = (ev: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const normX = x / Math.max(1, rect.width);
      const normY = y / Math.max(1, rect.height);
      this.lastPointerX = x;
      this.lastPointerY = y;
      this.strokeDistance = 0;

      const hit = this.stage.hitTest(normX, normY);
      if (hit.kind === 'ball') {
        this.stage.kickBall();
        soundEngine.playBounce();
        return;
      }
      if (hit.kind === 'mess') {
        this.onMessTap();
        return;
      }
      if (hit.kind === 'prop') {
        this.propPulse[hit.propId] = 1;
        const px = hit.propId === 'turntable' || hit.propId === 'cushion' ? -1.16 : 1.16;
        if (hit.propId === 'turntable') {
          this.stage.spawnBurst(px, 0.5, 'star', '#F4C44E', 7);
          soundEngine.playPadNote(Math.floor(Math.random() * 4));
        } else if (hit.propId === 'teaset') {
          this.stage.spawnBurst(px, 0.5, 'bubble', '#9AD3BC', 8);
          soundEngine.playPadNote(1);
        } else if (hit.propId === 'cushion') {
          this.stage.spawnBurst(px, 0.45, 'heart', '#E86A4A', 7);
          soundEngine.playBounce();
        } else {
          this.stage.spawnBurst(px, 0.65, 'star', '#F6C945', 9);
          soundEngine.playHeal();
        }
        this.onPropTap?.(hit.propId);
        return;
      }
      if (hit.kind === 'visitor') {
        this.visitorBounceVy = 2.4;
        this.stage.spawnBurst(0.64, 1.45, 'heart', '#E86A4A', 7);
        soundEngine.playPet();
        return;
      }
      if (hit.kind === 'companion') {
        this.pointerDownOnPet = true;
        this.onPetTap();
        return;
      }

      // Dragging on open studio space lets user gently orbit/inspect the 3D companion!
      this.orbitDragging = true;
    };

    const handlePointerMove = (ev: PointerEvent): void => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);

      // Real-time 3D head & eye tracking toward finger/cursor
      this.lookX = Math.max(-1, Math.min(1, (x / w - 0.5) * 2.2));
      this.lookY = Math.max(-1, Math.min(1, -(y / h - 0.52) * 2.0));

      if (this.orbitDragging && ev.buttons > 0) {
        this.stage.addOrbitDrag(x - this.lastPointerX);
        this.lastPointerX = x;
        this.lastPointerY = y;
        return;
      }

      if (this.pointerDownOnPet && ev.buttons > 0) {
        const d = Math.hypot(x - this.lastPointerX, y - this.lastPointerY);
        this.strokeDistance += d;
        this.lastPointerX = x;
        this.lastPointerY = y;
        if (this.strokeDistance > 52) {
          this.strokeDistance = 0;
          this.squashX = 1.09;
          this.squashY = 0.92;
          this.stage.spawnBurst(
            this.playdateVisitor ? -0.62 : this.petWorldX,
            1.45,
            'heart',
            '#E86A4A',
            3
          );
          soundEngine.vibrate(10);
        }
      }
    };

    const handlePointerUp = (): void => {
      this.pointerDownOnPet = false;
      if (this.orbitDragging) {
        this.orbitDragging = false;
        this.stage.releaseOrbitDrag();
      }
    };

    this.canvas.addEventListener('pointerdown', handlePointerDown);
    this.canvas.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('resize', () => this.resizeIfNeeded());
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;
      this.update(dt, nowMs / 1000);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stage.dispose();
  }

  private computeCaption(timeSec: number): CompanionCaption | null {
    if (this.isBreathing) {
      const frame = getBreathingPhase(timeSec - this.breathingStartSec);
      return { tag: 'GUIDED BREATHING', text: `${frame.label} slowly for 4 seconds...` };
    }
    if (this.isFocusing) {
      return { tag: 'COZY FOCUS', text: `Staying in flow right beside you.` };
    }
    if (this.playdateVisitor) {
      return {
        tag: 'NOVA PLAYDATE',
        text: `${this.state.name} & ${this.playdateVisitor.name} are hanging out!`,
      };
    }
    if (this.state.pendingStory) {
      return { tag: 'EXPEDITION BACK', text: `I found something special for you! ✨` };
    }
    if (this.state.expedition) {
      const dest = DESTINATIONS.find((d) => d.id === this.state.expedition?.destinationId);
      return { tag: 'EXPLORING', text: `Wandering through ${dest?.name ?? 'the sanctuary'}...` };
    }
    if (this.isRainingNow() && !this.state.isSleeping && this.state.stage !== 'egg') {
      return { tag: 'RAIN FORECAST', text: `Cozy rain outside! Stay warm indoors with me?` };
    }
    const prompt = getThoughtPrompt(this.state);
    if (!prompt) return null;
    return {
      tag:
        this.state.stage === 'egg' ? 'SOLAR EGG' : this.state.isSleeping ? 'COZY NAP' : 'SANCTUARY',
      text: prompt,
    };
  }

  private update(dt: number, timeSec: number): void {
    if (this.bounceY > 0 || this.bounceVy !== 0) {
      this.bounceY += this.bounceVy * dt;
      this.bounceVy -= 8.8 * dt;
      if (this.bounceY <= 0) {
        this.bounceY = 0;
        if (Math.abs(this.bounceVy) > 0.7) {
          this.bounceVy = -this.bounceVy * 0.28;
          this.squashX = 1.12;
          this.squashY = 0.89;
        } else {
          this.bounceVy = 0;
        }
      }
    }

    if (this.visitorBounceY > 0 || this.visitorBounceVy !== 0) {
      this.visitorBounceY += this.visitorBounceVy * dt;
      this.visitorBounceVy -= 8.8 * dt;
      if (this.visitorBounceY <= 0) {
        this.visitorBounceY = 0;
        this.visitorBounceVy =
          Math.abs(this.visitorBounceVy) > 0.7 ? -this.visitorBounceVy * 0.25 : 0;
      }
    }

    this.squashX += (1 - this.squashX) * Math.min(1, dt * 10);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 10);
    this.spinBoost *= Math.max(0, 1 - dt * 5);
    this.waveBoost = Math.max(0, this.waveBoost - dt * 0.9);
    if (this.eatingTimer > 0) this.eatingTimer = Math.max(0, this.eatingTimer - dt);
    if (this.ballCooldown > 0) this.ballCooldown = Math.max(0, this.ballCooldown - dt);

    for (const key of Object.keys(this.propPulse) as PropId[]) {
      const val = this.propPulse[key] ?? 0;
      if (val > 0) this.propPulse[key] = Math.max(0, val - dt * 2.2);
    }

    if (
      this.state.stage === 'egg' ||
      this.state.isSleeping ||
      this.isFocusing ||
      this.isBreathing ||
      this.playdateVisitor
    ) {
      this.targetPetWorldX = 0;
    } else if (timeSec > this.nextWanderAt) {
      this.targetPetWorldX = (Math.random() - 0.5) * 0.65;
      this.nextWanderAt = timeSec + 6 + Math.random() * 5;
    }
    this.petWorldX += (this.targetPetWorldX - this.petWorldX) * Math.min(1, dt * 1.4);

    // Emit crisp caption updates only when text changes (zero DOM thrash!)
    const caption = this.computeCaption(timeSec);
    const captionKey = caption ? `${caption.tag}|${caption.text}` : '';
    if (captionKey !== this.lastCaptionKey) {
      this.lastCaptionKey = captionKey;
      this.onCaptionChange?.(caption);
    }

    this.stage.updateAndRender({
      state: this.state,
      visitor: this.playdateVisitor,
      dt,
      timeSec,
      petWorldX: this.petWorldX,
      lookX: this.lookX,
      lookY: this.lookY,
      bounceY: this.bounceY,
      visitorBounceY: this.visitorBounceY,
      squashX: this.squashX,
      squashY: this.squashY,
      spinBoost: this.spinBoost,
      eatingPhase: this.eatingTimer > 0 ? 1 - this.eatingTimer / 1.3 : 0,
      waveBoost: this.waveBoost,
      isFocusing: this.isFocusing,
      isBreathing: this.isBreathing,
      breathingStartSec: this.breathingStartSec,
      isRaining: this.isRainingNow(),
      propPulse: this.propPulse,
      draggedFood: this.draggedFood,
      onBallPetHit: () => {
        if (this.ballCooldown <= 0) {
          this.ballCooldown = 0.7;
          this.bounceVy = 2.0;
          soundEngine.playBounce();
          this.onBallHit();
        }
      },
    });
  }
}
