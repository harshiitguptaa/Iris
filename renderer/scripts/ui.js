const panel = document.getElementById('panel');

window.electronAPI.onSlideIn(() => {
  panel.classList.remove('closed');
  requestAnimationFrame(() => panel.classList.add('open'));
  setTimeout(() => chatInput.focus(), 340);
});

window.electronAPI.onSlideOut(() => {
  panel.classList.remove('open');
});

// Pills and suggestion cards fill the input box and focus it
document.querySelectorAll('[data-fill]').forEach(el => {
  el.addEventListener('click', () => {
    chatInput.value = el.getAttribute('data-fill');
    chatInput.focus();
    const len = chatInput.value.length;
    chatInput.setSelectionRange(len, len);
  });
});

// Memory toggle
const memoryToggleBtn = document.getElementById('memoryToggle');

async function refreshMemoryUI() {
  const enabled = await window.electronAPI.getMemoryState();
  memoryToggleBtn.classList.toggle('active', enabled);
}

memoryToggleBtn.addEventListener('click', async () => {
  const enabled = await window.electronAPI.toggleMemory();
  memoryToggleBtn.classList.toggle('active', enabled);
});

refreshMemoryUI();
