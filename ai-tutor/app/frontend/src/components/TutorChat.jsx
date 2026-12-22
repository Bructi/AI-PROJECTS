import { useEffect, useRef, useState } from "react";
import {
  Send,
  Paperclip,
  Camera,
  Link2,
  X,
  Volume2,
  Square,
  RotateCw,
  CheckCircle2,
  XCircle,
  Sparkles,
  Loader2,
  Copy,
  Check,
} from "lucide-react";
import MarkdownMath from "./MarkdownMath";
import MermaidBlock from "./MermaidBlock";

const STARTERS = [
  {
    label: "Chain Rule with an analogy",
    prompt: "Explain the Chain Rule in calculus using a simple real-world analogy.",
  },
  {
    label: "SQL Joins in 3 short steps",
    prompt: "Teach me SQL INNER JOIN vs LEFT JOIN in 3 short steps with a visual table.",
  },
  {
    label: "Transformers self-attention",
    prompt: "Explain how Transformers self-attention works with a concept diagram and quick check.",
  },
  {
    label: "Quiz me on my weak spots",
    prompt: "Quiz me on my weak spots and adjust based on my learning memory.",
  },
];

const QUICK_MODES = [
  { label: "Analogy", prefix: "Explain this simply with a real-world analogy: " },
  { label: "Short steps", prefix: "Break this down into 3-4 short numbered steps: " },
  { label: "Quiz me", prefix: "Give me an interactive 1-question check on: " },
  { label: "Flashcards", prefix: "Create 3 concise study flashcards on: " },
  { label: "Concept map", prefix: "Create a visual Mermaid concept map explaining: " },
];

function InlineFlashcard({ card, onFlipXp }) {
  const [flipped, setFlipped] = useState(false);
  const [awarded, setAwarded] = useState(false);

  const handleFlip = () => {
    setFlipped((f) => !f);
    if (!awarded) {
      setAwarded(true);
      onFlipXp?.(5);
    }
  };

  return (
    <button
      type="button"
      onClick={handleFlip}
      className={`group flex min-h-[120px] flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
        flipped
          ? "border-[#4b7558] bg-[#edf5ef]"
          : "border-[#dfd5c2] bg-[#f5efe2] hover:border-[#d96b27]"
      }`}
    >
      <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#5c665d]">
        <span>{flipped ? "Answer" : "Flashcard · Click to flip"}</span>
        <RotateCw className="h-3 w-3 text-[#8c8476] group-hover:text-[#d96b27]" />
      </div>
      <div className="text-xs leading-relaxed text-[#14211a]">
        <MarkdownMath content={flipped ? card.back : card.front} className="text-xs" />
      </div>
    </button>
  );
}

