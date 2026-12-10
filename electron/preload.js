// Ponte segura: a página pode pedir o som do próprio Windows (sem tocar arquivo nenhum).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rmc', { beep: () => ipcRenderer.send('rmc-beep') });
