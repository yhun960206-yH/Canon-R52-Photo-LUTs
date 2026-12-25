/**
 * Core Color Science, .cube 3D LUT, HaldCLUT PNG, Full-Cube 6-Tetrahedra
 * Orientation Audit, and Bit-Exact Canon R5II (R52-Setsuna colour.c / cube.c)
 * Hardware Pipeline Simulation Library.
 *
 * Zero external dependencies — runs on standard Node.js (v18+).
 */

import fs from 'node:fs';
import zlib from 'node:zlib';

// ============================================================================
// 1. Color Space Conversions (sRGB <-> Linear <-> XYZ D65 <-> CIE Lab <-> OKLab)
// ============================================================================

export function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function srgbToLinear(c) {
  const x = clamp01(c);
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c) {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** True linear-light Rec.709 / sRGB luminance Y in [0, 1]. */
export function linearRec709Luma(r, g, b) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function srgbToXyz(r, g, b) {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);
  const x = 0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.0721750 * bl;
  const z = 0.0193339 * rl + 0.1191920 * gl + 0.9503041 * bl;
  return [x, y, z];
}

export function xyzToLab(x, y, z) {
  const xn = 0.95047, yn = 1.00000, zn = 1.08883;
  const f = (t) => (t > 0.008856451679 ? Math.cbrt(t) : (903.296296296 * t + 16) / 116);
  const fx = f(x / xn), fy = f(y / yn), fz = f(z / zn);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function srgbToLab(r, g, b) {
  const [x, y, z] = srgbToXyz(r, g, b);
  return xyzToLab(x, y, z);
}

export function labToLch(L, a, b) {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return [L, C, h];
}

export function srgbToOklab(r, g, b) {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);
  const l = 0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl;
  const m = 0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl;
  const s = 0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl;
  const l_ = Math.cbrt(Math.max(0, l));
  const m_ = Math.cbrt(Math.max(0, m));
  const s_ = Math.cbrt(Math.max(0, s));
  return [
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
  ];
}

export function oklabToLinearRgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

export function oklabToSrgb(L, a, b) {
  const [rl, gl, bl] = oklabToLinearRgb(L, a, b);
  return [linearToSrgb(rl), linearToSrgb(gl), linearToSrgb(bl)];
}

/**
 * CIEDE2000 color difference formula (Sharma, Wu, Dalal 2005).
 */
export function deltaE2000(lab1, lab2) {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;
  const deg = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = 0.5 * (C1 + C2);
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + 6103515625)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h1p = C1p === 0 ? 0 : ((Math.atan2(b1, a1p) * 180) / Math.PI + 360) % 360;
  const h2p = C2p === 0 ? 0 : ((Math.atan2(b2, a2p) * 180) / Math.PI + 360) % 360;

  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    const dh = h2p - h1p;
    if (Math.abs(dh) <= 180) dhp = dh;
    else if (dh > 180) dhp = dh - 360;
    else dhp = dh + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * 0.5) * deg);

  const Lbarp = 0.5 * (L1 + L2);
  const Cbarp = 0.5 * (C1p + C2p);
  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbarp = 0.5 * (h1p + h2p);
    else if (h1p + h2p < 360) hbarp = 0.5 * (h1p + h2p + 360);
    else hbarp = 0.5 * (h1p + h2p - 360);
  }

  const T =
    1 -
    0.17 * Math.cos((hbarp - 30) * deg) +
    0.24 * Math.cos((2 * hbarp) * deg) +
    0.32 * Math.cos((3 * hbarp + 6) * deg) -
    0.20 * Math.cos((4 * hbarp - 63) * deg);

  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + 6103515625));
  const L50 = Lbarp - 50;
  const SL = 1 + (0.015 * L50 * L50) / Math.sqrt(20 + L50 * L50);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(2 * dTheta * deg) * RC;

  const tL = dLp / SL;
  const tC = dCp / SC;
  const tH = dHp / SH;
  return Math.sqrt(tL * tL + tC * tC + tH * tH + RT * tC * tH);
}

export function hueDiffDeg(h1, h2) {
  return ((h2 - h1 + 540) % 360) - 180;
}

