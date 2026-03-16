const { core, event, standaloneWindow, menu, input, file, utils, console: con } = iina;

// ── Storage — файл заметок лежит рядом с видео ────────────────────────────────
// /path/to/movie.mkv  →  /path/to/movie.note
// Запись через utils.exec потому что file.write/delete ограничены @tmp/@data

function notesPath(videoUrl) {
    let path = videoUrl;
    if (path.startsWith("file://")) {
        path = decodeURIComponent(path.slice(7));
    }
    return path.replace(/\.[^/.]+$/, "") + ".note";
}

function loadNotes(videoUrl) {
    try {
        const p = notesPath(videoUrl);
        if (!file.exists(p)) return [];
        const raw = file.read(p);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        con.log("[notes] load error: " + e);
        return [];
    }
}

async function saveNotes(videoUrl, notes) {
    try {
        const dest = notesPath(videoUrl);
        const tmp = "@tmp/notes_pending.json";
        const content = JSON.stringify(notes, null, 2);

        if (file.exists(tmp)) file.delete(tmp);
        file.write(tmp, content);

        const tmpReal = utils.resolvePath(tmp);
        const result = await utils.exec("/bin/mv", ["-f", tmpReal, dest]);
        if (result.status !== 0) {
            con.log("[notes] mv error: " + result.stderr);
            core.osd("⚠ " + result.stderr);
        }
    } catch (e) {
        con.log("[notes] save error: " + e);
        core.osd("⚠ " + e);
    }
}

// ── State ─────────────────────────────────────────────────────────────────────

let currentFile = null;
let windowReady = false;
let pendingCompose = null;

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(sec) {
    const s = Math.floor(sec), h = Math.floor(s / 3600),
        m = Math.floor((s % 3600) / 60), ss = s % 60;
    const p = n => String(n).padStart(2, "0");
    return h ? `${h}:${p(m)}:${p(ss)}` : `${p(m)}:${p(ss)}`;
}

function pushNotes() {
    if (!currentFile || !windowReady) return;
    standaloneWindow.postMessage("notes-updated", {
        notes: loadNotes(currentFile),
        fileName: currentFile.split("/").pop(),
    });
}

// ── Window ────────────────────────────────────────────────────────────────────

standaloneWindow.loadFile("ui/window.html");

function openWindow() {
    standaloneWindow.open();
}

function addNoteNow() {
    if (!currentFile) { core.osd("No file loaded."); return; }
    core.pause();
    standaloneWindow.open();
    const pos = core.status.position;
    if (windowReady) {
        standaloneWindow.postMessage("start-compose", { time: pos, timeLabel: fmt(pos) });
    } else {
        pendingCompose = { time: pos, timeLabel: fmt(pos) };
    }
}

// ── Menu & keys ───────────────────────────────────────────────────────────────

menu.addItem(menu.item("Add Note at Current Position", addNoteNow, { keyBinding: "n" }));
menu.addItem(menu.item("Show Notes Window", openWindow, { keyBinding: "N" }));

input.onKeyDown("n", () => { addNoteNow(); return true; });
input.onKeyDown("N", () => { openWindow(); return true; });

// ── Player events ─────────────────────────────────────────────────────────────

event.on("iina.file-loaded", () => {
    currentFile = core.status.url || null;
    pushNotes();
});

// ── Messages from webview ─────────────────────────────────────────────────────

standaloneWindow.onMessage("ready", () => {
    windowReady = true;
    pushNotes();
    if (pendingCompose) {
        standaloneWindow.postMessage("start-compose", pendingCompose);
        pendingCompose = null;
    }
});

standaloneWindow.onMessage("request-position", () => {
    const pos = core.status.position;
    standaloneWindow.postMessage("start-compose", { time: pos, timeLabel: fmt(pos) });
});

standaloneWindow.onMessage("save-note", async (data) => {
    if (!currentFile) { core.osd("⚠ No file loaded"); return; }
    const notes = loadNotes(currentFile);
    notes.push({
        id: Date.now(),
        time: data.time,
        text: data.text.trim() || "(no comment)",
        createdAt: new Date().toISOString(),
    });
    notes.sort((a, b) => a.time - b.time);
    await saveNotes(currentFile, notes);
    core.osd("✓ " + fmt(data.time));
    pushNotes();
});

standaloneWindow.onMessage("jump-to", (data) => {
    core.seek(data.time - core.status.position);
    core.osd("→ " + fmt(data.time));
});

standaloneWindow.onMessage("delete-note", async (data) => {
    if (!currentFile) return;
    const notes = loadNotes(currentFile).filter(n => n.id !== data.id);
    await saveNotes(currentFile, notes);
    pushNotes();
});

standaloneWindow.onMessage("edit-note", async (data) => {
    if (!currentFile) return;
    const notes = loadNotes(currentFile);
    const note = notes.find(n => n.id === data.id);
    if (note) { note.text = data.text.trim() || note.text; await saveNotes(currentFile, notes); pushNotes(); }
});