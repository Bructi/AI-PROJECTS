import { Award, BookOpen, Layers, Target, Sparkles } from "lucide-react";

export default function StudyDashboard({ profile, history, xp, onPracticeTopic }) {
  const masteryEntries = Object.entries(profile?.topic_mastery || {}).sort(
    (a, b) => Number(a[1]) - Number(b[1])
  );
  const avgMastery = masteryEntries.length
    ? Math.round(
        masteryEntries.reduce((acc, [, v]) => acc + Number(v || 0), 0) / masteryEntries.length
      )
    : 0;

  const totalFlashcards = history.reduce(
    (acc, m) => acc + (Array.isArray(m.flashcards) ? m.flashcards.length : 0),
    0
  );

  const weakestTopic = masteryEntries.length > 0 ? masteryEntries[0][0] : null;

  const kpis = [
    { label: "Avg Mastery", value: `${avgMastery}%`, icon: Target, tone: "text-[#4b7558]" },
    { label: "Topics Tracked", value: masteryEntries.length, icon: BookOpen, tone: "text-[#3b6b73]" },
    { label: "Flashcards Ready", value: totalFlashcards, icon: Layers, tone: "text-[#d96b27]" },
    { label: "Study XP", value: xp, icon: Award, tone: "text-[#b85014]" },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="rounded-2xl border border-white/55 bg-[#fbf8f1]/76 p-4 shadow-md backdrop-blur-xl"
              >
                <div className="flex items-center justify-between text-xs font-medium text-[#5c665d]">
                  <span>{k.label}</span>
                  <Icon className={`h-4 w-4 ${k.tone}`} />
                </div>
                <div className="mt-2 font-serif text-2xl font-bold text-[#14211a]">
                  {k.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* Mastery Breakdown */}
        <div className="rounded-2xl border border-white/55 bg-[#fbf8f1]/76 p-6 shadow-md backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#14211a]">
                Topic Mastery Breakdown
              </h2>
              <p className="text-xs text-[#5c665d]">
                Tracked automatically from your questions, answers, and quiz performance.
              </p>
            </div>
            {weakestTopic && (
              <button
                type="button"
                onClick={() =>
                  onPracticeTopic(
                    `Give me a targeted practice session and 1-question check on ${weakestTopic}.`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#d96b27] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c45d1e] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Practice weakest: {weakestTopic}
              </button>
            )}
          </div>

          {masteryEntries.length === 0 ? (
            <p className="mt-4 text-xs italic text-[#7a8279]">
              No topics tracked yet. Start a conversation in Tutor Chat!
            </p>
          ) : (
            <div className="mt-5 space-y-3.5">
              {masteryEntries.map(([topic, score]) => {
                const pct = Math.max(0, Math.min(100, Number(score) || 0));
                return (
                  <div key={topic}>
                    <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#14211a]">
                      <span>{topic}</span>
                      <span className="font-mono text-[#5c665d]">{pct}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#eae1ce]">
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
        </div>
      </div>
    </div>
  );
}
