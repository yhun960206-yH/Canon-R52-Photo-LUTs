/**
 * Bit-exact Canon EOS R5 Mark II (R52-Setsuna / CrazyLantern) `.cube` -> `.BIN`
 * pre-cache generator, matching `cube.c` (`photo_cube_convert`) and `storage.c`
 * (`load_entry`) 1:1.
 *
 * Usage:
 *   node tools/build_bin_cache.mjs [--in luts] [--out cache] [--update-sha]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');

function getArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const IN_DIR = path.resolve(REPO, getArg('--in', 'luts'));
const OUT_DIR = path.resolve(REPO, getArg('--out', 'cache'));
const UPDATE_SHA = process.argv.includes('--update-sha');

// Exact 1:1 port of cube.c number()
function parseQ20(tok) {
  let i = 0;
  let neg = false;
  let point = false;
  let seen = false;
  let exp = 0;
  let kept = 0;
  let digits = 0n;
  if (tok[i] === '-' || tok[i] === '+') {
    neg = tok[i++] === '-';
  }
  for (; i < tok.length; i++) {
    const c = tok[i];
    if (c === '.' && !point) {
      point = true;
      continue;
    }
    if (c < '0' || c > '9') break;
    seen = true;
    if (digits === 0n && c === '0') {
      if (point) exp--;
      continue;
    }
    if (kept < 9) {
      digits = digits * 10n + BigInt(c.charCodeAt(0) - 48);
      kept++;
      if (point) exp--;
    } else if (!point) {
      exp++;
    }
  }
  if (!seen) throw new Error(`Invalid number token: ${tok}`);
  if (i < tok.length && (tok[i] === 'e' || tok[i] === 'E')) {
    i++;
    let minus = false;
    let e = 0;
    if (tok[i] === '+' || tok[i] === '-') minus = tok[i++] === '-';
    while (i < tok.length && tok[i] >= '0' && tok[i] <= '9') {
      if (e < 1000) e = e * 10 + (tok.charCodeAt(i) - 48);
      i++;
    }
    exp += minus ? -e : e;
  }
  let q = digits * 1048576n;
  if (exp > 0) {
    while (exp-- > 0 && q < 16777216n) q *= 10n;
  } else {
    while (exp++ < 0 && q > 0n) q /= 10n;
  }
  if (q > 16777216n) q = 16777216n;
  const val = Number(q);
  return neg ? -val : val;
}

// Exact 1:1 port of cube.c bits()
function q20ToFloatBits(x) {
  if (x <= 0) return 0;
  if (x >= 1048576) return 0x3f800000;
  let n = x >>> 0;
  let e = 130;
  while (n < 0x800000) {
    n <<= 1;
    e--;
  }
  return ((e << 23) | (n & 0x7fffff)) >>> 0;
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function convertCubeToBin(cubePath) {
  const txt = fs.readFileSync(cubePath, 'utf8');
  const lines = txt.split(/\r?\n/);
  let grid = 0;
  const vals = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('TITLE') || line.startsWith('DOMAIN_')) continue;
    if (line.startsWith('LUT_3D_SIZE')) {
      grid = parseInt(line.split(/\s+/)[1], 10);
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length !== 3) throw new Error(`Malformed data row in ${cubePath}: ${line}`);
    for (let c = 0; c < 3; c++) vals.push(q20ToFloatBits(parseQ20(parts[c])));
  }
  if ((grid !== 17 && grid !== 33) || vals.length !== grid * grid * grid * 3) {
    throw new Error(`Invalid LUT_3D_SIZE (${grid}) or entry count (${vals.length}) in ${cubePath}`);
  }
  const payloadBytes = grid * grid * grid * 12;
  const buf = Buffer.alloc(32 + payloadBytes);
  const hdr = [0x54554c50, 0x00313043, 1, grid, payloadBytes, 1, 1, 0];
  for (let i = 0; i < 8; i++) buf.writeUInt32LE(hdr[i] >>> 0, i * 4);
  for (let i = 0; i < vals.length; i++) {
    if (vals[i] > 0x3f800000) throw new Error(`Out-of-range float32 bits in ${cubePath}`);
    buf.writeUInt32LE(vals[i] >>> 0, 32 + i * 4);
  }
  return buf;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const f of fs.readdirSync(OUT_DIR)) {
  if (f.toLowerCase().endsWith('.bin')) fs.unlinkSync(path.join(OUT_DIR, f));
}

const cubes = fs.readdirSync(IN_DIR).filter((f) => f.endsWith('.cube')).sort();
const lutShaLines = [];
const binShaLines = [];

for (const fname of cubes) {
  const srcPath = path.join(IN_DIR, fname);
  const cubeBuf = fs.readFileSync(srcPath);
  lutShaLines.push(`${sha256(cubeBuf)}  luts/${fname}`);

  const binBuf = convertCubeToBin(srcPath);
  const binName = `${fname.slice(0, -5)}.BIN`;
  fs.writeFileSync(path.join(OUT_DIR, binName), binBuf);
  binShaLines.push(`${sha256(binBuf)}  cache/${binName}`);
}

fs.writeFileSync(path.join(OUT_DIR, 'SHA256SUMS.txt'), `${binShaLines.join('\n')}\n`, 'utf8');
if (UPDATE_SHA) {
  fs.writeFileSync(path.join(REPO, 'SHA256SUMS.txt'), `${lutShaLines.join('\n')}\n`, 'utf8');
}

console.log(`Built ${cubes.length} bit-exact .BIN caches in ${path.relative(REPO, OUT_DIR)}/ (${cubes.length * 431276} bytes total)`);
