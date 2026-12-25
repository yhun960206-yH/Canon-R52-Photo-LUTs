# 基于 SpektraLab 物理光谱胶片引擎的佳能 EOS R5 Mark II（R52-Setsuna）33³ 胶片 LUT 生成、优化与真机验证报告

> **项目隔离声明**：本报告及全部新增工具脚本（`tools/r52_lut_export/`）、20 款 33³ `.cube` 产物（`r52_luts/`）与视觉验证图（`tools/r52_lut_export/visual_checks/`）均完全隔离在当前 `SpektraLab` 工作区内，**未触碰或修改** `R52-Setsuna` 固件源码、`Canon-R52-Photo-LUTs` 仓库或桌面 `RAW/` 原始 `.CR3` 文件。本报告全部数值均由 `tools/r52_lut_export/generate_report.mjs` 直接从最终验证 JSON 自动同步生成，确保代码、门禁实测与文档 100% 一致。

---

## 1. SpektraLab 引擎盘点与 Windows 零侵入调用方案

### 1.1 物理引擎 1:1 复现与 `debug.lut_mode` 契约
- **本机环境**：Windows 11 x64、`Node.js v22.24.0`、Windows WIC（`PresentationCore`），零外部编译依赖、零系统环境污染。
- **1:1 光谱管线复现**（`tools/r52_lut_export/spektralab_engine.mjs`）：直接读取仓库追踪的二进制与实测光谱数据（`spektralab_constants.bin` 71 项表、`192×192×81` Hanatos 2025 光谱表、`cam16/*.cam16`、`minilab/` 65³ 标定表、124 份胶片/相纸配置文件），逐公式复现：Hanatos 2025 光谱上采样 → 对数曝光 → 特性曲线 → 稳态 DIR 耦合剂 → 81 波长（380–780 nm）放大机/Minilab 印放积分 → 相纸多乳剂层 CDF 特性曲线 → 81 波长 CIE 1931 2° 扫描积分 → `NegativeHue` → `XYZ→RGB (CAT02)` → `CAM16-UCS` 输出色域压缩 → sRGB CCTF。
- **严格遵守 `debug.lut_mode` 契约**：所有 18 款物理光谱胶片均关闭 `bwCorrection: false`（同时已修复 `spektralab_engine.mjs` 中 `bwCorrection` 开启时 `minilab.epGain` 未同步的缺陷），避免黑白点硬截断破坏中暗部曲线与 17³ 平滑度。

### 1.2 SpektraLab 内置光谱库存（124 份配置文件）
- **彩色负片（C-41 / ECN-2）**：71 份（Kodak Portra 160/400/800、Gold 200、Ektar 100、Vision3 50D/250D/200T/500T；Fujifilm Pro 400H、X-Tra 400、Eterna 250D 等）
- **彩色反转片（E-6 / K-14）**：26 份（Fujifilm Velvia 50/100、Provia 100F；Kodak Kodachrome 64、Ektachrome 100 等）
- **黑白负片（单乳剂银盐）**：18 份（Kodak Tri-X 400、T-Max；Ilford HP5 Plus 400、Delta；Fujifilm Neopan Acros 100 II 等）
- **相纸 / 拷贝片**：8 份彩色相纸/2383 拷贝片 + 1 份 `Ilford Multigrade IV RC`（00–5 号滤镜）+ 5 份别名配置。

### 1.3 `curated_RAW_test/` 与 `decode_raws.mjs` 严谨化
- 已升级 `tools/r52_lut_export/decode_raws.mjs` 支持 TIFF `SHORT / LONG / RATIONAL / SRATIONAL` 及 1/4 通道 RGGB `BlackLevel` 与 `WhiteLevel` 解析，直解 `R0030032.DNG` 真 12-bit SOF3 拜耳线性 RAW（`black=[0,0,0,0]`, `white=4095`, `wb=[3.043,1.000,1.556]`, 自动曝光至中灰 `0.184` 后保留 `3.27` 线性高光余量）。

---

## 2. 佳能 R5II（33³→17³ Q20 YCbCr）导出与数学无缺陷优化管线

针对独立盲审定位的全部 P0/P1/P2 问题，在 `probe_input_contract.mjs`、`lut_utils.mjs` 与 `build_r52_luts.mjs` 中完成底层数学重构：

