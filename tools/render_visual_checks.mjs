/**
 * Visual Verification & Blind-Test Contact Sheet Renderer (Zero-Dependency PNG).
 *
 * Renders high-precision photographic stress-test scenes comparing:
 *   Left:  Neutral sRGB Input
 *   Mid:   Before (v1 LUT) via exact R5II 17^3 hardware pipeline
 *   Right: After  (v2 LUT) via exact R5II 17^3 hardware pipeline
 *
 * Stress-test scene includes:
 *  - Continuous blue-sky-to-horizon cloud gradient (banding & sky hue test)
 *  - 4 lit 3D skin-tone spheres (Fair / East Asian / Tan / Deep, shadow-to-highlight roll-off)
 *  - Foliage, vending-machine red, and tungsten streetlight over dark asphalt
 *  - ColorChecker 24 patches
 *  - Continuous grayscale gradient + 16-step wedge (monotonicity, tint, toe/shoulder)
 *
 * Usage:
 *   node tools/render_visual_checks.mjs --before luts --after tools/out_v2 --out tools/visual_checks
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clamp01,
  loadCube,
  evalLutTetra,
  simulateR52Hardware17,
  encodePngRgb,
  COLORCHECKER_24,
} from './lut_lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');

function makeStressScene(W = 360, H = 260) {
  const img = new Float64Array(W * H * 3);
  const setPx = (x, y, r, g, b) => {
    const i = (y * W + x) * 3;
    img[i] = clamp01(r); img[i + 1] = clamp01(g); img[i + 2] = clamp01(b);
  };

  // 1. Background: Top 48% smooth sky-to-horizon gradient with sunlit cumulus cloud glow
  //    Bottom 52%: dark warm-cool studio/street backdrop with foliage & tungsten light
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1), v = y / (H - 1);
      if (v < 0.44) {
        const t = v / 0.44;
        // Deep zenith sky -> pale horizon sky
        let r = 0.14 + 0.62 * Math.pow(t, 1.35);
        let g = 0.36 + 0.49 * Math.pow(t, 1.15);
        let b = 0.72 + 0.23 * Math.pow(t, 0.9);
        // Soft sunlit white cloud puff (tests highlight roll-off & white cast!)
        const d1 = Math.hypot((u - 0.72) * 2.2, (v - 0.22) * 5.0);
        const d2 = Math.hypot((u - 0.80) * 2.8, (v - 0.25) * 6.0);
        const cloud = Math.max(0, 1 - d1) * 0.85 + Math.max(0, 1 - d2) * 0.65;
        const c = Math.min(1, cloud * cloud);
        r = r * (1 - c) + 0.99 * c;
        g = g * (1 - c) + 0.99 * c;
        b = b * (1 - c) + 0.98 * c;
        setPx(x, y, r, g, b);
      } else {
        // Dark asphalt / urban studio shadow gradient (tests shadow toe & tint!)
        const t = (v - 0.44) / 0.56;
        let r = 0.08 + 0.08 * (1 - t);
        let g = 0.09 + 0.08 * (1 - t);
        let b = 0.11 + 0.09 * (1 - t);
        // Tungsten streetlight radial glow on right
        const dt = Math.hypot((u - 0.86) * 2.6, (v - 0.58) * 3.0);
        const glow = Math.exp(-dt * dt * 4.5);
        r += glow * 0.92;
        g += glow * 0.66;
        b += glow * 0.26;
        // Foliage patch on bottom-left
        const df = Math.hypot((u - 0.14) * 3.2, (v - 0.56) * 4.2);
        const fol = Math.exp(-df * df * 3.5);
        r = r * (1 - fol) + 0.24 * fol;
        g = g * (1 - fol) + 0.50 * fol;
        b = b * (1 - fol) + 0.20 * fol;
        // Vivid red accent orb (vending machine red)
        const dr = Math.hypot((u - 0.28) * 5.5, (v - 0.56) * 5.5);
        if (dr < 0.35) {
          const shade = 0.45 + 0.55 * Math.sqrt(Math.max(0, 1 - (dr / 0.35) ** 2));
          r = 0.85 * shade; g = 0.15 * shade; b = 0.13 * shade;
        }
        setPx(x, y, r, g, b);
      }
    }
  }

  // 2. Four Lit 3D Skin Spheres (Fair, East Asian, Tan, Deep) across middle row
  const skins = [
    [0.92, 0.76, 0.68], // Fair
    [0.86, 0.68, 0.55], // East Asian
    [0.74, 0.52, 0.39], // Tan
    [0.48, 0.31, 0.23], // Deep
  ];
  const rad = 28;
  const cy = Math.round(H * 0.36);
  for (let s = 0; s < skins.length; s++) {
    const cx = Math.round(W * (0.16 + s * 0.22));
    const [sr, sg, sb] = skins[s];
    for (let y = cy - rad; y <= cy + rad; y++) {
      for (let x = cx - rad; x <= cx + rad; x++) {
        const dx = (x - cx) / rad, dy = (y - cy) / rad;
        const r2 = dx * dx + dy * dy;
        if (r2 > 1) continue;
        const nz = Math.sqrt(1 - r2);
        // Key light from top-left (-0.45, -0.5, 0.74)
        const ndl = Math.max(0, -0.45 * dx - 0.50 * dy + 0.74 * nz);
        const diff = 0.14 + 0.92 * ndl;
        const spec = Math.pow(Math.max(0, -0.30 * dx - 0.35 * dy + 0.88 * nz), 18) * 0.28;
        setPx(x, y, sr * diff + spec, sg * diff + spec, sb * diff + spec);
      }
    }
  }

  // 3. ColorChecker 24 Strip (6x4 grid in lower-middle)
  const ccX0 = 18, ccY0 = Math.round(H * 0.64), pw = 24, ph = 15, gap = 2;
  for (let idx = 0; idx < 24; idx++) {
    const row = Math.floor(idx / 6), col = idx % 6;
    const [, cr, cg, cb] = COLORCHECKER_24[idx];
    const x0 = ccX0 + col * (pw + gap);
    const y0 = ccY0 + row * (ph + gap);
    for (let y = y0; y < y0 + ph; y++) {
      for (let x = x0; x < x0 + pw; x++) {
        setPx(x, y, cr, cg, cb);
      }
    }
  }

  // 4. High-chroma Hue Sweep (tests fold-overs & 17^3 banding!) on lower-right
  const hX0 = 184, hY0 = ccY0, hW = 158, hH = 44;
  for (let y = 0; y < hH; y++) {
    for (let x = 0; x < hW; x++) {
      const hue = (x / (hW - 1)) * 6;
      const val = 0.25 + 0.72 * (1 - y / (hH - 1));
      const c = val * 0.90;
      const X = c * (1 - Math.abs((hue % 2) - 1));
      const m = val - c;
      let rr = 0, gg = 0, bb = 0;
      if (hue < 1) [rr, gg, bb] = [c, X, 0];
      else if (hue < 2) [rr, gg, bb] = [X, c, 0];
      else if (hue < 3) [rr, gg, bb] = [0, c, X];
      else if (hue < 4) [rr, gg, bb] = [0, X, c];
      else if (hue < 5) [rr, gg, bb] = [X, 0, c];
      else [rr, gg, bb] = [c, 0, X];
      setPx(hX0 + x, hY0 + y, rr + m, gg + m, bb + m);
    }
  }

  // 5. Continuous Grayscale Ramp + 16-step wedge along the bottom
  const gY0 = H - 24;
  for (let y = gY0; y < H - 4; y++) {
    for (let x = 18; x < W - 18; x++) {
      const t = (x - 18) / (W - 36);
      const val = y < gY0 + 10 ? t : Math.floor(t * 16) / 15;
      setPx(x, y, val, val, val);
    }
  }

  return { width: W, height: H, data: img };
}

function applyLutToScene(scene, lut) {
  const { width, height, data } = scene;
  const out = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = evalLutTetra(lut, data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
    out[i * 3] = Math.round(clamp01(r) * 255);
    out[i * 3 + 1] = Math.round(clamp01(g) * 255);
    out[i * 3 + 2] = Math.round(clamp01(b) * 255);
  }
  return out;
}

function sceneToRgb8(scene) {
  const out = Buffer.alloc(scene.width * scene.height * 3);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(clamp01(scene.data[i]) * 255);
  return out;
}

function renderSheet(fileList, beforeDir, afterDir, outPath) {
  const scene = makeStressScene(340, 240);
  const sw = scene.width, sh = scene.height;
  const pad = 8;
  const cols = 3; // Input | Before (v1 on R5II 17^3) | After (v2 on R5II 17^3)
  const rows = fileList.length;
  const W = cols * sw + (cols + 1) * pad;
  const H = rows * sh + (rows + 1) * pad;
  const canvas = Buffer.alloc(W * H * 3, 24); // dark neutral surround (L*~10)
  const inputBuf = sceneToRgb8(scene);

  const blit = (buf, gx, gy) => {
    const x0 = pad + gx * (sw + pad);
    const y0 = pad + gy * (sh + pad);
    for (let y = 0; y < sh; y++) {
      buf.copy(canvas, ((y0 + y) * W + x0) * 3, y * sw * 3, (y + 1) * sw * 3);
    }
  };

const LEGACY_BEFORE = {
  'Fuji NC - Classic Neg.cube': 'NC Fuji Classic Neg.cube',
  'Fuji NN - Nostalgic Neg.cube': 'NN Fuji Nostalgic Neg.cube',
  'Fuji CC - Classic Chrome.cube': 'CC Fuji Classic Chrome.cube',
  'Fuji RA - Reala Ace.cube': 'RA Fuji Reala Ace.cube',
  'Fuji ET - Eterna.cube': 'Fuji Eterna.cube',
  'Fuji CN - Superia 400 RT.cube': 'Fuji Superia 400.cube',
  'Ricoh PF - Positive Film.cube': 'Ricoh Positive Film.cube',
  'Ricoh NF - Negative Film.cube': 'Ricoh Negative Film.cube',
  'Ricoh BB - Bleach Bypass.cube': 'Ricoh Bleach Bypass.cube',
  'Ricoh BW - Hi-Contrast BW.cube': 'Ricoh Hi-Contrast BW.cube',
  'Kodak CN - Portra 160 RT.cube': 'Kodak Portra 160.cube',
  'Kodak CN - Portra 400 RT.cube': 'Kodak Portra 400.cube',
  'Kodak CN - Portra 800 RT.cube': 'Kodak Portra 800.cube',
  'Kodak CN - Gold 200 RT.cube': 'Kodak Gold 200.cube',
  'Kodak CN - Ektar 100 RT.cube': 'Kodak Ektar 100.cube',
  'Kodak K14 - Kodachrome 64 RT.cube': 'Kodak Kodachrome 64.cube',
  'Kodak BW - Tri-X 400 RT.cube': 'Kodak Tri-X 400 BW.cube',
  'Agfa CN - Vista 200.cube': 'Agfa Vista 200.cube',
  'Cine Look - Teal Orange.cube': 'Cine Teal Orange.cube',
  'Cine Look - Black Gold.cube': 'Cine Black Gold.cube',
  'CineStill Cine - 800T Night.cube': 'CineStill 800T Night.cube',
};

  for (let r = 0; r < rows; r++) {
    const fname = fileList[r];
    const beforePath = fs.existsSync(path.join(beforeDir, fname))
      ? path.join(beforeDir, fname)
      : path.join(beforeDir, LEGACY_BEFORE[fname] || fname);
    const lutBefore = simulateR52Hardware17(loadCube(beforePath));
    const lutAfter = simulateR52Hardware17(loadCube(path.join(afterDir, fname)));
    blit(inputBuf, 0, r);
    blit(applyLutToScene(scene, lutBefore), 1, r);
    blit(applyLutToScene(scene, lutAfter), 2, r);
  }
  encodePngRgb(outPath, W, H, canvas);
  console.log('Rendered visual board:', outPath, `(${W}x${H}, rows: ${fileList.join(', ')})`);
}

const getArg = (flag, def) => {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : def;
};

const beforeDir = getArg('--before', path.join(REPO, 'luts'));
const afterDir = getArg('--after', path.join(__dirname, 'out_v2'));
const outDir = getArg('--out', path.join(__dirname, 'visual_checks'));
fs.mkdirSync(outDir, { recursive: true });

// 4 themed contact sheets covering all 21 LUTs (Input | Before v1 R5II-17 | After v2 R5II-17)
renderSheet(
  [
    'Fuji NC - Classic Neg.cube',
    'Fuji CC - Classic Chrome.cube',
    'Fuji NN - Nostalgic Neg.cube',
    'Fuji RA - Reala Ace.cube',
    'Fuji ET - Eterna.cube',
    'Fuji CN - Superia 400 RT.cube',
  ],
  beforeDir, afterDir, path.join(outDir, '01_fuji_compare.png')
);

renderSheet(
  [
    'Kodak CN - Gold 200 RT.cube',
    'Kodak K14 - Kodachrome 64 RT.cube',
    'Kodak CN - Portra 160 RT.cube',
    'Kodak CN - Portra 400 RT.cube',
    'Kodak CN - Portra 800 RT.cube',
    'Kodak CN - Ektar 100 RT.cube',
  ],
  beforeDir, afterDir, path.join(outDir, '02_kodak_compare.png')
);

renderSheet(
  [
    'Ricoh PF - Positive Film.cube',
    'Ricoh NF - Negative Film.cube',
    'Ricoh BB - Bleach Bypass.cube',
    'Ricoh BW - Hi-Contrast BW.cube',
    'Kodak BW - Tri-X 400 RT.cube',
  ],
  beforeDir, afterDir, path.join(outDir, '03_ricoh_bw_compare.png')
);

renderSheet(
  [
    'Agfa CN - Vista 200.cube',
    'Cine Look - Teal Orange.cube',
    'Cine Look - Black Gold.cube',
    'CineStill Cine - 800T Night.cube',
  ],
  beforeDir, afterDir, path.join(outDir, '04_agfa_cine_compare.png')
);
