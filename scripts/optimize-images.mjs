// Compresses bundled images into assets/images (webp/avif, target < 150 KB).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'public/images';
const OUT = 'assets/images';
const DUPES = new Set(['Prostanone01.jpg', 'Prostanone02.jpg', 'Prostanone03.jpg', 'Prostanone04.jpg']);
const TARGET = 150 * 1024;
fs.mkdirSync(OUT, { recursive: true });

async function encode(file, ext, widths, qualities) {
  for (const w of widths) {
    for (const q of qualities) {
      const img = sharp(file).resize({ width: w, withoutEnlargement: true });
      const buf = ext === 'avif'
        ? await img.avif({ quality: q }).toBuffer()
        : await img.webp({ quality: q, alphaQuality: 90 }).toBuffer();
      if (buf.length <= TARGET) return buf;
    }
  }
  const w = widths[widths.length - 1];
  const q = qualities[qualities.length - 1];
  const img = sharp(file).resize({ width: w, withoutEnlargement: true });
  return ext === 'avif'
    ? img.avif({ quality: q }).toBuffer()
    : img.webp({ quality: q, alphaQuality: 90 }).toBuffer();
}

for (const name of fs.readdirSync(SRC)) {
  if (DUPES.has(name)) continue;
  const file = path.join(SRC, name);
  const base = path.parse(name).name;
  const lower = name.toLowerCase();
  if (lower.endsWith('.webp')) {
    fs.copyFileSync(file, path.join(OUT, name));
    continue;
  }
  if (!/\.(png|jpe?g|avif)$/.test(lower)) continue;
  const outBase = lower === 'menoset.jpeg' ? 'menoset_bg' : base;
  const ext = lower.endsWith('.avif') ? 'avif' : 'webp';
  const buf = await encode(file, ext, [1600, 1400, 1200, 1000], [80, 70, 60, 50]);
  fs.writeFileSync(path.join(OUT, `${outBase}.${ext}`), buf);
  console.log(name, '->', `${outBase}.${ext}`, Math.round(buf.length / 1024), 'KB');
}

// Root-level public images bundled by the app (logo, Prostanone, about/home/science1/science2)
const ROOT_ASSETS = [
  { src: 'logo.png', out: 'logo.webp' },
  { src: 'Prostanone.png', out: 'prostanone.webp' },
  { src: 'prostanone-about.jpg', out: 'prostanone-about.webp' },
  { src: 'prostanone-home.jpg', out: 'prostanone-home.webp' },
  { src: 'prostanone-science1.jpg', out: 'prostanone-science1.webp' },
  { src: 'prostanone-science2.jpg', out: 'prostanone-science2.webp' },
];

for (const { src, out } of ROOT_ASSETS) {
  const buf = await encode(path.join('public', src), 'webp', [1600, 1400, 1200, 1000], [80, 70, 60, 50]);
  fs.writeFileSync(path.join(OUT, out), buf);
  console.log(src, '->', out, Math.round(buf.length / 1024), 'KB');
}