// ============================================================================
// 2. 3D .cube LUT Reader, Writer, Tetrahedral Interpolator & 6-Tet Audit
// ============================================================================

/**
 * Exact replica of R52-Setsuna cube.c L25-51 decimal -> Q20 conversion
 * (truncation toward zero via sequential /10 integer division, then saturated to [0, PLUT_Q]).
 */
export function cubeDecimalToQ20(token) {
  const s = token.trim();
  let i = 0;
  let neg = false;
  if (s[i] === '-' || s[i] === '+') { neg = s[i] === '-'; i++; }
  let point = false, seen = false, exp = 0, kept = 0;
  let digits = 0n;
  for (; i < s.length; i++) {
    const ch = s[i];
    if (ch === '.' && !point) { point = true; continue; }
    if (ch < '0' || ch > '9') break;
    seen = true;
    if (digits === 0n && ch === '0') { if (point) exp--; continue; }
    if (kept < 9) { digits = digits * 10n + BigInt(ch.charCodeAt(0) - 48); kept++; if (point) exp--; }
    else if (!point) exp++;
  }
  if (!seen) return 0;
  if (s[i] === 'e' || s[i] === 'E') {
    i++;
    let minus = false, e = 0;
    if (s[i] === '+' || s[i] === '-') { minus = s[i] === '-'; i++; }
    while (i < s.length && s[i] >= '0' && s[i] <= '9') {
      if (e < 1000) e = e * 10 + (s.charCodeAt(i) - 48);
      i++;
    }
    exp += minus ? -e : e;
  }
  let q = digits * 1048576n;
  if (exp > 0) {
    while (exp-- > 0 && q < 16777216n) q *= 10n;
  } else {
    while (exp++ < 0 && q > 0n) q = q / 10n; // exact integer truncation toward zero (cube.c L48)
  }
  if (q > 16777216n) q = 16777216n;
  const signed = neg ? -Number(q) : Number(q);
  return signed <= 0 ? 0 : signed >= 1048576 ? 1048576 : signed;
}

export function loadCube(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const lines = text.split(/\r?\n/);
  let size = 0;
  let title = '';
  let domainMin = [0, 0, 0];
  let domainMax = [1, 1, 1];
  const values = [];
  const q20Values = [];
  let hasBom = text.charCodeAt(0) === 0xfeff;
  let hasCrlf = text.includes('\r\n');
  let outOfRangeCount = 0;
  let nanCount = 0;

  for (let raw of lines) {
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('TITLE')) {
      const m = line.match(/^TITLE\s+"?(.*?)"?$/);
      if (m) title = m[1];
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = parseInt(line.split(/\s+/)[1], 10);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      domainMin = line.split(/\s+/).slice(1, 4).map(Number);
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      domainMax = line.split(/\s+/).slice(1, 4).map(Number);
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]), g = Number(parts[1]), b = Number(parts[2]);
      if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) nanCount++;
      if (r < 0 || r > 1 || g < 0 || g > 1 || b < 0 || b > 1) outOfRangeCount++;
      values.push(r, g, b);
      q20Values.push(cubeDecimalToQ20(parts[0]), cubeDecimalToQ20(parts[1]), cubeDecimalToQ20(parts[2]));
    }
  }
  const expected = size * size * size * 3;
  if (size <= 0 || values.length !== expected) {
    throw new Error(`Invalid CUBE ${filePath}: size=${size}, values=${values.length / 3}`);
  }
  return {
    title,
    size,
    domainMin,
    domainMax,
    data: new Float64Array(values),
    q20: Int32Array.from(q20Values),
    meta: { hasBom, hasCrlf, outOfRangeCount, nanCount },
  };
}

export function writeCube(filePath, title, size, data) {
  const lines = [
    `TITLE "${title}"`,
    `LUT_3D_SIZE ${size}`,
    'DOMAIN_MIN 0 0 0',
    'DOMAIN_MAX 1 1 1',
  ];
  const n3 = size * size * size;
  for (let i = 0; i < n3; i++) {
    const r = clamp01(data[i * 3]).toFixed(6);
    const g = clamp01(data[i * 3 + 1]).toFixed(6);
    const b = clamp01(data[i * 3 + 2]).toFixed(6);
    lines.push(`${r} ${g} ${b}`);
  }
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'ascii');
}

