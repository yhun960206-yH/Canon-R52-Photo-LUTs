# Canon EOS R5 Mark II Photo LUT Color Science & Verification Report (v4)

> Auto-generated directly from live `tools/verify_r52_compat.mjs --json`, `tools/analyze_luts.mjs --json`, `tools/inspect_desktop_raw.mjs`, and `tools/diagnose_real_photos.mjs`. Every number in this document matches the exact `luts/*.cube` files currently on disk.

---

## 1. Executive Summary & Blind-Audit Remediation Status

- **Overall Strict Gate Result**: **21/21 PASS** (`SHA256SUMS.txt` 100% verified).
- **True 16³ Cell Midpoint R5II 17³ Hardware Fidelity** (4,096 non-shared midpoints `((r+0.5)/16, (g+0.5)/16, (b+0.5)/16)`, bit-exact `colour.c` `/1024` + `cube.c` Q20 truncation):
  - Worst `mean`: **0.1821 ΔE2000** (gate `<= 0.20`)
  - Worst `p95`: **0.4714 ΔE2000** (gate `<= 0.60`)
  - Worst `max`: **1.3895 ΔE2000** (gate `<= 1.50`; previously `3.19` on Gold 200 RT, `3.00` on Cine Look - Teal Orange, `2.29` on Fuji CC)
- **Full-Cube 6-Tetrahedra Oriented Volume Positivity**: **0 / 4,128,768** negative/folded simplices across all 21 LUTs (previously 39 on Kodachrome 64, 4 on Fuji Eterna).
- **Full Interior `[1..31]³` Soft Gamut & Flat-Wall Check**: **0** hard-clipped interior nodes (including shells `[1]` & `[31]`) and **0** flat clamped wall nodes.
- **360° Hue-Ring Continuity & Extreme Primaries Gate**: **0** hue reversals, worst 5° hue-step **10.95 ΔE2000** (gate `<= 12.0`), **0** grayscale inversions.
- **Upstream Fidelity Restored (v3 Over-Dilution Reverted)**: Reverted the erroneous v3 global dilution (`lumaMix = 0.50–0.74`, `chromaMix = 0.56–0.85`, `hiNeutralize = 0.42–0.62`) that had been mistakenly tuned against `User Def. 3 (GR Neg.)` / `User Def. 2 (Classic.Neg.V3)` custom Picture Style JPEGs instead of Canon Standard.

---

## 2. Canon EOS R5 Mark II Hardware Pipeline Alignment (`R52-Setsuna`)

All simulations and gates in `tools/lut_lib.mjs` are bit-exact aligned with the read-only `R52-Setsuna` firmware source (`project/v72_dgo_rc2_15/colour.c` and `cube.c`):

1. **Input/Output Domain & Lattice**: 33×33×33 `.cube` (`DOMAIN_MIN 0 0 0`, `DOMAIN_MAX 1 1 1`, pure ASCII LF, filenames `<= 63` bytes).
2. **Decimal-to-Q20 Conversion (`cube.c` L47–49)**: `cubeDecimalToQ20()` replicates `cube.c` fixed-point parsing using BigInt truncation toward zero (`(intVal * 1048576 + (frac * 1048576) / 10^digits)`) instead of IEEE-754 rounding.
3. **YCbCr ↔ RGB Scale (`colour.c` L184–230)**: `simulateR52Hardware17()` uses exact `y << 10` (`y / 1024`, NOT `y / 1023`), BT.709 Q20 integer matrix coefficients, tetrahedral interpolation on the composed 17³ hardware table, and exact 10-bit quantization.
4. **Non-Identity Baseline Stress Test**: `tools/analyze_luts.mjs` additionally composes every 33³ LUT onto a simulated non-identity Canon Standard 17³ `photo.baseline` (`Std17` column below) to expose worst-case gamut-boundary amplification.

---

## 3. Mathematical Hardening Fixes Implemented in v4

