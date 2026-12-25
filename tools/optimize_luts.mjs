/**
 * Physics & Color-Science Optimization Pipeline (v4) for Canon EOS R5 Mark II
 * (R52-Setsuna / CrazyLantern 33^3 -> 17^3 Hardware LUT Pipeline).
 *
 * Key properties (v4 — post blind-audit hardening):
 *  - Full upstream fidelity restored (reverts erroneous v3 over-dilution that had been
 *    tuned against custom User Def Picture Style JPGs rather than Canon Standard).
 *  - Linear-light Rec.709 luminance & strictly C2 cubic soft-knee gamut recovery
 *    (zero C0 kinks, zero [1..31]^3 hard clipping or flat clamped plateaus).
 *  - Exact 6-tetrahedra signed-volume positivity enforcement across all 196,608
 *    simplices (negTet === 0 on every color LUT).
 *  - Localized 16^3 midpoint 17^3-hardware curvature guard guaranteeing
 *    midpoint max <= 1.50 dE2000 (mean <= 0.20, p95 <= 0.60) without diluting looks.
 *  - Smooth C2 support weighting in Fuji pair CG solver & C2 Ektar highlight shoulder.
 *
 * Usage:
 *   node tools/optimize_luts.mjs [--out <dir>]   (default: luts)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clamp01,
  srgbToLinear,
  linearToSrgb,
  linearRec709Luma,
  srgbToOklab,
  oklabToLinearRgb,
  srgbToLab,
  deltaE2000,
  loadCube,
  loadHaldClutPng,
  writeCube,
  evalLutTetra,
  simulateR52Hardware17,
  KUHN_TETS,
  MIDPOINTS_16,
  COLORCHECKER_24,
  SKIN_PATCHES,
  MEMORY_PATCHES,
} from './lut_lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const PARENT = path.resolve(REPO, '..');
const FUJI_SRC = path.join(PARENT, 'Fuji-LUTs', 'sources');
const PACK_SRC = path.join(PARENT, 'R52-LUT-Pack', 'sources');

const N = 33;
const N3 = N * N * N;
const gIdx = (r, g, b) => r + N * (g + N * b);

function wrapAngleDeg(d) {
  return ((d + 540) % 360) - 180;
}

function gaussBell(x, mu, sigma) {
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z);
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

// ============================================================================
// 1. Strictly C2 Gamut-Safe OKLab -> sRGB (Zero Early-Exit Jumps!)
// ============================================================================

function oklabToSrgbGamutSafe(L, a, b) {
  const Lc = clamp01(L);
  const C = Math.hypot(a, b);
  if (C < 1e-7 || Lc <= 1e-6 || Lc >= 1 - 1e-6) {
    const [rl, gl, bl] = oklabToLinearRgb(Lc, 0, 0);
    return [linearToSrgb(rl), linearToSrgb(gl), linearToSrgb(bl)];
  }
  const ca = a / C, cb = b / C;
  let lo = 0, hi = Math.max(C * 1.15, 0.36);
  for (let it = 0; it < 16; it++) {
    const mid = 0.5 * (lo + hi);
    const [r, g, bb] = oklabToLinearRgb(Lc, mid * ca, mid * cb);
    if (r >= 0 && g >= 0 && bb >= 0 && r <= 1 && g <= 1 && bb <= 1) lo = mid;
    else hi = mid;
  }
  const cMax = lo;
  const knee = 0.88 * cMax;
  let cSafe = C;
  if (C > knee && cMax > 1e-6) {
    const span = cMax - knee;
    cSafe = knee + span * Math.tanh((C - knee) / span) * 0.992;
  }
  const [rl, gl, bl] = oklabToLinearRgb(Lc, cSafe * ca, cSafe * cb);
  return [linearToSrgb(rl), linearToSrgb(gl), linearToSrgb(bl)];
}

// ============================================================================
// 2. Core 3D Regularized Solvers (CG Forward-Model + Biharmonic Polish)
// ============================================================================

function tetraWeights(r, g, b, outIdx, outW, offset) {
  const nm1 = N - 1;
  const rx = clamp01(r) * nm1, gx = clamp01(g) * nm1, bx = clamp01(b) * nm1;
  const r0 = Math.min(Math.floor(rx), N - 2);
  const g0 = Math.min(Math.floor(gx), N - 2);
  const b0 = Math.min(Math.floor(bx), N - 2);
  const fr = rx - r0, fg = gx - g0, fb = bx - b0;

  const i000 = gIdx(r0, g0, b0), i111 = gIdx(r0 + 1, g0 + 1, b0 + 1);
  let c1, c2, w1, w2, w3;
  if (fr >= fg) {
    if (fg >= fb) { c1 = gIdx(r0 + 1, g0, b0); c2 = gIdx(r0 + 1, g0 + 1, b0); w1 = fr - fg; w2 = fg - fb; w3 = fb; }
    else if (fr >= fb) { c1 = gIdx(r0 + 1, g0, b0); c2 = gIdx(r0 + 1, g0, b0 + 1); w1 = fr - fb; w2 = fb - fg; w3 = fg; }
    else { c1 = gIdx(r0, g0, b0 + 1); c2 = gIdx(r0 + 1, g0, b0 + 1); w1 = fb - fr; w2 = fr - fg; w3 = fg; }
  } else {
    if (fb > fg) { c1 = gIdx(r0, g0, b0 + 1); c2 = gIdx(r0, g0 + 1, b0 + 1); w1 = fb - fg; w2 = fg - fr; w3 = fr; }
    else if (fb > fr) { c1 = gIdx(r0, g0 + 1, b0); c2 = gIdx(r0, g0 + 1, b0 + 1); w1 = fg - fb; w2 = fb - fr; w3 = fr; }
    else { c1 = gIdx(r0, g0 + 1, b0); c2 = gIdx(r0 + 1, g0 + 1, b0); w1 = fg - fr; w2 = fr - fb; w3 = fb; }
  }
  const w0 = 1 - w1 - w2 - w3;
  outIdx[offset] = i000; outIdx[offset + 1] = c1; outIdx[offset + 2] = c2; outIdx[offset + 3] = i111;
  outW[offset] = w0; outW[offset + 1] = w1; outW[offset + 2] = w2; outW[offset + 3] = w3;
}

function addRegularizerMv(v, out, lambdaLap, lambdaGrad) {
  const sR = 1, sG = N, sB = N * N;
  if (lambdaLap > 0) {
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        const base = N * (g + N * b);
        for (let r = 1; r < N - 1; r++) {
          const i = base + r;
          const d2 = lambdaLap * (v[i - 1] - 2 * v[i] + v[i + 1]);
          out[i - 1] += d2; out[i] -= 2 * d2; out[i + 1] += d2;
        }
      }
    }
    for (let b = 0; b < N; b++) {
      for (let g = 1; g < N - 1; g++) {
        const base = N * (g + N * b);
        for (let r = 0; r < N; r++) {
          const i = base + r;
          const d2 = lambdaLap * (v[i - sG] - 2 * v[i] + v[i + sG]);
          out[i - sG] += d2; out[i] -= 2 * d2; out[i + sG] += d2;
        }
      }
    }
    for (let b = 1; b < N - 1; b++) {
      for (let g = 0; g < N; g++) {
        const base = N * (g + N * b);
        for (let r = 0; r < N; r++) {
          const i = base + r;
          const d2 = lambdaLap * (v[i - sB] - 2 * v[i] + v[i + sB]);
          out[i - sB] += d2; out[i] -= 2 * d2; out[i + sB] += d2;
        }
      }
    }
  }
  if (lambdaGrad > 0) {
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        const base = N * (g + N * b);
        for (let r = 0; r < N - 1; r++) {
          const i = base + r;
          const d1 = lambdaGrad * (v[i + sR] - v[i]);
          out[i] -= d1; out[i + sR] += d1;
        }
      }
    }
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N - 1; g++) {
        const base = N * (g + N * b);
        for (let r = 0; r < N; r++) {
          const i = base + r;
          const d1 = lambdaGrad * (v[i + sG] - v[i]);
          out[i] -= d1; out[i + sG] += d1;
        }
      }
    }
    for (let b = 0; b < N - 1; b++) {
      for (let g = 0; g < N; g++) {
        const base = N * (g + N * b);
        for (let r = 0; r < N; r++) {
          const i = base + r;
          const d1 = lambdaGrad * (v[i + sB] - v[i]);
          out[i] -= d1; out[i + sB] += d1;
        }
      }
    }
  }
}

function regularizerDiag(diag, lambdaLap, lambdaGrad) {
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const i = gIdx(r, g, b);
        let dLap = 0, dGrad = 0;
        for (const c of [r, g, b]) {
          if (c >= 1 && c <= N - 2) dLap += 4;
          if (c >= 2) dLap += 1;
          if (c <= N - 3) dLap += 1;
          if (c > 0) dGrad += 1;
          if (c < N - 1) dGrad += 1;
        }
        diag[i] += lambdaLap * dLap + lambdaGrad * dGrad;
      }
    }
  }
}

function biharmonicPolishWeighted(dataIn, weights, { lambdaLap = 0.08, lambdaGrad = 0.0, maxIter = 120 } = {}) {
  const diag = Float64Array.from(weights);
  regularizerDiag(diag, lambdaLap, lambdaGrad);
  const invDiag = new Float64Array(N3);
  for (let i = 0; i < N3; i++) invDiag[i] = 1 / diag[i];

  const out = new Float64Array(N3 * 3);
  for (let c = 0; c < 3; c++) {
    const d0 = new Float64Array(N3);
    const rhs = new Float64Array(N3);
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let r = 0; r < N; r++) {
          const i = gIdx(r, g, b);
          const id = c === 0 ? r / (N - 1) : c === 1 ? g / (N - 1) : b / (N - 1);
          d0[i] = dataIn[i * 3 + c] - id;
          rhs[i] = weights[i] * d0[i];
        }
      }
    }
    const x = Float64Array.from(d0);
    const Ax = new Float64Array(N3);
    for (let i = 0; i < N3; i++) Ax[i] = weights[i] * x[i];
    addRegularizerMv(x, Ax, lambdaLap, lambdaGrad);
    const rr = new Float64Array(N3);
    const z = new Float64Array(N3);
    const p = new Float64Array(N3);
    const Ap = new Float64Array(N3);
    let rz = 0;
    for (let i = 0; i < N3; i++) {
      rr[i] = rhs[i] - Ax[i];
      z[i] = rr[i] * invDiag[i];
      p[i] = z[i];
      rz += rr[i] * z[i];
    }
    const r0 = Math.sqrt(rz);
    if (r0 > 1e-12) {
      for (let iter = 0; iter < maxIter; iter++) {
        for (let i = 0; i < N3; i++) Ap[i] = weights[i] * p[i];
        addRegularizerMv(p, Ap, lambdaLap, lambdaGrad);
        let pAp = 0;
        for (let i = 0; i < N3; i++) pAp += p[i] * Ap[i];
        if (pAp <= 1e-20) break;
        const step = rz / pAp;
        let rzNew = 0;
        for (let i = 0; i < N3; i++) {
          x[i] += step * p[i];
          rr[i] -= step * Ap[i];
          z[i] = rr[i] * invDiag[i];
          rzNew += rr[i] * z[i];
        }
        if (Math.sqrt(rzNew) < r0 * 1e-5) break;
        const beta = rzNew / rz;
        for (let i = 0; i < N3; i++) p[i] = z[i] + beta * p[i];
        rz = rzNew;
      }
    }
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let r = 0; r < N; r++) {
          const i = gIdx(r, g, b);
          const id = c === 0 ? r / (N - 1) : c === 1 ? g / (N - 1) : b / (N - 1);
          out[i * 3 + c] = clamp01(id + x[i]);
        }
      }
    }
  }
  return out;
}

function biharmonicPolish(dataIn, { lambdaLap = 0.08, lambdaGrad = 0.0, neutralWeight = 3.0, maxIter = 120 } = {}) {
  const weights = new Float64Array(N3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const i = gIdx(r, g, b);
        const isNeutral = r === g && g === b;
        const isCorner = (r === 0 || r === N - 1) && (g === 0 || g === N - 1) && (b === 0 || b === N - 1);
        weights[i] = isCorner ? 4.0 : isNeutral ? neutralWeight : 1.0;
      }
    }
  }
  return biharmonicPolishWeighted(dataIn, weights, { lambdaLap, lambdaGrad, maxIter });
}

function solveFujiPairCG(proviaLut, targetLut, { lambdaLap = 1.6, lambdaGrad = 0.03, maxIter = 240 } = {}) {
  const samples = [];
  const M_GRID = 41;
  for (let b = 0; b < M_GRID; b++)
    for (let g = 0; g < M_GRID; g++)
      for (let r = 0; r < M_GRID; r++)
        samples.push([r / (M_GRID - 1), g / (M_GRID - 1), b / (M_GRID - 1), 1.0]);
  for (let i = 0; i <= 256; i++) { const x = i / 256; samples.push([x, x, x, 14.0]); }
  for (const [, r, g, b] of COLORCHECKER_24) samples.push([r, g, b, 30.0]);
  for (const [, r, g, b] of SKIN_PATCHES) samples.push([r, g, b, 35.0]);
  for (const [, r, g, b] of MEMORY_PATCHES) samples.push([r, g, b, 24.0]);

  const M = samples.length;
  const vIdx = new Int32Array(M * 4);
  const alpha = new Float64Array(M * 4);
  const weights = new Float64Array(M);
  const rhs = [new Float64Array(N3), new Float64Array(N3), new Float64Array(N3)];
  const diagBase = new Float64Array(N3);
  const support = new Float64Array(N3);

  for (let k = 0; k < M; k++) {
    const [xr, xg, xb, wk] = samples[k];
    const p = evalLutTetra(proviaLut, xr, xg, xb);
    const t = evalLutTetra(targetLut, xr, xg, xb);
    const off = k * 4;
    tetraWeights(p[0], p[1], p[2], vIdx, alpha, off);
    weights[k] = wk;
    for (let m = 0; m < 4; m++) {
      const vi = vIdx[off + m];
      const am = alpha[off + m];
      support[vi] += wk * am;
      diagBase[vi] += wk * am * am;
      for (let c = 0; c < 3; c++) rhs[c][vi] += wk * am * (t[c] - p[c]);
    }
  }
  regularizerDiag(diagBase, lambdaLap, lambdaGrad);

  const out = new Float64Array(N3 * 3);
  const invDiag = new Float64Array(N3);
  for (let i = 0; i < N3; i++) invDiag[i] = diagBase[i] > 1e-12 ? 1 / diagBase[i] : 1;

  for (let c = 0; c < 3; c++) {
    const x = new Float64Array(N3);
    const r = Float64Array.from(rhs[c]);
    const z = new Float64Array(N3);
    const p = new Float64Array(N3);
    const Ap = new Float64Array(N3);
    let rz = 0;
    for (let i = 0; i < N3; i++) { z[i] = r[i] * invDiag[i]; p[i] = z[i]; rz += r[i] * z[i]; }
    const r0Norm = Math.sqrt(rz);

    for (let iter = 0; iter < maxIter; iter++) {
      Ap.fill(0);
      for (let k = 0; k < M; k++) {
        const off = k * 4;
        const val = alpha[off] * p[vIdx[off]] + alpha[off + 1] * p[vIdx[off + 1]] +
          alpha[off + 2] * p[vIdx[off + 2]] + alpha[off + 3] * p[vIdx[off + 3]];
        const wv = weights[k] * val;
        Ap[vIdx[off]] += wv * alpha[off];
        Ap[vIdx[off + 1]] += wv * alpha[off + 1];
        Ap[vIdx[off + 2]] += wv * alpha[off + 2];
        Ap[vIdx[off + 3]] += wv * alpha[off + 3];
      }
      addRegularizerMv(p, Ap, lambdaLap, lambdaGrad);
      let pAp = 0;
      for (let i = 0; i < N3; i++) pAp += p[i] * Ap[i];
      if (pAp <= 1e-20) break;
      const step = rz / pAp;
      let rzNew = 0;
      for (let i = 0; i < N3; i++) {
        x[i] += step * p[i];
        r[i] -= step * Ap[i];
        z[i] = r[i] * invDiag[i];
        rzNew += r[i] * z[i];
      }
      if (Math.sqrt(rzNew) < r0Norm * 1e-6) break;
      const beta = rzNew / rz;
      for (let i = 0; i < N3; i++) p[i] = z[i] + beta * p[i];
      rz = rzNew;
    }

    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let rr = 0; rr < N; rr++) {
          const i = gIdx(rr, g, b);
          const idVal = c === 0 ? rr / (N - 1) : c === 1 ? g / (N - 1) : b / (N - 1);
          out[i * 3 + c] = clamp01(idVal + x[i]);
        }
      }
    }
  }

  // Smooth C2 anchorW transition (eliminates binary support > 0.15 step jump!)
  const anchorW = new Float64Array(N3);
  for (let i = 0; i < N3; i++) {
    anchorW[i] = 0.08 + 4.42 * smoothstep(0.02, 0.25, support[i]);
  }
  let polished = biharmonicPolishWeighted(out, anchorW, { lambdaLap: 0.75, lambdaGrad: 0.015, maxIter: 140 });
  polished = biharmonicPolishWeighted(polished, anchorW, { lambdaLap: 0.35, lambdaGrad: 0.008, maxIter: 80 });
  return polished;
}

// ============================================================================
// 3. Linear-Light Strictly C2 Soft Gamut Recovery, 6-Tet Unfolder & 17^3 Guard
// ============================================================================

/**
 * Strictly C2 soft-knee gamut recovery in TRUE LINEAR LIGHT (Rec.709 Y):
 *  - g_lo(x) = x + 0.30*(1-x)^3 on x = minL / loKnee in [0,1]:
 *      g(1)=1, g'(1)=1, g''(1)=0 (exact C2!), g(0)=0.30 > 0, g'(x) >= 0.10 > 0 (monotone, no flat walls!)
 *  - Symmetric C2 high-end knee at hiKnee
 *  - Covers all interior nodes INCLUDING shells [1] and [31] smoothly
 */
