import React, { useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';
import { ALL_PHONEMES, DAYS, getPhonemeById } from '../data/curriculum';
import { PhonemeCategory, UserProgress } from '../types/phonics';
import { speakText } from '../utils/speech';
import { formatBengaliDate, formatBengaliDateKey, getDateForDay } from '../utils/storage';

interface ProgressViewProps {
  progress: UserProgress;
  preferredVoiceName?: string;
  onOpenSound: (day: number, soundId?: number) => void;
  onResetProgress: () => void;
}

type CategoryFilter = 'all' | PhonemeCategory;

export const ProgressView: React.FC<ProgressViewProps> = ({
  progress,
  preferredVoiceName,
  onOpenSound,
  onResetProgress,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const learnedCount = progress.learnedSoundIds.length;
  const overallPct = Math.round((learnedCount / 44) * 100);

  const filteredSounds = ALL_PHONEMES.filter((p) =>
    filter === 'all' ? true : p.category === filter,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            আপনার অগ্রগতি ও ৪৪-ধ্বনি চার্ট
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            সব অগ্রগতি স্বয়ংক্রিয়ভাবে ব্রাউজারে (localStorage) সংরক্ষিত থাকে।
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Trash2 className="w-4 h-4" />
          অগ্রগতি রিসেট করুন
        </button>
      </div>

      {/* Overview Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">সামগ্রিক অগ্রগতি</p>
          <p className="font-display text-3xl font-bold tabular-nums text-teal-700 dark:text-teal-400 mt-1">
            {overallPct}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">শেখা ধ্বনি</p>
          <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {learnedCount}<span className="text-base font-normal text-slate-500"> / 44</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">আনলক করা দিন</p>
          <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {progress.unlockedDay}<span className="text-base font-normal text-slate-500"> / 10</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">উচ্চারণ অনুশীলন</p>
          <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {progress.pronunciationAttempts}<span className="text-base font-normal text-slate-500"> বার</span>
          </p>
        </div>
      </section>

      {/* Interactive 44-Sound Reference Chart */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            সব ৪৪টি ব্রিটিশ ইংরেজি ধ্বনি (১–৪৪)
          </h2>

          <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: 'সব (৪৪)' },
                { id: 'consonant', label: 'ব্যঞ্জন (২৪)' },
                { id: 'short-vowel', label: 'ছোট স্বর (৭)' },
                { id: 'long-vowel', label: 'দীর্ঘ স্বর (৫)' },
                { id: 'diphthong', label: 'ডিপথং (৮)' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === btn.id
                    ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
          {filteredSounds.map((s) => {
            const isLearned = progress.learnedSoundIds.includes(s.id);
            const isWeak = progress.weakSoundIds.includes(s.id);
            const learnedIso = progress.soundLearnedDates?.[s.id];

            return (
              <div
                key={s.id}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                  isLearned
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25'
                    : isWeak
                      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/25'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="tabular-nums">#{s.id}</span>
                  <span>দিন {s.day}</span>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenSound(s.day, s.id)}
                  className="text-left cursor-pointer"
                >
                  <div className="font-ipa text-xl font-bold text-slate-900 dark:text-white">
                    {s.ipa}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {s.speechCue}
                  </div>
                </button>

                <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => speakText(s.speechCue, { rate: 0.85, voiceName: preferredVoiceName })}
                    className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                    title="শুনুন"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  {isLearned ? (
                    <span
                      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 truncate"
                      title={learnedIso ? `শেখার তারিখ: ${formatBengaliDate(learnedIso)}` : 'শেখা সম্পন্ন'}
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      {learnedIso ? formatBengaliDate(learnedIso).split(' ').slice(0, 2).join(' ') : 'শেখা'}
                    </span>
                  ) : isWeak ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                      <RotateCcw className="w-3 h-3" /> দুর্বল
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400">বাকি</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Test Scores Table */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            দৈনিক পরীক্ষার ফলাফল (দিন ১–৯)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">দিন</th>
                  <th className="py-2 pr-3 font-medium">তারিখ</th>
                  <th className="py-2 pr-3 font-medium">পাঠ সম্পন্ন</th>
                  <th className="py-2 pr-3 font-medium">স্কোর</th>
                  <th className="py-2 font-medium">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {DAYS.filter((d) => !d.isRevisionDay).map((d) => {
                  const rec = progress.dailyTests[d.day];
                  const doneSounds = d.soundIds.filter((id) =>
                    progress.learnedSoundIds.includes(id),
                  ).length;
                  const dayPct = Math.round((doneSounds / d.soundIds.length) * 100);
                  const dateLabel = formatBengaliDateKey(getDateForDay(progress, d.day));
                  return (
                    <tr
                      key={d.day}
                      onClick={() => onOpenSound(d.day)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 pr-3 font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                        দিন {d.day}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        {dateLabel}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {doneSounds}/{d.soundIds.length} ({dayPct}%)
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {rec ? `${rec.score}/${rec.total} (${rec.percentage}%)` : '—'}
                      </td>
                      <td className="py-2.5 text-xs whitespace-nowrap">
                        {rec?.passed ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            উত্তীর্ণ
                          </span>
                        ) : rec ? (
                          <span className="text-amber-700 dark:text-amber-400 font-semibold">
                            রিভিশন প্রয়োজন
                          </span>
                        ) : (
                          <span className="text-slate-400">বাকি</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Weak Sounds & Revision History */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              দুর্বল ধ্বনির তালিকা ({progress.weakSoundIds.length})
            </h2>
            {progress.weakSoundIds.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                এখনো কোনো দুর্বল ধ্বনি নেই। পরীক্ষা বা অনুশীলনে ভুল হলে এখানে স্বয়ংক্রিয়ভাবে জমা হবে।
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {progress.weakSoundIds.map((id) => {
                  const s = getPhonemeById(id);
                  if (!s) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onOpenSound(s.day, s.id)}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-xs font-medium text-amber-950 dark:text-amber-100 hover:bg-amber-100 cursor-pointer"
                    >
                      <span className="font-ipa font-bold mr-1">{s.ipa}</span> · দিন {s.day}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              সাম্প্রতিক রিভিশন ইতিহাস
            </h2>
            {progress.revisionHistory.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                এখনো কোনো রিভিশন রেকর্ড তৈরি হয়নি। পাঠ শুরু করলেই এখানে সংরক্ষিত হবে।
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto pr-1">
                {progress.revisionHistory.slice(0, 12).map((entry) => (
                  <li key={entry.id} className="py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {entry.labelBn}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatBengaliDate(entry.date)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {entry.noteBn}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Reset Progress Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 id="reset-dialog-title" className="text-lg font-bold text-slate-900 dark:text-white">
              সব অগ্রগতি মুছে ফেলতে চান?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              এটি করলে আপনার সব শেখা ধ্বনি, পরীক্ষার স্কোর এবং রিভিশন ইতিহাস মুছে যাবে এবং কোর্সটি আবার দিন ১ থেকে শুরু হবে।
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                বাতিল করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onResetProgress();
                }}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold cursor-pointer"
              >
                হ্যাঁ, রিসেট করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
