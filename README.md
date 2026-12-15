# 斗仙牌 · 双平台源码

四名牌手在凡界、灵界、仙界布阵，四轮后按总积分排名。经典斗仙和仙法斗仙分别计分。选用角色后，每局能施展一次专属技能。

| 平台 | 版本 | 源码 | 平台差异 |
| --- | --- | --- | --- |
| 小红书《牌局小馆》 | 2.6.1 | [card-parlor](card-parlor/) | 今日同局、每日限免、成就解锁、战绩分享，另有三人斗地主 |
| TapTap《斗仙牌》 | 1.1.3 | [taptap-douxian/src](taptap-douxian/src/) | 纯斗仙牌，首局保护后可自选激励视频，领再战券或解锁角色 24 小时 |

![首次可用时，顶部提示点此施法，手牌右上方也可以操作](docs/arrange.png)

## 在另一台电脑上继续开发

安装 Git 和 Node.js 22 或以上版本。首次下载后，进入仓库根目录即可启动两端的源码预览。无需平台账号。

```sh
git clone https://github.com/mypengpengli/card-parlor.git
cd card-parlor
npm start
```

用浏览器打开 [小红书版](http://127.0.0.1:8793/) 或 [TapTap 版](http://127.0.0.1:8826/douxian/)。保存代码后刷新页面。只调一个平台时运行 `npm run start:xhs` 或 `npm run start:tap`。按 Ctrl+C 退出。

- 快速体验时，点阿岚选将出战，试试顶部和手牌旁的施法入口。点一次空位预览推荐牌，再点一次落牌。锁阵后可以跳过演出。
- 普通浏览器下，小红书版刷新会丢失当页进度，TapTap 版使用浏览器本机存储。换电脑不会迁移玩家存档或开发者登录状态。
- 仓库已有两端的语音、人物和战斗图集，运行时无需语音生成服务。另有[角色原图与制作说明](taptap-douxian/materials/角色美术.md)和 [HyperFrames 动效工程](videos/card-parlor-fx/)。

## 构建和回归

首次构建或依赖变更后运行 `npm run setup`。两端工具共用 [TapTap 目录的依赖锁文件](taptap-douxian/package-lock.json)。下列命令均在仓库根目录执行。

```sh
npm run setup
npm test
npm run build
npm run test:ui
```

`npm test` 检查牌张守恒、计分、角色技能、复盘、存档与模拟平台接口。浏览器测试使用独立的测试上下文，需要 Microsoft Edge，或将环境变量 `BROWSER_PATH` 指向 Chromium 可执行文件。测试不会调用真实广告、提交线上分数或上传游戏。

| 构建命令 | 本地产物 | 压缩包入口 |
| --- | --- | --- |
| `npm run build:xhs` | `submission/牌局小馆-v2.6.1/牌局小馆-v2.6.1.zip`，同目录有封面和图标 | `index.html` |
| `npm run build:tap` | `taptap-douxian/dist/douxian-taptap-v1.1.3.zip` 与校验文件 | `douxian/index.html` |

构建产物由源码生成，Git 仓库不跟踪 ZIP、依赖目录和本机测试报告。Windows 上原有的 `npm run build:win` 仍能构建小红书版。

## 从哪里改

两个平台分别维护运行文件。修复共同玩法时，请同时检查两个源码目录的同名文件，然后运行双端测试。

| 功能 | 主要文件 |
| --- | --- |
| 大厅、操作、结算 | `index.html`、`app.js`、`jade.js` 和各场景 CSS |
| 选将、提示、回溯与技能 | `heroes.js`、`heroes-ui.js`、`heroes.css` |
| 计分、布阵、AI 和复盘 | `engine.js`、`study.js`，小红书版另有 `landlord.js` |
| 战斗、音效、语音 | `battle.js`、`feel.js`、`effects.js`、`sound.js`、`voice.js` |
| 客户端、安全区、存档、榜单 | 各自的 `platform.js`、`stage.js`、`save.js` 和 `rank.js` |

- 小红书新增运行资源时更新 [打包清单](diagnostics/card-parlor/files.json)。版本号在根目录的 `package.json`。发布前按自己的后台配置核对 [赞赏开关](card-parlor/platform.js) 和排行榜权限。
- TapTap 的版本号在 `taptap-douxian/package.json`、依赖锁文件和 [tap-config.js](taptap-douxian/src/tap-config.js)。独立发行时请替换榜单配置。官方 CLI、真机扫码和商店素材生成见 [TapTap 开发说明](taptap-douxian/README.md)。
- 修改动效时参考 [手感设计原则](diagnostics/card-parlor/GAME-FEEL-STRATEGY.md)，核对减少动画、暂停、跳过和窄屏触摸。平台鉴权、声音、震动和实际广告需使用对应客户端验证。

![六位角色和选将界面](docs/roster.png)

## 协作

仓库维护者在已有副本中先运行 `git pull --ff-only` 同步进度，再新建分支。外部开发者可 Fork 后修改，向 `main` 发起 Pull Request。请说明影响的平台、测试结果和玩法变化。问题反馈请使用 [Issues](https://github.com/mypengpengli/card-parlor/issues)。

请勿提交平台凭据、登录二维码、实名资料或真实存档。平台协议、实名认证、备案、财务设置和正式发布由账号本人确认。
