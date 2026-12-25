/**
 * Deep forensic diagnostics for Fuji pair inversion, HaldCLUT noise/clipping,
 * Kodak Gold 200, Kodachrome 64, Ricoh GR HDF, and original LUTs.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lib from './lut_lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const PARENT = path.resolve(REPO, '..');
const FUJI = path.join(PARENT, 'Fuji-LUTs', 'sources');
const PACK = path.join(PARENT, 'R52-LUT-Pack', 'sources');

const provia = lib.loadCube(path.join(FUJI, 'provia_sRGB.cube'));
const cc = lib.loadCube(path.join(FUJI, 'classic_chrome_sRGB.cube'));
const et = lib.loadCube(path.join(FUJI, 'eterna_sRGB.cube'));
const ra = lib.loadCube(path.join(FUJI, 'reala_ace_sRGB.cube'));
const cn = lib.loadCube(path.join(FUJI, 'classic_neg_sRGB.cube'));
const p2cn = lib.loadCube(path.join(FUJI, 'Provia_to_Classic_Neg_sRGB.cube'));
const p2nn = lib.loadCube(path.join(FUJI, 'Provia_to_Nostalgic_Neg_sRGB.cube'));

console.log('=== 1. Grayscale ramp of Fuji source LUTs (x -> R,G,B) ===');
for (const [name, lut] of [
  ['provia', provia], ['cc', cc], ['eterna', et], ['reala_ace', ra],
  ['classic_neg', cn], ['p2cn', p2cn], ['p2nn', p2nn],
]) {
  const pts = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1.0].map((x) => {
    const o = lib.evalLutTetra(lut, x, x, x);
    return o[1].toFixed(3);
  });
  console.log(name.padEnd(13), pts.join('  '));
}

console.log('\n=== 2. Fuji current LUTs vs true (provia -> target) ground truth ===');
for (const [fname, target] of [
  ['Fuji CC - Classic Chrome.cube', cc],
  ['Fuji ET - Eterna.cube', et],
  ['Fuji RA - Reala Ace.cube', ra],
  ['Fuji NC - Classic Neg.cube', cn],
]) {
  const cur = lib.loadCube(path.join(REPO, 'luts', fname));
  let grayMax = 0, grayMean = 0;
  for (let i = 0; i <= 50; i++) {
    const x = i / 50;
    const p = lib.evalLutTetra(provia, x, x, x);
    const t = lib.evalLutTetra(target, x, x, x);
    const pred = lib.evalLutTetra(cur, p[0], p[1], p[2]);
    const de = lib.deltaE2000(lib.srgbToLab(...pred), lib.srgbToLab(...t));
    grayMean += de;
    if (de > grayMax) grayMax = de;
  }
  grayMean /= 51;
  const ccErrs = lib.COLORCHECKER_24.map(([n, r, g, b]) => {
    const p = lib.evalLutTetra(provia, r, g, b);
    const t = lib.evalLutTetra(target, r, g, b);
    const pred = lib.evalLutTetra(cur, p[0], p[1], p[2]);
    return { n, de: lib.deltaE2000(lib.srgbToLab(...pred), lib.srgbToLab(...t)) };
  });
  const skinErrs = lib.SKIN_PATCHES.map(([n, r, g, b]) => {
    const p = lib.evalLutTetra(provia, r, g, b);
    const t = lib.evalLutTetra(target, r, g, b);
    const pred = lib.evalLutTetra(cur, p[0], p[1], p[2]);
    return { n, de: lib.deltaE2000(lib.srgbToLab(...pred), lib.srgbToLab(...t)) };
  });
  const ccMean = ccErrs.reduce((s, e) => s + e.de, 0) / ccErrs.length;
  const skinMean = skinErrs.reduce((s, e) => s + e.de, 0) / skinErrs.length;
  ccErrs.sort((a, b) => b.de - a.de);
  console.log(`\n${fname}:`);
  console.log(`  Gray mean=${grayMean.toFixed(3)} max=${grayMax.toFixed(3)} | CC24 mean=${ccMean.toFixed(3)} | Skin mean=${skinMean.toFixed(3)}`);
  console.log('  Worst CC24:', ccErrs.slice(0, 6).map((e) => `${e.n}:${e.de.toFixed(2)}`).join(', '));

  // Also inspect where worst errors on the entire 33^3 Provia range occur
  let worst = { de: 0 };
  for (let b = 0; b <= 10; b++) {
    for (let g = 0; g <= 10; g++) {
      for (let r = 0; r <= 10; r++) {
        const rr = r / 10, gg = g / 10, bb = b / 10;
        const p = lib.evalLutTetra(provia, rr, gg, bb);
        const t = lib.evalLutTetra(target, rr, gg, bb);
        const pred = lib.evalLutTetra(cur, p[0], p[1], p[2]);
        const de = lib.deltaE2000(lib.srgbToLab(...pred), lib.srgbToLab(...t));
        if (de > worst.de) worst = { de, inRgb: [rr, gg, bb], p, t, pred };
      }
    }
  }
  console.log('  Worst overall:', `dE=${worst.de.toFixed(2)} in=(${worst.inRgb.map((v)=>v.toFixed(2))}) P=(${worst.p.map((v)=>v.toFixed(3))}) T=(${worst.t.map((v)=>v.toFixed(3))}) pred=(${worst.pred.map((v)=>v.toFixed(3))})`);
}

console.log('\n=== 3. Inspect Provia output bounds (why boundary inversion fails!) ===');
let minP = [1, 1, 1], maxP = [0, 0, 0];
for (let i = 0; i < provia.data.length; i += 3) {
  for (let c = 0; c < 3; c++) {
    if (provia.data[i + c] < minP[c]) minP[c] = provia.data[i + c];
    if (provia.data[i + c] > maxP[c]) maxP[c] = provia.data[i + c];
  }
}
console.log('Provia output min:', minP.map((v) => v.toFixed(4)), 'max:', maxP.map((v) => v.toFixed(4)));
console.log('Provia corners:');
for (const [r, g, b] of [[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,0,1],[0,1,1],[1,1,1]]) {
  console.log(`  (${r},${g},${b}) -> P=(${lib.evalLutTetra(provia,r,g,b).map(v=>v.toFixed(3))}) CC=(${lib.evalLutTetra(cc,r,g,b).map(v=>v.toFixed(3))}) RA=(${lib.evalLutTetra(ra,r,g,b).map(v=>v.toFixed(3))}) ET=(${lib.evalLutTetra(et,r,g,b).map(v=>v.toFixed(3))})`);
}

console.log('\n=== 4. Compare TealOrange.png vs TealOrange2.png & unused sources ===');
for (const f of ['TealOrange.png', 'TealOrange2.png']) {
  const lut = lib.loadHaldClutPng(path.join(PACK, f));
  const sk = lib.evalLutTetra(lut, 206 / 255, 163 / 255, 135 / 255);
  const sky = lib.evalLutTetra(lut, 108 / 255, 158 / 255, 214 / 255);
  const lInSk = lib.labToLch(...lib.srgbToLab(206 / 255, 163 / 255, 135 / 255));
  const lOutSk = lib.labToLch(...lib.srgbToLab(...sk));
  const lInSky = lib.labToLch(...lib.srgbToLab(108 / 255, 158 / 255, 214 / 255));
  const lOutSky = lib.labToLch(...lib.srgbToLab(...sky));
  console.log(f, 'Skin dH=' + lib.hueDiffDeg(lInSk[2], lOutSk[2]).toFixed(1), 'cR=' + (lOutSk[1] / lInSk[1]).toFixed(2),
    '| Sky dH=' + lib.hueDiffDeg(lInSky[2], lOutSky[2]).toFixed(1), 'cR=' + (lOutSky[1] / lInSky[1]).toFixed(2));
}

console.log('\n=== 5. Check Kodak Gold 200 grayscale ramp & highlight plateau ===');
const gold = lib.loadCube(path.join(REPO, 'luts', 'Kodak CN - Gold 200 RT.cube'));
for (let i = 0; i <= 10; i++) {
  const x = i / 10;
  const o = lib.evalLutTetra(gold, x, x, x);
  const lab = lib.srgbToLab(...o);
  console.log(`  x=${x.toFixed(1)} -> rgb=(${o.map(v=>v.toFixed(4))}) L=${lab[0].toFixed(2)} a=${lab[1].toFixed(2)} b=${lab[2].toFixed(2)}`);
}

console.log('\n=== 6. Check Ricoh GR LUTs grayscale ramp (kink location!) ===');
for (const fname of ['Ricoh PF - Positive Film.cube', 'Ricoh NF - Negative Film.cube', 'Ricoh BB - Bleach Bypass.cube']) {
  const lut = lib.loadCube(path.join(REPO, 'luts', fname));
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const x = i / 16;
    const o = lib.evalLutTetra(lut, x, x, x);
    pts.push(`${x.toFixed(2)}:${o[1].toFixed(3)}`);
  }
  console.log(fname.replace('.cube', '').padEnd(22), pts.slice(0, 9).join(' '));
  console.log(' '.repeat(22), pts.slice(9).join(' '));
}

console.log('\n=== 7. Check Ricoh Hi-Contrast BW channel weights & tone curve ===');
const rbw = lib.loadCube(path.join(REPO, 'luts', 'Ricoh BW - Hi-Contrast BW.cube'));
console.log('  R=(0.8,0.2,0.2)->', lib.evalLutTetra(rbw, 0.8, 0.2, 0.2)[0].toFixed(3),
  'G=(0.2,0.8,0.2)->', lib.evalLutTetra(rbw, 0.2, 0.8, 0.2)[0].toFixed(3),
  'B=(0.2,0.2,0.8)->', lib.evalLutTetra(rbw, 0.2, 0.2, 0.8)[0].toFixed(3));
for (let i = 0; i <= 10; i++) {
  const x = i / 10;
  console.log(`  x=${x.toFixed(1)} -> ${lib.evalLutTetra(rbw, x, x, x)[0].toFixed(4)}`);
}
