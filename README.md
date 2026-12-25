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

| 序号 | LUT 名称（`luts/*.cube` & `cache/*.BIN`） | 影调与色彩特征 | 适用场景 |
|---:|---|---|---|
| **1** | `MixMico Look - Portrait Film` | 低反差柔光、暗部雾面微抬带清冷雾霾蓝灰、去黄气冷白粉透瓷感肤色、高光奶油柔滑 | 室内柔光/阴天清冷感人像、私房 |
| **2** | `Yuzuki Look - Portrait Film` | 浓郁雾面橄榄炭灰暗部抬升（发丝不死黑）、克制雾白纸基高光、温润象牙瓷感肤色、深邃丝绒漆红 | 日系和风/复古情绪人像、室内暗调 |

### 二、富士数码机内模拟 & 富士物理光谱胶片（10 款）

| 序号 | LUT 名称 | 影调与色彩特征 | 适用场景 | 上游来源 |
|---:|---|---|---|---|
| **3** | `Fuji NC - Classic Neg` | 富士经典负片：高反差、暗部微青、绿偏冷青、红偏暖橘，街拍氛围感极强 | 城市街拍、人文纪实、日常扫街 | `abpy/FujifilmCameraProfiles` |
| **4** | `Fuji CC - Classic Chrome` | 富士经典正片：低饱和克制、硬朗纪实反差、天空微青、质感高级耐看 | 纪实摄影、建筑、阴天/晴天人文 | `abpy/FujifilmCameraProfiles` |
| **5** | `Fuji NN - Nostalgic Neg` | 富士怀旧负片：暖琥珀高光、复古柔润暗部、温暖胶片画册感 | 夕阳人像、室内咖啡馆、复古暖调 | `abpy/FujifilmCameraProfiles` |
| **6** | `Fuji RA - Reala Ace` | 富士最新全能模拟：色彩还原忠实通透、立体反差平衡、肤色自然耐看 | 日常挂机全能、旅拍、人像与风光 | `abpy/FujifilmCameraProfiles` |
| **7** | `Fuji CN - Pro 400H` | 物理光谱日系神卷（配 Crystal Archive 相纸）：柔和粉彩、清透微青绿调、高光宽容度极佳 | 日系清透人像、婚纱、晴天逆光 | `SpektraLab` / `spektrafilm` |
| **8** | `Fuji CN - Superia 400` | 物理光谱日常彩负：经典富士暗部微绿影、高饱和生动色彩、浓厚胶片生活味 | 街头随拍、旅行记录、日常扫街 | `SpektraLab` / `spektrafilm` |
| **9** | `Fuji Cine - Eterna 250D` | 物理光谱富士电影负片（配 2383 拷贝）：柔和柔滑的高光与肤色、沉稳电影暗部 | 电影感人像、阴天/散射光叙事 | `SpektraLab` / `spektrafilm` |
| **10** | `Fuji E6 - Velvia 50` | 物理光谱传奇反转片：极高饱和度与浓郁反差、宝石蓝天空与翠绿山川、强烈胶片通透感 | 自然风光、日出日落、花卉建筑 | `SpektraLab` / `spektrafilm` |
| **11** | `Fuji E6 - Provia 100F` | 物理光谱标准专业反转片：色彩极其准确干净、对比利落通透、无偏色 | 万能风光、商业静物、建筑与人像 | `SpektraLab` / `spektrafilm` |
| **12** | `Fuji BW - Acros 100 II` | 物理光谱细腻黑白银盐：极细影调过渡、深邃干净黑位、高光通透立体 | 建筑几何、静物、精致人像黑白 | `SpektraLab` / `spektrafilm` |

### 三、柯达 & 伊尔福物理光谱胶片（12 款）