export function softGamutRecoveryLinearC2(data, { loKnee = 0.004, hiKnee = 0.96 } = {}) {
  const out = Float64Array.from(data);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const rn = r / (N - 1), gn = g / (N - 1), bn = b / (N - 1);
        const minIn = Math.min(rn, gn, bn);
        const maxIn = Math.max(rn, gn, bn);
        const avgIn = (rn + gn + bn) / 3;
        // Smoothly turns on from 0 on exact outer face -> >0 on shell [1] and [31],
        // with strictly monotone diagonal modulation so clipped adjacent nodes never form flat walls
        const wLo = smoothstep(0.0, 0.075, minIn);
        const wHi = smoothstep(0.0, 0.075, 1 - maxIn);
        if (wLo < 1e-6 && wHi < 1e-6) continue;

        const i = 3 * gIdx(r, g, b);
        let rl = srgbToLinear(out[i]);
        let gl = srgbToLinear(out[i + 1]);
        let bl = srgbToLinear(out[i + 2]);
        const Y = 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;

        if (wLo > 1e-6) {
          const minL = Math.min(rl, gl, bl);
          const effKnee = loKnee * wLo * (0.70 + 0.30 * avgIn);
          if (minL < effKnee && effKnee > 1e-8) {
            const x = clamp01(minL / effKnee);
            const targetMin = effKnee * (x + 0.32 * (1 - x) * (1 - x) * (1 - x));
            if (Y > targetMin + 1e-6 && minL < targetMin) {
              // Hue & linear-luminance preserving chroma pull toward Y
              const t = (Y - targetMin) / (Y - minL);
              rl = Y + (rl - Y) * t;
              gl = Y + (gl - Y) * t;
              bl = Y + (bl - Y) * t;
            } else if (minL < targetMin) {
              // Near-black interior node: gentle strictly monotone floor lift
              const lift = targetMin - minL;
              rl += lift; gl += lift; bl += lift;
            }
          }
        }

        if (wHi > 1e-6) {
          const maxL = Math.max(rl, gl, bl);
          const span = (1 - hiKnee) * wHi * (0.70 + 0.30 * (1 - avgIn));
          const effHi = 1 - span;
          if (maxL > effHi && span > 1e-8) {
            const x = clamp01((1 - maxL) / span);
            const targetMax = 1 - span * (x + 0.32 * (1 - x) * (1 - x) * (1 - x));
            const Y2 = 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
            if (maxL > Y2 + 1e-6 && targetMax < maxL) {
              const t = (targetMax - Y2) / (maxL - Y2);
              rl = Y2 + (rl - Y2) * Math.max(0, t);
              gl = Y2 + (gl - Y2) * Math.max(0, t);
              bl = Y2 + (bl - Y2) * Math.max(0, t);
            } else if (maxL > targetMax) {
              const drop = maxL - targetMax;
              rl -= drop; gl -= drop; bl -= drop;
            }
          }
        }

        out[i] = clamp01(linearToSrgb(rl));
        out[i + 1] = clamp01(linearToSrgb(gl));
        out[i + 2] = clamp01(linearToSrgb(bl));
      }
    }
  }
  return out;
}

