const { app, BrowserWindow, nativeTheme, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const { resolveVersionChain, mavenToPath } = require('./lib-launcher')
const input = require('./lib-input')

const configPath = path.join(app.getPath('userData'), 'config.json')

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'))
  } catch {
    return { theme: 'system', username: 'Player', versions: [] }
  }
}

function saveConfig(cfg) {
  fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2))
}

function createWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icons', 'AEler.png')
  const win = new BrowserWindow({
    width: 1050,
    height: 650,
    minWidth: 850,
    minHeight: 520,
    title: 'AEler Launcher',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js')
    }
  })
  const cfg = loadConfig()
  nativeTheme.themeSource = cfg.theme
  win.loadFile('index.html')
}

// 悬浮触控面板窗口
let panelWin = null

function createPanel() {
  if (panelWin) {
    panelWin.show()
    return
  }
  panelWin = new BrowserWindow({
    width: 360,
    height: 210,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload-panel.js')
    }
  })
  // 默认贴屏幕右下角
  const disp = panelWin.getPrimaryDisplay ? panelWin.getPrimaryDisplay().workArea : { width: 1280, height: 720 }
  panelWin.setPosition(disp.width - 380, disp.height - 240)
  panelWin.loadFile('overlay.html')
  panelWin.on('closed', () => { panelWin = null })
}

// 面板显隐开关（主窗口调用）
ipcMain.handle('panel:toggle', () => {
  if (!panelWin) {
    createPanel()
    return { visible: true }
  }
  if (panelWin.isVisible()) {
    panelWin.hide()
    return { visible: false }
  }
  panelWin.show()
  return { visible: true }
})

// 面板按键 / 鼠标事件 -> 注入系统
ipcMain.on('panel:key', (_, { name, state }) => {
  if (state === 'down') input.keyDown(name)
  else input.keyUp(name)
})

ipcMain.on('panel:mouse', (_, { button, state }) => {
  if (state === 'down') input.mouseDown(button)
  else input.mouseUp(button)
})

ipcMain.on('panel:move', (_, { dx, dy }) => input.mouseMove(dx, dy))

ipcMain.on('panel:hide', () => {
  if (panelWin) panelWin.hide()
})

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// 主题
ipcMain.handle('theme:set', (_, mode) => {
  nativeTheme.themeSource = mode
  const cfg = loadConfig()
  cfg.theme = mode
  saveConfig(cfg)
  return mode
})

ipcMain.handle('theme:get', () => nativeTheme.themeSource)

// 配置读写
ipcMain.handle('config:get', () => loadConfig())

ipcMain.handle('config:save', (_, patch) => {
  const cfg = Object.assign(loadConfig(), patch)
  saveConfig(cfg)
  return cfg
})

// 选择游戏目录
ipcMain.handle('dialog:pickFolder', async () => {
  const win = BrowserWindow.getFocusedWindow()
  const result = await dialog.showOpenDialog(win, {
    title: '选择游戏目录（.minecraft）',
    properties: ['openDirectory']
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

// 读取本地版本列表
ipcMain.handle('versions:scan', (_, gameDir) => {
  const base = gameDir || path.join(app.getPath('appData'), '.minecraft')
  const versionsDir = path.join(base, 'versions')
  const list = []

  if (!fs.existsSync(versionsDir)) {
    return { base, versions: [], missing: true }
  }

  let entries = []
  try {
    entries = fs.readdirSync(versionsDir, { withFileTypes: true })
  } catch {
    return { base, versions: [], missing: true }
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const folder = entry.name
    const jsonFile = path.join(versionsDir, folder, folder + '.json')
    let loader = '原版'
    let type = 'vanilla'
    let mcVersion = folder

    if (fs.existsSync(jsonFile)) {
      try {
        const meta = JSON.parse(fs.readFileSync(jsonFile, 'utf8'))
        mcVersion = meta.inheritsFrom || meta.id || folder
        const id = (meta.id || folder).toLowerCase()
        if (id.includes('forge') || meta.modLoader === 'forge') {
          loader = 'Forge'; type = 'forge'
        } else if (id.includes('fabric') || meta.modLoader === 'fabric') {
          loader = 'Fabric'; type = 'fabric'
        } else if (id.includes('quilt')) {
          loader = 'Quilt'; type = 'quilt'
        } else if (id.includes('neoforge')) {
          loader = 'NeoForge'; type = 'neoforge'
        }
      } catch {
        // 解析失败则按文件夹名兜底
      }
    }
    list.push({ id: folder, name: mcVersion, loader, type, path: jsonFile })
  }

  list.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }))
  return { base, versions: list, missing: false }
})

// 解析游戏根目录
function resolveBase(gameDir) {
  return gameDir || path.join(app.getPath('appData'), '.minecraft')
}

// 离线模式：根据昵称生成确定性 UUID（伪离线账号）
function offlineUuid(name) {
  const crypto = require('crypto')
  const h = crypto.createHash('md5').update('OfflinePlayer:' + String(name || 'Player')).digest('hex')
  return h.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
}

// 打开游戏内文件夹
ipcMain.handle('folder:open', (_, { gameDir, folder }) => {
  const base = resolveBase(gameDir)
  const target = path.join(base, folder)
  if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true })
  shell.openPath(target)
  return target
})