export function evalLutTetra(lut, r, g, b) {
  const n = lut.size;
  const d = lut.data;
  const nm1 = n - 1;
  const rx = clamp01(r) * nm1;
  const gx = clamp01(g) * nm1;
  const bx = clamp01(b) * nm1;
  const r0 = Math.min(Math.floor(rx), n - 2);
  const g0 = Math.min(Math.floor(gx), n - 2);
  const b0 = Math.min(Math.floor(bx), n - 2);
  const fr = rx - r0;
  const fg = gx - g0;
  const fb = bx - b0;

  const idx = (ri, gi, bi) => 3 * (ri + n * (gi + n * bi));
  const i000 = idx(r0, g0, b0);
  const i111 = idx(r0 + 1, g0 + 1, b0 + 1);

  let c1, c2, w1, w2, w3;
  if (fr >= fg) {
    if (fg >= fb) {
      c1 = idx(r0 + 1, g0, b0); c2 = idx(r0 + 1, g0 + 1, b0);
      w1 = fr - fg; w2 = fg - fb; w3 = fb;
    } else if (fr >= fb) {
      c1 = idx(r0 + 1, g0, b0); c2 = idx(r0 + 1, g0, b0 + 1);
      w1 = fr - fb; w2 = fb - fg; w3 = fg;
    } else {
      c1 = idx(r0, g0, b0 + 1); c2 = idx(r0 + 1, g0, b0 + 1);
      w1 = fb - fr; w2 = fr - fg; w3 = fg;
    }
  } else {
    if (fb > fg) {
      c1 = idx(r0, g0, b0 + 1); c2 = idx(r0, g0 + 1, b0 + 1);
      w1 = fb - fg; w2 = fg - fr; w3 = fr;
    } else if (fb > fr) {
      c1 = idx(r0, g0 + 1, b0); c2 = idx(r0, g0 + 1, b0 + 1);
      w1 = fg - fb; w2 = fb - fr; w3 = fr;
    } else {
      c1 = idx(r0, g0 + 1, b0); c2 = idx(r0 + 1, g0 + 1, b0);
      w1 = fg - fr; w2 = fr - fb; w3 = fb;
    }
  }
  const w0 = 1 - w1 - w2 - w3;
  return [
    w0 * d[i000] + w1 * d[c1] + w2 * d[c2] + w3 * d[i111],
    w0 * d[i000 + 1] + w1 * d[c1 + 1] + w2 * d[c2 + 1] + w3 * d[i111 + 1],
    w0 * d[i000 + 2] + w1 * d[c1 + 2] + w2 * d[c2 + 2] + w3 * d[i111 + 2],
  ];
}

// The 6 Kuhn/Freudenthal tetrahedra per unit cell: [v1Off, v2Off, permSign]
// v0 = (0,0,0), v3 = (1,1,1)
export const KUHN_TETS = [
  [[1, 0, 0], [1, 1, 0], +1], // R -> G -> B (even)
  [[1, 0, 0], [1, 0, 1], -1], // R -> B -> G (odd)
  [[0, 0, 1], [1, 0, 1], +1], // B -> R -> G (even)
  [[0, 0, 1], [0, 1, 1], -1], // B -> G -> R (odd)
  [[0, 1, 0], [0, 1, 1], +1], // G -> B -> R (even)
  [[0, 1, 0], [1, 1, 0], -1], // G -> R -> B (odd)
];

/**
 * Full-cube 6-tetrahedra oriented volume check across ALL (N-1)^3 * 6 simplices
 * (196,608 simplices for a 33^3 LUT).
 * Returns counts of strictly negative (folded) and zero/degenerate simplices.
 */
