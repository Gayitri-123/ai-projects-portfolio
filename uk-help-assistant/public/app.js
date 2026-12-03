const chat = document.getElementById("chat");
const form = document.getElementById("composer");
const input = document.getElementById("input");
const sendBtn = document.getElementById("send");
const languageSelect = document.getElementById("language");
const topics = document.getElementById("topics");

// Conversation lives only in this browser tab; the server keeps nothing.
let history = [];
let busy = false;

try {
  languageSelect.value = localStorage.getItem("uk-help-language") || "auto";
} catch {}
languageSelect.addEventListener("change", () => {
  try { localStorage.setItem("uk-help-language", languageSelect.value); } catch {}
});

function addBubble(role) {
  const el = document.createElement("div");
  el.className = `msg ${role}`;
  el.dir = "auto";
  chat.appendChild(el);
  return el;
}

// Minimal, safe markdown: escape HTML first, then add links, bold and lists.
function render(text) {
  const esc = text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return esc
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/^#{1,4} (.+)$/gm, "<strong>$1</strong>")
    .replace(/^(\s*)[-*] /gm, "$1• ");
}

async function ask(question) {
  if (busy || !question.trim()) return;
  busy = true;
  sendBtn.disabled = true;
  topics.hidden = true;

  history.push({ role: "user", content: question.trim() });
  addBubble("user").textContent = question.trim();

  const bubble = addBubble("assistant");
  const status = document.createElement("div");
  status.className = "status";
  status.textContent = "Thinking…";
  bubble.appendChild(status);
  const body = document.createElement("div");
  bubble.appendChild(body);

  let answer = "";
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: history, language: languageSelect.value }),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}));
      throw new Error(error || `Request failed (${res.status})`);
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const events = buffer.split("\n\n");
      buffer = events.pop();
      for (const raw of events) {
        if (!raw.startsWith("data: ")) continue;
        const event = JSON.parse(raw.slice(6));
        if (event.type === "status") {
          status.textContent = "Checking official sources…";
        } else if (event.type === "text") {
          status.textContent = "";
          answer += event.text;
          body.innerHTML = render(answer);
          chat.scrollTop = chat.scrollHeight;
        } else if (event.type === "sources" && event.sources.length) {
          const list = document.createElement("details");
          list.className = "sources";
          list.innerHTML = `<summary>Sources (${event.sources.length})</summary>`;
          for (const s of event.sources) {
            const a = document.createElement("a");
            a.href = s.url;
            a.target = "_blank";
            a.rel = "noopener";
            a.textContent = s.title;
            list.appendChild(a);
          }
          bubble.appendChild(list);
        } else if (event.type === "notice") {
          status.textContent = event.notice === "refusal"
            ? "I can't help with that request. For urgent help call NHS 111, or 999 in an emergency."
            : "The answer was cut short — ask me to continue.";
        } else if (event.type === "error") {
          throw new Error(event.error);
        }
      }
    }
    if (!status.textContent) status.remove();
    if (answer) history.push({ role: "assistant", content: answer });
    else history.pop();
  } catch (err) {
    status.textContent = err.message;
    bubble.classList.add("error");
    history.pop(); // drop the unanswered question so the user can retry
  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = input.value;
  input.value = "";
  ask(q);
});

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    form.requestSubmit();
  }
});

topics.addEventListener("click", (e) => {
  const q = e.target.closest("button")?.dataset.q;
  if (q) ask(q);
});

document.getElementById("reset").addEventListener("click", () => {
  if (busy) return;
  history = [];
  chat.querySelectorAll(".msg").forEach((m) => m.remove());
  topics.hidden = false;
});
