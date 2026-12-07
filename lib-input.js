// 键鼠注入模块：通过 Windows user32 把按键/鼠标事件送进当前前台程序。
// 使用 koffi（FFI，带预编译二进制），加载失败时降级为 enabled=false，不影响启动器其它功能。

let user32 = null
let keybd_event = null
let mouse_event = null
let enabled = false

const KEYUP = 0x0002

const MOUSE = {
  move: 0x0001,
  leftDown: 0x0002,
  leftUp: 0x0004,
  rightDown: 0x0008,
  rightUp: 0x0010
}

// 按键名 -> Windows 虚拟键码（VK）
const VK = {
  w: 0x57, a: 0x41, s: 0x53, d: 0x44,
  space: 0x20, shift: 0x10, ctrl: 0x11, e: 0x45, q: 0x51,
  tab: 0x09,
  '1': 0x31, '2': 0x32, '3': 0x33, '4': 0x34, '5': 0x35,
  '6': 0x36, '7': 0x37, '8': 0x38, '9': 0x39
}

try {
  const koffi = require('koffi')
  user32 = koffi.load('user32.dll')
  keybd_event = user32.func('void keybd_event(uint8 bVk, uint8 bScan, uint32 dwFlags, uintptr dwExtraInfo)')
  mouse_event = user32.func('void mouse_event(uint32 dwFlags, long dx, long dy, uint32 dwData, uintptr dwExtraInfo)')
  enabled = true
} catch (e) {
  enabled = false
  console.error('[input] koffi 加载失败，键鼠注入不可用：', e && e.message)
}

function keyDown(name) {
  if (!enabled) return false
  const vk = VK[name]
  if (vk == null) return false
  keybd_event(vk, 0, 0, 0)
  return true
}

function keyUp(name) {
  if (!enabled) return false
  const vk = VK[name]
  if (vk == null) return false
  keybd_event(vk, 0, KEYUP, 0)
  return true
}

function mouseDown(button) {
  if (!enabled) return false
  const flag = button === 'right' ? MOUSE.rightDown : MOUSE.leftDown
  mouse_event(flag, 0, 0, 0, 0)
  return true
}

function mouseUp(button) {
  if (!enabled) return false
  const flag = button === 'right' ? MOUSE.rightUp : MOUSE.leftUp
  mouse_event(flag, 0, 0, 0, 0)
  return true
}

function mouseMove(dx, dy) {
  if (!enabled) return false
  mouse_event(MOUSE.move, Math.round(dx), Math.round(dy), 0, 0)
  return true
}

module.exports = {
  enabled,
  keyDown,
  keyUp,
  mouseDown,
  mouseUp,
  mouseMove,
  keyNames: Object.keys(VK)
}