export function auditSixTetrahedra(lut) {
  const n = lut.size;
  const d = lut.data;
  const idx = (r, g, b) => 3 * (r + n * (g + n * b));
  let total = 0, negTet = 0, degTet = 0;
  let minVol = Infinity;

  for (let b = 0; b < n - 1; b++) {
    for (let g = 0; g < n - 1; g++) {
      for (let r = 0; r < n - 1; r++) {
        const i0 = idx(r, g, b);
        const i3 = idx(r + 1, g + 1, b + 1);
        for (let t = 0; t < 6; t++) {
          const [o1, o2, sgn] = KUHN_TETS[t];
          const i1 = idx(r + o1[0], g + o1[1], b + o1[2]);
          const i2 = idx(r + o2[0], g + o2[1], b + o2[2]);
          const e1x = d[i1] - d[i0], e1y = d[i1 + 1] - d[i0 + 1], e1z = d[i1 + 2] - d[i0 + 2];
          const e2x = d[i2] - d[i1], e2y = d[i2 + 1] - d[i1 + 1], e2z = d[i2 + 2] - d[i1 + 2];
          const e3x = d[i3] - d[i2], e3y = d[i3 + 1] - d[i2 + 1], e3z = d[i3 + 2] - d[i2 + 2];
          const det =
            e1x * (e2y * e3z - e2z * e3y) -
            e1y * (e2x * e3z - e2z * e3x) +
            e1z * (e2x * e3y - e2y * e3x);
          const vol = sgn * det;
          total++;
          if (vol < minVol) minVol = vol;
          if (vol < -1e-10) negTet++;
          else if (vol <= 1e-10) degTet++;
        }
      }
    }
  }
  return { total, negTet, degTet, minVol };
}

export function isMonochromeLut(lut) {
  const testRed = evalLutTetra(lut, 0.9, 0.2, 0.2);
  const testGreen = evalLutTetra(lut, 0.2, 0.9, 0.2);
  const testBlue = evalLutTetra(lut, 0.2, 0.3, 0.9);
  return (
    Math.max(Math.abs(testRed[0] - testRed[1]), Math.abs(testRed[1] - testRed[2])) < 0.02 &&
    Math.max(Math.abs(testGreen[0] - testGreen[1]), Math.abs(testGreen[1] - testGreen[2])) < 0.02 &&
    Math.max(Math.abs(testBlue[0] - testBlue[1]), Math.abs(testBlue[1] - testBlue[2])) < 0.02
  );
}

// ============================================================================
// 3. Minimal Zero-Dependency PNG Decoder & Encoder + HaldCLUT Decoder
// ============================================================================

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }
  if (bitDepth !== 8 && bitDepth !== 16) throw new Error(`Unsupported bitDepth ${bitDepth}`);
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 6 ? 4 : 0;
  if (!channels) throw new Error(`Unsupported colorType ${colorType}`);
  const bpp = channels * (bitDepth / 8);
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const out = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[srcOff + x];
      const a = x >= bpp ? out[dstOff + x - bpp] : 0;
      const b = y > 0 ? out[dstOff - stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[dstOff - stride + x - bpp] : 0;
      let val;
      if (filter === 0) val = v;
      else if (filter === 1) val = (v + a) & 255;
      else if (filter === 2) val = (v + b) & 255;
      else if (filter === 3) val = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) val = (v + paeth(a, b, c)) & 255;
      else throw new Error(`Unknown PNG filter ${filter}`);
      out[dstOff + x] = val;
    }
  }
  return { width, height, bitDepth, colorType, channels, data: out };
}