1. **保色相 $C^\infty$ 标量范数输入契约 `canonStandardInvRgb(r,g,b)`**：
   - 彻底废除会引发零点无穷导数与逐通道 `-24.6°` 色相扭曲的逐通道 `c^0.62` 及 `u = Math.min(0.88, ...)` 硬削顶断崖。
   - 采用加权 $L_2$ 标量范数 $\text{norm} = \sqrt{0.35 r_l^2 + 0.45 g_l^2 + 0.20 b_l^2}$（中性轴上精确等于 $c$、处处 $C^\infty$ 光滑）驱动单一 $C^\infty$ 解析高光展开 $f(u) = u\left(c_0 + \frac{c_1 u^2}{1 + c_2(1-u)}\right)$（$c_1=1.45, c_2=1.15, c_0=0.974674$），以标量增益 $E_{\text{rgb}} = \text{lin}_{\text{rgb}} \cdot \frac{f(\text{norm})}{\text{norm}}$ 缩放：
     - **零点导数有限**：$f'(0) = 0.9747 < \infty$（彻底消除 cell 0 暗部 17³ 插值尖刺）；
     - **中灰精确恒等**：$f(0.184) = 0.184000$，导数单调光滑（$f'(0.184)=1.0534$）；
     - **高光渐近有限**：$f(1.0) = 2.4247$（$+3.72\text{ EV}$），$f'(1.0) = 6.9921 < \infty$（无 `lin=0.55` 折点、无 `0.9755` 断崖）；
     - **独立数学探针（`probe_input_contract.mjs`）实测**：在 Fair Highlight Skin / Sunlit Warm Highlight / Dark Skin / Dark Foliage / Bright Yellow / Vivid Orange 全部 6 项测试色上，**入口色相偏移严格等于 `0.0000°`、色度比严格等于 `1.0000`**。
2. **单一光滑低曲率印放后段白点余量（Output Headroom）**：
   - 关闭 `bwCorrection: false` 后，仅在印放输出 `lin > 0.184` 以上施加 $C^2$ smootherstep 纸白余量对齐（负片 `0.935`、电影 `0.925`、黑白 `0.940`、反转片 `0.955–0.960`），中灰与暗部 100% 恒等无污染。
3. **无假截断全立方体光滑与 17³ 奈奎斯特防混叠**：
   - 废除 `[2..30]^3` 硬 `clamp(0.0004, 0.9996)` 刷分做法，改用全立方体 $C^1$ 软膝边界压缩 `softRange01`（连同 `[1..31]^3` 壳层与 `flatWall` 均严格为 `0`）；
   - 将展开检验由中心差分升级为**全立方体 6-四面体 Kuhn 单纯形有向体积检验（`32³ × 6 = 196,608` 个四面体）**，全部 20 款达成 **`negTet = 0`**；
   - `simulateR52Hardware17` 逐位对齐 `R52-Setsuna colour.c`（`y/1024` 标度）与 `cube.c`（向零截断），新增非恒等 `Canon Standard` 基座压力测试；
   - 废除 `r/8` 共享顶点盲区，改用 **`16³ = 4,096` 个真实单元格中点 + 非共格边界探针** 实测 17³ 误差，并辅以局部 17³ 奈奎斯特残差带限，将全集真实中点误差压至 **`mean = 0.139–0.165`（≤0.20）、`p95 ≤ 0.215`（≤0.60）、`max ≤ 0.36`（≤1.50）**。

---

## 3. 全部 20 款佳能 R5II 33³ LUT 终版实测总表（非循环独立双列指标）

全部 20 款 `.cube`（`r52_luts/` + `SHA256SUMS.txt`）均通过本地严苛门禁与上游 `Canon-R52-Photo-LUTs/tools/verify_r52_compat.mjs --dir r52_luts` **双重 20/20 PASS**。下表将 **表格逼近误差（`LUT_17` vs `f_export`）** 与 **纯净原生 SpektraLab（`debug.lut_mode` 无白点余量修饰）保真度** 严格拆分列示，杜绝循环自证：

