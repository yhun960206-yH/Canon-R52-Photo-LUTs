/**
 * Real-Photo Visual Contact-Sheet Renderer & Quantitative Evaluator (v4)
 * Evaluates all 21 LUTs via bit-exact R5II 17^3 hardware simulation
 * (`simulateR52Hardware17` matching colour.c /1024 + cube.c Q20 truncation)
 * on the genuine Canon R5II Desktop\RAW\ built-in Picture Style photos:
 *   - 3K9A0176.png (Canon Faithful, C=0 S=0 T=0, outdoor portrait + foliage + blue Hanfu)
 *   - 3K9A0426.png (Canon Faithful, C=0 S=0 T=0, outdoor portrait + warm terracotta + stone)
 *   - 3K9A0078.png (Canon Landscape, C=0 S=0 T=0, sunlit portrait + lake + mountains)
 *   - 3K9A0308.png (Canon Landscape, C=0 S=0 T=0, dusk sky + colorful pinwheels)
 *
 * Strictly READ-ONLY on source RAW cache; outputs PNG boards to tools/visual_checks/.
 *
 * Usage:
 *   node tools/diagnose_real_photos.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clamp01,
  loadCube,
  evalLutTetra,
  simulateR52Hardware17,
  decodePng,
  encodePngRgb,
  srgbToLab,
  labToLch,
  hueDiffDeg,
} from './lut_lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const RAW_SET = path.join(__dirname, 'raw_cache', 'raw_set');
const OUT_DIR = path.join(__dirname, 'visual_checks');

const PHOTOS = [
  { id: '3K9A0176', label: 'Faithful Portrait+Foliage', file: '3K9A0176.png', ps: 'Faithful' },
  { id: '3K9A0426', label: 'Faithful Portrait+Stone', file: '3K9A0426.png', ps: 'Faithful' },
  { id: '3K9A0078', label: 'Landscape Sunlit+Lake', file: '3K9A0078.png', ps: 'Landscape' },
  { id: '3K9A0308', label: 'Landscape Dusk+Colors', file: '3K9A0308.png', ps: 'Landscape' },
];

const GROUPS = [
  {
    name: 'v4_board_fuji.png',
    title: 'Fuji Film Simulations (Bit-Exact R5II 17^3)',
    luts: [
      'Fuji NC - Classic Neg.cube',
      'Fuji NN - Nostalgic Neg.cube',
      'Fuji CC - Classic Chrome.cube',
      'Fuji RA - Reala Ace.cube',
      'Fuji ET - Eterna.cube',
      'Fuji CN - Superia 400 RT.cube',
    ],
  },
  {
    name: 'v4_board_ricoh.png',
    title: 'Ricoh GR Simulations (Bit-Exact R5II 17^3)',
    luts: [
      'Ricoh PF - Positive Film.cube',
      'Ricoh NF - Negative Film.cube',
      'Ricoh BB - Bleach Bypass.cube',
      'Ricoh BW - Hi-Contrast BW.cube',
    ],
  },
  {
    name: 'v4_board_kodak_agfa.png',
    title: 'Kodak & Agfa Film Stocks (Bit-Exact R5II 17^3)',
    luts: [
      'Kodak CN - Portra 160 RT.cube',
      'Kodak CN - Portra 400 RT.cube',
      'Kodak CN - Portra 800 RT.cube',
      'Kodak CN - Gold 200 RT.cube',
      'Kodak CN - Ektar 100 RT.cube',
      'Kodak K14 - Kodachrome 64 RT.cube',
      'Kodak BW - Tri-X 400 RT.cube',
      'Agfa CN - Vista 200.cube',
    ],
  },
  {
    name: 'v4_board_cine.png',
    title: 'Cinema & Night Looks (Bit-Exact R5II 17^3)',
    luts: [
      'Cine Look - Teal Orange.cube',
      'Cine Look - Black Gold.cube',
      'CineStill Cine - 800T Night.cube',
    ],
  },
];

function loadPhotoFloat(pngPath, maxW = 360) {
  const png = decodePng(pngPath);
  const scale = Math.min(1, maxW / Math.max(png.width, png.height));
  const w = Math.max(1, Math.round(png.width * scale));
  const h = Math.max(1, Math.round(png.height * scale));
  const data = new Float64Array(w * h * 3);
  const ch = png.channels;
  for (let y = 0; y < h; y++) {
    const sy = Math.min(png.height - 1, Math.floor((y + 0.5) / scale));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(png.width - 1, Math.floor((x + 0.5) / scale));
      const si = (sy * png.width + sx) * ch;
      const di = (y * w + x) * 3;
      data[di] = png.data[si] / 255;
      data[di + 1] = png.data[si + 1] / 255;
      data[di + 2] = png.data[si + 2] / 255;
    }
  }
  return { width: w, height: h, data };
}

function applyLut(img, lut) {
  const out = new Float64Array(img.data.length);
  const n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = evalLutTetra(lut, img.data[i * 3], img.data[i * 3 + 1], img.data[i * 3 + 2]);
    out[i * 3] = clamp01(r);
    out[i * 3 + 1] = clamp01(g);
    out[i * 3 + 2] = clamp01(b);
  }
  return { width: img.width, height: img.height, data: out };
}

function fitToBox(img, bw, bh) {
  const scale = Math.min(bw / img.width, bh / img.height);
  const nw = Math.round(img.width * scale);
  const nh = Math.round(img.height * scale);
  const ox = Math.floor((bw - nw) / 2);
  const oy = Math.floor((bh - nh) / 2);
  const buf = Buffer.alloc(bw * bh * 3, 20);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(img.height - 1, Math.floor((y + 0.5) / scale));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(img.width - 1, Math.floor((x + 0.5) / scale));
      const si = (sy * img.width + sx) * 3;
      const di = ((oy + y) * bw + (ox + x)) * 3;
      buf[di] = Math.round(clamp01(img.data[si]) * 255);
      buf[di + 1] = Math.round(clamp01(img.data[si + 1]) * 255);
      buf[di + 2] = Math.round(clamp01(img.data[si + 2]) * 255);
    }
  }
  return buf;
}

function measureFaithfulStats(origImgs, gradedImgs) {
  let dLSum = 0, cIn = 0, cOut = 0, skinDH = 0, skinCR = 0, skinN = 0, cnt = 0;
  let crushIn = 0, crushOut = 0, clipIn = 0, clipOut = 0;
  for (let p = 0; p < origImgs.length; p++) {
    const orig = origImgs[p], gr = gradedImgs[p];
    const n = orig.width * orig.height;
    const step = Math.max(1, Math.floor(n / 4000));
    for (let i = 0; i < n; i += step) {
      const [L0, a0, b0] = srgbToLab(orig.data[i * 3], orig.data[i * 3 + 1], orig.data[i * 3 + 2]);
      const [L1, a1, b1] = srgbToLab(gr.data[i * 3], gr.data[i * 3 + 1], gr.data[i * 3 + 2]);
      const [, C0, h0] = labToLch(L0, a0, b0);
      const [, C1, h1] = labToLch(L1, a1, b1);
      cnt++;
      dLSum += L1 - L0;
      cIn += C0; cOut += C1;
      if (L0 < 4) crushIn++;
      if (L1 < 4) crushOut++;
      if (L0 > 97) clipIn++;
      if (L1 > 97) clipOut++;
      if (h0 >= 25 && h0 <= 72 && C0 >= 10 && C0 <= 42 && L0 >= 35 && L0 <= 86) {
        if (C1 > 1.0) {
          skinDH += hueDiffDeg(h0, h1);
          skinCR += C1 / C0;
          skinN++;
        }
      }
    }
  }
  return {
    dL: +(dLSum / cnt).toFixed(2),
    cRatio: +(cOut / Math.max(1e-6, cIn)).toFixed(3),
    skinDH: skinN ? +(skinDH / skinN).toFixed(1) : null,
    skinCR: skinN ? +(skinCR / skinN).toFixed(3) : null,
    crushDeltaPct: +(((crushOut - crushIn) / cnt) * 100).toFixed(2),
    clipDeltaPct: +(((clipOut - clipIn) / cnt) * 100).toFixed(2),
  };
}

// Render a contact board: Row 0 = Originals (4 photos), Rows 1..K = each LUT applied via R5II 17^3
function renderGroupBoard(group, loadedPhotos) {
  const tileW = 280, tileH = 210, gap = 6;
  const cols = loadedPhotos.length;
  const rows = 1 + group.luts.length;
  const W = cols * tileW + (cols + 1) * gap;
  const H = rows * tileH + (rows + 1) * gap;
  const canvas = Buffer.alloc(W * H * 3, 18);

  const blit = (tileBuf, row, col) => {
    const ox = gap + col * (tileW + gap);
    const oy = gap + row * (tileH + gap);
    for (let y = 0; y < tileH; y++) {
      tileBuf.copy(canvas, ((oy + y) * W + ox) * 3, y * tileW * 3, (y + 1) * tileW * 3);
    }
  };

  for (let c = 0; c < cols; c++) {
    blit(fitToBox(loadedPhotos[c].img, tileW, tileH), 0, c);
  }

  const stats = [];
  for (let r = 0; r < group.luts.length; r++) {
    const fname = group.luts[r];
    const lut33 = loadCube(path.join(REPO, 'luts', fname));
    const hw17 = simulateR52Hardware17(lut33);
    const gradedAll = [];
    for (let c = 0; c < cols; c++) {
      const gr = applyLut(loadedPhotos[c].img, hw17);
      gradedAll.push(gr);
      blit(fitToBox(gr, tileW, tileH), 1 + r, c);
    }
    // Compute quantitative stats strictly on the two genuine Canon Faithful scenes (cols 0 & 1)
    const st = measureFaithfulStats([loadedPhotos[0].img, loadedPhotos[1].img], [gradedAll[0], gradedAll[1]]);
    stats.push({ file: fname, ...st });
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, group.name);
  encodePngRgb(outPath, W, H, canvas);
  return { outPath, stats };
}

const loadedPhotos = PHOTOS.map((p) => {
  const fp = path.join(RAW_SET, p.file);
  if (!fs.existsSync(fp)) {
    throw new Error(`Missing cached photo ${fp}. Run: node tools/inspect_desktop_raw.mjs`);
  }
  return { ...p, img: loadPhotoFloat(fp, 380) };
});

// Clean old stale comparison boards from prior v3 run
if (fs.existsSync(OUT_DIR)) {
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (f.startsWith('real_compare_') && f.endsWith('.png')) {
      fs.unlinkSync(path.join(OUT_DIR, f));
    }
  }
}

console.log('Rendering v4 real-photo contact boards on genuine Desktop\\RAW\\ Faithful/Landscape scenes...\n');
console.log('LUT Name                          dL    CRat  SkinDH  SkinCR  Crush%  Clip%');
console.log('-'.repeat(78));
const allStats = [];
for (const group of GROUPS) {
  const { outPath, stats } = renderGroupBoard(group, loadedPhotos);
  for (const s of stats) {
    allStats.push(s);
    const sdh = s.skinDH === null ? '   N/A' : `${s.skinDH >= 0 ? '+' : ''}${s.skinDH.toFixed(1)}°`.padStart(6);
    const scr = s.skinCR === null ? '   N/A' : s.skinCR.toFixed(3).padStart(6);
    console.log(
      `${s.file.replace('.cube', '').padEnd(31)} ${(s.dL >= 0 ? '+' : '') + s.dL.toFixed(2).padStart(5)} ${s.cRatio.toFixed(3).padStart(6)} ${sdh} ${scr} ${(s.crushDeltaPct >= 0 ? '+' : '') + s.crushDeltaPct.toFixed(2).padStart(6)} ${(s.clipDeltaPct >= 0 ? '+' : '') + s.clipDeltaPct.toFixed(2).padStart(6)}`
    );
  }
  console.log(`  -> Saved ${path.relative(REPO, outPath)}`);
}
fs.writeFileSync(path.join(RAW_SET, 'v4_faithful_stats.json'), JSON.stringify(allStats, null, 2));
console.log('\nDone! Saved Faithful-scene stats to tools/raw_cache/raw_set/v4_faithful_stats.json');
