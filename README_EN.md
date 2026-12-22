# Xiaofeng Music

[中文](README.md) | [English](README_EN.md)

A **fully transparent, borderless desktop floating music player** built with Electron. Features multi-source online search, playlist import, lyrics (with translation), background slideshow, and song download.

> Similar to a "floating desktop lyrics" widget, but far more complete — use it as a full player, or dock it as a small lyrics/slideshow window.

## 🎬 Demo

<video src="https://github.com/fengweimian/transparent-floating-music-player/raw/master/docs/demo.mp4" width="100%" controls muted loop style="max-width:760px; border-radius:10px;"></video>

> If the video does not play above, [download it directly](docs/demo.mp4).

---

## ✨ Features

### 🎵 Playback Core
- **Multi-source search**: NetEase Cloud / QQ Music / Kugou / Bodian / 歌曲宝 (Gequbao)
- **Search suggestions + hot topics**: when the Bodian source is selected, the search box shows live suggestions (↑↓ to pick, Enter to apply, Esc to dismiss); an empty input shows Bodian hot topics (v3.13.0)
- **Playlist import**: NetEase & QQ Music links (incl. QQ short-link auto-expansion)
- **Custom playlists**: create / delete / add / remove / rename songs
- **Play queue**: sequential / shuffle / single-loop, removable & "play next" (insert ahead) items
- **Local music**: folder scanning (mp3 / wav / flac / ogg, etc.)
- **Stereo sound effects**: one button on the control bar toggles **8D Surround** (audio sweeps back and forth between the left and right channels) and **Channel Alternation** (only one side plays at a time; interval selectable 1 / 2 / 4 s). Off by default, state remembered; lossless — standard Web Audio routing, no re-encoding

### 🎤 Lyrics
- LRC parsing with progress highlight
- **Karaoke-style word-by-word lyrics**: auto-fetched for QQ Music / NetEase songs, a light band sweeps continuously left-to-right (no login needed)
- **Lyrics translation** (official NetEase translation, toggleable in settings)
- Customizable **font size / system font / played-char color**

### 🖥 Desktop Lyrics
- **Separate always-on-top floating window**: draggable, lockable, closable
- **Control bar** (appears on hover at top): open main UI / prev / play-pause / next / lock / settings
- **Full settings**: single/double line, alignment, font size, played/unplayed char colors, opacity, stroke, bold, over-taskbar
- **Karaoke-style word-by-word lyrics** (same as main window, smooth & continuous)

### 🔑 NetEase Login (optional)
- Login entry at top-right (**in-app embedded QR**: a hidden background window reads the official login page QR, no need to minimize the app)
- **My playlists**: created & collected playlists (incl. "My Favorite" ❤), click to play
- **Daily recommendation**: 30 daily songs + recommended playlists
- **Listening history**: this-week / all-time toggle
- **Scrobble**: songs played in this player (≥60s) are reported to NetEase, counted in "recently played" & daily recommendations

### 🎧 QQ Music Login (optional)
- Separate login entry at top-right (**in-app embedded QR scan**, official QQ ptlogin2 channel, secure)
- **My playlists**: created & collected playlists merged (favorite ❤ on top), click to play
- **Daily recommendation**: new songs + hot recommended playlists
- **Paid tracks**: after logging in with a VIP account, **VIP tracks play directly** (since v3.10.6 the URL resolver carries your login session; without login, paid tracks cannot be resolved)
- Login state also shown in **Settings page** (view status / logout)
- ⚠️ QQ Music login lasts ~1–3 days (QQ official limit); re-login when expired

### 🎧 Kugou Login (optional)
- Separate login entry at top-right (**in-app embedded QR scan**, no risk-control, secure; supported in both classic & new templates)
- **My playlists**: all my playlists (songs embedded, click to play)
- **Daily recommendation**: recommended songs, click to play
- **Kugou playback**: free songs play fully; paid/VIP songs get only a 60s preview anonymously (official limit)
- Login state also shown in **Settings page** (view status / logout)

### 🎵 Bodian Music Login (optional)
- Login entry at top-right / account card in Settings (**in-app embedded QR**, via Bodian official APIs)
- **My playlists**: favorite "Liked Songs" + created + collected playlists (classic & new templates), click to play
- **Full VIP playback**: paid/VIP tracks resolve to full audio once logged in (30s preview otherwise)
- **Default streaming quality ogg 192k** (same as the official PC client, smaller than 320k mp3)
- Login state also shown in **Settings page** (view status / logout)

