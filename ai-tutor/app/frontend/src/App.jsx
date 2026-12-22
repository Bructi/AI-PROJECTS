import { useCallback, useEffect, useState } from "react";
import {
  fetchHealth,
  fetchLearners,
  createLearner,
  fetchProfile,
  patchProfile,
  deleteLearner,
  createSession,
  deleteSession,
  sendChat,
  sendChatMedia,
  clearHistory,
} from "./api";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import TutorChat from "./components/TutorChat";
import FlashcardDeck from "./components/FlashcardDeck";
import StudyDashboard from "./components/StudyDashboard";

const STORAGE_LEARNER = "learnloop_active_learner";
const STORAGE_SESSION = "learnloop_active_session";
const STORAGE_XP = "learnloop_xp";

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeView, setActiveView] = useState("chat");
  const [modelName, setModelName] = useState("gemini-2.5-flash");

  const [learners, setLearners] = useState([]);
  const [activeLearnerId, setActiveLearnerId] = useState(
    () => localStorage.getItem(STORAGE_LEARNER) || ""
  );
  const [profile, setProfile] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(
    () => localStorage.getItem(STORAGE_SESSION) || ""
  );
  const [history, setHistory] = useState([]);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [xp, setXp] = useState(() => Number(localStorage.getItem(STORAGE_XP) || 0));

  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState(null);

  const awardXp = useCallback((amount) => {
    setXp((prev) => {
      const next = prev + amount;
      localStorage.setItem(STORAGE_XP, String(next));
      return next;
    });
  }, []);

  const loadLearnerState = useCallback(async (learnerId, sessionId = null) => {
    if (!learnerId) return;
    try {
      const data = await fetchProfile(learnerId, sessionId);
      setProfile(data.profile);
      setSessions(data.sessions || []);
      const resolvedSession = data.active_session_id || "";
      setActiveSessionId(resolvedSession);
      setHistory(data.history || []);
      localStorage.setItem(STORAGE_LEARNER, learnerId);
      if (resolvedSession) {
        localStorage.setItem(STORAGE_SESSION, resolvedSession);
      } else {
        localStorage.removeItem(STORAGE_SESSION);
      }
    } catch (err) {
      setError(err.message || "Failed to load learner profile.");
    }
  }, []);

  // Initial bootstrap
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [healthRes, learnersRes] = await Promise.all([
          fetchHealth().catch(() => ({})),
          fetchLearners(),
        ]);
        if (!mounted) return;
        if (healthRes?.model) setModelName(healthRes.model);
        const list = learnersRes?.learners || [];
        setLearners(list);
        if (list.length > 0) {
          const savedId = localStorage.getItem(STORAGE_LEARNER);
          const valid = list.find((l) => l.id === savedId) ? savedId : list[0].id;
          setActiveLearnerId(valid);
          const savedSession = localStorage.getItem(STORAGE_SESSION);
          await loadLearnerState(valid, savedSession || null);
        }
      } catch (err) {
        if (mounted) setError(err.message || "Unable to connect to LearnLoop backend.");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadLearnerState]);

  // Pomodoro timer tick
  useEffect(() => {
    if (!focusRunning) return;
    const id = setInterval(() => {
      setFocusSeconds((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          awardXp(25);
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [focusRunning, awardXp]);

  const handleSelectLearner = async (learnerId) => {
    setActiveLearnerId(learnerId);
    setError("");
    await loadLearnerState(learnerId, null);
  };

  const handleCreateLearner = async (name, goal) => {
    try {
      const res = await createLearner(name, goal);
      const created = res.profile;
      const learnersRes = await fetchLearners();
      setLearners(learnersRes.learners || []);
      setActiveLearnerId(created.id);
      await loadLearnerState(created.id, null);
    } catch (err) {
      setError(err.message || "Could not create profile.");
    }
  };

  const handleDeleteLearner = async (learnerId) => {
    try {
      await deleteLearner(learnerId);
      const learnersRes = await fetchLearners();
      const list = learnersRes.learners || [];
      setLearners(list);
      if (list.length > 0) {
        setActiveLearnerId(list[0].id);
        await loadLearnerState(list[0].id, null);
      }
    } catch (err) {
      setError(err.message || "Could not delete profile.");
    }
  };

  const handleSelectSession = async (sessionId) => {
    setActiveSessionId(sessionId);
    await loadLearnerState(activeLearnerId, sessionId);
  };

  const handleNewSession = async () => {
    if (!activeLearnerId) return;
    try {
      const res = await createSession(activeLearnerId, "New study session");
      const newId = res.session?.id;
      await loadLearnerState(activeLearnerId, newId);
      setActiveView("chat");
    } catch (err) {
      setError(err.message || "Could not create session.");
    }
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await deleteSession(sessionId);
      const nextSession = sessionId === activeSessionId ? null : activeSessionId;
      await loadLearnerState(activeLearnerId, nextSession);
    } catch (err) {
      setError(err.message || "Could not delete session.");
    }
  };

  const handleSavePrompt = async (systemPrompt) => {
    if (!activeLearnerId) return;
    try {
      const res = await patchProfile(activeLearnerId, { system_prompt: systemPrompt });
      setProfile(res.profile);
    } catch (err) {
      setError(err.message || "Could not save prompt.");
    }
  };

  const handleSendMessage = async (message, url = "", file = null) => {
    if (!activeLearnerId) return;
    setError("");
    const displayLabel = [
      file ? `[Attached: ${file.name}]` : "",
      url ? `[Link: ${url}]` : "",
      message,
    ]
      .filter(Boolean)
      .join(" ");

    setHistory((prev) => [...prev, { role: "user", content: displayLabel }]);
    setSending(true);

    try {
      const res =
        file || url
          ? await sendChatMedia(activeLearnerId, activeSessionId, message, url, file)
          : await sendChat(activeLearnerId, activeSessionId, message);

      if (res.session_id) {
        setActiveSessionId(res.session_id);
        localStorage.setItem(STORAGE_SESSION, res.session_id);
      }
      if (res.profile) {
        setProfile(res.profile);
      }

      setHistory((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          memory_note: res.memory_note,
          flashcards: res.flashcards || [],
          quiz: res.quiz || null,
          mermaid_diagram: res.mermaid_diagram || null,
        },
      ]);

      awardXp(10);

      // Refresh session list so auto-generated titles appear
      const refreshed = await fetchProfile(activeLearnerId, res.session_id || activeSessionId);
      setSessions(refreshed.sessions || []);
    } catch (err) {
      setError(err.message || "Failed to get a response from the tutor.");
      setHistory((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (!activeLearnerId) return;
    try {
      await clearHistory(activeLearnerId);
      await loadLearnerState(activeLearnerId, null);
    } catch (err) {
      setError(err.message || "Could not clear chat.");
    }
  };

  const handleExportMd = () => {
    if (history.length === 0) return;
    const lines = [
      `# LearnLoop Study Notes — ${profile?.name || "Learner"}`,
      `Goal: ${profile?.goal || ""}`,
      "",
    ];
    for (const m of history) {
      lines.push(m.role === "user" ? `### You\n${m.content}\n` : `### LearnLoop\n${m.content}\n`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `learnloop-${(profile?.name || "notes").toLowerCase().replace(/\s+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleToggleSpeak = (idx, text) => {
    if (!("speechSynthesis" in window)) return;
    if (speakingIdx === idx) {
      window.speechSynthesis.cancel();
      setSpeakingIdx(null);
      return;
    }
    window.speechSynthesis.cancel();
    const clean = (text || "").replace(/[#*`_$]/g, " ");
    const utter = new SpeechSynthesisUtterance(clean);
    utter.onend = () => setSpeakingIdx(null);
    utter.onerror = () => setSpeakingIdx(null);
    setSpeakingIdx(idx);
    window.speechSynthesis.speak(utter);
  };

  const handlePracticeTopic = (prompt) => {
    setActiveView("chat");
    handleSendMessage(prompt, "", null);
  };

  return (
    <div
      className="relative flex h-screen w-screen overflow-hidden bg-[#14211a] bg-cover bg-center"
      style={{ backgroundImage: "url('/camp-bg.jpg')" }}
    >
      {/* Subtle warm forest vignette overlay for crisp frosted glass contrast */}
      <div className="pointer-events-none absolute inset-0 bg-[#0f1a14]/30" />

      <div className="relative z-10 flex h-full w-full overflow-hidden">
        <Sidebar
          open={sidebarOpen}
          modelName={modelName}
          learners={learners}
          activeLearnerId={activeLearnerId}
          profile={profile}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectLearner={handleSelectLearner}
          onCreateLearner={handleCreateLearner}
          onDeleteLearner={handleDeleteLearner}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          onDeleteSession={handleDeleteSession}
          onSavePrompt={handleSavePrompt}
        />

        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          <TopBar
            sidebarOpen={sidebarOpen}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            activeView={activeView}
            onChangeView={setActiveView}
            profile={profile}
            xp={xp}
            focusSeconds={focusSeconds}
            focusRunning={focusRunning}
            onToggleFocus={() => setFocusRunning((r) => !r)}
            onResetFocus={() => {
              setFocusRunning(false);
              setFocusSeconds(25 * 60);
            }}
            onExportMd={handleExportMd}
            onClearChat={handleClearChat}
            hasMessages={history.length > 0}
          />

          {activeView === "chat" && (
            <TutorChat
              history={history}
              sending={sending}
              error={error}
              onDismissError={() => setError("")}
              onSendMessage={handleSendMessage}
              onAwardXp={awardXp}
              speakingIdx={speakingIdx}
              onToggleSpeak={handleToggleSpeak}
            />
          )}

          {activeView === "deck" && (
            <FlashcardDeck
              history={history}
              onAwardXp={awardXp}
              onGoToChat={() => setActiveView("chat")}
            />
          )}

          {activeView === "dashboard" && (
            <StudyDashboard
              profile={profile}
              history={history}
              xp={xp}
              onPracticeTopic={handlePracticeTopic}
            />
          )}
          </div>
        </main>
      </div>
    </div>
  );
}