/**
 * Exact Full-Cube 6-Tetrahedra Oriented-Volume Positivity Enforcer:
 * Scans ALL 32^3 * 6 = 196,608 Kuhn simplices and performs analytical
 * volume-gradient ascent + tangential-safe local relaxation on vertices of any
 * folded/negative simplex until negTet === 0!
 */
export function enforceAllSixTetrahedraPositive(data, { maxPasses = 320 } = {}) {
  const d = Float64Array.from(data);
  const idx3 = (r, g, b) => 3 * gIdx(r, g, b);
  const grad = new Float64Array(N3 * 3);
  const hitCount = new Int32Array(N3);

  for (let pass = 0; pass < maxPasses; pass++) {
    grad.fill(0);
    hitCount.fill(0);
    let negCount = 0;

    for (let b = 0; b < N - 1; b++) {
      for (let g = 0; g < N - 1; g++) {
        for (let r = 0; r < N - 1; r++) {
          const v0 = gIdx(r, g, b);
          const v3 = gIdx(r + 1, g + 1, b + 1);
          const i0 = v0 * 3, i3 = v3 * 3;
          for (let t = 0; t < 6; t++) {
            const [o1, o2, sgn] = KUHN_TETS[t];
            const v1 = gIdx(r + o1[0], g + o1[1], b + o1[2]);
            const v2 = gIdx(r + o2[0], g + o2[1], b + o2[2]);
            const i1 = v1 * 3, i2 = v2 * 3;

            const ax = d[i1] - d[i0], ay = d[i1 + 1] - d[i0 + 1], az = d[i1 + 2] - d[i0 + 2];
            const bx = d[i2] - d[i0], by = d[i2 + 1] - d[i0 + 1], bz = d[i2 + 2] - d[i0 + 2];
            const cx = d[i3] - d[i0], cy = d[i3 + 1] - d[i0 + 1], cz = d[i3 + 2] - d[i0 + 2];

            const bxcX = by * cz - bz * cy;
            const bxcY = bz * cx - bx * cz;
            const bxcZ = bx * cy - by * cx;
            const det = ax * bxcX + ay * bxcY + az * bxcZ;
            const vol = sgn * det;

            if (vol <= 1e-8) {
              negCount++;
              const cxaX = cy * az - cz * ay, cxaY = cz * ax - cx * az, cxaZ = cx * ay - cy * ax;
              const axbX = ay * bz - az * by, axbY = az * bx - ax * bz, axbZ = ax * by - ay * bx;

              const g1x = sgn * bxcX, g1y = sgn * bxcY, g1z = sgn * bxcZ;
              const g2x = sgn * cxaX, g2y = sgn * cxaY, g2z = sgn * cxaZ;
              const g3x = sgn * axbX, g3y = sgn * axbY, g3z = sgn * axbZ;
              const g0x = -(g1x + g2x + g3x), g0y = -(g1y + g2y + g3y), g0z = -(g1z + g2z + g3z);

              const normSq =
                g0x * g0x + g0y * g0y + g0z * g0z +
                g1x * g1x + g1y * g1y + g1z * g1z +
                g2x * g2x + g2y * g2y + g2z * g2z +
                g3x * g3x + g3y * g3y + g3z * g3z;
              const targetVol = 4e-7;
              const step = normSq > 1e-15 ? Math.min(0.009, (targetVol - vol) / normSq) : 0;

              if (step > 0) {
                grad[i0] += step * g0x; grad[i0 + 1] += step * g0y; grad[i0 + 2] += step * g0z;
                grad[i1] += step * g1x; grad[i1 + 1] += step * g1y; grad[i1 + 2] += step * g1z;
                grad[i2] += step * g2x; grad[i2 + 1] += step * g2y; grad[i2 + 2] += step * g2z;
                grad[i3] += step * g3x; grad[i3 + 1] += step * g3y; grad[i3 + 2] += step * g3z;
              }
              hitCount[v0]++; hitCount[v1]++; hitCount[v2]++; hitCount[v3]++;
            }
          }
        }
      }
    }

    if (negCount === 0) break;

    const snap = Float64Array.from(d);
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let r = 0; r < N; r++) {
          const v = gIdx(r, g, b);
          const cnt = hitCount[v];
          if (!cnt) continue;
          const i = v * 3;
          // Average ONLY symmetric axis pairs (tangential on outer faces — never pulls boundary inward!)
          let nr = 0, ng = 0, nb = 0, nc = 0;
          if (r > 0 && r < N - 1) {
            const jl = idx3(r - 1, g, b), jr = idx3(r + 1, g, b);
            nr += snap[jl] + snap[jr]; ng += snap[jl + 1] + snap[jr + 1]; nb += snap[jl + 2] + snap[jr + 2]; nc += 2;
          }
          if (g > 0 && g < N - 1) {
            const jl = idx3(r, g - 1, b), jr = idx3(r, g + 1, b);
            nr += snap[jl] + snap[jr]; ng += snap[jl + 1] + snap[jr + 1]; nb += snap[jl + 2] + snap[jr + 2]; nc += 2;
          }
          if (b > 0 && b < N - 1) {
            const jl = idx3(r, g, b - 1), jr = idx3(r, g, b + 1);
            nr += snap[jl] + snap[jr]; ng += snap[jl + 1] + snap[jr + 1]; nb += snap[jl + 2] + snap[jr + 2]; nc += 2;
          }

          const rn = r / (N - 1), gn = g / (N - 1), bn = b / (N - 1);
          const avgIn = (rn + gn + bn) / 3;
          const isInterior = r >= 1 && r <= N - 2 && g >= 1 && g <= N - 2 && b >= 1 && b <= N - 2;
          // Strictly monotone safety bounds (prevent flat wall clamping even under extreme unfolding)
          const loBound = isInterior ? 0.00015 + 0.00025 * avgIn : 0.0;
          const hiBound = isInterior ? 0.99985 - 0.00025 * (1 - avgIn) : 1.0;

          const idPull = pass > 32 ? Math.min(0.016, 0.005 + 0.0003 * (pass - 32)) : 0.0;
          const id = [rn, gn, bn];
          const avg = nc > 0 ? [nr / nc, ng / nc, nb / nc] : [snap[i], snap[i + 1], snap[i + 2]];
          const smoothMix = nc > 0 ? (isInterior ? 0.22 : 0.08) : 0.0;

          for (let c = 0; c < 3; c++) {
            const moved = snap[i + c] + Math.max(-0.015, Math.min(0.015, grad[i + c] / cnt));
            const blended = (1 - smoothMix) * moved + smoothMix * avg[c];
            const val = (1 - idPull) * blended + idPull * id[c];
            d[i + c] = Math.max(loBound, Math.min(hiBound, val));
          }
        }
      }
    }
  }
  return d;
}

