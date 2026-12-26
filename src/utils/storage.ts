import { DailyTestRecord, FinalExamResult, RevisionEntry, UserProgress } from '../types/phonics';

const STORAGE_KEY = 'phonics_master_progress_v1';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateKey(dateKey: string, daysToAdd: number): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return getLocalDateKey();
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + daysToAdd);
  return getLocalDateKey(d);
}

export function getDateForDay(progress: UserProgress, day: number): string {
  const custom = progress.dayDates?.[day];
  if (custom && /^\d{4}-\d{2}-\d{2}$/.test(custom)) return custom;
  const base =
    progress.startDate && /^\d{4}-\d{2}-\d{2}$/.test(progress.startDate)
      ? progress.startDate
      : getLocalDateKey();
  return addDaysToDateKey(base, Math.max(0, day - 1));
}

export function formatBengaliDateKey(dateKey?: string): string {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getResumeSoundIdForDay(
  progress: UserProgress,
  day: number,
  daySoundIds: number[],
): number {
  if (daySoundIds.length === 0) return 1;
  // 1. If the last studied sound is inside this day AND not yet learned, resume right on it
  if (
    progress.lastSoundId &&
    daySoundIds.includes(progress.lastSoundId) &&
    !progress.learnedSoundIds.includes(progress.lastSoundId)
  ) {
    return progress.lastSoundId;
  }
  // 2. Otherwise jump to the FIRST unlearned sound of this day (never restarting from #1 if earlier sounds are done!)
  const firstUnlearned = daySoundIds.find((id) => !progress.learnedSoundIds.includes(id));
  if (firstUnlearned !== undefined) return firstUnlearned;
  // 3. If all sounds of this day are learned, reopen the last studied sound in this day (or last sound of day)
  if (progress.lastSoundId && daySoundIds.includes(progress.lastSoundId)) {
    return progress.lastSoundId;
  }
  return daySoundIds[daySoundIds.length - 1];
}

export function getDefaultProgress(): UserProgress {
  return {
    unlockedDay: 1,
    currentDay: 1,
    lastSoundId: 1,
    startDate: getLocalDateKey(),
    dayDates: {},
    soundLearnedDates: {},
    learnedSoundIds: [],
    weakSoundIds: [],
    dailyTests: {},
    revisionHistory: [],
    pronunciationAttempts: 0,
    pronunciationBestScores: {},
    pronunciationRingProgress: {},
    theme: 'light',
  };
}

export function loadProgress(): UserProgress {
  if (typeof window === 'undefined') return getDefaultProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const learnedIds = Array.isArray(parsed.learnedSoundIds) ? parsed.learnedSoundIds : [];
    const inferredLastSound =
      typeof parsed.lastSoundId === 'number' && parsed.lastSoundId >= 1 && parsed.lastSoundId <= 44
        ? parsed.lastSoundId
        : learnedIds.length > 0
          ? Math.min(44, Math.max(...learnedIds) + 1)
          : 1;
    return {
      ...getDefaultProgress(),
      ...parsed,
      lastSoundId: inferredLastSound,
      startDate:
        typeof parsed.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.startDate)
          ? parsed.startDate
          : getLocalDateKey(),
      dayDates: parsed.dayDates && typeof parsed.dayDates === 'object' ? parsed.dayDates : {},
      soundLearnedDates:
        parsed.soundLearnedDates && typeof parsed.soundLearnedDates === 'object'
          ? parsed.soundLearnedDates
          : {},
      learnedSoundIds: learnedIds,
      weakSoundIds: Array.isArray(parsed.weakSoundIds) ? parsed.weakSoundIds : [],
      revisionHistory: Array.isArray(parsed.revisionHistory) ? parsed.revisionHistory : [],
      dailyTests: parsed.dailyTests && typeof parsed.dailyTests === 'object' ? parsed.dailyTests : {},
      pronunciationBestScores:
        parsed.pronunciationBestScores && typeof parsed.pronunciationBestScores === 'object'
          ? parsed.pronunciationBestScores
          : {},
      pronunciationRingProgress:
        parsed.pronunciationRingProgress && typeof parsed.pronunciationRingProgress === 'object'
          ? parsed.pronunciationRingProgress
          : {},
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return getDefaultProgress();
  }
}

export function saveProgress(progress: UserProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetStoredProgress(): UserProgress {
  const fresh = getDefaultProgress();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return fresh;
}

export function formatBengaliDate(isoDate?: string): string {
  const d = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function appendRevisionLog(
  current: UserProgress,
  entry: Omit<RevisionEntry, 'id' | 'date'>,
): RevisionEntry[] {
  const item: RevisionEntry = {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: new Date().toISOString(),
    ...entry,
  };
  return [item, ...current.revisionHistory].slice(0, 40);
}

export function recordDailyTestProgress(
  current: UserProgress,
  record: DailyTestRecord,
): UserProgress {
  const prevBest = current.dailyTests[record.day];
  const mergedRecord: DailyTestRecord =
    prevBest && prevBest.percentage > record.percentage && prevBest.passed
      ? { ...prevBest, date: record.date }
      : record;

  const unlockedDay = record.passed
    ? Math.min(10, Math.max(current.unlockedDay, record.day + 1))
    : current.unlockedDay;

  const weakSet = new Set(current.weakSoundIds);
  record.weakSoundIds.forEach((id) => weakSet.add(id));

  // If the learner passed with 100%, clear weak sounds from this day
  if (record.passed && record.weakSoundIds.length === 0) {
    const dayStart = (record.day - 1) * 5 + 1;
    const dayEnd = Math.min(44, record.day * 5);
    for (let id = dayStart; id <= dayEnd; id++) weakSet.delete(id);
  }

  return {
    ...current,
    unlockedDay,
    dailyTests: {
      ...current.dailyTests,
      [record.day]: mergedRecord,
    },
    weakSoundIds: Array.from(weakSet).sort((a, b) => a - b),
    revisionHistory: appendRevisionLog(current, {
      labelBn: `দিন ${record.day} দৈনিক পরীক্ষা (${record.percentage}%)`,
      soundIds: record.weakSoundIds,
      type: 'daily-test',
      noteBn: record.passed
        ? 'সফলভাবে উত্তীর্ণ! পরবর্তী দিন আনলক হয়েছে।'
        : '৮০% হয়নি — দুর্বল ধ্বনিগুলো রিভিশন করুন।',
    }),
  };
}

export function recordFinalExamProgress(
  current: UserProgress,
  result: FinalExamResult,
): UserProgress {
  const weakSet = new Set([...current.weakSoundIds, ...result.weakSoundIds]);
  return {
    ...current,
    finalExam: result,
    weakSoundIds: Array.from(weakSet).sort((a, b) => a - b),
    revisionHistory: appendRevisionLog(current, {
      labelBn: `দিন ১০ চূড়ান্ত পরীক্ষা (${result.percentage}%)`,
      soundIds: result.weakSoundIds,
      type: 'final-exam',
      noteBn: `${result.totalScore}/${result.totalQuestions} সঠিক উত্তর।`,
    }),
  };
}
