/**
 * Read-only Full EXIF + Canon MakerNote Inspector & Embedded JPEG Extractor
 * for C:\Users\yH\Desktop\RAW\*.CR3 (and optionally Desktop legacy files).
 *
 * Parses CMT1 (IFD0), CMT2 (ExifIFD), CMT3 (Canon MakerNotes: CameraSettings,
 * ShotInfo, ProcessingInfo, PictureStyleUserDef, LightingOpt/ALO, HTP, ColorSpace,
 * Contrast/Saturation/ColorTone, WhiteBalance, Kelvin).
 *
 * Strictly READ-ONLY on all source RAW files!
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, 'raw_cache', 'raw_set');
fs.mkdirSync(OUT_DIR, { recursive: true });

const RAW_DIR = 'C:\\Users\\yH\\Desktop\\RAW';

const CANON_PICTURE_STYLES = {
  0x00: 'None',
  0x01: 'Standard',
  0x02: 'Portrait',
  0x03: 'High Saturation',
  0x04: 'Adobe RGB',
  0x05: 'Low Saturation',
  0x06: 'CM Set 1',
  0x07: 'CM Set 2',
  0x21: 'User Def. 1',
  0x22: 'User Def. 2',
  0x23: 'User Def. 3',
  0x41: 'PC 1',
  0x42: 'PC 2',
  0x43: 'PC 3',
  0x81: 'Standard',
  0x82: 'Portrait',
  0x83: 'Landscape',
  0x84: 'Neutral',
  0x85: 'Faithful',
  0x86: 'Monochrome',
  0x87: 'Auto',
  0x88: 'Fine Detail',
};

const CANON_WB = {
  0: 'Auto', 1: 'Daylight', 2: 'Cloudy', 3: 'Tungsten', 4: 'Fluorescent',
  5: 'Flash', 6: 'Custom', 7: 'Black & White', 8: 'Shade', 9: 'Manual Temp (Kelvin)',
  14: 'Daylight Fluorescent', 15: 'Custom 1', 16: 'Custom 2', 17: 'Underwater',
  23: 'Auto (White Priority)',
};

const CANON_ALO = { 0: 'Standard', 1: 'Low', 2: 'Strong', 3: 'Off' };

function signed16(v) {
  return v > 32767 ? v - 65536 : v;
}

function parseTiffIfd(buf, baseOff, ifdOff, le) {
  const r16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const r32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const rs16 = (o) => (le ? buf.readInt16LE(o) : buf.readInt16BE(o));
  const rs32 = (o) => (le ? buf.readInt32LE(o) : buf.readInt32BE(o));
  const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 8: 2, 9: 4, 10: 8 };
  const tags = {};
  if (ifdOff + 2 > buf.length) return tags;
  const count = r16(ifdOff);
  for (let i = 0; i < count; i++) {
    const e = ifdOff + 2 + i * 12;
    if (e + 12 > buf.length) break;
    const tag = r16(e);
    const type = r16(e + 2);
    const cnt = r32(e + 4);
    const tsize = typeSizes[type] || 1;
    const total = cnt * tsize;
    const valOff = total <= 4 ? e + 8 : baseOff + r32(e + 8);
    if (valOff < 0 || valOff + total > buf.length) continue;
    let val;
    if (type === 2) {
      val = buf.toString('ascii', valOff, valOff + cnt).replace(/\0+$/, '').trim();
    } else if (type === 3) {
      val = cnt === 1 ? r16(valOff) : Array.from({ length: Math.min(cnt, 512) }, (_, k) => r16(valOff + k * 2));
    } else if (type === 8) {
      val = cnt === 1 ? rs16(valOff) : Array.from({ length: Math.min(cnt, 512) }, (_, k) => rs16(valOff + k * 2));
    } else if (type === 4) {
      val = cnt === 1 ? r32(valOff) : Array.from({ length: Math.min(cnt, 128) }, (_, k) => r32(valOff + k * 4));
    } else if (type === 9) {
      val = cnt === 1 ? rs32(valOff) : Array.from({ length: Math.min(cnt, 128) }, (_, k) => rs32(valOff + k * 4));
    } else if (type === 5) {
      val = cnt === 1 ? r32(valOff) / Math.max(1, r32(valOff + 4)) : [r32(valOff), r32(valOff + 4)];
    } else if (type === 10) {
      val = cnt === 1 ? rs32(valOff) / Math.max(1, rs32(valOff + 4)) : [rs32(valOff), rs32(valOff + 4)];
    } else {
      val = buf.subarray(valOff, valOff + Math.min(total, 512));
    }
    tags[tag] = val;
  }
  return tags;
}

function parseTiffBlock(buf) {
  if (buf.length < 8) return {};
  const sig = buf.toString('ascii', 0, 2);
  const le = sig === 'II';
  if (sig !== 'II' && sig !== 'MM') return {};
  const firstIfd = le ? buf.readUInt32LE(4) : buf.readUInt32BE(4);
  return parseTiffIfd(buf, 0, firstIfd, le);
}

function walkCr3Boxes(buf, start, end, out) {
  let pos = start;
  while (pos + 8 <= end) {
    let size = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    let hdr = 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(pos + 8));
      hdr = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < hdr || pos + size > end) break;
    if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(type)) {
      walkCr3Boxes(buf, pos + hdr, pos + size, out);
    } else if (type === 'uuid' && pos + hdr + 16 <= pos + size) {
      const uuidHex = buf.subarray(pos + hdr, pos + hdr + 16).toString('hex');
      if (uuidHex === '85c0b687820f11e08111f4ce462b6a48') {
        walkCr3Boxes(buf, pos + hdr + 16, pos + size, out);
      }
    } else if (['CMT1', 'CMT2', 'CMT3', 'CMT4'].includes(type)) {
      out[type] = buf.subarray(pos + hdr, pos + size);
    }
    pos += size;
  }
}

function findLargestJpeg(buf) {
  let best = null;
  let pos = 0;
  while (pos < buf.length - 16) {
    const idx = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]), pos);
    if (idx === -1) break;
    const marker4 = buf[idx + 3];
    if (!((marker4 >= 0xe0 && marker4 <= 0xef) || marker4 === 0xdb || marker4 === 0xc4)) {
      pos = idx + 3;
      continue;
    }
    let p = idx + 2;
    let width = 0, height = 0;
    let valid = true, eoi = -1;
    while (p < buf.length - 4) {
      if (buf[p] !== 0xff) { valid = false; break; }
      while (p < buf.length && buf[p] === 0xff) p++;
      if (p >= buf.length) { valid = false; break; }
      const m = buf[p++];
      if (m === 0xd9) { eoi = p; break; }
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) continue;
      if (p + 2 > buf.length) { valid = false; break; }
      const len = buf.readUInt16BE(p);
      if (len < 2 || p + len > buf.length) { valid = false; break; }
      if (m === 0xc0 || m === 0xc1 || m === 0xc2) {
        height = buf.readUInt16BE(p + 3);
        width = buf.readUInt16BE(p + 5);
      }
      if (m === 0xda) {
        let q = p + len;
        while (q < buf.length - 1) {
          if (buf[q] === 0xff) {
            const nxt = buf[q + 1];
            if (nxt === 0x00 || (nxt >= 0xd0 && nxt <= 0xd7) || nxt === 0xff) {
              q += nxt === 0xff ? 1 : 2;
              continue;
            }
            if (nxt === 0xd9) { eoi = q + 2; break; }
            p = q;
            break;
          }
          q++;
        }
        if (eoi !== -1) break;
        if (q >= buf.length - 1) { valid = false; break; }
        continue;
      }
      p += len;
    }
    if (valid && eoi > idx && width >= 640 && height >= 480) {
      const size = eoi - idx;
      if (!best || width * height > best.width * best.height || (width * height === best.width * best.height && size > best.size)) {
        best = { offset: idx, size, width, height, buf: buf.subarray(idx, eoi) };
      }
      pos = eoi;
    } else {
      pos = idx + 3;
    }
  }
  return best;
}

function decodeCanonPicStyleInfo(cmt3) {
  // Canon MakerNote tag 0x4010 = CustomPictureStyleFileName (ASCII string if UserDef)
  // tag 0x00a0 = ProcessingInfo (int16 array: [1]=ToneCurve, [2]=Sharpness, [9]=ColorTemp, [10]=PictureStyle)
  // tag 0x4018 = LightingOpt (int32 array: [1]=PeripheralIllum, [2]=ALO, [3]=HTP, etc.)
  // tag 0x4021 = MultiExposure / 0x00b4 = ColorSpace (1=sRGB, 2=AdobeRGB)
  // tag 0x4008 = BlackLevel / 0x4015 = VignettingCorr / 0x4016 = VignettingCorr2
  // tag 0x0001 = CameraSettings (int16 array: [13]=Contrast, [14]=Saturation, [15]=Sharpness)
  // tag 0x4020 = AmbienceInfo / 0x4024 = FilterInfo / 0x4026 = HDRInfo
  const cs = Array.isArray(cmt3[0x0001]) ? cmt3[0x0001] : [];
  const si = Array.isArray(cmt3[0x0004]) ? cmt3[0x0004] : [];
  const pi = Array.isArray(cmt3[0x00a0]) ? cmt3[0x00a0] : [];
  const lo = Array.isArray(cmt3[0x4018]) ? cmt3[0x4018] : [];
  const psFile = typeof cmt3[0x4010] === 'string' ? cmt3[0x4010] : '';
  const hdrInfo = Array.isArray(cmt3[0x4026]) ? cmt3[0x4026] : [];
  const psInfo = Array.isArray(cmt3[0x403f]) ? cmt3[0x403f] : [];

  // PictureStyleInfo (tag 0x4010 or 0x00a0[10])
  const psId = pi[10];
  const colorTemp = pi[9];
  const colorTone = pi[1] !== undefined ? signed16(pi[1]) : null;
  const contrast = cs[13] !== undefined ? signed16(cs[13]) : null;
  const saturation = cs[14] !== undefined ? signed16(cs[14]) : null;
  const wbMode = si[7];
  const aloRaw = lo[2];
  // HTP is typically in Canon ShotInfo / LightingOpt / CustomFunctions (lo[3] or pi)
  // Let's also check LightingOpt raw elements
  const htpRaw = lo[3];
  const colorSpaceMN = cmt3[0x00b4];

  // Check PictureStyleUserDef (tag 0x4019 or 0x4028) & all ASCII tags in CMT3
  const asciiTags = {};
  for (const [k, v] of Object.entries(cmt3)) {
    if (typeof v === 'string' && v.length > 0) {
      asciiTags['0x' + Number(k).toString(16)] = v;
    }
  }

  return {
    pictureStyleId: psId,
    pictureStyleHex: psId !== undefined ? '0x' + psId.toString(16) : null,
    pictureStyleName: CANON_PICTURE_STYLES[psId] ?? `Unknown(0x${(psId ?? 0).toString(16)})`,
    customPictureStyleFile: psFile || null,
    contrast,
    saturation,
    colorTone,
    whiteBalance: CANON_WB[wbMode] ?? `Code ${wbMode}`,
    colorTempKelvin: colorTemp || null,
    aloRaw,
    alo: CANON_ALO[aloRaw] ?? `Code ${aloRaw}`,
    htpRaw,
    lightingOptArray: lo.slice(0, 10),
    hdrInfoArray: hdrInfo.slice(0, 8),
    colorSpaceMN: colorSpaceMN === 1 ? 'sRGB' : colorSpaceMN === 2 ? 'AdobeRGB' : colorSpaceMN,
    asciiTags,
  };
}

const files = fs.readdirSync(RAW_DIR).filter((f) => f.toLowerCase().endsWith('.cr3')).sort();
const results = [];

for (const fname of files) {
  const fp = path.join(RAW_DIR, fname);
  const buf = fs.readFileSync(fp);
  const boxes = {};
  walkCr3Boxes(buf, 0, buf.length, boxes);
  const cmt1 = boxes.CMT1 ? parseTiffBlock(boxes.CMT1) : {};
  const cmt2 = boxes.CMT2 ? parseTiffBlock(boxes.CMT2) : {};
  const cmt3 = boxes.CMT3 ? parseTiffBlock(boxes.CMT3) : {};
  const mn = decodeCanonPicStyleInfo(cmt3);
  const jpeg = findLargestJpeg(buf);
  const stem = path.basename(fname, path.extname(fname));
  const jpgPath = path.join(OUT_DIR, `${stem}.jpg`);
  if (jpeg) fs.writeFileSync(jpgPath, jpeg.buf);

  const rec = {
    file: fname,
    bytes: buf.length,
    make: cmt1[0x010f],
    model: cmt1[0x0110],
    orientation: cmt1[0x0112],
    dateTime: cmt1[0x0132],
    exposureTime: cmt2[0x829a] ? (cmt2[0x829a] < 1 ? `1/${Math.round(1 / cmt2[0x829a])}s` : `${cmt2[0x829a].toFixed(2)}s`) : null,
    fNumber: cmt2[0x829d],
    iso: cmt2[0x8827],
    expBias: cmt2[0x9204] !== undefined ? +cmt2[0x9204].toFixed(2) : null,
    focalLength: cmt2[0x920a],
    lens: cmt2[0xa434],
    exifColorSpace: cmt2[0xa001] === 1 ? 'sRGB' : cmt2[0xa001] === 65535 ? 'Uncalibrated' : cmt2[0xa001],
    ...mn,
    jpegSize: jpeg ? `${jpeg.width}x${jpeg.height}` : null,
    extractedJpg: jpgPath,
  };
  results.push(rec);
  console.log(JSON.stringify(rec, null, 2));
}

fs.writeFileSync(path.join(OUT_DIR, 'raw_exif.json'), JSON.stringify(results, null, 2));
console.log(`\nParsed & extracted ${results.length} CR3 files into ${OUT_DIR}`);
