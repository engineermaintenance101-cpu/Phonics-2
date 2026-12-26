import { useEffect, useRef, useState } from 'react';
import { Moon, Sun, WifiOff } from 'lucide-react';
import { DailyTestView } from './components/DailyTestView';
import { Dashboard } from './components/Dashboard';
import { Day10ExamView } from './components/Day10ExamView';
import { PracticeModes } from './components/PracticeModes';
import { ProgressView } from './components/ProgressView';
import { SoundLessonView } from './components/SoundLessonView';
import { getPhonemesForDay } from './data/curriculum';
import { DailyTestRecord, FinalExamResult, PracticeModeKey, UserProgress } from './types/phonics';
import { stopSpeaking } from './utils/speech';
import {
  hideSplashScreenSafely,
  registerBackButtonHandler,
  subscribeNetworkStatus,
  syncStatusBarTheme,
} from './utils/nativeBridge';
import {
  appendRevisionLog,
  getResumeSoundIdForDay,
  loadProgress,
  recordDailyTestProgress,
  recordFinalExamProgress,
  resetStoredProgress,
  saveProgress,
} from './utils/storage';

type ViewMode = 'dashboard' | 'lesson' | 'practice' | 'daily-test' | 'final-exam' | 'progress';

export default function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [view, setView] = useState<ViewMode>('dashboard');
  const [activeDay, setActiveDay] = useState<number>(() => loadProgress().currentDay || 1);
  const [activeSoundId, setActiveSoundId] = useState<number>(() => {
    const saved = loadProgress();
    const day = saved.currentDay || 1;
    const daySounds = getPhonemesForDay(Math.min(day, 9));
    return getResumeSoundIdForDay(
      saved,
      Math.min(day, 9),
      daySounds.map((s) => s.id),
    );
  });
  const [practiceDay, setPracticeDay] = useState<number | undefined>(undefined);
  const [practiceInitialTab, setPracticeInitialTab] = useState<PracticeModeKey | undefined>(
    undefined,
  );
  const [practiceInitialSoundId, setPracticeInitialSoundId] = useState<number | undefined>(
    undefined,
  );
  const [preferredVoiceName, setPreferredVoiceName] = useState<string | undefined>(undefined);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const viewRef = useRef<ViewMode>('dashboard');

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  // Persist progress automatically to localStorage
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Native Android lifecycle: hide splash, hardware back button, and network status
  useEffect(() => {
    hideSplashScreenSafely();
    const unsubNetwork = subscribeNetworkStatus(setIsOnline);
    const unsubBack = registerBackButtonHandler(() => {
      if (viewRef.current !== 'dashboard') {
        stopSpeaking();
        setView('dashboard');
        return true;
      }
      return false;
    });
    return () => {
      unsubNetwork();
      unsubBack();
    };
  }, []);

  // Sync Tailwind dark class on <html> and native Android status bar
  useEffect(() => {
    const root = document.documentElement;
    if (progress.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    syncStatusBarTheme(progress.theme);
  }, [progress.theme]);

  // Stop speech when switching major views
  useEffect(() => {
    stopSpeaking();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view, activeDay, activeSoundId]);

  const toggleTheme = () => {
    setProgress((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleStartDay = (day: number, soundId?: number) => {
    if (day === 10) {
      setProgress((prev) => ({
        ...prev,
        currentDay: 10,
        lastStudyDate: new Date().toISOString(),
      }));
      setView('final-exam');
      return;
    }
    const daySounds = getPhonemesForDay(day);
    const chosenId =
      soundId ??
      getResumeSoundIdForDay(
        progress,
        day,
        daySounds.map((s) => s.id),
      );
    setActiveDay(day);
    setActiveSoundId(chosenId);
    setProgress((prev) => ({
      ...prev,
      currentDay: day,
      lastSoundId: chosenId,
      lastStudyDate: new Date().toISOString(),
    }));
    setView('lesson');
  };

  const handleSelectSound = (soundId: number) => {
    setActiveSoundId(soundId);
    setProgress((prev) => ({
      ...prev,
      lastSoundId: soundId,
      lastStudyDate: new Date().toISOString(),
    }));
  };

  const handleChangeStartDate = (dateKey: string) => {
    setProgress((prev) => ({
      ...prev,
      startDate: dateKey,
      dayDates: {},
    }));
  };

  const handleChangeDayDate = (day: number, dateKey: string) => {
    setProgress((prev) => ({
      ...prev,
      dayDates: {
        ...(prev.dayDates || {}),
        [day]: dateKey,
      },
    }));
  };

  const handleMarkLearned = (soundId: number) => {
    setProgress((prev) => {
      const nowIso = new Date().toISOString();
      const updatedDates = {
        ...(prev.soundLearnedDates || {}),
        [soundId]: prev.soundLearnedDates?.[soundId] || nowIso,
      };
      if (prev.learnedSoundIds.includes(soundId)) {
        return {
          ...prev,
          lastSoundId: soundId,
          lastStudyDate: nowIso,
          soundLearnedDates: updatedDates,
        };
      }
      return {
        ...prev,
        lastSoundId: soundId,
        lastStudyDate: nowIso,
        soundLearnedDates: updatedDates,
        learnedSoundIds: [...prev.learnedSoundIds, soundId].sort((a, b) => a - b),
        weakSoundIds: prev.weakSoundIds.filter((id) => id !== soundId),
        revisionHistory: appendRevisionLog(prev, {
          labelBn: `ধ্বনি #${soundId} শেখা সম্পন্ন`,
          soundIds: [soundId],
          type: 'lesson',
          noteBn: 'পাঠ ও অনুশীলন সম্পন্ন করা হয়েছে।',
        }),
      };
    });
  };

  const handleRecordMistake = (soundId: number) => {
    setProgress((prev) => {
      if (prev.weakSoundIds.includes(soundId)) return prev;
      return {
        ...prev,
        weakSoundIds: [...prev.weakSoundIds, soundId].sort((a, b) => a - b),
      };
    });
  };

  const handleLogPractice = (soundId: number, labelBn: string) => {
    setProgress((prev) => ({
      ...prev,
      revisionHistory: appendRevisionLog(prev, {
        labelBn,
        soundIds: [soundId],
        type: 'practice',
        noteBn: 'ইন্টারেক্টিভ অনুশীলন সফলভাবে সম্পন্ন।',
      }),
    }));
  };

  const handleRecordPronunciationAttempt = () => {
    setProgress((prev) => ({
      ...prev,
      pronunciationAttempts: prev.pronunciationAttempts + 1,
    }));
  };

  const handleSavePronunciationScore = (soundId: number, accuracyPercent: number) => {
    setProgress((prev) => {
      const currentScores = prev.pronunciationBestScores || {};
      const prevBest = currentScores[soundId] ?? 0;
      if (accuracyPercent <= prevBest) return prev;
      return {
        ...prev,
        pronunciationBestScores: {
          ...currentScores,
          [soundId]: accuracyPercent,
        },
      };
    });
  };

  const handleUpdatePronunciationRing = (soundId: number, newFillPercent: number) => {
    setProgress((prev) => {
      const currentMap = prev.pronunciationRingProgress || {};
      const clamped = Math.max(0, Math.min(100, Math.round(newFillPercent)));
      const prevFill = currentMap[soundId] ?? 0;
      const nextModes = { ...(prev.practicedModes || {}) };
      let modesChanged = false;
      if (clamped >= 100) {
        const list = Array.isArray(nextModes.pronounce) ? nextModes.pronounce : [];
        if (!list.includes(soundId)) {
          nextModes.pronounce = [...list, soundId].sort((a, b) => a - b);
          modesChanged = true;
        }
      }
      if (clamped <= prevFill && !modesChanged) return prev;
      return {
        ...prev,
        pronunciationRingProgress: {
          ...currentMap,
          [soundId]: Math.max(prevFill, clamped),
        },
        practicedModes: nextModes,
      };
    });
  };

  const handleMarkWordPracticed = (soundId: number, word: string) => {
    const clean = word.trim().toLowerCase();
    if (!clean) return;
    setProgress((prev) => {
      const current = prev.practicedWords || {};
      const list = Array.isArray(current[soundId]) ? current[soundId] : [];
      if (list.includes(clean)) return prev;
      return {
        ...prev,
        lastStudyDate: new Date().toISOString(),
        practicedWords: {
          ...current,
          [soundId]: [...list, clean],
        },
      };
    });
  };

  const handleMarkModePracticed = (soundId: number, mode: PracticeModeKey) => {
    setProgress((prev) => {
      const current = prev.practicedModes || {};
      const list = Array.isArray(current[mode]) ? current[mode] : [];
      if (list.includes(soundId)) return prev;
      return {
        ...prev,
        lastStudyDate: new Date().toISOString(),
        practicedModes: {
          ...current,
          [mode]: [...list, soundId].sort((a, b) => a - b),
        },
      };
    });
  };

  const handleOpenPractice = (
    day?: number,
    tab?: PracticeModeKey,
    soundId?: number,
  ) => {
    setPracticeDay(day);
    setPracticeInitialTab(tab);
    setPracticeInitialSoundId(soundId);
    setView('practice');
  };

  const handleDailyTestComplete = (record: DailyTestRecord) => {
    setProgress((prev) => recordDailyTestProgress(prev, record));
  };

  const handleFinalExamComplete = (result: FinalExamResult) => {
    setProgress((prev) => recordFinalExamProgress(prev, result));
  };

  const handleResetProgress = () => {
    const fresh = resetStoredProgress();
    setProgress({ ...fresh, theme: progress.theme });
    setActiveDay(1);
    setActiveSoundId(1);
    setView('dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F9] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Clean single-row Top Bar (3 zones) */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            PHONICS MASTER
          </button>

          {/* Zone 2: Primary nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className={`hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'dashboard' ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''
              }`}
            >
              ড্যাশবোর্ড
            </button>
            <button
              type="button"
              onClick={() => handleStartDay(Math.min(progress.currentDay, 9))}
              className={`hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'lesson' ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''
              }`}
            >
              আজকের পাঠ
            </button>
            <button
              type="button"
              onClick={() => handleOpenPractice(undefined, undefined, undefined)}
              className={`hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'practice' ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''
              }`}
            >
              অনুশীলন
            </button>
            <button
              type="button"
              onClick={() => setView('progress')}
              className={`hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'progress' ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''
              }`}
            >
              অগ্রগতি ({progress.learnedSoundIds.length}/44)
            </button>
          </nav>

          {/* Zone 3: Theme Toggle + Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={progress.theme === 'dark' ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}
              title={progress.theme === 'dark' ? 'লাইট মোড' : 'ডার্ক মোড'}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {progress.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => handleStartDay(progress.currentDay)}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              দিন {progress.currentDay} পাঠ
            </button>
          </div>
        </div>

        {/* Mobile compact nav row */}
        <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800/80 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto text-xs font-medium">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className={`whitespace-nowrap shrink-0 px-2 py-1 ${
              view === 'dashboard' ? 'text-teal-700 dark:text-teal-400 font-bold' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            ড্যাশবোর্ড
          </button>
          <button
            type="button"
            onClick={() => handleStartDay(Math.min(progress.currentDay, 9))}
            className={`whitespace-nowrap shrink-0 px-2 py-1 ${
              view === 'lesson' ? 'text-teal-700 dark:text-teal-400 font-bold' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            আজকের পাঠ
          </button>
          <button
            type="button"
            onClick={() => handleOpenPractice(undefined, undefined, undefined)}
            className={`whitespace-nowrap shrink-0 px-2 py-1 ${
              view === 'practice' ? 'text-teal-700 dark:text-teal-400 font-bold' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            অনুশীলন
          </button>
          <button
            type="button"
            onClick={() => setView('progress')}
            className={`whitespace-nowrap shrink-0 px-2 py-1 ${
              view === 'progress' ? 'text-teal-700 dark:text-teal-400 font-bold' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            অগ্রগতি ({progress.learnedSoundIds.length}/44)
          </button>
        </div>
      </header>

      {/* Subtle Offline Banner (shown ONLY when internet is disconnected) */}
      {!isOnline && (
        <div
          role="status"
          className="border-b border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 px-4 py-2 text-xs text-amber-950 dark:text-amber-100 flex items-center justify-center gap-2 text-center"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            ইন্টারনেট সংযোগ নেই — সব ৪৪টি পাঠ, ৮৮০টি শব্দ ও আপনার অগ্রগতি অফলাইনেই কাজ করবে (শুধু "AI গভীর যাচাই"-এর জন্য ইন্টারনেট প্রয়োজন)।
          </span>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {view === 'dashboard' && (
          <Dashboard
            progress={progress}
            onStartDay={handleStartDay}
            onStartDailyTest={(day) => {
              setActiveDay(day);
              setView('daily-test');
            }}
            onOpenPractice={handleOpenPractice}
            onOpenFinalExam={() => setView('final-exam')}
            onChangeStartDate={handleChangeStartDate}
          />
        )}

        {view === 'lesson' && (
          <SoundLessonView
            day={activeDay}
            progress={progress}
            selectedSoundId={activeSoundId}
            learnedSoundIds={progress.learnedSoundIds}
            preferredVoiceName={preferredVoiceName}
            onVoiceChange={setPreferredVoiceName}
            onSelectDay={handleStartDay}
            onChangeDayDate={handleChangeDayDate}
            onSelectSound={handleSelectSound}
            onMarkLearned={handleMarkLearned}
            onRecordMistake={handleRecordMistake}
            onStartDailyTest={(day) => {
              setActiveDay(day);
              setView('daily-test');
            }}
            onOpenPractice={handleOpenPractice}
            onBackToDashboard={() => setView('dashboard')}
          />
        )}

        {view === 'practice' && (
          <PracticeModes
            initialDay={practiceDay}
            initialTab={practiceInitialTab}
            initialSoundId={practiceInitialSoundId}
            preferredVoiceName={preferredVoiceName}
            pronunciationBestScores={progress.pronunciationBestScores || {}}
            pronunciationRingProgress={progress.pronunciationRingProgress || {}}
            practicedWords={progress.practicedWords || {}}
            practicedModes={progress.practicedModes || {}}
            onVoiceChange={setPreferredVoiceName}
            onRecordMistake={handleRecordMistake}
            onRecordPronunciationAttempt={handleRecordPronunciationAttempt}
            onSavePronunciationScore={handleSavePronunciationScore}
            onUpdatePronunciationRing={handleUpdatePronunciationRing}
            onMarkWordPracticed={handleMarkWordPracticed}
            onMarkModePracticed={handleMarkModePracticed}
            onLogPractice={handleLogPractice}
          />
        )}

        {view === 'daily-test' && (
          <DailyTestView
            day={activeDay}
            preferredVoiceName={preferredVoiceName}
            onComplete={handleDailyTestComplete}
            onReviseSound={handleStartDay}
            onGoToNextDay={(nextDay) => handleStartDay(nextDay)}
            onBackToDashboard={() => setView('dashboard')}
          />
        )}

        {view === 'final-exam' && (
          <Day10ExamView
            existingResult={progress.finalExam}
            preferredVoiceName={preferredVoiceName}
            onComplete={handleFinalExamComplete}
            onReviseSound={handleStartDay}
            onBackToDashboard={() => setView('dashboard')}
          />
        )}

        {view === 'progress' && (
          <ProgressView
            progress={progress}
            preferredVoiceName={preferredVoiceName}
            onOpenSound={handleStartDay}
            onResetProgress={handleResetProgress}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B1120] py-5 px-4 sm:px-6 text-center text-xs text-slate-500 dark:text-slate-400">
        PHONICS MASTER – 44 SOUNDS IN 10 DAYS · ব্রিটিশ ইংরেজি ৪৪-ধ্বনি ফনিক্স কাঠামো · আপনার অগ্রগতি ব্রাউজারেই সুরক্ষিত থাকে।
      </footer>
    </div>
  );
}
