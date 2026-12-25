# 第三方来源、署名与改动说明（NOTICE）

本仓库收录的 21 款 `.cube` 3D LUT 中，18 款为基于开源社区项目的衍生适配版本，3 款为本仓库原创调校版本。以下逐一列明上游来源、许可协议与所做改动。

---

## 1. 富士胶片模拟（5 款）— CC BY-NC-SA 4.0

- **上游项目**：[abpy/FujifilmCameraProfiles](https://github.com/abpy/FujifilmCameraProfiles)
- **上游许可**：[Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
- **涉及文件**：
  - `luts/Fuji NC - Classic Neg.cube`（源自 `provia conversion luts/Provia to Classic Neg sRGB.cube`）
  - `luts/Fuji NN - Nostalgic Neg.cube`（源自 `provia conversion luts/Provia to Nostalgic Neg sRGB.cube`）
  - `luts/Fuji CC - Classic Chrome.cube`（源自 `cube lut/provia_sRGB.cube` 与 `cube lut/classic chrome_sRGB.cube`）
  - `luts/Fuji RA - Reala Ace.cube`（源自 `cube lut/provia_sRGB.cube` 与 `cube lut/reala ace_sRGB.cube`）
  - `luts/Fuji ET - Eterna.cube`（源自 `cube lut/provia_sRGB.cube` 与 `cube lut/eterna_sRGB.cube`）
- **所做改动**：
  - `NC` 与 `NN` 由上游 `32³` Provia 直出转换表经四面体插值重采样为 `33³`，并施加中性轴锚定的轻量化 C² 双调和抛光（上游真值偏差 `0.012–0.013 ΔE`，消除负雅可比折叠与内部硬截断）。
  - `CC`、`RA`、`Eterna` 使用正向模型稀疏共轭梯度（CG）全局优化直接拟合 `L(Provia(x)) ≈ Target(x)` 并做双程色域外双调和边界抛光，将全色域真值误差降低 2×–4×、消除边界尖刺并适配 R52 的 `17³` 机内硬件表合成。

---

## 2. 理光 GR 风格（3 款）— 自由再分发，须注明来源

- **上游项目**：[yunmin311/nikon-np3-recipes](https://github.com/yunmin311/nikon-np3-recipes)
- **上游许可**：配方与衍生 LUT 文件允许自由下载、使用、修改与再分发，须保留来源说明。
- **涉及文件**：
  - `luts/Ricoh PF - Positive Film.cube`（源自 `gr-hdf-positive-film/GRHDF_POSFILM_sRGB.cube`）
  - `luts/Ricoh NF - Negative Film.cube`（源自 `gr-hdf-negative-film/GRHDF_NEGFILM_sRGB.cube`）
  - `luts/Ricoh BB - Bleach Bypass.cube`（源自 `gr-hdf-bleach/GRHDF_BLEACH_sRGB.cube`）
- **所做改动**：
  - 保留原有 `33³` display-referred sRGB 色彩基调，通过 C² 双调和去噪消除原始 NP3 导出的 8-bit 量化台阶（R52 机内 `17³` 硬件重采样误差降低约 60%），将 `Positive Film` / `Bleach Bypass` 的暗部平切平台替换为平滑胶片暗部脚，并对 `Positive Film` 加入宽包络肤色饱和度保护以适配佳能 Standard 直出。

---

## 3. 柯达金 200（1 款）— CC BY-SA 4.0

- **上游项目**：
  - [sjclijie/grmod-origin-luts](https://github.com/sjclijie/grmod-origin-luts)（`lut/gold-200-premier-v1.cube`）
  - 原始光谱模型：[andreavolpato/spektrafilm](https://github.com/andreavolpato/spektrafilm)（作者 Andrea Volpato）
- **上游许可**：[Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
- **涉及文件**：
  - `luts/Kodak CN - Gold 200 RT.cube`
- **所做改动**：
  - 将上游 `65³` sRGB 直出 LUT 经抗混叠高斯预滤波重采样为 `33³`，恢复显示参考高光白点与平滑胶片高光肩（修复原打印纸密度模型的灰闷白点与冷青高光偏色），并通过双调和平滑显著降低高饱和度色域折叠。

---

## 4. 经典胶片与青橙风格（9 款）— RawTherapee Film Simulation / HaldCLUT

- **上游项目**：
  - [cedeber/hald-clut](https://github.com/cedeber/hald-clut)
  - [RawTherapee Film Simulation Collection](https://rawpedia.rawtherapee.com/Film_Simulation)（含 Pat David / G'MIC 开源胶片模拟与 CreativePack-1）
- **涉及文件**：
  - `luts/Kodak CN - Portra 400 RT.cube`（源自 `Kodak Portra 400 2.png`）
  - `luts/Kodak CN - Portra 160 RT.cube`（源自 `Kodak Portra 160 2.png`）
  - `luts/Kodak CN - Portra 800 RT.cube`（源自 `Kodak Portra 800 2.png`）
  - `luts/Kodak CN - Ektar 100 RT.cube`（源自 `Kodak Ektar 100.png`）
  - `luts/Kodak K14 - Kodachrome 64 RT.cube`（源自 `Kodak Kodachrome 64.png`）
  - `luts/Kodak BW - Tri-X 400 RT.cube`（源自 `Kodak TRI-X 400 2.png`）
  - `luts/Fuji CN - Superia 400 RT.cube`（源自 `Fuji Superia 400 2.png`）
  - `luts/Agfa CN - Vista 200.cube`（源自 `Agfa Vista 200.png`）
- **所做改动**：
  - 将无损 `144³`（1728×1728，Hald Level 12）与 `256³`（4096×4096，Hald Level 16）HaldCLUT PNG 经 3×3×3 高斯抗混叠预滤波重采样为 `33³`，施加 C² 软膝色域回收消除内部硬截断与 8-bit 噪点尖刺；其中对 `Kodachrome 64` 校正老化品红中性轴漂移，对 `Portra 800` 校正肤色黄绿偏与高光青偏，对 `Ektar 100` 增加保白点胶片高光肩，对 `Superia 400` 柔化暗部过重绿偏，对 `Tri-X 400 BW` 做严格单色与光滑化重构。

---

## 5. 本仓库原创调校（4 款）

- **涉及文件**：
  - `luts/Cine Look - Teal Orange.cube`（v2 起改由本仓库在感知 OKLCh 空间独立重构，取代原 RawTherapee `TealOrange.png` 以彻底消除色域折叠、毒绿天空与肤色爆橙问题）
  - `luts/Cine Look - Black Gold.cube`
  - `luts/CineStill Cine - 800T Night.cube`
  - `luts/Ricoh BW - Hi-Contrast BW.cube`
- **说明**：基于色域安全 OKLCh 平滑色相包络、C² 胶片特性曲线与双调和抛光在 `33³` sRGB 空间独立生成（见 `tools/optimize_luts.mjs`），按本仓库 CC BY-NC-SA 4.0 许可发布。详细色彩科学分析与验证数据见 `docs/LUT_COLOR_SCIENCE_REPORT.md`。
