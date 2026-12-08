# AE RTYI

基于 Electron 的 Minecraft 启动器改编版（独立项目），以 AEler Launcher 源码为基底同步而来。

## 运行（桌面版）

```
npm install
npm start
```

## 打包 EXE（桌面版）

```
npm run build
```

## 技术栈

HTML / CSS / JavaScript / Electron；安卓壳为 Java + WebView。

## 目录文件

| 文件 | 作用 |
| --- | --- |
| `main.js` | 主进程：窗口、Java 探测、版本扫描、补全下载、拉起游戏、模组/版本清单代理 |
| `render.js` | 主窗口交互与各页面渲染 |
| `preload.js` | 主窗口预加载脚本，暴露 `window.api` |
| `preload-panel.js` | 触控面板预加载脚本 |
| `lib-launcher.js` | 版本链解析、Maven 路径换算等工具 |
| `lib-input.js` | 通过 FFI 注入键盘 / 鼠标事件 |
| `overlay-render.js` | 触控面板按键事件处理 |
| `index.html` / `style.css` | 主窗口界面 |
| `overlay.html` / `overlay.css` | 悬浮触控面板界面 |
| `mobile/index.html` | 移动端触屏界面（手机浏览器 / WebView 直接打开） |
| `mobile/style.css` | 触屏版响应式样式与安全区适配 |
| `mobile/control.js` | 摇杆、按键、视角拖动、快捷栏的触控逻辑与桥接预留 |
| `android-shell/AndroidManifest.xml` | 安卓壳清单（包名、横屏全屏、启动 Activity） |
| `android-shell/src/.../MainActivity.java` | 安卓壳主界面，WebView 加载 `mobile/` 触屏界面 |
| `android-shell/build.sh` | 命令行打包脚本：aapt2 链接 → javac → d8 → 对齐 → 签名 |

## 移动端触屏版（`mobile/`）

面向手机触控：左下摇杆移动，右侧攻击 / 放置 / 跳跃 / 蹲伏（Shift）/ 疾跑 / 物品栏，中间空白区拖动转视角，底部为快捷栏 1-9；支持多点触控与刘海屏安全区。直接用手机浏览器打开 `mobile/index.html` 即可体验界面与触控。

## 安卓 APK（`android-shell/`）

壳工程把 `mobile/` 触屏界面用 WebView 包成安卓应用。构建前提：

- JDK 17
- Android SDK：`platforms;android-34`、`build-tools;34.0.0`、`platform-tools`

在 `android-shell/` 目录执行：

```
bash build.sh
```

产物为 `android-shell/dist/AE-RTYI-1.0.0.apk`，已用调试密钥完成 v1/v2/v3 签名，可直接安装到安卓手机。

### 边界说明

- 这个 APK 是**触屏操作界面壳**，里面不包含 Minecraft Java 版运行时；手机本地运行游戏还需要移植版运行时（例如 PojavLauncher 一类）。
- Electron 是桌面运行时，桌面版键鼠注入依赖 Windows API，二者不能互相打包。

## 运行依赖（桌面版）

- `adm-zip`：解压 natives 原生库
- `koffi`：FFI 调用 Windows 键鼠 API（已在 `asarUnpack` 中解包）

## 说明

- 应用图标 `assets/icons/AEler.png` 为二进制文件，未随文本仓库提交；打包前需自行放置该图标，或修改 `package.json` 中 `build.win.icon` 指向你自己的 `.ico` / `.png`。
- 当前为离线启动框架，正版 / 外置登录、联机、正版皮肤尚未接入。