// 读取本地 mods 列表
ipcMain.handle('mods:list', (_, gameDir) => {
  const base = resolveBase(gameDir)
  const modsDir = path.join(base, 'mods')
  if (!fs.existsSync(modsDir)) return { mods: [], modsDir }

  let files = []
  try {
    files = fs.readdirSync(modsDir, { withFileTypes: true })
  } catch {
    return { mods: [], modsDir }
  }

  const mods = files
    .filter(f => f.isFile() && /\.(jar|zip)$/i.test(f.name))
    .map(f => {
      const full = path.join(modsDir, f.name)
      let size = 0
      try { size = fs.statSync(full).size } catch { /* 忽略 */ }
      return { name: f.name, size, path: full }
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

  return { mods, modsDir }
})

// 组装启动参数（内存 + JVM）
ipcMain.handle('launch:buildArgs', (_, cfg) => {
  const maxMem = Number(cfg.maxMem) || 4096
  const jvmExtra = (cfg.jvmArgs || '').trim()
  const jvmArgs = [
    `-Xmx${maxMem}M`,
    `-Xms${Math.min(maxMem, 1024)}M`
  ]
  if (jvmExtra) jvmArgs.push(...jvmExtra.split(/\s+/).filter(Boolean))
  return { jvmArgs, maxMem }
})

// 外部链接在默认浏览器打开
ipcMain.handle('shell:openExternal', (_, url) => {
  return shell.openExternal(url)
})

// 收集候选 Java 路径：JAVA_HOME、PATH、常见安装目录扫描
function findJavaCandidates() {
  const list = []
  const envHome = process.env.JAVA_HOME
  if (envHome) list.push(path.join(envHome, 'bin', 'java.exe'))
  list.push('java')

  const roots = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA
  ].filter(Boolean)
  const vendors = ['Java', 'Eclipse Adoptium', 'Microsoft', 'Zulu', 'Amazon Corretto', 'BellSoft', 'Gradle']

  for (const root of roots) {
    for (const vendor of vendors) {
      const base = path.join(root, vendor)
      if (!fs.existsSync(base)) continue
      let entries = []
      try { entries = fs.readdirSync(base, { withFileTypes: true }) } catch { continue }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          list.push(path.join(base, entry.name, 'bin', 'java.exe'))
        }
      }
    }
  }

  // 扫描 .minecraft\runtime 下启动器自带的运行时
  const runtimeRoots = [
    path.join(app.getPath('appData'), '.minecraft', 'runtime')
  ]
  for (const rt of runtimeRoots) {
    if (!fs.existsSync(rt)) continue
    let entries = []
    try { entries = fs.readdirSync(rt, { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        list.push(path.join(rt, entry.name, 'bin', 'java.exe'))
      }
    }
  }
  return [...new Set(list)]
}

// 从版本号字符串解析主版本号：1.8.0_513 -> 8；21.0.7 -> 21；25.0.5.1 -> 25
function parseJavaMajor(version) {
  if (!version) return 0
  const m = /(\d+)(?:\.(\d+))?/.exec(version)
  if (!m) return 0
  const first = Number(m[1])
  if (first === 1) return Number(m[2] || 1)
  return first
}

