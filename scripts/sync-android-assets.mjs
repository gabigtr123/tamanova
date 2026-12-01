import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const distDir = join(process.cwd(), 'dist');
const androidWwwDir = join(process.cwd(), 'android', 'app', 'src', 'main', 'assets', 'www');

if (!existsSync(distDir)) {
  console.error('dist/ not found. Build the web app first.');
  process.exit(1);
}

rmSync(androidWwwDir, { recursive: true, force: true });
mkdirSync(androidWwwDir, { recursive: true });
cpSync(distDir, androidWwwDir, { recursive: true });

console.log(`✓ Synced web bundle from ${distDir} -> ${androidWwwDir}`);
