import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import { ALL_PHONEMES, buildDay10FinalExam, getPhonemeById } from '../data/curriculum';
import { FinalExamResult, SkillCategory } from '../types/phonics';
import { speakText } from '../utils/speech';
import { AudioControls } from './AudioControls';

interface Day10ExamViewProps {
  existingResult?: FinalExamResult;
  preferredVoiceName?: string;
  onComplete: (result: FinalExamResult) => void;
  onReviseSound: (day: number, soundId: number) => void;
  onBackToDashboard: () => void;
}

const SKILL_NAMES_BN: Record<SkillCategory, string> = {
  recognition: 'ধ্বনি শনাক্তকরণ',
  reading: 'শব্দ পড়া (IPA)',
  blending: 'শব্দ জোড়া দেওয়া',
  segmenting: 'ধ্বনি ভাঙা',
  listening: 'শুনে বোঝা',
  pronunciation: 'উচ্চারণ অনুশীলন (স্ব-মূল্যায়ন)',
};

const PRONUNCIATION_DRILL_WORDS = [
  { word: 'think', ipa: '/θɪŋk/', meaningBn: 'চিন্তা করা', soundId: 29 },
  { word: 'this', ipa: '/ðɪs/', meaningBn: 'এটি', soundId: 30 },
  { word: 'van', ipa: '/væn/', meaningBn: 'ভ্যান গাড়ি', soundId: 19 },
  { word: 'ship', ipa: '/ʃɪp/', meaningBn: 'জাহাজ', soundId: 25 },
  { word: 'bird', ipa: '/bɜːd/', meaningBn: 'পাখি', soundId: 35 },
  { word: 'boat', ipa: '/bəʊt/', meaningBn: 'নৌকা', soundId: 40 },
];

