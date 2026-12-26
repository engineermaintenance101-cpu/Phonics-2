import {
  DailyTestRecord,
  DayPlan,
  FinalExamResult,
  PracticeModeKey,
  RevisionEntry,
  UserProgress,
} from '../types/phonics';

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

export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
}

export function isModeDoneForSound(
  progress: UserProgress,
  mode: PracticeModeKey,
  soundId: number,
): boolean {
  if (mode === 'pronounce' && (progress.pronunciationRingProgress?.[soundId] ?? 0) >= 100) {
    return true;
  }
  const list = progress.practicedModes?.[mode];
  return Array.isArray(list) && list.includes(soundId);
}

export interface DayChecklistItem {
  id: 'lesson' | PracticeModeKey | 'test';
  labelBn: string;
  done: boolean;
  doneCount: number;
  totalCount: number;
  remainingIds: number[];
  actionLabelBn: string;
}

export function getDayCompletionStatus(
  progress: UserProgress,
  dayPlan: DayPlan,
): {
  isAllDone: boolean;
  completedSteps: number;
  totalSteps: number;
  percentage: number;
  items: DayChecklistItem[];
} {
  const ids = dayPlan.soundIds;
  const total = ids.length;

  const lessonRem = ids.filter((id) => !progress.learnedSoundIds.includes(id));
  const listenRem = ids.filter((id) => !isModeDoneForSound(progress, 'listen', id));
  const blendRem = ids.filter((id) => !isModeDoneForSound(progress, 'blend', id));
  const segmentRem = ids.filter((id) => !isModeDoneForSound(progress, 'segment', id));
  const pronounceRem = ids.filter((id) => !isModeDoneForSound(progress, 'pronounce', id));
  const testPassed = Boolean(progress.dailyTests[dayPlan.day]?.passed);

  const items: DayChecklistItem[] = [
    {
      id: 'lesson',
      labelBn: 'পাঠ ও ধ্বনি শেখা',
      done: lessonRem.length === 0,
      doneCount: total - lessonRem.length,
      totalCount: total,
      remainingIds: lessonRem,
      actionLabelBn: lessonRem.length === 0 ? 'রিভিশন করুন' : 'বাকি পাঠ পড়ুন',
    },
    {
      id: 'listen',
      labelBn: 'শুনে চেনা অনুশীলন',
      done: listenRem.length === 0,
      doneCount: total - listenRem.length,
      totalCount: total,
      remainingIds: listenRem,
      actionLabelBn: listenRem.length === 0 ? 'আবার করুন' : 'অনুশীলন করুন',
    },
    {
      id: 'blend',
      labelBn: 'শব্দ জোড়া দেওয়া',
      done: blendRem.length === 0,
      doneCount: total - blendRem.length,
      totalCount: total,
      remainingIds: blendRem,
      actionLabelBn: blendRem.length === 0 ? 'আবার করুন' : 'অনুশীলন করুন',
    },
    {
      id: 'segment',
      labelBn: 'ধ্বনি ভাঙা অনুশীলন',
      done: segmentRem.length === 0,
      doneCount: total - segmentRem.length,
      totalCount: total,
      remainingIds: segmentRem,
      actionLabelBn: segmentRem.length === 0 ? 'আবার করুন' : 'অনুশীলন করুন',
    },
    {
      id: 'pronounce',
      labelBn: 'উচ্চারণ বৃত্ত (১০০%)',
      done: pronounceRem.length === 0,
      doneCount: total - pronounceRem.length,
      totalCount: total,
      remainingIds: pronounceRem,
      actionLabelBn: pronounceRem.length === 0 ? 'আবার করুন' : 'বৃত্ত ভরাট করুন',
    },
    {
      id: 'test',
      labelBn: 'দৈনিক পরীক্ষা (৮০%+)',
      done: testPassed,
      doneCount: testPassed ? 1 : 0,
      totalCount: 1,
      remainingIds: testPassed ? [] : ids,
      actionLabelBn: testPassed ? 'পুনরায় দিন' : 'পরীক্ষা দিন',
    },
  ];

  const completedSteps = items.filter((item) => item.done).length;
  const totalSteps = items.length;
  const percentage = Math.round((completedSteps / totalSteps) * 100);

  return {
    isAllDone: completedSteps === totalSteps,
    completedSteps,
    totalSteps,
    percentage,
    items,
  };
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
    practicedWords: {},
    practicedModes: {
      listen: [],
      blend: [],
      segment: [],
      pronounce: [],
    },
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
      practicedWords:
        parsed.practicedWords && typeof parsed.practicedWords === 'object'
          ? parsed.practicedWords
          : {},
      practicedModes:
        parsed.practicedModes && typeof parsed.practicedModes === 'object'
          ? {
              listen: Array.isArray(parsed.practicedModes.listen) ? parsed.practicedModes.listen : [],
              blend: Array.isArray(parsed.practicedModes.blend) ? parsed.practicedModes.blend : [],
              segment: Array.isArray(parsed.practicedModes.segment) ? parsed.practicedModes.segment : [],
              pronounce: Array.isArray(parsed.practicedModes.pronounce)
                ? parsed.practicedModes.pronounce
                : [],
            }
          : { listen: [], blend: [], segment: [], pronounce: [] },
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