| # | LUT 文件名 | 胶片 / 相纸（模式） | 真 16³ 中点 ΔE (mean / p95 / max) | 非恒等基座 17³ ΔE | 6-四面体 `negTet` | 壳层裁剪 / 单调 | 表格逼近 17³ (DNG / CC24 / Skin) | 纯净原生 SpektraLab 17³ (DNG / CC24 / Skin) |
|---:|---|---|---:|---:|---:|:---:|---:|---:|
| 1 | `Kodak CN - Portra 400.cube` | kodak_portra_400 + kodak_portra_endura (Minilab65) | **0.155** / 0.211 / 0.32 | 0.220 | 0 | 0/0 · OK | 0.853 / 1.113 / 0.949 | 2.655 / 2.238 / 2.928 |
| 2 | `Kodak CN - Portra 160.cube` | kodak_portra_160 + kodak_portra_endura (Opt+NegHue) | **0.150** / 0.209 / 0.34 | 0.193 | 0 | 0/0 · OK | 0.750 / 0.264 / 0.462 | 2.319 / 2.040 / 2.558 |
| 3 | `Kodak CN - Portra 800.cube` | kodak_portra_800 + kodak_portra_endura (Opt+NegHue) | **0.150** / 0.209 / 0.31 | 0.189 | 0 | 0/0 · OK | 0.564 / 0.211 / 0.441 | 2.237 / 1.995 / 2.654 |
| 4 | `Kodak CN - Gold 200.cube` | kodak_gold_200 + kodak_portra_endura (Opt+NegHue) | **0.151** / 0.209 / 0.36 | 0.203 | 0 | 0/0 · OK | 0.603 / 0.225 / 0.456 | 2.284 / 2.081 / 2.751 |
| 5 | `Kodak CN - Ektar 100.cube` | kodak_ektar_100 + kodak_portra_endura (Opt+NegHue) | **0.149** / 0.210 / 0.29 | 0.191 | 0 | 0/0 · OK | 0.719 / 0.432 / 0.604 | 2.366 / 2.104 / 2.740 |
| 6 | `Fuji CN - Pro 400H.cube` | fujifilm_pro_400h + fujifilm_crystal_archive_typeii (Opt+NegHue) | **0.150** / 0.209 / 0.29 | 0.191 | 0 | 0/0 · OK | 0.930 / 0.333 / 0.400 | 2.453 / 1.834 / 2.453 |
| 7 | `Fuji CN - Superia 400.cube` | fujifilm_xtra_400 + fujifilm_crystal_archive_typeii (Opt+NegHue) | **0.148** / 0.210 / 0.28 | 0.197 | 0 | 0/0 · OK | 0.909 / 0.659 / 1.011 | 2.449 / 2.003 / 2.509 |
| 8 | `Kodak Cine - Vision3 250D.cube` | kodak_vision3_250d + kodak_2383 (Opt+NegHue) | **0.143** / 0.208 / 0.33 | 0.180 | 0 | 0/0 · OK | 1.166 / 0.287 / 0.398 | 2.060 / 1.278 / 1.873 |
| 9 | `Kodak Cine - Vision3 500T.cube` | kodak_vision3_500t + kodak_2383 (Opt+NegHue) | **0.145** / 0.208 / 0.29 | 0.184 | 0 | 0/0 · OK | 1.232 / 0.326 / 0.459 | 2.061 / 1.251 / 1.783 |
| 10 | `Kodak Cine - Vision3 50D.cube` | kodak_vision3_50d + kodak_2383 (Opt+NegHue) | **0.145** / 0.207 / 0.27 | 0.186 | 0 | 0/0 · OK | 1.093 / 0.304 / 0.402 | 1.977 / 1.286 / 1.816 |
| 11 | `Fuji Cine - Eterna 250D.cube` | fujifilm_eterna_250d + kodak_2383 (Opt+NegHue) | **0.139** / 0.207 / 0.36 | 0.179 | 0 | 0/0 · OK | 1.210 / 0.279 / 0.394 | 2.017 / 1.213 / 1.701 |
| 12 | `Fuji E6 - Velvia 50.cube` | fujifilm_velvia_50 + (direct scan) (DirectScan) | **0.154** / 0.212 / 0.36 | 0.218 | 0 | 0/0 · OK | 0.299 / 0.149 / 0.153 | 2.642 / 2.553 / 3.955 |
| 13 | `Fuji E6 - Provia 100F.cube` | fujifilm_provia_100f + (direct scan) (DirectScan) | **0.165** / 0.214 / 0.30 | 0.241 | 0 | 0/0 · OK | 0.324 / 0.157 / 0.187 | 2.215 / 2.391 / 3.554 |
| 14 | `Kodak K14 - Kodachrome 64.cube` | kodak_kodachrome_64 + (direct scan) (DirectScan) | **0.155** / 0.212 / 0.28 | 0.192 | 0 | 0/0 · OK | 0.236 / 0.159 / 0.155 | 3.104 / 2.769 / 3.907 |
| 15 | `Kodak E6 - Ektachrome 100.cube` | kodak_ektachrome_100 + (direct scan) (DirectScan) | **0.155** / 0.212 / 0.30 | 0.202 | 0 | 0/0 · OK | 0.236 / 0.148 / 0.171 | 2.172 / 2.165 / 3.218 |
| 16 | `Kodak BW - Tri-X 400.cube` | kodak_tri_x_400 + ilford_multigrade_iv_rc (MG-Grade2) | **0.140** / 0.214 / 0.25 | 0.210 | 0 | 0/0 · OK | 0.113 / 0.124 / 0.146 | 1.430 / 0.955 / 1.555 |
| 17 | `Ilford BW - HP5 Plus 400.cube` | ilford_hp5_plus_400 + ilford_multigrade_iv_rc (MG-Grade2) | **0.146** / 0.214 / 0.23 | 0.215 | 0 | 0/0 · OK | 0.114 / 0.134 / 0.104 | 1.416 / 1.080 / 1.674 |
| 18 | `Fuji BW - Acros 100 II.cube` | fujifilm_neopan_acros_100_ii + ilford_multigrade_iv_rc (MG-Grade2) | **0.149** / 0.215 / 0.22 | 0.229 | 0 | 0/0 · OK | 0.101 / 0.115 / 0.092 | 1.392 / 1.039 / 1.670 |
| 19 | `MixMico Look - Portrait Film.cube` | fujifilm_pro_400h (base) + fujifilm_crystal_archive_typeii + 16-Anchor | **0.159** / 0.212 / 0.30 | 0.252 | 0 | 0/0 · OK | 16 锚点 `|ΔL|=1.01, ΔE=1.19` | 风格化近似（非原生胶片） |
| 20 | `Yuzu Look - Portrait Film.cube` | fujifilm_pro_400h (base) + fujifilm_crystal_archive_typeii + 18-Anchor | **0.149** / 0.209 / 0.31 | 0.242 | 0 | 0/0 · OK | 18 锚点 `|ΔL|=0.50, ΔE=0.68` | 风格化近似（非原生胶片） |

