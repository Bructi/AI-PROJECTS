import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCw, Layers } from "lucide-react";
import MarkdownMath from "./MarkdownMath";

export default function FlashcardDeck({ history, onAwardXp, onGoToChat }) {
  const cards = useMemo(() => {
    const list = [];
    for (const msg of history) {
      if (Array.isArray(msg.flashcards)) {
        for (const c of msg.flashcards) {
          if (c?.front && c?.back) list.push(c);
        }
      }
    }
    return list;
  }, [history]);

  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const safeIndex = cards.length > 0 ? Math.min(index, cards.length - 1) : 0;

  const handleFlip = useCallback(() => {
    setFlipped((f) => !f);
    onAwardXp?.(5);
  }, [onAwardXp]);

  const handlePrev = useCallback(() => {
    setFlipped(false);
    setIndex((i) => (i - 1 + cards.length) % cards.length);
  }, [cards.length]);

  const handleNext = useCallback(() => {
    setFlipped(false);
    setIndex((i) => (i + 1) % cards.length);
  }, [cards.length]);

  useEffect(() => {
    if (cards.length === 0) return undefined;
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        handleFlip();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cards.length, handleFlip, handleNext, handlePrev]);

  if (cards.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-white/55 bg-[#fbf8f1]/76 p-8 text-center shadow-xl backdrop-blur-xl">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#fdf1e6] text-[#d96b27]">
            <Layers className="h-5 w-5" />
          </div>
          <h2 className="font-serif text-xl font-bold text-[#14211a]">No flashcards yet</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#5c665d]">
            Ask LearnLoop to explain a concept or click the <strong>Flashcards</strong> chip in
            Tutor Chat to generate interactive study cards for this session.
          </p>
          <button
            type="button"
            onClick={onGoToChat}
            className="mt-4 rounded-xl bg-[#d96b27] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c45d1e] cursor-pointer"
          >
            Back to Tutor Chat
          </button>
        </div>
      </div>
    );
  }

  const current = cards[safeIndex] || cards[0];

  return (
    <div className="flex flex-1 flex-col items-center justify-center p-6">
      <div className="w-full max-w-xl space-y-5">
        <div className="flex items-center justify-between text-xs font-medium text-[#fbf8f1] drop-shadow-xs">
          <span className="rounded-full bg-[#14211a]/80 px-3 py-1 backdrop-blur-xs">
            Card {safeIndex + 1} of {cards.length}
          </span>
          <span className="rounded-full bg-[#14211a]/80 px-3 py-1 backdrop-blur-xs">
            Click card to flip (+5 XP)
          </span>
        </div>

        <button
          type="button"
          onClick={handleFlip}
          className={`flex min-h-[260px] w-full flex-col justify-between rounded-2xl border p-7 text-left shadow-xl backdrop-blur-xl transition-all cursor-pointer ${
            flipped
              ? "border-[#4b7558]/70 bg-[#edf5ef]/85"
              : "border-white/60 bg-[#fbf8f1]/78 hover:border-[#d96b27]"
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5c665d]">
            <span>{flipped ? "Answer" : "Prompt / Question"}</span>
            <RotateCw className="h-4 w-4 text-[#d96b27]" />
          </div>
          <div className="my-auto py-4 text-base text-[#14211a]">
            <MarkdownMath content={flipped ? current.back : current.front} />
          </div>
          <div className="text-[11px] text-[#7a8279]">
            {flipped ? "Click to show question" : "Click to reveal answer"}
          </div>
        </button>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePrev}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#dfd5c2] bg-[#fbf8f1] px-4 py-2 text-xs font-semibold text-[#1b241e] hover:bg-[#f3ede0] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>
          <button
            type="button"
            onClick={handleFlip}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#d96b27] px-5 py-2 text-xs font-semibold text-white hover:bg-[#c45d1e] cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Flip Card
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#dfd5c2] bg-[#fbf8f1] px-4 py-2 text-xs font-semibold text-[#1b241e] hover:bg-[#f3ede0] cursor-pointer"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
