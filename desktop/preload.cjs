const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('xperienceWorkspace', {
  list: collection => ipcRenderer.invoke('workspace:list', collection),
  upsert: (collection, id, patch) => ipcRenderer.invoke('workspace:upsert', collection, id, patch),
  remove: (collection, id) => ipcRenderer.invoke('workspace:remove', collection, id),
  removeWhere: (collection, field, value) => ipcRenderer.invoke('workspace:removeWhere', collection, field, value),
  clear: collection => ipcRenderer.invoke('workspace:clear', collection),
  clearAll: () => ipcRenderer.invoke('workspace:clearAll'),
  deleteTradingPlan: id => ipcRenderer.invoke('workspace:deleteTradingPlan', id),
  saveMedia: (path, mime, bytes) => ipcRenderer.invoke('workspace:saveMedia', path, mime, bytes),
  importArchive: () => ipcRenderer.invoke('workspace:importArchive'),
  exportArchive: () => ipcRenderer.invoke('workspace:exportArchive'),
})