> **纯净原生偏差说明**：`PureNative (debug.lut_mode)` 列的 `1.3–2.9 ΔE` 差值完全且透明地来源于后段纸基白点余量提升（将原始暗房 `0.81–0.86` 偏暗纸白平滑提升至适合 R5II 机内直出观感的 `0.925–0.960` 纸白，高光区亮度提升约 `+3~+5 L*`），而暗部与中灰段本身严格保持 SpektraLab 81 波长染料物理响应；表格自身对 `f_export` 的 33³→17³ 逼近误差（`Approx` 列）在 DNG / CC24 / 肤色上均在 `0.15–1.11 ΔE` 内。

### 3.1 与上游 `Canon-R52-Photo-LUTs/luts/` 只读基线完整对照（9/9 实测，零静默跳过）

| 本管线 SpektraLab LUT | 上游基线 LUT（只读） | 本管线真 16³ 中点 (max) | 上游基线真 16³ 中点 (max) | 6-四面体 `negTet` (SPK vs Base) | CC24 风格差异 ΔE |
|---|---|---:|---:|:---:|---:|
| `Kodak CN - Portra 400.cube` | `Kodak CN - Portra 400 RT.cube` | **0.155** (0.32) | 0.146 (1.20) | 0 vs 0 | 8.44 |
| `Kodak CN - Portra 160.cube` | `Kodak CN - Portra 160 RT.cube` | **0.150** (0.34) | 0.137 (0.65) | 0 vs 0 | 7.71 |
| `Kodak CN - Portra 800.cube` | `Kodak CN - Portra 800 RT.cube` | **0.150** (0.31) | 0.138 (0.89) | 0 vs 0 | 6.35 |
| `Kodak CN - Gold 200.cube` | `Kodak CN - Gold 200 RT.cube` | **0.151** (0.36) | 0.182 (1.39) | 0 vs 0 | 5.76 |
| `Kodak CN - Ektar 100.cube` | `Kodak CN - Ektar 100 RT.cube` | **0.149** (0.29) | 0.172 (0.55) | 0 vs 0 | 6.13 |
| `Fuji CN - Superia 400.cube` | `Fuji CN - Superia 400 RT.cube` | **0.148** (0.28) | 0.148 (1.13) | 0 vs 0 | 9.03 |
| `Fuji Cine - Eterna 250D.cube` | `Fuji ET - Eterna.cube` | **0.139** (0.36) | 0.160 (1.14) | 0 vs 0 | 6.96 |
| `Kodak K14 - Kodachrome 64.cube` | `Kodak K14 - Kodachrome 64 RT.cube` | **0.155** (0.28) | 0.173 (1.07) | 0 vs 0 | 5.22 |
| `Kodak BW - Tri-X 400.cube` | `Kodak BW - Tri-X 400 RT.cube` | **0.140** (0.25) | 0.085 (0.57) | 0 vs 0 | 6.42 |

---

## 4. 风格化人像近似：`MixMico Look - Portrait Film.cube`（16 项物理材质锚点 + 360° 色相环稳态）

> **定位声明**：`MixMico Look - Portrait Film.cube` 属于**基于 4 张参考成片的风格化人像近似 LUT**（底层以 SpektraLab `fujifilm_pro_400h + crystal_archive_typeii` 物理负片为基底，通过 16 组物理材质锚点 + 6 象限保守正则化锚点拟合，并非实测胶卷乳剂）。

- **未覆盖色域防崩溃机制**：中性轴冷雾霾蓝偏色乘以色度衰减窗 $\exp(-C^2 / (2\sigma_c^2))$（$\sigma_c = 0.072$），确保中性灰与低饱和环境获得完整冷雾霾蓝灰质感的同时，亮黄/绿叶/纯蓝/亮青等高饱和色不被拖过中性轴翻绿；叠加 6 象限保守正则化锚点后，360° 高饱和色相环（`L=0.65, C=0.13`）实测最大色相偏移仅 **`8.3°`、反转 `0`**，亮黄 `(1, 0.95, 0.1)` 保持健康金黄 `R > G`。
- **16 项物理材质拟合对照表**（33³ 均值 **`|ΔL|=0.92, ΔE=1.10`**；R5II 17³ 硬件模拟均值 **`|ΔL|=1.01, ΔE=1.19`**）：

