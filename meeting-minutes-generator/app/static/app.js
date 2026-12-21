const tabAudio = document.getElementById("tab-audio");
const tabUrl = document.getElementById("tab-url");
const tabMic = document.getElementById("tab-mic");
const tabText = document.getElementById("tab-text");
const paneAudio = document.getElementById("pane-audio");
const paneUrl = document.getElementById("pane-url");
const paneMic = document.getElementById("pane-mic");
const paneText = document.getElementById("pane-text");
const urlInput = document.getElementById("url-input");

const dropzone = document.getElementById("dropzone");
const dropzoneEmpty = document.getElementById("dropzone-empty");
const audioInput = document.getElementById("audio-input");
const browseBtn = document.getElementById("browse-btn");
const replaceAudioBtn = document.getElementById("replace-audio-btn");
const audioPreview = document.getElementById("audio-preview");
const audioName = document.getElementById("audio-name");
const audioPlayer = document.getElementById("audio-player");
const videoPlayer = document.getElementById("video-player");

const micTimerEl = document.getElementById("mic-timer");
const micStatusEl = document.getElementById("mic-status");
const startMicBtn = document.getElementById("start-mic-btn");
const stopMicBtn = document.getElementById("stop-mic-btn");

const transcriptInput = document.getElementById("transcript-input");
const modeSelect = document.getElementById("mode-select");
const contextInput = document.getElementById("context-input");
const generateBtn = document.getElementById("generate-btn");
const clearBtn = document.getElementById("clear-btn");
const errorBanner = document.getElementById("error-banner");

const modelBadge = document.getElementById("model-badge");
const modelNameEl = document.getElementById("model-name");

const emptyState = document.getElementById("empty-state");
const loadingState = document.getElementById("loading-state");
const briefResult = document.getElementById("brief-result");
const exportActions = document.getElementById("export-actions");

const briefTitle = document.getElementById("brief-title");
const briefMode = document.getElementById("brief-mode");
const briefDate = document.getElementById("brief-date");
const briefAttendees = document.getElementById("brief-attendees");
const briefSummary = document.getElementById("brief-summary");

const notesSection = document.getElementById("notes-section");
const studyNotesBody = document.getElementById("study-notes-body");
const conceptsSection = document.getElementById("concepts-section");
const conceptsGrid = document.getElementById("concepts-grid");
const diagramSection = document.getElementById("diagram-section");
const mermaidWrap = document.getElementById("mermaid-wrap");
const flashcardsSection = document.getElementById("flashcards-section");
const flashcardsGrid = document.getElementById("flashcards-grid");
const quizSection = document.getElementById("quiz-section");
const quizList = document.getElementById("quiz-list");

const decisionsSection = document.getElementById("decisions-section");
const decisionsList = document.getElementById("decisions-list");
const actionsSection = document.getElementById("actions-section");
const actionsBody = document.getElementById("actions-body");
const topicsSection = document.getElementById("topics-section");
const topicsList = document.getElementById("topics-list");
const questionsSection = document.getElementById("questions-section");
const questionsList = document.getElementById("questions-list");
const correctionsSection = document.getElementById("corrections-section");
const correctionsList = document.getElementById("corrections-list");
const transcriptDetails = document.getElementById("transcript-details");
const briefTranscript = document.getElementById("brief-transcript");

const viewBriefBtn = document.getElementById("view-brief-btn");
const viewChatBtn = document.getElementById("view-chat-btn");
const chatPanel = document.getElementById("chat-panel");
const chatMessages = document.getElementById("chat-messages");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const chatSendBtn = document.getElementById("chat-send-btn");
const chatSuggestions = document.getElementById("chat-suggestions");

const copyMdBtn = document.getElementById("copy-md-btn");
const downloadMdBtn = document.getElementById("download-md-btn");
const downloadJsonBtn = document.getElementById("download-json-btn");

let activeTab = "audio";
let selectedMedia = null;
let currentMinutes = null;
let chatHistory = [];
let mediaRecorder = null;
let micStream = null;
let recordedChunks = [];
let timerInterval = null;
let recordingSeconds = 0;

if (window.mermaid) {
  window.mermaid.initialize({ startOnLoad: false, theme: "neutral" });
}

