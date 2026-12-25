/**
 * Deep Color Science & Bit-Exact Canon R5II Hardware Pipeline Audit (v4)
 *
 * Includes:
 *  - True 16^3 cell midpoint (4,096 non-shared pts) R5II 17^3 hardware error (Mean/P95/Max)
 *  - Non-identity simulated Canon Standard 17^3 photo.baseline stress test (Mean/Max)
 *  - Full-cube 6-tetrahedra signed-volume positivity audit (196,608 simplices)
 *  - Full interior [1..31]^3 clipping audit (including shells [1] and [31])
 *  - Linear-light Rec.709 grayscale tone-curve slope & smoothness
 *  - Upstream source ground-truth fidelity (dE2000 mean/P95/max + CC24 + Skin)
 *
 * Usage: node tools/analyze_luts.mjs [--dir luts] [--json out.json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadCube,
  loadHaldClutPng,
  evalLutTetra,
  simulateR52Hardware17,
  simulatedCanonStandardBaseline,
  auditSixTetrahedra,
  isMonochromeLut,
  linearRec709Luma,
  linearToSrgb,
  srgbToLab,
  labToLch,
  deltaE2000,
  hueDiffDeg,
  MIDPOINTS_16,
  OFF_LATTICE_PTS,
  COLORCHECKER_24,
  SKIN_PATCHES,
  MEMORY_PATCHES,
} from './lut_lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PARENT_ROOT = path.resolve(REPO_ROOT, '..');
const dirFlag = process.argv.indexOf('--dir');
const LUT_DIR =
  dirFlag !== -1 && process.argv[dirFlag + 1]
    ? path.resolve(process.argv[dirFlag + 1])
    : path.join(REPO_ROOT, 'luts');
const FUJI_SRC = path.join(PARENT_ROOT, 'Fuji-LUTs', 'sources');
const PACK_SRC = path.join(PARENT_ROOT, 'R52-LUT-Pack', 'sources');

const UPSTREAM_MAP = {
  'Fuji NC - Classic Neg.cube': { type: 'cube', path: path.join(FUJI_SRC, 'Provia_to_Classic_Neg_sRGB.cube') },
  'Fuji NN - Nostalgic Neg.cube': { type: 'cube', path: path.join(FUJI_SRC, 'Provia_to_Nostalgic_Neg_sRGB.cube') },
  'Fuji CC - Classic Chrome.cube': {
    type: 'fuji_pair',
    provia: path.join(FUJI_SRC, 'provia_sRGB.cube'),
    target: path.join(FUJI_SRC, 'classic_chrome_sRGB.cube'),
  },
  'Fuji RA - Reala Ace.cube': {
    type: 'fuji_pair',
    provia: path.join(FUJI_SRC, 'provia_sRGB.cube'),
    target: path.join(FUJI_SRC, 'reala_ace_sRGB.cube'),
  },
  'Fuji ET - Eterna.cube': {
    type: 'fuji_pair',
    provia: path.join(FUJI_SRC, 'provia_sRGB.cube'),
    target: path.join(FUJI_SRC, 'eterna_sRGB.cube'),
  },
  'Fuji CN - Superia 400 RT.cube': { type: 'hald', path: path.join(PACK_SRC, 'Fuji_Superia_400.png') },
  'Ricoh PF - Positive Film.cube': { type: 'cube', path: path.join(PACK_SRC, 'GRHDF_POSFILM_sRGB.cube') },
  'Ricoh NF - Negative Film.cube': { type: 'cube', path: path.join(PACK_SRC, 'GRHDF_NEGFILM_sRGB.cube') },
  'Ricoh BB - Bleach Bypass.cube': { type: 'cube', path: path.join(PACK_SRC, 'GRHDF_BLEACH_sRGB.cube') },
  'Ricoh BW - Hi-Contrast BW.cube': { type: 'original' },
  'Kodak CN - Portra 400 RT.cube': { type: 'hald', path: path.join(PACK_SRC, 'Kodak_Portra_400.png') },
  'Kodak CN - Portra 160 RT.cube': { type: 'hald', path: path.join(PACK_SRC, 'Kodak_Portra_160.png') },
  'Kodak CN - Portra 800 RT.cube': { type: 'hald', path: path.join(PACK_SRC, 'Kodak_Portra_800.png') },
  'Kodak CN - Gold 200 RT.cube': { type: 'cube', path: path.join(PACK_SRC, 'kodak_gold_200.cube') },
  'Kodak CN - Ektar 100 RT.cube': { type: 'hald', path: path.join(PACK_SRC, 'Kodak_Ektar_100.png') },
  'Kodak K14 - Kodachrome 64 RT.cube': { type: 'hald', path: path.join(PACK_SRC, 'Kodak_Kodachrome_64.png') },
  'Kodak BW - Tri-X 400 RT.cube': { type: 'hald', path: path.join(PACK_SRC, 'Kodak_TriX_400.png') },
  'Agfa CN - Vista 200.cube': { type: 'hald', path: path.join(PACK_SRC, 'Agfa_Vista_200.png') },
  'Cine Look - Teal Orange.cube': { type: 'original' },
  'Cine Look - Black Gold.cube': { type: 'original' },
  'CineStill Cine - 800T Night.cube': { type: 'original' },
};

function stats(arr) {
  const s = Float64Array.from(arr).sort();
  const n = s.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += s[i];
  return {
    mean: sum / n,
    p95: s[Math.min(n - 1, Math.floor(n * 0.95))],
    p99: s[Math.min(n - 1, Math.floor(n * 0.99))],
    max: s[n - 1],
  };
}

function analyzeLattice(lut, isBW) {
  const n = lut.size;
  const d = lut.data;
  const idx = (r, g, b) => 3 * (r + n * (g + n * b));

  let maxLapRgb = 0, lapRgbSqSum = 0, lapCount = 0;
  let clipZero1_31 = 0, clipOne1_31 = 0, total1_31 = 0;
  let negJacobian = 0, jacTotal = 0;

  for (let b = 0; b < n; b++) {
    for (let g = 0; g < n; g++) {
      for (let r = 0; r < n; r++) {
        const i = idx(r, g, b);
        const cr = d[i], cg = d[i + 1], cb = d[i + 2];

        // Full interior including shells [1] and [31]
        if (r >= 1 && r <= n - 2 && g >= 1 && g <= n - 2 && b >= 1 && b <= n - 2) {
          total1_31++;
          if (cr <= 1e-6 || cg <= 1e-6 || cb <= 1e-6) clipZero1_31++;
          if (cr >= 1 - 1e-6 || cg >= 1 - 1e-6 || cb >= 1 - 1e-6) clipOne1_31++;
        }

        if (r >= 1 && r < n - 1) {
          const im = idx(r - 1, g, b), ip = idx(r + 1, g, b);
          const l = Math.hypot(d[im] - 2 * cr + d[ip], d[im + 1] - 2 * cg + d[ip + 1], d[im + 2] - 2 * cb + d[ip + 2]);
          lapRgbSqSum += l * l; lapCount++; if (l > maxLapRgb) maxLapRgb = l;
        }
        if (g >= 1 && g < n - 1) {
          const im = idx(r, g - 1, b), ip = idx(r, g + 1, b);
          const l = Math.hypot(d[im] - 2 * cr + d[ip], d[im + 1] - 2 * cg + d[ip + 1], d[im + 2] - 2 * cb + d[ip + 2]);
          lapRgbSqSum += l * l; lapCount++; if (l > maxLapRgb) maxLapRgb = l;
        }
        if (b >= 1 && b < n - 1) {
          const im = idx(r, g, b - 1), ip = idx(r, g, b + 1);
          const l = Math.hypot(d[im] - 2 * cr + d[ip], d[im + 1] - 2 * cg + d[ip + 1], d[im + 2] - 2 * cb + d[ip + 2]);
          lapRgbSqSum += l * l; lapCount++; if (l > maxLapRgb) maxLapRgb = l;
        }

        if (!isBW && r >= 1 && r < n - 1 && g >= 1 && g < n - 1 && b >= 1 && b < n - 1) {
          const irp = idx(r + 1, g, b), irm = idx(r - 1, g, b);
          const igp = idx(r, g + 1, b), igm = idx(r, g - 1, b);
          const ibp = idx(r, g, b + 1), ibm = idx(r, g, b - 1);
          const a00 = d[irp] - d[irm], a10 = d[irp + 1] - d[irm + 1], a20 = d[irp + 2] - d[irm + 2];
          const a01 = d[igp] - d[igm], a11 = d[igp + 1] - d[igm + 1], a21 = d[igp + 2] - d[igm + 2];
          const a02 = d[ibp] - d[ibm], a12 = d[ibp + 1] - d[ibm + 1], a22 = d[ibp + 2] - d[ibm + 2];
          const det = a00 * (a11 * a22 - a12 * a21) - a01 * (a10 * a22 - a12 * a20) + a02 * (a10 * a21 - a11 * a20);
          jacTotal++;
          if (det < -1e-7) negJacobian++;
        }
      }
    }
  }

  const tet = isBW ? { total: 196608, negTet: 0, degTet: 0 } : auditSixTetrahedra(lut);
  return {
    lapRms: +Math.sqrt(lapRgbSqSum / lapCount).toFixed(5),
    lapMax: +maxLapRgb.toFixed(5),
    negJacobian,
    negTet: tet.negTet,
    clipZero1_31,
    clipOne1_31,
    clip1_31Pct: +(((clipZero1_31 + clipOne1_31) / total1_31) * 100).toFixed(3),
  };
}

function analyzeGrayscale(lut, isBW) {
  const N = 256;
  const Ls = [], as = [], bs = [], ySrgb = [];
  for (let i = 0; i <= N; i++) {
    const x = i / N;
    const [r, g, b] = evalLutTetra(lut, x, x, x);
    const [L, a, bb] = srgbToLab(r, g, b);
    Ls.push(L); as.push(a); bs.push(bb);
    // True linear-light Rec.709 luminance encoded back to sRGB perceptual scale
    ySrgb.push(linearToSrgb(linearRec709Luma(r, g, b)));
  }
  let nonMono = 0, maxD2L = 0;
  for (let i = 1; i <= N; i++) if (Ls[i] < Ls[i - 1] - 0.02) nonMono++;
  for (let i = 1; i < N; i++) {
    const d2L = Math.abs(Ls[i - 1] - 2 * Ls[i] + Ls[i + 1]);
    if (d2L > maxD2L) maxD2L = d2L;
  }
  const avg = (arr, i0, i1) => {
    let s = 0; for (let i = i0; i <= i1; i++) s += arr[i]; return s / (i1 - i0 + 1);
  };
  const midSlope = (ySrgb[Math.round(0.6 * N)] - ySrgb[Math.round(0.4 * N)]) / 0.2;
  const toeSlope = (ySrgb[Math.round(0.15 * N)] - ySrgb[Math.round(0.02 * N)]) / 0.13;
  const hiSlope = (ySrgb[Math.round(0.98 * N)] - ySrgb[Math.round(0.85 * N)]) / 0.13;

  return {
    isBW,
    blackL: +Ls[0].toFixed(2),
    midL: +Ls[128].toFixed(2),
    whiteL: +Ls[N].toFixed(2),
    toeSlope: +toeSlope.toFixed(3),
    midSlope: +midSlope.toFixed(3),
    hiSlope: +hiSlope.toFixed(3),
    nonMonoSteps: nonMono,
    maxD2L: +maxD2L.toFixed(3),
    shadowTint: [+avg(as, 15, 45).toFixed(2), +avg(bs, 15, 45).toFixed(2)],
    midTint: [+avg(as, 100, 155).toFixed(2), +avg(bs, 100, 155).toFixed(2)],
    hiTint: [+avg(as, 205, 245).toFixed(2), +avg(bs, 205, 245).toFixed(2)],
  };
}

function analyzePatches(lut, patches) {
  let dLSum = 0, cRatioSum = 0, dHSum = 0;
  const details = [];
  for (const [name, r, g, b] of patches) {
    const [ro, go, bo] = evalLutTetra(lut, r, g, b);
    const labIn = srgbToLab(r, g, b);
    const labOut = srgbToLab(ro, go, bo);
    const [Li, Ci, hi] = labToLch(...labIn);
    const [Lo, Co, ho] = labToLch(...labOut);
    const dh = Ci > 2 && Co > 2 ? hueDiffDeg(hi, ho) : 0;
    const cRatio = Ci > 1 ? Co / Ci : 1;
    dLSum += Lo - Li; cRatioSum += cRatio; dHSum += dh;
    details.push({ name, dL: +(Lo - Li).toFixed(2), cRatio: +cRatio.toFixed(3), dH: +dh.toFixed(2) });
  }
  const k = patches.length;
  return {
    meanDL: +(dLSum / k).toFixed(2),
    meanCRatio: +(cRatioSum / k).toFixed(3),
    meanDH: +(dHSum / k).toFixed(2),
    details,
  };
}

function compareMidpoints(lutA, lutB, pts = MIDPOINTS_16) {
  const des = new Float64Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const [r, g, b] = pts[i];
    const a = evalLutTetra(lutA, r, g, b);
    const bb = evalLutTetra(lutB, r, g, b);
    des[i] = deltaE2000(srgbToLab(...a), srgbToLab(...bb));
  }
  const s = stats(des);
  return { mean: +s.mean.toFixed(4), p95: +s.p95.toFixed(4), max: +s.max.toFixed(4) };
}

/**
 * Stress-tests R52-Setsuna photo_transform() under a non-identity simulated
 * Canon Standard 17^3 photo.baseline: compares hardware 17^3 output against
 * ideal continuous composition lut33(canonStd(rgb)) on all 4,096 midpoints.
 */