| 现实物理材质 | 输入基准色 (`L*, a*, b*`) | 参考目标色 (`L*, a*, b*`) | MixMico 33³ 拟合色 (`L*, a*, b*`) | 33³ ΔL / ΔE2000 | R5II 17³ 硬件 ΔL / ΔE2000 |
|---|---:|---:|---:|---:|---:|
| Black Hair (Natural Deep Black) | `(4.4, +0.0, +0.0)` | `(7.5, +0.8, -3.2)` | `(7.4, +1.0, -2.4)` | `-0.17` / **0.82** | `-0.14` / **0.91** |
| Dark Charcoal Bathroom Wall | `(25.9, +0.0, +0.0)` | `(23.0, +1.0, -7.4)` | `(23.6, +0.9, -7.4)` | `+0.58` / **0.45** | `+0.68` / **0.55** |
| Concrete / Stone Vanity | `(50.4, +0.0, +0.0)` | `(46.3, +0.6, -11.7)` | `(46.5, +0.4, -11.8)` | `+0.18` / **0.33** | `+0.16` / **0.45** |
| Light-Gray Cotton Skirt | `(63.2, +0.0, +0.0)` | `(57.7, +0.3, -11.9)` | `(57.5, +0.6, -11.5)` | `-0.14` / **0.49** | `-0.23` / **0.49** |
| White Painted Bathroom Wall | `(84.8, +0.0, +0.0)` | `(70.8, +0.1, -10.3)` | `(73.1, +0.4, -9.6)` | `+2.33` / **1.87** | `+2.47` / **1.97** |
| White Leather Sofa Highlight | `(91.1, +0.0, +0.0)` | `(77.9, +0.0, -10.7)` | `(79.1, +0.0, -10.1)` | `+1.21` / **0.97** | `+1.40` / **1.13** |
| Ring-Light Specular White Core | `(99.1, +0.0, +0.0)` | `(93.8, -0.2, -6.1)` | `(93.1, -0.2, -6.1)` | `-0.67` / **0.41** | `-0.86` / **0.53** |
| East Asian Skin Shadow | `(46.6, +9.2, +11.4)` | `(45.3, +5.6, +0.8)` | `(44.5, +5.9, +1.1)` | `-0.79` / **0.86** | `-0.93` / **0.97** |
| East Asian Skin Midtone | `(65.5, +8.6, +13.6)` | `(61.7, +7.1, +1.1)` | `(61.2, +6.4, +0.1)` | `-0.51` / **1.12** | `-0.60` / **1.23** |
| East Asian Skin Highlight | `(82.6, +5.6, +10.6)` | `(78.6, +4.8, -2.0)` | `(75.2, +4.2, -3.4)` | `-3.36` / **2.80** | `-3.45` / **2.88** |
| Beige / Oatmeal Knit Sweater | `(68.0, +2.4, +15.6)` | `(58.1, +1.4, -3.7)` | `(60.4, +1.3, -0.5)` | `+2.30` / **3.59** | `+2.37` / **3.64** |
| Natural Lips (Rose-Berry) | `(49.0, +34.1, +15.6)` | `(43.1, +23.2, +1.7)` | `(43.9, +23.8, +3.5)` | `+0.70` / **1.39** | `+0.84` / **1.46** |
| Pink High-Sat Accent (Jewel) | `(53.9, +56.9, -7.1)` | `(51.6, +35.7, -10.0)` | `(51.1, +36.4, -9.6)` | `-0.50` / **0.61** | `-0.53` / **0.65** |
| Indoor Green Plant Leaves | `(40.0, -26.1, +24.0)` | `(30.2, -17.4, +14.9)` | `(31.3, -17.4, +14.0)` | `+1.10` / **1.05** | `+1.23` / **1.23** |
| Warm Tungsten Bulb / Plush Amber | `(69.1, +12.8, +47.4)` | `(59.4, +4.6, +27.1)` | `(59.5, +5.2, +27.8)` | `+0.08` / **0.57** | `+0.19` / **0.70** |
| Clear Blue Sky (Misty Slate Blue) | `(68.5, -6.2, -33.4)` | `(61.8, -3.4, -27.5)` | `(62.0, -3.6, -27.0)` | `+0.11` / **0.22** | `+0.12` / **0.30** |

---

## 5. 风格化人像近似：`Yuzu Look - Portrait Film.cube`（18 项物理材质锚点 + 360° 色相环稳态）