export function loadHaldClutPng(filePath) {
  const png = decodePng(filePath);
  const level = Math.round(Math.cbrt(png.width));
  if (level * level * level !== png.width || png.width !== png.height) {
    throw new Error(`Not a valid square HaldCLUT: ${png.width}x${png.height}`);
  }
  const size = level * level;
  const n3 = size * size * size;
  const data = new Float64Array(n3 * 3);
  const scale = png.bitDepth === 16 ? 1 / 65535 : 1 / 255;
  const ch = png.channels;
  if (png.bitDepth === 8) {
    for (let i = 0; i < n3; i++) {
      const p = i * ch;
      if (ch === 1) {
        const v = png.data[p] * scale;
        data[i * 3] = v; data[i * 3 + 1] = v; data[i * 3 + 2] = v;
      } else {
        data[i * 3] = png.data[p] * scale;
        data[i * 3 + 1] = png.data[p + 1] * scale;
        data[i * 3 + 2] = png.data[p + 2] * scale;
      }
    }
  } else {
    for (let i = 0; i < n3; i++) {
      const p = i * ch * 2;
      if (ch === 1) {
        const v = ((png.data[p] << 8) | png.data[p + 1]) * scale;
        data[i * 3] = v; data[i * 3 + 1] = v; data[i * 3 + 2] = v;
      } else {
        data[i * 3] = ((png.data[p] << 8) | png.data[p + 1]) * scale;
        data[i * 3 + 1] = ((png.data[p + 2] << 8) | png.data[p + 3]) * scale;
        data[i * 3 + 2] = ((png.data[p + 4] << 8) | png.data[p + 5]) * scale;
      }
    }
  }
  return { title: filePath, size, domainMin: [0, 0, 0], domainMax: [1, 1, 1], data };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

export function encodePngRgb(filePath, width, height, rgbUint8) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const stride = width * 3;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgbUint8.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  const out = Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, out);
}

// ============================================================================
// 4. Bit-Exact Canon R5II (R52-Setsuna colour.c + cube.c) 17^3 Hardware Simulator
// ============================================================================

const PLUT_Q = 1048576;

function clipQ(x) {
  return x < 0 ? 0 : x > PLUT_Q ? PLUT_Q : x | 0;
}

function roundedDiv(x, d) {
  return x >= 0 ? Math.trunc((x + Math.trunc(d / 2)) / d) : -Math.trunc((-x + Math.trunc(d / 2)) / d);
}

