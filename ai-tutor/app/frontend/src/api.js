const JSON_HEADERS = { "Content-Type": "application/json" };

async function request(url, options = {}) {
  const res = await fetch(url, options);
  let data;
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await res.json();
  } else {
    const text = await res.text();
    data = { detail: text || res.statusText };
  }
  if (!res.ok) {
    throw new Error(data?.detail || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchHealth() {
  return request("/api/health");
}

export function fetchLearners() {
  return request("/api/learners");
}

export function createLearner(name, goal) {
  return request("/api/learners", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ name, goal }),
  });
}

export function fetchProfile(learnerId, sessionId = null) {
  const params = new URLSearchParams();
  if (sessionId) params.set("session_id", sessionId);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return request(`/api/profile/${encodeURIComponent(learnerId)}${qs}`);
}

export function patchProfile(learnerId, payload) {
  return request(`/api/profile/${encodeURIComponent(learnerId)}`, {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
}

export function deleteLearner(learnerId) {
  return request(`/api/profile/${encodeURIComponent(learnerId)}`, {
    method: "DELETE",
  });
}

export function createSession(learnerId, title = "New study session") {
  return request("/api/sessions", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ learner_id: learnerId, title }),
  });
}

export function deleteSession(sessionId) {
  return request(`/api/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
}

export function sendChat(learnerId, sessionId, message) {
  return request("/api/chat", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      learner_id: learnerId,
      session_id: sessionId || undefined,
      message,
    }),
  });
}

export function sendChatMedia(learnerId, sessionId, message, url = "", file = null) {
  const form = new FormData();
  form.append("learner_id", learnerId);
  if (sessionId) form.append("session_id", sessionId);
  form.append("message", message || "");
  if (url) form.append("url", url);
  if (file) form.append("file", file);
  return request("/api/chat-media", {
    method: "POST",
    body: form,
  });
}

export function clearHistory(learnerId) {
  return request(`/api/history/${encodeURIComponent(learnerId)}`, {
    method: "DELETE",
  });
}