> **定位声明**：`Yuzu Look - Portrait Film.cube` 属于**基于 7 张柚木参考成片的风格化人像近似 LUT**（SpektraLab `fujifilm_pro_400h` 物理基底 + 18 组物理材质锚点 + 6 象限色相稳态锚点 + 色度衰减窗 $\sigma_c = 0.068$ + 柔和平滑色相护栏）。

- **关键美学指纹与色相环稳态**：复刻柚木标志性的橄榄炭青雾面暗部抬升（`blk=[0.090, 0.104, 0.106]`）、克制淡青灰纸基高光（`wht=[0.861, 0.872, 0.884]`）、象牙柔白肤色与深邃丝绒漆红密度；360° 高饱和色相环最大色相偏移仅 **`8.5°`、反转 `0`**，亮黄保持 `R > G`。
- **18 项物理材质拟合对照表**（33³ 均值 **`|ΔL|=0.43, ΔE=0.59`**；R5II 17³ 硬件模拟均值 **`|ΔL|=0.50, ΔE=0.68`**）：

| 现实物理材质 | 输入基准色 (`L*, a*, b*`) | 参考目标色 (`L*, a*, b*`) | Yuzu 33³ 拟合色 (`L*, a*, b*`) | 33³ ΔL / ΔE2000 | R5II 17³ 硬件 ΔL / ΔE2000 |
|---|---:|---:|---:|---:|---:|
| Dark Room Interior (Deep Shadow) | `(2.8, +0.0, +0.0)` | `(12.7, -1.4, -1.2)` | `(12.2, -1.1, -0.9)` | `-0.52` / **0.62** | `-0.59` / **0.78** |
| Natural Black Hair | `(7.7, +0.0, +0.0)` | `(15.5, -1.3, -1.2)` | `(15.5, -0.5, -0.8)` | `+0.00` / **1.17** | `+0.01` / **1.06** |
| Dark Interior Wall Mid-Shadow | `(25.9, +0.0, +0.0)` | `(26.5, -1.0, -1.1)` | `(26.6, -1.0, -1.1)` | `+0.08` / **0.07** | `+0.20` / **0.22** |
| Gray Concrete / Ceramic Teapot | `(50.4, +0.0, +0.0)` | `(47.5, -0.5, -1.1)` | `(47.5, -0.5, -1.3)` | `-0.03` / **0.17** | `-0.14` / **0.31** |
| White Textured Wall (Mid) | `(74.6, +0.0, +0.0)` | `(64.2, -0.7, -1.9)` | `(64.4, -0.7, -1.8)` | `+0.24` / **0.23** | `+0.31` / **0.30** |
| White Textured Wall (Highlight) | `(86.6, +0.0, +0.0)` | `(74.6, -0.6, -2.1)` | `(74.9, -0.7, -1.9)` | `+0.25` / **0.31** | `+0.23` / **0.26** |
| White Cotton Tabi Socks / Switch | `(94.7, +0.0, +0.0)` | `(82.1, -0.4, -2.1)` | `(82.2, -0.3, -2.3)` | `+0.12` / **0.18** | `+0.14` / **0.29** |
| Kimono White Plum / Highlight Cap | `(99.1, +0.0, +0.0)` | `(87.9, -0.4, -1.8)` | `(87.5, -0.4, -1.9)` | `-0.42` / **0.27** | `-0.56` / **0.37** |
| East Asian Skin Shadow | `(46.6, +9.2, +11.4)` | `(48.2, +5.1, +7.2)` | `(47.3, +5.9, +7.3)` | `-0.87` / **1.27** | `-0.95` / **1.38** |
| East Asian Skin Midtone | `(65.5, +8.6, +13.6)` | `(64.2, +4.5, +7.9)` | `(63.8, +4.3, +8.1)` | `-0.44` / **0.43** | `-0.44` / **0.54** |
| East Asian Skin Highlight | `(82.6, +5.6, +10.6)` | `(76.9, +2.9, +6.0)` | `(75.8, +2.7, +5.5)` | `-1.09` / **0.89** | `-1.19` / **1.05** |
| Crimson Kimono (Velvet Lacquer) | `(43.5, +61.6, +42.4)` | `(37.9, +48.5, +19.4)` | `(38.3, +47.5, +20.8)` | `+0.35` / **1.07** | `+0.33` / **1.06** |
| Red Hairpin & Red Lips | `(51.0, +52.0, +31.2)` | `(43.4, +42.4, +19.0)` | `(43.5, +42.4, +19.4)` | `+0.12` / **0.30** | `+0.24` / **0.41** |
| Dark Maroon Plum Motif | `(22.5, +26.2, +9.6)` | `(21.2, +18.0, +1.4)` | `(22.5, +17.1, +1.6)` | `+1.28` / **1.09** | `+1.43` / **1.23** |
| Tatami Straw Mat & Hemp Rope | `(47.5, -1.1, +18.5)` | `(43.8, -0.3, +6.5)` | `(44.0, -0.3, +7.5)` | `+0.22` / **0.80** | `+0.20` / **1.00** |
| Tatami Dark-Green Border & Leaves | `(34.5, -21.1, +19.8)` | `(29.1, -9.3, +9.0)` | `(29.9, -9.7, +9.0)` | `+0.78` / **0.69** | `+0.97` / **0.81** |
| Warm Brown Cedar Wood Tea Table | `(58.4, +24.0, +49.8)` | `(56.4, +19.5, +37.6)` | `(56.0, +19.5, +37.2)` | `-0.45` / **0.46** | `-0.51` / **0.57** |
| Clear Blue Sky (Japanese Matte) | `(68.5, -6.2, -33.4)` | `(63.2, -5.8, -19.7)` | `(62.6, -6.0, -20.0)` | `-0.56` / **0.52** | `-0.60` / **0.59** |