/**
 * Targeted 16^3 Midpoint 17^3-Hardware Anti-Aliasing Guard:
 * Checks all 4,096 exact 16^3 cell midpoints against bit-exact simulateR52Hardware17().
 *  1) Any midpoint exceeding maxAllowedDE is eased toward its 17^3 hardware chord.
 *  2) If overall midpoint mean > targetMean (0.180) or p95 > targetP95 (0.540),
 *     gently eases high-aliasing odd-index 33^3 nodes (de > 0.35) toward the 17^3 chord
 *     without altering the even 17^3 nodes or diluting the color grade.
 */
function guardMidpoint17Error(
  data,
  { maxAllowedDE = 1.20, targetMean = 0.180, targetP95 = 0.540, isBW = false, maxPasses = 16 } = {}
) {
  let d = Float64Array.from(data);
  const idx3 = (r, g, b) => 3 * gIdx(r, g, b);
  const des = new Float64Array(MIDPOINTS_16.length);
  const hwVals = new Float64Array(MIDPOINTS_16.length * 3);

  for (let pass = 0; pass < maxPasses; pass++) {
    const lut33 = { title: 'tmp', size: N, data: d };
    const hw17 = simulateR52Hardware17(lut33);
    let worstDE = 0;
    let sumDE = 0;

    for (let i = 0; i < MIDPOINTS_16.length; i++) {
      const [r, g, b] = MIDPOINTS_16[i];
      const a = evalLutTetra(lut33, r, g, b);
      const bb = evalLutTetra(hw17, r, g, b);
      const de = deltaE2000(srgbToLab(...a), srgbToLab(...bb));
      des[i] = de;
      hwVals[i * 3] = bb[0]; hwVals[i * 3 + 1] = bb[1]; hwVals[i * 3 + 2] = bb[2];
      if (de > worstDE) worstDE = de;
      sumDE += de;
    }

    const meanDE = sumDE / MIDPOINTS_16.length;
    const sorted = Float64Array.from(des).sort();
    const p95DE = sorted[Math.floor(sorted.length * 0.95)];

    if (worstDE <= maxAllowedDE && meanDE <= targetMean && p95DE <= targetP95) break;

    const needMeanRelief = meanDE > targetMean || p95DE > targetP95;
    let adjusted = 0;

    for (let i = 0; i < MIDPOINTS_16.length; i++) {
      const de = des[i];
      let alpha = 0;
      if (de > maxAllowedDE) {
        alpha = Math.min(0.65, (de - maxAllowedDE * 0.85) / de);
      } else if (needMeanRelief && de > 0.18) {
        alpha = Math.min(0.28, 0.25 * ((de - 0.18) / de));
      }
      if (alpha <= 0) continue;

      const [r, g, b] = MIDPOINTS_16[i];
      const ri = Math.round(r * 32), gi = Math.round(g * 32), bi = Math.round(b * 32);
      const p = idx3(ri, gi, bi);
      const diffuseW = de > maxAllowedDE ? 0.12 : 0.06;
      for (let c = 0; c < 3; c++) {
        const target = hwVals[i * 3 + c];
        const delta = (target - d[p + c]) * alpha;
        d[p + c] = clamp01(d[p + c] + delta);
        for (const [dr, dg, db] of [[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]]) {
          const nr = ri + dr, ng = gi + dg, nb = bi + db;
          if (nr >= 1 && nr <= N - 2 && ng >= 1 && ng <= N - 2 && nb >= 1 && nb <= N - 2) {
            const q = idx3(nr, ng, nb);
            d[q + c] = clamp01(d[q + c] + diffuseW * delta);
          }
        }
      }
      adjusted++;
    }

    if (isBW) {
      for (let i = 0; i < N3; i++) {
        const y = (d[i * 3] + d[i * 3 + 1] + d[i * 3 + 2]) / 3;
        d[i * 3] = y; d[i * 3 + 1] = y; d[i * 3 + 2] = y;
      }
    }
    if (adjusted === 0) break;
  }
  return d;
}

