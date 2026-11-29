// Bridge for the game page: lets it start the co-op relay in the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('knuckle', {
  desktop: true,
  host: () => ipcRenderer.invoke('kc-host'),
  quit: () => ipcRenderer.invoke('kc-quit'),
  version: () => ipcRenderer.invoke('kc-version'),
  checkUpdate: () => ipcRenderer.invoke('kc-update-check'),
  installUpdate: () => ipcRenderer.invoke('kc-update-install'),
  onUpdateProgress: (cb) => ipcRenderer.on('kc-update-progress', (e, p) => cb(p)),
});
