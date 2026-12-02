# 花椒日历 · 安卓版

学校教务课表的第三方客户端。WebView 壳 + 单文件前端（`app/src/main/assets/index.html`），
**零第三方依赖**：不引 androidx，网络用 `HttpURLConnection`，`FileProvider` 自己实现了替代品。

当前版本 **3.4**（versionCode 25，minSdk 24 / targetSdk 35）。
3.3.3 的完整前端存档在 `versions/3.3.3/index.html`。

## 下载

| 版本 | 安装包 |
| --- | --- |
| 3.4 | [releases/download/v3.4](https://github.com/fjheng/huajiao-android/releases/download/v3.4/huajiao-calendar-3.4-debug.apk) |
| 3.3.3 | [releases/download/v3.3.3](https://github.com/fjheng/huajiao-android/releases/download/v3.3.3/huajiao-calendar-3.3.3-debug.apk) |

应用内「设置 → 当前版本」：轻点检查更新，连点三下直接打开 GitHub 安装包。

## 功能

- **课表**：日视图 / 周视图，左右滑动翻周，记一次周次就能推算整个学期
- **拓展中心**
  - 考试安排：扫整学期，倒计时到分，已考完的单独分组灰显
  - 月视图：每天的点按当天节数分四档上色（1 / 2 / 3 / 4+ 节）
  - 学期统计：`本周` 用一周模板秒算，`整学期` 直接读全学期每天的真实课表
  - 上课提醒：本地通知，提前 5~120 分钟可调，`AlarmManager` 精确闹钟（无权限时自动降级）
  - 上课时间：夏季 / 冬季两套作息，第 3、4 节还能按教学楼分档
  - 桌面小组件：今日课程 4×2，数据由网页侧推送，不联网
  - 导出 .ics：按周展开 VEVENT（绕开 RRULE 处理断档和单双周），带 VALARM
  - 教学日历：学期校历图片，可缩放

## 3.4 改了什么

- 界面按 iOS / SwiftUI 的语汇重做：分组列表、大标题随滚动收缩、悬浮玻璃 tab bar、
  按压回弹、弹层毛玻璃。业务逻辑一行没动。
- 月视图的点：数量 1~4 个，颜色按当天节数分四档，底部有色阶图例。
- 学期统计：新增「整学期」档，逐天读真实课表后聚合，不再只用一周模板乘周数；
  学期起止与周数可手动校准，读取时间会显示在页脚。
- 版本行可点：查 `version.json` 判断是否有新版，连点三下打开 GitHub 安装包。

## 构建

常规方式（需要 Android SDK + JDK 17）：

```bash
./gradlew assembleDebug
```

`local.properties` 里的 `sdk.dir` 需要指向自己的 SDK，这个文件没有进版本库。

仓库里另有一个离线构建脚本 `build.sh`（aapt2 → javac → d8 → zipalign → apksigner），
在没有 Gradle 网络环境时用，产物在 `apk/`。

## 目录

```
app/src/main/assets/index.html     前端全部代码（自制模块系统，单文件）
app/src/main/java/.../             安卓壳：WebView、桥、闹钟、小组件、ContentProvider
app/src/main/res/                  资源：小组件布局、图标、主题
apk/                               已签名的安装包
versions/                          历史版本的完整前端存档
version.json                       应用内检查更新用的版本清单
README.txt                         详细说明：每个功能的实现取舍、已知限制、常见问题
```

## 说明

- 非官方应用，课表数据来自学校教务的微信端接口，接口随时可能变；变了要改的是前端里的 parser。
- 只在本机保存 weiXinID 和课表缓存，提醒、小组件、导出的日历都不上传。
- 用 Android Debug 证书签名，能直接装