// 扫描全部候选 Java，解析版本；requiredMajor 存在时优先选满足要求的最高版本
async function detectJava(requiredMajor) {
  const { execFile } = require('child_process')
  const found = []
  for (const cmd of findJavaCandidates()) {
    try {
      const version = await new Promise((resolve, reject) => {
        execFile(cmd, ['-version'], { windowsHide: true }, (err, _stdout, stderr) => {
          if (err) return reject(err)
          const m = /version "([^"]+)"/.exec(stderr || '')
          resolve(m ? m[1] : 'unknown')
        })
      })
      found.push({ command: cmd, version, major: parseJavaMajor(version) })
    } catch {
      // 该候选不可用，试下一个
    }
  }
  if (found.length === 0) return { found: false, command: null, version: null, major: 0, all: [] }
  found.sort((a, b) => b.major - a.major)
  let chosen = found[0]
  if (requiredMajor) {
    const ok = found.filter(f => f.major >= requiredMajor)
    if (ok.length) chosen = ok[0]
  }
  return { found: true, command: chosen.command, version: chosen.version, major: chosen.major, all: found }
}

// 检测本地 Java
ipcMain.handle('java:detect', async () => {
  return detectJava()
})

// 读取选定版本的启动元数据
ipcMain.handle('version:meta', (_, { gameDir, versionId }) => {
  const base = resolveBase(gameDir)
  const jsonFile = path.join(base, 'versions', versionId, versionId + '.json')
  if (!fs.existsSync(jsonFile)) return null
  try {
    const meta = JSON.parse(fs.readFileSync(jsonFile, 'utf8'))
    return {
      mainClass: meta.mainClass || null,
      inheritsFrom: meta.inheritsFrom || null,
      jar: meta.jar || versionId,
      assets: meta.assets || null,
      libraries: (meta.libraries || []).map(l => ({ name: l.name }))
    }
  } catch {
    return null
  }
})

// 组装 classpath（游戏目录下的 libraries + 版本 jar）
ipcMain.handle('launch:classpath', (_, { gameDir, versionId }) => {
  const base = resolveBase(gameDir)
  const meta = resolveVersionChain(base, versionId)
  if (!meta.mainClass) return { ok: false, reason: '未找到主类' }

  const libsDir = path.join(base, 'libraries')
  const classpath = []
  const missing = []

  for (const lib of meta.libraries) {
    if (!rulesAllow(lib)) continue
    const rel = mavenToPath(lib.name)
    const full = path.join(libsDir, rel)
    if (fs.existsSync(full)) {
      classpath.push(full)
    } else {
      missing.push(lib.name)
    }
  }

  const versionJar = path.join(base, 'versions', versionId, versionId + '.jar')
  if (fs.existsSync(versionJar)) classpath.push(versionJar)

  return {
    ok: missing.length === 0,
    mainClass: meta.mainClass,
    assets: meta.assets,
    classpath,
    missing,
    libraries: meta.libraries.map(l => l.name),
    chain: meta.chain
  }
})

// 确保目录存在
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
}

// 下载单个文件（带简单重试）
async function downloadFile(url, dest, retries = 2) {
  ensureDir(path.dirname(dest))
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url)
      if (!resp.ok) throw new Error('HTTP ' + resp.status)
      const buf = Buffer.from(await resp.arrayBuffer())
      fs.writeFileSync(dest, buf)
      return true
    } catch (e) {
      if (attempt === retries) throw e
    }
  }
  return false
}

