const { app, ipcMain, BrowserWindow, session, clipboard } = require('electron');
const path = require('path');
const { createIconWindow, createPanelWindow, togglePanel } = require('./windowManager');
const { sendToGroq, sendLauncherToGroq } = require('./groqClient');
const si = require('systeminformation');
const { exec, spawn } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);
const fs = require('fs');


const NOTES_PATH = path.join(app.getPath('userData'), 'Iris-notes.json');
const RECENT_LAUNCH_PATH = path.join(app.getPath('userData'), 'Iris-recent-launches.json');

const DANGEROUS_PATTERNS = [
  /rm\s+-rf\s+\/(?!home|tmp)/,
  /rm\s+-rf\s+\/\s*$/,
  /mkfs/,
  /dd\s+if=/,
  /:\(\)\s*\{\s*:\|:\s*&\s*\}\s*;\s*:/,
  />\s*\/dev\/sd/,
  /chmod\s+-R\s+777\s+\//,
  /shutdown|poweroff|reboot|init 0/
];

function isDangerous(command) {
  return DANGEROUS_PATTERNS.some(pattern => pattern.test(command));
}

function loadRecentLaunches() {
  try {
    if (!fs.existsSync(RECENT_LAUNCH_PATH)) return [];
    return JSON.parse(fs.readFileSync(RECENT_LAUNCH_PATH, 'utf-8'));
  } catch (err) {
    return [];
  }
}

function saveRecentLaunch(entry) {
  const recent = loadRecentLaunches();
  recent.unshift(entry);
  if (recent.length > 20) recent.length = 20;
  fs.writeFileSync(RECENT_LAUNCH_PATH, JSON.stringify(recent, null, 2));
}

// Known common desktop apps we check for by .desktop file presence, so the
// pinned row reflects what's actually installed rather than a fixed guess.
const KNOWN_APPS = [
  { id: 'terminal', label: 'Terminal', icon: '>_', desktopNames: ['org.gnome.Terminal', 'gnome-terminal', 'xfce4-terminal', 'mate-terminal'], command: 'xfce4-terminal' },
  { id: 'browser', label: 'Browser', icon: '🌐', desktopNames: ['google-chrome', 'firefox', 'brave-browser', 'chromium-browser'], command: 'xdg-open about:blank' },
  { id: 'vscode', label: 'VS Code', icon: '</>', desktopNames: ['code'], command: 'code --new-window' },
  { id: 'files', label: 'Files', icon: '📁', desktopNames: ['org.gnome.Nautilus', 'nautilus', 'pcmanfm'], command: 'xdg-open ~' },
  { id: 'music', label: 'Music', icon: '🎵', desktopNames: ['spotify', 'rhythmbox', 'org.gnome.Music'], command: 'spotify || rhythmbox' },
  { id: 'mail', label: 'Mail', icon: '✉️', desktopNames: ['thunderbird'], command: 'thunderbird' },
  { id: 'calc', label: 'Calc', icon: '🔢', desktopNames: ['org.gnome.Calculator', 'gnome-calculator'], command: 'gnome-calculator' },
  { id: 'settings', label: 'Settings', icon: '⚙️', desktopNames: ['gnome-control-center'], command: 'gnome-control-center' }
];

function findInstalledApps() {
  const appDirs = ['/usr/share/applications', path.join(require('os').homedir(), '.local/share/applications')];
  const foundDesktopFiles = new Set();

  for (const dir of appDirs) {
    try {
      if (fs.existsSync(dir)) {
        fs.readdirSync(dir).forEach(f => foundDesktopFiles.add(f.replace('.desktop', '')));
      }
    } catch (e) { /* ignore unreadable dirs */ }
  }

  return KNOWN_APPS.filter(app =>
    app.desktopNames.some(name => foundDesktopFiles.has(name))
  );
}
const CLIPS_PATH = path.join(app.getPath('userData'), 'Iris-clips.json');

function loadClips() {
  try {
    if (!fs.existsSync(CLIPS_PATH)) return [];
    return JSON.parse(fs.readFileSync(CLIPS_PATH, 'utf-8'));
  } catch (err) {
    return [];
  }
}

function saveClips(clips) {
  fs.writeFileSync(CLIPS_PATH, JSON.stringify(clips, null, 2));
}