function SingleQuizCard({ q, onQuizXp }) {
  const [selected, setSelected] = useState(null);

  if (!q || !q.question || !Array.isArray(q.options) || q.options.length === 0) return null;

  const isOptionCorrect = (opt, idx) => {
    if (typeof q.correct_index === "number") return idx === q.correct_index;
    if (q.answer !== undefined && q.answer !== null) {
      return opt.trim() === String(q.answer).trim();
    }
    return false;
  };

  const handleSelect = (opt, idx) => {
    if (selected !== null) return;
    setSelected(idx);
    onQuizXp?.(isOptionCorrect(opt, idx) ? 15 : 5);
  };

  return (
    <div className="mt-3 rounded-xl border border-[#dfd5c2] bg-[#f5efe2] p-3.5">
      <div className="mb-2.5 text-xs font-semibold text-[#14211a]">
        <MarkdownMath content={q.question} className="text-xs font-semibold" />
      </div>
      <div className="space-y-1.5">
        {q.options.map((opt, idx) => {
          const isChosen = selected === idx;
          const isCorrect = isOptionCorrect(opt, idx);
          let style =
            "border-[#dfd5c2] bg-[#fbf8f1] text-[#1b241e] hover:border-[#d96b27] hover:bg-[#fdf6ee]";
          if (selected !== null) {
            if (isCorrect) {
              style = "border-[#4b7558] bg-[#e6f2ea] text-[#1e3d28] font-medium";
            } else if (isChosen) {
              style = "border-[#c94a38] bg-[#fbeae8] text-[#7a2419]";
            } else {
              style = "border-[#e6decb] bg-[#fbf8f1]/60 text-[#6e776f]";
            }
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={selected !== null}
              onClick={() => handleSelect(opt, idx)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer disabled:cursor-default ${style}`}
            >
              <span className="pr-2">
                <MarkdownMath content={opt} className="text-xs" />
              </span>
              {selected !== null && isCorrect && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4b7558]" />
              )}
              {selected !== null && isChosen && !isCorrect && (
                <XCircle className="h-4 w-4 shrink-0 text-[#c94a38]" />
              )}
            </button>
          );
        })}
      </div>
      {selected !== null && q.explanation && (
        <div className="mt-2.5 rounded-lg bg-[#fbf8f1] px-3 py-2 text-xs text-[#3a463d] border border-[#e4dccb]">
          <MarkdownMath content={q.explanation} className="text-xs" />
        </div>
      )}
    </div>
  );
}

function InlineQuiz({ quiz, onQuizXp }) {
  const items = Array.isArray(quiz) ? quiz : quiz ? [quiz] : [];
  if (items.length === 0) return null;
  return (
    <div className="space-y-2.5">
      {items.map((q, idx) => (
        <SingleQuizCard key={idx} q={q} onQuizXp={onQuizXp} />
      ))}
    </div>
  );
}

export default function TutorChat({
  history,
  sending,
  error,
  onDismissError,
  onSendMessage,
  onAwardXp,
  speakingIdx,
  onToggleSpeak,
}) {
  const [input, setInput] = useState("");
  const [attachedFile, setAttachedFile] = useState(null);
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [attachedUrl, setAttachedUrl] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [copiedIdx, setCopiedIdx] = useState(null);

  const handleCopy = async (idx, text) => {
    try {
      await navigator.clipboard.writeText(text || "");
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history.length, sending]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const openCamera = async () => {
    setCameraError("");
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError(err?.message || "Camera access unavailable.");
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `camera-note-${Date.now()}.jpg`, {
            type: "image/jpeg",
          });
          setAttachedFile(file);
        }
        closeCamera();
      },
      "image/jpeg",
      0.92
    );
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (sending) return;
    const trimmed = input.trim();
    const urlTrimmed = attachedUrl.trim();
    if (!trimmed && !attachedFile && !urlTrimmed) return;

    const msgToSend = trimmed;
    const fileToSend = attachedFile;
    const urlToSend = urlTrimmed;

    setInput("");
    setAttachedFile(null);
    setAttachedUrl("");
    setShowUrlBar(false);

    await onSendMessage(msgToSend, urlToSend, fileToSend);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const applyQuickMode = (prefix) => {
    setInput((prev) => {
      if (prev.trim()) {
        return `${prefix}${prev.trim()}`;
      }
      return prefix;
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Scrollable Chat Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {history.length === 0 ? (
            <div className="mx-auto mt-6 rounded-2xl border border-white/55 bg-[#fbf8f1]/76 p-6 shadow-xl backdrop-blur-xl sm:p-8">
              <h2 className="font-serif text-2xl font-bold text-[#14211a]">
                An AI tutor that adapts to how you learn
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4b564d]">
                Ask any question, snap a photo of your notes, or paste a YouTube lecture link.
                Watch the left memory rail update its own teaching prompt in real time.
              </p>
              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => onSendMessage(s.prompt, "", null)}
                    className="rounded-xl border border-white/60 bg-white/55 px-4 py-3 text-left text-xs font-medium text-[#1b241e] backdrop-blur-md transition-all hover:border-[#d96b27] hover:bg-white/80 cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            history.map((msg, idx) => {
              const isUser = msg.role === "user";
              if (isUser) {
                return (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-white/25 bg-[#2d5860]/85 px-4 py-2.5 text-sm leading-relaxed text-[#fbf8f1] shadow-md backdrop-blur-md">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              return (
                <div key={idx} className="flex flex-col items-start gap-2">
                  <div className="w-full rounded-2xl rounded-bl-sm border border-white/55 bg-[#fbf8f1]/78 px-5 py-4 shadow-lg backdrop-blur-xl">
                    <MarkdownMath content={msg.content} />

                    {msg.mermaid_diagram && <MermaidBlock chart={msg.mermaid_diagram} />}

                    {Array.isArray(msg.flashcards) && msg.flashcards.length > 0 && (
                      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {msg.flashcards.map((card, cIdx) => (
                          <InlineFlashcard key={cIdx} card={card} onFlipXp={onAwardXp} />
                        ))}
                      </div>
                    )}

                    {msg.quiz && <InlineQuiz quiz={msg.quiz} onQuizXp={onAwardXp} />}

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#ebe3d3] pt-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleSpeak(idx, msg.content)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfd5c2] bg-[#f5efe2] px-2.5 py-1 text-[11px] font-medium text-[#1b241e] hover:border-[#d96b27] transition-colors cursor-pointer"
                        >
                          {speakingIdx === idx ? (
                            <>
                              <Square className="h-3 w-3 text-[#d96b27]" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3 text-[#3b6b73]" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(idx, msg.content)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfd5c2] bg-[#f5efe2] px-2.5 py-1 text-[11px] font-medium text-[#1b241e] hover:border-[#d96b27] transition-colors cursor-pointer"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-[#4b7558]" />
                              <span className="text-[#4b7558]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 text-[#5c665d]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>

                      {msg.memory_note && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f0c5a3] bg-[#fdf1e6] px-3 py-1 text-[11px] font-medium text-[#9e430f]">
                          <Sparkles className="h-3 w-3 text-[#d96b27]" />
                          Memory updated: {msg.memory_note}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-white/55 bg-[#fbf8f1]/78 px-4 py-3 text-xs font-medium text-[#4b564d] shadow-md backdrop-blur-xl w-fit">
              <Loader2 className="h-4 w-4 animate-spin text-[#d96b27]" />
              <span>Thinking &amp; adapting to your learning memory...</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer Dock */}
      <div className="border-t border-white/40 bg-[#fbf8f1]/72 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto max-w-3xl space-y-2.5">
          {error && (
            <div className="flex items-center justify-between rounded-xl border border-[#e7b9b2] bg-[#faecea] px-3.5 py-2 text-xs text-[#9c3226]">
              <span>{error}</span>
              <button
                type="button"
                onClick={onDismissError}
                className="ml-2 rounded p-0.5 hover:bg-[#f2d5d0] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Quick Modes & Media Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_MODES.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => applyQuickMode(m.prefix)}
                className="rounded-full border border-[#dfd5c2] bg-[#f3ede0] px-2.5 py-1 text-[11px] font-medium text-[#1b241e] hover:border-[#d96b27] hover:bg-[#fdf6ee] transition-colors cursor-pointer"
              >
                {m.label}
              </button>
            ))}

            <span className="mx-1 h-4 w-px bg-[#dfd5c2]" />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf,.txt,.md,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setAttachedFile(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full border border-[#dfd5c2] bg-[#fbf8f1] px-2.5 py-1 text-[11px] font-medium text-[#1b241e] hover:border-[#3b6b73] hover:bg-[#eef5f6] transition-colors cursor-pointer"
            >
              <Paperclip className="h-3 w-3 text-[#3b6b73]" />
              <span>Photo / PDF</span>
            </button>

            <button
              type="button"
              onClick={openCamera}
              className="inline-flex items-center gap-1 rounded-full border border-[#dfd5c2] bg-[#fbf8f1] px-2.5 py-1 text-[11px] font-medium text-[#1b241e] hover:border-[#3b6b73] hover:bg-[#eef5f6] transition-colors cursor-pointer"
            >
              <Camera className="h-3 w-3 text-[#3b6b73]" />
              <span>Camera</span>
            </button>

            <button
              type="button"
              onClick={() => setShowUrlBar((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                showUrlBar || attachedUrl
                  ? "border-[#d96b27] bg-[#fdf1e6] text-[#9e430f]"
                  : "border-[#dfd5c2] bg-[#fbf8f1] text-[#1b241e] hover:border-[#3b6b73] hover:bg-[#eef5f6]"
              }`}
            >
              <Link2 className="h-3 w-3 text-[#d96b27]" />
              <span>YouTube / Link</span>
            </button>
          </div>

          {/* URL Input Bar */}
          {showUrlBar && (
            <div className="flex items-center gap-2 rounded-xl border border-[#dfd5c2] bg-[#f5efe2] px-3 py-1.5">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-[#d96b27]" />
              <input
                type="url"
                value={attachedUrl}
                onChange={(e) => setAttachedUrl(e.target.value)}
                placeholder="Paste a YouTube video or article URL..."
                className="w-full bg-transparent text-xs text-[#14211a] placeholder-[#788076] focus:outline-none"
                autoFocus
              />
              {attachedUrl && (
                <button
                  type="button"
                  onClick={() => setAttachedUrl("")}
                  className="text-[#5c665d] hover:text-[#14211a] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Attached File Preview Pill */}
          {attachedFile && (
            <div className="flex items-center justify-between rounded-xl border border-[#b8d4be] bg-[#e9f3ec] px-3 py-1.5 text-xs font-medium text-[#2d5238]">
              <span className="truncate">Attached: {attachedFile.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="ml-2 rounded p-0.5 hover:bg-[#d2e8d8] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Input & Send Row */}
          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything, snap a problem, or paste a YouTube/article link..."
              className="max-h-36 min-h-[42px] flex-1 resize-y rounded-xl border border-white/60 bg-white/75 px-3.5 py-2.5 text-sm text-[#14211a] placeholder-[#6c756b] backdrop-blur-md focus:border-[#d96b27] focus:bg-white/90 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || (!input.trim() && !attachedFile && !attachedUrl.trim())}
              className="inline-flex h-[42px] items-center gap-1.5 rounded-xl bg-[#d96b27] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#c45d1e] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>Send</span>
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Camera Capture Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-[#dfd5c2] bg-[#fbf8f1] p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-serif text-base font-bold text-[#14211a]">
                Capture Notes or Problem
              </h3>
              <button
                type="button"
                onClick={closeCamera}
                className="rounded-lg p-1 text-[#5c665d] hover:bg-[#ede6d6] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {cameraError ? (
              <div className="rounded-xl bg-[#faecea] p-4 text-xs text-[#9c3226]">
                {cameraError}
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full rounded-xl bg-[#14211a] object-cover aspect-video"
              />
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeCamera}
                className="rounded-lg border border-[#dfd5c2] px-3 py-1.5 text-xs font-medium text-[#1b241e] hover:bg-[#f3ede0] cursor-pointer"
              >
                Cancel
              </button>
              {!cameraError && (
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#d96b27] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#c45d1e] cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Capture Photo</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
