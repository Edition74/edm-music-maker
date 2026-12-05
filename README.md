# EDM Music Maker (proof of concept)

A learning studio that takes beginners from their first beat to a finished track.

**Try it:** https://edition74.github.io/edm-music-maker/

Open the link on your phone or computer. Allow the microphone when you first press Record in the Voice sampler. To use it like an app, choose "Add to Home Screen" on iPhone (in Safari's Share menu) or "Install app" on Android and desktop Chrome.

## How this repository is laid out

- `src/app.html` is the whole app in one file: vanilla JavaScript and Web Audio, with no libraries.
- `docs/` is the hosted site that GitHub Pages serves. It is built from `src/app.html`.
- `tools/build.py` builds `docs/`. Run `python3 tools/build.py` after changing `src/app.html`. It needs Pillow for the icons.
- Pushing a change to `docs/` on `main` publishes it: the "Publish site" workflow copies `docs/` to the `gh-pages` branch, which GitHub Pages serves.
- `tests/full-track.test.js` checks the full-track features: multi-bar patterns, the song arranger (sections, layers, effects), the audio lane, in-time loop recording, live note recording, undo, and WAV/MIDI export. To run it: `cd tests && node full-track.test.js`.
- `tests/studio.test.js` checks the version 12 studio features: the track-first Sound browser (tags, search, Similar, Prev/Next swap), the Keyboard (computer keys, chords, scale lock, MIDI, Record and Capture), the Sound designer (Sampler, Surprise me, My sounds, Save as sample), samples on drum pads and lesson 3. To run it: `cd tests && node studio.test.js`.
- `tests/vocal-tempo.test.js` checks that vocals keep their recorded speed, pitch and length at any BPM. To run it: `cd tests && node vocal-tempo.test.js`. It needs Playwright and Chromium.
