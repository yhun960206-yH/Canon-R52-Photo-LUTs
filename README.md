# Canon-R52-Photo-LUTs

一套为 **Canon EOS R5 Mark II（搭配 [R52-Setsuna / CrazyLantern](https://github.com/yhun960206-yH/R52-Setsuna) 照片 LUT 插件）** 整理与制作的高精度直出 3D LUT 合集，共收录 **21 款** 经典胶片模拟与电影风格 `.cube` 色表。

所有文件均针对相机 **标准（Standard）照片风格 · sRGB · 关闭 HDR PQ** 基准进行直出适配，统一输出为 R52 机内原生支持的 **`33³` 网格**（非 Log LUT），也可直接用于 Lightroom、Photoshop、DaVinci Resolve 等任何支持标准 sRGB `.cube` 的软件。

---

## 收录清单（共 21 款）

全部 21 款放在一张列表页内（R52 照片 LUT 库每页上限 32 个），无需翻页；机内可同时常驻导入最多 16 款，可按喜好随时删换。

### 富士胶片模拟（Fujifilm）

| 文件名 | 风格说明 | 上游来源 |
|---|---|---|
| `luts/NC Fuji Classic Neg.cube` | **NC 经典负片** — 暗部微青、绿偏冷、红偏暖橘，街拍氛围感强 | `abpy/FujifilmCameraProfiles` |
| `luts/CC Fuji Classic Chrome.cube` | **CC 经典正片** — 纪实低饱和、高反差克制、天空微青 | `abpy/FujifilmCameraProfiles` |
| `luts/NN Fuji Nostalgic Neg.cube` | **NN 怀旧负片** — 暖调琥珀高光、柔和怀旧胶片味 | `abpy/FujifilmCameraProfiles` |
| `luts/RA Fuji Reala Ace.cube` | **RA** — 自然忠实又带胶片立体感，日常人像风景通用 | `abpy/FujifilmCameraProfiles` |
| `luts/Fuji Eterna.cube` | **Eterna** — 低反差柔和电影质感 | `abpy/FujifilmCameraProfiles` |
| `luts/Fuji Superia 400.cube` | **Superia 400** — 经典日系家用负片色彩 | RawTherapee / `cedeber/hald-clut` |

### 理光 GR 系列（Ricoh GR）

| 文件名 | 风格说明 | 上游来源 |
|---|---|---|
| `luts/Ricoh Positive Film.cube` | **理光正片** — 浓郁深蓝与厚重街拍对比 | `yunmin311/nikon-np3-recipes` |
| `luts/Ricoh Negative Film.cube` | **理光负片** — 柔和怀旧低饱和、高光克制 | `yunmin311/nikon-np3-recipes` |
| `luts/Ricoh Bleach Bypass.cube` | **理光银保留** — 低饱和冷峻银盐电影感 | `yunmin311/nikon-np3-recipes` |
| `luts/Ricoh Hi-Contrast BW.cube` | **理光高对比黑白** — 硬朗浓郁黑位、街拍风格 | 本仓库原创调校 |

### 柯达经典胶片（Kodak）

| 文件名 | 风格说明 | 上游来源 |
|---|---|---|
| `luts/Kodak Portra 400.cube` | **柯达炮塔 400** — 经典人像与扫街负片，肤色清透自然 | RawTherapee / `cedeber/hald-clut` |
| `luts/Kodak Portra 160.cube` | **柯达炮塔 160** — 细腻柔和奶油人像质感 | RawTherapee / `cedeber/hald-clut` |
| `luts/Kodak Portra 800.cube` | **柯达炮塔 800** — 暖调氛围与低光质感 | RawTherapee / `cedeber/hald-clut` |
| `luts/Kodak Gold 200.cube` | **柯达金 200** — 经典暖金复古色与柔和蓝天 | `sjclijie/grmod-origin-luts` / `spektrafilm` |
| `luts/Kodak Ektar 100.cube` | **柯达 Ektar 100** — 高饱和鲜艳风光负片 | RawTherapee / `cedeber/hald-clut` |
| `luts/Kodak Kodachrome 64.cube` | **柯达克罗姆 64** — 传奇反转片厚重色彩 | RawTherapee / `cedeber/hald-clut` |
| `luts/Kodak Tri-X 400 BW.cube` | **柯达 Tri-X 400** — 经典纪实黑白颗粒对比曲线 | RawTherapee / `cedeber/hald-clut` |

### 爱克发与电影风格（Agfa & Cinematic）

| 文件名 | 风格说明 | 上游来源 |
|---|---|---|
| `luts/Agfa Vista 200.cube` | **爱克发 Vista 200** — 浓郁红蓝复古街头风格 | RawTherapee / `cedeber/hald-clut` |
| `luts/Cine Teal Orange.cube` | **青橙电影** — 暖橙肤色灯光 + 电影青蓝暗部与天空 | RawTherapee / `cedeber/hald-clut` |
| `luts/Cine Black Gold.cube` | **黑金电影** — 暖金灯光高光 + 沉稳冷黑灰调，适合夜景建筑 | 本仓库原创调校 |
| `luts/CineStill 800T Night.cube` | **CineStill 800T 夜景** — 钨丝灯青蓝暗部 + 暖琥珀高光 | 本仓库原创调校 |

---

## 前置条件

在 **Canon EOS R5 Mark II** 机内实时取景与直出 JPEG 中使用本仓库的照片 LUT，必须先满足以下前置条件：

1. **硬件与原厂固件**：相机须为 **Canon EOS R5 Mark II**，原厂固件版本须为 **1.3.2**。
2. **安装 R52-Setsuna（CrazyLantern）存储卡插件**：
   - 请先前往 **[R52-Setsuna](https://github.com/yhun960206-yH/R52-Setsuna)**（仓库地址：`https://github.com/yhun960206-yH/R52-Setsuna.git`），按该仓库的安装说明完成插件部署（建议使用官方 Windows 安装助手）：
     - 准备 exFAT 存储卡并写入完整卡包、设置存储卡启动标记；
     - 无卡连接电脑开启机身 `BootDisk`（请务必按该仓库文档严格遵循先制卡、后开 BOOT 的顺序，并保留启动区备份）。
   - 确认相机插入启动卡开机后，在 **照片拍摄菜单第 1 页** 能正常看到 **「照片 LUT」** 选项。
3. **机内基准设置**：使用本仓库直出 LUT 时，请将机身设为 **照片风格 = 标准（Standard）**、**色彩空间 = sRGB**、**HDR PQ = 关闭**。

> 如仅在电脑端（Lightroom、Photoshop、DaVinci Resolve 等支持标准 sRGB `.cube` 的软件）使用本仓库 LUT，则无需安装上述相机插件。

---

## 在 R5 Mark II（CrazyLantern）上的使用方法

1. 确认相机已**正常关机、卡灯熄灭**，取出启动存储卡并通过读卡器连接电脑。
2. 将本仓库 `luts/` 目录中需要的 `.cube` 文件复制到启动卡的：
   ```text
   CFG/PHOTO_LUT/Library/
   ```
3. 安全弹出存储卡，插回已关机的相机后开机。
4. 确保机身照片设置为：**照片风格 = 标准（Standard）**、**色彩空间 = sRGB**、**HDR PQ = 关闭**。
5. 进入 **照片拍摄菜单第 1 页 → 照片 LUT**，拉到最底部选择 **「导入 LUT」**，依次导入需要的 `.cube` 文件即可。

### 实用建议
- **单 LUT 独立微调**：在照片 LUT 列表选中任意已导入 LUT 后按 **INFO** 键，可为每款风格单独保存曝光（±3 EV）、饱和度（±4）和对比度（±4）。
- **Q 速控快捷切换**：在照片模式的「自定义速控」中加入 **LUT** 项，取景时按 `Q` 即可拨轮快速切换胶片风格。
- **格式规范**：所有文件均为标准 ASCII 文本 3D LUT，`LUT_3D_SIZE 33`，`DOMAIN_MIN 0 0 0` / `DOMAIN_MAX 1 1 1`，全范围数值严格限制在 `[0, 1]`，经四面体插值与全色域平滑度检查。

---

## 校验

可在仓库根目录使用 `SHA256SUMS.txt` 核对所有 `.cube` 文件的完整性。

---

## 许可协议与免责声明

- 本仓库整体采用 **[CC BY-NC-SA 4.0](LICENSE)**（署名 - 非商业性使用 - 相同方式共享 4.0 国际许可协议）发布。**请勿用于任何商业售卖行为。**
- 逐款 LUT 的上游出处、原作者、原始协议与具体改动记录详见 **[NOTICE.md](NOTICE.md)**。
- **非官方声明**：`Canon`、`EOS`、`Fujifilm`、`Classic Negative`、`Classic Chrome`、`Nostalgic Neg`、`Reala Ace`、`Eterna`、`Ricoh`、`GR`、`Kodak`、`Portra`、`Ektar`、`Kodachrome`、`Tri-X`、`Agfa`、`CineStill` 等名称均为各自权利人的注册商标，此处仅用于指代近似色彩风格。本仓库与上述任何相机或胶片厂商无任何官方关联。
- 使用本合集拍摄的个人摄影作品版权完全归摄影师本人所有，不受本许可协议限制。
