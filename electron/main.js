// Desktop wrapper (macOS, Windows, Linux). GPL-3.0-or-later.
//
// Command line:
//   --add-to-steam   add the game to the Steam library (with artwork), print the result and quit
//   --fullscreen     start fullscreen (automatic when Steam starts it on a Steam Deck or in Big Picture)
//   --windowed       start in a window
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const path = require('node:path');
const steam = require('./steam.js');

const RES = app.isPackaged ? path.join(process.resourcesPath, 'steam') : path.join(__dirname, '..', 'assets', 'steam');
const art = {
  capsule: path.join(RES, 'capsule.png'),
  wide: path.join(RES, 'wide.png'),
  hero: path.join(RES, 'hero.png'),
  logo: path.join(RES, 'logo.png'),
  icon: path.join(RES, 'icon.png'),
};

function addToSteam() {
  if (!app.isPackaged) return { status: 'error', message: 'Add to Steam works in the installed game, not in a development build.' };
  return steam.addToSteam({ exe: steam.gameExecutable(), art });
}

// CLI mode: no window.
if (process.argv.includes('--add-to-steam')) {
  const r = addToSteam();
  process.stdout.write(r.message + '\n');
  app.exit(r.status === 'added' || r.status === 'updated' || r.status === 'already' ? 0 : 1);
}

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 360,
    backgroundColor: '#1a1b26',
    title: '2600 Ways to Feel Nostalgic',
    icon: path.join(__dirname, '..', 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    fullscreen: steam.wantsFullscreen(),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  // F11 toggles fullscreen on every platform.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}

ipcMain.on('w2600:info', (e) => {
  e.returnValue = { platform: process.platform, steam: { launched: steam.launchedBySteam(), canAdd: app.isPackaged } };
});
ipcMain.handle('w2600:add-to-steam', () => addToSteam());
ipcMain.handle('w2600:quit', () => app.quit());
ipcMain.handle('w2600:fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });

Menu.setApplicationMenu(null);
app.whenReady().then(() => {
  if (process.argv.includes('--add-to-steam')) return;
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
