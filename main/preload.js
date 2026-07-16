const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  toggleChat: () => ipcRenderer.send('toggle-panel'),
  onSlideIn: (cb) => ipcRenderer.on('slide-in', cb),
  onSlideOut: (cb) => ipcRenderer.on('slide-out', cb),
  sendMessage: (text) => ipcRenderer.invoke('send-message', text),
  toggleMemory: () => ipcRenderer.invoke('toggle-memory'),
  getMemoryState: () => ipcRenderer.invoke('get-memory-state'),
  startStatsPoll: () => ipcRenderer.send('start-stats-poll'),
  stopStatsPoll: () => ipcRenderer.send('stop-stats-poll'),
  onStatsUpdate: (cb) => ipcRenderer.on('stats-update', (event, data) => cb(data)),
  onStatsError: (cb) => ipcRenderer.on('stats-error', (event, msg) => cb(msg)),
  getNotes: () => ipcRenderer.invoke('get-notes'),
  saveNote: (note) => ipcRenderer.invoke('save-note', note),
  deleteNote: (id) => ipcRenderer.invoke('delete-note', id),
  getClips: () => ipcRenderer.invoke('get-clips'),
  saveClip: (clip) => ipcRenderer.invoke('save-clip', clip),
  deleteClip: (id) => ipcRenderer.invoke('delete-clip', id),
  copyClipToClipboard: (id) => ipcRenderer.invoke('copy-clip-to-clipboard', id),
  launcherGetPinnedApps: () => ipcRenderer.invoke('launcher-get-pinned-apps'),
  launcherGetRecent: () => ipcRenderer.invoke('launcher-get-recent'),
  launcherPlan: (text) => ipcRenderer.invoke('launcher-plan', text),
  launcherRun: (payload) => ipcRenderer.invoke('launcher-run', payload)
});
