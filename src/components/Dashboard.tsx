import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  RotateCcw,
  Target,
} from 'lucide-react';
import { DAYS, getPhonemeById } from '../data/curriculum';
import { PracticeModeKey, UserProgress } from '../types/phonics';
import {
  formatBengaliDate,
  formatBengaliDateKey,
  getDateForDay,
  getDayCompletionStatus,
  getResumeSoundIdForDay,
  toBengaliDigits,
} from '../utils/storage';

interface DashboardProps {
  progress: UserProgress;
  onStartDay: (day: number, soundId?: number) => void;
  onStartDailyTest: (day: number) => void;
  onOpenPractice: (day?: number, tab?: PracticeModeKey, soundId?: number) => void;
  onOpenFinalExam: () => void;
  onChangeStartDate: (dateKey: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  progress,
  onStartDay,
  onStartDailyTest,
  onOpenPractice,
  onOpenFinalExam,
  onChangeStartDate,
}) => {
  const learnedCount = progress.learnedSoundIds.length;
  const overallPercent = Math.round((learnedCount / 44) * 100);
  const passedDaysCount = Object.values(progress.dailyTests).filter((t) => t.passed).length;
  const activeDayPlan = DAYS.find((d) => d.day === progress.currentDay) || DAYS[0];
  const activeDayDateKey = getDateForDay(progress, activeDayPlan.day);
  const activeDayDateBn = formatBengaliDateKey(activeDayDateKey);

  const activeDayLearned = activeDayPlan.soundIds.filter((id) =>
    progress.learnedSoundIds.includes(id),
  ).length;
  const activeDayPct =
    activeDayPlan.soundIds.length > 0
      ? Math.round((activeDayLearned / activeDayPlan.soundIds.length) * 100)
      : 0;

  const resumeSoundId = activeDayPlan.isRevisionDay
    ? undefined
    : getResumeSoundIdForDay(progress, activeDayPlan.day, activeDayPlan.soundIds);
  const resumeSound = resumeSoundId ? getPhonemeById(resumeSoundId) : undefined;
  const activeDayChecklist = activeDayPlan.isRevisionDay
    ? null
    : getDayCompletionStatus(progress, activeDayPlan);

  return (
    <div className="space-y-8">
      {/* Hero Spotlight */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-4">
            <p className="text-sm text-teal-700 dark:text-teal-400 font-medium">
              দিন {activeDayPlan.day} · {activeDayDateBn}
              {progress.lastStudyDate ? ` · সর্বশেষ পড়া: ${formatBengaliDate(progress.lastStudyDate)}` : ''}
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-tight">
              ধীরে ধীরে, সহজ বাংলায় শিখুন ইংরেজির ৪৪টি আসল ধ্বনি
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 max-w-2xl">
              একবারে সব নয় — প্রতিদিন মাত্র ৪–৫টি ধ্বনি। আপনি যেখানে শেষ করেছিলেন, সেখান থেকেই সরাসরি আবার শুরু হবে; চাইলে যেকোনো দিন ও তারিখ বেছে নিতে পারবেন।
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {activeDayPlan.isRevisionDay ? (
                <button
                  type="button"
                  onClick={onOpenFinalExam}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  চূড়ান্ত পরীক্ষা শুরু করুন
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onStartDay(activeDayPlan.day, resumeSoundId)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {learnedCount > 0 && resumeSound
                    ? `চালিয়ে যান: দিন ${activeDayPlan.day} · ধ্বনি #${resumeSound.id} (${resumeSound.ipa})`
                    : `দিন ${activeDayPlan.day}-এর পাঠ শুরু করুন`}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenPractice(activeDayPlan.isRevisionDay ? undefined : activeDayPlan.day)}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Target className="w-4 h-4" />
                অনুশীলন মোড
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">সামগ্রিক অগ্রগতি</span>
              <span className="text-2xl font-bold font-display tabular-nums text-teal-700 dark:text-teal-400">
                {overallPercent}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-teal-700 dark:bg-teal-400 transition-all duration-300"
                style={{ width: `${overallPercent}%` }}
              />
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between tabular-nums">
              <span>শেখা হয়েছে: {learnedCount} / 44 ধ্বনি</span>
              <span>উত্তীর্ণ দিন: {passedDaysCount} / 9</span>
            </div>
            {!activeDayPlan.isRevisionDay && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between tabular-nums">
                <span>দিন {activeDayPlan.day} সম্পূর্ণতা</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {activeDayLearned}/{activeDayPlan.soundIds.length} ({activeDayPct}%)
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Today's Day Completion Checklist (shows EXACTLY what is done & what is left!) */}
      {activeDayChecklist && (
        <section
          className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${
            activeDayChecklist.isAllDone
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {activeDayChecklist.isAllDone ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    দারুণ! দিন {toBengaliDigits(activeDayPlan.day)}-এর সব পাঠ ও অনুশীলন শেষ হয়েছে
                  </>
                ) : (
                  <>
                    <Target className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
                    দিন {toBengaliDigits(activeDayPlan.day)} শেষ করতে আর{' '}
                    <span className="text-amber-700 dark:text-amber-400">
                      {toBengaliDigits(activeDayChecklist.totalSteps - activeDayChecklist.completedSteps)}টি ধাপ
                    </span>{' '}
                    বাকি আছে
                  </>
                )}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {activeDayChecklist.isAllDone
                  ? 'আপনি চাইলে নিচের যেকোনো ধাপ আবার রিভিশন করতে পারেন অথবা পরের দিনে যেতে পারেন।'
                  : 'যেকোনো বাকি থাকা ধাপে ক্লিক করলেই সরাসরি সেখানে চলে যাবে।'}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="w-28 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    activeDayChecklist.isAllDone
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-teal-700 dark:bg-teal-400'
                  }`}
                  style={{ width: `${activeDayChecklist.percentage}%` }}
                />
              </div>
              <span className="text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">
                {toBengaliDigits(activeDayChecklist.completedSteps)} / {toBengaliDigits(activeDayChecklist.totalSteps)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeDayChecklist.items.map((item) => {
              const missingIpas =
                item.id === 'test'
                  ? []
                  : item.remainingIds
                      .map((id) => getPhonemeById(id)?.ipa)
                      .filter((v): v is string => Boolean(v));

              const handleJump = () => {
                if (item.id === 'lesson') {
                  onStartDay(activeDayPlan.day, item.remainingIds[0] ?? resumeSoundId);
                } else if (item.id === 'test') {
                  onStartDailyTest(activeDayPlan.day);
                } else {
                  onOpenPractice(activeDayPlan.day, item.id, item.remainingIds[0]);
                }
              };

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={handleJump}
                  className={`text-left rounded-xl border p-4 transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                    item.done
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 hover:border-emerald-500'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-teal-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      {item.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                          {item.labelBn}
                        </p>
                        <p
                          className={`text-xs mt-0.5 tabular-nums ${
                            item.done
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.done
                            ? `সম্পন্ন (${toBengaliDigits(item.doneCount)}/${toBengaliDigits(item.totalCount)})`
                            : `বাকি আছে · ${toBengaliDigits(item.doneCount)}/${toBengaliDigits(item.totalCount)} সম্পন্ন`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {!item.done && missingIpas.length > 0 && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 font-ipa">
                      বাকি ধ্বনি: {missingIpas.join(', ')}
                    </p>
                  )}

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      item.done
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {item.actionLabelBn}
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Day & Date Selector Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <Calendar className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                শেখার দিন ও তারিখ দেখুন বা নির্বাচন করুন
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                কোর্স শুরুর তারিখ বদলালে সব ১০টি দিনের তারিখ স্বয়ংক্রিয়ভাবে হিসাব হবে। যেকোনো দিন বেছে নিলে সেখানে শেষ করা পরের ধ্বনি থেকেই খুলবে।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="course-start-date" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                শুরুর তারিখ
              </label>
              <input
                id="course-start-date"
                type="date"
                value={progress.startDate || activeDayDateKey}
                onChange={(e) => {
                  if (e.target.value) onChangeStartDate(e.target.value);
                }}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1 min-w-[210px]">
              <label htmlFor="jump-day-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                দিন ও তারিখ সিলেক্ট করুন
              </label>
              <select
                id="jump-day-select"
                value={progress.currentDay}
                onChange={(e) => onStartDay(Number(e.target.value))}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {DAYS.map((d) => {
                  const dk = formatBengaliDateKey(getDateForDay(progress, d.day));
                  const done = d.soundIds.filter((id) => progress.learnedSoundIds.includes(id)).length;
                  return (
                    <option key={d.day} value={d.day}>
                      দিন {d.day} · {dk} ({done}/{d.soundIds.length} শেখা)
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Clean 4-column Progress Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">বর্তমান দিন</p>
          <p className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-white mt-1">
            দিন {progress.currentDay} <span className="text-sm font-normal text-slate-500">/ ১০</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">মোট শেখা ধ্বনি</p>
          <p className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-white mt-1">
            {learnedCount} <span className="text-sm font-normal text-slate-500">/ ৪৪</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">দৈনিক পরীক্ষায় উত্তীর্ণ</p>
          <p className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-white mt-1">
            {passedDaysCount} <span className="text-sm font-normal text-slate-500">/ ৯ দিন</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">রিভিশন প্রয়োজন</p>
          <p className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-white mt-1">
            {progress.weakSoundIds.length} <span className="text-sm font-normal text-slate-500">টি ধ্বনি</span>
          </p>
        </div>
      </section>

      {/* Weak Sounds Spaced Revision Banner */}
      {progress.weakSoundIds.length > 0 && (
        <section className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-2">
                <RotateCcw className="w-4 h-4" />
                আপনার জন্য ব্যক্তিগত রিভিশন পরামর্শ
              </h2>
              <p className="text-sm text-amber-900/90 dark:text-amber-200/80">
                গত অনুশীলন বা পরীক্ষায় এই ধ্বনিগুলোতে ভুল হয়েছিল। নতুন পাঠে যাওয়ার আগে একবার দেখে নিন:
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {progress.weakSoundIds.slice(0, 6).map((id) => {
                const s = getPhonemeById(id);
                if (!s) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onStartDay(s.day, s.id)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-sm font-medium text-amber-950 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="font-ipa mr-1">{s.ipa}</span> ({s.id})
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 10-Day Curriculum Roadmap */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">১০ দিনের সম্পূর্ণ পাঠ্যসূচি</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              প্রতিদিনের পরীক্ষায় অন্তত ৮০% (১২/১৫) পেলে পরের দিন আনলক হবে। আগে শেখা যেকোনো দিন সবসময় রিভিশন করতে পারবেন।
            </p>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            ২৪ ব্যঞ্জনধ্বনি · ২০ স্বরধ্বনি (৮ ডিপথংসহ)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DAYS.map((dayPlan) => {
            const isCurrent = dayPlan.day === progress.currentDay;
            const dayDateKey = getDateForDay(progress, dayPlan.day);
            const dayDateBn = formatBengaliDateKey(dayDateKey);
            const testRec = progress.dailyTests[dayPlan.day];
            const isPassed = dayPlan.isRevisionDay
              ? Boolean(progress.finalExam && progress.finalExam.percentage >= 80)
              : Boolean(testRec?.passed);
            const learnedInDay = dayPlan.soundIds.filter((id) =>
              progress.learnedSoundIds.includes(id),
            ).length;
            const dayPct = Math.round((learnedInDay / dayPlan.soundIds.length) * 100);
            const lastLearnedIso = dayPlan.soundIds
              .map((id) => progress.soundLearnedDates?.[id])
              .filter((v): v is string => Boolean(v))
              .sort()
              .pop();
            const dayResumeSoundId = dayPlan.isRevisionDay
              ? undefined
              : getResumeSoundIdForDay(progress, dayPlan.day, dayPlan.soundIds);

            return (
              <div
                key={dayPlan.day}
                className={`rounded-2xl border p-5 transition-colors flex flex-col justify-between gap-4 bg-white dark:bg-slate-900 ${
                  isCurrent
                    ? 'border-teal-600 dark:border-teal-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                      দিন {dayPlan.day} · {dayDateBn}
                    </span>
                    {isPassed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        উত্তীর্ণ {testRec ? `(${testRec.percentage}%)` : progress.finalExam ? `(${progress.finalExam.percentage}%)` : ''}
                      </span>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                        {learnedInDay}/{dayPlan.soundIds.length} শেখা
                        {isCurrent ? ' · নির্বাচিত' : ''}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{dayPlan.titleBn}</h3>
                    <p className="text-xs font-ipa text-slate-500 dark:text-slate-400 mt-0.5">
                      {dayPlan.isRevisionDay ? 'সব ৪৪ ধ্বনি' : `ধ্বনি ${dayPlan.soundIds[0]}–${dayPlan.soundIds[dayPlan.soundIds.length - 1]}`} · {dayPlan.subtitleBn}
                    </p>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300">{dayPlan.goalBn}</p>

                  {lastLearnedIso && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      সর্বশেষ শেখা: {formatBengaliDate(lastLearnedIso)}
                    </p>
                  )}

                  {!dayPlan.isRevisionDay && (() => {
                    const dayCheck = getDayCompletionStatus(progress, dayPlan);
                    const practiceStepsDone = dayCheck.items
                      .filter((i) => i.id !== 'lesson' && i.id !== 'test' && i.done)
                      .length;
                    return (
                      <p
                        className={`text-xs font-medium tabular-nums ${
                          dayCheck.isAllDone
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {dayCheck.isAllDone
                          ? 'এই দিনের সব পাঠ, অনুশীলন ও পরীক্ষা সম্পন্ন ✓'
                          : `অনুশীলন মোড: ${toBengaliDigits(practiceStepsDone)}/৪ সম্পন্ন · মোট ধাপ: ${toBengaliDigits(dayCheck.completedSteps)}/${toBengaliDigits(dayCheck.totalSteps)}`}
                      </p>
                    );
                  })()}

                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isPassed ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-teal-700 dark:bg-teal-400'
                      }`}
                      style={{ width: `${dayPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {dayPlan.isRevisionDay ? (
                    <button
                      type="button"
                      onClick={onOpenFinalExam}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      চূড়ান্ত পরীক্ষা ও রিভিশন
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onStartDay(dayPlan.day, dayResumeSoundId)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" />
                        {learnedInDay === 0
                          ? 'পাঠ শুরু করুন'
                          : learnedInDay < dayPlan.soundIds.length
                            ? `ধ্বনি #${dayResumeSoundId} থেকে চালিয়ে যান`
                            : 'পাঠ রিভিশন করুন'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartDailyTest(dayPlan.day)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        পরীক্ষা (১৫ প্রশ্ন)
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Core Phonics Principles for Bengali Beginners */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
          শুরু করার আগে ৪টি জরুরি কথা
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-sm">
          <div className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">১. অক্ষরের নাম ≠ ধ্বনি</p>
            <p className="text-slate-600 dark:text-slate-400">
              "S" অক্ষরের নাম "এস", কিন্তু এর ধ্বনি শুধু "স্"। "C" কখনো /k/ (cat), আবার কখনো /s/ (city)।
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">২. একই ধ্বনির অনেক বানান</p>
            <p className="text-slate-600 dark:text-slate-400">
              যেমন /f/ ধ্বনি আসতে পারে f (fish), ff (off) এবং ph (phone) — তিনটি ভিন্ন বানান থেকে।
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">৩. বাংলা উচ্চারণ শুধু সাহায্যকারী</p>
            <p className="text-slate-600 dark:text-slate-400">
              /θ/, /ð/, /v/, /f/, /ʒ/, /ɜː/ — এসব ইংরেজি ধ্বনির হুবহু বাংলা অক্ষর নেই। অডিও শুনে অভ্যাস করুন।
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">৪. উচ্চারণভেদে পার্থক্য</p>
            <p className="text-slate-600 dark:text-slate-400">
              আমরা ব্রিটিশ (UK) ৪৪-ধ্বনি কাঠামো ব্যবহার করছি; যেখানে আমেরিকান উচ্চারণ আলাদা, তা প্রতিটি পাঠে বলা আছে।
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
