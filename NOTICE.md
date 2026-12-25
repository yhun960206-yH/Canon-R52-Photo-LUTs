# 第三方来源、署名与改动说明（NOTICE）

本仓库收录的 21 款 `.cube` 3D LUT 中，18 款为基于开源社区项目的衍生适配版本，3 款为本仓库原创调校版本。以下逐一列明上游来源、许可协议与所做改动。

---

## 1. 富士胶片模拟（5 款）— CC BY-NC-SA 4.0

- **上游项目**：[abpy/FujifilmCameraProfiles](https://github.com/abpy/FujifilmCameraProfiles)
- **上游许可**：[Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
- **涉及文件**：
  - `luts/NC Fuji Classic Neg.cube`（源自 `provia conversion luts/Provia to Classic Neg sRGB.cube`）
  - `luts/NN Fuji Nostalgic Neg.cube`（源自 `provia conversion luts/Provia to Nostalgic Neg sRGB.cube`）
  - `luts/CC Fuji Classic Chrome.cube`（源自 `cube lut/provia_sRGB.cube` 与 `cube lut/classic chrome_sRGB.cube`）
  - `luts/RA Fuji Reala Ace.cube`（源自 `cube lut/provia_sRGB.cube` 与 `cube lut/reala ace_sRGB.cube`）
  - `luts/Fuji Eterna.cube`（源自 `cube lut/provia_sRGB.cube` 与 `cube lut/eterna_sRGB.cube`）
- **所做改动**：
  - `NC` 与 `NN` 由上游 `32³` Provia 直出转换表经四面体插值重采样为 `33³`，并标准化为 R52 兼容的 `DOMAIN_MIN 0 0 0` / `DOMAIN_MAX 1 1 1` 文本格式。
  - `CC`、`RA`、`Eterna` 对上游 `provia_sRGB.cube` 在 `33³` 网格上求解内点逆映射并与目标 LUT 复合，再对边界出域点采用离散拉普拉斯调和延拓消除色阶跳变，以适配相机标准（Standard）sRGB 直出。

---

## 2. 理光 GR 风格（3 款）— 自由再分发，须注明来源

- **上游项目**：[yunmin311/nikon-np3-recipes](https://github.com/yunmin311/nikon-np3-recipes)
- **上游许可**：配方与衍生 LUT 文件允许自由下载、使用、修改与再分发，须保留来源说明。
- **涉及文件**：
  - `luts/Ricoh Positive Film.cube`（源自 `gr-hdf-positive-film/GRHDF_POSFILM_sRGB.cube`）
  - `luts/Ricoh Negative Film.cube`（源自 `gr-hdf-negative-film/GRHDF_NEGFILM_sRGB.cube`）
  - `luts/Ricoh Bleach Bypass.cube`（源自 `gr-hdf-bleach/GRHDF_BLEACH_sRGB.cube`）
- **所做改动**：
  - 保留原有 `33³` display-referred sRGB 色彩映射，统一清理头部注释、规范化为 R52 兼容的 ASCII LF 文本格式并校验数值范围。

---

## 3. 柯达金 200（1 款）— CC BY-SA 4.0

- **上游项目**：
  - [sjclijie/grmod-origin-luts](https://github.com/sjclijie/grmod-origin-luts)（`lut/gold-200-premier-v1.cube`）
  - 原始光谱模型：[andreavolpato/spektrafilm](https://github.com/andreavolpato/spektrafilm)（作者 Andrea Volpato）
- **上游许可**：[Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
- **涉及文件**：
  - `luts/Kodak Gold 200.cube`
- **所做改动**：
  - 将上游 `65³` sRGB 直出 LUT 经四面体插值重采样为 R52 兼容的 `33³` 网格并规范化格式。

---

## 4. 经典胶片与青橙风格（9 款）— RawTherapee Film Simulation / HaldCLUT

- **上游项目**：
  - [cedeber/hald-clut](https://github.com/cedeber/hald-clut)
  - [RawTherapee Film Simulation Collection](https://rawpedia.rawtherapee.com/Film_Simulation)（含 Pat David / G'MIC 开源胶片模拟与 CreativePack-1）
- **涉及文件**：
  - `luts/Kodak Portra 400.cube`（源自 `Kodak Portra 400 2.png`）
  - `luts/Kodak Portra 160.cube`（源自 `Kodak Portra 160 2.png`）
  - `luts/Kodak Portra 800.cube`（源自 `Kodak Portra 800 2.png`）
  - `luts/Kodak Ektar 100.cube`（源自 `Kodak Ektar 100.png`）
  - `luts/Kodak Kodachrome 64.cube`（源自 `Kodak Kodachrome 64.png`）
  - `luts/Kodak Tri-X 400 BW.cube`（源自 `Kodak TRI-X 400 2.png`）
  - `luts/Fuji Superia 400.cube`（源自 `Fuji Superia 400 2.png`）
  - `luts/Agfa Vista 200.cube`（源自 `Agfa Vista 200.png`）
  - `luts/Cine Teal Orange.cube`（源自 `CreativePack-1/TealOrange.png`）
- **所做改动**：
  - 将无损 `64³`（512×512）HaldCLUT PNG 解码后经四面体插值重采样为 `33³` `.cube` 并规范化为 R52 兼容文本格式。

---

## 5. 本仓库原创调校（3 款）

- **涉及文件**：
  - `luts/Cine Black Gold.cube`
  - `luts/CineStill 800T Night.cube`
  - `luts/Ricoh Hi-Contrast BW.cube`
- **说明**：基于平滑色相权重、饱和度衰减与柔性电影 S 曲线在 `33³` sRGB 空间独立生成，按本仓库 CC BY-NC-SA 4.0 许可发布。