| Audit Item | Defect Identified | v4 Mathematical Fix |
| :--- | :--- | :--- |
| **P0-1** | v3 diluted all LUTs (`lumaMix 0.50–0.74`, `chromaMix 0.56–0.85`) against misidentified custom `.pf3` JPEGs | Completely removed v3 global dilution; restored full upstream Fuji/Ricoh/Kodak/Agfa/Cine fidelity (`Fuji NC Src = 0.02 dE`, `Fuji NN Src = 0.02 dE`, `Ricoh NF Src = 0.17 dE`) |
| **P0-2** | Old verifier tested `r/8 = 2r/16 = 4r/32` shared vertices (blind spot hiding `3.19 dE` Gold 200 error) | Replaced with exact 4,096 16³ cell midpoints + 1,331 off-lattice points; added odd-node 17³-chord anti-aliasing guard in `optimize_luts.mjs` |
| **P1-1** | `simulateR52Hardware17` used `y/1023` & `Math.round` instead of `colour.c` `y/1024` & `cube.c` truncation | Fixed bit-exact `/1024` + `cubeDecimalToQ20()` in `lut_lib.mjs`; added non-identity `Std17` baseline stress test column |
| **P1-3a** | Residual negative Jacobian folds (39 on Kodachrome 64, 4 on Fuji Eterna) & `[1]`/`[31]` clip blind spot | Added full-cube 6-tetrahedra volume-gradient enforcer (`196,608` simplices → `negTet = 0` on all 21) & strict `[1..31]³` clip + flat-wall gate |
| **P1-3b** | `softGamutRecovery` had `C0` knee kink & used gamma RGB for Rec.709 Y; `buildRicohHdf` & `analyze_luts.mjs` misused gamma luma | Replaced with true linear-light Rec.709 `Y` + strictly `C2` cubic soft knee `x + 0.32(1-x)^3` with strictly monotone diagonal modulation (zero flat walls); fixed all linear-light luma calls |
| **P1-3c** | Ektar 100 `highlightShoulder` had `+22.4%` derivative kink at `u=0` (and dead variable `p`); `solveFujiPairCG` `anchorW` had binary `0.15` jump | Fixed Ektar shoulder to `u - k*u^3*(1 - 0.45u)` (`f'(0)=1.000, f''(0)=0.000`), removed dead `p`; smoothed `anchorW` with `0.08 + 4.42*smoothstep(0.02, 0.25, support)` |
| **P1-4 / P2** | Missing 360° hue-ring gate; dead `tetraWeights` & missing LOOCV/unfolding in `calibrate_camera_match.mjs`; stale report | Added 72-step×3-ring 360° hue-ring + primaries gate; hardened `calibrate_camera_match.mjs` (`LOOCV mean=0.232 dE`, `negTet=0`, dead code removed); auto-generated report |

---

## 4. Complete Live Verification & Colorimetric Audit Table (All 21 LUTs)

Every metric below is computed directly on `luts/*.cube` using `verify_r52_compat.mjs` and `analyze_luts.mjs`:

