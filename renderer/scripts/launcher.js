const launcherToggleBtn = document.getElementById('launcherToggle');
const launcherView = document.getElementById('launcherView');
const launcherInput = document.getElementById('launcherInput');
const launcherConfirmBox = document.getElementById('launcherConfirmBox');
const launcherQuickList = document.getElementById('launcherQuickList');
const launcherAppGrid = document.getElementById('launcherAppGrid');
const launcherRecentList = document.getElementById('launcherRecentList');

let launcherOpen = false;
let sudoEnabled = false;

const sudoToggleBtn = document.getElementById('sudoToggle');
const sudoStateLabel = document.getElementById('sudoStateLabel');

sudoToggleBtn.addEventListener('click', () => {
  sudoEnabled = !sudoEnabled;
  sudoStateLabel.textContent = sudoEnabled ? 'On' : 'Off';
  sudoToggleBtn.classList.toggle('active', sudoEnabled);
});

const QUICK_ACTIONS = [
  { icon: '</>', label: 'Open VS Code', tag: 'App', sub: 'Launch your code editor', command: 'code --new-window', sudo: false },
  { icon: '🎵', label: 'Play music', tag: 'Media', sub: 'Start Spotify or local player', command: 'spotify || rhythmbox', sudo: false },
  { icon: '📁', label: 'Open Downloads', tag: 'Files', sub: 'Browse download folder', command: 'xdg-open ~/Downloads', sudo: false },
  { icon: '>_', label: 'New terminal', tag: 'System', sub: 'Fresh shell session', command: 'xfce4-terminal', sudo: false },
  { icon: '🌐', label: 'Search the web', tag: 'Web', sub: 'Open browser homepage', command: 'xdg-open https://google.com', sudo: false },
  { icon: '📷', label: 'Take screenshot', tag: 'Tool', sub: 'Capture an area of the screen', command: 'gnome-screenshot -a', sudo: false },
  { icon: '⚙️', label: 'System settings', tag: 'System', sub: 'Open preferences panel', command: 'gnome-control-center', sudo: false },
  { icon: '🔢', label: 'Launch calculator', tag: 'App', sub: 'Quick number crunching', command: 'gnome-calculator', sudo: false }
];

function escapeHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function timeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function renderQuickActions() {
  launcherQuickList.innerHTML = QUICK_ACTIONS.map((a, i) => `
    <div class="launcher-quick-item" data-idx="${i}">
      <div class="launcher-quick-icon">${a.icon}</div>
      <div class="launcher-quick-info">
        <div class="launcher-quick-title">${a.label} <span class="launcher-tag">${a.tag}</span></div>
        <div class="launcher-quick-sub">${a.sub}</div>
      </div>
      <div class="launcher-quick-arrow">›</div>
    </div>
  `).join('');

  launcherQuickList.querySelectorAll('.launcher-quick-item').forEach(el => {
    el.addEventListener('click', () => {
      const action = QUICK_ACTIONS[parseInt(el.dataset.idx)];
      runCommand(action.command, action.label, action.sudo);
    });
  });
}

async function renderPinnedApps() {
  const apps = await window.electronAPI.launcherGetPinnedApps();
  if (!apps.length) {
    launcherAppGrid.innerHTML = '<div class="stat-sub">No recognized apps found.</div>';
    return;
  }
  launcherAppGrid.innerHTML = apps.map((a, i) => `
    <div class="launcher-app-icon" data-idx="${i}">
      <div class="launcher-app-icon-box">${a.icon}</div>
      <div class="launcher-app-label">${a.label}</div>
    </div>
  `).join('');

  launcherAppGrid.querySelectorAll('.launcher-app-icon').forEach(el => {
    el.addEventListener('click', () => {
      const app = apps[parseInt(el.dataset.idx)];
      runCommand(app.command, app.label, false);
    });
  });
}