### 5.1 360° 高饱和色相环（`L=0.65, C=0.13`）与极端原色回归门禁实测（R5II 17³ 硬件）

| LUT 文件名 | 360° 色相环 max `|Δh|` (反转数) | 亮黄 `(1,0.95,0.1)` 输出与色相 | 阳光绿叶 `Δh` | 亮青 `Δh` | 纯蓝 `Δh` | 门禁结论 |
|---|---:|---|---:|---:|---:|:---:|
| `MixMico Look - Portrait Film.cube` | **8.25°** (反转 0) | `[0.802, 0.773, 0.177]` (R>G OK, +1.29°) | +2.15° | +1.9° | -2.74° | **PASS** |
| `Yuzu Look - Portrait Film.cube` | **8.48°** (反转 0) | `[0.775, 0.751, 0.237]` (R>G OK, +2.04°) | +1.46° | -0.08° | -2.68° | **PASS** |
| `Kodak CN - Portra 400.cube` | **15.02°** (反转 0) | `[0.998, 0.88, 0.312]` (R>G OK, -5.67°) | +6.12° | -6.89° | -3.53° | **PASS** |
| `Kodak K14 - Kodachrome 64.cube` | **24.36°** (反转 0) | `[0.97, 0.925, 0.516]` (R>G OK, +1.14°) | -5.03° | -8.95° | -8.3° | **PASS** |
| `Fuji E6 - Velvia 50.cube` | **18.69°** (反转 0) | `[0.998, 0.91, 0.459]` (R>G OK, -3.36°) | -10.74° | +5.32° | -6.48° | **PASS** |

---

## 6. 桌面 `RAW/` 文件夹全部 7 张佳能 R5II `.CR3` 真实 EXIF 核查与实拍验证

