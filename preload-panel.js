const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('panel', {
  key: (name, state) => ipcRenderer.send('panel:key', { name, state }),
  mouse: (button, state) => ipcRenderer.send('panel:mouse', { button, state }),
  move: (dx, dy) => ipcRenderer.send('panel:move', { dx, dy }),
  hide: () => ipcRenderer.send('panel:hide')
})
