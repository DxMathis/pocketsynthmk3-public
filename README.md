# PocketSynth MK3

PocketSynth turns a MIDI controller or your computer keyboard into a chord instrument and loop studio. Audio is synthesized locally with Web Audio. It is a desktop program, so it needs a computer with audio output. The interface is in German.

## Run on Windows

Use Node.js 24 and npm. From this folder, install Electron 44.4.3 locally and launch the app.

```powershell
npm install --no-save --no-package-lock electron@44.4.3
.\node_modules\.bin\electron.cmd .\app
```

If you already have Electron 44.4.3 unpacked, you can invoke its executable with the app directory. No transpilation is required. Electron and Chromium are separate dependencies and are not shipped here. Check their licenses when distributing a runtime.

## Try it

1. Open **Spielfeld** and press **Audio starten**. Select **Klanglabor** to change the sound.
2. In **Spielweise**, choose C major, return to **Spielfeld** and hold Pad 1. In chord mode the center position plays C, E and G. Move the stick right for Cmaj7.
3. **Loopstudio** holds six recording tracks and exports stereo WAV files at 48 kHz. Set the tempo and bar count before recording. Imported samples and device profiles can be included in exported projects. Review them before sharing.

With the matching controller map, Pad 1 sends MIDI note 36 on channel 10. The horizontal stick sends pitch bend on channel 1. Check your own mappings under **MIDI & Audio**. Hardware is optional. No driver, firmware or factory profile is included. This is an independent project.

## Tests

```powershell
node --test .\tests\harmony-midi.cjs
$electron = ".\node_modules\.bin\electron.cmd"
& $electron .\tests\run-electron.cjs "--page=$pwd\tests\dsp.html" "--case=$pwd\tests\dsp-case.js" "--out=$pwd\test-output"
& $electron .\tests\run-electron.cjs "--page=$pwd\tests\studio.html" "--case=$pwd\tests\studio-record.js" "--out=$pwd\test-output"
```

The audio tests create local files in the chosen output folder. Run trusted tests only. MIDI byte tests do not certify a connected device or real-world audio latency.

## Rights

The original PocketSynth source code in this repository is released under the [MIT License](LICENSE). Separately installed dependencies remain under their own respective licenses. The project's CC0 1.0 dedication applies only to its own generated audio and original example composition, not imported material or third-party assets. No recordings, third-party sound banks or packaged executables are included.
