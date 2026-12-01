import { SPECIES_CATALOG } from '../engine/catalog';
import type { AccessoryId, MoodState, SpeciesId } from '../engine/types';

export interface SpriteRenderOptions {
  species: SpeciesId;
  mood: MoodState;
  accessory: AccessoryId;
  timeSec: number;
  eggWarmth: number;
  lookX: number; // -1..1
  lookY: number; // -1..1
  bounceY: number;
  squashX: number;
  squashY: number;
  eatingPhase: number; // 0..1
  facing: 1 | -1;
}

function drawShadow(ctx: CanvasRenderingContext2D, radius: number, bounceY: number): void {
  const scale = Math.max(0.55, 1 - Math.abs(bounceY) / 110);
  ctx.save();
  ctx.fillStyle = 'rgba(26, 33, 43, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.14, radius * 0.78 * scale, radius * 0.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEgg(ctx: CanvasRenderingContext2D, r: number, timeSec: number, warmth: number): void {
  const wobbleAmp = 0.04 + (warmth / 100) * 0.14;
  const wobble = Math.sin(timeSec * (4 + warmth * 0.08)) * wobbleAmp;

  ctx.save();
  ctx.rotate(wobble);

  // Soft warm aura as warmth increases
  if (warmth > 15) {
    const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
    glow.addColorStop(0, `rgba(244, 196, 78, ${(warmth / 100) * 0.36})`);
    glow.addColorStop(1, 'rgba(244, 196, 78, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Egg silhouette
  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
  grad.addColorStop(0, '#FFFDF9');
  grad.addColorStop(0.6, '#F7E7D5');
  grad.addColorStop(1, '#DEC1A4');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.05);
  ctx.bezierCurveTo(r * 0.78, -r * 0.95, r * 0.92, r * 0.25, r * 0.65, r * 0.78);
  ctx.bezierCurveTo(r * 0.35, r * 1.04, -r * 0.35, r * 1.04, -r * 0.65, r * 0.78);
  ctx.bezierCurveTo(-r * 0.92, r * 0.25, -r * 0.78, -r * 0.95, 0, -r * 1.05);
  ctx.closePath();
  ctx.fill();

  // Terracotta geometric speckles
  ctx.fillStyle = 'rgba(232, 106, 74, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.15, r * 0.15, r * 0.2, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(r * 0.28, r * 0.22, r * 0.18, r * 0.14, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(242, 193, 78, 0.8)';
  ctx.beginPath();
  ctx.arc(r * 0.18, -r * 0.45, r * 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Crack lines when warmth >= 55
  if (warmth >= 55) {
    ctx.strokeStyle = '#6E4C3C';
    ctx.lineWidth = Math.max(2, r * 0.055);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.05);
    ctx.lineTo(-r * 0.08, r * 0.08);
    ctx.lineTo(r * 0.08, -r * 0.06);
    if (warmth >= 80) {
      ctx.lineTo(r * 0.3, r * 0.06);
    }
    ctx.stroke();
  }

  // Ceramic specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.28, -r * 0.48, r * 0.14, r * 0.28, -0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawEyesAndMouth(
  ctx: CanvasRenderingContext2D,
  r: number,
  opts: SpriteRenderOptions
): void {
  const { mood, timeSec, lookX, lookY, eatingPhase } = opts;
  const eyeY = -r * 0.08;
  const eyeSep = r * 0.34;
  const eyeR = r * 0.155;

  // Periodic natural blink
  const blinkCycle = timeSec % 4.2;
  const isBlinking = blinkCycle > 4.04 && mood !== 'sleeping' && mood !== 'ecstatic';

  // Rosy cheeks
  ctx.fillStyle = mood === 'sick' ? 'rgba(130, 165, 210, 0.45)' : 'rgba(232, 106, 74, 0.38)';
  ctx.beginPath();
  ctx.ellipse(-eyeSep - r * 0.1, eyeY + r * 0.19, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
  ctx.ellipse(eyeSep + r * 0.1, eyeY + r * 0.19, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  const drawSingleEye = (cx: number): void => {
    if (mood === 'sleeping' || isBlinking) {
      ctx.strokeStyle = '#242024';
      ctx.lineWidth = Math.max(2.2, r * 0.065);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, eyeY + r * 0.02, eyeR * 0.82, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      return;
    }

    if (mood === 'ecstatic') {
      ctx.strokeStyle = '#242024';
      ctx.lineWidth = Math.max(2.4, r * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, eyeY + r * 0.06, eyeR * 0.85, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
      return;
    }

    if (mood === 'sick') {
      ctx.strokeStyle = '#242024';
      ctx.lineWidth = Math.max(2, r * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 0.6, eyeY - eyeR * 0.5);
      ctx.lineTo(cx + eyeR * 0.6, eyeY + eyeR * 0.5);
      ctx.moveTo(cx + eyeR * 0.6, eyeY - eyeR * 0.5);
      ctx.lineTo(cx - eyeR * 0.6, eyeY + eyeR * 0.5);
      ctx.stroke();
      return;
    }

    // Glossy modern dark clay eyes with cursor tracking
    const px = cx + lookX * eyeR * 0.24;
    const py = eyeY + lookY * eyeR * 0.2;

    ctx.fillStyle = '#221E26';
    ctx.beginPath();
    ctx.arc(px, py, eyeR, 0, Math.PI * 2);
    ctx.fill();

    // Primary specular dot
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px - eyeR * 0.3, py - eyeR * 0.32, eyeR * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Secondary warm sparkle
    ctx.fillStyle = 'rgba(255, 240, 210, 0.85)';
    ctx.beginPath();
    ctx.arc(px + eyeR * 0.28, py + eyeR * 0.28, eyeR * 0.16, 0, Math.PI * 2);
    ctx.fill();
  };

  drawSingleEye(-eyeSep);
  drawSingleEye(eyeSep);

  // Mouth
  const mouthY = eyeY + r * 0.24;
  ctx.strokeStyle = '#3A2824';
  ctx.lineWidth = Math.max(2, r * 0.055);
  ctx.lineCap = 'round';

  if (eatingPhase > 0) {
    const openR = r * (0.08 + Math.abs(Math.sin(eatingPhase * Math.PI * 6)) * 0.11);
    ctx.fillStyle = '#C94B4B';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + r * 0.03, r * 0.11, openR, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'sleeping') {
    ctx.fillStyle = 'rgba(201, 75, 75, 0.55)';
    ctx.beginPath();
    ctx.arc(0, mouthY + r * 0.03, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'hungry' || mood === 'dirty' || mood === 'sick') {
    ctx.beginPath();
    ctx.arc(0, mouthY + r * 0.11, r * 0.1, 1.2 * Math.PI, 1.8 * Math.PI);
    ctx.stroke();
  } else {
    // Classic cute cat/fox "w" smile
    ctx.beginPath();
    ctx.arc(-r * 0.075, mouthY, r * 0.075, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.075, mouthY, r * 0.075, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  }
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  r: number,
  accessory: AccessoryId,
  timeSec: number
): void {
  if (accessory === 'none') return;

  ctx.save();
  if (accessory === 'crown') {
    ctx.translate(0, -r * 0.94);
    ctx.fillStyle = '#F2C14E';
    ctx.strokeStyle = '#B88322';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, r * 0.12);
    ctx.lineTo(-r * 0.4, -r * 0.24);
    ctx.lineTo(-r * 0.14, -r * 0.04);
    ctx.lineTo(0, -r * 0.32);
    ctx.lineTo(r * 0.14, -r * 0.04);
    ctx.lineTo(r * 0.4, -r * 0.24);
    ctx.lineTo(r * 0.34, r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (accessory === 'halo') {
    const floatY = Math.sin(timeSec * 3.5) * r * 0.05;
    ctx.translate(0, -r * 1.18 + floatY);
    ctx.strokeStyle = '#F7D265';
    ctx.lineWidth = Math.max(3.5, r * 0.09);
    ctx.shadowColor = 'rgba(247, 210, 101, 0.65)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.46, r * 0.13, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (accessory === 'headphones') {
    ctx.strokeStyle = '#2B313B';
    ctx.lineWidth = Math.max(4, r * 0.11);
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 0.96, 1.06 * Math.PI, 1.94 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = '#E86A4A';
    ctx.beginPath();
    ctx.roundRect(-r * 1.08, -r * 0.28, r * 0.24, r * 0.48, r * 0.1);
    ctx.roundRect(r * 0.84, -r * 0.28, r * 0.24, r * 0.48, r * 0.1);
    ctx.fill();
  } else if (accessory === 'shades') {
    const y = -r * 0.12;
    ctx.fillStyle = '#232026';
    ctx.strokeStyle = '#232026';
    ctx.lineWidth = Math.max(2.5, r * 0.06);
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, y - r * 0.16, r * 0.5, r * 0.32, r * 0.09);
    ctx.roundRect(r * 0.12, y - r * 0.16, r * 0.5, r * 0.32, r * 0.09);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, y - r * 0.02);
    ctx.lineTo(r * 0.12, y - r * 0.02);
    ctx.stroke();

    // Amber lens reflection
    ctx.fillStyle = 'rgba(244, 196, 78, 0.45)';
    ctx.beginPath();
    ctx.roundRect(-r * 0.56, y - r * 0.11, r * 0.38, r * 0.22, r * 0.06);
    ctx.roundRect(r * 0.18, y - r * 0.11, r * 0.38, r * 0.22, r * 0.06);
    ctx.fill();
  } else if (accessory === 'scarf') {
    ctx.fillStyle = '#D95D3E';
    ctx.beginPath();
    ctx.roundRect(-r * 0.66, r * 0.42, r * 1.32, r * 0.26, r * 0.13);
    ctx.fill();
    // Hanging scarf tail
    ctx.fillStyle = '#BF4A2E';
    ctx.beginPath();
    ctx.roundRect(r * 0.26, r * 0.56, r * 0.24, r * 0.42, r * 0.08);
    ctx.fill();
    // Cream stripe
    ctx.fillStyle = '#FFF3DF';
    ctx.fillRect(r * 0.26, r * 0.8, r * 0.24, r * 0.06);
  }
  ctx.restore();
}

function drawCreatureBody(
  ctx: CanvasRenderingContext2D,
  r: number,
  opts: SpriteRenderOptions
): void {
  const meta = SPECIES_CATALOG[opts.species];
  const wag = Math.sin(opts.timeSec * 4.5) * 0.12;

  // Tail (for fox/lynx/spark)
  if (opts.species === 'solis' || opts.species === 'volt' || opts.species === 'spark') {
    ctx.save();
    ctx.translate(r * 0.72, r * 0.42);
    ctx.rotate(0.45 + wag);
    ctx.fillStyle = meta.primaryColor;
    ctx.beginPath();
    ctx.ellipse(r * 0.28, -r * 0.1, r * 0.44, r * 0.25, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = meta.secondaryColor;
    ctx.beginPath();
    ctx.ellipse(r * 0.48, -r * 0.22, r * 0.2, r * 0.14, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ears or sprout on top
  if (opts.species === 'sproutling' || opts.species === 'moss') {
    // Glowing golden/botanical leaf sprout
    const sway = Math.sin(opts.timeSec * 3.2) * 0.14;
    ctx.save();
    ctx.translate(0, -r * 0.82);
    ctx.rotate(sway);
    ctx.strokeStyle = '#C99738';
    ctx.lineWidth = Math.max(3, r * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, r * 0.06);
    ctx.quadraticCurveTo(0, -r * 0.22, -r * 0.04, -r * 0.34);
    ctx.stroke();

    ctx.fillStyle = meta.accentColor;
    ctx.beginPath();
    ctx.ellipse(-r * 0.2, -r * 0.36, r * 0.24, r * 0.13, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.18, -r * 0.26, r * 0.18, r * 0.1, 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (
    opts.species === 'spark' ||
    opts.species === 'solis' ||
    opts.species === 'volt' ||
    opts.species === 'moss'
  ) {
    // Pointed clay fox/lynx ears
    const earH = opts.species === 'volt' ? r * 0.82 : r * 0.72;
    const drawEar = (sign: -1 | 1): void => {
      ctx.save();
      ctx.translate(sign * r * 0.56, -r * 0.68);
      ctx.rotate(sign * (0.32 + wag * 0.35));
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, r * 0.24);
      ctx.quadraticCurveTo(0, -earH, r * 0.3, r * 0.24);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = meta.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, r * 0.16);
      ctx.quadraticCurveTo(0, -earH * 0.68, r * 0.16, r * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawEar(-1);
    drawEar(1);
  } else if (opts.species === 'cloud' || opts.species === 'mochi') {
    // Round cozy bear ears
    const drawBearEar = (sign: -1 | 1): void => {
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.arc(sign * r * 0.64, -r * 0.68, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = meta.secondaryColor;
      ctx.beginPath();
      ctx.arc(sign * r * 0.64, -r * 0.68, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    };
    drawBearEar(-1);
    drawBearEar(1);
  }

  // Main tactile clay body
  const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.42, r * 0.08, 0, 0, r * 1.15);
  bodyGrad.addColorStop(0, '#FFF6EC');
  bodyGrad.addColorStop(0.28, meta.primaryColor);
  bodyGrad.addColorStop(1, meta.primaryColor);

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.04, r * 0.94, r * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm cream face/belly mask
  ctx.fillStyle = meta.secondaryColor;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.22, r * 0.68, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute tiny paws
  ctx.fillStyle = meta.primaryColor;
  ctx.beginPath();
  ctx.ellipse(-r * 0.36, r * 0.78, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.36, r * 0.78, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft overhead clay rim highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.26, -r * 0.54, r * 0.24, r * 0.12, -0.35, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCompanionSprite(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baselineY: number,
  radius: number,
  opts: SpriteRenderOptions
): void {
  const breathe = Math.sin(opts.timeSec * (opts.mood === 'sleeping' ? 1.8 : 3.2)) * 0.032;
  const sx = opts.squashX * (1 + breathe);
  const sy = opts.squashY * (1 - breathe);

  ctx.save();
  ctx.translate(centerX, baselineY);
  drawShadow(ctx, radius, opts.bounceY);

  ctx.translate(0, -radius * 0.82 - opts.bounceY);
  ctx.scale(sx * opts.facing, sy);

  if (opts.species === 'egg') {
    drawEgg(ctx, radius, opts.timeSec, opts.eggWarmth);
  } else {
    drawCreatureBody(ctx, radius, opts);
    drawEyesAndMouth(ctx, radius, opts);
    drawAccessory(ctx, radius, opts.accessory, opts.timeSec);
  }

  ctx.restore();
}
