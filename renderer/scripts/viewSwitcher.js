// Central view switcher: only one of Chat / Notes / Stats is visible at a time,
// and the persistent nav bar (Chat/Notes/Stats/Memory) stays visible always.

function setActiveNav(id) {
  document.querySelectorAll('.nav-btn:not(#memoryToggle)').forEach(btn => btn.classList.remove('active'));
  const btn = document.getElementById(id);
  if (btn) btn.classList.add('active');
}

function showChatView() {
  document.getElementById('messages').style.display = '';
  document.querySelector('.panel-input').style.display = '';
  document.querySelector('.panel-footer').style.display = '';
  document.getElementById('notesView').classList.add('hidden');
  document.getElementById('statsView').classList.add('hidden');
  document.getElementById('clipboardView').classList.add('hidden');
  document.getElementById('launcherView').classList.add('hidden');
  if (window.closeClipboardIfActive) window.closeClipboardIfActive();
  setActiveNav('chatToggle');

  if (window.closeStatsIfActive) window.closeStatsIfActive();
}

document.getElementById('chatToggle').addEventListener('click', showChatView);


async function resyncMemoryUI() {
  const enabled = await window.electronAPI.getMemoryState();
  const btn = document.getElementById('memoryToggle');
  if (btn) btn.classList.toggle('active', enabled);
}

document.getElementById('notesToggle').addEventListener('click', resyncMemoryUI);
document.getElementById('statsToggle').addEventListener('click', resyncMemoryUI);
document.getElementById('chatToggle').addEventListener('click', resyncMemoryUI);
