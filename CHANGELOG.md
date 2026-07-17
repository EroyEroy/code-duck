# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] — 2026-07-17

First public release. Windows 10/11, 64-bit. The installer is unsigned — see the
[README](README.md#install) for what SmartScreen will say about that.

### Added

- **The duck.** Sits above the Windows taskbar and reacts to how you type: taps
  one wing per keystroke, sparks up after 5 seconds of sustained fast typing,
  gets confused at a run of backspaces, and falls asleep after 90 seconds idle.
- **Reacts to typing in any application**, not just its own window, via a global
  keyboard hook.
- **Eyes that follow the cursor**, and blinking.
- **Docked dragging.** Drag the duck along the taskbar; it slides sideways and
  will not float off. The spot is remembered between runs.
- **Tray menu** to hide the duck, reset its position, or quit.

### Privacy

The design constraints, listed here because they are the point rather than an
implementation detail — see [SECURITY.md](SECURITY.md):

- The raw keycode never leaves `src/main/input/classifier.ts`; it is reduced to
  one of five coarse categories, and every one of the 65536 possible keycodes is
  swept by a test to prove it.
- Nothing about your typing is stored, in memory or on disk. The duck's position
  is the only persisted state.
- The pointer hook sends a direction, never a cursor position.
- No network calls of any kind. No telemetry, no update check, no analytics.

[1.0.0]: https://github.com/EroyEroy/code-duck/releases/tag/v1.0.0