// 并发任务池：concurrency 限制同时进行的任务数，onProgress 回调进度
async function runPool(tasks, concurrency, worker, onProgress) {
  let idx = 0, done = 0
  const total = tasks.length
  const runner = async () => {
    while (idx < tasks.length) {
      const task = tasks[idx++]
      await worker(task)
      done++
      if (onProgress) onProgress(done, total)
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, runner)
  await Promise.all(workers)
}

// 补全缺失的依赖库（按 Maven 仓库默认路径尝试 Mojang 仓库）
ipcMain.handle('launch:resolveLibraries', async (_, { gameDir, versionId }) => {
  const base = resolveBase(gameDir)
  const meta = resolveVersionChain(base, versionId)
  const libsDir = path.join(base, 'libraries')
  const missing = []

  for (const lib of meta.libraries) {
    const rel = mavenToPath(lib.name)
    const full = path.join(libsDir, rel)
    if (fs.existsSync(full)) continue
    const mavenPath = rel.split(path.sep).join('/')
    const url = 'https://libraries.minecraft.net/' + mavenPath
    try {
      await downloadFile(url, full)
    } catch {
      missing.push(lib.name)
    }
  }

  return { missing, total: meta.libraries.length }
})

// 按库的 rules（操作系统规则）判断当前系统是否需要该库
function rulesAllow(lib) {
  const rules = lib.rules
  if (!rules || rules.length === 0) return true
  const osName = process.platform === 'win32' ? 'windows' : process.platform
  let allowed = false
  for (const r of rules) {
    let match = true
    if (r.os && r.os.name) match = r.os.name === osName
    if (match) allowed = r.action === 'allow'
  }
  return allowed
}

// 自动补全：下载核心 jar、依赖库、资源索引与资源对象
ipcMain.handle('version:complete', async (_, { gameDir, versionId }) => {
  const base = resolveBase(gameDir)
  const meta = resolveVersionChain(base, versionId)
  const failures = []

  const log = (text, level = 'info') => {
    const win = BrowserWindow.getFocusedWindow()
    if (win) win.webContents.send('complete:log', { text, level })
  }

  // 1. 核心 jar
  const jarUrl = meta.downloads && meta.downloads.client && meta.downloads.client.url
  const jarDest = path.join(base, 'versions', versionId, versionId + '.jar')
  if (fs.existsSync(jarDest)) {
    log('核心 jar 已存在，跳过')
  } else if (jarUrl) {
    log('正在下载游戏核心 jar…')
    await downloadFile(jarUrl, jarDest, 3)
    log('核心 jar 下载完成')
  } else {
    return { ok: false, reason: '版本元数据缺少 client.jar 下载地址', failed: failures }
  }

  // 2. 依赖库（并发下载）
  const libsDir = path.join(base, 'libraries')
  let libNew = 0, libSkip = 0
  const libTasks = []
  for (const lib of meta.libraries) {
    if (!rulesAllow(lib)) continue
    const art = lib.downloads && lib.downloads.artifact
    const rel = art ? art.path : mavenToPath(lib.name)
    let url = art && art.url
    if (!url) url = 'https://libraries.minecraft.net/' + rel.split(path.sep).join('/')
    const dest = path.join(libsDir, rel)
    if (fs.existsSync(dest)) { libSkip++; continue }
    libTasks.push({ lib, url, dest })
  }
  await runPool(libTasks, 8, async (t) => {
    try {
      await downloadFile(t.url, t.dest, 2)
      libNew++
    } catch {
      failures.push(t.lib.name)
    }
  })
  log(`依赖库：新下载 ${libNew} 个，已存在 ${libSkip} 个，失败 ${failures.length} 个`)

  // 2.5 解压 Windows 原生库（natives）到版本 natives 目录，平铺 dll
  const nativesDir = path.join(base, 'versions', versionId, 'natives')
  ensureDir(nativesDir)
  let nativesCount = 0
  try {
    const AdmZip = require('adm-zip')
    for (const lib of meta.libraries) {
      if (!rulesAllow(lib)) continue
      const libName = lib.name || ''
      if (!/:natives-windows$/.test(libName)) continue
      const art = lib.downloads && lib.downloads.artifact
      if (!art) continue
      const jarPath = path.join(libsDir, art.path)
      if (!fs.existsSync(jarPath)) continue
      const zip = new AdmZip(jarPath)
      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue
        const baseName = path.basename(entry.entryName)
        if (/\.(dll|so|dylib)$/i.test(baseName)) {
          fs.writeFileSync(path.join(nativesDir, baseName), zip.readFile(entry))
          nativesCount++
        }
      }
    }
  } catch (e) {
    failures.push('natives: ' + e.message)
  }
  log(`原生库：解压 ${nativesCount} 个到 natives 目录`)

  // 3. 资源索引 + 资源对象
  const ai = meta.assetIndex
  let assetNew = 0, assetTotal = 0
  if (ai && ai.url) {
    const indexesDir = path.join(base, 'assets', 'indexes')
    ensureDir(indexesDir)
    const indexDest = path.join(indexesDir, ai.id + '.json')
    if (!fs.existsSync(indexDest)) {
      log('正在下载资源索引…')
      await downloadFile(ai.url, indexDest, 3)
    }
    let indexData = null
    try { indexData = JSON.parse(fs.readFileSync(indexDest, 'utf8')) } catch { /* 忽略 */ }
    if (indexData && indexData.objects) {
      const objects = Object.entries(indexData.objects)
      assetTotal = objects.length
      const objDir = path.join(base, 'assets', 'objects')
      const objTasks = []
      for (const [name, obj] of objects) {
        const hash = obj.hash
        const sub = hash.slice(0, 2)
        const dest = path.join(objDir, sub, hash)
        if (fs.existsSync(dest)) continue
        const objUrl = 'https://resources.download.minecraft.net/' + sub + '/' + hash
        objTasks.push({ name, objUrl, dest })
      }
      await runPool(objTasks, 12, async (t) => {
        try {
          await downloadFile(t.objUrl, t.dest, 2)
          assetNew++
        } catch {
          failures.push('资产:' + t.name)
        }
      }, (done, total) => {
        if (done % 50 === 0 || done === total) log(`资源下载进度 ${done}/${total}`)
      })
      log(`资源对象：共 ${assetTotal} 个，新下载 ${assetNew} 个`)
    }
  } else {
    log('该版本无资源索引，跳过资源下载')
  }

  return {
    ok: failures.length === 0,
    jar: fs.existsSync(jarDest),
    libNew, libSkip,
    assetNew, assetTotal,
    failed: failures.slice(0, 20),
    failedCount: failures.length
  }
})

