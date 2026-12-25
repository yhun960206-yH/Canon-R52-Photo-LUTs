# Canon-R52-Photo-LUTs

一套为 **Canon EOS R5 Mark II（搭配 [R52-Setsuna / CrazyLantern](https://github.com/yhun960206-yH/R52-Setsuna) 照片 LUT 插件）** 制作与验证的高精度直出 3D LUT 合集，共收录 **32 款** 零重复、统一命名的经典胶片模拟与人像风格，同时提供：

- **`luts/`（32 个 `.cube`）**：标准 ASCII `33³` sRGB 3D LUT（恰好填满 R52 机内单页 32 个上限，无需翻页），也可直接用于 Lightroom、Photoshop、DaVinci Resolve 等桌面软件。
- **`cache/`（32 个 `.BIN`）**：按 `R52-Setsuna` 原版 `cube.c` 逐 bit 精确预生成的机内二进制缓存（每个精确 `431,276` 字节），**拷入存储卡 `CFG/PHOTO_LUT/Cache/` 开机即用，免去在相机屏幕上一个个手动导入的麻烦**。

所有 32 款 LUT 均通过严格色彩科学与硬件门禁校验（真 16³ 单元格中点 4,096 点 `17³` 硬件误差 `mean ≤ 0.20 ΔE`、全立方体 196,608 个四面体单形 `negTet = 0`、`clip = 0`、灰阶严格单调、360° 色相环零反转）。

---

## 目录结构

```text
Canon-R52-Photo-LUTs/
├── luts/            # 32 款 33³ 标准 .cube（拷入 SD 卡 CFG/PHOTO_LUT/Library/）
├── cache/           # 32 款预缓存 .BIN（任选 ≤16 款拷入 SD 卡 CFG/PHOTO_LUT/Cache/）
├── tools/           # 色彩科学验证、优化与 .cube -> .BIN 预缓存生成脚本
├── docs/            # 色彩科学深度分析与硬件验证报告
├── SHA256SUMS.txt   # luts/*.cube 完整性校验清单（cache/ 内另附 .BIN 校验清单）
└── NOTICE.md        # 逐款 LUT 上游出处与许可说明
```

---

## 收录清单（共 32 款，按「品牌 + 缩写/工艺代码 - 全名」规范命名）

> 命名代码说明：`NC/CC/NN/RA`（富士数码官方缩写）、`PF/NF/BB/BW`（理光 GR 官方缩写）、`CN`（彩色负片）、`Cine`（电影负片）、`E6 / K14`（经典反转片）、`BW`（黑白银盐）、`Look`（风格化定制）。

### 一、专属定制人像风格（2 款）

| LUT 名称（`luts/*.cube` & `cache/*.BIN`） | 风格特点与适用场景 |
|---|---|
| `MixMico Look - Portrait Film` | 低反差柔光、雾面清冷雾霾蓝灰阴影、去黄冷白粉透瓷感肤色（室内柔光/阴天人像） |
| `Yuzu Look - Portrait Film` | 浓郁雾面橄榄炭灰暗部抬升、克制雾白高光、温润象牙瓷感肤色与深邃丝绒漆红（和风/复古情绪人像） |

### 二、富士数码机内模拟 & 富士物理光谱胶片（10 款）

| LUT 名称 | 风格特点 | 上游来源 |
|---|---|---|
| `Fuji NC - Classic Neg` | **NC 经典负片** — 暗部微青、绿偏冷、红偏暖橘，街拍氛围感强 | `abpy/FujifilmCameraProfiles` |
| `Fuji CC - Classic Chrome` | **CC 经典正片** — 纪实低饱和、高反差克制、天空微青 | `abpy/FujifilmCameraProfiles` |
| `Fuji NN - Nostalgic Neg` | **NN 怀旧负片** — 暖调琥珀高光、柔和怀旧胶片画册感 | `abpy/FujifilmCameraProfiles` |
| `Fuji RA - Reala Ace` | **RA** — 自然忠实又带胶片立体感，日常人像风光全能 | `abpy/FujifilmCameraProfiles` |
| `Fuji CN - Pro 400H` | **物理光谱 Pro 400H**（配 Crystal Archive 相纸）— 日系清透柔调粉彩人像 | `SpektraLab` / `spektrafilm` |
| `Fuji CN - Superia 400` | **物理光谱 Superia 400** — 经典日系生活彩负、自然微绿暗影 | `SpektraLab` / `spektrafilm` |
| `Fuji Cine - Eterna 250D` | **物理光谱 Eterna 250D**（配 2383 拷贝）— 柔和电影肤色与沉稳暗部 | `SpektraLab` / `spektrafilm` |
| `Fuji E6 - Velvia 50` | **物理光谱 Velvia 50** — 高饱和浓郁反差、宝石蓝天与翠绿风光 | `SpektraLab` / `spektrafilm` |
| `Fuji E6 - Provia 100F` | **物理光谱 Provia 100F** — 专业标准反转片、色彩准确干净通透 | `SpektraLab` / `spektrafilm` |
| `Fuji BW - Acros 100 II` | **物理光谱 Acros 100 II** — 细腻银盐黑白过渡与深邃干净黑位 | `SpektraLab` / `spektrafilm` |

### 三、柯达 & 伊尔福物理光谱胶片（12 款）

| LUT 名称 | 风格特点 | 上游来源 |
|---|---|---|
| `Kodak CN - Portra 400` | **Minilab 65³ 实测标定 Portra 400** — 全能人像天花板，温润肤色与奶油高光 | `SpektraLab` / `spektrafilm` |
| `Kodak CN - Portra 160` | **物理光谱 Portra 160** — 细腻清淡柔和粉调，晴天人像/婚纱 | `SpektraLab` / `spektrafilm` |
| `Kodak CN - Portra 800` | **物理光谱 Portra 800** — 色彩更浓郁饱满、暗光与暖灯张力突出 | `SpektraLab` / `spektrafilm` |
| `Kodak CN - Gold 200` | **物理光谱 Gold 200** — 阳光暖金复古色调、假日午后氛围 | `SpektraLab` / `spektrafilm` |
| `Kodak CN - Ektar 100` | **物理光谱 Ektar 100** — 鲜艳锐利高反差、深邃红蓝风光彩负 | `SpektraLab` / `spektrafilm` |
| `Kodak Cine - Vision3 250D` | **物理光谱 Vision3 250D**（+2383）— 好莱坞日光电影负片质感 | `SpektraLab` / `spektrafilm` |
| `Kodak Cine - Vision3 500T` | **物理光谱 Vision3 500T**（+2383）— 钨丝灯冷青夜戏电影感 | `SpektraLab` / `spektrafilm` |
| `Kodak Cine - Vision3 50D` | **物理光谱 Vision3 50D**（+2383）— 强光下极致纯净扎实的电影日光卷 | `SpektraLab` / `spektrafilm` |
| `Kodak E6 - Ektachrome 100` | **物理光谱 Ektachrome 100** — 清冷微蓝现代杂志质感反转片 | `SpektraLab` / `spektrafilm` |
| `Kodak K14 - Kodachrome 64` | **物理光谱 Kodachrome 64** — 传奇纪实反转片、深沉红黄与冷石板绿 | `SpektraLab` / `spektrafilm` |
| `Kodak BW - Tri-X 400` | **物理光谱 Tri-X 400** — 经典硬朗 S 曲线新闻纪实黑白 | `SpektraLab` / `spektrafilm` |
| `Ilford BW - HP5 Plus 400` | **物理光谱 HP5 Plus 400** — 宽容度极佳、灰阶温润耐看的英伦黑白 | `SpektraLab` / `spektrafilm` |

### 四、理光 GR 系列 & 电影/爱克发风格（8 款）

| LUT 名称 | 风格特点 | 上游来源 |
|---|---|---|
| `Ricoh PF - Positive Film` | **理光正片** — 浓郁深钴蓝与厚重街头高反差 | `yunmin311/nikon-np3-recipes` |
| `Ricoh NF - Negative Film` | **理光负片** — 柔和褪色低饱和、松弛日常暖调 | `yunmin311/nikon-np3-recipes` |
| `Ricoh BB - Bleach Bypass` | **理光银保留** — 极低饱和金属冷峻高反差电影感 | `yunmin311/nikon-np3-recipes` |
| `Ricoh BW - Hi-Contrast BW` | **理光高对比黑白** — 森山大道式深邃墨黑位 + 橘滤压暗天空 | 本仓库原创调校 |
| `Agfa CN - Vista 200` | **爱克发 Vista 200** — 轻快透亮、红绿鲜活复古街头风 | RawTherapee / `cedeber/hald-clut` |
| `CineStill Cine - 800T Night` | **CineStill 800T 夜景** — 钨丝灯冷青暗部 + 暖琥珀高光与肤色保护 | 本仓库原创调校 |
| `Cine Look - Teal Orange` | **好莱坞石油青橙** — 克制青蓝阴影配通透暖肤色 | 本仓库原创调校 |
| `Cine Look - Black Gold` | **黑金电影** — 深邃暗部 + 暖金/暖红高光，适合城市夜景与车流 | 本仓库原创调校 |

---

## 前置条件

在 **Canon EOS R5 Mark II** 机内实时取景与直出 JPEG 中使用本仓库的照片 LUT，必须先满足以下前置条件：

1. **硬件与原厂固件**：相机须为 **Canon EOS R5 Mark II**，原厂固件版本须为 **1.3.2**。
2. **安装 R52-Setsuna（CrazyLantern）存储卡插件**：
   - 请先前往 **[R52-Setsuna](https://github.com/yhun960206-yH/R52-Setsuna)**，按该仓库的安装说明完成启动卡部署并确认开机后在 **照片拍摄菜单第 1 页** 能看到 **「照片 LUT」**。
3. **机内基准设置**：使用本仓库直出 LUT 时，请将机身设为 **照片风格 = 标准（Standard，反差/饱和/色调全 `0`）**、**色彩空间 = sRGB**、**HDR PQ = 关闭**、**高光色调优先（D+）= 关闭**。

> 如仅在电脑端（Lightroom、Photoshop、DaVinci Resolve 等支持标准 sRGB `.cube` 的软件）使用 `luts/*.cube`，无需安装上述相机插件。

---

## 在 R5 Mark II（CrazyLantern）上的两种使用方法

> 操作前请确认相机已**正常关机、卡灯熄灭**，取出启动存储卡连接电脑；操作完成后务必在电脑上**安全弹出存储卡**再插回相机。

### 方式一：直接拷入预缓存 `.BIN`（最省事·推荐，免机内手动导入）

`R52-Setsuna` 开机会自动扫描 `Cache/` 目录加载已缓存的 `.BIN` 并自动更新目录索引（上限 **16 个**）：

1. 从本仓库 **`cache/`** 目录中挑选您最常用的 **最多 16 个 `.BIN` 文件**（切勿超过 16 个，超出部分会被忽略）。
2. 如果卡内 `CFG/PHOTO_LUT/Cache/` 里有旧版 `.BIN`，先删除旧 `.BIN`（保留 `README.txt` 即可）。
3. 将选中的 `.BIN` 直接复制到启动卡的：
   ```text
   CFG/PHOTO_LUT/Cache/
   ```
4. 安全弹出存储卡插回相机开机，进入 **照片拍摄菜单第 1 页 → 照片 LUT**，这批风格已经直接出现在快速选择列表中，**无需任何手动导入步骤**！

### 方式二：拷入全部 32 个 `.cube` 到素材库（按需随时在机内切换导入）

如果您希望 32 款随时备选，可以与方式一**同时配合使用**：

1. 将本仓库 **`luts/`** 中的全部 32 个 `.cube` 文件复制到启动卡的：
   ```text
   CFG/PHOTO_LUT/Library/
   ```
   （正好占满单页 32 个上限，无需翻页。）
2. 以后在相机里想换用未预缓存的风格时，只需进入 **照片 LUT → 删除 LUT** 腾出 1 个空位，再点 **导入 LUT** 选中对应 `.cube` 即可自动生成新 `.BIN` 并切换生效。

### 实用建议
- **单 LUT 独立微调**：在照片 LUT 列表选中任意已加载 LUT 后按 **INFO** 键，可为每款风格单独保存曝光（±3 EV）、饱和度（±4）和对比度（±4）。
- **Q 速控快捷切换**：在照片模式的「自定义速控」中加入 **LUT** 项，取景时按 `Q` 即可拨轮快速切换胶片风格。
- **纯净格式保证**：所有 `.cube` 均为纯 ASCII LF、`LUT_3D_SIZE 33`、`DOMAIN_MIN 0 0 0` / `DOMAIN_MAX 1 1 1`、文件名 ≤ 33 字节；所有 `.BIN` 均按 `cube.c` 逐 bit 精确生成（`431,276` 字节）。

---

## 校验与自建预缓存命令

仓库内置零依赖 Node.js（v18+）脚本，支持完整门禁复验与一键从 `.cube` 生成 `.BIN` 预缓存：

```sh
# 1. R5II 严格门禁校验（16^3 中点 17^3 误差、6-四面体零折叠、360° 色相环与 SHA256）
node tools/verify_r52_compat.mjs

# 2. 从 luts/*.cube 一键重新生成全部 cache/*.BIN 预缓存与校验清单
node tools/build_bin_cache.mjs --update-sha
```

完整色彩科学分析与验证报告见 **[docs/LUT_COLOR_SCIENCE_REPORT.md](docs/LUT_COLOR_SCIENCE_REPORT.md)**。

---

## 许可协议与免责声明

- 本仓库整体采用 **[CC BY-NC-SA 4.0](LICENSE)**（署名 - 非商业性使用 - 相同方式共享 4.0 国际许可协议）发布。**请勿用于任何商业售卖行为。**
- 逐款 LUT 的上游出处、原作者、原始协议与具体改动记录详见 **[NOTICE.md](NOTICE.md)**（其中 18 款物理光谱胶片源自 `SpektraLab` / `spektrafilm` 开源物理光谱数据）。
- **非官方声明**：`Canon`、`EOS`、`Fujifilm`、`Classic Negative`、`Classic Chrome`、`Nostalgic Neg`、`Reala Ace`、`Eterna`、`Ricoh`、`GR`、`Kodak`、`Portra`、`Ektar`、`Kodachrome`、`Tri-X`、`Ilford`、`HP5`、`Agfa`、`CineStill` 等名称均为各自权利人的注册商标，此处仅用于指代近似色彩风格。本仓库与上述任何相机或胶片厂商无任何官方关联。
- 使用本合集拍摄的个人摄影作品版权完全归摄影师本人所有，不受本许可协议限制。
