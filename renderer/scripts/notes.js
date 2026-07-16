const notesToggleBtn = document.getElementById('notesToggle');
const notesView = document.getElementById('notesView');
const notesGrid = document.getElementById('notesGrid');
const notesCategories = document.getElementById('notesCategories');
const notesSearch = document.getElementById('notesSearch');
const newNoteBtn = document.getElementById('newNoteBtn');
const notesToolbar = document.querySelector('.notes-toolbar');
const quickActionsEl = document.querySelector('.quick-actions');
const panelInputEl = document.querySelector('.panel-input');
const panelFooterEl = document.querySelector('.panel-footer');
const notesEditorHost = document.getElementById('notesEditorHost');
const notesListHost = document.getElementById('notesListHost');

let notesOpen = false;
let allNotes = [];
let activeCategory = 'all';
let searchQuery = '';
let editingNote = null;
let originalSnapshot = null;

const CATEGORY_COLORS = {
  work: '#4d9bff',
  personal: '#ff4da6',
  ideas: '#ffb84d',
  study: '#4dff9e',
  none: '#888'
};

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

function escapeHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function filteredNotes() {
  return allNotes.filter(n => {
    const matchesCat = activeCategory === 'all' || n.category === activeCategory;
    const matchesSearch = !searchQuery ||
      n.title.toLowerCase().includes(searchQuery) ||
      n.body.toLowerCase().includes(searchQuery);
    return matchesCat && matchesSearch;
  }).sort((a, b) => (b.pinned - a.pinned) || (b.updatedAt - a.updatedAt));
}

function renderNotes() {
  const notes = filteredNotes();
  if (notes.length === 0) {
    notesGrid.innerHTML = `<div class="notes-empty">No notes yet. Click "+ New note" to start.</div>`;
    return;
  }

  notesGrid.innerHTML = notes.map(note => {
    const color = CATEGORY_COLORS[note.category] || CATEGORY_COLORS.none;
    return `
      <div class="note-card" data-id="${note.id}" style="background: linear-gradient(160deg, ${color}26, ${color}0d), var(--card-bg); border: 1px solid ${color}40;">
        <div class="note-card-header">
          <span class="note-cat-tag" style="color:${color}; background:${color}2e; border:1px solid ${color}55;">${note.category || 'none'}</span>
          <button class="note-pin-btn ${note.pinned ? 'pinned' : ''}" data-id="${note.id}" title="Pin">★</button>
        </div>
        <div class="note-title">${escapeHtml(note.title) || 'Untitled'}</div>
        <div class="note-body">${escapeHtml(note.body)}</div>
        <div class="note-footer">
          <span>${timeAgo(note.updatedAt)}</span>
          <button class="note-delete-btn" data-id="${note.id}" title="Delete">🗑</button>
        </div>
      </div>
    `;
  }).join('');

  notesGrid.querySelectorAll('.note-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.note-pin-btn') || e.target.closest('.note-delete-btn')) return;
      openEditor(card.dataset.id);
    });
  });

  notesGrid.querySelectorAll('.note-pin-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const note = allNotes.find(n => n.id === btn.dataset.id);
      note.pinned = !note.pinned;
      note.updatedAt = Date.now();
      allNotes = await window.electronAPI.saveNote(note);
      renderNotes();
    });
  });

  notesGrid.querySelectorAll('.note-delete-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      allNotes = await window.electronAPI.deleteNote(btn.dataset.id);
      renderNotes();
    });
  });
}

function categoryChips(selected) {
  const cats = ['none', 'work', 'personal', 'ideas', 'study'];
  return cats.map(c => `
    <button class="editor-cat-chip ${c === selected ? 'active' : ''}" data-cat="${c}" style="${c === selected ? `background:${CATEGORY_COLORS[c]}22; border-color:${CATEGORY_COLORS[c]}; color:${CATEGORY_COLORS[c]};` : ''}">
      ${c === 'none' ? 'No category' : c.charAt(0).toUpperCase() + c.slice(1)}
    </button>
  `).join('');
}

