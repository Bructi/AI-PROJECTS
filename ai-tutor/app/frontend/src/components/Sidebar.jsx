import { useState } from "react";
import { Flame, Plus, Trash2, X, Check, MessageSquare, Sparkles } from "lucide-react";

export default function Sidebar({
  open,
  modelName,
  learners,
  activeLearnerId,
  profile,
  sessions,
  activeSessionId,
  onSelectLearner,
  onCreateLearner,
  onDeleteLearner,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onSavePrompt,
}) {
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newGoal, setNewGoal] = useState("");
  const [editingPrompt, setEditingPrompt] = useState(null);
  const [promptSaved, setPromptSaved] = useState(false);

  const promptDraft =
    editingPrompt !== null && editingPrompt.learnerId === activeLearnerId
      ? editingPrompt.value
      : profile?.system_prompt || "";

  if (!open) return null;

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await onCreateLearner(newName.trim(), newGoal.trim() || "Master core concepts deeply");
    setNewName("");
    setNewGoal("");
    setShowNewForm(false);
  };

  const handleSavePrompt = async () => {
    await onSavePrompt(promptDraft);
    setEditingPrompt(null);
    setPromptSaved(true);
    setTimeout(() => setPromptSaved(false), 1800);
  };

  const masteryEntries = Object.entries(profile?.topic_mastery || {});
  const strengths = profile?.strengths || [];
  const weakAreas = profile?.weak_areas || [];

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-r border-white/15 bg-[#121f18]/78 text-[#f4f1ea] backdrop-blur-xl shadow-2xl select-none">
      {/* Brand Header */}
      <div className="flex items-center gap-3 border-b border-white/12 px-4 py-3.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d96b27] text-[#fbf8f1] shadow-sm">
          <Flame className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-lg font-bold leading-tight tracking-tight text-[#fbf8f1]">
            LearnLoop
          </h1>
          <p className="truncate font-mono text-[11px] text-[#a7b8ad]">
            {modelName || "gemini-2.5-flash"}
          </p>
        </div>
      </div>

      {/* Scrollable Memory & Session Content */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Learner Profile */}
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
              Learner profile
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNewForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-[#f09d63] hover:bg-[#263b2f] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
              {learners.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteLearner(activeLearnerId)}
                  title="Delete active profile"
                  className="inline-flex items-center rounded-md p-1 text-[#a7b8ad] hover:bg-[#3a2623] hover:text-[#f28b82] transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <select
            aria-label="Select learner profile"
            value={activeLearnerId || ""}
            onChange={(e) => onSelectLearner(e.target.value)}
            className="w-full rounded-lg border border-[#324a3c] bg-[#14211a] px-3 py-2 text-sm text-[#f4f1ea] focus:border-[#d96b27] focus:outline-none"
          >
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>

          {showNewForm && (
            <form
              onSubmit={handleCreateSubmit}
              className="mt-2.5 space-y-2 rounded-xl border border-[#324a3c] bg-[#14211a] p-2.5"
            >
              <input
                type="text"
                placeholder="Learner name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-md border border-[#324a3c] bg-[#1c2c23] px-2.5 py-1.5 text-xs text-[#f4f1ea] placeholder-[#7d9184] focus:border-[#d96b27] focus:outline-none"
                autoFocus
              />
              <input
                type="text"
                placeholder="Learning goal (optional)"
                value={newGoal}
                onChange={(e) => setNewGoal(e.target.value)}
                className="w-full rounded-md border border-[#324a3c] bg-[#1c2c23] px-2.5 py-1.5 text-xs text-[#f4f1ea] placeholder-[#7d9184] focus:border-[#d96b27] focus:outline-none"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="rounded-md px-2 py-1 text-xs text-[#a7b8ad] hover:bg-[#263b2f] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-[#d96b27] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#c45d1e] cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Conversation History */}
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
              Conversation history
            </span>
            <button
              type="button"
              onClick={onNewSession}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-[#f09d63] hover:bg-[#263b2f] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New chat
            </button>
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
            {sessions.length === 0 ? (
              <p className="text-xs italic text-[#7d9184]">No sessions yet.</p>
            ) : (
              sessions.map((s) => {
                const isActive = s.id === activeSessionId;
                return (
                  <div
                    key={s.id}
                    className={`group flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                      isActive
                        ? "bg-[#2a4033] text-[#fbf8f1] ring-1 ring-[#d96b27]/50"
                        : "text-[#c4d1c9] hover:bg-[#23362b]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSession(s.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#8ca395]" />
                      <span className="truncate">{s.title || "Study session"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSession(s.id);
                      }}
                      title="Delete session"
                      className="rounded p-0.5 text-[#8ca395] opacity-0 transition-opacity hover:bg-[#3a2623] hover:text-[#f28b82] group-hover:opacity-100 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Learning Goal & Style */}
        <section className="space-y-3 border-t border-[#2b3f33] pt-3.5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
              Learning goal
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#eae6dc]">
              {profile?.goal || "Master core concepts deeply"}
            </p>
          </div>
          <div>
            <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
              <Sparkles className="h-3 w-3 text-[#f09d63]" />
              Detected learning style
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#eae6dc]">
              {profile?.learning_style || "Adaptive explanations with quick checks"}
            </p>
          </div>
        </section>

        {/* Strengths & Focus Areas */}
        <section className="space-y-3 border-t border-[#2b3f33] pt-3.5">
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
              Strengths
            </div>
            {strengths.length === 0 ? (
              <p className="text-xs italic text-[#7d9184]">None detected yet</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {strengths.map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-[#4b7558] bg-[#243c2e] px-2.5 py-0.5 text-[11px] font-medium text-[#b8dfc4]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
              Focus areas
            </div>
            {weakAreas.length === 0 ? (
              <p className="text-xs italic text-[#7d9184]">None detected yet</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {weakAreas.map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-[#d96b27]/60 bg-[#3a271c] px-2.5 py-0.5 text-[11px] font-medium text-[#f5be98]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Topic Mastery */}
        <section className="border-t border-[#2b3f33] pt-3.5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
            Topic mastery
          </div>
          {masteryEntries.length === 0 ? (
            <p className="text-xs italic text-[#7d9184]">Ask a question to start tracking</p>
          ) : (
            <div className="space-y-2.5">
              {masteryEntries.map(([topic, score]) => {
                const pct = Math.max(0, Math.min(100, Number(score) || 0));
                return (
                  <div key={topic}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="truncate pr-2 text-[#eae6dc]">{topic}</span>
                      <span className="font-mono text-[11px] text-[#a7b8ad]">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#14211a]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#4b7558] to-[#74b587] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Self-updating Tutor Prompt */}
        <section className="border-t border-[#2b3f33] pt-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a7b8ad]">
              Self-updating tutor prompt
            </span>
            <button
              type="button"
              onClick={handleSavePrompt}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-[#f09d63] hover:bg-[#263b2f] transition-colors cursor-pointer"
            >
              {promptSaved ? (
                <>
                  <Check className="h-3 w-3 text-[#74b587]" />
                  <span className="text-[#74b587]">Saved</span>
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
          <textarea
            rows={4}
            value={promptDraft}
            onChange={(e) =>
              setEditingPrompt({ learnerId: activeLearnerId, value: e.target.value })
            }
            className="w-full resize-y rounded-lg border border-[#324a3c] bg-[#14211a] p-2.5 font-mono text-[11px] leading-relaxed text-[#eae6dc] focus:border-[#d96b27] focus:outline-none"
          />
          <p className="mt-1 text-[11px] leading-snug text-[#8ca395]">
            Rewrites automatically as the tutor learns how you study best.
          </p>
        </section>
      </div>
    </aside>
  );
}
