import * as THREE from 'three';

let plushBumpTex: THREE.CanvasTexture | null = null;
let eggSpeckleTex: THREE.CanvasTexture | null = null;
let knitBumpTex: THREE.CanvasTexture | null = null;
let rugColorTex: THREE.CanvasTexture | null = null;
let rugBumpTex: THREE.CanvasTexture | null = null;
let contactShadowTex: THREE.CanvasTexture | null = null;
let blushTex: THREE.CanvasTexture | null = null;

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * Fine tactile plush / velvet-clay micro-grain bump texture so characters look soft & sculpted.
 */
export function getPlushBumpTexture(): THREE.CanvasTexture {
  if (plushBumpTex) return plushBumpTex;
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < data.length; i += 4) {
    const v = 112 + Math.floor(rand() * 34);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Soft directional brush strokes for subtle fuzz feel
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 650; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 8, y + 4 + rand() * 5);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  plushBumpTex = tex;
  return tex;
}

/**
 * Cozy ribbed sweater / knit bump texture for 3D scarf & winter knit accents.
 */
export function getKnitBumpTexture(): THREE.CanvasTexture {
  if (knitBumpTex) return knitBumpTex;
  const size = 128;
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#d8d8d8';
  ctx.lineWidth = 3;
  for (let x = 0; x < size; x += 12) {
    for (let y = 0; y < size; y += 10) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 5, y + 7);
      ctx.lineTo(x + 10, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  knitBumpTex = tex;
  return tex;
}

/**
 * Warm speckled handmade ceramic texture for Solar Egg.
 */
export function getEggSpeckleTexture(): THREE.CanvasTexture {
  if (eggSpeckleTex) return eggSpeckleTex;
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#FFFDF8');
  grad.addColorStop(0.6, '#FAF1E4');
  grad.addColorStop(1, '#EFE0CC');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 9001;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 240; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.4;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(182, 132, 92, 0.36)' : 'rgba(232, 168, 76, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.7 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  eggSpeckleTex = tex;
  return tex;
}

/**
 * Braided circular oat-cream rug texture for the sunlit 3D studio floor.
 */
export function getRugTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (rugColorTex && rugBumpTex) return { map: rugColorTex, bumpMap: rugBumpTex };
  const size = 512;
  const [cCanvas, cCtx] = createCanvas(size);
  const [bCanvas, bCtx] = createCanvas(size);

  const cx = size / 2;
  const cy = size / 2;
  cCtx.fillStyle = '#EFE7DB';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  for (let r = 8; r < size / 2 - 4; r += 8) {
    const shade = r % 16 === 0 ? '#E8DEC9' : '#F4EEE4';
    cCtx.strokeStyle = shade;
    cCtx.lineWidth = 6.5;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r, 0, Math.PI * 2);
    cCtx.stroke();

    cCtx.strokeStyle = 'rgba(164, 146, 124, 0.24)';
    cCtx.lineWidth = 1.2;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r + 3.5, 0, Math.PI * 2);
    cCtx.stroke();

    bCtx.strokeStyle = '#c8c8c8';
    bCtx.lineWidth = 4.5;
    bCtx.beginPath();
    bCtx.arc(cx, cy, r, 0, Math.PI * 2);
    bCtx.stroke();
  }

  rugColorTex = new THREE.CanvasTexture(cCanvas);
  rugColorTex.colorSpace = THREE.SRGBColorSpace;
  rugBumpTex = new THREE.CanvasTexture(bCanvas);
  return { map: rugColorTex, bumpMap: rugBumpTex };
}

/**
 * Soft radial ambient occlusion contact shadow texture.
 */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTex) return contactShadowTex;
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
  g.addColorStop(0, 'rgba(32, 22, 16, 0.52)');
  g.addColorStop(0.55, 'rgba(32, 22, 16, 0.2)');
  g.addColorStop(1, 'rgba(32, 22, 16, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  contactShadowTex = new THREE.CanvasTexture(canvas);
  return contactShadowTex;
}

/**
 * Soft translucent rosy blush cheek gradient texture.
 */
export function getBlushTexture(): THREE.CanvasTexture {
  if (blushTex) return blushTex;
  const size = 128;
  const [canvas, ctx] = createCanvas(size);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, 'rgba(242, 122, 118, 0.72)');
  g.addColorStop(0.55, 'rgba(242, 122, 118, 0.28)');
  g.addColorStop(1, 'rgba(242, 122, 118, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  blushTex = new THREE.CanvasTexture(canvas);
  blushTex.colorSpace = THREE.SRGBColorSpace;
  return blushTex;
}

/**
 * Helper to create a velvety plush/clay Pixar-style physical material.
 */
export function createPlushMaterial(
  colorHex: string,
  options?: { sheenHex?: string; roughness?: number; bumpScale?: number }
): THREE.MeshPhysicalMaterial {
  const baseColor = new THREE.Color(colorHex);
  const sheenColor = options?.sheenHex
    ? new THREE.Color(options.sheenHex)
    : baseColor.clone().lerp(new THREE.Color('#FFF8F0'), 0.45);
  return new THREE.MeshPhysicalMaterial({
    color: baseColor,
    roughness: options?.roughness ?? 0.82,
    metalness: 0.0,
    sheen: 0.72,
    sheenRoughness: 0.68,
    sheenColor,
    bumpMap: getPlushBumpTexture(),
    bumpScale: options?.bumpScale ?? 0.008,
  });
}

export function createGlossyEyeMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1B1418'),
    roughness: 0.05,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
}

export function createGoldMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F2C55C'),
    metalness: 0.82,
    roughness: 0.24,
  });
}
