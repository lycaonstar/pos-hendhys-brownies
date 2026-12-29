const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('posDesktop', {
  isDesktopApp: true,
  quit: () => ipcRenderer.invoke('pos:quit'),
  getVersion: () => ipcRenderer.invoke('pos:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('pos:check-for-updates'),
  installUpdate: () => ipcRenderer.invoke('pos:install-update'),
  onUpdateStatus: (callback) => {
    const handler = (_event, payload) => {
      callback(payload);
    };
    ipcRenderer.on('pos:update-status', handler);
    return () => {
      ipcRenderer.removeListener('pos:update-status', handler);
    };
  },
});