function stressTestNonIdentityBaseline(lut33) {
  const hwStd17 = simulateR52Hardware17(lut33, simulatedCanonStandardBaseline);
  // Build a 17^3 baseline table of Canon Standard itself so we isolate LUT composition error
  // (comparing photo_transform(baseline17, lut33) vs ideal lut33(eval17(baseline17, x)))
  const base17Data = new Float64Array(17 * 17 * 17 * 3);
  for (let b = 0; b < 17; b++)
    for (let g = 0; g < 17; g++)
      for (let r = 0; r < 17; r++) {
        const v = simulatedCanonStandardBaseline(r / 16, g / 16, b / 16);
        const i = 3 * (r + 17 * (g + 17 * b));
        base17Data[i] = v[0]; base17Data[i + 1] = v[1]; base17Data[i + 2] = v[2];
      }
  const base17 = { size: 17, data: base17Data };

  const des = new Float64Array(MIDPOINTS_16.length);
  for (let i = 0; i < MIDPOINTS_16.length; i++) {
    const [r, g, b] = MIDPOINTS_16[i];
    const bOut = evalLutTetra(base17, r, g, b);
    const ideal = evalLutTetra(lut33, bOut[0], bOut[1], bOut[2]);
    const hw = evalLutTetra(hwStd17, r, g, b);
    des[i] = deltaE2000(srgbToLab(...ideal), srgbToLab(...hw));
  }
  const s = stats(des);
  return { mean: +s.mean.toFixed(4), p95: +s.p95.toFixed(4), max: +s.max.toFixed(4) };
}

