// Gives the game page a small, safe bridge to the desktop app. GPL-3.0-or-later.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('w2600Desktop', {
  info: ipcRenderer.sendSync('w2600:info'), // { platform, steam: { launched, canAdd } }
  addToSteam: () => ipcRenderer.invoke('w2600:add-to-steam'),
  toggleFullscreen: () => ipcRenderer.invoke('w2600:fullscreen'),
  quit: () => ipcRenderer.invoke('w2600:quit'),
});