function detectClipType(text) {
  const trimmed = text.trim();
  if (/^#([0-9a-f]{3}){1,2}$/i.test(trimmed) || /^rgb[a]?\(/i.test(trimmed)) return 'color';
  if (/^https?:\/\/\S+$/i.test(trimmed) && !trimmed.includes(' ') && !trimmed.includes('\n')) return 'link';
  const looksLikeCode = /[{};]/.test(trimmed) && (trimmed.includes('\n') || /=>|function\(|const |let |import |class |def |SELECT /i.test(trimmed));
  if (looksLikeCode) return 'code';
  return 'text';
}

function makeClipTitle(text, type) {
  const firstLine = text.trim().split('\n')[0].trim();
  if (type === 'color') return `Color ${firstLine}`;
  if (type === 'link') {
    try {
      const u = new URL(firstLine);
      return u.hostname.replace('www.', '');
    } catch (e) { return firstLine.slice(0, 40); }
  }
  return firstLine.length > 45 ? firstLine.slice(0, 45) + '…' : firstLine || 'Untitled clip';
}

let lastClipboardText = '';
let ignoreNextClipboardChange = false;
let clipboardWatcher = null;

function startClipboardWatcher() {
  lastClipboardText = clipboard.readText() || '';
  clipboardWatcher = setInterval(() => {
    const current = clipboard.readText() || '';
    if (!current || current === lastClipboardText) return;

    lastClipboardText = current;

    if (ignoreNextClipboardChange) {
      ignoreNextClipboardChange = false;
      return; // this change came from our own "Copy" action, don't re-log it
    }

    const clips = loadClips();
    // avoid duplicate back-to-back entries of identical content
    if (clips.length > 0 && clips[0].content === current) return;

    const type = detectClipType(current);
    const clip = {
      id: 'clip_' + Date.now(),
      type,
      title: makeClipTitle(current, type),
      content: current,
      pinned: false,
      favorite: false,
      usedCount: 0,
      createdAt: Date.now(),
      tags: []
    };
    clips.unshift(clip);
    if (clips.length > 200) clips.length = 200; // cap history
    saveClips(clips);
  }, 1000); // trivial cost: one clipboard read + string compare per second
}

function loadNotes() {
  try {
    if (!fs.existsSync(NOTES_PATH)) return [];
    return JSON.parse(fs.readFileSync(NOTES_PATH, 'utf-8'));
  } catch (err) {
    return [];
  }
}

function saveNotes(notes) {
  fs.writeFileSync(NOTES_PATH, JSON.stringify(notes, null, 2));
}

let statsInterval = null;

function getFanSpeed() {
  // Direct kernel hwmon read — near-instant, no subprocess spawn needed
  try {
    const hwmonDirs = fs.readdirSync('/sys/class/hwmon');
    for (const dir of hwmonDirs) {
      const fanPath = `/sys/class/hwmon/${dir}/fan1_input`;
      if (fs.existsSync(fanPath)) {
        const val = parseInt(fs.readFileSync(fanPath, 'utf-8').trim());
        if (val > 0) return val;
      }
    }
    return null;
  } catch (err) {
    return null;
  }
}

async function getWifiInfo() {
  try {
    // Reads the currently active connection without forcing a new scan (fast, no hang risk)
    const { stdout } = await execAsync("nmcli -t -f active,ssid,signal -m multiline dev wifi list --rescan no");
    const blocks = stdout.trim().split('ACTIVE:yes').filter((_, i) => i > 0);
    if (blocks.length === 0) return { connected: false };

    const block = 'ACTIVE:yes' + blocks[0];
    const ssidMatch = block.match(/SSID:(.*)/);
    const signalMatch = block.match(/SIGNAL:(\d+)/);

    return {
      connected: true,
      ssid: ssidMatch ? ssidMatch[1].trim() : 'Unknown network',
      signal: signalMatch ? parseInt(signalMatch[1]) : 0
    };
  } catch (err) {
    return { connected: false, error: 'nmcli unavailable' };
  }
}

async function collectStats() {
  const [cpu, cpuTemp, mem, battery, network, processes, currentLoad, fsSize, time, osInfo, graphics, wifi] = await Promise.all([
    si.cpu(),
    si.cpuTemperature(),
    si.mem(),
    si.battery(),
    si.networkStats(),
    si.processes(),
    si.currentLoad(),
    si.fsSize(),
    si.time(),
    si.osInfo(),
    si.graphics(),
    getWifiInfo()
  ]);
  const fanRpm = getFanSpeed();

  const mainDisk = fsSize.sort((a, b) => b.size - a.size)[0];
  const loadAvg = require('os').loadavg();
  let diskIO = { rIO_sec: 0, wIO_sec: 0 };
  try { diskIO = await si.disksIO(); } catch (e) {}

  const nets = require('os').networkInterfaces();
  let localIp = null;
  for (const name of Object.keys(nets)) {
    for (const iface of nets[name]) {
      if (iface.family === 'IPv4' && !iface.internal) { localIp = iface.address; break; }
    }
    if (localIp) break;
  }
  const bootTimeMs = Date.now() - (time.uptime * 1000);

  return {
    cpu: {
      model: `${cpu.manufacturer} ${cpu.brand}`,
      cores: cpu.cores,
      speed: cpu.speed,
      usage: Math.round(currentLoad.currentLoad)
    },
    temp: {
      main: cpuTemp.main !== null && cpuTemp.main !== undefined ? Math.round(cpuTemp.main) : null
    },
    ram: {
      totalGB: (mem.total / 1e9).toFixed(1),
      usedGB: (mem.used / 1e9).toFixed(1),
      usagePercent: Math.round((mem.used / mem.total) * 100),
      swapUsedGB: (mem.swapused / 1e9).toFixed(2),
      swapTotalGB: (mem.swaptotal / 1e9).toFixed(2),
      swapPercent: mem.swaptotal > 0 ? Math.round((mem.swapused / mem.swaptotal) * 100) : 0
    },
    loadAvg: {
      one: loadAvg[0].toFixed(2),
      five: loadAvg[1].toFixed(2),
      fifteen: loadAvg[2].toFixed(2)
    },
    diskIO: {
      readKBs: diskIO.rIO_sec ? (diskIO.rIO_sec / 1024).toFixed(1) : '0.0',
      writeKBs: diskIO.wIO_sec ? (diskIO.wIO_sec / 1024).toFixed(1) : '0.0'
    },
    battery: {
      hasBattery: battery.hasBattery,
      percent: battery.percent,
      isCharging: battery.isCharging,
      timeRemaining: battery.timeRemaining
    },
    disk: mainDisk ? {
      totalGB: (mainDisk.size / 1e9).toFixed(0),
      usedGB: (mainDisk.used / 1e9).toFixed(0),
      usagePercent: Math.round(mainDisk.use)
    } : null,
    storageBreakdown: fsSize
      .filter(d => d.size > 0)
      .sort((a, b) => b.size - a.size)
      .slice(0, 5)
      .map(d => ({
        mount: d.mount,
        usedGB: (d.used / 1e9).toFixed(1),
        sizeGB: (d.size / 1e9).toFixed(1),
        usePercent: Math.round(d.use || 0)
      })),
    thermals: {
      cpu: cpuTemp.main !== null && cpuTemp.main !== undefined ? Math.round(cpuTemp.main) : null,
      cores: cpuTemp.max !== null && cpuTemp.max !== undefined ? Math.round(cpuTemp.max) : null,
      socket: (cpuTemp.socket && cpuTemp.socket[0]) ? Math.round(cpuTemp.socket[0]) : null,
      fanRpm
    },
    wifi,
    network: network.map(n => ({
      iface: n.iface,
      rxSec: n.rx_sec ? (n.rx_sec / 1024).toFixed(1) : '0',
      txSec: n.tx_sec ? (n.tx_sec / 1024).toFixed(1) : '0'
    })).filter(n => n.iface !== 'lo').slice(0, 2),
    system: {
      uptimeSeconds: time.uptime,
      bootTimeMs,
      distro: osInfo.distro,
      kernel: osInfo.kernel,
      arch: osInfo.arch,
      localIp
    },
    gpu: graphics.controllers && graphics.controllers[0] ? {
      model: graphics.controllers[0].model || 'Unknown GPU',
      vram: graphics.controllers[0].vram || null
    } : null,
    processes: {
      all: processes.all,
      running: processes.running,
      topByCpu: processes.list
        .slice()
        .sort((a, b) => b.cpu - a.cpu)
        .slice(0, 6)
        .map(p => ({ name: p.name, cpu: Math.min(p.cpu, 100).toFixed(1), mem: p.mem.toFixed(1) }))
    }
  };
}

const SYSTEM_PROMPT = { role: 'system', content: 'You are Iris, a sharp, warm desktop AI companion — like Jarvis. Speak naturally, show light wit, be proactive' };

let conversationHistory = [SYSTEM_PROMPT];
let memoryEnabled = false;

app.whenReady().then(() => {
  // Allow microphone access for the voice mode's speech recognition
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === 'media');
  });

  createIconWindow();
  createPanelWindow();
  startClipboardWatcher();

  ipcMain.on('toggle-panel', () => togglePanel());

  ipcMain.handle('get-memory-state', () => memoryEnabled);

  ipcMain.on('start-stats-poll', (event) => {
    if (statsInterval) clearInterval(statsInterval);
    const push = async () => {
      try {
        const data = await collectStats();
        event.sender.send('stats-update', data);
      } catch (err) {
        event.sender.send('stats-error', err.message);
      }
    };
    push(); // immediate first fetch
    statsInterval = setInterval(push, 2000); // poll every 2s only while stats view is open
  });

  ipcMain.handle('get-clips', () => loadClips());

  ipcMain.handle('save-clip', (event, clip) => {
    const clips = loadClips();
    const idx = clips.findIndex(c => c.id === clip.id);
    if (idx >= 0) clips[idx] = clip;
    else clips.unshift(clip);
    saveClips(clips);
    return clips;
  });

  ipcMain.handle('delete-clip', (event, id) => {
    let clips = loadClips();
    clips = clips.filter(c => c.id !== id);
    saveClips(clips);
    return clips;
  });

  ipcMain.handle('copy-clip-to-clipboard', (event, id) => {
    const clips = loadClips();
    const clip = clips.find(c => c.id === id);
    if (!clip) return { ok: false };
    ignoreNextClipboardChange = true;
    clipboard.writeText(clip.content);
    lastClipboardText = clip.content;
    clip.usedCount = (clip.usedCount || 0) + 1;
    saveClips(clips);
    return { ok: true, clips };
  });

  ipcMain.handle('launcher-get-pinned-apps', () => findInstalledApps());

  ipcMain.handle('launcher-get-recent', () => loadRecentLaunches());

  ipcMain.handle('launcher-plan', async (event, userText) => {
    try {
      const plan = await sendLauncherToGroq(userText);
      if (!plan.command) {
        return { ok: false, error: plan.explanation || 'Could not determine a command for that request.' };
      }
      if (isDangerous(plan.command)) {
        return { ok: false, error: 'This request was blocked as potentially destructive.' };
      }
      return { ok: true, plan };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('launcher-run', async (event, { command, label, sudo }) => {
    if (isDangerous(command)) {
      return { ok: false, error: 'This command was blocked as potentially destructive.' };
    }
    try {
      const runner = sudo ? `pkexec sh -c '${command.replace(/^sudo\s+/, '')}'` : command;
      spawn(runner, { shell: true, detached: true, stdio: 'ignore', cwd: require('os').homedir() }).unref();
      saveRecentLaunch({ label: label || command, command, timestamp: Date.now() });
      return { ok: true, recent: loadRecentLaunches() };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('get-notes', () => loadNotes());

  ipcMain.handle('save-note', (event, note) => {
    const notes = loadNotes();
    const idx = notes.findIndex(n => n.id === note.id);
    if (idx >= 0) notes[idx] = note;
    else notes.unshift(note);
    saveNotes(notes);
    return notes;
  });

  ipcMain.handle('delete-note', (event, id) => {
    let notes = loadNotes();
    notes = notes.filter(n => n.id !== id);
    saveNotes(notes);
    return notes;
  });

  ipcMain.on('stop-stats-poll', () => {
    if (statsInterval) {
      clearInterval(statsInterval);
      statsInterval = null;
    }
  });

  ipcMain.handle('toggle-memory', () => {
    memoryEnabled = !memoryEnabled;
    if (!memoryEnabled) {
      conversationHistory = [SYSTEM_PROMPT]; // reset history when turning memory off
    }
    return memoryEnabled;
  });

  ipcMain.handle('send-message', async (event, userText) => {
    if (memoryEnabled) {
      conversationHistory.push({ role: 'user', content: userText });
      try {
        const reply = await sendToGroq(conversationHistory);
        conversationHistory.push({ role: 'assistant', content: reply });
        return { ok: true, text: reply };
      } catch (err) {
        conversationHistory.pop();
        return { ok: false, text: err.message };
      }
    } else {
      // stateless: fresh call every time, no history sent or stored
      try {
        const reply = await sendToGroq([SYSTEM_PROMPT, { role: 'user', content: userText }]);
        return { ok: true, text: reply };
      } catch (err) {
        return { ok: false, text: err.message };
      }
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createIconWindow();
      createPanelWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
