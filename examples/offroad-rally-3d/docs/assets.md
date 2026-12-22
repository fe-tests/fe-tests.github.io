# 3D 四驱越野拉力 · 素材清单与登记台账

> 本页面的**素材唯一登记表**。规矩：
> 1. **外部贴图只收 CC0**（Poly Haven / ambientCG），逐张登记 SHA-256 与来源，入 `data/tex/<包>/<文件>`；
> 2. 其余素材（天空、尘埃精灵、格子旗、窗格、程序化降级贴图、音效）**全部代码生成**，仓库不出现图片/模型/音频文件——范例：`forbidden-city` 的 T01–T18；
> 3. 贴图加载失败（文件缺失）时运行时**自动落回程序化贴图**，不得白屏（`js/textures.js`）。

---

## 1. 外部贴图登记（CC0 · Poly Haven）

- 许可：**CC0 公有领域贡献许可**（<https://polyhaven.com/license>），可自由入库、商用、再分发，无需署名（登记仅为溯源）。
- 来源 API：`https://api.polyhaven.com/files/<id>`；文件直链：`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<分辨率>/<id>/<文件>`。
- 下载日期：**2026-12-22**（Asia/Shanghai）。校验：字节数与 API `size` 一致 + JPEG 魔数 `FF D8 FF` + SHA-256 如下表。
- 口径：`diff` = albedo（`sRGBEncoding`）；`nor_gl` = 切线空间法线（GL/Y+ 约定，`THREE.NormalMap` 默认即 GL，Linear）；`rough` = 粗糙度（灰度，作 `roughnessMap` 读 G 通道，Linear，`material.roughness = 1` 由贴图调制）。
- 分辨率策略：**主角地表 2K albedo + 1K 法线 + 1K 粗糙度**（法线 2K 单张 5~6 MB，性价比低；1K 法线在 8~12 m 平铺周期下细节足够）；辅助包全 1K。

| 文件 | 字节 | SHA-256 | 来源 |
| --- | ---: | --- | --- |
| `aerial_sand/aerial_sand_diff_2k.jpg` | 1,790,070 | `98eddd01834e996cda3fa20dbc769ae38e87277ad0c62650604572fb2e646cd1` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/aerial_sand/aerial_sand_diff_2k.jpg) |
| `aerial_sand/aerial_sand_nor_gl_1k.jpg` | 665,488 | `cba74d670a681dfcdd72db72afbcb9879c7ec9f5854adae24cac8da2c432ad99` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_sand/aerial_sand_nor_gl_1k.jpg) |
| `aerial_sand/aerial_sand_rough_1k.jpg` | 205,159 | `7cccecb1d8d35a5404e1006688e3bd2b6675abe3c95ff26312a872a41d792897` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_sand/aerial_sand_rough_1k.jpg) |
| `asphalt_04/asphalt_04_diff_2k.jpg` | 3,999,385 | `e02ac16d23ea97008c2507cf58bfad7c18a3b5933b5bdea14f7f90f33a784976` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/asphalt_04/asphalt_04_diff_2k.jpg) |
| `asphalt_04/asphalt_04_nor_gl_1k.jpg` | 986,045 | `18b91c2a6d83a8fbaa8d7fe84e80a66bd6451e4ec2774a09bf4429498c8f3912` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_04/asphalt_04_nor_gl_1k.jpg) |
| `asphalt_04/asphalt_04_rough_1k.jpg` | 483,458 | `0e91a8117a8ec8c89e210dcd680186e66058b92028e89a858cc2fbde4bbfe6da` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_04/asphalt_04_rough_1k.jpg) |
| `grass_ground/grass_ground_diff_2k.jpg` | 3,787,330 | `4272bddc71a7fa659d1deeb13a9df8c42e68a5ac8cde7523187e4a081e028258` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grass_ground/grass_ground_diff_2k.jpg) |
| `grass_ground/grass_ground_nor_gl_1k.jpg` | 1,310,516 | `7000e2ccd479bb7b66dcdf4faef7b47554324566886314ca620cbf03e274e826` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_nor_gl_1k.jpg) |
| `grass_ground/grass_ground_rough_1k.jpg` | 328,190 | `111341f948b7e073edf7ac6add8777e1bf10df8959400df3863243e89bbc8c08` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_rough_1k.jpg) |
| `precast_stone_paving/precast_stone_paving_diff_1k.jpg` | 706,920 | `83d6110f02fa32fe61fd3f74fe511eb72db63e1aa1699754b9dc9b40071717df` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/precast_stone_paving/precast_stone_paving_diff_1k.jpg) |
| `precast_stone_paving/precast_stone_paving_nor_gl_1k.jpg` | 715,203 | `24af97032098a5dee5a043cb517ea49e862abc486f41cbc1bc225007bb55d4f2` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/precast_stone_paving/precast_stone_paving_nor_gl_1k.jpg) |
| `precast_stone_paving/precast_stone_paving_rough_1k.jpg` | 431,909 | `423ca939c6d8a5a43637f5ba5725ffee04cf69df1980b6faaaa0c14411d8720b` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/precast_stone_paving/precast_stone_paving_rough_1k.jpg) |
| `sandstone_cracks/sandstone_cracks_diff_1k.jpg` | 696,657 | `cf381bbcf60aac570ce895719025a2b7adae7c03369b3d545b4f52f94e57e0e9` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_cracks/sandstone_cracks_diff_1k.jpg) |
| `sandstone_cracks/sandstone_cracks_nor_gl_1k.jpg` | 1,307,622 | `cb983540cae33979e79862fe27b4ec23a5d41c627230d3730e9d5ff6671859f9` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_cracks/sandstone_cracks_nor_gl_1k.jpg) |
| `sandstone_cracks/sandstone_cracks_rough_1k.jpg` | 352,483 | `4995b3ce148ceef48ea3bc0b83a8799fd0bf38e00c75677ff2de857a7d4cbdbb` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_cracks/sandstone_cracks_rough_1k.jpg) |
| `stony_dirt_path/stony_dirt_path_diff_1k.jpg` | 1,234,067 | `a662000ff3f7f64e23c25d2b8cd5947b9c8fd893510c5ed49c0daa2847004758` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stony_dirt_path/stony_dirt_path_diff_1k.jpg) |
| `stony_dirt_path/stony_dirt_path_nor_gl_1k.jpg` | 1,416,394 | `2866303f71066f42bd218410bf6d38d9a21cda34c6e3543a8ac92900b7a09c75` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stony_dirt_path/stony_dirt_path_nor_gl_1k.jpg) |
| `stony_dirt_path/stony_dirt_path_rough_1k.jpg` | 448,566 | `05b4f087b3b6571e60e9f21872e36118530f702a20db45092d4f6dc576d34086` | [直链](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stony_dirt_path/stony_dirt_path_rough_1k.jpg) |

