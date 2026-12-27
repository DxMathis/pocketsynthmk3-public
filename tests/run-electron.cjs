'use strict';
const { app } = require('electron');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { openInstrument } = require('../app/window.cjs');
function option(name, fallback) {
  const arg = process.argv.find(item => item.startsWith('--' + name + '='));
  return arg ? path.resolve(arg.slice(name.length + 3)) : fallback;
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketsynth-test-'));
app.setPath('userData', temp);
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const out = option('out', path.join(__dirname, 'results'));
  fs.mkdirSync(out, { recursive: true });
  try {
    const page = option('page', path.join(__dirname, '../app/index.html'));
    const win = await openInstrument(page, false);
    if (process.env.PS_TEST_SIZE) {
      const [width, height] = process.env.PS_TEST_SIZE.split('x').map(Number);
      win.setContentSize(width, height);
    }
    const file = option('case');
    let result;
    if (file.endsWith('.host.cjs')) result = await require(file)(win, out);
    else {
      const script = fs.readFileSync(file, 'utf8');
      result = await win.webContents.executeJavaScript('(async () => {\n' + script + '\n})()',true);
    }
    for (const [file, data] of Object.entries(result?.files || {}))
      fs.writeFileSync(path.join(out, path.basename(file)), Buffer.from(data, 'base64'));
    if (result?.files) delete result.files;
    if (process.env.PS_SCREENSHOT) fs.writeFileSync(process.env.PS_SCREENSHOT, (await win.webContents.capturePage()).toPNG());
    const json = JSON.stringify(result ?? {}, null, 2);
    fs.writeFileSync(path.join(out, path.basename(option('case')) + '.json'), json);
    process.stdout.write(json + '\n');
    app.exit(0);
  } catch (error) {
    fs.writeFileSync(path.join(out, 'error-' + path.basename(option('case') || 'case') + '.txt'), String(error.stack || error));
    process.stderr.write(String(error.stack || error) + '\n'); app.exit(1);
  }
});
