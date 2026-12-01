import { ROOM_THEMES, SPECIES_CATALOG } from '../engine/catalog';
import { derivePersonalityTraits } from '../engine/simulation';
import type { CompanionState } from '../engine/types';
import { getLoadedRoomBackdrop } from './habitat';
import { drawCompanionSprite } from './sprites';

/**
 * Generates a minimalist 1080x1350 Studio Postcard image using the active 3D diorama room & companion.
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

  // Warm minimalist editorial postcard frame
  const bg = ctx.createLinearGradient(0, 0, 0, 1350);
  bg.addColorStop(0, '#F7F2EA');
  bg.addColorStop(1, '#E9E0D2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1350);

  // Rounded studio diorama showcase window
  const fx = 90;
  const fy = 90;
  const fw = 900;
  const fh = 840;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(fx, fy, fw, fh, 54);
  ctx.clip();

  const roomImg = getLoadedRoomBackdrop(state.activeRoom);
  if (roomImg) {
    const scale = Math.max(fw / roomImg.naturalWidth, fh / roomImg.naturalHeight);
    const dw = roomImg.naturalWidth * scale;
    const dh = roomImg.naturalHeight * scale;
    ctx.drawImage(roomImg, fx + (fw - dw) / 2, fy + (fh - dh) * 0.65, dw, dh);
  } else {
    ctx.fillStyle = '#E8DFD2';
    ctx.fillRect(fx, fy, fw, fh);
  }

  // Draw crisp 3D clay companion grounded on the sanctuary rug
  drawCompanionSprite(ctx, 540, fy + fh - 110, 450, {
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
  ctx.fillText(state.name, 540, 1042);

  ctx.fillStyle = '#5E6560';
  ctx.font = '500 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${speciesMeta.name}  •  LV ${state.level}  •  ${roomMeta?.name ?? 'Sanctuary'}`,
    540,
    1100
  );

  const pillLine = `${traits.join('  ·  ')}  ·  ${state.streak.current}d Streak`;
  ctx.fillStyle = '#E86A4A';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(pillLine.toUpperCase(), 540, 1166);

  ctx.fillStyle = '#9A948A';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('TAMANOVA STUDIO  •  GABIGTR123.GITHUB.IO/TAMANOVA', 540, 1280);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}
