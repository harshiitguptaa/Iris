const messagesEl = document.getElementById('messages');
const welcomeEl = document.getElementById('welcome');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');

let hasStartedChat = false;

function ensureChatStarted() {
  if (!hasStartedChat) {
    hasStartedChat = true;
    welcomeEl.style.display = 'none';
  }
}

function appendMessage(role, htmlContent) {
  const bubble = document.createElement('div');
  bubble.className = `msg msg-${role}`;
  bubble.innerHTML = htmlContent;
  messagesEl.appendChild(bubble);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return bubble;
}

function appendTyping() {
  const bubble = document.createElement('div');
  bubble.className = 'msg msg-assistant msg-typing';
  bubble.innerHTML = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>';
  messagesEl.appendChild(bubble);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return bubble;
}

async function handleSend() {
  const text = chatInput.value.trim();
  if (!text) return;

  ensureChatStarted();
  messagesEl.innerHTML = ''; // clear previous response, show only the latest
  chatInput.value = '';
  chatInput.focus();

  const typingBubble = appendTyping();

  const result = await window.electronAPI.sendMessage(text);

  typingBubble.remove();

  if (result.ok) {
    appendMessage('assistant', window.renderMarkdown(result.text));
  } else {
    appendMessage('assistant', `<p class="error-text">⚠️ ${result.text}</p>`);
  }
}

sendBtn.addEventListener('click', handleSend);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
});
