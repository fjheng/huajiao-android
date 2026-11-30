# 花椒日历 · 网页版（iPhone 用）

同一份 `index.html`，不加原生壳，直接部署到公网。
iPhone 用 Safari 打开链接，「添加到主屏幕」后桌面上就有一个图标，全屏启动、没有地址栏。

## 目录说明

```
web/
├── index.html          主页面（从 app/src/main/assets 复制，改了 head 和两处降级）
├── manifest.json       PWA 清单：名称、图标、standalone 模式
├── sw.js               离线缓存
├── serve.js            本地开发服务器（静态文件 + /api/proxy）
├── api/proxy.js        教务取数代理（部署到 Vercel 时自动成为函数）
├── icons/              180 / 192 / 512 三种图标
├── tools/make_icons.py 图标生成脚本，换图标时重跑
├── tools/deploy-vercel.js 不依赖 CLI 的部署脚本（备用）
├── vercel.json         缓存头配置
├── .vercelignore       不发布 serve.js / tools 等到线上
└── package.json
```

## 本地跑起来

```bash
cd web
node serve.js
```

打开 http://localhost:8787 。先用电脑浏览器看一遍，确认能到绑定页。

手机上测的话，让手机和电脑连同一个 Wi-Fi，用 `http://<电脑局域网IP>:8787` 访问。
注意：**Service Worker 只在 https 或 localhost 下生效**，用 IP 访问时离线和「添加到主屏幕」的完整体验测不到，这是浏览器规矩，不是 bug。

## 部署

只有带 `api/` 函数的地方能用。**GitHub Pages 不行**——它是纯静态托管，`/api/proxy` 会 404，页面能打开但拉不到课表。

### Vercel（推荐）

**为什么不能直接用 GitHub Pages**：GitHub Pages 是纯静态托管，`api/proxy.js` 这个函数跑不起来，
页面能打开但一取课表就 404。所以 GitHub 只用来存代码，部署交给 Vercel。

代码已经推到 `web-pwa` 分支了，直接导入就行：

1. 打开 vercel.com，点 **Continue with GitHub** 登录（不用另外注册）。
2. **Add New → Project**，在列表里找到 `fjheng/huajiao-android`，点 Import。
   首次会要求授权 Vercel 读取仓库，同意即可。
3. 在配置页做三个关键设置：
   - **Branch**（Git Branch）：选 `web-pwa`，不要用 `main`——`main` 是安卓项目，根目录没有网页。
   - **Root Directory**：点 Edit，填 `web`。
   - **Framework Preset**：选 `Other`。构建命令、输出目录都留空。
4. 点 **Deploy**，等十几秒。

拿到 `https://xxx.vercel.app` 这样的地址，iPhone 打开就能用。

以后改代码：把改动推到 `web-pwa` 分支，Vercel 会自动重新部署，不用再点任何东西。

<details>
<summary>想用命令行部署（这台机器上碰过壁，记一下）</summary>

`tools/deploy-vercel.js` 是走 REST API 的备用方案，绕开 CLI。

**这台机器不能用 Vercel CLI**：计算机名是中文「方佳恒」，CLI 把它拼进请求头，
Node 会抛 `Cannot convert argument to a ByteString` 错误，连 `vercel login` 都过不去。
环境变量覆盖无效，因为 CLI 是原生二进制，直接读系统主机名。

所以要么改计算机名为英文，要么用那个脚本（需要 `VERCEL_TOKEN`）。

</details>


### 国内访问慢怎么办

Vercel 的默认域名在国内部分地区会慢甚至打不开。可以：
- 在 Vercel 里绑自己的域名（需要域名，不用备案）；
- 或者换腾讯云 EdgeOne Pages / 阿里云函数计算，静态文件照搬，`api/proxy.js` 的转发逻辑抄过去就行（就是一次 https 请求加证书放宽）。

## iPhone 上装

1. Safari 打开部署好的地址（**必须 Safari**，微信内置浏览器里没有「添加到主屏幕」）。
2. 点底部工具栏的「分享」按钮。
3. 在菜单里找到「添加到主屏幕」，确认名字是「花椒日历」，点添加。
4. 从桌面图标启动，就是全屏的。

绑定方式和安卓一样：微信里打开华交教务公众号 → 更多功能 → 我的日历 → 右上角 ··· → 复制链接 → 粘到 App 里。

## 和安卓版的差别

网页版跑的是同一套前端，界面、课表、成绩、考试、月视图、学期统计全部一致。下面这些靠原生能力的功能用不了：

| 功能 | 网页版情况 |
|---|---|
| 桌面小组件（今日课程） | **没有**，iOS 只认原生 WidgetKit |
| 上课提醒（定时通知） | **没有**本地定时通知。改用「设置 → 导出日历」，导出的 .ics 交给 iOS 日历，由系统提醒 |
| 开机自启、后台刷新 | iOS 不允许，本来也没有 |
| 保存校历图片 | 改成提示「长按图片即可保存到相册」，iOS 相册原生支持 |
| 精确闹钟授权 / 通知权限设置 | 这些入口会自动隐藏 |

## 两个 iOS 上要留意的坑

**1. 一定从桌面图标进入，别在 Safari 里用。**
Safari 有个策略：某个网站 7 天没访问，就会清掉它的 localStorage。你的教务凭证就存在那里，被清掉就得重新绑定。
「添加到主屏幕」的 App 不受这条限制，所以让同学都加到桌面再绑。

**2. 主屏 App 和 Safari 的存储可能是分开的。**
如果你先在 Safari 里绑了，加到主屏后打开发现又要绑一次，属于正常现象——在主屏图标里再绑一次就好，之后就一直有效。

## 改页面

`web/index.html` 和安卓的 `app/src/main/assets/index.html` 现在是两份。以后改功能，优先改安卓那份，再把改动同步过来；或者反过来定一个为准，手动同步。

`web/index.html` 相比安卓原版只动了这些：
- `head` 里加了 manifest、apple-touch-icon、状态栏样式，theme-color 拆成深浅两套；
- SW 注册路径从 `/sw.js` 改成 `./sw.js`，部署到子目录也能找到；
- 导出日历改成优先走系统分享面板（iOS 上 blob 下载存不成文件）；
- 保存校历图片的提示改成「长按保存」。