async function renderRecent() {
  const recent = await window.electronAPI.launcherGetRecent();
  if (!recent.length) {
    launcherRecentList.innerHTML = '<div class="stat-sub">Nothing launched yet.</div>';
    return;
  }
  launcherRecentList.innerHTML = recent.slice(0, 8).map(r => `
    <div class="launcher-recent-row">
      <span class="launcher-recent-label">${escapeHtml(r.label)}</span>
      <span class="launcher-recent-time">${timeAgo(r.timestamp)}</span>
    </div>
  `).join('');
}

async function runCommand(command, label, sudo) {
  if (sudo) {
    if (!sudoEnabled) {
      showError('This action needs admin permission. Enable "Sudo commands" above the search bar first.');
      return;
    }
    showSudoConfirm(command, label);
    return;
  }
  const result = await window.electronAPI.launcherRun({ command, label, sudo: false });
  if (result.ok) {
    renderRecent();
  } else {
    showError(result.error);
  }
}

function showSudoConfirm(command, label) {
  launcherConfirmBox.classList.remove('hidden');
  launcherConfirmBox.innerHTML = `
    <div class="launcher-confirm-inner">
      <div class="launcher-confirm-title">⚠️ This action needs admin permission</div>
      <div class="launcher-confirm-cmd">${escapeHtml(command)}</div>
      <div class="launcher-confirm-actions">
        <button class="launcher-confirm-cancel" id="launcherCancelBtn">Cancel</button>
        <button class="launcher-confirm-run" id="launcherRunBtn">Run (asks for password)</button>
      </div>
    </div>`;

  document.getElementById('launcherCancelBtn').addEventListener('click', hideConfirm);
  document.getElementById('launcherRunBtn').addEventListener('click', async () => {
    const result = await window.electronAPI.launcherRun({ command, label, sudo: true });
    hideConfirm();
    if (result.ok) renderRecent();
    else showError(result.error);
  });
}

function showError(msg) {
  launcherConfirmBox.classList.remove('hidden');
  launcherConfirmBox.innerHTML = `
    <div class="launcher-confirm-inner error">
      <div class="launcher-confirm-title">⚠️ ${escapeHtml(msg)}</div>
      <div class="launcher-confirm-actions">
        <button class="launcher-confirm-cancel" id="launcherErrDismiss">Dismiss</button>
      </div>
    </div>`;
  document.getElementById('launcherErrDismiss').addEventListener('click', hideConfirm);
}

function hideConfirm() {
  launcherConfirmBox.classList.add('hidden');
  launcherConfirmBox.innerHTML = '';
}

async function submitPrompt(text) {
  if (!text.trim()) return;
  launcherInput.value = 'Thinking...';
  launcherInput.disabled = true;

  const result = await window.electronAPI.launcherPlan(text);

  launcherInput.disabled = false;
  launcherInput.value = '';

  if (!result.ok) {
    showError(result.error);
    return;
  }

  runCommand(result.plan.command, result.plan.explanation || text, result.plan.sudo);
}

launcherInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitPrompt(launcherInput.value);
  }
});

document.querySelectorAll('.launcher-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    submitPrompt(pill.dataset.prompt);
  });
});

function openLauncher() {
  launcherOpen = true;
  launcherView.classList.remove('hidden');
  document.getElementById('messages').style.display = 'none';
  document.querySelector('.panel-input').style.display = 'none';
  document.querySelector('.panel-footer').style.display = 'none';
  document.getElementById('notesView').classList.add('hidden');
  document.getElementById('statsView').classList.add('hidden');
  document.getElementById('clipboardView').classList.add('hidden');
  if (window.closeStatsIfActive) window.closeStatsIfActive();
  if (window.closeClipboardIfActive) window.closeClipboardIfActive();
  document.querySelectorAll('.nav-btn:not(#memoryToggle)').forEach(b => b.classList.remove('active'));
  launcherToggleBtn.classList.add('active');

  renderQuickActions();
  renderPinnedApps();
  renderRecent();
  setTimeout(() => launcherInput.focus(), 100);
}

launcherToggleBtn.addEventListener('click', openLauncher);
