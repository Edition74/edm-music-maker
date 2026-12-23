# Beatologist (proof of concept)

A step sequencer studio that takes you from your first beat to a finished track. The sequencer is the home screen, with every track on one grid. Step-by-step lessons are there when you want them: press **Tutor**.

**Try it:** https://edition74.github.io/edm-music-maker/

Open the link on your phone or computer. Allow the microphone when you first press Record in the Voice sampler. To use it like an app, choose "Add to Home Screen" on iPhone (in Safari's Share menu) or "Install app" on Android and desktop Chrome.

## Design

The interface is neutral and colour always means a sound: each track family has one hue, used on its steps, knobs, fader and sounds. Selected controls are plain black or white. The mark is built from sequencer steps.

Themes are sets of CSS variables near the end of the style block in `src/app.html`. **Dark** is the default and **Light** shares its look. **70s** and **80s** are the earlier retro skins, under More > Theme.

## How this repository is laid out

- `src/app.html` is the whole app in one file: vanilla JavaScript and Web Audio, with no libraries.
- `docs/` is the hosted site that GitHub Pages serves. It is built from `src/app.html`.
- `tools/build.py` builds `docs/`. Run `python3 tools/build.py` after changing `src/app.html`. It needs Pillow for the icons.
- Pushing a change to `docs/` on `main` publishes it: the "Publish site" workflow copies `docs/` to the `gh-pages` branch, which GitHub Pages serves.
- `tests/full-track.test.js` checks the full-track features: multi-bar patterns, the song arranger (sections, layers, effects), the audio lane, in-time loop recording, live note recording, undo, and WAV/MIDI export. To run it: `cd tests && node full-track.test.js`.
- `tests/studio.test.js` checks the version 12 studio features: the track-first Sound browser (tags, search, Similar, Prev/Next swap), the Keyboard (computer keys, chords, scale lock, MIDI, Record and Capture), the Sound designer (Sampler, Surprise me, My sounds, Save as sample), samples on drum pads and lesson 3. To run it: `cd tests && node studio.test.js`.
- `tests/release.test.js` checks the version 14 features: loudness and true-peak meters against ITU-R BS.1770 reference tones, the limiter, masters for each target, stems, share links, cleaning of untrusted project files, keys, accents, the workspaces and the phone layout. To run it: `cd tests && node release.test.js` (add `a` for audio only, or `b` for the interface only).
- `tests/sequencer.test.js` checks the version 15 sequencer: the layout on desktop and phone, painting, velocity, repeat, chance, fills, mute and solo per row, shortcuts, exports, saved projects, and the tutor being off until asked for. To run it: `cd tests && node sequencer.test.js`.
- `tests/song-view.test.js` checks that the sequencer and the Song view agree (version 18): recordings, effects and switched-off parts of each section, following playback, undo, and (version 19) that a selected track stays selected. To run it: `cd tests && node song-view.test.js`.
- `tests/clear.test.js` checks the Clear menu (version 20): emptying one song section, or part of it, without changing the others, and undo. To run it: `cd tests && node clear.test.js`.
- `tests/design.test.js` checks the version 16 look: the four themes, text contrast in the modern themes, the side rail and bottom bar, and that nothing overflows from phone to wide desktop. To run it: `cd tests && node design.test.js`.
- `tests/timing.test.js` checks playback timing, linked bars and seamless loop export.
- `tests/microphone.test.js` checks recording. It serves `docs/` itself, so run the build first.
- `tests/vocal-tempo.test.js` checks that vocals keep their recorded speed, pitch and length at any BPM. To run it: `cd tests && node vocal-tempo.test.js`. It needs Playwright and Chromium.
