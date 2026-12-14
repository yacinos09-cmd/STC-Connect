const { contextBridge, ipcRenderer } = require('electron');

// API exposée uniquement à l'écran d'accueil local (splash.html)
if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('stc', {
    info: () => ipcRenderer.invoke('splash:info'),
    retry: () => ipcRenderer.invoke('splash:retry'),
    save: (url) => ipcRenderer.invoke('splash:save', url),
    openConfig: () => ipcRenderer.invoke('splash:openConfig'),
    quit: () => ipcRenderer.invoke('splash:quit'),
    onStatus: (cb) => ipcRenderer.on('splash:status', (_e, d) => cb(d)),
    onError: (cb) => ipcRenderer.on('splash:error', (_e, d) => cb(d))
  });
}
