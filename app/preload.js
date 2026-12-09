const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('createez', {
  loadDefaultProject: () => ipcRenderer.invoke('project:loadDefault'),
  openProject: () => ipcRenderer.invoke('project:open'),
  listImages: (sub) => ipcRenderer.invoke('images:list', sub),
  addImages: (sub, files) => ipcRenderer.invoke('images:add', sub, files.map(f => webUtils.getPathForFile(f))),
  readImages: (paths) => ipcRenderer.invoke('images:read', paths),
  openFolder: (sub) => ipcRenderer.invoke('folder:open', sub),
  copy: (text) => ipcRenderer.invoke('clipboard:write', text),
  onOutputsChanged: (cb) => ipcRenderer.on('outputs-changed', cb),
});
