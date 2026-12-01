import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const distDir = join(process.cwd(), 'dist');

function fail(message) {
  console.error(`PWA Verification FAILED: ${message}`);
  process.exit(1);
}

if (!existsSync(distDir)) {
  fail('dist/ directory does not exist. Run `npm run build` first.');
}

const indexPath = join(distDir, 'index.html');
if (!existsSync(indexPath)) fail('dist/index.html missing');
const html = readFileSync(indexPath, 'utf8');

const requiredHtmlSnippets = [
  'manifest.webmanifest',
  'name="theme-color"',
  'name="description"',
  'apple-touch-icon',
];
for (const snippet of requiredHtmlSnippets) {
  if (!html.includes(snippet)) {
    fail(`dist/index.html is missing required PWA/SEO snippet: ${snippet}`);
  }
}

const swPath = join(distDir, 'sw.js');
if (!existsSync(swPath)) fail('dist/sw.js missing');
const sw = readFileSync(swPath, 'utf8');
if (!sw.includes('PRECACHE_URLS') || !sw.includes('CACHE_NAME')) {
  fail('dist/sw.js does not contain expected precache structure');
}

const manifestPath = join(distDir, 'manifest.webmanifest');
if (!existsSync(manifestPath)) fail('dist/manifest.webmanifest missing');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

if (!manifest.name || !manifest.short_name || manifest.display !== 'standalone') {
  fail('manifest.webmanifest must define name, short_name, and display: "standalone"');
}

if (!Array.isArray(manifest.icons) || manifest.icons.length < 3) {
  fail('manifest.webmanifest must include at least 3 icon entries (192, 512, maskable)');
}

let hasMaskable = false;
for (const icon of manifest.icons) {
  const rel = icon.src.replace(/^\.\//, '');
  const full = join(distDir, rel);
  if (!existsSync(full)) {
    fail(`Manifest icon not found in dist: ${icon.src}`);
  }
  const buf = readFileSync(full);
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    fail(`Icon ${icon.src} is not a valid PNG file`);
  }
  if (icon.purpose && icon.purpose.includes('maskable')) {
    hasMaskable = true;
  }
}

if (!hasMaskable) {
  fail('manifest.webmanifest must include a maskable icon for Android adaptive launchers');
}

// Verify all 8 studio 3D clay WebP sprites exist, stay under size budget, and are precached
const requiredSprites = ['egg', 'sproutling', 'spark', 'cloud', 'solis', 'volt', 'mochi', 'moss'];
for (const id of requiredSprites) {
  const rel = `sprites/${id}.webp`;
  const full = join(distDir, rel);
  if (!existsSync(full)) {
    fail(`Missing 3D companion sprite: dist/${rel}`);
  }
  const sizeKb = statSync(full).size / 1024;
  if (sizeKb > 80) {
    fail(`Sprite ${rel} exceeds 80 KB budget (${sizeKb.toFixed(1)} KB)`);
  }
  if (!sw.includes(`./${rel}`)) {
    fail(`Sprite ./${rel} is not included in Service Worker PRECACHE_URLS`);
  }
}

const requiredRooms = ['studio', 'sakura', 'observatory', 'terrarium'];
for (const id of requiredRooms) {
  const rel = `rooms/${id}.webp`;
  const full = join(distDir, rel);
  if (!existsSync(full)) {
    fail(`Missing 3D diorama room backdrop: dist/${rel}`);
  }
  const sizeKb = statSync(full).size / 1024;
  if (sizeKb > 140) {
    fail(`Room backdrop ${rel} exceeds 140 KB budget (${sizeKb.toFixed(1)} KB)`);
  }
  if (!sw.includes(`./${rel}`)) {
    fail(`Room backdrop ./${rel} is not included in Service Worker PRECACHE_URLS`);
  }
}

console.log(
  '✓ PWA Verification passed: HTML metadata, Service Worker, Manifest, PNG icons, 8 3D sprites, and 4 3D diorama rooms verified.'
);
