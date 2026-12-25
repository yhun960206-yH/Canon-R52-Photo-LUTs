/**
 * Camera-to-Camera ColorChecker & Reference Pair Calibration Tool (v4 Hardened)
 * for Canon EOS R5 Mark II (Standard sRGB) -> Target Camera (Fuji / Ricoh / Leica).
 *
 * Features:
 *  - Global 10-term quadratic polynomial trend + smooth Gaussian RBF residual fit
 *  - Linear-light C2 softGamutRecoveryLinearC2 + full-cube 6-tetrahedra unfolding (negTet === 0)
 *  - Exact Leave-One-Out Cross-Validation (LOOCV) dE2000 reporting (mean / p95 / max)
 *
 * Usage:
 *   node tools/calibrate_camera_match.mjs --pairs pairs.json --out matched.cube [--base luts/...]
 *   node tools/calibrate_camera_match.mjs --self-test
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clamp01,
  loadCube,
  writeCube,
  evalLutTetra,
  auditSixTetrahedra,
  srgbToLab,
  deltaE2000,
  COLORCHECKER_24,
  SKIN_PATCHES,
  MEMORY_PATCHES,
} from './lut_lib.mjs';
import { softGamutRecoveryLinearC2, enforceAllSixTetrahedraPositive } from './optimize_luts.mjs';

const N = 33;
const N3 = N * N * N;
const gIdx = (r, g, b) => r + N * (g + N * b);

function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    [M[col], M[piv]] = [M[piv], M[col]];
    const diag = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= diag;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const fac = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= fac * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

function fitModelFn(pairs, { ridge = 1e-4, rbfSigma = 0.28, rbfLambda = 1e-3 } = {}) {
  const feats = (r, g, b) => [1, r, g, b, r * r, g * g, b * b, r * g, r * b, g * b];
  const P = 10;
  const XtX = Array.from({ length: P }, () => new Float64Array(P));
  const XtY = Array.from({ length: 3 }, () => new Float64Array(P));

  const allPairs = [...pairs];
  const hasBlack = pairs.some((p) => p.r52[0] < 0.02 && p.r52[1] < 0.02 && p.r52[2] < 0.02);
  const hasWhite = pairs.some((p) => p.r52[0] > 0.98 && p.r52[1] > 0.98 && p.r52[2] > 0.98);
  if (!hasBlack) allPairs.push({ r52: [0, 0, 0], target: [0, 0, 0], weight: 0.5 });
  if (!hasWhite) allPairs.push({ r52: [1, 1, 1], target: [1, 1, 1], weight: 0.5 });

  for (const pair of allPairs) {
    const w = pair.weight ?? 1.0;
    const f = feats(...pair.r52);
    for (let i = 0; i < P; i++) {
      for (let j = 0; j < P; j++) XtX[i][j] += w * f[i] * f[j];
      for (let c = 0; c < 3; c++) XtY[c][i] += w * f[i] * (pair.target[c] - pair.r52[c]);
    }
  }
  for (let i = 0; i < P; i++) XtX[i][i] += ridge;

  const polyW = [0, 1, 2].map((c) => solveLinear(XtX, XtY[c]));
  const evalPoly = (r, g, b) => {
    const f = feats(r, g, b);
    const out = [r, g, b];
    for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let i = 0; i < P; i++) s += polyW[c][i] * f[i];
      out[c] += s;
    }
    return out;
  };

  const K = allPairs.length;
  const inv2s2 = 1 / (2 * rbfSigma * rbfSigma);
  const Gram = Array.from({ length: K }, () => new Float64Array(K));
  const resY = [new Float64Array(K), new Float64Array(K), new Float64Array(K)];
  for (let i = 0; i < K; i++) {
    const pi = allPairs[i].r52;
    const base = evalPoly(...pi);
    for (let c = 0; c < 3; c++) resY[c][i] = allPairs[i].target[c] - base[c];
    for (let j = 0; j < K; j++) {
      const pj = allPairs[j].r52;
      const d2 = (pi[0] - pj[0]) ** 2 + (pi[1] - pj[1]) ** 2 + (pi[2] - pj[2]) ** 2;
      Gram[i][j] = Math.exp(-d2 * inv2s2);
    }
    Gram[i][i] += rbfLambda / (allPairs[i].weight ?? 1.0);
  }
  const rbfW = [0, 1, 2].map((c) => solveLinear(Gram, resY[c]));

  return (rn, gn, bn) => {
    const v = evalPoly(rn, gn, bn);
    for (let j = 0; j < K; j++) {
      const pj = allPairs[j].r52;
      const d2 = (rn - pj[0]) ** 2 + (gn - pj[1]) ** 2 + (bn - pj[2]) ** 2;
      const phi = Math.exp(-d2 * inv2s2);
      v[0] += rbfW[0][j] * phi;
      v[1] += rbfW[1][j] * phi;
      v[2] += rbfW[2][j] * phi;
    }
    return [clamp01(v[0]), clamp01(v[1]), clamp01(v[2])];
  };
}

export function computeLoocv(pairs, opts = {}) {
  const des = [];
  for (let i = 0; i < pairs.length; i++) {
    const subset = pairs.filter((_, idx) => idx !== i);
    const fn = fitModelFn(subset, opts);
    const pred = fn(...pairs[i].r52);
    des.push(deltaE2000(srgbToLab(...pred), srgbToLab(...pairs[i].target)));
  }
  const s = Float64Array.from(des).sort();
  return {
    mean: +(des.reduce((a, b) => a + b, 0) / des.length).toFixed(4),
    p95: +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(4),
    max: +s[s.length - 1].toFixed(4),
  };
}

export function fitCameraMatchLut(pairs, opts = {}) {
  const fn = fitModelFn(pairs, opts);
  let data = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const v = fn(r / (N - 1), g / (N - 1), b / (N - 1));
        const i = 3 * gIdx(r, g, b);
        data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2];
      }
    }
  }
  // Linear-light C2 soft gamut recovery + exact 6-tetrahedra unfolding (negTet === 0!)
  data = softGamutRecoveryLinearC2(data, { loKnee: 0.004, hiKnee: 0.965 });
  data = enforceAllSixTetrahedraPositive(data, { maxPasses: 120 });
  return { title: 'Camera Match Calibration', size: N, domainMin: [0, 0, 0], domainMax: [1, 1, 1], data };
}

export function composeLuts(firstLut, secondLut) {
  let out = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const mid = evalLutTetra(firstLut, r / (N - 1), g / (N - 1), b / (N - 1));
        const fin = evalLutTetra(secondLut, mid[0], mid[1], mid[2]);
        const i = 3 * gIdx(r, g, b);
        out[i] = clamp01(fin[0]); out[i + 1] = clamp01(fin[1]); out[i + 2] = clamp01(fin[2]);
      }
    }
  }
  out = softGamutRecoveryLinearC2(out, { loKnee: 0.004, hiKnee: 0.965 });
  out = enforceAllSixTetrahedraPositive(out, { maxPasses: 120 });
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain && process.argv.includes('--self-test')) {
  const synthTarget = (r, g, b) => [
    clamp01(Math.pow(r, 1.04) * 0.98 + 0.015 * g),
    clamp01(Math.pow(g, 1.02) * 0.99 + 0.01 * b),
    clamp01(Math.pow(b, 0.97) * 0.96 + 0.03 * g),
  ];
  const train = COLORCHECKER_24.map(([name, r, g, b]) => ({
    name, r52: [r, g, b], target: synthTarget(r, g, b), weight: 1.5,
  }));
  const cal = fitCameraMatchLut(train);
  const loocv = computeLoocv(train);
  const tet = auditSixTetrahedra(cal);
  const evalSet = (list) => {
    const des = list.map(([, r, g, b]) =>
      deltaE2000(srgbToLab(...evalLutTetra(cal, r, g, b)), srgbToLab(...synthTarget(r, g, b)))
    );
    const s = Float64Array.from(des).sort();
    return {
      mean: +(des.reduce((a, b) => a + b, 0) / des.length).toFixed(4),
      p95: +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(4),
      max: +s[s.length - 1].toFixed(4),
    };
  };
  console.log('Self-test (trained on CC24 only, C2 gamut + 6-tet unfolded):');
  console.log('  Train CC24:', evalSet(COLORCHECKER_24));
  console.log('  LOOCV CC24 (24-fold):', loocv);
  console.log('  Held-out Skin (9):', evalSet(SKIN_PATCHES));
  console.log('  Held-out Memory (8):', evalSet(MEMORY_PATCHES));
  console.log('  6-Tetrahedra audit:', { negTet: tet.negTet, total: tet.total });
} else if (isMain && process.argv.includes('--pairs')) {
  const get = (f) => { const i = process.argv.indexOf(f); return i !== -1 ? process.argv[i + 1] : null; };
  const pairsFile = get('--pairs');
  const outFile = get('--out');
  const baseFile = get('--base');
  const payload = JSON.parse(fs.readFileSync(pairsFile, 'utf8'));
  const loocv = computeLoocv(payload.pairs);
  const cal = fitCameraMatchLut(payload.pairs);
  let finalData = cal.data;
  let title = payload.title || 'R52 Camera Match';
  if (baseFile) {
    const base = loadCube(baseFile);
    finalData = composeLuts(cal, base);
    title = `${base.title} (R52 Matched)`;
  }
  writeCube(outFile, title, N, finalData);
  const des = payload.pairs.map((p) => deltaE2000(srgbToLab(...evalLutTetra(cal, ...p.r52)), srgbToLab(...p.target)));
  const tet = auditSixTetrahedra({ size: N, data: finalData });
  console.log(
    `Wrote ${outFile} | Fit mean=${(des.reduce((a, b) => a + b, 0) / des.length).toFixed(3)} max=${Math.max(...des).toFixed(3)} | LOOCV mean=${loocv.mean} p95=${loocv.p95} max=${loocv.max} | negTet=${tet.negTet}`
  );
}