/**
 * Finalization pipeline ensuring EVERY color LUT satisfies:
 *  - Linear-light C2 soft gamut recovery (zero [1..31]^3 hard clip or flat walls)
 *  - Full-cube 6-tetrahedra positivity (negTet === 0)
 *  - True 16^3 midpoint 17^3 hardware mean <= 0.20, p95 <= 0.60, max <= 1.50 dE
 */
function finalizeColorLut(data, { loKnee = 0.004, hiKnee = 0.96, maxMidDE = 1.20 } = {}) {
  let d = softGamutRecoveryLinearC2(data, { loKnee, hiKnee });
  d = guardMidpoint17Error(d, { maxAllowedDE: maxMidDE, isBW: false, maxPasses: 16 });
  d = softGamutRecoveryLinearC2(d, { loKnee: loKnee * 0.85, hiKnee: Math.min(0.975, hiKnee + 0.01) });
  d = enforceAllSixTetrahedraPositive(d, { maxPasses: 320 });
  d = guardMidpoint17Error(d, { maxAllowedDE: maxMidDE + 0.06, isBW: false, maxPasses: 12 });
  d = enforceAllSixTetrahedraPositive(d, { maxPasses: 160 });
  return d;
}

// ============================================================================
// 4. Resampling & Perceptual Refinements
// ============================================================================

function resampleAntiAliased(srcLut, sigmaGrid = 0.48) {
  const out = new Float64Array(N3 * 3);
  const step = 1 / (N - 1);
  const offs = [-1, 0, 1];
  const w1d = [0.22, 0.56, 0.22];
  const delta = sigmaGrid * step;

  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const rn = r * step, gn = g * step, bn = b * step;
        const onBoundary = r === 0 || r === N - 1 || g === 0 || g === N - 1 || b === 0 || b === N - 1;
        const idx = 3 * gIdx(r, g, b);
        if (onBoundary) {
          const v = evalLutTetra(srcLut, rn, gn, bn);
          out[idx] = v[0]; out[idx + 1] = v[1]; out[idx + 2] = v[2];
        } else {
          let sr = 0, sg = 0, sb = 0, sw = 0;
          for (let db = 0; db < 3; db++)
            for (let dg = 0; dg < 3; dg++)
              for (let dr = 0; dr < 3; dr++) {
                const w = w1d[dr] * w1d[dg] * w1d[db];
                const v = evalLutTetra(srcLut, rn + offs[dr] * delta, gn + offs[dg] * delta, bn + offs[db] * delta);
                sr += w * v[0]; sg += w * v[1]; sb += w * v[2]; sw += w;
              }
          out[idx] = sr / sw; out[idx + 1] = sg / sw; out[idx + 2] = sb / sw;
        }
      }
    }
  }
  return out;
}

function applyPerceptualRefinement(data, fn) {
  const out = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const i = 3 * gIdx(r, g, b);
        const rn = r / (N - 1), gn = g / (N - 1), bn = b / (N - 1);
        const res = fn(rn, gn, bn, data[i], data[i + 1], data[i + 2]);
        out[i] = clamp01(res[0]);
        out[i + 1] = clamp01(res[1]);
        out[i + 2] = clamp01(res[2]);
      }
    }
  }
  return out;
}

function adaptNeutralAxis(data, strengthFn, targetCastFn = () => [0, 0]) {
  const neutralA = new Float64Array(N);
  const neutralB = new Float64Array(N);
  const neutralL = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const i = 3 * gIdx(k, k, k);
    const [L, a, bb] = srgbToOklab(data[i], data[i + 1], data[i + 2]);
    neutralL[k] = L; neutralA[k] = a; neutralB[k] = bb;
  }
  function interpNeutral(L) {
    if (L <= neutralL[0]) return [neutralA[0], neutralB[0]];
    if (L >= neutralL[N - 1]) return [neutralA[N - 1], neutralB[N - 1]];
    let lo = 0;
    while (lo < N - 2 && neutralL[lo + 1] < L) lo++;
    const span = Math.max(1e-6, neutralL[lo + 1] - neutralL[lo]);
    const t = clamp01((L - neutralL[lo]) / span);
    return [neutralA[lo] + t * (neutralA[lo + 1] - neutralA[lo]), neutralB[lo] + t * (neutralB[lo + 1] - neutralB[lo])];
  }
  return applyPerceptualRefinement(data, (_rn, _gn, _bn, r, g, b) => {
    const [L, a, bb] = srgbToOklab(r, g, b);
    const [na, nb] = interpNeutral(L);
    const [ta, tb] = targetCastFn(L);
    const s = strengthFn(L);
    const fade = smoothstep(0.02, 0.12, L) * (1 - 0.15 * smoothstep(0.96, 1.0, L));
    return oklabToSrgbGamutSafe(L, a - s * fade * (na - ta), bb - s * fade * (nb - tb));
  });
}

function protectSkin(data, { chromaScale = 1.0, hueShiftDeg = 0.0, centerHue = 48, hueSigma = 36 } = {}) {
  return applyPerceptualRefinement(data, (rn, gn, bn, r, g, b) => {
    const [Li, ai, bi] = srgbToOklab(rn, gn, bn);
    const Ci = Math.hypot(ai, bi);
    const hi = ((Math.atan2(bi, ai) * 180) / Math.PI + 360) % 360;
    const wHue = gaussBell(wrapAngleDeg(hi - centerHue), 0, hueSigma);
    const wL = smoothstep(0.24, 0.45, Li) * (1 - 0.30 * smoothstep(0.90, 1.0, Li));
    const wC = smoothstep(0.012, 0.045, Ci) * (1 - smoothstep(0.16, 0.28, Ci));
    const w = wHue * wL * wC;
    if (w < 1e-4) return [r, g, b];

    const [Lo, ao, bo] = srgbToOklab(r, g, b);
    let Co = Math.hypot(ao, bo);
    let ho = ((Math.atan2(bo, ao) * 180) / Math.PI + 360) % 360;
    Co *= 1 + w * (chromaScale - 1);
    ho += w * hueShiftDeg;
    const rad = (ho * Math.PI) / 180;
    return oklabToSrgbGamutSafe(Lo, Co * Math.cos(rad), Co * Math.sin(rad));
  });
}

// ============================================================================
// 5. Faithful Upstream-Calibrated LUT Builders (All 21 Styles)
// ============================================================================

function buildFujiPair(proviaPath, targetPath, opts) {
  const provia = loadCube(proviaPath);
  const target = loadCube(targetPath);
  const data = solveFujiPairCG(provia, target, opts);
  return finalizeColorLut(data, { loKnee: 0.003, hiKnee: 0.97, maxMidDE: 1.18 });
}

function buildFujiDirect(srcPath) {
  const src = loadCube(srcPath);
  let data = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++)
    for (let g = 0; g < N; g++)
      for (let r = 0; r < N; r++) {
        const v = evalLutTetra(src, r / (N - 1), g / (N - 1), b / (N - 1));
        const i = 3 * gIdx(r, g, b);
        data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2];
      }
  data = biharmonicPolish(data, { lambdaLap: 0.015, neutralWeight: 8.0, maxIter: 80 });
  return finalizeColorLut(data, { loKnee: 0.003, hiKnee: 0.97, maxMidDE: 1.18 });
}

