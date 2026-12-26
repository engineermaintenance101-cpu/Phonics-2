import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { buildDailyTestQuestions, getPhonemeById } from '../data/curriculum';
import { DailyTestRecord } from '../types/phonics';
import { AudioControls } from './AudioControls';

interface DailyTestViewProps {
  day: number;
  preferredVoiceName?: string;
  onComplete: (record: DailyTestRecord) => void;
  onReviseSound: (day: number, soundId: number) => void;
  onGoToNextDay: (nextDay: number) => void;
  onBackToDashboard: () => void;
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  mcq: 'বহুনির্বাচনি (MCQ)',
  listen: 'শুনে চেনা',
  blend: 'শব্দ জোড়া দেওয়া',
  segment: 'ধ্বনি ভাঙা',
  reading: 'শব্দ পড়া',
};

export const DailyTestView: React.FC<DailyTestViewProps> = ({
  day,
  preferredVoiceName,
  onComplete,
  onReviseSound,
  onGoToNextDay,
  onBackToDashboard,
}) => {
  const questions = useMemo(() => buildDailyTestQuestions(day), [day]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const q = questions[currentIdx];
  const picked = answers[currentIdx];
  const isAnswered = picked !== undefined;
  const isCorrect = picked === q?.correctIndex;

  const handleSelect = (optIdx: number) => {
    if (isAnswered) return;
    setAnswers((prev) => ({ ...prev, [currentIdx]: optIdx }));
  };

  const handleFinish = () => {
    let score = 0;
    const weakSet = new Set<number>();
    questions.forEach((item, i) => {
      if (answers[i] === item.correctIndex) {
        score += 1;
      } else {
        weakSet.add(item.phonemeId);
      }
    });
    const total = questions.length;
    const percentage = Math.round((score / total) * 100);
    const passed = percentage >= 80;
    const record: DailyTestRecord = {
      day,
      score,
      total,
      percentage,
      passed,
      date: new Date().toISOString(),
      weakSoundIds: Array.from(weakSet).sort((a, b) => a - b),
    };
    setSubmitted(true);
    onComplete(record);
  };

  const handleRetake = () => {
    setAnswers({});
    setCurrentIdx(0);
    setSubmitted(false);
  };

  if (submitted) {
    const score = questions.reduce(
      (acc, item, i) => acc + (answers[i] === item.correctIndex ? 1 : 0),
      0,
    );
    const pct = Math.round((score / questions.length) * 100);
    const passed = pct >= 80;
    const weakIds = Array.from(
      new Set(
        questions
          .filter((item, i) => answers[i] !== item.correctIndex)
          .map((item) => item.phonemeId),
      ),
    ).sort((a, b) => a - b);

    return (
      <div className="space-y-6">
        <div
          className={`rounded-2xl border p-6 sm:p-8 space-y-4 ${
            passed
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
              : 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                দিন {day} দৈনিক পরীক্ষার ফলাফল
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {passed ? (
                  <>
                    <CheckCircle2 className="w-7 h-7 text-emerald-700 dark:text-emerald-400" />
                    অভিনন্দন! আপনি উত্তীর্ণ হয়েছেন!
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-7 h-7 text-amber-700 dark:text-amber-400" />
                    আরও একটু রিভিশন দরকার (লক্ষ্য: ৮০%)
                  </>
                )}
              </h1>
            </div>
            <div className="text-right">
              <div className="font-display text-4xl font-bold tabular-nums text-slate-900 dark:text-white">
                {pct}%
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                {score} / {questions.length} সঠিক
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-200">
            {passed
              ? day < 9
                ? `আপনি দিন ${day}-এর ধ্বনিগুলো দারুণভাবে আয়ত্ত করেছেন। এখন দিন ${day + 1} আনলক হয়ে গেছে!`
                : 'দারুণ সাফল্য! সব ৯টি দিনের পাঠ সম্পন্ন হয়েছে — এবার দিন ১০-এর চূড়ান্ত পরীক্ষা আনলক হয়েছে!'
              : 'চিন্তার কিছু নেই — শেখা একটি ধীর প্রক্রিয়া। নিচে আপনার যে ধ্বনিগুলোতে ভুল হয়েছে, তার ব্যক্তিগত রিভিশন তালিকা দেওয়া হলো। সেগুলো দেখে আবার পরীক্ষা দিন।'}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            {passed && day < 10 && (
              <button
                type="button"
                onClick={() => onGoToNextDay(day + 1)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer"
              >
                {day < 9 ? `দিন ${day + 1} শুরু করুন` : 'দিন ১০ চূড়ান্ত পরীক্ষায় যান'}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm font-medium cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              আবার পরীক্ষা দিন
            </button>
            <button
              type="button"
              onClick={onBackToDashboard}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
            >
              ড্যাশবোর্ডে ফিরুন
            </button>
          </div>
        </div>

        {/* Personalized Revision Lesson for Missed Sounds */}
        {weakIds.length > 0 && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              আপনার ব্যক্তিগত রিভিশন পাঠ ({weakIds.length}টি ধ্বনি)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              এই ধ্বনিগুলোর প্রশ্নে ভুল হয়েছে। প্রতিটি ধ্বনির সাধারণ ভুল ও মূল উদাহরণ আবার দেখে নিন:
            </p>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {weakIds.map((id) => {
                const s = getPhonemeById(id);
                if (!s) return null;
                return (
                  <div
                    key={id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="font-ipa text-lg font-bold text-teal-700 dark:text-teal-400">
                          {s.ipa}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {s.titleBn}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {s.commonMistakeBn}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onReviseSound(s.day, s.id)}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-teal-800 dark:text-teal-300 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      এই ধ্বনিটি আবার শিখুন
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          ড্যাশবোর্ডে ফিরুন
        </button>
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          দিন {day} দৈনিক পরীক্ষা · প্রশ্ন {currentIdx + 1} / {questions.length}
        </span>
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-teal-700 dark:bg-teal-400 transition-all duration-300"
          style={{ width: `${((currentIdx + (isAnswered ? 1 : 0)) / questions.length) * 100}%` }}
        />
      </div>

      <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          প্রশ্নের ধরন: {QUESTION_TYPE_LABELS[q.type]} · উত্তীর্ণ হতে অন্তত ৮০% (১২/১৫) প্রয়োজন
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
          {q.promptBn}
        </h2>

        {q.audioWord && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4">
            <AudioControls
              text={q.audioWord}
              labelBn={q.type === 'listen' ? 'শব্দটি শুনুন:' : 'উদাহরণ শুনুন:'}
              preferredVoiceName={preferredVoiceName}
            />
          </div>
        )}

        {q.phonemeTiles && (
          <div className="flex flex-wrap items-center gap-2.5">
            {q.phonemeTiles.map((tile, i) => (
              <React.Fragment key={i}>
                <span className="px-4 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 font-ipa text-xl font-bold text-teal-800 dark:text-teal-300">
                  {tile}
                </span>
                {i < q.phonemeTiles!.length - 1 && (
                  <span className="font-bold text-slate-400">+</span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {q.options.map((opt, optIdx) => {
            let cls =
              'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 text-slate-800 dark:text-slate-100';
            if (isAnswered) {
              if (optIdx === q.correctIndex) {
                cls =
                  'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-semibold';
              } else if (optIdx === picked) {
                cls =
                  'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200';
              } else {
                cls = 'border-slate-200 dark:border-slate-800 text-slate-400';
              }
            }
            return (
              <button
                key={optIdx}
                type="button"
                disabled={isAnswered}
                onClick={() => handleSelect(optIdx)}
                className={`p-4 rounded-xl border text-left text-sm sm:text-base transition-colors cursor-pointer disabled:cursor-default ${cls}`}
              >
                <span className={q.type === 'segment' ? 'font-ipa font-semibold' : ''}>{opt}</span>
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <div
            className={`rounded-xl p-4 text-sm space-y-1 ${
              isCorrect
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
            }`}
          >
            <p className="font-bold flex items-center gap-1.5">
              {isCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> সঠিক উত্তর!
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" /> ভুল হয়েছে:
                </>
              )}
            </p>
            <p>{q.explanationBn}</p>
          </div>
        )}

        <div className="flex items-center justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
          {currentIdx < questions.length - 1 ? (
            <button
              type="button"
              disabled={!isAnswered}
              onClick={() => setCurrentIdx((i) => i + 1)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
            >
              পরবর্তী প্রশ্ন
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!isAnswered}
              onClick={handleFinish}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
            >
              ফলাফল দেখুন
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </article>
    </div>
  );
};
