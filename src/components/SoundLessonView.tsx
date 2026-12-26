import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Volume2,
} from 'lucide-react';
import { DAYS, getPhonemeById, getPhonemesForDay } from '../data/curriculum';
import { PhonemeLesson, PracticeModeKey, UserProgress } from '../types/phonics';
import { speakText } from '../utils/speech';
import {
  formatBengaliDate,
  formatBengaliDateKey,
  getDateForDay,
  getDayCompletionStatus,
  toBengaliDigits,
} from '../utils/storage';
import { AudioControls } from './AudioControls';
import { MouthDiagram } from './MouthDiagram';

interface SoundLessonViewProps {
  day: number;
  progress: UserProgress;
  selectedSoundId: number;
  learnedSoundIds: number[];
  preferredVoiceName?: string;
  onVoiceChange: (name: string) => void;
  onSelectDay: (day: number) => void;
  onChangeDayDate: (day: number, dateKey: string) => void;
  onSelectSound: (soundId: number) => void;
  onMarkLearned: (soundId: number) => void;
  onRecordMistake: (soundId: number) => void;
  onStartDailyTest: (day: number) => void;
  onOpenPractice?: (day?: number, tab?: PracticeModeKey, soundId?: number) => void;
  onBackToDashboard: () => void;
}

function renderHighlightedWord(word: string, highlight: string): React.ReactNode {
  const lowerWord = word.toLowerCase();
  const lowerH = highlight.toLowerCase();
  const idx = lowerWord.indexOf(lowerH);
  if (idx === -1) return <span>{word}</span>;
  const before = word.slice(0, idx);
  const match = word.slice(idx, idx + highlight.length);
  const after = word.slice(idx + highlight.length);
  return (
    <span>
      {before}
      <span className="text-teal-700 dark:text-teal-300 font-bold underline decoration-2 underline-offset-4 decoration-teal-500/70">
        {match}
      </span>
      {after}
    </span>
  );
}

