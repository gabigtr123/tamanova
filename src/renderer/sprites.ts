import { SPECIES_CATALOG } from '../engine/catalog';
import type { AccessoryId, MoodState, SpeciesId } from '../engine/types';

export interface SpriteRenderOptions {
  species: SpeciesId;
  mood: MoodState;
  accessory: AccessoryId;
  timeSec: number;
  eggWarmth: number;
  tiltAngle: number;
  bounceY: number;
  squashX: number;
  squashY: number;
  eatingPhase: number; // 0..1
  facing: 1 | -1;
  isFocusing?: boolean;
  nightTint?: number; // 0..1
}

interface AnchorSpec {
  headY: number; // fraction of size above baseline (0..1)
  eyeY: number;
  neckY: number;
  scale: number;
}

const ANCHORS: Record<SpeciesId, AnchorSpec> = {
  egg: { headY: 0.84, eyeY: 0.5, neckY: 0.3, scale: 0.82 },
  sproutling: { headY: 0.78, eyeY: 0.48, neckY: 0.28, scale: 0.88 },
  spark: { headY: 0.72, eyeY: 0.52, neckY: 0.33, scale: 0.96 },
  cloud: { headY: 0.78, eyeY: 0.52, neckY: 0.34, scale: 0.95 },
  solis: { headY: 0.74, eyeY: 0.54, neckY: 0.36, scale: 1.04 },
  volt: { headY: 0.74, eyeY: 0.55, neckY: 0.36, scale: 1.04 },
  mochi: { headY: 0.82, eyeY: 0.54, neckY: 0.34, scale: 1.0 },
  moss: { headY: 0.76, eyeY: 0.52, neckY: 0.34, scale: 1.02 },
};

const spriteCache = new Map<SpeciesId, HTMLImageElement>();

