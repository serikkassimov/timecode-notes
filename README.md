# Timecode Notes — IINA Plugin

Pause the video, save the timecode with a comment, and jump back to any note later.

## Features

- **N** — add a note at the current position (pauses automatically)
- **Shift+N** — open the Notes sidebar
- Click any note → seek to that timecode
- Double-click a note → edit text inline
- Notes are saved per-file to `~/Library/Application Support/com.colliderli.iina/data/io.github.timecode-notes/notes.json`
- Works in both light and dark macOS appearance

## Requirements

- IINA 1.4.0 or later  
- macOS 11 or later (recommended)

## Installation (development)

```bash
# 1. Clone or download this folder
# 2. Link it into the IINA plugins directory
ln -s "$(pwd)/timecode-notes.iinaplugin" \
  ~/Library/Application\ Support/com.colliderli.iina/plugins/timecode-notes.iinaplugin-dev

# 3. Launch IINA, open Preferences → Plugins and enable "Timecode Notes"
```

## Distribution

```bash
# Pack for sharing
/Applications/IINA.app/Contents/MacOS/iina-plugin pack timecode-notes.iinaplugin
# → produces timecode-notes.iinaplgz
```

Double-click the `.iinaplgz` file in Finder to install.

## File structure

```
timecode-notes.iinaplugin/
├── Info.json          # Plugin manifest
├── main.js            # Plugin entry point (IINA API)
├── ui/
│   └── sidebar.html   # Sidebar web view (HTML/CSS/JS)
└── README.md
```

## How it works

```
main.js  ←──── iina.*  API  ──────→  IINA player core
   │
   │   postMessage / onMessage
   ▼
ui/sidebar.html  (WebView)
```

`main.js` listens to IINA events, reads/writes `notes.json`, and communicates
with the sidebar HTML via the `postMessage` / `onMessage` bridge.  
The sidebar handles all the UI (compose, list, edit, jump).