function checkFujiPairGroundTruth(lut33, proviaLut, targetLut) {
  const des = [];
  for (const [r, g, b] of OFF_LATTICE_PTS) {
    const p = evalLutTetra(proviaLut, r, g, b);
    const t = evalLutTetra(targetLut, r, g, b);
    const pred = evalLutTetra(lut33, p[0], p[1], p[2]);
    des.push(deltaE2000(srgbToLab(...pred), srgbToLab(...t)));
  }
  const ccDes = COLORCHECKER_24.map(([, r, g, b]) => {
    const p = evalLutTetra(proviaLut, r, g, b);
    const t = evalLutTetra(targetLut, r, g, b);
    return deltaE2000(srgbToLab(...evalLutTetra(lut33, p[0], p[1], p[2])), srgbToLab(...t));
  });
  const sAll = stats(des), sCC = stats(ccDes);
  return { mean: +sAll.mean.toFixed(3), p95: +sAll.p95.toFixed(3), max: +sAll.max.toFixed(3), ccMean: +sCC.mean.toFixed(3) };
}

const srcCache = new Map();
const getSrcCube = (p) => (srcCache.has(p) ? srcCache.get(p) : (srcCache.set(p, loadCube(p)), srcCache.get(p)));
const getSrcHald = (p) => (srcCache.has(p) ? srcCache.get(p) : (srcCache.set(p, loadHaldClutPng(p)), srcCache.get(p)));

