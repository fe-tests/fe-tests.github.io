# 咏柳 · 春风似剪刀（yongliu）

Three.js 3D 古风动画页：贺知章《咏柳》的交互演绎。

## 玩法

- 移动鼠标 / 拖拽：起风、环视（柳树、草叶、落花、水面响应风场）
- 点击画面：重书全诗（诗句逐字水墨浮现 + 朱印盖章）
- `♪` 按钮：背景音乐开 / 关
- `诵` 按钮：开始 / 停止朗读；停止后再点即**重播**；朗读中点画面 = 重书 + 从头重诵
- 朗读时当前句逐字点亮朱色（按音频进度同步）

## 依赖

- Three.js r160（共享 `../../assets/vendor/three/r160/`：three.module.js / GLTFLoader / OrbitControls / BufferGeometryUtils，登记见 `assets/vendor/README.md`），经 importmap 引入
- 需 HTTP 访问（ES module + GLB + 音频，`file://` 直开受限）：`node server.js` 后打开 `examples/yongliu/index.html`

## 素材台账

| 文件 | 来源 | 重生成 |
| --- | --- | --- |
| `assets/willow.glb` | 程序化垂柳（150 垂枝 + 3273 叶，四材质） | `python tools/make_willow.py <out.glb>`（Blender 4.5 headless） |
| `assets/bgm.ogg` | numpy 合成古筝风五声音阶循环乐 28.4s（opus 96k） | `python tools/make_bgm.py <out.wav>` 后 `ffmpeg -c:a libopus -b:a 96k` |
| `assets/voice_0..5.mp3` | Google translate_tts（zh-CN）预生成 6 段朗读 | 重新请求同端点 |

## 删减说明

注册入库时未带入：开发期预览图、独立静态服务器 `serve.js`、CDP 截图脚本 `shot.mjs`（站点自带 `server.js` 与门户导航）。