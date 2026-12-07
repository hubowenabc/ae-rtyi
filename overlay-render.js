const panel = window.panel

function bindKey(btn) {
  const name = btn.dataset.key
  const press = (e) => {
    e.preventDefault()
    btn.classList.add('pressed')
    panel.key(name, 'down')
  }
  const release = (e) => {
    e.preventDefault()
    btn.classList.remove('pressed')
    panel.key(name, 'up')
  }
  btn.addEventListener('pointerdown', press)
  btn.addEventListener('pointerup', release)
  btn.addEventListener('pointercancel', release)
  btn.addEventListener('pointerleave', release)
}

function bindMouse(btn) {
  const button = btn.dataset.mouse
  const press = (e) => {
    e.preventDefault()
    btn.classList.add('pressed')
    panel.mouse(button, 'down')
  }
  const release = (e) => {
    e.preventDefault()
    btn.classList.remove('pressed')
    panel.mouse(button, 'up')
  }
  btn.addEventListener('pointerdown', press)
  btn.addEventListener('pointerup', release)
  btn.addEventListener('pointercancel', release)
  btn.addEventListener('pointerleave', release)
}

document.querySelectorAll('[data-key]').forEach(bindKey)
document.querySelectorAll('[data-mouse]').forEach(bindMouse)

document.getElementById('btnHide').addEventListener('click', () => panel.hide())
