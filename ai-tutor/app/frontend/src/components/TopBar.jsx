import {
  PanelLeftClose,
  PanelLeftOpen,
  MessageCircle,
  Layers,
  BarChart3,
  Timer,
  RotateCcw,
  Sparkles,
  Download,
  Trash2,
} from "lucide-react";

export default function TopBar({
  sidebarOpen,
  onToggleSidebar,
  activeView,
  onChangeView,
  profile,
  xp,
  focusSeconds,
  focusRunning,
  onToggleFocus,
  onResetFocus,
  onExportMd,
  onClearChat,
  hasMessages,
}) {
  const masteryValues = Object.values(profile?.topic_mastery || {}).map(Number);
  const avgMastery = masteryValues.length
    ? Math.round(masteryValues.reduce((a, b) => a + b, 0) / masteryValues.length)
    : 0;

  const mins = String(Math.floor(focusSeconds / 60)).padStart(2, "0");
  const secs = String(focusSeconds % 60).padStart(2, "0");

  const tabs = [
    { id: "chat", label: "Tutor Chat", icon: MessageCircle },
    { id: "deck", label: "Flashcard Deck", icon: Layers },
    { id: "dashboard", label: "Study Dashboard", icon: BarChart3 },
  ];

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/40 bg-[#fbf8f1]/72 px-4 py-2.5 backdrop-blur-xl shadow-xs">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfd5c2] bg-[#f3ede0] px-2.5 py-1.5 text-xs font-medium text-[#1b241e] hover:bg-[#eae1ce] transition-colors cursor-pointer"
        >
          {sidebarOpen ? (
            <>
              <PanelLeftClose className="h-3.5 w-3.5 text-[#5c665d]" />
              <span>Hide memory</span>
            </>
          ) : (
            <>
              <PanelLeftOpen className="h-3.5 w-3.5 text-[#d96b27]" />
              <span>Show memory</span>
            </>
          )}
        </button>

        {/* View Tabs */}
        <nav className="flex items-center rounded-xl border border-[#dfd5c2] bg-[#f3ede0] p-0.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeView(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? "bg-[#fbf8f1] text-[#14211a] shadow-xs"
                    : "text-[#5c665d] hover:text-[#1b241e]"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-[#d96b27]" : ""}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden xl:flex items-baseline gap-2 pl-1">
          <span className="text-sm font-semibold text-[#14211a]">
            {profile?.name || "Learner"}
          </span>
          <span className="max-w-[200px] truncate text-xs text-[#5c665d]">
            {profile?.goal || "Master core concepts deeply"}
          </span>
        </div>
      </div>

      {/* Right Status & Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Pomodoro Focus Timer */}
        <div className="inline-flex items-center rounded-full border border-[#dfd5c2] bg-[#f3ede0] pl-2.5 pr-1.5 py-1 text-xs font-medium text-[#1b241e]">
          <button
            type="button"
            onClick={onToggleFocus}
            title={focusRunning ? "Pause focus timer" : "Start 25m focus timer"}
            className="inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Timer className={`h-3.5 w-3.5 ${focusRunning ? "text-[#d96b27] animate-pulse" : "text-[#5c665d]"}`} />
            <span className="font-mono tabular-nums">
              Focus {mins}:{secs}
            </span>
          </button>
          {(focusRunning || focusSeconds !== 25 * 60) && (
            <button
              type="button"
              onClick={onResetFocus}
              title="Reset timer"
              className="ml-1.5 rounded-full p-0.5 text-[#5c665d] hover:bg-[#e4dccb] hover:text-[#14211a] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* XP Badge */}
        <span className="inline-flex items-center gap-1 rounded-full border border-[#f0c5a3] bg-[#fdf1e6] px-2.5 py-1 font-mono text-xs font-semibold text-[#b85014]">
          <Sparkles className="h-3 w-3 text-[#d96b27]" />
          {xp} XP
        </span>

        {/* Avg Mastery Pill */}
        <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#b8d4be] bg-[#e9f3ec] px-2.5 py-1 text-xs font-medium text-[#2d5238]">
          Avg mastery: {avgMastery}% · {masteryValues.length}{" "}
          {masteryValues.length === 1 ? "topic" : "topics"}
        </span>

        {/* Export .md */}
        <button
          type="button"
          onClick={onExportMd}
          disabled={!hasMessages}
          className="inline-flex items-center gap-1 rounded-lg border border-[#dfd5c2] bg-[#fbf8f1] px-2.5 py-1.5 text-xs font-medium text-[#1b241e] hover:bg-[#f3ede0] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[#3b6b73]" />
          <span className="hidden md:inline">Export .md</span>
        </button>

        {/* Clear chat */}
        <button
          type="button"
          onClick={onClearChat}
          className="inline-flex items-center gap-1 rounded-lg border border-[#dfd5c2] bg-[#fbf8f1] px-2.5 py-1.5 text-xs font-medium text-[#1b241e] hover:bg-[#faecea] hover:border-[#e7b9b2] hover:text-[#9c3226] transition-colors cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Clear chat</span>
        </button>
      </div>
    </header>
  );
}