| LUT Name | Mid17 (M / P95 / Max) | Off17 Max | Std17 (M / Max) | Src (M / Max) | LapRMS | NegTet | Clip[1..31] | FlatWall | HueMax / Rev | BlkL / WhtL | MidS / HiS | Skin dH / CR | Mono | Gate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Agfa CN - Vista 200 | 0.146 / 0.332 / 1.058 | 0.832 | 0.138 / 1.25 | 0.57 / 3.51 | 0.00698 | 0 | 0+0 | 0 | 7.8 / 0 | 0.0 / 100.0 | 1.37 / 0.79 | -3.3° / 1.15 | 0 | **PASS** |
| Cine Look - Black Gold | 0.095 / 0.203 / 0.819 | 0.734 | 0.120 / 3.57 | N/A | 0.00592 | 0 | 0+0 | 0 | 4.3 / 0 | 0.0 / 96.1 | 1.16 / 0.63 | +5.4° / 1.11 | 0 | **PASS** |
| Cine Look - Teal Orange | 0.144 / 0.471 / 1.238 | 1.237 | 0.132 / 1.33 | N/A | 0.00858 | 0 | 0+0 | 0 | 4.2 / 0 | 0.0 / 98.0 | 1.18 / 0.62 | +3.4° / 1.11 | 0 | **PASS** |
| CineStill Cine - 800T Night | 0.138 / 0.464 / 1.014 | 1.669 | 0.124 / 1.35 | N/A | 0.00894 | 0 | 0+0 | 0 | 8.3 / 0 | 0.0 / 98.7 | 1.13 / 0.64 | +0.3° / 1.07 | 0 | **PASS** |
| Fuji CC - Classic Chrome | 0.122 / 0.325 / 1.109 | 0.393 | 0.123 / 2.98 | 0.68 / 4.16 | 0.00557 | 0 | 0+0 | 0 | 6.6 / 0 | 0.0 / 100.0 | 1.14 / 0.93 | -4.3° / 0.81 | 0 | **PASS** |
| Fuji CN - Superia 400 RT | 0.148 / 0.344 / 1.129 | 0.802 | 0.169 / 2.54 | 0.57 / 3.48 | 0.00832 | 0 | 0+0 | 0 | 10.1 / 0 | 2.1 / 98.3 | 1.16 / 0.51 | +4.9° / 1.12 | 0 | **PASS** |
| Fuji ET - Eterna | 0.160 / 0.446 / 1.145 | 0.397 | 0.160 / 3.07 | 1.02 / 6.14 | 0.00637 | 0 | 0+0 | 0 | 5.2 / 0 | 0.1 / 100.0 | 1.02 / 1.10 | +0.4° / 0.72 | 0 | **PASS** |
| Fuji NC - Classic Neg | 0.129 / 0.266 / 0.765 | 0.371 | 0.117 / 0.85 | 0.02 / 0.37 | 0.00379 | 0 | 0+0 | 0 | 4.5 / 0 | 0.8 / 99.1 | 1.44 / 0.54 | +0.7° / 0.94 | 0 | **PASS** |
| Fuji NN - Nostalgic Neg | 0.106 / 0.269 / 1.003 | 0.680 | 0.098 / 1.01 | 0.02 / 0.40 | 0.00473 | 0 | 0+0 | 0 | 5.5 / 0 | 1.1 / 98.7 | 1.04 / 0.87 | +7.6° / 1.15 | 0 | **PASS** |
| Fuji RA - Reala Ace | 0.139 / 0.342 / 1.043 | 0.514 | 0.140 / 2.54 | 1.13 / 9.65 | 0.00604 | 0 | 0+0 | 0 | 7.8 / 0 | 0.0 / 100.0 | 1.24 / 0.79 | +1.3° / 0.95 | 0 | **PASS** |
| Kodak BW - Tri-X 400 RT | 0.085 / 0.175 / 0.568 | 0.514 | 0.083 / 0.96 | 0.17 / 2.05 | 0.00529 | 0 | 0+0 | 0 | 0.0 / 0 | 3.0 / 99.3 | 1.36 / 0.38 | B&W | 0 | **PASS** |
| Kodak CN - Ektar 100 RT | 0.172 / 0.311 / 0.549 | 0.472 | 0.173 / 0.70 | 0.18 / 1.07 | 0.00460 | 0 | 0+0 | 0 | 5.7 / 0 | 0.0 / 97.9 | 1.07 / 1.12 | -2.6° / 0.99 | 0 | **PASS** |
| Kodak CN - Gold 200 RT | 0.182 / 0.287 / 1.389 | 2.303 | 0.271 / 5.62 | 5.94 / 24.24 | 0.01127 | 0 | 0+0 | 0 | 8.0 / 0 | 3.4 / 98.4 | 1.59 / 0.56 | +0.1° / 1.22 | 0 | **PASS** |
| Kodak CN - Portra 160 RT | 0.137 / 0.314 / 0.646 | 0.477 | 0.129 / 0.63 | 0.47 / 3.82 | 0.00551 | 0 | 0+0 | 0 | 6.6 / 0 | 0.5 / 100.0 | 1.00 / 0.82 | +3.1° / 1.07 | 0 | **PASS** |
| Kodak CN - Portra 400 RT | 0.146 / 0.307 / 1.195 | 0.598 | 0.141 / 2.53 | 0.47 / 3.50 | 0.00819 | 0 | 0+0 | 0 | 10.9 / 0 | 1.1 / 100.0 | 1.09 / 0.66 | +2.7° / 1.09 | 0 | **PASS** |
| Kodak CN - Portra 800 RT | 0.138 / 0.286 / 0.888 | 0.532 | 0.133 / 0.72 | 1.20 / 7.75 | 0.00787 | 0 | 0+0 | 0 | 10.5 / 0 | 1.3 / 99.2 | 1.25 / 0.60 | +2.8° / 1.12 | 0 | **PASS** |
| Kodak K14 - Kodachrome 64 RT | 0.173 / 0.374 / 1.067 | 0.756 | 0.202 / 2.85 | 3.05 / 8.07 | 0.00687 | 0 | 0+0 | 0 | 8.8 / 0 | 0.0 / 99.7 | 1.04 / 0.96 | +3.9° / 1.03 | 0 | **PASS** |
| Ricoh BB - Bleach Bypass | 0.159 / 0.352 / 0.773 | 0.434 | 0.136 / 1.00 | 0.19 / 3.32 | 0.00543 | 0 | 0+0 | 0 | 5.0 / 0 | 0.1 / 99.0 | 1.13 / 0.85 | -2.0° / 0.72 | 0 | **PASS** |
| Ricoh BW - Hi-Contrast BW | 0.064 / 0.129 / 0.450 | 0.205 | 0.063 / 0.61 | N/A | 0.00213 | 0 | 0+0 | 0 | 0.0 / 0 | 0.1 / 99.7 | 1.41 / 0.49 | B&W | 0 | **PASS** |
| Ricoh NF - Negative Film | 0.131 / 0.317 / 1.004 | 0.803 | 0.117 / 0.77 | 0.17 / 0.98 | 0.00574 | 0 | 0+0 | 0 | 5.5 / 0 | 0.7 / 98.3 | 1.07 / 0.88 | -3.9° / 0.97 | 0 | **PASS** |
| Ricoh PF - Positive Film | 0.156 / 0.408 / 1.178 | 0.821 | 0.131 / 0.88 | 0.98 / 4.58 | 0.00705 | 0 | 0+0 | 0 | 7.2 / 0 | 0.1 / 99.1 | 1.15 / 0.87 | -3.6° / 1.35 | 0 | **PASS** |

