const clipboardToggleBtn = document.getElementById('clipboardToggle');
const clipboardView = document.getElementById('clipboardView');
const clipGrid = document.getElementById('clipGrid');
const clipFilters = document.getElementById('clipFilters');
const clipSearch = document.getElementById('clipSearch');
const addClipBtn = document.getElementById('addClipBtn');
const clipListHost = document.getElementById('clipListHost');
const clipDetailHost = document.getElementById('clipDetailHost');

let clipboardOpen = false;
let allClips = [];
let activeFilter = 'all';
let clipSearchQuery = '';
let clipRefreshInterval = null;

const TYPE_META = {
  text:   { label: 'Text',   color: '#8a7dff', icon: '¶' },
  code:   { label: 'Code',   color: '#3ecf6a', icon: '</>' },
  link:   { label: 'Link',   color: '#4d9bff', icon: '⌘' },
  color:  { label: 'Color',  color: '#ffb84d', icon: '●' },
  snippet:{ label: 'Snippet',color: '#ff4da6', icon: '✦' }
};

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
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function filteredClips() {
  return allClips.filter(c => {
    let matchesFilter = true;
    if (activeFilter === 'pinned') matchesFilter = !!c.pinned;
    else if (activeFilter === 'favorite') matchesFilter = !!c.favorite;
    else if (['text', 'code', 'link', 'color', 'snippet'].includes(activeFilter)) matchesFilter = c.type === activeFilter;

    const matchesSearch = !clipSearchQuery ||
      c.title.toLowerCase().includes(clipSearchQuery) ||
      c.content.toLowerCase().includes(clipSearchQuery);

    return matchesFilter && matchesSearch;
  }).sort((a, b) => (b.pinned - a.pinned) || (b.createdAt - a.createdAt));
}

function renderClipList() {
  const clips = filteredClips();
  if (clips.length === 0) {
    clipGrid.innerHTML = `<div class="notes-empty">No clips yet. Copy something, or click "+ Add clip".</div>`;
    return;
  }

  clipGrid.innerHTML = clips.map(clip => {
    const meta = TYPE_META[clip.type] || TYPE_META.text;
    const preview = clip.type === 'color'
      ? `<div class="clip-color-swatch" style="background:${clip.content}"></div>`
      : `<div class="note-body clip-preview">${escapeHtml(clip.content.slice(0, 90))}</div>`;

    return `
      <div class="note-card clip-card" data-id="${clip.id}" style="border-left: 3px solid ${meta.color};">
        <div class="note-card-header">
          <span class="note-cat-tag" style="color:${meta.color}; background:${meta.color}22;">${meta.icon} ${meta.label}</span>
          <div class="clip-quick-actions">
            <button class="clip-icon-btn clip-copy-btn" data-id="${clip.id}" title="Copy">⧉</button>
            <button class="clip-icon-btn clip-pin-btn ${clip.pinned ? 'pinned' : ''}" data-id="${clip.id}" title="Pin">📌</button>
            <button class="clip-icon-btn clip-fav-btn ${clip.favorite ? 'favorited' : ''}" data-id="${clip.id}" title="Favorite">★</button>
          </div>
        </div>
        <div class="note-title">${escapeHtml(clip.title)}</div>
        ${preview}
        <div class="note-footer">
          <span>${timeAgo(clip.createdAt)} · used ${clip.usedCount || 0}×</span>
        </div>
      </div>
    `;
  }).join('');

  clipGrid.querySelectorAll('.clip-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.clip-icon-btn')) return;
      openClipDetail(card.dataset.id);
    });
  });

  clipGrid.querySelectorAll('.clip-copy-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const result = await window.electronAPI.copyClipToClipboard(btn.dataset.id);
      if (result.ok) { allClips = result.clips; renderClipList(); }
    });
  });

  clipGrid.querySelectorAll('.clip-pin-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const clip = allClips.find(c => c.id === btn.dataset.id);
      clip.pinned = !clip.pinned;
      allClips = await window.electronAPI.saveClip(clip);
      renderClipList();
    });
  });

  clipGrid.querySelectorAll('.clip-fav-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const clip = allClips.find(c => c.id === btn.dataset.id);
      clip.favorite = !clip.favorite;
      allClips = await window.electronAPI.saveClip(clip);
      renderClipList();
    });
  });
}

function typeChips(selected) {
  const types = ['text', 'code', 'link', 'color', 'snippet'];
  return types.map(t => {
    const meta = TYPE_META[t];
    const active = t === selected;
    return `<button class="editor-cat-chip" data-type="${t}" style="${active ? `background:${meta.color}22; border-color:${meta.color}; color:${meta.color};` : ''}">${meta.icon} ${meta.label}</button>`;
  }).join('');
}