function openEditor(id) {
  editingNote = id ? { ...allNotes.find(n => n.id === id) } : {
    id: 'note_' + Date.now(),
    title: '',
    body: '',
    category: 'none',
    pinned: false,
    updatedAt: Date.now()
  };
  originalSnapshot = { ...editingNote };

  notesListHost.classList.add('hidden');
  notesToolbar.classList.add('hidden');
  notesCategories.classList.add('hidden');
  notesEditorHost.classList.remove('hidden');

  notesEditorHost.innerHTML = `
    <div class="note-editor-full">
      <div class="editor-topbar">
        <button class="editor-back-btn" id="editorBack">← Back</button>
        <div class="editor-topbar-actions">
          ${id ? '<button class="editor-icon-btn" id="editorDelete" title="Delete">🗑</button>' : ''}
          <button class="editor-icon-btn" id="editorUndo" title="Undo changes">↺</button>
          <button class="editor-save-btn" id="editorSave">Save</button>
        </div>
      </div>
      <input class="editor-title-input" id="editorTitle" placeholder="Note title..." value="${escapeHtml(editingNote.title)}" />
      <div class="editor-chips" id="editorChips">${categoryChips(editingNote.category)}</div>
      <textarea class="editor-body-input" id="editorBody" placeholder="Start writing...">${escapeHtml(editingNote.body)}</textarea>
      <div class="editor-meta">${id ? 'Last edited ' + timeAgo(editingNote.updatedAt) : 'New note'}</div>
    </div>
  `;

  document.getElementById('editorBack').addEventListener('click', closeEditor);

  document.getElementById('editorChips').querySelectorAll('.editor-cat-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      editingNote.category = chip.dataset.cat;
      document.getElementById('editorChips').innerHTML = categoryChips(editingNote.category);
      document.getElementById('editorChips').querySelectorAll('.editor-cat-chip').forEach(c2 => {
        c2.addEventListener('click', arguments.callee.caller); // no-op fallback, rebound below
      });
      rebindChips();
    });
  });

  function rebindChips() {
    document.getElementById('editorChips').querySelectorAll('.editor-cat-chip').forEach(chip => {
      chip.onclick = () => {
        editingNote.category = chip.dataset.cat;
        document.getElementById('editorChips').innerHTML = categoryChips(editingNote.category);
        rebindChips();
      };
    });
  }
  rebindChips();

  document.getElementById('editorUndo').addEventListener('click', () => {
    editingNote = { ...originalSnapshot };
    document.getElementById('editorTitle').value = editingNote.title;
    document.getElementById('editorBody').value = editingNote.body;
    document.getElementById('editorChips').innerHTML = categoryChips(editingNote.category);
    rebindChips();
  });

  if (id) {
    document.getElementById('editorDelete').addEventListener('click', async () => {
      allNotes = await window.electronAPI.deleteNote(id);
      closeEditor();
      renderNotes();
    });
  }

  document.getElementById('editorSave').addEventListener('click', async () => {
    editingNote.title = document.getElementById('editorTitle').value.trim();
    editingNote.body = document.getElementById('editorBody').value.trim();
    editingNote.updatedAt = Date.now();
    allNotes = await window.electronAPI.saveNote(editingNote);
    closeEditor();
    renderNotes();
  });
}

function closeEditor() {
  notesEditorHost.classList.add('hidden');
  notesEditorHost.innerHTML = '';
  notesListHost.classList.remove('hidden');
  notesToolbar.classList.remove('hidden');
  notesCategories.classList.remove('hidden');
  editingNote = null;
}

async function openNotes() {
  notesOpen = true;
  notesView.classList.remove('hidden');
  document.getElementById('messages').style.display = 'none';
  panelInputEl.style.display = 'none';
  panelFooterEl.style.display = 'none';
  document.getElementById('statsView').classList.add('hidden');
  document.getElementById('clipboardView').classList.add('hidden');
  document.getElementById('launcherView').classList.add('hidden');
  if (window.closeClipboardIfActive) window.closeClipboardIfActive();
  document.querySelectorAll('.nav-btn:not(#memoryToggle)').forEach(b => b.classList.remove('active'));
  notesToggleBtn.classList.add('active');

  if (window.closeStatsIfActive) window.closeStatsIfActive();

  allNotes = await window.electronAPI.getNotes();
  renderNotes();
}

notesToggleBtn.addEventListener('click', () => {
  openNotes();
});

newNoteBtn.addEventListener('click', () => openEditor(null));

notesCategories.querySelectorAll('.cat-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    notesCategories.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    activeCategory = pill.dataset.cat;
    renderNotes();
  });
});

notesSearch.addEventListener('input', () => {
  searchQuery = notesSearch.value.trim().toLowerCase();
  renderNotes();
});
