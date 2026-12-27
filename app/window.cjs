'use strict';
const { app, BrowserWindow, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function openInstrument(page, visible) {
  const allowedURL = pathToFileURL(path.resolve(page)).href;
  const win = new BrowserWindow({
    width: 1376, height: 850, minWidth: 840, minHeight: 610,
    title: 'PocketSynth MK3', backgroundColor: '#101316', show: false,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
  });
  const allowed = new Set(['midi', 'media', 'audioCapture', 'speaker-selection']);
  function trusted(contents, permission) {
    return contents === win.webContents && contents.getURL() === allowedURL && allowed.has(permission);
  }
  const ses = session.defaultSession;
  ses.on('will-download', (event,item,contents) => {
    if(contents!==win.webContents)return;
    item.setSaveDialogOptions({title:'PocketSynth · Datei speichern',defaultPath:path.join(app.getPath('documents'),path.basename(item.getFilename()))});
  });
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    callback(trusted(wc, permission) && !(details.mediaTypes || []).includes('video'));
  });
  ses.setPermissionCheckHandler((wc, permission) => trusted(wc, permission));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => { if (url !== allowedURL) event.preventDefault(); });
  win.setMenu(null);
  if (visible) win.once('ready-to-show', () => win.show());
  await win.loadFile(page);
  return win;
}
module.exports = { openInstrument };