function openClipDetail(id) {
  const clip = id ? { ...allClips.find(c => c.id === id) } : {
    id: 'clip_' + Date.now(),
    type: 'text',
    title: '',
    content: '',
    pinned: false,
    favorite: false,
    usedCount: 0,
    createdAt: Date.now(),
    tags: []
  };

  clipListHost.classList.add('hidden');
  document.querySelector('.clip-toolbar').classList.add('hidden');
  clipFilters.classList.add('hidden');
  clipDetailHost.classList.remove('hidden');

  const meta = TYPE_META[clip.type] || TYPE_META.text;

  clipDetailHost.innerHTML = `
    <div class="note-editor-full">
      <div class="editor-topbar">
        <button class="editor-back-btn" id="clipBack">← Back</button>
        <div class="editor-topbar-actions">
          ${id ? '<button class="editor-icon-btn" id="clipDelete" title="Delete">🗑</button>' : ''}
          <button class="editor-icon-btn ${clip.favorite ? 'active-icon' : ''}" id="clipFavToggle" title="Favorite">★</button>
          <button class="editor-icon-btn ${clip.pinned ? 'active-icon' : ''}" id="clipPinToggle" title="Pin">📌</button>
          <button class="editor-save-btn" id="clipCopyBtn">Copy</button>
        </div>
      </div>
      <input class="editor-title-input" id="clipTitleInput" placeholder="Clip title..." value="${escapeHtml(clip.title)}" />
      <div class="editor-chips" id="clipTypeChips">${typeChips(clip.type)}</div>
      <textarea class="editor-body-input clip-content-input" id="clipContentInput" placeholder="Clip content...">${escapeHtml(clip.content)}</textarea>
      <div class="editor-meta">${id ? `Copied ${timeAgo(clip.createdAt)} · used ${clip.usedCount || 0}× · ${clip.content.length} chars` : 'New clip'}</div>
      ${!id ? '<button class="editor-save-btn" id="clipSaveNewBtn" style="margin-top:8px;">Save clip</button>' : ''}
    </div>
  `;

  document.getElementById('clipBack').addEventListener('click', closeClipDetail);

  function rebindTypeChips() {
    document.querySelectorAll('#clipTypeChips .editor-cat-chip').forEach(chip => {
      chip.onclick = () => {
        clip.type = chip.dataset.type;
        document.getElementById('clipTypeChips').innerHTML = typeChips(clip.type);
        rebindTypeChips();
      };
    });
  }
  rebindTypeChips();

  document.getElementById('clipFavToggle').addEventListener('click', async () => {
    clip.favorite = !clip.favorite;
    document.getElementById('clipFavToggle').classList.toggle('active-icon', clip.favorite);
    if (id) allClips = await window.electronAPI.saveClip(clip);
  });

  document.getElementById('clipPinToggle').addEventListener('click', async () => {
    clip.pinned = !clip.pinned;
    document.getElementById('clipPinToggle').classList.toggle('active-icon', clip.pinned);
    if (id) allClips = await window.electronAPI.saveClip(clip);
  });

  document.getElementById('clipCopyBtn').addEventListener('click', async () => {
    if (id) {
      const result = await window.electronAPI.copyClipToClipboard(id);
      if (result.ok) allClips = result.clips;
    } else {
      // for a brand-new unsaved clip, just write directly via a temp save first
    }
  });

  if (document.getElementById('clipDelete')) {
    document.getElementById('clipDelete').addEventListener('click', async () => {
      allClips = await window.electronAPI.deleteClip(id);
      closeClipDetail();
      renderClipList();
    });
  }

  if (document.getElementById('clipSaveNewBtn')) {
    document.getElementById('clipSaveNewBtn').addEventListener('click', async () => {
      clip.title = document.getElementById('clipTitleInput').value.trim() || 'Untitled clip';
      clip.content = document.getElementById('clipContentInput').value;
      allClips = await window.electronAPI.saveClip(clip);
      closeClipDetail();
      renderClipList();
    });
  }
}

function closeClipDetail() {
  clipDetailHost.classList.add('hidden');
  clipDetailHost.innerHTML = '';
  clipListHost.classList.remove('hidden');
  document.querySelector('.clip-toolbar').classList.remove('hidden');
  clipFilters.classList.remove('hidden');
}

async function refreshClips() {
  allClips = await window.electronAPI.getClips();
  renderClipList();
}

async function openClipboard() {
  clipboardOpen = true;
  window.__clipboardOpenFlag = true;
  clipboardView.classList.remove('hidden');
  document.getElementById('messages').style.display = 'none';
  document.querySelector('.panel-input').style.display = 'none';
  document.querySelector('.panel-footer').style.display = 'none';
  document.getElementById('notesView').classList.add('hidden');
  document.getElementById('statsView').classList.add('hidden');
  document.getElementById('launcherView').classList.add('hidden');
  if (window.closeStatsIfActive) window.closeStatsIfActive();
  document.querySelectorAll('.nav-btn:not(#memoryToggle)').forEach(b => b.classList.remove('active'));
  clipboardToggleBtn.classList.add('active');

  await refreshClips();
  // light auto-refresh while the view is open, so newly copied items appear live
  clipRefreshInterval = setInterval(refreshClips, 1500);
}

function closeClipboardIfActive() {
  if (clipboardOpen) {
    clipboardOpen = false;
    window.__clipboardOpenFlag = false;
    if (clipRefreshInterval) {
      clearInterval(clipRefreshInterval);
      clipRefreshInterval = null;
    }
    closeClipDetail();
  }
}
window.closeClipboardIfActive = closeClipboardIfActive;

clipboardToggleBtn.addEventListener('click', openClipboard);

addClipBtn.addEventListener('click', () => openClipDetail(null));

clipFilters.querySelectorAll('.cat-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    clipFilters.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    activeFilter = pill.dataset.filter;
    renderClipList();
  });
});

clipSearch.addEventListener('input', () => {
  clipSearchQuery = clipSearch.value.trim().toLowerCase();
  renderClipList();
});
