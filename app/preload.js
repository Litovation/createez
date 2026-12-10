const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('createez', {
  loadDefaultProject: () => ipcRenderer.invoke('project:loadDefault'),
  openProject: () => ipcRenderer.invoke('project:open'),
  authStatus: () => ipcRenderer.invoke('auth:status'),
  listImages: (sub) => ipcRenderer.invoke('images:list', sub),
  addImages: (sub, files) => ipcRenderer.invoke('images:add', sub, files.map((f) => webUtils.getPathForFile(f))),
  deleteImage: (p) => ipcRenderer.invoke('images:delete', p),
  readImages: (paths) => ipcRenderer.invoke('images:read', paths),
  saveSketch: (data) => ipcRenderer.invoke('sketch:save', data),
  sketchLayers: (pngPath) => ipcRenderer.invoke('sketch:layers', pngPath),
  openFolder: (sub) => ipcRenderer.invoke('folder:open', sub),
  copy: (text) => ipcRenderer.invoke('clipboard:write', text),
  copyImage: (path) => ipcRenderer.invoke('clipboard:image', path),
  onOutputsChanged: (cb) => ipcRenderer.on('outputs-changed', (_e, p) => cb(p)),
  onAuthChanged: (cb) => ipcRenderer.on('auth-changed', (_e, loggedIn) => cb(loggedIn)),
});
