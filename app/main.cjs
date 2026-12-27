'use strict';
const { app } = require('electron');
const path = require('node:path');
const { openInstrument } = require('./window.cjs');

app.setName('PocketSynth MK3');
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.on('window-all-closed', () => app.quit());
app.whenReady().then(() => openInstrument(path.join(__dirname, 'index.html'), true));