export const SoundLessonView: React.FC<SoundLessonViewProps> = ({
  day,
  progress,
  selectedSoundId,
  learnedSoundIds,
  preferredVoiceName,
  onVoiceChange,
  onSelectDay,
  onChangeDayDate,
  onSelectSound,
  onMarkLearned,
  onRecordMistake,
  onStartDailyTest,
  onOpenPractice,
  onBackToDashboard,
}) => {
  const dayPlan = DAYS.find((d) => d.day === day) || DAYS[0];
  const daySounds = useMemo(() => getPhonemesForDay(day), [day]);
  const sound: PhonemeLesson =
    daySounds.find((s) => s.id === selectedSoundId) || daySounds[0];
  const dayDateKey = getDateForDay(progress, dayPlan.day);
  const learnedDateIso = progress.soundLearnedDates?.[sound.id];

  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [revealedBlend, setRevealedBlend] = useState<Record<number, boolean>>({});
  const [revealedSeg, setRevealedSeg] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setQuizAnswers({});
    setRevealedBlend({});
    setRevealedSeg({});
  }, [sound.id]);

  const currentIndex = daySounds.findIndex((s) => s.id === sound.id);
  const prevSound = currentIndex > 0 ? daySounds[currentIndex - 1] : null;
  const nextSound = currentIndex < daySounds.length - 1 ? daySounds[currentIndex + 1] : null;
  const isLearned = learnedSoundIds.includes(sound.id);

  // Spaced revision cue: show 2 previously learned sounds before a challenging sound
  const warmUpSounds = useMemo(() => {
    if (!sound.isChallenging || sound.id <= 1) return [];
    const candidateIds = [sound.id - 2, sound.id - 1].filter((id) => id >= 1);
    return candidateIds
      .map((id) => getPhonemeById(id))
      .filter((p): p is PhonemeLesson => Boolean(p));
  }, [sound]);

  const handleAnswerMiniQuiz = (qIdx: number, optIdx: number, correctIdx: number) => {
    if (quizAnswers[qIdx] !== undefined) return;
    setQuizAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
    if (optIdx !== correctIdx) {
      onRecordMistake(sound.id);
    } else if (
      Object.keys(quizAnswers).length + 1 >= sound.miniQuiz.length &&
      !isLearned
    ) {
      onMarkLearned(sound.id);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top breadcrumb + sound selector for the current day */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            ড্যাশবোর্ডে ফিরুন
          </button>

          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
            <select
              aria-label="শেখার দিন নির্বাচন করুন"
              value={dayPlan.day}
              onChange={(e) => onSelectDay(Number(e.target.value))}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {DAYS.filter((d) => !d.isRevisionDay).map((d) => {
                const dk = formatBengaliDateKey(getDateForDay(progress, d.day));
                const done = d.soundIds.filter((id) => learnedSoundIds.includes(id)).length;
                return (
                  <option key={d.day} value={d.day}>
                    দিন {d.day} · {dk} ({done}/{d.soundIds.length})
                  </option>
                );
              })}
            </select>

            <input
              type="date"
              aria-label="এই দিনের তারিখ"
              value={dayDateKey}
              onChange={(e) => {
                if (e.target.value) onChangeDayDate(dayPlan.day, e.target.value);
              }}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
            />
          </div>
        </div>
        {learnedDateIso && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">
            এই ধ্বনিটি শেখা হয়েছে: {formatBengaliDate(learnedDateIso)}
          </p>
        )}

        {/* One sound at a time selector */}
        <div className="flex flex-wrap items-center gap-2">
          {daySounds.map((s) => {
            const active = s.id === sound.id;
            const done = learnedSoundIds.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSound(s.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                }`}
              >
                <span className="tabular-nums text-xs opacity-80">{s.id}.</span>
                <span className="font-ipa font-semibold">{s.ipa}</span>
                {done && <CheckCircle2 className={`w-3.5 h-3.5 ${active ? 'text-teal-100' : 'text-emerald-600 dark:text-emerald-400'}`} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Spaced revision warm-up for challenging sounds */}
      {warmUpSounds.length > 0 && (
        <div className="rounded-2xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-sky-950 dark:text-sky-100">
            <span className="font-semibold">নতুন কঠিন ধ্বনির আগে দ্রুত রিভিশন:</span> আগের শেখা এই ধ্বনিগুলো একবার শুনে নিন —
          </div>
          <div className="flex flex-wrap gap-2">
            {warmUpSounds.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => speakText(w.speechCue, { rate: 0.85, voiceName: preferredVoiceName })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-800 text-xs font-medium text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50 cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span className="font-ipa">{w.ipa}</span> ({w.speechCue})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Single-Sound Card (Sections 1–4) */}
      <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-5">
            <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex flex-col items-center justify-center">
              <span className="font-ipa text-3xl sm:text-4xl font-bold text-teal-800 dark:text-teal-300">
                {sound.ipa}
              </span>
              <span className="text-xs text-teal-700/80 dark:text-teal-400/80 mt-1 tabular-nums">
                ধ্বনি {sound.id} / 44
              </span>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {sound.categoryBn} · সাধারণ বানান: {sound.spellings.join(', ')}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {sound.titleBn}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                <strong className="text-slate-800 dark:text-slate-100">অক্ষর বনাম ধ্বনি:</strong> {sound.letterVsSoundBn}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onMarkLearned(sound.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isLearned
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:border-teal-600'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {isLearned ? 'শেখা সম্পন্ন' : 'শেখা হয়েছে চিহ্নিত করুন'}
          </button>
        </div>

        {/* Audio Controls */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 p-4">
          <AudioControls
            text={sound.speechCue}
            labelBn="মূল উদাহরণ শুনুন:"
            preferredVoiceName={preferredVoiceName}
            onVoiceChange={onVoiceChange}
          />
        </div>

        {/* Bengali Explanation & Approximation Warning */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ১. সহজ বাংলা ব্যাখ্যা
            </h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              {sound.explanationBn}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ২. কাছাকাছি বাংলা উচ্চারণ (শুধু সহায়ক)
            </h2>
            <p className="text-lg font-semibold text-teal-800 dark:text-teal-300">
              {sound.bengaliApprox}
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sound.approxWarningBn}</span>
            </p>
          </div>
        </div>

        {/* Section 3: Mouth Position Diagram */}
        <div className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            ৩. মুখ, জিভ, ঠোঁট ও বাতাসের অবস্থান
          </h2>
          <MouthDiagram mouth={sound.mouth} ipa={sound.ipa} />
        </div>

        {/* Section 4–7: Example Words with Bengali Meaning & Position Highlight */}
        {(() => {
          const practicedSet = new Set(
            (progress.practicedWords?.[sound.id] || []).map((w) => w.toLowerCase()),
          );
          const practicedCount = sound.examples.filter((ex) =>
            practicedSet.has(ex.word.toLowerCase()),
          ).length;
          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  ৪. উদাহরণ ও অনুশীলন শব্দ, বাংলা অর্থ ও ধ্বনির অবস্থান
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    অনুশীলন হয়েছে: {toBengaliDigits(practicedCount)}/{toBengaliDigits(sound.examples.length)}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    বাকি: {toBengaliDigits(sound.examples.length - practicedCount)}টি
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {sound.examples.map((ex, idx) => {
                  const isWordPracticed = practicedSet.has(ex.word.toLowerCase());
                  return (
                    <div
                      key={ex.word}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isWordPracticed
                          ? 'border-emerald-400 bg-emerald-50/50 dark:border-emerald-700 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-400 dark:hover:border-teal-700'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-xs font-bold text-slate-400 dark:text-slate-500 tabular-nums">
                            {toBengaliDigits(idx + 1)}.
                          </span>
                          <span className="text-xl font-display font-bold text-slate-900 dark:text-white">
                            {renderHighlightedWord(ex.word, ex.highlight)}
                          </span>
                          <span className="font-ipa text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                            {ex.ipa}
                          </span>
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                            — {ex.meaningBn}
                          </span>
                          {isWordPracticed && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" /> হয়েছে
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          অবস্থান: <strong className="text-slate-700 dark:text-slate-200">{ex.position}</strong> · {ex.positionNoteBn}
                        </p>
                      </div>
                      <AudioControls
                        text={ex.word}
                        compact
                        preferredVoiceName={preferredVoiceName}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Section 8 & 9: Blending and Segmenting Mini-Labs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Blending */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 bg-slate-50/50 dark:bg-slate-900/50">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ৫. শব্দ জোড়া দেওয়া (Blending)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              আলাদা ধ্বনিগুলো মুখে বলুন, তারপর "শব্দ দেখুন" বাটনে ক্লিক করে মিলিয়ে নিন।
            </p>
            <div className="space-y-3">
              {sound.blending.map((b, idx) => {
                const shown = Boolean(revealedBlend[idx]);
                return (
                  <div
                    key={`${b.word}-${idx}`}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {b.phonemes.map((ph, pIdx) => (
                        <React.Fragment key={pIdx}>
                          <span className="px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 font-ipa font-semibold text-teal-800 dark:text-teal-300 text-sm">
                            {ph}
                          </span>
                          {pIdx < b.phonemes.length - 1 && (
                            <span className="text-slate-400 font-bold">+</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRevealedBlend((prev) => ({ ...prev, [idx]: true }));
                          speakText(b.word, { rate: 0.85, voiceName: preferredVoiceName });
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {shown ? 'আবার শুনুন' : 'জোড়া দিয়ে শব্দ দেখুন'}
                      </button>
                      {shown && (
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          = {b.word} <span className="text-sm font-normal text-slate-500">({b.meaningBn})</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{b.tipBn}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Segmenting */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 bg-slate-50/50 dark:bg-slate-900/50">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ৬. ধ্বনি ভাঙা (Segmenting)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              শব্দটি শুনুন ও ভাবুন কয়টি আলাদা ধ্বনি আছে, তারপর উত্তর দেখুন।
            </p>
            <div className="space-y-3">
              {sound.segmenting.map((sg, idx) => {
                const shown = Boolean(revealedSeg[idx]);
                return (
                  <div
                    key={`${sg.word}-${idx}`}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xl font-display font-bold text-slate-900 dark:text-white">
                          {sg.word}
                        </span>
                        <span className="text-sm text-slate-500 dark:text-slate-400 ml-2">
                          ({sg.meaningBn})
                        </span>
                      </div>
                      <AudioControls
                        text={sg.word}
                        compact
                        preferredVoiceName={preferredVoiceName}
                      />
                    </div>
                    {shown ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {sg.phonemes.map((ph, pIdx) => (
                            <span
                              key={pIdx}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-ipa font-semibold text-slate-800 dark:text-slate-100 text-sm"
                            >
                              {ph}
                            </span>
                          ))}
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            (মোট {sg.phonemes.length}টি ধ্বনি)
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{sg.tipBn}</p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRevealedSeg((prev) => ({ ...prev, [idx]: true }))}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        ধ্বনিগুলো ভেঙে দেখুন
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Section 10: Common Mistakes & Accent Note */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/25 p-4 space-y-1.5">
            <h2 className="text-sm font-bold text-rose-900 dark:text-rose-200">
              ৭. সাধারণ ভুল (বাঙালি শিক্ষার্থীদের জন্য)
            </h2>
            <p className="text-sm text-rose-950/90 dark:text-rose-100/85 leading-relaxed">
              {sound.commonMistakeBn}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-1.5">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              ৮. উচ্চারণভেদ (ব্রিটিশ ও আমেরিকান নোট)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {sound.accentNoteBn}
            </p>
          </div>
        </div>

        {/* Section 12: Mini Mastery Test */}
        <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              ৯. ছোট পরীক্ষা (Mini Test) — ধ্বনিটি আয়ত্ত হয়েছে কি?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              উত্তর দিলে সাথে সাথেই বাংলা ব্যাখ্যা পাবেন।
            </p>
          </div>

          <div className="space-y-4">
            {sound.miniQuiz.map((q, qIdx) => {
              const picked = quizAnswers[qIdx];
              const isAnswered = picked !== undefined;
              const isCorrect = picked === q.correctIndex;

              return (
                <div
                  key={qIdx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-4 space-y-3"
                >
                  <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                    প্রশ্ন {qIdx + 1}: {q.questionBn}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      let btnClass =
                        'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-teal-500';
                      if (isAnswered) {
                        if (optIdx === q.correctIndex) {
                          btnClass =
                            'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-semibold';
                        } else if (optIdx === picked) {
                          btnClass =
                            'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200';
                        } else {
                          btnClass =
                            'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 text-slate-500';
                        }
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={isAnswered}
                          onClick={() => handleAnswerMiniQuiz(qIdx, optIdx, q.correctIndex)}
                          className={`text-left px-4 py-2.5 rounded-xl border text-sm transition-colors cursor-pointer disabled:cursor-default ${btnClass}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {isAnswered && (
                    <div
                      className={`text-sm rounded-lg p-3 ${
                        isCorrect
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      <strong>{isCorrect ? 'সঠিক উত্তর!' : 'ভুল হয়েছে — কোনো চিন্তা নেই:'}</strong>{' '}
                      {q.explanationBn}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </article>

      {/* Compact Day Completion Status Bar */}
      {(() => {
        const dayStatus = getDayCompletionStatus(progress, dayPlan);
        const pendingItems = dayStatus.items.filter((i) => !i.done);
        return (
          <div
            className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              dayStatus.isAllDone
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}
          >
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {dayStatus.isAllDone
                  ? `দারুণ! দিন ${toBengaliDigits(dayPlan.day)}-এর সব ধাপ শেষ হয়েছে ✓`
                  : `দিন ${toBengaliDigits(dayPlan.day)} শেষ করতে বাকি আছে (${toBengaliDigits(dayStatus.completedSteps)}/${toBengaliDigits(dayStatus.totalSteps)} সম্পন্ন):`}
              </p>
              {!dayStatus.isAllDone && (
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  {pendingItems.map((i) => i.labelBn).join(' · ')}
                </p>
              )}
            </div>
            {onOpenPractice && (
              <div className="flex flex-wrap gap-2 shrink-0">
                {pendingItems
                  .filter((i) => i.id !== 'lesson' && i.id !== 'test')
                  .slice(0, 2)
                  .map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() =>
                        onOpenPractice(dayPlan.day, i.id as PracticeModeKey, i.remainingIds[0])
                      }
                      className="px-3 py-1.5 rounded-lg border border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 text-xs font-semibold hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                    >
                      {i.labelBn} →
                    </button>
                  ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Bottom Prev / Next Sound & Daily Test Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {prevSound ? (
            <button
              type="button"
              onClick={() => onSelectSound(prevSound.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              আগের ধ্বনি (<span className="font-ipa">{prevSound.ipa}</span>)
            </button>
          ) : (
            <span />
          )}
        </div>

        <div>
          {nextSound ? (
            <button
              type="button"
              onClick={() => {
                onMarkLearned(sound.id);
                onSelectSound(nextSound.id);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              পরের ধ্বনি (<span className="font-ipa">{nextSound.ipa}</span>)
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onMarkLearned(sound.id);
                onStartDailyTest(day);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4" />
              দিন {day}-এর দৈনিক পরীক্ষা দিন (১৫ প্রশ্ন)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