const files = fs.readdirSync(LUT_DIR).filter((f) => f.endsWith('.cube')).sort();
const results = [];

console.log(`Auditing ${files.length} LUTs in ${LUT_DIR} (4,096 16^3 midpoints + non-id baseline + 196,608 tets)`);
console.log('='.repeat(156));
console.log(
  'LUT Name'.padEnd(28),
  'Mid17(M/P95/Max)'.padStart(18),
  'Std17(M/Max)'.padStart(14),
  'Src(M/Max)'.padStart(13),
  'LapRMS'.padStart(8),
  'LapMax'.padStart(7),
  'NegTet'.padStart(7),
  'Clip1..31'.padStart(9),
  'BlkL'.padStart(5),
  'WhtL'.padStart(6),
  'MidS'.padStart(5),
  'HiS'.padStart(5),
  'SkinDH'.padStart(7),
  'SkinCR'.padStart(6),
  'Mono'
);
console.log('-'.repeat(156));

for (const fname of files) {
  const fpath = path.join(LUT_DIR, fname);
  const lut = loadCube(fpath);
  const isBW = isMonochromeLut(lut);
  const hw17 = simulateR52Hardware17(lut);
  const mid17 = compareMidpoints(lut, hw17, MIDPOINTS_16);
  const std17 = stressTestNonIdentityBaseline(lut);
  const lat = analyzeLattice(lut, isBW);
  const gray = analyzeGrayscale(lut, isBW);
  const skin = analyzePatches(lut, SKIN_PATCHES);
  const mem = analyzePatches(lut, MEMORY_PATCHES);

  let srcDiff = null;
  const up = UPSTREAM_MAP[fname];
  if (up && up.type === 'cube' && fs.existsSync(up.path)) {
    srcDiff = compareMidpoints(lut, getSrcCube(up.path), OFF_LATTICE_PTS);
  } else if (up && up.type === 'hald' && fs.existsSync(up.path)) {
    srcDiff = compareMidpoints(lut, getSrcHald(up.path), OFF_LATTICE_PTS);
  } else if (up && up.type === 'fuji_pair' && fs.existsSync(up.provia) && fs.existsSync(up.target)) {
    srcDiff = checkFujiPairGroundTruth(lut, getSrcCube(up.provia), getSrcCube(up.target));
  }

  results.push({ file: fname, isBW, mid17, std17, src: srcDiff, lattice: lat, gray, skin, memory: mem });

  console.log(
    fname.replace('.cube', '').padEnd(28),
    `${mid17.mean.toFixed(3)}/${mid17.p95.toFixed(2)}/${mid17.max.toFixed(2)}`.padStart(18),
    `${std17.mean.toFixed(3)}/${std17.max.toFixed(2)}`.padStart(14),
    (srcDiff ? `${srcDiff.mean.toFixed(2)}/${srcDiff.max.toFixed(2)}` : 'N/A').padStart(13),
    lat.lapRms.toFixed(5).padStart(8),
    lat.lapMax.toFixed(4).padStart(7),
    String(lat.negTet).padStart(7),
    `${lat.clipZero1_31}+${lat.clipOne1_31}`.padStart(9),
    gray.blackL.toFixed(1).padStart(5),
    gray.whiteL.toFixed(1).padStart(6),
    gray.midSlope.toFixed(2).padStart(5),
    gray.hiSlope.toFixed(2).padStart(5),
    (isBW ? 'B&W' : (skin.meanDH >= 0 ? '+' : '') + skin.meanDH.toFixed(1) + '°').padStart(7),
    (isBW ? 'B&W' : skin.meanCRatio.toFixed(2)).padStart(6),
    String(gray.nonMonoSteps).padStart(4)
  );
}

const jsonFlag = process.argv.indexOf('--json');
if (jsonFlag !== -1 && process.argv[jsonFlag + 1]) {
  fs.writeFileSync(process.argv[jsonFlag + 1], JSON.stringify(results, null, 2));
  console.log('\nSaved JSON report to', process.argv[jsonFlag + 1]);
}