function bound(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

/**
 * Simulated non-identity Canon Standard-like 17^3 baseline Picture Style
 * (moderate S-curve contrast + subtle +8% chroma boost) for stress testing
 * R52-Setsuna photo_transform() under realistic non-identity photo.baseline.
 */
export function simulatedCanonStandardBaseline(r, g, b) {
  const [L, a, bb] = srgbToOklab(r, g, b);
  const t = L * L * (3 - 2 * L);
  const Lstd = clamp01(0.92 * L + 0.08 * t + 0.015 * Math.sin(Math.PI * L));
  return oklabToSrgb(Lstd, a * 1.08, bb * 1.08);
}

/**
 * Bit-exact simulation of R52-Setsuna/project/v72_dgo_rc2_15/colour.c + cube.c:
 *  - Uses cube.c Q20 truncation-toward-zero table (lut33.q20 when available)
 *  - Encodes baseline 17^3 nodes on exact /1024 YCbCr scale (matching y << 10 in colour.c)
 *  - Executes integer BT.601 decode, Q20 tetrahedral sample(), and delta YCbCr update
 *  - Decodes back on exact /1024 scale matching colour.c L37-41
 *
 * Optional baselineFn(r,g,b) -> [r,g,b] allows simulating non-identity photo.baseline.
 */
export function simulateR52Hardware17(lut33, baselineFn = null) {
  const n = lut33.size;
  let qData;
  if (lut33.q20 && lut33.q20.length === n * n * n * 3) {
    qData = lut33.q20;
  } else {
    qData = new Int32Array(n * n * n * 3);
    for (let i = 0; i < qData.length; i++) {
      // Match cube.c L48 truncation toward zero
      qData[i] = clipQ(Math.trunc(clamp01(lut33.data[i]) * PLUT_Q));
    }
  }

  function sampleQ(rgb) {
    const lo = [0, 0, 0], f = [0, 0, 0], axis = [0, 1, 2], v = [0, 0, 0, 0];
    for (let j = 0; j < 3; j++) {
      const x = rgb[j] * (n - 1);
      const k = Math.floor(x / PLUT_Q);
      lo[j] = k >= n - 1 ? n - 2 : k;
      f[j] = x - lo[j] * PLUT_Q;
    }
    for (let i = 0; i < 2; i++) {
      for (let j = i + 1; j < 3; j++) {
        if (f[axis[j]] > f[axis[i]]) {
          const tmp = axis[i]; axis[i] = axis[j]; axis[j] = tmp;
        }
      }
    }
    const p = [lo[0], lo[1], lo[2]];
    v[0] = 3 * (p[0] + n * (p[1] + n * p[2]));
    for (let j = 0; j < 3; j++) {
      p[axis[j]]++;
      v[j + 1] = 3 * (p[0] + n * (p[1] + n * p[2]));
    }
    const w = [f[axis[0]] - f[axis[1]], f[axis[1]] - f[axis[2]], f[axis[2]]];
    const res = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const b0 = qData[v[0] + c];
      let s = b0 * PLUT_Q;
      for (let j = 0; j < 3; j++) s += (qData[v[j + 1] + c] - b0) * w[j];
      res[c] = clipQ(Math.trunc(s / PLUT_Q));
    }
    return res;
  }

  const out17 = new Float64Array(17 * 17 * 17 * 3);
  for (let bi = 0; bi < 17; bi++) {
    for (let gi = 0; gi < 17; gi++) {
      for (let ri = 0; ri < 17; ri++) {
        const [rIn, gIn, bIn] = baselineFn
          ? baselineFn(ri / 16, gi / 16, bi / 16)
          : [ri / 16, gi / 16, bi / 16];

        // Exact /1024 YCbCr encoding matching colour.c (y << 10 == y * 1024 / 1048576 = y / 1024)
        let y = bound(Math.round((0.299 * rIn + 0.587 * gIn + 0.114 * bIn) * 1024), 0, 1023);
        let cb = bound(Math.round((-0.168736 * rIn - 0.331264 * gIn + 0.5 * bIn) * 1024), -512, 511);
        let cr = bound(Math.round((0.5 * rIn - 0.418688 * gIn - 0.081312 * bIn) * 1024), -512, 511);

        // Exact colour.c L37-41 integer forward decode
        const rgb = [
          clipQ(y * 1024 + Math.trunc((5743 * cr) / 4)),
          clipQ(y * 1024 - Math.trunc((1410 * cb + 2925 * cr) / 4)),
          clipQ(y * 1024 + Math.trunc((7258 * cb) / 4)),
        ];
        const target = sampleQ(rgb);
        const dr = target[0] - rgb[0];
        const dg = target[1] - rgb[1];
        const db = target[2] - rgb[2];
        // Exact colour.c L52-55 delta update
        y = bound(y + roundedDiv(612 * dr + 1202 * dg + 233 * db, 2097152), 0, 1023);
        cb = bound(cb + roundedDiv(-346 * dr - 678 * dg + 1024 * db, 2097152), -512, 511);
        cr = bound(cr + roundedDiv(1024 * dr - 857 * dg - 167 * db, 2097152), -512, 511);

        // Exact /1024 decode back to sRGB (consistent with colour.c L37-41)
        const rOut = clipQ(y * 1024 + Math.trunc((5743 * cr) / 4)) / PLUT_Q;
        const gOut = clipQ(y * 1024 - Math.trunc((1410 * cb + 2925 * cr) / 4)) / PLUT_Q;
        const bOut = clipQ(y * 1024 + Math.trunc((7258 * cb) / 4)) / PLUT_Q;
        const idx = 3 * (ri + 17 * (gi + 17 * bi));
        out17[idx] = clamp01(rOut);
        out17[idx + 1] = clamp01(gOut);
        out17[idx + 2] = clamp01(bOut);
      }
    }
  }
  return { title: lut33.title + ' [R52-17^3]', size: 17, domainMin: [0, 0, 0], domainMax: [1, 1, 1], data: out17 };
}

// ============================================================================
// 5. Standard Reference Patch Suites & True Non-Shared 17^3 Midpoint Grid
// ============================================================================

/** Exact 16^3 = 4,096 cell midpoints ((r+0.5)/16, (g+0.5)/16, (b+0.5)/16) — maximal 17^3 interpolation stress. */
export const MIDPOINTS_16 = (() => {
  const pts = [];
  for (let b = 0; b < 16; b++)
    for (let g = 0; g < 16; g++)
      for (let r = 0; r < 16; r++)
        pts.push([(r + 0.5) / 16, (g + 0.5) / 16, (b + 0.5) / 16]);
  return pts;
})();