// 游戏子进程引用，便于后续停止
let gameProcess = null

// 拉起游戏进程（框架：参数已拼装，依赖与资产齐全后可直接运行）
ipcMain.handle('launch:start', async (_, payload) => {
  const { gameDir, versionId, username, maxMem, jvmArgs } = payload
  const base = resolveBase(gameDir)

  const meta = resolveVersionChain(base, versionId)

  const requiredMajor = meta.javaVersion && meta.javaVersion.majorVersion
  const java = await detectJava(requiredMajor)

  if (!java.found) return { ok: false, reason: '未检测到 Java，请先安装 Java' }
  if (requiredMajor && java.major < requiredMajor) {
    return {
      ok: false,
      reason: `该版本需要 Java ${requiredMajor}，当前可用最高为 Java ${java.major}（${java.version}），版本不足，请安装 Java ${requiredMajor}`
    }
  }
  const javaCmd = java.command

  const libsDir = path.join(base, 'libraries')
  const classpath = []
  for (const lib of meta.libraries) {
    if (!rulesAllow(lib)) continue
    const full = path.join(libsDir, mavenToPath(lib.name))
    if (fs.existsSync(full)) classpath.push(full)
  }
  const versionJar = path.join(base, 'versions', versionId, versionId + '.jar')
  if (fs.existsSync(versionJar)) classpath.push(versionJar)

  // 启动前完整性检查：缺核心 jar / 依赖库 / 资产索引时明确报错，避免空 classpath 直接崩溃
  const missingLibs = meta.libraries.filter(lib => rulesAllow(lib) && !fs.existsSync(path.join(libsDir, mavenToPath(lib.name))))
  const hasJar = fs.existsSync(versionJar)
  const assetIndexFile = path.join(base, 'assets', 'indexes', (meta.assets || 'legacy') + '.json')
  const hasAssets = fs.existsSync(assetIndexFile)
  const problems = []
  if (!hasJar) problems.push('缺少游戏核心 jar')
  if (missingLibs.length > 0) problems.push('缺少 ' + missingLibs.length + ' 个依赖库')
  if (!hasAssets) problems.push('缺少资源资产索引')
  if (problems.length > 0) {
    return {
      ok: false,
      reason: '游戏文件不完整：' + problems.join('、') + '，请先补全版本文件',
      missing: { jar: !hasJar, libs: missingLibs.map(l => l.name), assets: !hasAssets }
    }
  }

  const nativesDir = path.join(base, 'versions', versionId, 'natives')
  const offlineId = offlineUuid(username)
  const versionType = meta.type || 'release'
  const args = [
    `-Xmx${maxMem}M`,
    `-Xms${Math.min(maxMem, 1024)}M`,
    '-Djava.library.path=' + nativesDir,
    '--enable-native-access=ALL-UNNAMED',
    ...(jvmArgs || '').split(/\s+/).filter(Boolean),
    '-cp', classpath.join(path.delimiter),
    meta.mainClass,
    '--username', username,
    '--uuid', offlineId,
    '--accessToken', 'offline',
    '--userType', 'legacy',
    '--versionType', versionType,
    '--gameDir', base,
    '--version', versionId,
    '--assetsDir', path.join(base, 'assets'),
    '--assetIndex', meta.assets || 'legacy'
  ]

  const { spawn } = require('child_process')
  gameProcess = spawn(javaCmd, args, { cwd: base, windowsHide: true })

  gameProcess.stdout.on('data', (d) => {
    winSendLog(String(d), 'info')
  })
  gameProcess.stderr.on('data', (d) => {
    winSendLog(String(d), 'warn')
  })
  gameProcess.on('close', (code) => {
    winSendLog(`游戏进程退出，代码 ${code}`, code === 0 ? 'info' : 'error')
    gameProcess = null
  })

  return { ok: true, pid: gameProcess.pid, command: javaCmd, args }
})