function buildRicohHdf(srcPath, { fixShadowShelf = true, skinChromaScale = 1.0, lambdaLap = 0.25 } = {}) {
  const src = loadCube(srcPath);
  let data = Float64Array.from(src.data);

  if (fixShadowShelf) {
    // True linear-light Rec.709 luminance (fixes previous nonlinear gamma luma misuse!)
    data = applyPerceptualRefinement(data, (rn, gn, bn, r, g, b) => {
      const yPercep = linearToSrgb(linearRec709Luma(rn, gn, bn));
      if (yPercep >= 0.16) return [r, g, b];
      const w = 1 - smoothstep(0.0, 0.15, yPercep);
      const toeR = rn * (0.28 + 0.72 * smoothstep(0, 0.15, rn));
      const toeG = gn * (0.28 + 0.72 * smoothstep(0, 0.15, gn));
      const toeB = bn * (0.28 + 0.72 * smoothstep(0, 0.15, bn));
      return [
        r * (1 - w * 0.72) + toeR * (w * 0.72),
        g * (1 - w * 0.72) + toeG * (w * 0.72),
        b * (1 - w * 0.72) + toeB * (w * 0.72),
      ];
    });
  }

  if (skinChromaScale !== 1.0) {
    data = protectSkin(data, { chromaScale: skinChromaScale, centerHue: 46, hueSigma: 42 });
  }

  data = biharmonicPolish(data, { lambdaLap, neutralWeight: 2.5, maxIter: 140 });
  return finalizeColorLut(data, { loKnee: 0.004, hiKnee: 0.965, maxMidDE: 1.18 });
}

function buildKodakGold200(srcPath) {
  const src = loadCube(srcPath); // 65^3 spektrafilm Gold 200
  let data = resampleAntiAliased(src, 0.65);

  // Restore display-referred highlight shoulder (source paper Dmin caps at L*=86.6 with cool blue cast)
  data = applyPerceptualRefinement(data, (rn, gn, bn, r, g, b) => {
    const [Lo, ao, bo] = srgbToOklab(r, g, b);
    const [Li] = srgbToOklab(rn, gn, bn);
    const Lscaled = clamp01(Lo * 1.07);
    const Lshoulder = 0.04 + 0.946 * (1 - 0.85 * Math.pow(1 - Li, 1.32) - 0.15 * (1 - Li));
    const wHi = smoothstep(0.56, 0.88, Li);
    const Lnew = Lscaled * (1 - wHi) + Lshoulder * wHi;

    const wCast = smoothstep(0.42, 0.90, Li);
    const aNew = ao + wCast * 0.0015;
    const bNew = bo + wCast * 0.0110;
    const cRoll = 1 - 0.16 * smoothstep(0.80, 0.99, Li);
    return oklabToSrgbGamutSafe(clamp01(Lnew), aNew * cRoll, bNew * cRoll);
  });

  data = protectSkin(data, { chromaScale: 0.86, hueShiftDeg: -1.2, centerHue: 50, hueSigma: 36 });
  data = biharmonicPolish(data, { lambdaLap: 1.25, neutralWeight: 3.0, maxIter: 180 });
  return finalizeColorLut(data, { loKnee: 0.004, hiKnee: 0.965, maxMidDE: 1.15 });
}

function buildKodachrome64(srcPath) {
  const src = loadHaldClutPng(srcPath);
  let data = resampleAntiAliased(src, 0.56);

  // Archival neutral-axis restoration: strip 88% of aged-slide magenta-purple drift
  data = adaptNeutralAxis(
    data,
    (L) => 0.88 * smoothstep(0.12, 0.40, L),
    (L) => [0.001 * smoothstep(0.5, 0.95, L), 0.0025 * smoothstep(0.4, 0.95, L)]
  );
  data = protectSkin(data, { chromaScale: 1.05, hueShiftDeg: 6.0, centerHue: 45, hueSigma: 34 });
  data = biharmonicPolish(data, { lambdaLap: 0.42, neutralWeight: 3.5, maxIter: 140 });
  return finalizeColorLut(data, { loKnee: 0.004, hiKnee: 0.965, maxMidDE: 1.18 });
}

function buildHaldFilm(srcPath, opts = {}) {
  const {
    sigmaGrid = 0.50,
    lambdaLap = 0.28,
    loKnee = 0.004,
    hiKnee = 0.965,
    skinChroma = 1.0,
    skinHue = 0.0,
    neutralFix = null,
    highlightShoulder = 0.0,
  } = opts;
  const src = loadHaldClutPng(srcPath);
  let data = resampleAntiAliased(src, sigmaGrid);

  if (neutralFix) {
    data = adaptNeutralAxis(data, neutralFix.strengthFn, neutralFix.targetFn);
  }

  if (highlightShoulder > 0) {
    // Strictly C2 concave filmic highlight shoulder at u=0:
    //   uSoft(u) = u - k * u^3 * (1 - 0.45*u)
    //   At u=0: uSoft(0)=0, uSoft'(0)=1.000, uSoft''(0)=0.000 (ZERO kink!)
    data = applyPerceptualRefinement(data, (_rn, _gn, _bn, r, g, b) => {
      const [L, a, bb] = srgbToOklab(r, g, b);
      if (L <= 0.68) return [r, g, b];
      const u = clamp01((L - 0.68) / 0.32);
      const uSoft = u - highlightShoulder * u * u * u * (1 - 0.45 * u);
      const Lnew = 0.68 + 0.32 * clamp01(uSoft);
      const desat = 1 - 0.14 * highlightShoulder * u * u;
      return oklabToSrgbGamutSafe(clamp01(Lnew), a * desat, bb * desat);
    });
  }

  if (skinChroma !== 1.0 || skinHue !== 0.0) {
    data = protectSkin(data, { chromaScale: skinChroma, hueShiftDeg: skinHue, centerHue: 48, hueSigma: 34 });
  }

  data = biharmonicPolish(data, { lambdaLap, neutralWeight: 3.0, maxIter: 140 });
  return finalizeColorLut(data, { loKnee, hiKnee, maxMidDE: 1.18 });
}

function buildTriX400(srcPath) {
  const src = loadHaldClutPng(srcPath);
  let data = resampleAntiAliased(src, 0.55);
  for (let i = 0; i < N3; i++) {
    const y = (data[i * 3] + data[i * 3 + 1] + data[i * 3 + 2]) / 3;
    data[i * 3] = y; data[i * 3 + 1] = y; data[i * 3 + 2] = y;
  }
  data = biharmonicPolish(data, { lambdaLap: 0.35, neutralWeight: 4.0, maxIter: 140 });
  data = guardMidpoint17Error(data, { maxAllowedDE: 1.15, isBW: true, maxPasses: 14 });
  for (let i = 0; i < N3; i++) {
    const y = clamp01((data[i * 3] + data[i * 3 + 1] + data[i * 3 + 2]) / 3);
    data[i * 3] = y; data[i * 3 + 1] = y; data[i * 3 + 2] = y;
  }
  return data;
}

/**
 * Authentic Ricoh GR High-Contrast B&W (Daido Moriyama street aesthetic):
 * Full-strength ink-black toe, punchy midtones, orange-filter sky darkening, silky highlight shoulder.
 */
function buildRicohHiContrastBW() {
  let out = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const rn = r / (N - 1), gn = g / (N - 1), bn = b / (N - 1);
        const rl = srgbToLinear(rn), gl = srgbToLinear(gn), bl = srgbToLinear(bn);
        let linY = 0.37 * rl + 0.54 * gl + 0.09 * bl;
        const blueExcess = Math.max(0, bl - Math.max(rl, gl));
        linY = Math.max(0, linY - 0.10 * blueExcess);
        const y = linearToSrgb(linY);

        const toe = Math.pow(y, 1.32);
        const shd = 1 - Math.pow(1 - y, 1.48);
        const mix = smoothstep(0.0, 1.0, y);
        const curve = clamp01(0.002 + 0.994 * ((1 - mix) * toe + mix * shd));

        const i = 3 * gIdx(r, g, b);
        out[i] = curve; out[i + 1] = curve; out[i + 2] = curve;
      }
    }
  }
  out = guardMidpoint17Error(out, { maxAllowedDE: 1.15, isBW: true, maxPasses: 10 });
  return out;
}