**磁盘合计 20,865,462 B ≈ 19.9 MB / 18 张**。场景用途：

| 场景 | 地表 | 赛道带 | 岩石/立面 |
| --- | --- | --- | --- |
| 沙漠戈壁 | `aerial_sand`（2K） | `stony_dirt_path` | `sandstone_cracks`（岩块 + 远景 mesa） |
| 森林草地 | `grass_ground`（2K） | `stony_dirt_path` | `sandstone_cracks`（染灰绿） |
| 城市公路 | `precast_stone_paving`（广场/人行道） | `asphalt_04`（2K 路面） | —（楼房窗格程序化） |

**显存预算**（一次只装一个场景，宽×高×4B×1.33 估算）：沙漠 ≈ 67 MB、森林 ≈ 50 MB、城市 ≈ 50 MB，均 ≤ `BUDGET.texVramMb` 128 MB；单张 ≤ 2048 px。

## 2. 程序化素材（零文件）

| id | 工厂（`js/textures.js`） | 尺寸 | 用途 |
| --- | --- | --- | --- |
| P01 | `skyGradient(palette)` | 512×512 | 天穹渐变 + 太阳光晕（`fog:false` 穹顶） |
| P02 | `dustSprite()` | 64×64 | 尘埃粒子径向衰减精灵 |
| P03 | `checker(n)` | 256×64 | 起点/终点门黑白格 |
| P04 | `windows({rows,cols,hue})` | 256×512 | 城市楼房窗格立面 |
| P05 | `groundFallback(kind)` | 256×256 | 沙/草/沥青/土路/石板程序化兜底（fbm 值噪声，可平铺） |
| P06 | `normalFromHeight(canvas)` | 同输入 | Sobel 高度→法线（兜底贴图用） |
| A01 | `js/audio.js` WebAudio 合成 | — | 引擎（锯齿波+低通随转速）、过门 blip、倒计时 beep、完赛和弦；首次手势后建上下文，总增益 ≤ 0.3 |

## 3. 外部素材接入位（流程）

新增 CC0 贴图：① 从 Poly Haven / ambientCG 选包 → ② `curl` 下载入 `data/tex/<id>/` → ③ 核对字节数 + 魔数 + 记 SHA-256 入 §1 表 → ④ `js/textures.js` 的 `TEX_DEFS` 加引用 → ⑤ 本页 §1 用途表与 `docs/design.md` 同步。非 CC0 / 需署名许可的素材**不入库**。