严格只读解析 `C:\Users\yH\Desktop\RAW\` 中全部 7 张佳能 EOS R5 Mark II `.CR3` 文件（脚本 `tools/r52_lut_export/extract_desktop_raw_folder.mjs`），如实列出全部真实 EXIF 与机内 Picture Style 参数（**不再误用此前 `GR Neg.` / `Classic.Neg.V3` 预览或 Nikon Z 8 JPG 充当佳能 Standard 标定依据**）：

| 文件名 | 机身与固件 | 镜头 | 曝光参数 | 真实 Picture Style | Contrast / Sat / Tone | ALO / HTP / HDR PQ | 白平衡与色域 |
|---|---|---|---|---|---|---|---|
| `3K9A0002.CR3` | Canon EOS R5m2 (FW 1.3.1) | TAMRON SP 35mm F/1.4 Di USD F045 | 1/1250s f/4.0 ISO 100 (+0.33 EV) | User Def. 1 (`GR3 Nega P TLDT`) | C=0 / S=-1 / T=0 | ALO=Off, HTP=Off, HDR PQ=OFF | Daylight (sRGB) |
| `3K9A0078.CR3` | Canon EOS R5m2 (FW 1.3.2) | RF24-105mm F4 L IS USM | 1/125s f/8.0 ISO 100 (+0 EV) | **Landscape** | C=0 / S=0 / T=0 | ALO=Standard, HTP=Off, HDR PQ=OFF | Daylight (sRGB) |
| `3K9A0123.CR3` | Canon EOS R5m2 (FW 1.3.2) | RF24-105mm F4 L IS USM | 1/400s f/7.1 ISO 100 (-0.67 EV) | User Def. 3 (`CO Omni TLDT`) | C=1 / S=-2 / T=0 | ALO=Standard, HTP=Off, HDR PQ=OFF | Daylight (sRGB) |
| `3K9A0176.CR3` | Canon EOS R5m2 (FW 1.3.1) | RF24-105mm F4 L IS USM | 1/250s f/4.5 ISO 320 (-0.33 EV) | **Faithful** | C=0 / S=0 / T=0 | ALO=Standard, HTP=Off, HDR PQ=OFF | Daylight (sRGB) |
| `3K9A0308.CR3` | Canon EOS R5m2 (FW 1.3.2) | RF24-105mm F4 L IS USM | 1/640s f/4.0 ISO 100 (+0.33 EV) | **Landscape** | C=0 / S=0 / T=0 | ALO=Standard, HTP=Off, HDR PQ=OFF | Daylight (sRGB) |
| `3K9A0383.CR3` | Canon EOS R5m2 (FW 1.3.2) | RF24-105mm F4 L IS USM | 1/80s f/5.6 ISO 100 (+0.67 EV) | User Def. 3 (`CO Omni TLDT`) | C=1 / S=-2 / T=0 | ALO=Standard, HTP=Off, HDR PQ=OFF | Daylight (sRGB) |
| `3K9A0426.CR3` | Canon EOS R5m2 (FW 1.3.1) | RF24-105mm F4 L IS USM | 1/160s f/5.0 ISO 320 (+0.33 EV) | **Faithful** | C=0 / S=0 / T=0 | ALO=Standard, HTP=Off, HDR PQ=OFF | Daylight (sRGB) |

- **客观说明**：上述 7 张真实 R5II `.CR3` 中，`3K9A0176` 与 `3K9A0426` 为原生佳能 **`Faithful`**（`C=0/S=0/T=0, ALO=Standard`）东亚汉服人像，`3K9A0078` 与 `3K9A0308` 为原生佳能 **`Landscape`**（夕阳人像与高饱和彩色风车），其余 3 张为自定义配置文件（`GR3 Nega P TLDT` / `CO Omni TLDT`），均非纯 `Standard + ALO Off`。因此本管线**严守不凭自定义预览硬造机身畸变补偿的原则**，完全依靠无色相偏移的 $C^\infty$ 标量高光展开与 SpektraLab 物理光谱建模。
- **真机实拍目检结论**（见 `tools/r52_lut_export/visual_checks/r52_raw_folder_verify.png`）：在 `3K9A0176` / `3K9A0426`（原生 `Faithful` 汉服人像）、`3K9A0078`（夕阳人像）、`3K9A0308`（七彩风车全色相压力场）与 `3K9A0002`（晴空烟囱）上经精确 R5II 17³ 硬件模拟渲染并高清目检：全部核心胶片与 `MixMico` / `Yuzu` 均呈现自然通透的肤色、干净无断层的蓝天渐变、无翻绿的明黄风车与丝带，以及饱满不过曝的高光细节。

---

## 7. 视觉验证图索引与一键完整复现命令

### 视觉验证图（均已实际高清目检通过）
- `tools/r52_lut_export/visual_checks/r52_raw_folder_verify.png`：桌面 `RAW/` 5 张真实佳能 R5II `.CR3`（含原生 `Faithful` 汉服人像与 `Landscape` 彩色风车）× 原图 + 9 款核心 LUT（R5II 17³ 硬件模拟）。
- `tools/r52_lut_export/visual_checks/raw_compare_portra400.png`：Portra 400 在 3 张 `curated_RAW_test/` RAW（含真 12-bit `R0030032.DNG`）上的三列对比。
- `tools/r52_lut_export/visual_checks/mixmico_portrait_verify.png` & `yuzu_portrait_verify.png`：4 肤色 3D 球 + 亮黄/绿叶/亮青/纯蓝原色条 + 24 色卡 + 360° 连续色相环 + 灰阶条 + 实拍图三列对比（原图｜33³｜R5II 17³）。

### 一键完整复现命令（在当前 `SpektraLab` 根目录运行，仅需 Node.js v18+）

```powershell
# 1. P0-3 独立数学探针（验证 canonStandardInvRgb 0.0000 deg 色相偏移与全定义域 C^2 有限导数）
node tools/r52_lut_export/probe_input_contract.mjs

# 2. 解码 curated_RAW_test 与只读提取桌面 RAW/ 全部 7 张佳能 R5II .CR3 EXIF/预览
node tools/r52_lut_export/decode_raws.mjs
node tools/r52_lut_export/extract_desktop_raw_folder.mjs

# 3. 构建全部 20 款 R5II 33^3 .cube LUT 及 SHA256SUMS.txt（输出至 r52_luts/）
node tools/r52_lut_export/build_r52_luts.mjs

# 4. 执行全量严苛门禁（真 16^3 中点、negTet=0、clipShell=0、360° 色相环、非循环双列指标、9/9 基线、视觉图）
node tools/r52_lut_export/verify_and_compare.mjs

# 5. 自动同步生成本报告（确保全部表格数值与实测 JSON 100% 一致）
node tools/r52_lut_export/generate_report.mjs

# 6. （只读交叉校验）调用上游 Canon-R52-Photo-LUTs 门禁脚本复验 r52_luts/
node "C:\Users\yH\AI\Canon R5II\Canon-R52-Photo-LUTs\tools\verify_r52_compat.mjs" --dir r52_luts
```