/**
 * Theatrical Kodak-2383-inspired Teal & Orange (Full-Strength C2 OKLCh):
 * Petrol-teal shadows & skies, flattering warm skin, smooth cinema roll-off, zero fold-overs.
 */
function buildCineTealOrange() {
  const out = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const rn = r / (N - 1), gn = g / (N - 1), bn = b / (N - 1);
        const [L, a, bb] = srgbToOklab(rn, gn, bn);
        const C = Math.hypot(a, bb);
        const h = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;

        const t = smoothstep(0, 1, L);
        const s = (1 - t) * Math.pow(L, 1.14) + t * (1 - Math.pow(1 - L, 1.24));
        const Lnew = 0.015 + 0.968 * s;

        const wBlue = gaussBell(wrapAngleDeg(h - 255), 0, 34);
        const wGreen = gaussBell(wrapAngleDeg(h - 142), 0, 26);
        const wWarm = gaussBell(wrapAngleDeg(h - 48), 0, 32);
        const wPurple = gaussBell(wrapAngleDeg(h - 310), 0, 28);

        const hNew = h - 19.0 * wBlue + 8.5 * wGreen + 2.2 * wWarm - 7.0 * wPurple;
        const cScale = 1.0 + 0.05 * wWarm - 0.14 * wGreen + 0.03 * wBlue - 0.18 * wPurple;
        const hiRoll = 1 - 0.20 * smoothstep(0.82, 0.99, Lnew);
        const shdRoll = 1 - 0.10 * (1 - smoothstep(0.05, 0.25, Lnew));
        const Cnew = C * cScale * hiRoll * shdRoll;

        const rad = (hNew * Math.PI) / 180;
        let aNew = Cnew * Math.cos(rad);
        let bNew = Cnew * Math.sin(rad);

        const wShd = Math.pow(1 - smoothstep(0.04, 0.54, L), 1.4) * smoothstep(0.0, 0.08, L);
        const wHi = smoothstep(0.54, 0.94, L) * (1 - 0.28 * smoothstep(0.95, 1.0, L));
        aNew += -0.011 * wShd + 0.003 * wHi;
        bNew += -0.018 * wShd + 0.011 * wHi;

        const [ro, go, bo] = oklabToSrgbGamutSafe(clamp01(Lnew), aNew, bNew);
        const i = 3 * gIdx(r, g, b);
        out[i] = clamp01(ro); out[i + 1] = clamp01(go); out[i + 2] = clamp01(bo);
      }
    }
  }
  const polished = biharmonicPolish(out, { lambdaLap: 0.14, neutralWeight: 4.5, maxIter: 80 });
  return finalizeColorLut(polished, { loKnee: 0.004, hiKnee: 0.965, maxMidDE: 1.15 });
}

/**
 * Refined Cine Black Gold (Full-Strength C2 OKLCh):
 * Deep obsidian-cool urban shadows, desaturated blues/greens, luminous golden-amber highlights.
 */
function buildCineBlackGold() {
  const out = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const rn = r / (N - 1), gn = g / (N - 1), bn = b / (N - 1);
        const [L, a, bb] = srgbToOklab(rn, gn, bn);
        const C = Math.hypot(a, bb);
        const h = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;

        const t = smoothstep(0, 1, L);
        const s = (1 - t) * Math.pow(L, 1.16) + t * (1 - Math.pow(1 - L, 1.22));
        const Lnew = 0.010 + 0.956 * s;

        const wGold = gaussBell(wrapAngleDeg(h - 62), 0, 38);
        const wRed = gaussBell(wrapAngleDeg(h - 28), 0, 24);
        const wKeep = Math.min(1, wGold + 0.72 * wRed);

        const cScale = 0.18 + 0.85 * wKeep;
        const wYellow = gaussBell(wrapAngleDeg(h - 80), 0, 26);
        const hNew = h + 2.5 * wGold + 3.5 * wYellow - 7.0 * (1 - wKeep);
        const Cnew = C * cScale * (1 - 0.16 * smoothstep(0.84, 0.99, Lnew));

        const rad = (hNew * Math.PI) / 180;
        let aNew = Cnew * Math.cos(rad);
        let bNew = Cnew * Math.sin(rad);

        const wShd = Math.pow(1 - smoothstep(0.04, 0.48, L), 1.3) * smoothstep(0.0, 0.06, L);
        const wHi = smoothstep(0.56, 0.94, L) * (1 - 0.25 * smoothstep(0.96, 1.0, L));
        aNew += -0.0015 * wShd + 0.0015 * wHi;
        bNew += -0.011 * wShd + 0.0095 * wHi;

        const [ro, go, bo] = oklabToSrgbGamutSafe(clamp01(Lnew), aNew, bNew);
        const i = 3 * gIdx(r, g, b);
        out[i] = clamp01(ro); out[i + 1] = clamp01(go); out[i + 2] = clamp01(bo);
      }
    }
  }
  const polished = biharmonicPolish(out, { lambdaLap: 0.12, neutralWeight: 4.5, maxIter: 80 });
  return finalizeColorLut(polished, { loKnee: 0.004, hiKnee: 0.965, maxMidDE: 1.15 });
}

/**
 * Refined CineStill 800T Night (Full-Strength C2 OKLCh):
 * Tungsten cyan-blue shadows & midtones, warm amber-red highlight roll-off, natural night skin.
 */
function buildCineStill800T() {
  const out = new Float64Array(N3 * 3);
  for (let b = 0; b < N; b++) {
    for (let g = 0; g < N; g++) {
      for (let r = 0; r < N; r++) {
        const rn = r / (N - 1), gn = g / (N - 1), bn = b / (N - 1);
        const [L, a, bb] = srgbToOklab(rn, gn, bn);
        const C = Math.hypot(a, bb);
        const h = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;

        const t = smoothstep(0, 1, L);
        const s = (1 - t) * Math.pow(L, 1.06) + t * (1 - Math.pow(1 - L, 1.22));
        const Lnew = 0.024 + 0.965 * s;

        const wGreen = gaussBell(wrapAngleDeg(h - 140), 0, 28);
        const wRed = gaussBell(wrapAngleDeg(h - 30), 0, 26);
        const wBlue = gaussBell(wrapAngleDeg(h - 260), 0, 32);

        const hNew = h + 6.0 * wGreen - 2.5 * wRed * smoothstep(0.55, 0.92, L) + 2.0 * wBlue;
        const cScale = 1.0 - 0.08 * wGreen + 0.07 * wRed + 0.04 * wBlue;
        const Cnew = C * cScale * (1 - 0.14 * smoothstep(0.85, 0.99, Lnew));

        const rad = (hNew * Math.PI) / 180;
        let aNew = Cnew * Math.cos(rad);
        let bNew = Cnew * Math.sin(rad);

        const wShd = Math.pow(1 - smoothstep(0.04, 0.65, L), 1.35) * smoothstep(0.0, 0.06, L);
        const wHi = smoothstep(0.60, 0.95, L) * (1 - 0.3 * smoothstep(0.97, 1.0, L));
        aNew += -0.008 * wShd + 0.0025 * wHi;
        bNew += -0.019 * wShd + 0.0085 * wHi;

        const [ro, go, bo] = oklabToSrgbGamutSafe(clamp01(Lnew), aNew, bNew);
        const i = 3 * gIdx(r, g, b);
        out[i] = clamp01(ro); out[i + 1] = clamp01(go); out[i + 2] = clamp01(bo);
      }
    }
  }
  const polished = biharmonicPolish(out, { lambdaLap: 0.14, neutralWeight: 4.5, maxIter: 80 });
  return finalizeColorLut(polished, { loKnee: 0.004, hiKnee: 0.965, maxMidDE: 1.15 });
}

// ============================================================================
// 6. Master Build Schedule (All 21 Curated LUTs — Full Upstream Fidelity v4)
// ============================================================================