### 🎬 Lyrics MV Stage (Template 5)
- **An MV made from lyrics**: no official MV needed — **every song gets a stage**, because the lyrics themselves are the visuals
- **Fullscreen immersive lyrics**: an oversized centered current line with per-character lighting; neighbouring lines fade and blur in depth as the song moves on
- **Lumiere effects**: a glow that tracks the scan front, a vertical light beam, and drifting floating particles (drawn with Canvas 2D, toggleable in Settings)
- **Cover ambience background**: the whole screen takes the current track's cover, heavily blurred, with a smooth transition on song change
- **Never-blank fallback chain**: per-character data → character lighting; line-only lyrics → uniform scan; no lyrics → cover + track info
- **Zero extra overhead**: pure native CSS + Canvas 2D (no WebGL, no Web Audio graph) — the dual-channel audio effects stay untouched
- 💡 Works best with the **Bodian Music** source (measured per-character coverage 8/9, far above NetEase's 2/8)

### 🎨 Visual & Background
- **Transparent borderless floating window**, draggable anywhere on the desktop
- **Four UI templates**: Classic / New Minimal Fullscreen / Lyrics Theater / Lyrics MV Stage (switch in Settings, playback resumes automatically)
- **Background slideshow**: images / videos, adjustable interval, preloading & cross-fade
- Blurred album-art background

### ⬇ Download
- One-click download of **MP3 + lyrics + cover** to a custom folder
- Quality selectable (128 / 192 / 320 kbps)
- **Toast notification** on completion — click to reveal the file in Explorer

### 🖥 System Integration
- System tray (background dwell, **double-click tray icon shows main window**)
- Volume & playback state persistence (restored after restart); **auto-resume when switching templates** (keeps playing seamlessly, progress preserved)
- Launch on startup (optional)
- **Automatic logout on session expiry** (v3.12.0): all four platforms (NetEase / QQ / Kugou / Bodian) are periodically re-validated; on expiry local credentials are cleared and you are prompted to sign in again — no manual logout needed
- **Global media keys**: keyboard play/pause, previous, next (or Bluetooth headset buttons) control playback
- **Diagnostic log**: Settings → System → Open log folder; `userData/logs/main.log` rotates automatically
- **Settings panel with section navigation** (Appearance / Lyrics / Desktop Lyrics / Slideshow / Quote / General / About — click to scroll + auto-highlight)

---

## 📦 Installation

Download the latest installer from [Releases](https://github.com/fengweimian/transparent-floating-music-player/releases):

- [TransparentMusicPlayer-Setup-3.13.0.exe](https://github.com/fengweimian/transparent-floating-music-player/releases/download/v3.13.0/TransparentMusicPlayer-Setup-3.13.0.exe) — NSIS installer (recommended)

> **Windows x64 only.** Custom install directory supported.

---

## 🚀 Quick Start

1. Open the player (transparent floating window, draggable with mouse)
2. Search songs, or paste a playlist link to import
3. Click a song to play; open **Settings** to configure:
   - **Music folder** — local music directory
   - **Image/Video folder** — slideshow assets
   - **Download folder** — song save location
4. Lyrics show by default; enable "Show translation" in settings

> See [docs/使用手册.md](docs/使用手册.md) for details (Chinese).

---

## 🔧 Development & Build

```bash
# Install dependencies
npm install

# Run in development
npm start

# Build Windows installer
npm run build
```

> ⚠️ Note: On some machines electron-builder may hang at the packaging stage on first run (likely antivirus / I/O jitter). Stop it and retry.

---

## 🛠 Tech Stack

| Component | Description |
|---|---|
| [Electron](https://www.electronjs.org/) | 33.x desktop shell |
| Vanilla JavaScript | No front-end framework, pure DOM |
| [@meting/core](https://github.com/metowolf/MetingJS) | NetEase / QQ Music API wrapper |
| [font-list](https://www.npmjs.com/package/font-list) | System font enumeration (lyrics font picker) |
| [electron-builder](https://www.electronjs.org/docs/latest/tutorial/electron-builder) | Windows packaging |

---

## 📁 Project Structure

```
├── main.js            # Main process (window/tray/music API/download)
├── preload.js         # Preload (IPC bridge)
├── renderer/          # Renderer (UI/lyrics/slideshow/player logic)
├── resources/         # App icons
├── scripts/           # Icon generation scripts
├── docs/              # User manual
└── build/             # Packaging assets (icon.ico)
```

---

## ⚠️ Disclaimer

- This project is for **learning and personal use only**. Music copyrights belong to the respective platforms. Do not use for commercial purposes.
- Online sources come from public APIs; if they break, update dependencies or wait for fixes.
- `main.js` sets `webSecurity: false` (needed for cross-origin audio playback). Do not load untrusted remote pages in it.

---

## 📄 License

[MIT](LICENSE)