| 序号 | LUT 名称 | 影调与色彩特征 | 适用场景 | 上游来源 |
|---:|---|---|---|---|
| **13** | `Kodak CN - Portra 400` | **Minilab 65³ 实测标定**人像天花板：最自然温润的亚洲/多肤色还原、奶油高光、柔和低反差 | 全能人像首选、家庭旅拍、自然光 | `SpektraLab` / `spektrafilm` |
| **14** | `Kodak CN - Portra 160` | 比 Portra 400 更细腻清淡、高光更柔和、极低饱和优雅粉调 | 晴天户外人像、婚纱、柔和静物 | `SpektraLab` / `spektrafilm` |
| **15** | `Kodak CN - Portra 800` | 色彩更浓郁饱满、暗部更有张力、暖光氛围感突出 | 室内弱光、黄昏蓝调、夜景人像 | `SpektraLab` / `spektrafilm` |
| **16** | `Kodak CN - Gold 200` | 经典消费级暖金负片：阳光暖黄基调、怀旧假日氛围、肤色健康温暖 | 晴天出游、复古海边、金色午后 | `SpektraLab` / `spektrafilm` |
| **17** | `Kodak CN - Ektar 100` | 色彩最鲜艳锐利的彩负：深邃红蓝密度、高反差、媲美反转片的冲击力 | 城市建筑、风光、鲜艳静物/汽车 | `SpektraLab` / `spektrafilm` |
| **18** | `Kodak Cine - Vision3 250D` | 好莱坞日光电影负片（配 2383 拷贝）：扎实电影暗部、自然厚重肤色、极佳高光滚落 | 电影感日常、剧照风人像、日光街拍 | `SpektraLab` / `spektrafilm` |
| **19** | `Kodak Cine - Vision3 500T` | 好莱坞钨丝灯电影负片（配 2383 拷贝）：偏冷青氛围底色配暖黄高光，极具电影夜戏味 | 夜景霓虹、室内暖灯、蓝调时刻 | `SpektraLab` / `spektrafilm` |
| **20** | `Kodak Cine - Vision3 50D` | 超低感日光电影卷（配 2383 拷贝）：极致纯净通透、色彩饱满扎实、强光下层次惊人 | 大晴天强光户外、风光、电影剧照 | `SpektraLab` / `spektrafilm` |
| **21** | `Kodak E6 - Ektachrome 100` | 现代专业反转片：清冷微蓝高光、干净利落反差、现代时尚杂志质感 | 时尚人像、现代建筑、冰雪与晴空 | `SpektraLab` / `spektrafilm` |
| **22** | `Kodak K14 - Kodachrome 64` | 传奇纪实反转片：标志性深沉红黄与冷石板绿、厚重国家地理历史质感 | 复古纪实、旅行人文、老街建筑 | `SpektraLab` / `spektrafilm` |
| **23** | `Kodak BW - Tri-X 400` | 纪实黑白传奇：硬朗经典 S 曲线反差、浓郁暗部与明亮高光、新闻纪实张力 | 街头人文、纪实抓拍、情绪人像 | `SpektraLab` / `spektrafilm` |
| **24** | `Ilford BW - HP5 Plus 400` | 经典英伦宽容度黑白：比 Tri-X 灰阶更丰富柔和、暗部细节保留极好、耐看温和 | 日常黑白纪实、大光比室内、肖像 | `SpektraLab` / `spektrafilm` |

### 四、理光 GR 系列 & 电影/爱克发风格（8 款）

| 序号 | LUT 名称 | 影调与色彩特征 | 适用场景 | 上游来源 |
|---:|---|---|---|---|
| **25** | `Ricoh PF - Positive Film` | 理光 GR 招牌正片：浓郁高反差、深钴蓝天空与厚重红黄、极强街头胶片冲击力 | 扫街、强光光影、高反差人文 | `yunmin311/nikon-np3-recipes` |
| **26** | `Ricoh NF - Negative Film` | 理光 GR 负片：柔和褪色低饱和、轻微泛黄暖调、松弛日常感 | 日常随拍、生活记录、阴天街景 | `yunmin311/nikon-np3-recipes` |
| **27** | `Ricoh BB - Bleach Bypass` | 理光漂白旁路：极低饱和、金属冷硬高反差、冷峻电影工业质感 | 阴雨天、建筑废墟、情绪/赛博街拍 | `yunmin311/nikon-np3-recipes` |
| **28** | `Ricoh BW - Hi-Contrast BW` | 理光森山大道高对比黑白：极深墨黑底色 + 橘滤压暗天空、凌厉视觉冲击 | 强光影几何、极简街头、抓拍 | 本仓库原创调校 |
| **29** | `Agfa CN - Vista 200` | 经典爱克发彩负：轻快透亮、红与绿鲜活讨喜、淡淡日系复古小清新 | 日常街拍、晴天公园、胶片感生活照 | RawTherapee / `cedeber/hald-clut` |
| **30** | `CineStill Cine - 800T Night` | 夜景冷青暖橘电影调：专为城市夜灯/霓虹优化、肤色保护自然、暗部深邃干净 | 夜间扫街、霓虹灯牌、便利店夜拍 | 本仓库原创调校 |
| **31** | `Cine Look - Teal Orange` | 好莱坞 2383 石油青橙：克制石油青冷背景配通透暖肤色、视觉立体分离感强 | 电影感人像、城市夜景、旅拍大片 | 本仓库原创调校 |
| **32** | `Cine Look - Black Gold` | 黑金质感调色：压低非暖色饱和、突出暗部深黑与金色/暖红高光 | 城市夜景、车流建筑、高端质感静物 | 本仓库原创调校 |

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
