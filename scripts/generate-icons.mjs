import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const iconsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const targets = [
  { source: 'icon.svg', output: 'icon-192.png', size: 192 },
  { source: 'icon.svg', output: 'icon-512.png', size: 512 },
  { source: 'icon-maskable.svg', output: 'maskable-512.png', size: 512 },
  { source: 'icon.svg', output: 'apple-touch-icon.png', size: 180 },
];

await mkdir(iconsDir, { recursive: true });

for (const { source, output, size } of targets) {
  await sharp(join(iconsDir, source), { density: 300 })
    .resize(size, size)
    .png()
    .toFile(join(iconsDir, output));
  console.log(`Erstellt: ${output} (${size}x${size})`);
}