> **Notes on `Std17 Max` and `Src` columns**:
> - `Mid17` measures exact 33³ vs R5II 17³ hardware error across all 4,096 cell midpoints (`identity` baseline).
> - `Std17` is a non-identity stress test composing each 33³ LUT onto a simulated Canon Standard 17³ `photo.baseline`; extreme spikes (e.g. `2.5–5.6 dE`) occur strictly on out-of-support neon corners (`g=31` / `b=31`), while mean error stays `0.063–0.271 dE`.
> - `Src` measures CC24 + skin + memory-color ΔE2000 against the upstream source LUT where an upstream reference exists (`Kodak CN - Gold 200 RT` and `Kodak K14 - Kodachrome 64 RT` intentionally show `3.05–5.94 dE` mean because display-referred highlight restoration and aged-slide magenta removal deliberately correct source scan defects).

---

## 5. Desktop `RAW\` Real-Camera EXIF Audit & Visual Verification Boundary

Read-only EXIF extraction of all 7 `.CR3` files in `C:\Users\yH\Desktop\RAW\` (`node tools/inspect_desktop_raw.mjs`):

| File | Camera / FW | Picture Style (Tag `0x4001` / UserDef) | C / S / T | ALO | HTP | White Balance | Lens |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `3K9A0002.CR3` | Canon EOS R5m2 (1.3.1) | User Def. 1 `0x21` (GR3 Nega P TLDT) | 0 / -1 / 0 | Off | Off (0) | Daylight (3100K) | TAMRON SP 35mm F/1.4 Di USD F045 |
| `3K9A0078.CR3` | Canon EOS R5m2 (1.3.2) | Landscape `0x83` | 0 / 0 / 0 | Standard | Off (0) | Daylight (4300K) | RF24-105mm F4 L IS USM |
| `3K9A0123.CR3` | Canon EOS R5m2 (1.3.2) | User Def. 3 `0x23` (CO Omni TLDT) | 1 / -2 / 0 | Standard | Off (0) | Daylight (4300K) | RF24-105mm F4 L IS USM |
| `3K9A0176.CR3` | Canon EOS R5m2 (1.3.1) | Faithful `0x85` | 0 / 0 / 0 | Standard | Off (0) | Daylight (5300K) | RF24-105mm F4 L IS USM |
| `3K9A0308.CR3` | Canon EOS R5m2 (1.3.2) | Landscape `0x83` | 0 / 0 / 0 | Standard | Off (0) | Daylight (4300K) | RF24-105mm F4 L IS USM |
| `3K9A0383.CR3` | Canon EOS R5m2 (1.3.2) | User Def. 3 `0x23` (CO Omni TLDT) | 1 / -2 / 0 | Standard | Off (0) | Daylight (4300K) | RF24-105mm F4 L IS USM |
| `3K9A0426.CR3` | Canon EOS R5m2 (1.3.1) | Faithful `0x85` | 0 / 0 / 0 | Standard | Off (0) | Daylight (5300K) | RF24-105mm F4 L IS USM |

### Honest Verification Boundary (Zero Fabrication)

- **Zero true `Canon Standard (0x81, C=0, S=0, T=0)` samples exist in either the 7 `Desktop\RAW\` `.CR3` files or the earlier 5 Desktop `.cr3` files.** Specifically: `3K9A0176` & `3K9A0426` are genuine **`Canon Faithful (0x85, C=0, S=0, T=0)`**, `3K9A0078` & `3K9A0308` are genuine **`Canon Landscape (0x83, C=0, S=0, T=0)`**, and the remaining three (`3K9A0002`, `3K9A0123`, `3K9A0383`) were shot with custom `.pf3` Picture Styles (`GR3 Nega P TLDT`, `CO Omni TLDT`).
- **What IS verified**: All 21 v4 LUTs were rendered through bit-exact `simulateR52Hardware17()` onto the 4 genuine built-in Canon Picture Style photos (`3K9A0176`, `3K9A0426`, `3K9A0078`, `3K9A0308`) and visually inspected across contact boards (`tools/visual_checks/v4_board_{fuji,ricoh,kodak_agfa,cine}.png`). Quantitative image deltas on the two `Canon Faithful` portrait+foliage scenes are recorded below.
- **What is NOT yet calibrated (remaining real-world gap)**: Because we do not yet have paired **linear RAW + Canon Standard (`0x81`, C=0/S=0/T=0) + reference camera (Fuji/Ricoh) ColorChecker 24/SG** shots under controlled D65/daylight illumination, we explicitly do **not** apply fabricated global dilution. Once paired shots are supplied, `tools/calibrate_camera_match.mjs --pairs` (`LOOCV mean = 0.232 dE`, `negTet = 0/196608`) is ready to fit an exact camera-to-camera base transform.

### Quantitative Real-Photo Deltas on Genuine `Canon Faithful` Scenes (`3K9A0176` + `3K9A0426`, Bit-Exact R5II 17³)

| LUT Name | Mean ΔL* | Chroma Ratio | Skin ΔHue | Skin Chroma Ratio | Shadow Crush Δ% | Highlight Clip Δ% |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Fuji NC - Classic Neg | +1.43 | 0.700 | +2.5° | 1.038 | +1.61% | +0.26% |
| Fuji NN - Nostalgic Neg | +0.44 | 0.939 | +5.9° | 1.145 | -1.62% | -0.22% |
| Fuji CC - Classic Chrome | -0.38 | 0.759 | -4.1° | 0.858 | +2.95% | +0.04% |
| Fuji RA - Reala Ace | +1.44 | 1.013 | +1.4° | 0.958 | -0.69% | +0.15% |
| Fuji ET - Eterna | +0.73 | 0.705 | +0.1° | 0.725 | -2.58% | -0.24% |
| Fuji CN - Superia 400 RT | +4.11 | 0.953 | +7.5° | 1.278 | +1.81% | -0.24% |
| Ricoh PF - Positive Film | -2.07 | 1.311 | -3.7° | 1.437 | +4.82% | -0.19% |
| Ricoh NF - Negative Film | +0.38 | 0.849 | -4.3° | 1.004 | +2.75% | -0.52% |
| Ricoh BB - Bleach Bypass | +0.94 | 0.738 | -2.6° | 0.755 | +3.84% | -0.01% |
| Ricoh BW - Hi-Contrast BW | -0.57 | 0.000 | B&W | B&W | +4.74% | +0.69% |
| Kodak CN - Portra 160 RT | +2.72 | 1.045 | +5.7° | 1.147 | +4.12% | -0.05% |
| Kodak CN - Portra 400 RT | +3.40 | 0.947 | +3.7° | 1.192 | +3.49% | +0.06% |
| Kodak CN - Portra 800 RT | +2.21 | 1.156 | +3.3° | 1.350 | +1.68% | +0.09% |
| Kodak CN - Gold 200 RT | +2.14 | 1.088 | -2.9° | 1.436 | -2.57% | +0.04% |
| Kodak CN - Ektar 100 RT | -2.37 | 0.804 | -1.1° | 1.071 | -0.16% | -0.87% |
| Kodak K14 - Kodachrome 64 RT | +1.10 | 0.783 | +3.8° | 1.066 | +4.91% | +0.01% |
| Kodak BW - Tri-X 400 RT | +3.71 | 0.000 | B&W | B&W | -2.60% | +0.76% |
| Agfa CN - Vista 200 | -0.88 | 1.043 | -2.6° | 1.321 | +6.69% | +0.15% |
| Cine Look - Teal Orange | +2.03 | 0.897 | +2.6° | 1.071 | +2.28% | -0.17% |
| Cine Look - Black Gold | -0.06 | 0.431 | +4.4° | 1.054 | +3.21% | -1.36% |
| CineStill Cine - 800T Night | +3.59 | 0.959 | +0.1° | 1.038 | -0.52% | +0.14% |

---

## 6. Reproducible Commands

```sh
# 1. Rebuild all 21 v4 LUTs from upstream sources
node tools/optimize_luts.mjs

# 2. Run full strict R5II compatibility & colorimetric gates (21/21 PASS)
node tools/verify_r52_compat.mjs --json tools/v4_verify.json

# 3. Run full 16^3 midpoint + non-identity Canon Standard baseline stress analysis
node tools/analyze_luts.mjs --json tools/v4_analyze.json

# 4. Run camera-to-camera calibration solver self-test (LOOCV + 6-tet audit)
node tools/calibrate_camera_match.mjs --self-test

# 5. Inspect Desktop\RAW\ EXIF (read-only) & render visual boards
node tools/inspect_desktop_raw.mjs
node tools/diagnose_real_photos.mjs

# 6. Regenerate this report deterministically from live JSON outputs
node tools/generate_report.mjs
```
