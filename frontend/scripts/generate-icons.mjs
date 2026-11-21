/**
 * Gera os ícones do PWA (PNG) sem dependências externas.
 * Uso: node scripts/generate-icons.mjs
 *
 * Desenho: fundo escuro (#0f1115) com três barras ascendentes em verde —
 * o mesmo motivo do ícone SVG. Renderiza com supersampling 4x para bordas suaves.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const BACKGROUND = [15, 17, 21, 255];
const BAR_COLORS = [
  [40, 89, 67, 255],
  [52, 211, 153, 255],
  [74, 222, 128, 255],
];
const BAR_HEIGHTS = [0.55, 0.78, 1];

/* ----------------------------- PNG encoder ----------------------------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = -1;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);

  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filtro "none"
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------- Desenho ------------------------------- */

function draw(size, { rounded }) {
  const SS = 4;
  const dimension = size * SS;
  const pixels = Buffer.alloc(dimension * dimension * 4, 0);
  const radius = rounded ? Math.round(dimension * 0.22) : 0;

  const inside = (x, y) => {
    if (radius === 0) return true;
    const dx = Math.min(x, dimension - 1 - x);
    const dy = Math.min(y, dimension - 1 - y);
    if (dx >= radius || dy >= radius) return true;
    const cx = radius - dx;
    const cy = radius - dy;
    return cx * cx + cy * cy <= radius * radius;
  };

  const fill = (x0, y0, x1, y1, [r, g, b, a]) => {
    for (let y = Math.max(0, y0); y < Math.min(dimension, y1); y += 1) {
      for (let x = Math.max(0, x0); x < Math.min(dimension, x1); x += 1) {
        const index = (y * dimension + x) * 4;
        pixels[index] = r;
        pixels[index + 1] = g;
        pixels[index + 2] = b;
        pixels[index + 3] = a;
      }
    }
  };

  for (let y = 0; y < dimension; y += 1) {
    for (let x = 0; x < dimension; x += 1) {
      if (inside(x, y)) fill(x, y, x + 1, y + 1, BACKGROUND);
    }
  }

  const content = rounded ? 0.72 : 0.62;
  const chartHeight = dimension * content * 0.52;
  const barWidth = dimension * content * 0.17;
  const gap = dimension * content * 0.11;
  const totalWidth = barWidth * 3 + gap * 2;
  const startX = (dimension - totalWidth) / 2;
  const bottom = dimension / 2 + chartHeight / 2;

  BAR_HEIGHTS.forEach((fraction, index) => {
    const height = chartHeight * fraction;
    const x0 = Math.round(startX + index * (barWidth + gap));
    const y0 = Math.round(bottom - height);
    const color = BAR_COLORS[index] ?? BAR_COLORS[0];
    fill(x0, y0, x0 + Math.round(barWidth), Math.round(bottom), color);
  });

  // Downsample (box filter com alfa pré-multiplicado).
  const output = Buffer.alloc(size * size * 4, 0);
  const samples = SS * SS;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let alpha = 0;

      for (let dy = 0; dy < SS; dy += 1) {
        for (let dx = 0; dx < SS; dx += 1) {
          const index = ((y * SS + dy) * dimension + (x * SS + dx)) * 4;
          const a = pixels[index + 3] / 255;
          r += pixels[index] * a;
          g += pixels[index + 1] * a;
          b += pixels[index + 2] * a;
          alpha += a;
        }
      }

      const outAlpha = alpha / samples;
      const index = (y * size + x) * 4;
      if (alpha > 0) {
        output[index] = Math.round(r / alpha);
        output[index + 1] = Math.round(g / alpha);
        output[index + 2] = Math.round(b / alpha);
      }
      output[index + 3] = Math.round(outAlpha * 255);
    }
  }

  return encodePng(size, size, output);
}

/* -------------------------------- Saída -------------------------------- */

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="112" fill="#0f1115"/>
  <rect x="150" y="250" width="52" height="120" rx="10" fill="#285943"/>
  <rect x="230" y="214" width="52" height="156" rx="10" fill="#34d399"/>
  <rect x="310" y="142" width="52" height="228" rx="10" fill="#4ade80"/>
</svg>
`;

mkdirSync(OUT_DIR, { recursive: true });

writeFileSync(join(OUT_DIR, 'icon-192.png'), draw(192, { rounded: true }));
writeFileSync(join(OUT_DIR, 'icon-512.png'), draw(512, { rounded: true }));
writeFileSync(join(OUT_DIR, 'icon-maskable-512.png'), draw(512, { rounded: false }));
writeFileSync(join(OUT_DIR, 'apple-touch-icon.png'), draw(180, { rounded: false }));
writeFileSync(join(OUT_DIR, 'icon.svg'), ICON_SVG);

console.log('[icons] gerados em public/icons: icon-192, icon-512, icon-maskable-512, apple-touch-icon, icon.svg');