export const Day10ExamView: React.FC<Day10ExamViewProps> = ({
  existingResult,
  preferredVoiceName,
  onComplete,
  onReviseSound,
  onBackToDashboard,
}) => {
  const questions = useMemo(() => buildDay10FinalExam(), []);
  const [stage, setStage] = useState<'revision' | 'exam' | 'pronounce' | 'result'>(
    existingResult ? 'result' : 'revision',
  );
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [pronChecked, setPronChecked] = useState<string[]>([]);
  const [result, setResult] = useState<FinalExamResult | undefined>(existingResult);

  const handleFinishAll = () => {
    const breakdown: Record<SkillCategory, { correct: number; total: number }> = {
      recognition: { correct: 0, total: 0 },
      reading: { correct: 0, total: 0 },
      blending: { correct: 0, total: 0 },
      segmenting: { correct: 0, total: 0 },
      listening: { correct: 0, total: 0 },
      pronunciation: { correct: pronChecked.length, total: PRONUNCIATION_DRILL_WORDS.length },
    };

    let totalScore = 0;
    const weakSet = new Set<number>();

    questions.forEach((item, i) => {
      breakdown[item.skill].total += 1;
      if (answers[i] === item.correctIndex) {
        breakdown[item.skill].correct += 1;
        totalScore += 1;
      } else {
        weakSet.add(item.phonemeId);
      }
    });

    const totalQuestions = questions.length;
    const percentage = Math.round((totalScore / totalQuestions) * 100);

    const finalRes: FinalExamResult = {
      date: new Date().toISOString(),
      totalScore,
      totalQuestions,
      percentage,
      skillBreakdown: breakdown,
      weakSoundIds: Array.from(weakSet).sort((a, b) => a - b),
      pronunciationCheckedCount: pronChecked.length,
    };

    setResult(finalRes);
    setStage('result');
    onComplete(finalRes);
  };

  if (stage === 'revision') {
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
          <span className="text-xs text-slate-500 dark:text-slate-400">
            দিন ১০ · চূড়ান্ত রিভিশন ও মূল্যায়ন
          </span>
        </div>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            দিন ১০: সব ৪৪টি ধ্বনি ঝালিয়ে নিন
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
            যেকোনো ধ্বনিতে ক্লিক করে শুনে নিন। প্রস্তুত হলে ৩০টি প্রশ্নের চূড়ান্ত মূল্যায়ন ও ৬টি উচ্চারণ অনুশীলন শুরু করুন।
          </p>

          <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-11 gap-2">
            {ALL_PHONEMES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => speakText(p.speechCue, { rate: 0.85, voiceName: preferredVoiceName })}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:border-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors flex flex-col items-center gap-0.5 cursor-pointer"
                title={`${p.id}. ${p.titleBn} — শুনুন`}
              >
                <span className="text-[10px] text-slate-400 tabular-nums">{p.id}</span>
                <span className="font-ipa text-sm font-bold text-teal-800 dark:text-teal-300">
                  {p.ipa}
                </span>
                <Volume2 className="w-3 h-3 text-slate-400" />
              </button>
            ))}
          </div>

          <div className="pt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setQIdx(0);
                setPronChecked([]);
                setStage('exam');
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm cursor-pointer"
            >
              চূড়ান্ত পরীক্ষা শুরু করুন ({questions.length} প্রশ্ন + উচ্চারণ)
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (stage === 'pronounce') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
          <p className="text-xs text-teal-700 dark:text-teal-400 font-semibold">
            চূড়ান্ত ধাপ · উচ্চারণ অনুশীলন (স্ব-মূল্যায়ন)
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            শেষ ৬টি গুরুত্বপূর্ণ শব্দ শুনে জোরে উচ্চারণ করুন
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            মনে রাখবেন: ব্রাউজার নিখুঁত উচ্চারণ মাপতে পারে না। প্রতিটি শব্দ অডিওতে শুনে নিজে পরিষ্কারভাবে বলুন এবং টিক দিন।
          </p>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
            {PRONUNCIATION_DRILL_WORDS.map((item) => {
              const checked = pronChecked.includes(item.word);
              return (
                <div
                  key={item.word}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      {item.word}
                    </span>
                    <span className="font-ipa text-sm text-teal-700 dark:text-teal-400 ml-2">
                      {item.ipa}
                    </span>
                    <span className="text-sm text-slate-500 dark:text-slate-400 ml-2">
                      — {item.meaningBn}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AudioControls
                      text={item.word}
                      compact
                      preferredVoiceName={preferredVoiceName}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPronChecked((prev) =>
                          prev.includes(item.word)
                            ? prev.filter((w) => w !== item.word)
                            : [...prev, item.word],
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        checked
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                          : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {checked ? 'বলেছি' : 'টিক দিন'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleFinishAll}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm cursor-pointer"
            >
              চূড়ান্ত ফলাফল দেখুন
              <Award className="w-4 h-4" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (stage === 'result' && result) {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-teal-700 dark:text-teal-400">
                দিন ১০ · চূড়ান্ত মূল্যায়নের ফলাফল
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-7 h-7 text-teal-700 dark:text-teal-400" />
                {result.percentage >= 80
                  ? 'অভিনন্দন! আপনি ৪৪টি ধ্বনি দক্ষতার সাথে সম্পন্ন করেছেন!'
                  : 'চমৎকার চেষ্টা! দুর্বল দক্ষতাগুলো আবার ঝালিয়ে নিন।'}
              </h1>
            </div>
            <div className="text-right">
              <div className="font-display text-4xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
                {result.percentage}%
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                {result.totalScore} / {result.totalQuestions} সঠিক
              </div>
            </div>
          </div>

          {/* Skill Category Breakdown */}
          <div className="space-y-3 pt-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              দক্ষতাভিত্তিক ফলাফল
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(Object.keys(SKILL_NAMES_BN) as SkillCategory[]).map((skill) => {
                const entry = result.skillBreakdown[skill];
                const pct = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
                return (
                  <div
                    key={skill}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {SKILL_NAMES_BN[skill]}
                      </span>
                      <span className="tabular-nums font-medium text-slate-600 dark:text-slate-300">
                        {entry.correct}/{entry.total} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct >= 80
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : pct >= 50
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStage('revision')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              রিভিশন ও আবার পরীক্ষা দিন
            </button>
            <button
              type="button"
              onClick={onBackToDashboard}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium cursor-pointer"
            >
              ড্যাশবোর্ডে ফিরুন
            </button>
          </div>
        </section>

        {result.weakSoundIds.length > 0 && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              যে ধ্বনিগুলো আরও অনুশীলন করা ভালো
            </h2>
            <div className="flex flex-wrap gap-2">
              {result.weakSoundIds.map((id) => {
                const s = getPhonemeById(id);
                if (!s) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onReviseSound(s.day, s.id)}
                    className="px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-sm font-medium text-amber-950 dark:text-amber-100 hover:bg-amber-100 cursor-pointer"
                  >
                    <span className="font-ipa font-bold mr-1">{s.ipa}</span> ({s.titleBn})
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Active Exam Stage
  const q = questions[qIdx];
  const picked = answers[qIdx];
  const answered = picked !== undefined;
  const correct = picked === q.correctIndex;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">
          দিন ১০ চূড়ান্ত পরীক্ষা · {SKILL_NAMES_BN[q.skill]}
        </span>
        <span className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
          প্রশ্ন {qIdx + 1} / {questions.length}
        </span>
      </div>

      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-teal-700 dark:bg-teal-400 transition-all duration-300"
          style={{ width: `${((qIdx + (answered ? 1 : 0)) / questions.length) * 100}%` }}
        />
      </div>

      <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
          {q.promptBn}
        </h2>

        {q.audioWord && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4">
            <AudioControls
              text={q.audioWord}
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
            if (answered) {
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
                disabled={answered}
                onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                className={`p-4 rounded-xl border text-left text-sm sm:text-base transition-colors cursor-pointer disabled:cursor-default ${cls}`}
              >
                <span className={q.type === 'segment' || q.type === 'reading' ? 'font-ipa font-semibold' : ''}>
                  {opt}
                </span>
              </button>
            );
          })}
        </div>

        {answered && (
          <div
            className={`rounded-xl p-4 text-sm ${
              correct
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
            }`}
          >
            <strong className="inline-flex items-center gap-1 mr-1">
              {correct ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
              {correct ? 'সঠিক!' : 'ভুল:'}
            </strong>
            {q.explanationBn}
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
          {qIdx < questions.length - 1 ? (
            <button
              type="button"
              disabled={!answered}
              onClick={() => setQIdx((i) => i + 1)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
            >
              পরবর্তী প্রশ্ন
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!answered}
              onClick={() => setStage('pronounce')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
            >
              উচ্চারণ অনুশীলন ধাপে যান
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </article>
    </div>
  );
};
