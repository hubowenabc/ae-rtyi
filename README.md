# AE RTYI

基于 Electron 的 Minecraft 启动器改编版（独立项目），以 AEler Launcher 源码为基底同步而来。

## 运行

```
npm install
npm start
```

## 打包 EXE

```
npm run build
```

## 技术栈

HTML / CSS / JavaScript / Electron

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

## 运行依赖

- `adm-zip`：解压 natives 原生库
- `koffi`：FFI 调用 Windows 键鼠 API（已在 `asarUnpack` 中解包）

## 说明

- 应用图标 `assets/icons/AEler.png` 为二进制文件，未随文本仓库提交；打包前需自行放置该图标，或修改 `package.json` 中 `build.win.icon` 指向你自己的 `.ico` / `.png`。
- 当前为离线启动框架，正版 / 外置登录、联机、正版皮肤尚未接入。