function winSendLog(text, level) {
  const win = BrowserWindow.getFocusedWindow()
  if (win) win.webContents.send('game:log', { text, level })
}

// Modrinth 模组搜索代理
ipcMain.handle('modrinth:search', async (_, { query, gameVersion, loader, limit }) => {
  const params = new URLSearchParams()
  params.set('query', query || '')
  params.set('limit', String(limit || 20))
  params.set('facets', JSON.stringify([
    [`project_type:mod`],
    ...(gameVersion ? [[`versions:${gameVersion}`]] : []),
    ...(loader ? [[`categories:${loader.toLowerCase()}`]] : [])
  ]))
  const url = `https://api.modrinth.com/v2/search?${params.toString()}`
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'AElerLauncher/1.0 (local launcher)' }
  })
  if (!resp.ok) throw new Error('Modrinth 请求失败：' + resp.status)
  const data = await resp.json()
  return (data.hits || []).map(h => ({
    slug: h.slug,
    title: h.title,
    author: h.author,
    description: h.description,
    downloads: h.downloads,
    iconUrl: h.icon_url,
    categories: h.categories,
    versions: h.versions
  }))
})

// 取某模组的版本列表（含游戏版本、加载器、文件下载地址）
ipcMain.handle('modrinth:versions', async (_, slug) => {
  if (!slug) throw new Error('缺少模组标识')
  const resp = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/version`, {
    headers: { 'User-Agent': 'AElerLauncher/1.0 (local launcher)' }
  })
  if (!resp.ok) throw new Error('版本列表请求失败：' + resp.status)
  const list = await resp.json()
  return (list || []).map(v => ({
    id: v.id,
    versionNumber: v.version_number,
    gameVersions: v.game_versions || [],
    loaders: v.loaders || [],
    date: v.date_published || null,
    files: (v.files || []).map(f => ({
      url: f.url,
      filename: f.filename,
      primary: !!f.primary
    }))
  }))
})

// 下载模组文件到本地 mods 目录
ipcMain.handle('modrinth:download', async (_, { gameDir, url, filename }) => {
  const base = resolveBase(gameDir)
  const modsDir = path.join(base, 'mods')
  ensureDir(modsDir)
  const safeName = (filename || 'mod.jar').replace(/[\\/:*?"<>|]/g, '_')
  const dest = path.join(modsDir, safeName)
  await downloadFile(url, dest, 3)
  return { path: dest, filename: safeName }
})

// Mojang 官方版本清单（稳定版 / 快照 / 旧版本）
// 愚人节（April Fools）历史版本白名单 + 关键词兜底
const APRIL_FOOLS_IDS = new Set([
  '15w14a', '1.RV-Pre1', '3D Shareware v1.34',
  '20w14infinite', '22w13oneblockatatime', '23w13a_or_b',
  '24w14potato', '25w14craftmine', '2.0'
])
const APRIL_FOOLS_RE = /infinite|potato|craftmine|shareware|oneblock|or_b|1\.RV|15w14a/i

function classifyVersion(v) {
  if (v.type === 'release') return 'release'
  if (v.type === 'old_beta' || v.type === 'old_alpha') return 'old'
  if (APRIL_FOOLS_IDS.has(v.id) || APRIL_FOOLS_RE.test(v.id)) return 'april'
  return 'snapshot'
}

ipcMain.handle('manifest:list', async () => {
  const resp = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json', {
    headers: { 'User-Agent': 'AElerLauncher/1.0 (local launcher)' }
  })
  if (!resp.ok) throw new Error('版本清单请求失败：' + resp.status)
  const data = await resp.json()
  const versions = (data.versions || []).map(v => ({
    id: v.id,
    type: v.type,
    category: classifyVersion(v),
    releaseTime: v.releaseTime,
    time: v.time,
    url: v.url,
    name: v.id
  }))
  return { latest: data.latest || {}, versions }
})

// 下载指定版本的元数据 json 到本地 versions 目录（jar / 资产在后续迭代补全）
ipcMain.handle('version:download', async (_, { gameDir, versionId, manifestUrl }) => {
  const base = resolveBase(gameDir)
  const versionsDir = path.join(base, 'versions', versionId)
  ensureDir(versionsDir)
  const jsonDest = path.join(versionsDir, versionId + '.json')
  if (!fs.existsSync(jsonDest)) {
    if (!manifestUrl) throw new Error('缺少版本元数据地址')
    await downloadFile(manifestUrl, jsonDest, 3)
  }
  return { ok: true, path: jsonDest, versionId }
})
