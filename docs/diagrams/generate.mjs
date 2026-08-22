// Generates the hand-drawn architecture diagram for the Face Guardian README.
// Shapes: rough.js (the sketchy renderer Excalidraw uses). Text: Patrick Hand
// (OFL), converted to SVG paths so the image needs no fonts installed anywhere.
//
// To regenerate:
//   npm install roughjs opentype.js@1.3.4   # 1.3.4: newer versions miscompute
//                                           # some glyph paths for this font
//   curl -sLO https://github.com/google/fonts/raw/main/ofl/patrickhand/PatrickHand-Regular.ttf
//   node generate.mjs
// Output: architecture-light.svg / architecture-dark.svg
import fs from 'node:fs';
import rough from 'roughjs/bundled/rough.esm.js';
import opentype from 'opentype.js';

const fontBuf = fs.readFileSync('./PatrickHand-Regular.ttf');
const font = opentype.parse(fontBuf.buffer.slice(fontBuf.byteOffset, fontBuf.byteOffset + fontBuf.byteLength));

const W = 1180, H = 790;

const THEMES = {
  light: { ink: '#1f2328', faint: '#59636e', accent: '#c4432b', hatch: '#c9d1d9' },
  dark:  { ink: '#e6edf3', faint: '#9198a1', accent: '#ff8a6a', hatch: '#3d444d' },
};

function build(theme) {
  const T = THEMES[theme];
  const gen = rough.generator();
  const parts = [];

  const S = { stroke: T.ink, strokeWidth: 2, roughness: 1.6, bowing: 1.2, seed: 7, fill: 'none' };

  function emit(drawable) {
    for (const p of gen.toPaths(drawable)) {
      const attrs = [`d="${p.d}"`, `stroke="${p.stroke}"`, `stroke-width="${p.strokeWidth}"`, `fill="${p.fill ?? 'none'}"`];
      if (p.strokeDashArray) attrs.push(`stroke-dasharray="${p.strokeDashArray}"`);
      parts.push(`<path ${attrs.join(' ')} stroke-linecap="round"/>`);
    }
  }

  function text(str, cx, y, size, color, anchor = 'middle') {
    const w = font.getAdvanceWidth(str, size);
    const x = anchor === 'middle' ? cx - w / 2 : cx;
    const d = font.getPath(str, x, y, size).toPathData(2);
    parts.push(`<path d="${d}" fill="${color}"/>`);
    return w;
  }

  function box(x, y, w, h, opts = {}) {
    emit(gen.rectangle(x, y, w, h, { ...S, ...opts }));
  }

  // wobbly line with a midpoint drift so long connectors look drawn, not ruled
  function line(x1, y1, x2, y2, opts = {}) {
    emit(gen.line(x1, y1, x2, y2, { ...S, strokeWidth: 1.8, ...opts }));
  }

  function arrow(x1, y1, x2, y2, opts = {}) {
    line(x1, y1, x2, y2, opts);
    const ang = Math.atan2(y2 - y1, x2 - x1), L = 14;
    for (const off of [Math.PI * 5 / 6, -Math.PI * 5 / 6]) {
      line(x2, y2, x2 + L * Math.cos(ang + off), y2 + L * Math.sin(ang + off), opts);
    }
  }

  // ── top row: clients ──────────────────────────────────────────────
  const clients = [
    { cx: 240, l1: 'old phone', l2: 'kiosk page' },
    { cx: 590, l1: 'old tablet', l2: 'kiosk page' },
    { cx: 940, l1: 'admin laptop', l2: 'dashboard' },
  ];
  for (const c of clients) {
    box(c.cx - 125, 40, 250, 92, { fill: T.hatch, fillStyle: 'hachure', hachureGap: 9, fillWeight: 0.6 });
    text(c.l1, c.cx, 82, 26, T.ink);
    text(c.l2, c.cx, 114, 20, T.faint);
  }

  // ── connectors down to the server ─────────────────────────────────
  arrow(240, 132, 480, 258);
  arrow(590, 132, 590, 250);
  arrow(940, 132, 700, 258);

  text('pixels only', 340, 190, 20, T.ink);
  text('never identity!', 340, 218, 19, T.accent);
  // hand underline for the annotation
  emit(gen.line(283, 226, 398, 228, { ...S, stroke: T.accent, strokeWidth: 1.6, roughness: 2.2 }));
  text('authenticated admin API', 880, 200, 20, T.ink);
  text('office wifi · HTTPS (local CA)', 590, 200, 17, T.faint);

  // ── server box ────────────────────────────────────────────────────
  box(390, 258, 400, 108, { strokeWidth: 2.6 });
  text('faceguardian server', 590, 305, 30, T.ink);
  text('one Node process, self-hosted', 590, 340, 19, T.faint);

  arrow(590, 366, 590, 438);

  // ── the trust boundary ────────────────────────────────────────────
  box(90, 438, 1000, 312, { strokeLineDash: [10, 7], roughness: 1.8 });
  text('everything sensitive stays here', 590, 474, 21, T.faint);

  const mods = [
    { cx: 260, l1: 'recognition', l2: 'all matching happens here' },
    { cx: 590, l1: 'liveness', l2: 'server-chosen challenges' },
    { cx: 920, l1: 'attendance', l2: 'IN / OUT state machine' },
  ];
  for (const m of mods) {
    box(m.cx - 140, 498, 280, 88, { fill: T.hatch, fillStyle: 'hachure', hachureGap: 11, fillWeight: 0.5 });
    text(m.l1, m.cx, 538, 24, T.ink);
    text(m.l2, m.cx, 568, 17, T.faint);
  }

  // ── database cylinder ─────────────────────────────────────────────
  const dcx = 590, rx = 135, topY = 640, botY = 716;
  emit(gen.ellipse(dcx, topY, rx * 2, 34, S));
  line(dcx - rx, topY, dcx - rx, botY);
  line(dcx + rx, topY, dcx + rx, botY);
  emit(gen.arc(dcx, botY, rx * 2, 36, 0, Math.PI, false, S));
  text('SQLite', dcx, 682, 22, T.ink);
  text('face templates encrypted at rest', dcx, 708, 16, T.faint);

  arrow(300, 586, 480, 630);
  arrow(590, 586, 590, 618);
  arrow(880, 586, 700, 630);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n${parts.join('\n')}\n</svg>\n`;
}

for (const theme of ['light', 'dark']) {
  fs.writeFileSync(`architecture-${theme}.svg`, build(theme));
  console.log(`architecture-${theme}.svg written`);
}