export function preloadAllSprites(): void {
  if (typeof Image === 'undefined') return;
  for (const species of Object.keys(SPECIES_CATALOG) as SpeciesId[]) {
    if (spriteCache.has(species)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = SPECIES_CATALOG[species].spritePath;
    spriteCache.set(species, img);
  }
}

export function getLoadedSprite(species: SpeciesId): HTMLImageElement | null {
  if (!spriteCache.has(species)) {
    preloadAllSprites();
  }
  const img = spriteCache.get(species);
  if (img && img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

function drawContactShadow(ctx: CanvasRenderingContext2D, size: number, bounceY: number): void {
  const heightFactor = Math.max(0.45, 1 - Math.abs(bounceY) / 140);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  // Soft wide ambient bounce shadow on the woven rug
  const wideRx = size * 0.38 * heightFactor;
  const wideRy = size * 0.072 * heightFactor;
  const wideGrad = ctx.createRadialGradient(
    0,
    -size * 0.025,
    wideRx * 0.1,
    0,
    -size * 0.025,
    wideRx
  );
  wideGrad.addColorStop(0, `rgba(54, 40, 30, ${0.22 * heightFactor})`);
  wideGrad.addColorStop(0.7, `rgba(54, 40, 30, ${0.09 * heightFactor})`);
  wideGrad.addColorStop(1, 'rgba(54, 40, 30, 0)');
  ctx.fillStyle = wideGrad;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.025, wideRx, wideRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tight darker contact occlusion tucked right beneath the paws
  const tightRx = size * 0.26 * heightFactor;
  const tightRy = size * 0.042 * heightFactor;
  const tightGrad = ctx.createRadialGradient(
    0,
    -size * 0.032,
    tightRx * 0.08,
    0,
    -size * 0.032,
    tightRx
  );
  tightGrad.addColorStop(0, `rgba(36, 26, 20, ${0.32 * heightFactor})`);
  tightGrad.addColorStop(1, 'rgba(36, 26, 20, 0)');
  ctx.fillStyle = tightGrad;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.032, tightRx, tightRy, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawMinimalAccessory(
  ctx: CanvasRenderingContext2D,
  size: number,
  species: SpeciesId,
  accessory: AccessoryId,
  timeSec: number
): void {
  if (accessory === 'none' || species === 'egg') return;
  const anchor = ANCHORS[species];

  ctx.save();
  if (accessory === 'crown') {
    const y = -size * (anchor.headY + 0.05);
    const w = size * 0.145;
    const h = size * 0.095;
    ctx.translate(0, y);
    const grad = ctx.createLinearGradient(0, -h, 0, h * 0.4);
    grad.addColorStop(0, '#FCE390');
    grad.addColorStop(1, '#D89B2D');
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(130, 86, 16, 0.55)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-w, h * 0.3);
    ctx.lineTo(-w * 1.12, -h * 0.65);
    ctx.lineTo(-w * 0.4, -h * 0.12);
    ctx.lineTo(0, -h);
    ctx.lineTo(w * 0.4, -h * 0.12);
    ctx.lineTo(w * 1.12, -h * 0.65);
    ctx.lineTo(w, h * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (accessory === 'halo') {
    const floatY = Math.sin(timeSec * 3.2) * size * 0.018;
    ctx.translate(0, -size * (anchor.headY + 0.14) + floatY);
    ctx.strokeStyle = '#F9DA78';
    ctx.lineWidth = Math.max(4, size * 0.026);
    ctx.shadowColor = 'rgba(249, 218, 120, 0.72)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.18, size * 0.048, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (accessory === 'headphones') {
    const y = -size * (anchor.eyeY + 0.02);
    const r = size * 0.215;
    ctx.strokeStyle = '#2B3038';
    ctx.lineWidth = Math.max(4, size * 0.026);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, y, r, 1.08 * Math.PI, 1.92 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = '#E86A4A';
    ctx.beginPath();
    ctx.roundRect(-r - size * 0.036, y - size * 0.065, size * 0.068, size * 0.135, size * 0.032);
    ctx.roundRect(r - size * 0.032, y - size * 0.065, size * 0.068, size * 0.135, size * 0.032);
    ctx.fill();
  } else if (accessory === 'shades') {
    const y = -size * anchor.eyeY;
    const lw = size * 0.16;
    const lh = size * 0.105;
    ctx.fillStyle = 'rgba(28, 25, 30, 0.92)';
    ctx.strokeStyle = '#E5B24C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-lw - size * 0.03, y - lh * 0.5, lw, lh, size * 0.03);
    ctx.roundRect(size * 0.03, y - lh * 0.5, lw, lh, size * 0.03);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-size * 0.03, y - lh * 0.05);
    ctx.lineTo(size * 0.03, y - lh * 0.05);
    ctx.stroke();
  } else if (accessory === 'scarf') {
    const y = -size * anchor.neckY;
    ctx.fillStyle = '#D95D3E';
    ctx.beginPath();
    ctx.roundRect(-size * 0.19, y, size * 0.38, size * 0.085, size * 0.04);
    ctx.fill();
    ctx.fillStyle = '#BF4A2E';
    ctx.beginPath();
    ctx.roundRect(size * 0.06, y + size * 0.04, size * 0.085, size * 0.15, size * 0.025);
    ctx.fill();
    ctx.fillStyle = '#FFF3DF';
    ctx.fillRect(size * 0.06, y + size * 0.135, size * 0.085, size * 0.02);
  }
  ctx.restore();
}

function drawFallbackClaySilhouette(
  ctx: CanvasRenderingContext2D,
  size: number,
  species: SpeciesId
): void {
  const meta = SPECIES_CATALOG[species];
  const r = size * 0.34;
  ctx.fillStyle = meta.primaryColor;
  ctx.beginPath();
  ctx.ellipse(0, -r, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCompanionSprite(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baselineY: number,
  baseSize: number,
  opts: SpriteRenderOptions
): void {
  const anchor = ANCHORS[opts.species];
  const size = baseSize * anchor.scale;

  const breatheFreq = opts.mood === 'sleeping' ? 1.5 : opts.isFocusing ? 2.0 : 2.9;
  const breathe = Math.sin(opts.timeSec * breatheFreq) * 0.026;
  const eatBob =
    opts.eatingPhase > 0 ? Math.abs(Math.sin(opts.eatingPhase * Math.PI * 6)) * 0.06 : 0;

  const sx = opts.squashX * (1 + breathe + eatBob * 0.4);
  const sy = opts.squashY * (1 - breathe - eatBob * 0.5);

  const eggWobble =
    opts.species === 'egg'
      ? Math.sin(opts.timeSec * (3.6 + opts.eggWarmth * 0.07)) *
        (0.03 + (opts.eggWarmth / 100) * 0.1)
      : 0;

  ctx.save();
  ctx.translate(centerX, baselineY);
  drawContactShadow(ctx, size, opts.bounceY);

  // Subtle focus or egg-warmth studio aura behind companion
  if (opts.isFocusing || (opts.species === 'egg' && opts.eggWarmth > 15)) {
    const auraColor = opts.isFocusing
      ? 'rgba(244, 196, 78, 0.22)'
      : `rgba(244, 196, 78, ${(opts.eggWarmth / 100) * 0.34})`;
    const aura = ctx.createRadialGradient(
      0,
      -size * 0.45,
      size * 0.08,
      0,
      -size * 0.45,
      size * 0.62
    );
    aura.addColorStop(0, auraColor);
    aura.addColorStop(1, 'rgba(244, 196, 78, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -size * 0.45, size * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(0, -opts.bounceY);
  ctx.rotate(opts.tiltAngle + eggWobble);
  ctx.scale(sx * opts.facing, sy);

  const img = getLoadedSprite(opts.species);
  if (img) {
    // Apply subtle atmospheric filter for sleep/sick/night cohesion
    const filters: string[] = [];
    if (opts.mood === 'sleeping') {
      filters.push('brightness(0.84) saturate(0.9)');
    } else if (opts.mood === 'sick') {
      filters.push('saturate(0.75) hue-rotate(-10deg)');
    } else if ((opts.nightTint ?? 0) > 0.4) {
      filters.push('brightness(0.92)');
    }
    if (filters.length > 0) {
      ctx.filter = filters.join(' ');
    }

    // Bottom of character art is aligned at y = 492/512 (~0.961) inside the 512x512 sprite
    const drawY = -size * 0.961;
    ctx.drawImage(img, -size * 0.5, drawY, size, size);
    ctx.filter = 'none';
  } else {
    drawFallbackClaySilhouette(ctx, size, opts.species);
  }

  // Equip headphones automatically during Cozy Focus Mode (unless wearing crown/halo)
  const effectiveAccessory: AccessoryId =
    opts.isFocusing && opts.accessory === 'none' ? 'headphones' : opts.accessory;
  drawMinimalAccessory(ctx, size, opts.species, effectiveAccessory, opts.timeSec);

  // Subtle sleeping peaceful indicator glow
  if (opts.mood === 'sleeping') {
    ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
    ctx.beginPath();
    ctx.arc(0, -size * 0.45, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