function renderMarkdownInto(el, mdText) {
  const raw = String(mdText || "");
  if (window.marked && window.DOMPurify) {
    const html = window.marked.parse(raw, { breaks: true, gfm: true });
    el.innerHTML = window.DOMPurify.sanitize(html);
  } else {
    el.textContent = raw;
  }
}

async function loadHealth() {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) throw new Error();
    const data = await res.json();
    modelNameEl.textContent = data.model || "Ready";
    modelBadge.classList.add("ready");
  } catch {
    modelNameEl.textContent = "Server offline";
    modelBadge.classList.add("error");
  }
}

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.hidden = false;
}

function clearError() {
  errorBanner.textContent = "";
  errorBanner.hidden = true;
}

function switchTab(tab) {
  activeTab = tab;
  clearError();
  const map = {
    audio: [tabAudio, paneAudio],
    url: [tabUrl, paneUrl],
    mic: [tabMic, paneMic],
    text: [tabText, paneText],
  };
  for (const [key, [btn, pane]] of Object.entries(map)) {
    const on = key === tab;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
    pane.hidden = !on;
  }
}

function setMediaFile(file) {
  clearError();
  if (!file) return;
  selectedMedia = file;
  const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
  audioName.textContent = `${file.name} (${sizeMb} MB)`;

  const url = URL.createObjectURL(file);
  const isVideo =
    (file.type && file.type.startsWith("video/")) ||
    /\.(mp4|mkv|mov|avi|webm)$/i.test(file.name);

  if (isVideo) {
    audioPlayer.hidden = true;
    audioPlayer.removeAttribute("src");
    videoPlayer.src = url;
    videoPlayer.hidden = false;
  } else {
    videoPlayer.hidden = true;
    videoPlayer.removeAttribute("src");
    audioPlayer.src = url;
    audioPlayer.hidden = false;
  }

  dropzoneEmpty.hidden = true;
  audioPreview.hidden = false;
  dropzone.classList.add("has-file");
}

function resetAll() {
  selectedMedia = null;
  currentMinutes = null;
  chatHistory = [];
  audioInput.value = "";
  urlInput.value = "";
  audioPlayer.removeAttribute("src");
  videoPlayer.removeAttribute("src");
  audioPlayer.hidden = true;
  videoPlayer.hidden = true;
  transcriptInput.value = "";
  contextInput.value = "";
  dropzoneEmpty.hidden = false;
  audioPreview.hidden = true;
  dropzone.classList.remove("has-file");
  clearError();
  emptyState.hidden = false;
  loadingState.hidden = true;
  briefResult.hidden = true;
  chatPanel.hidden = true;
  exportActions.hidden = true;
  chatMessages.innerHTML = "";
}

function switchOutputView(view) {
  const isChat = view === "chat";
  viewBriefBtn.classList.toggle("active", !isChat);
  viewBriefBtn.setAttribute("aria-selected", String(!isChat));
  viewChatBtn.classList.toggle("active", isChat);
  viewChatBtn.setAttribute("aria-selected", String(isChat));
  briefResult.hidden = isChat;
  chatPanel.hidden = !isChat;
}

async function renderMermaid(diagramCode) {
  if (!diagramCode || !diagramCode.trim()) {
    diagramSection.hidden = true;
    mermaidWrap.innerHTML = "";
    return;
  }
  diagramSection.hidden = false;
  if (!window.mermaid) {
    mermaidWrap.textContent = diagramCode;
    return;
  }
  try {
    const id = `mermaid-${Date.now()}`;
    const { svg } = await window.mermaid.render(id, diagramCode.trim());
    mermaidWrap.innerHTML = svg;
  } catch {
    const pre = document.createElement("pre");
    pre.className = "transcript-pre";
    pre.textContent = diagramCode;
    mermaidWrap.innerHTML = "";
    mermaidWrap.appendChild(pre);
  }
}

