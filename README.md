# 牌局小馆

一款横屏 H5 卡牌游戏。斗仙牌里，四名牌手在凡界、灵界和仙界布阵，四轮后按总积分排名。也可以在首页右下角选择三人斗地主。两种玩法分别保存进度和战绩。

![斗仙牌里的三界布阵和出招预览](docs/arrange.png)

## 开始游戏

安装 Node.js 22 或更新版本，在仓库根目录运行以下命令。预览和基础测试只使用 Node 内置模块。

```sh
npm start
```

打开 [本地牌局](http://127.0.0.1:8793/)。第一次点「＋」预览该界的推荐组合，再点一次落牌。可以手动滑选、撤销或一键布阵。锁阵后逐界亮牌，点「只看我」可以跳过其他牌手之间的演出。

普通浏览器可以体验两种玩法。没有小红书客户端时，本次游戏进度仅在当前页面保留，刷新会丢失。存档、排行榜、分享、触感和赞赏等依赖客户端及发布配置。

![仙界对战](docs/battle.png)

## 从哪里开始改

| 想改的内容 | 位置 |
| --- | --- |
| 游戏入口、发牌、布阵和结算页面 | [index.html](card-parlor/index.html) · [app.js](card-parlor/app.js) |
| 斗仙牌与斗地主的牌型、AI 和计分 | [engine.js](card-parlor/engine.js) · [landlord.js](card-parlor/landlord.js) |
| 战斗动作、打击节奏、仙法图集 | [battle.js](card-parlor/battle.js) · [feel.js](card-parlor/feel.js) · [effects.js](card-parlor/effects.js) |
| 三界场景、横屏布局和安全区 | [vista.css](card-parlor/vista.css) · [landscape.css](card-parlor/landscape.css) · [stage.js](card-parlor/stage.js) |
| 音效与语音调度 | [sound.js](card-parlor/sound.js) · [voice.js](card-parlor/voice.js) |
| 复盘、存档和平台接入 | [study.js](card-parlor/study.js) · [save.js](card-parlor/save.js) · [platform.js](card-parlor/platform.js) · [rank.js](card-parlor/rank.js) |
| 特效编辑工程 | [HyperFrames](videos/card-parlor-fx/) · [八种牌型](videos/card-parlor-fx/spell-pack/) |

`card-parlor/` 包含游戏运行所需的全部文件。语音数据和 WebP 图集已打包在本地，运行游戏无需语音服务或动效工具。特效编辑工程可选，预览时会加载 GSAP。重新导出图集还需要 FFmpeg。飞升演出实际读取 `fx-ascent-small.webp`，重做图集时还需按 [effects.js](card-parlor/effects.js) 的规格导出小尺寸版本。

## 测试与打包

```sh
npm test
```

基础测试覆盖两种玩法的整局对战、计分、牌张守恒、复盘隔离和存档迁移。浏览器回归脚本在 [diagnostics/card-parlor](diagnostics/card-parlor/)。这些脚本通过 9373 端口控制独立 Chromium 测试实例，会重载页面并写入模拟存档。请用单独的浏览器配置目录，依次运行脚本。

在 Windows 上执行 `npm run build:win`。首次构建通过 npx 获取指定版本的 esbuild。构建脚本会检查资源、脚本和 ZIP 结构，产物写入 `submission/`。仓库附有 [3∶4 封面](docs/cover.png)。打包不会自动上传或发布。

发布自己的版本前，请核对 [小工具容器能力](https://miniapp-sandbox.xiaohongshu.com/minitool/doc) 以及自己后台的能力开关。当前源码按原项目已开通赞赏配置，未开通时请将 [platform.js](card-parlor/platform.js) 中的 `rewardEnabled` 设为 `false`。

## 一起改进

欢迎用 [Issues](https://github.com/mypengpengli/card-parlor/issues) 报告问题或讨论玩法。提交修改时请 Fork 仓库，在新分支修改并运行测试，然后向 `main` 发起 Pull Request。

改动动效或牌局节奏时，请参考 [手感设计原则](diagnostics/card-parlor/GAME-FEEL-STRATEGY.md)，附上同一局面的前后对比，并检查暂停、跳过和关闭动画。涉及规则调整时请单独说明对计分和胜负的影响。请勿提交账号凭据、真实存档或含个人信息的截图。