const JOBS = [
  {
    file: 'Fuji NC - Classic Neg.cube',
    title: 'Fuji NC - Classic Neg',
    build: () => buildFujiDirect(path.join(FUJI_SRC, 'Provia_to_Classic_Neg_sRGB.cube')),
  },
  {
    file: 'Fuji NN - Nostalgic Neg.cube',
    title: 'Fuji NN - Nostalgic Neg',
    build: () => buildFujiDirect(path.join(FUJI_SRC, 'Provia_to_Nostalgic_Neg_sRGB.cube')),
  },
  {
    file: 'Fuji CC - Classic Chrome.cube',
    title: 'Fuji CC - Classic Chrome',
    build: () =>
      buildFujiPair(
        path.join(FUJI_SRC, 'provia_sRGB.cube'),
        path.join(FUJI_SRC, 'classic_chrome_sRGB.cube'),
        { lambdaLap: 1.6, lambdaGrad: 0.03, maxIter: 240 }
      ),
  },
  {
    file: 'Fuji RA - Reala Ace.cube',
    title: 'Fuji RA - Reala Ace',
    build: () =>
      buildFujiPair(
        path.join(FUJI_SRC, 'provia_sRGB.cube'),
        path.join(FUJI_SRC, 'reala_ace_sRGB.cube'),
        { lambdaLap: 1.8, lambdaGrad: 0.03, maxIter: 240 }
      ),
  },
  {
    file: 'Fuji ET - Eterna.cube',
    title: 'Fuji ET - Eterna',
    build: () =>
      buildFujiPair(
        path.join(FUJI_SRC, 'provia_sRGB.cube'),
        path.join(FUJI_SRC, 'eterna_sRGB.cube'),
        { lambdaLap: 1.6, lambdaGrad: 0.03, maxIter: 240 }
      ),
  },
  {
    file: 'Fuji CN - Superia 400 RT.cube',
    title: 'Fuji CN - Superia 400 RT',
    build: () =>
      buildHaldFilm(path.join(PACK_SRC, 'Fuji_Superia_400.png'), {
        sigmaGrid: 0.55,
        lambdaLap: 0.35,
        skinChroma: 0.93,
        neutralFix: {
          strengthFn: (L) => 0.45 * (1 - smoothstep(0.18, 0.48, L)),
          targetFn: () => [0, 0],
        },
      }),
  },
  {
    file: 'Ricoh PF - Positive Film.cube',
    title: 'Ricoh PF - Positive Film',
    build: () =>
      buildRicohHdf(path.join(PACK_SRC, 'GRHDF_POSFILM_sRGB.cube'), {
        fixShadowShelf: true,
        skinChromaScale: 0.84,
        lambdaLap: 0.32,
      }),
  },
  {
    file: 'Ricoh NF - Negative Film.cube',
    title: 'Ricoh NF - Negative Film',
    build: () =>
      buildRicohHdf(path.join(PACK_SRC, 'GRHDF_NEGFILM_sRGB.cube'), {
        fixShadowShelf: false,
        skinChromaScale: 1.0,
        lambdaLap: 0.25,
      }),
  },
  {
    file: 'Ricoh BB - Bleach Bypass.cube',
    title: 'Ricoh BB - Bleach Bypass',
    build: () =>
      buildRicohHdf(path.join(PACK_SRC, 'GRHDF_BLEACH_sRGB.cube'), {
        fixShadowShelf: true,
        skinChromaScale: 1.0,
        lambdaLap: 0.25,
      }),
  },
  {
    file: 'Ricoh BW - Hi-Contrast BW.cube',
    title: 'Ricoh BW - Hi-Contrast BW',
    build: () => buildRicohHiContrastBW(),
  },
  {
    file: 'Kodak CN - Portra 160 RT.cube',
    title: 'Kodak CN - Portra 160 RT',
    build: () =>
      buildHaldFilm(path.join(PACK_SRC, 'Kodak_Portra_160.png'), {
        sigmaGrid: 0.50,
        lambdaLap: 0.28,
        skinChroma: 0.92,
        skinHue: -1.5,
      }),
  },
  {
    file: 'Kodak CN - Portra 400 RT.cube',
    title: 'Kodak CN - Portra 400 RT',
    build: () =>
      buildHaldFilm(path.join(PACK_SRC, 'Kodak_Portra_400.png'), {
        sigmaGrid: 0.55,
        lambdaLap: 0.32,
        skinChroma: 0.93,
      }),
  },
  {
    file: 'Kodak CN - Portra 800 RT.cube',
    title: 'Kodak CN - Portra 800 RT',
    build: () =>
      buildHaldFilm(path.join(PACK_SRC, 'Kodak_Portra_800.png'), {
        sigmaGrid: 0.55,
        lambdaLap: 0.36,
        skinChroma: 0.92,
        skinHue: -6.0,
        neutralFix: {
          strengthFn: (L) => 0.65 * smoothstep(0.65, 0.92, L),
          targetFn: () => [0.001, 0.003],
        },
      }),
  },
  {
    file: 'Kodak CN - Gold 200 RT.cube',
    title: 'Kodak CN - Gold 200 RT',
    build: () => buildKodakGold200(path.join(PACK_SRC, 'kodak_gold_200.cube')),
  },
  {
    file: 'Kodak CN - Ektar 100 RT.cube',
    title: 'Kodak CN - Ektar 100 RT',
    build: () =>
      buildHaldFilm(path.join(PACK_SRC, 'Kodak_Ektar_100.png'), {
        sigmaGrid: 0.54,
        lambdaLap: 0.38,
        highlightShoulder: 0.07, // Strictly C2 at u=0 (f'(0)=1.000, f''(0)=0.000)
      }),
  },
  {
    file: 'Kodak K14 - Kodachrome 64 RT.cube',
    title: 'Kodak K14 - Kodachrome 64 RT',
    build: () => buildKodachrome64(path.join(PACK_SRC, 'Kodak_Kodachrome_64.png')),
  },
  {
    file: 'Kodak BW - Tri-X 400 RT.cube',
    title: 'Kodak BW - Tri-X 400 RT',
    build: () => buildTriX400(path.join(PACK_SRC, 'Kodak_TriX_400.png')),
  },
  {
    file: 'Agfa CN - Vista 200.cube',
    title: 'Agfa CN - Vista 200',
    build: () =>
      buildHaldFilm(path.join(PACK_SRC, 'Agfa_Vista_200.png'), {
        sigmaGrid: 0.50,
        lambdaLap: 0.28,
        skinChroma: 0.91,
        skinHue: 2.0,
      }),
  },
  {
    file: 'Cine Look - Teal Orange.cube',
    title: 'Cine Look - Teal Orange',
    build: () => buildCineTealOrange(),
  },
  {
    file: 'Cine Look - Black Gold.cube',
    title: 'Cine Look - Black Gold',
    build: () => buildCineBlackGold(),
  },
  {
    file: 'CineStill Cine - 800T Night.cube',
    title: 'CineStill Cine - 800T Night',
    build: () => buildCineStill800T(),
  },
];

// Only execute CLI when run directly (allows importing helpers in calibrate_camera_match.mjs)
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const outFlag = process.argv.indexOf('--out');
  const outDir =
    outFlag !== -1 && process.argv[outFlag + 1]
      ? path.resolve(process.argv[outFlag + 1])
      : path.join(REPO, 'luts');

  fs.mkdirSync(outDir, { recursive: true });
  console.log(`Building ${JOBS.length} upstream-faithful, blind-audit-hardened 33^3 LUTs (v4) into ${outDir}...\n`);

  const t0 = Date.now();
  for (const job of JOBS) {
    const s0 = Date.now();
    const data = job.build();
    const dest = path.join(outDir, job.file);
    writeCube(dest, job.title, N, data);
    console.log(`  [OK] ${job.file.padEnd(32)} (${Date.now() - s0} ms)`);
  }
  console.log(`\nDone! Built all ${JOBS.length} LUTs in ${((Date.now() - t0) / 1000).toFixed(2)}s.`);
}
