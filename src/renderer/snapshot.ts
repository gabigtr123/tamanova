import { ROOM_THEMES, SPECIES_CATALOG } from '../engine/catalog';
import { derivePersonalityTraits } from '../engine/simulation';
import { getSkyPalette } from '../engine/time';
import type { CompanionState } from '../engine/types';
import { drawCompanionSprite } from './sprites';

/**
 * Generates a minimalist 1080x1350 Studio Postcard image for Android native sharing or download.
 */
export async function renderStudioSnapshotBlob(state: CompanionState): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const speciesMeta = SPECIES_CATALOG[state.species];
  const roomMeta = ROOM_THEMES.find((r) => r.id === state.activeRoom) ?? ROOM_THEMES[0];
  const traits = derivePersonalityTraits(state);
  const sky = getSkyPalette(new Date(), state.activeRoom === 'observatory');

  // Warm minimalist studio card background
  const bg = ctx.createLinearGradient(0, 0, 0, 1350);
  bg.addColorStop(0, '#F6F1E9');
  bg.addColorStop(1, '#E8DFD1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1350);

  // Panoramic arched showcase window
  const wx = 120;
  const wy = 160;
  const ww = 840;
  const wh = 760;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(wx, wy + wh);
  ctx.lineTo(wx, wy + 340);
  ctx.quadraticCurveTo(wx, wy, wx + ww / 2, wy);
  ctx.quadraticCurveTo(wx + ww, wy, wx + ww, wy + 340);
  ctx.lineTo(wx + ww, wy + wh);
  ctx.closePath();
  ctx.clip();

  const skyGrad = ctx.createLinearGradient(0, wy, 0, wy + wh);
  skyGrad.addColorStop(0, sky.top);
  skyGrad.addColorStop(0.6, sky.mid);
  skyGrad.addColorStop(1, sky.bottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(wx, wy, ww, wh);

  // Soft floor inside card arch
  ctx.fillStyle = 'rgba(246, 241, 233, 0.88)';
  ctx.fillRect(wx, wy + wh - 150, ww, 150);

  // Draw crisp 3D clay companion centered in card
  drawCompanionSprite(ctx, 540, wy + wh - 54, 490, {
    species: state.species,
    mood: 'happy',
    accessory: state.activeAccessory,
    timeSec: 0,
    eggWarmth: state.eggWarmth,
    tiltAngle: 0,
    bounceY: 0,
    squashX: 1,
    squashY: 1,
    eatingPhase: 0,
    facing: 1,
  });
  ctx.restore();

  // Editorial typography footer
  ctx.fillStyle = '#1E2421';
  ctx.font = '700 64px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.name, 540, 1020);

  ctx.fillStyle = '#5E6560';
  ctx.font = '500 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${speciesMeta.name}  •  LV ${state.level}  •  ${roomMeta?.name ?? 'Sanctuary'}`,
    540,
    1078
  );

  // Trait pills
  const pillLine = `${traits.join('  ·  ')}  ·  ${state.streak.current}d Streak`;
  ctx.fillStyle = '#E86A4A';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(pillLine.toUpperCase(), 540, 1146);

  // Minimalist watermark
  ctx.fillStyle = '#9A948A';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('TAMANOVA STUDIO  •  GABIGTR123.GITHUB.IO/TAMANOVA', 540, 1272);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}
