'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('app', {
  call: (name, ...args) => ipcRenderer.invoke('call', name, ...args),
  on: (channel, fn) => { if (['view', 'overlay', 'item', 'toast', 'go', 'price', 'stash'].includes(channel)) ipcRenderer.on(channel, (_, d) => fn(d)); },
  drag: phase => ipcRenderer.send('drag', phase),
  size: (h, zones, nr) => ipcRenderer.send('size', h, zones, nr),
});
