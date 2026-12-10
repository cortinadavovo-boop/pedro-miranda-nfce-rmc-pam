// NFC-e RMC - janelas NATIVAS do Windows (Electron). O servidor do sistema roda como processo filho
// (Node 22 incluído em runtime/), e cada tela abre numa janela real, com barra de título do Windows.
const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path'), http = require('http'), { spawn } = require('child_process');

const APP = app.isPackaged ? path.join(process.resourcesPath, 'app') : path.join(__dirname, 'app');
const NODE = app.isPackaged ? path.join(process.resourcesPath, 'runtime', 'node.exe') : 'node';
const ICO = path.join(APP, 'icone.ico');
const PRELOAD = path.join(__dirname, 'preload.js');
ipcMain.on('rmc-beep', () => shell.beep()); // som padrão do Windows
const BASE = 'http://localhost:3000';
let srv = null;
const abertas = new Map();

function servidorNoAr() {
  return new Promise(res => {
    http.get('http://127.0.0.1:3000/api/produtos', r => { r.resume(); res(true); }).on('error', () => res(false));
  });
}

async function iniciarServidor() {
  if (await servidorNoAr()) return; // já está rodando (outro .exe do RMC)
  const dados = path.join(app.getPath('appData'), 'NFC-e RMC', 'data');
  srv = spawn(NODE, ['server.js'], {
    cwd: APP, windowsHide: true, stdio: 'ignore',
    env: { ...process.env, RMC_DATA: dados, PORT: '3000', HTTPS_PORT: '3443' }
  });
  srv.on('exit', () => { srv = null; });
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 500));
    if (await servidorNoAr()) return;
  }
  throw new Error('o servidor do sistema não iniciou');
}

// Janela nativa (barra de título, minimizar, maximizar e fechar do Windows). Não repete a mesma tela.
function janelaNativa(url, titulo) {
  const antiga = abertas.get(url);
  if (antiga && !antiga.isDestroyed()) { if (antiga.isMinimized()) antiga.restore(); antiga.focus(); return antiga; }
  const w = new BrowserWindow({
    width: 1100, height: 720, minWidth: 820, minHeight: 540, show: false,
    title: titulo, icon: ICO, autoHideMenuBar: true, backgroundColor: '#ffffff',
    webPreferences: { contextIsolation: true, preload: PRELOAD }
  });
  w.setMenu(null);
  w.webContents.on('page-title-updated', e => e.preventDefault());
  w.setTitle(titulo);
  w.loadURL(url);
  w.once('ready-to-show', () => w.show());
  abertas.set(url, w);
  w.on('closed', () => abertas.delete(url));
  return w;
}

app.whenReady().then(async () => {
  try { await iniciarServidor(); }
  catch (e) { dialog.showErrorBox('NFC-e RMC', 'Não foi possível iniciar o sistema: ' + e.message); app.quit(); return; }

  // Links abertos pelo sistema (window.open) também viram janelas nativas
  app.on('browser-window-created', (_e, w) => {
    w.webContents.setWindowOpenHandler(() => ({
      action: 'allow',
      overrideBrowserWindowOptions: { width: 1100, height: 720, minWidth: 820, minHeight: 540, icon: ICO, autoHideMenuBar: true, backgroundColor: '#ffffff', webPreferences: { contextIsolation: true, preload: PRELOAD } }
    }));
  });

  janelaNativa(BASE + '/', 'NFC-e RMC');
});

app.on('window-all-closed', () => { if (srv) srv.kill(); app.quit(); });
app.on('before-quit', () => { if (srv) srv.kill(); });
