require('dotenv').config();

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'openai/gpt-oss-20b';

async function sendToGroq(messages) {
  if (!GROQ_API_KEY || GROQ_API_KEY.includes('your_actual')) {
    throw new Error('Missing GROQ_API_KEY. Add your real key to the .env file.');
  }

  const response = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature: 0.7,
      max_tokens: 2000
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Groq API error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}


async function sendLauncherToGroq(userText) {
  const LAUNCHER_SYSTEM_PROMPT = {
    role: 'system',
    content: `You are a command-generation assistant running on Ubuntu Linux (Wayland session). Given a user's plain-English request, respond with ONLY a JSON object, no markdown, no explanation outside the JSON, in this exact shape:
{"command": "<single shell command>", "sudo": <true or false>, "explanation": "<one short sentence describing what this does>"}

Rules:
- Use "xdg-open" for opening files, folders, and URLs when no specific app is implied.
- Use common Ubuntu binaries directly when the app is named (e.g. "code --new-window" for VS Code, "google-chrome-stable" or "firefox" for browser, "nautilus" for file manager, "gnome-calculator" for calculator, "gnome-screenshot" for screenshots, "xfce4-terminal" for opening a terminal — this system does NOT have gnome-terminal installed).
- Set "sudo": true only if the command genuinely requires root privileges (package installs, system service changes, etc). Prefix the command itself with "sudo " in that case.
- Never generate destructive commands (no rm -rf on root paths, no disk formatting, no fork bombs).
- If the request has multiple sequential steps (e.g. "create a folder and then copy X into it"), chain them in ONE command string using && so they run in order, e.g. "mkdir -p ~/foo && cp -r ~/bar ~/foo/". Always use ~ for home directory paths unless an absolute path is given.
- If the request is ambiguous or impossible, set "command" to an empty string and explain why in "explanation".`
  };

  if (!GROQ_API_KEY || GROQ_API_KEY.includes('your_actual')) {
    throw new Error('Missing GROQ_API_KEY. Add your real key to the .env file.');
  }

  const response = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [LAUNCHER_SYSTEM_PROMPT, { role: 'user', content: userText }],
      temperature: 0.2,
      max_tokens: 300,
      response_format: { type: 'json_object' }
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Groq API error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  const raw = data.choices[0].message.content;
  return JSON.parse(raw);
}

module.exports = { sendToGroq, sendLauncherToGroq };
