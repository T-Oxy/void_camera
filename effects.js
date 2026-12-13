const range = (key, label, value, min, max) => ({ key, label, value, min, max });
const select = (key, label, value, options) => ({ key, label, value, options });
const grain = range('grain', '粒の細かさ', 34, 12, 84);
const mono = select('mono', '色', 'color', { color: 'カラー', gray: 'モノクロ' });

function luma(r, g, b) {
  return (54 * r + 183 * g + 19 * b) / 256;
}

function shade(r, g, b, p) {
  if (p.mono === 'gray') r = g = b = Math.round(luma(r, g, b));
  return `rgb(${r},${g},${b})`;
}

function grid(frame, paint) {
  const { ctx, cells, w, h, p } = frame;
  const cols = Math.max(1, Math.round(w / Math.min(w, h) * p.grain));
  const rows = Math.max(1, Math.round(h / Math.min(w, h) * p.grain));
  const { pixels } = cells(cols, rows);
  const dx = w / cols;
  const dy = h / rows;
  const size = Math.min(dx, dy);
  for (let row = 0, i = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++, i += 4) {
      paint(ctx, p, col * dx, row * dy, dx, dy, size, pixels[i], pixels[i + 1], pixels[i + 2]);
    }
  }
}

function disc(ctx, x, y, radius) {
  if (radius <= 0) return;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export const effects = [
  {
    id: 'voider', label: 'voider00',
    params: [grain, select('shape', '粒の形', 'round', { round: '円', square: '四角' }),
      range('size', '粒の大きさ', 100, 25, 130), range('jitter', '揺らぎ', 0, 0, 80),
      range('orange', '橙の混ざり', 0, 0, 30), mono],
    draw(frame) {
      grid(frame, (ctx, p, x, y, dx, dy, size, r, g, b) => {
        const s = size * (p.size + (p.jitter ? (Math.random() - 0.5) * p.jitter : 0)) / 100;
        ctx.fillStyle = p.orange && Math.random() < p.orange / 100 ? '#ba631b' : shade(r, g, b, p);
        if (p.shape === 'square') {
          if (s > 0) ctx.fillRect(x + (dx - s) / 2, y + (dy - s) / 2, s, s);
        } else {
          disc(ctx, x + dx / 2, y + dy / 2, s / 2);
        }
      });
    }
  },
  {
    id: 'mosaic', label: 'モザイク',
    params: [grain, range('gap', '隙間', 0, 0, 80), mono],
    draw(frame) {
      grid(frame, (ctx, p, x, y, dx, dy, size, r, g, b) => {
        const gap = size * p.gap / 100;
        ctx.fillStyle = shade(r, g, b, p);
        ctx.fillRect(Math.floor(x) + gap / 2, Math.floor(y) + gap / 2,
          Math.floor(x + dx) - Math.floor(x) - gap, Math.floor(y + dy) - Math.floor(y) - gap);
      });
    }
  },
  {
    id: 'dots', label: '水玉',
    params: [grain, range('size', '最大直径', 110, 25, 150), range('curve', '明暗の差', 100, 40, 240), mono],
    draw(frame) {
      grid(frame, (ctx, p, x, y, dx, dy, size, r, g, b) => {
        ctx.fillStyle = p.mono === 'gray' ? '#fff' : shade(r, g, b, p);
        const weight = Math.pow(luma(r, g, b) / 255, p.curve / 100);
        disc(ctx, x + dx / 2, y + dy / 2, size * weight * p.size / 200);
      });
    }
  },
  {
    id: 'glyph', label: '文字',
    params: [range('grain', '文字の細かさ', 30, 12, 60),
      select('alphabet', '文字種', 'kanji', { kanji: '漢字', marks: '記号' }), mono],
    draw(frame) {
      const { ctx, w, h, p } = frame;
      const cols = Math.round(w / Math.min(w, h) * p.grain);
      const rows = Math.round(h / Math.min(w, h) * p.grain);
      const dx = w / cols;
      const dy = h / rows;
      const { pixels } = frame.cells(cols, rows);
      const letters = p.alphabet === 'kanji' ? ' ·一小木森鬱' : ' .:+*#@';
      ctx.font = `${Math.min(dx, dy) * .96}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let row = 0, i = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++, i += 4) {
          const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
          ctx.fillStyle = p.mono === 'gray' ? '#fff' : shade(r, g, b, p);
          const glyph = letters[Math.round(luma(r, g, b) * (letters.length - 1) / 255)];
          if (glyph !== ' ') ctx.fillText(glyph, (col + .5) * dx, (row + .5) * dy);
        }
      }
    }
  }
];

export const defaults = effect => Object.fromEntries(effect.params.map(p => [p.key, p.value]));