function toMarkdown(m) {
  const lines = [`# ${m.title || "Smart Notes"}`];
  if (m.date) lines.push(`**Date:** ${m.date}`);
  if (m.attendees && m.attendees.length) lines.push(`**Speakers/Attendees:** ${m.attendees.join(", ")}`);
  lines.push("", "## Summary", m.summary || "—");

  if (m.study_notes) {
    lines.push("", "## Study Notes", m.study_notes);
  }
  if (m.key_concepts && m.key_concepts.length) {
    lines.push("", "## Key Concepts", ...m.key_concepts.map((c) => `- **${c.term}:** ${c.explanation}`));
  }
  if (m.key_decisions && m.key_decisions.length) {
    lines.push("", "## Key Takeaways & Decisions", ...m.key_decisions.map((d) => `- ${d}`));
  }
  if (m.action_items && m.action_items.length) {
    lines.push("", "## Action Items", "| Owner | Task | Due | Priority |", "| --- | --- | --- | --- |");
    for (const a of m.action_items) {
      lines.push(`| ${a.owner} | ${a.task} | ${a.due_date || "—"} | ${a.priority} |`);
    }
  }
  if (m.flashcards && m.flashcards.length) {
    lines.push("", "## Flashcards", ...m.flashcards.map((f) => `- **Q:** ${f.front} — **A:** ${f.back}`));
  }
  if (m.mermaid_diagram) {
    lines.push("", "## Concept & Flow Map", "```mermaid", m.mermaid_diagram, "```");
  }
  if (m.transcript) {
    lines.push("", "## Transcript", m.transcript);
  }
  return lines.join("\n");
}

function renderMinutes(m) {
  currentMinutes = m;
  chatHistory = [];
  chatMessages.innerHTML = "";
  appendChatMessage("assistant", `Ready — ask me anything about **${m.title || "this content"}**.`);
  switchOutputView("brief");

  briefTitle.textContent = m.title || "Smart Notes";
  if (m.mode) {
    briefMode.textContent = m.mode === "study" ? "Study Notes" : "Meeting Brief";
    briefMode.hidden = false;
  } else {
    briefMode.hidden = true;
  }

  if (m.date) {
    briefDate.textContent = m.date;
    briefDate.hidden = false;
  } else {
    briefDate.hidden = true;
  }

  briefAttendees.innerHTML = "";
  for (const person of m.attendees || []) {
    const pill = document.createElement("span");
    pill.className = "attendee-pill";
    pill.textContent = person;
    briefAttendees.appendChild(pill);
  }

  briefSummary.textContent = m.summary || "No summary generated.";

  if (m.study_notes && m.study_notes.trim()) {
    notesSection.hidden = false;
    renderMarkdownInto(studyNotesBody, m.study_notes);
  } else {
    notesSection.hidden = true;
    studyNotesBody.innerHTML = "";
  }

  conceptsGrid.innerHTML = "";
  const concepts = m.key_concepts || [];
  conceptsSection.hidden = concepts.length === 0;
  for (const c of concepts) {
    const card = document.createElement("div");
    card.className = "concept-card";
    const term = document.createElement("div");
    term.className = "concept-term";
    term.textContent = c.term;
    const desc = document.createElement("div");
    desc.className = "concept-desc";
    desc.textContent = c.explanation;
    card.append(term, desc);
    conceptsGrid.appendChild(card);
  }

  renderMermaid(m.mermaid_diagram || "");

  flashcardsGrid.innerHTML = "";
  const cards = m.flashcards || [];
  flashcardsSection.hidden = cards.length === 0;
  for (const fc of cards) {
    const el = document.createElement("div");
    el.className = "flashcard";
    el.tabIndex = 0;
    let flipped = false;
    const label = document.createElement("div");
    label.className = "flashcard-label";
    label.textContent = "QUESTION";
    const body = document.createElement("div");
    body.className = "flashcard-text";
    body.textContent = fc.front;
    el.append(label, body);

    const toggle = () => {
      flipped = !flipped;
      el.classList.toggle("flipped", flipped);
      label.textContent = flipped ? "ANSWER" : "QUESTION";
      body.textContent = flipped ? fc.back : fc.front;
    };
    el.addEventListener("click", toggle);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggle();
      }
    });
    flashcardsGrid.appendChild(el);
  }

  quizList.innerHTML = "";
  const quiz = m.quiz || [];
  quizSection.hidden = quiz.length === 0;
  quiz.forEach((q, idx) => {
    const qCard = document.createElement("div");
    qCard.className = "quiz-card";
    const qTitle = document.createElement("div");
    qTitle.className = "quiz-q";
    qTitle.textContent = `${idx + 1}. ${q.question}`;

    const optsWrap = document.createElement("div");
    optsWrap.className = "quiz-options";
    const exp = document.createElement("div");
    exp.className = "quiz-exp";
    exp.hidden = true;

    for (const opt of q.options || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-opt";
      btn.textContent = opt;
      btn.addEventListener("click", () => {
        for (const b of optsWrap.querySelectorAll(".quiz-opt")) {
          b.disabled = true;
          if (b.textContent === q.answer) b.classList.add("correct");
        }
        if (opt !== q.answer) btn.classList.add("wrong");
        if (q.explanation) {
          exp.textContent = q.explanation;
          exp.hidden = false;
        }
      });
      optsWrap.appendChild(btn);
    }
    qCard.append(qTitle, optsWrap, exp);
    quizList.appendChild(qCard);
  });

  decisionsList.innerHTML = "";
  const decisions = m.key_decisions || [];
  decisionsSection.hidden = decisions.length === 0;
  for (const d of decisions) {
    const li = document.createElement("li");
    li.textContent = d;
    decisionsList.appendChild(li);
  }

  actionsBody.innerHTML = "";
  const actions = m.action_items || [];
  actionsSection.hidden = actions.length === 0;
  for (const item of actions) {
    const tr = document.createElement("tr");
    const ownerTd = document.createElement("td");
    ownerTd.textContent = item.owner || "Unassigned";
    const taskTd = document.createElement("td");
    taskTd.textContent = item.task;
    const dueTd = document.createElement("td");
    dueTd.textContent = item.due_date || "—";
    const prioTd = document.createElement("td");
    const prioBadge = document.createElement("span");
    const isHigh = String(item.priority || "").toLowerCase() === "high";
    prioBadge.className = `priority-pill${isHigh ? " high" : ""}`;
    prioBadge.textContent = item.priority || "Normal";
    prioTd.appendChild(prioBadge);
    tr.append(ownerTd, taskTd, dueTd, prioTd);
    actionsBody.appendChild(tr);
  }

  topicsList.innerHTML = "";
  const topics = m.discussion_points || [];
  topicsSection.hidden = topics.length === 0;
  for (const t of topics) {
    const li = document.createElement("li");
    li.textContent = t;
    topicsList.appendChild(li);
  }

  questionsList.innerHTML = "";
  const questions = m.open_questions || [];
  questionsSection.hidden = questions.length === 0;
  for (const q of questions) {
    const li = document.createElement("li");
    li.textContent = q;
    questionsList.appendChild(li);
  }

  correctionsList.innerHTML = "";
  const corrections = m.corrections || [];
  correctionsSection.hidden = corrections.length === 0;
  for (const c of corrections) {
    const li = document.createElement("li");
    li.textContent = c;
    correctionsList.appendChild(li);
  }

  if (m.transcript) {
    briefTranscript.textContent = m.transcript;
    transcriptDetails.hidden = false;
  } else {
    transcriptDetails.hidden = true;
  }

  emptyState.hidden = true;
  loadingState.hidden = true;
  briefResult.hidden = false;
  exportActions.hidden = false;
}

