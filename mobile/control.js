// AE RTYI 触屏版控制层
// 预留桥接接口：将来套 WebView / Capacitor 壳时，覆写下面三个方法把输入送进运行时。
window.MobileBridge = {
  onKey: function (name, state) {},
  onMouse: function (button, state) {},
  onLook: function (dx, dy) {}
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

// ===== 左下移动摇杆 =====
var stick = document.getElementById('stick')
var nub = document.getElementById('stickNub')
var R = 56       // 摇杆最大位移半径
var DEAD = 12    // 死区，避免轻微抖动误触
var stickState = { id: null, cx: 0, cy: 0 }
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
  if (dist > R) {
    dx = dx / dist * R
    dy = dy / dist * R
  }
  nub.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))'
  var keys = []
  if (Math.abs(dx) > DEAD) keys.push(dx > 0 ? 'd' : 'a')
  if (Math.abs(dy) > DEAD) keys.push(dy > 0 ? 's' : 'w')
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