/** Off-lattice non-shared points (guaranteed off both 17^3 and 33^3 grids). */
export const OFF_LATTICE_PTS = (() => {
  const pts = [];
  for (let b = 0; b < 11; b++)
    for (let g = 0; g < 11; g++)
      for (let r = 0; r < 11; r++)
        pts.push([(r + 0.27) / 11.13, (g + 0.41) / 11.13, (b + 0.63) / 11.13]);
  return pts;
})();

export const COLORCHECKER_24 = [
  ['Dark Skin', 115 / 255, 82 / 255, 68 / 255],
  ['Light Skin', 194 / 255, 150 / 255, 130 / 255],
  ['Blue Sky', 98 / 255, 122 / 255, 157 / 255],
  ['Foliage', 87 / 255, 108 / 255, 67 / 255],
  ['Blue Flower', 133 / 255, 128 / 255, 177 / 255],
  ['Bluish Green', 103 / 255, 189 / 255, 170 / 255],
  ['Orange', 214 / 255, 126 / 255, 44 / 255],
  ['Purplish Blue', 80 / 255, 91 / 255, 166 / 255],
  ['Moderate Red', 193 / 255, 90 / 255, 99 / 255],
  ['Purple', 94 / 255, 60 / 255, 108 / 255],
  ['Yellow Green', 157 / 255, 188 / 255, 64 / 255],
  ['Orange Yellow', 224 / 255, 163 / 255, 46 / 255],
  ['Blue', 56 / 255, 61 / 255, 150 / 255],
  ['Green', 70 / 255, 148 / 255, 73 / 255],
  ['Red', 175 / 255, 54 / 255, 60 / 255],
  ['Yellow', 231 / 255, 199 / 255, 31 / 255],
  ['Magenta', 187 / 255, 86 / 255, 149 / 255],
  ['Cyan', 8 / 255, 133 / 255, 161 / 255],
  ['White 9.5', 243 / 255, 243 / 255, 242 / 255],
  ['Neutral 8', 200 / 255, 200 / 255, 200 / 255],
  ['Neutral 6.5', 160 / 255, 160 / 255, 160 / 255],
  ['Neutral 5', 122 / 255, 122 / 255, 121 / 255],
  ['Neutral 3.5', 85 / 255, 85 / 255, 85 / 255],
  ['Black 2', 52 / 255, 52 / 255, 52 / 255],
];

export const SKIN_PATCHES = [
  ['Fair Shadow', 155 / 255, 114 / 255, 98 / 255],
  ['Fair Mid', 216 / 255, 174 / 255, 154 / 255],
  ['Fair Highlight', 242 / 255, 214 / 255, 198 / 255],
  ['East Asian Shadow', 142 / 255, 102 / 255, 80 / 255],
  ['East Asian Mid', 206 / 255, 163 / 255, 135 / 255],
  ['East Asian Highlight', 238 / 255, 207 / 255, 184 / 255],
  ['Tan Mid', 178 / 255, 126 / 255, 96 / 255],
  ['Deep Skin Mid', 112 / 255, 74 / 255, 56 / 255],
  ['Deep Skin Highlight', 158 / 255, 112 / 255, 88 / 255],
];

export const MEMORY_PATCHES = [
  ['Deep Sky', 45 / 255, 95 / 255, 168 / 255],
  ['Mid Sky', 108 / 255, 158 / 255, 214 / 255],
  ['Pale Sky', 180 / 255, 208 / 255, 236 / 255],
  ['Forest Green', 42 / 255, 86 / 255, 48 / 255],
  ['Sunlit Leaf', 110 / 255, 158 / 255, 68 / 255],
  ['Vending Red', 208 / 255, 42 / 255, 38 / 255],
  ['Warm Tungsten', 236 / 255, 176 / 255, 96 / 255],
  ['Asphalt Shadow', 42 / 255, 46 / 255, 52 / 255],
];