async function generateMinutes() {
  clearError();
  const formData = new FormData();
  formData.append("context", contextInput.value.trim());
  formData.append("mode", modeSelect.value);

  if (activeTab === "text") {
    const txt = transcriptInput.value.trim();
    if (!txt) {
      showError("Paste a transcript or lecture notes before generating.");
      return;
    }
    formData.append("transcript", txt);
  } else if (activeTab === "url") {
    const link = urlInput.value.trim();
    if (!link) {
      showError("Paste a YouTube, video/audio, or webpage URL first.");
      return;
    }
    formData.append("url", link);
  } else {
    if (!selectedMedia) {
      showError("Choose a video/audio file or record audio first.");
      return;
    }
    formData.append("file", selectedMedia);
  }

  generateBtn.disabled = true;
  generateBtn.textContent = "Generating...";
  emptyState.hidden = true;
  briefResult.hidden = true;
  chatPanel.hidden = true;
  exportActions.hidden = true;
  loadingState.hidden = false;

  try {
    const res = await fetch("/api/generate", { method: "POST", body: formData });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.detail || "Generation failed.");
    renderMinutes(payload.minutes);
  } catch (err) {
    loadingState.hidden = true;
    emptyState.hidden = false;
    showError(err.message || "Could not generate smart notes.");
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "Generate smart notes";
  }
}

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

