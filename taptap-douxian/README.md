# 斗仙牌 · TapTap 横屏 H5

这份工程只包含斗仙牌。小红书《牌局小馆》在同级 `card-parlor/`，两端独立存档。网页用 DOM、Canvas、Web Audio 和本地资源渲染。普通浏览器可玩，进入 TapTap 容器后按客户端能力开启平台功能。横屏方向值为 0。参见 [官方 H5 指引](https://developer.taptap.cn/agents/#publish) 和 [开发者服务 Skill](https://developer.taptap.cn/docs/skill.md)。

## 当前版本

v1.1.3 已启用 TapTap 横屏激励视频。打完首局且累计前台满 60 秒后，玄月、灵狐、奕星的卡片会标出「广告解锁」。在选将页等到时间也会自动更新。切到后台会暂停计时。旧版已有完整战绩的玩家视为回访。玩家可以一直免费开新局。

每位角色首次可施法时顶部高亮两次，手牌上方增加换牌快捷按钮。老陆自动护体，玄月在本轮结算时提示回溯。关闭动效后保留静态提示。

点首页人物可直接选择角色。阿岚、老陆、青禾常驻，玄月、灵狐、奕星可查看技能。首次体验期间可预览这三位角色的仙法。运行 `npm run materials` 后，在浏览器里打开 `reports/rematch.html`，在地址末尾加上 `#roles` 并刷新，即可测试完整观看、提前退出和角色施法，模拟数据刷新后重置。游戏包内不含模拟接口。

点击头像只选中角色，预览仙法不播放视频。点「看广告解锁 24 小时」并完整观看一次，只解锁选中的一位。头像显示剩余时长，详情显示本地到期时间。每位角色独立计时。到期后仍能继续未完成的对局或用券重打原局。解锁和再战券均由本机存档记录，不跨设备。结算页的视频奖励仍是单张再战券。自测运行 `npm run test:roles`。

在 Windows 上双击 `Preview.cmd` 可直接试玩源码。`TapTap-QR.cmd` 从本机环境变量 `TAPTAP_DEV_ID` 和 `TAPTAP_APP_ID` 读取编号，缺少编号时在终端提示输入。生成测试二维码前，请先登录有权限的账号并核对厂商和游戏编号。项目内的标识符用于客户端调用，不能代替后台登录。

## 安卓启动兼容

v1.0.2 将启动脚本转为 ES2017 并与样式一同打进 index.html。大厅出现后再按顺序加载两个配音文件。普通浏览器测试可双击 dist/douxian/index.html。调试源码时仍保留拆分文件。

运行 npm run test:startup 检查首屏语法、可选接口缺失、存储受限、旧存档、损坏存档和故障恢复。若真机仍卡住，请记录屏幕上的版本、启动阶段和行号。先保留本机存档。

## 试玩、重建与检查

如需连接账号，双击 `TapTap-login.cmd`，在官方网页确认登录。登录凭据由 [官方 CLI](https://developer.taptap.cn/v3/cli/) 在本机管理。无需把验证码、令牌或身份资料发到聊天里。

在本目录执行下列命令。完整流程用到 Node.js、Edge 和官方 CLI。也可用环境变量 `BROWSER_PATH` 指向 Chromium。

```powershell
npm install --global @taptap/cli
npm ci
npm run check
npm run materials
```

- `npm run check` 重建 ZIP，逐文件解包比对，检查相对路径和平台隔离。随后运行规则、宿主模拟、浏览器操作和官方 H5 静态检查。官方检查对纯静态目录的 package.json 和嵌套构建目录有提示，上传入口明确指定 ZIP。
- `npm run materials` 在已构建的游戏中重演对局，截取四张横图，验证图标、横幅和截图规格，复制至同级 `submission/斗仙牌-TapTap-v1.1.3/`，同时生成本机再战演示页。保留现有商店截图时可用 `npm run materials -- --reuse-screenshots`。该命令只整理本地文件。这里保存了 [图标提示词](materials/icon-prompt.md) 和 [横幅提示词](materials/banner-prompt.md)。
- 在仓库根目录运行 `npm run build` 后执行 `npm run test:ui`，可同时回归两个版本。
- 真机扫码仍需账号、实际 H5 包版本和 TapTap 客户端。浏览器模拟不能验证宿主鉴权、广告填充、震动强度、系统音量和真实结算。

## 个人入驻与项目识别

1. 前往 [开发者中心](https://developer.taptap.cn/)，选择个人主体，申请认证开发者。已有注册开发者可从「财务与管理 → 厂商设置」转换。仅注册的账号能创建有限的未发布游戏，无法提审。实名、联系人、主体、协议及后续收款由本人办理。[官方入驻指引](https://developer.taptap.cn/minigameapidoc/quick-start/guide/registration-login/)
2. CLI 登录后先查厂商、已有游戏、包体能力与上架资质。`DEV`、`APP`、`PACKAGE` 分别换成 CLI 查到的厂商、游戏和 H5 版本数字 ID。
3. 原项目已有普通横屏 H5 游戏。维护原项目时沿用原游戏编号，并核对 H5 容器和横屏方向。

```powershell
npm run tap -- status
taptap-cli developer +list
npm run tap -- games DEV
npm run tap -- inspect DEV APP
npm run tap -- services DEV APP
```

按[创建指引](https://developer.taptap.cn/minigameapidoc/quick-start/guide/creation-improvement/)和 `qualification get-assessment` 的实际结果填写年龄、隐私、AI 内容及权属信息。大陆发行应核对「商店 → 小游戏管理 → 小游戏资质」中的[前置备案](https://developer.taptap.cn/minigameapidoc/quick-start/guide/pre-filing/)，本人确认后再提交。积分用来记录战绩，可主动提交到平台榜单。游戏无下注、充值、兑换和现金奖励。卡牌类别及美术、声音、名称使用权仍要按[审核规范](https://developer.taptap.cn/minigameapidoc/tap-operation/operation-standards/review-standards/)逐项确认。

## 包体与自测

```powershell
npm run tap -- preview DEV APP
npm run tap -- upload DEV APP SHA12
npm run tap -- packages DEV APP
npm run tap -- qr DEV APP PACKAGE
npm run tap -- draft-qr DEV APP
```

`preview` 先核实目标身份和源码一致性，再向官方 CLI 请求 dry-run。核对结果后，需要真实上传时才把 `SHA12` 替换为该次预览末尾的 12 位哈希。横屏包只含 `douxian/`，入口为 `douxian/index.html`。上传与绑定为两个动作。测试二维码保存在 `.local/`。H5 走[包体上传与自测](https://developer.taptap.cn/minigameapidoc/dev/engine/cli-guide/package-upload/)，不创建 CBT 或 OBT 测试计划。

扫码后检查首次启动、刘海及系统按钮避让、切后台恢复、选牌与快速撤销、四轮结算、复盘、断网降级和声音。确认目标包可用后通过 `app list-packages` 查实际草稿槽位，再按 `app select-package --help` 预览并绑定对应 H5 版本。绑定后复查游戏资料。素材清单在 `reports/icon.json` 与 `reports/screenshot.json`，确认候选图后才执行清单中的素材上传命令。

## 广告、排行榜与运营

- 当前客户端已启用激励视频。普通浏览器不请求真实广告。Fork 到其他游戏时，先在 `src/tap-config.js` 关闭广告并更换榜单标识。根据[官方广告流程](https://developer.taptap.cn/minigameapidoc/tap-operation/operation/monetization-operation/IAA/ads-guides/)开通自己的 H5 广告后，可执行 `npm run tap -- enable-ads DEV APP` 核对横屏广告位。模拟测试避免反复点击正式广告。
- H5 通过 `tap.createRewardedVideoAd({orientation:'landscape'})` 获取激励视频，无需在客户端填写 adUnitId。符合[首次体验条件](https://developer.taptap.cn/minigameapidoc/tap-operation/operation-standards/minigame-ad-policy/)后，在结算页可自愿观看。完整看完发 1 张绑定本局的再战券，提前关闭或播放失败不发券。可立即用券，也可从小馆的券包中使用。券和未完成对局写入同一份本机存档，清除站点数据将清除这些记录。
- 再战沿用原始牌序与原难度，重新打满四轮后单独记一次成绩。原成绩保留。胜率、累计积分、单局最高分和连续五局均分均包含再战。战绩保留最近 60 局，最近 8 局可以换牌复盘。复盘只试算分差。
- 原项目已配置四个榜单，Fork 后请在 `src/tap-config.js` 替换成自己的榜单配置，客户端使用各自的 leaderboardOpenId。经典与仙法各有单局和均分榜，同一模式的对局才会一起计算均分。四榜采用数值降序、永久保留个人最高成绩，展示前 100 名。玩家主动提交本局积分，满五局时同时提交最新五局的平均分。平台[只接收整数](https://developer.taptap.cn/minigameapidoc/dev/api/open-api/leaderboard/LeaderboardManager.submitScores/)，均分取整后提交。本机榜保留原均分。分享模板审核通过后再填写 `shareTemplate`。
- `npm run tap -- stats DEV APP` 查询商店概览。小游戏新增、活跃、留存、启动转化、时长见「商店 → 小游戏管理 → [数据分析](https://developer.taptap.cn/minigameapidoc/tap-operation/operation/basic-operation/operation-dashboard/)」。无数据项不能当成零。广告收益以平台报表为准。
- 可选自定义分析默认关闭。完成配置和隐私披露后再启用 `analytics`，玩家主动同意后才记录 `match_start`、`round_complete`、`match_finish`、`video_request`、`video_close`。可对比首局完成率和看完广告的比例。PC H5 暂不计入 [TapDB](https://developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/tapdb/) 漏斗。

## 版本审核与本人发布

1. 运行 `npm run tap -- readiness DEV APP`，按手动上线计划检查包体、商店字段、资质、素材及审核障碍。该命令只做预检。修改任何内容后重查。
2. 明确要提审时，用 `app prepare-review-snapshot` 核对本次内容，再用 `app precheck-review` 复核相同的 `release_schedule`，选择 `{"kind":"manual"}`。确认内容后才用 `app submit-review` 提交相同版本。应用写操作均先 dry-run，对同一次意图复用幂等键。
3. 通过 `npm run tap -- versions DEV APP` 与 `app get-version` 查询结果。只有平台显示手动待发、本人确认正式发布并重新核对目标修订号后，才使用 `app publish-now`。发布后查实际可见状态。脚本没有自动提审或自动上线任务。

## 商店资料

[简介、开发者的话和推荐语](materials/商店文案.md)可作为商店草稿参考。横幅和图标源文件在同一目录，四张截图由 `npm run materials` 生成。
