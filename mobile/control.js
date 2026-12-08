// AE RTYI 触屏版控制层
// 桥接层：优先调用安卓壳注入的 window.AndroidBridge；在普通浏览器预览时空跑。
// 原生侧接口见 MainActivity.Bridge：keyDown/keyUp、mouseDown/mouseUp、look。
window.MobileBridge = {
  onKey: function (name, state) {
    if (!window.AndroidBridge) return
    if (state === 'down') AndroidBridge.keyDown(name)
    else AndroidBridge.keyUp(name)
  },
  onMouse: function (button, state) {
    if (!window.AndroidBridge) return
    if (state === 'down') AndroidBridge.mouseDown(button)
    else AndroidBridge.mouseUp(button)
  },
  onLook: function (dx, dy) {
    if (window.AndroidBridge) AndroidBridge.look(dx, dy)
  }
}

var bridge = window.MobileBridge
var statusEl = document.getElementById('status')
var active = new Set()
var lookX = 0
var lookY = 0

function refreshStatus() {
  var keys = Array.from(active).join(' ') || '待机'
  statusEl.textContent = keys + ' · 视角 ' + Math.round(lookX) + ', ' + Math.round(lookY)
}

function pressKey(name) {
  if (active.has(name)) return
  active.add(name)
  bridge.onKey(name, 'down')
  refreshStatus()
}

function releaseKey(name) {
  if (!active.has(name)) return
  active.delete(name)
  bridge.onKey(name, 'up')
  refreshStatus()
}

// 通用长按绑定：按下触发、松开/取消释放，按 pointerId 区分多点触控
function bindHold(el, onDown, onUp) {
  var pid = { id: null }
  var down = function (e) {
    e.preventDefault()
    if (pid.id !== null) return
    pid.id = e.pointerId
    try { el.setPointerCapture(e.pointerId) } catch (err) {}
    el.classList.add('pressed')
    onDown()
  }
  var up = function (e) {
    if (pid.id !== e.pointerId) return
    pid.id = null
    el.classList.remove('pressed')
    onUp()
  }
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  el.addEventListener('lostpointercapture', up)
}

// 键盘按键（移动、跳跃、蹲伏、疾跑、物品栏、快捷栏）
document.querySelectorAll('[data-key]').forEach(function (el) {
  var name = el.dataset.key
  bindHold(el, function () { pressKey(name) }, function () { releaseKey(name) })
})

// 鼠标左右键（攻击/挖掘、放置/使用）
document.querySelectorAll('[data-mouse]').forEach(function (el) {
  var button = el.dataset.mouse
  bindHold(el, function () {
    if (active.has(button)) return
    active.add(button)
    bridge.onMouse(button, 'down')
    refreshStatus()
  }, function () {
    if (!active.has(button)) return
    active.delete(button)
    bridge.onMouse(button, 'up')
    refreshStatus()
  })
})

// ===== 移动摇杆 =====
var stick = document.getElementById('stick')
var nub = document.getElementById('stickNub')
var stickState = { id: null, cx: 0, cy: 0, R: 56, DEAD: 12 }
var stickKeys = []

function setStickKeys(next) {
  stickKeys.forEach(function (k) { releaseKey(k) })
  stickKeys = next
  stickKeys.forEach(function (k) { pressKey(k) })
}

function moveStick(e) {
  var dx = e.clientX - stickState.cx
  var dy = e.clientY - stickState.cy
  var dist = Math.hypot(dx, dy)
  if (dist > stickState.R) {
    dx = dx / dist * stickState.R
    dy = dy / dist * stickState.R
  }
  nub.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))'
  var keys = []
  if (Math.abs(dx) > stickState.DEAD) keys.push(dx > 0 ? 'd' : 'a')
  if (Math.abs(dy) > stickState.DEAD) keys.push(dy > 0 ? 's' : 'w')
  setStickKeys(keys)
}

function endStick(e) {
  if (e.pointerId !== stickState.id) return
  stickState.id = null
  nub.style.transform = 'translate(-50%, -50%)'
  setStickKeys([])
}

stick.addEventListener('pointerdown', function (e) {
  if (stickState.id !== null) return
  stickState.id = e.pointerId
  var rect = stick.getBoundingClientRect()
  stickState.cx = rect.left + rect.width / 2
  stickState.cy = rect.top + rect.height / 2
  stickState.R = rect.width / 2 - rect.width * 0.18
  stickState.DEAD = stickState.R * 0.22
  try { stick.setPointerCapture(e.pointerId) } catch (err) {}
  moveStick(e)
})
stick.addEventListener('pointermove', function (e) {
  if (e.pointerId !== stickState.id) return
  moveStick(e)
})
stick.addEventListener('pointerup', endStick)
stick.addEventListener('pointercancel', endStick)

// ===== 中间视角拖动区 =====
var lookZone = document.getElementById('lookZone')
var lookState = { id: null, x: 0, y: 0 }

lookZone.addEventListener('pointerdown', function (e) {
  if (lookState.id !== null) return
  lookState.id = e.pointerId
  lookState.x = e.clientX
  lookState.y = e.clientY
  try { lookZone.setPointerCapture(e.pointerId) } catch (err) {}
})
lookZone.addEventListener('pointermove', function (e) {
  if (e.pointerId !== lookState.id) return
  var dx = e.clientX - lookState.x
  var dy = e.clientY - lookState.y
  lookState.x = e.clientX
  lookState.y = e.clientY
  lookX += dx
  lookY += dy
  bridge.onLook(dx, dy)
  refreshStatus()
})
function endLook(e) {
  if (e.pointerId !== lookState.id) return
  lookState.id = null
}
lookZone.addEventListener('pointerup', endLook)
lookZone.addEventListener('pointercancel', endLook)

// 禁止长按弹出系统菜单与双击缩放
document.addEventListener('contextmenu', function (e) { e.preventDefault() })

refreshStatus()