async function startMicRecording() {
  clearError();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showError("Microphone recording is unavailable in this browser context.");
    return;
  }
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordedChunks = [];
    mediaRecorder = new MediaRecorder(micStream);
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: "audio/webm" });
      const file = new File([blob], `recording-${Date.now()}.webm`, { type: "audio/webm" });
      for (const t of micStream.getTracks()) t.stop();
      micStream = null;
      setMediaFile(file);
      switchTab("audio");
      generateMinutes();
    };
    mediaRecorder.start();
    recordingSeconds = 0;
    micTimerEl.textContent = "00:00";
    timerInterval = setInterval(() => {
      recordingSeconds += 1;
      micTimerEl.textContent = formatTimer(recordingSeconds);
    }, 1000);
    micStatusEl.textContent = "Recording in progress...";
    startMicBtn.hidden = true;
    stopMicBtn.hidden = false;
  } catch {
    showError("Microphone permission denied or no microphone found.");
  }
}

function stopMicRecording() {
  clearInterval(timerInterval);
  startMicBtn.hidden = false;
  stopMicBtn.hidden = true;
  micStatusEl.textContent = "Ready to record from your microphone.";
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }
}

function appendChatMessage(role, text) {
  const div = document.createElement("div");
  div.className = `chat-msg ${role}`;
  if (role === "assistant") {
    div.classList.add("markdown-body");
    renderMarkdownInto(div, text);
  } else {
    div.textContent = text;
  }
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return div;
}

async function sendChatQuestion(questionText) {
  const q = questionText.trim();
  if (!q || !currentMinutes) return;

  appendChatMessage("user", q);
  chatInput.value = "";
  chatSendBtn.disabled = true;
  const thinkingEl = appendChatMessage("assistant", "_Thinking..._");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: q,
        minutes: currentMinutes,
        history: chatHistory,
      }),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.detail || "Chat failed.");
    renderMarkdownInto(thinkingEl, payload.answer);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    chatHistory.push({ role: "user", content: q });
    chatHistory.push({ role: "assistant", content: payload.answer });
  } catch (err) {
    thinkingEl.textContent = err.message || "Could not answer right now.";
  } finally {
    chatSendBtn.disabled = false;
    chatInput.focus();
  }
}

tabAudio.addEventListener("click", () => switchTab("audio"));
tabUrl.addEventListener("click", () => switchTab("url"));
tabMic.addEventListener("click", () => switchTab("mic"));
tabText.addEventListener("click", () => switchTab("text"));

browseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  audioInput.click();
});
replaceAudioBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  audioInput.click();
});
dropzone.addEventListener("click", () => {
  if (!selectedMedia) audioInput.click();
});
audioInput.addEventListener("change", () => {
  if (audioInput.files && audioInput.files[0]) setMediaFile(audioInput.files[0]);
});
dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("drag-over");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("drag-over");
  if (e.dataTransfer.files && e.dataTransfer.files[0]) setMediaFile(e.dataTransfer.files[0]);
});

startMicBtn.addEventListener("click", startMicRecording);
stopMicBtn.addEventListener("click", stopMicRecording);
generateBtn.addEventListener("click", generateMinutes);
clearBtn.addEventListener("click", resetAll);

copyMdBtn.addEventListener("click", async () => {
  if (!currentMinutes) return;
  await navigator.clipboard.writeText(toMarkdown(currentMinutes));
  copyMdBtn.textContent = "Copied";
  setTimeout(() => (copyMdBtn.textContent = "Copy Markdown"), 1500);
});

downloadMdBtn.addEventListener("click", () => {
  if (!currentMinutes) return;
  const blob = new Blob([toMarkdown(currentMinutes)], { type: "text/markdown;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(currentMinutes.title || "smart-notes").replace(/[^a-z0-9_-]/gi, "_").toLowerCase()}.md`;
  a.click();
  URL.revokeObjectURL(url);
});

downloadJsonBtn.addEventListener("click", () => {
  if (!currentMinutes) return;
  const blob = new Blob([JSON.stringify(currentMinutes, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(currentMinutes.title || "smart-notes").replace(/[^a-z0-9_-]/gi, "_").toLowerCase()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

viewBriefBtn.addEventListener("click", () => switchOutputView("brief"));
viewChatBtn.addEventListener("click", () => switchOutputView("chat"));
chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendChatQuestion(chatInput.value);
});
chatSuggestions.addEventListener("click", (e) => {
  const btn = e.target.closest(".chip-btn");
  if (btn && btn.dataset.q) {
    sendChatQuestion(btn.dataset.q);
  }
});

loadHealth();
