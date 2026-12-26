export type PhonemeCategory = 'consonant' | 'short-vowel' | 'long-vowel' | 'diphthong';

export type ArticulationPlace =
  | 'bilabial'
  | 'labiodental'
  | 'dental'
  | 'alveolar'
  | 'postalveolar'
  | 'palatal'
  | 'velar'
  | 'glottal'
  | 'vowel-front'
  | 'vowel-central'
  | 'vowel-back'
  | 'diphthong';

export interface ExampleWord {
  word: string;
  ipa: string;
  meaningBn: string;
  /** Exact substring inside `word` (case-insensitive) to visually highlight */
  highlight: string;
  position: 'শুরু' | 'মাঝে' | 'শেষে' | 'শুরু ও শেষে';
  positionNoteBn: string;
}

export interface BlendingItem {
  phonemes: string[];
  word: string;
  meaningBn: string;
  tipBn: string;
}

export interface SegmentingItem {
  word: string;
  phonemes: string[];
  meaningBn: string;
  tipBn: string;
}

export interface MiniQuizItem {
  questionBn: string;
  options: string[];
  correctIndex: number;
  explanationBn: string;
}

export interface MouthPosition {
  tongueBn: string;
  lipsBn: string;
  teethBn: string;
  airflowBn: string;
  voiced: boolean;
  place: ArticulationPlace;
}

export interface PhonemeLesson {
  /** Consistent numbering 1–44 across the entire app */
  id: number;
  /** Day 1–9 */
  day: number;
  /** Clean symbol shown prominently, e.g. "s", "sh", "a", "ee" */
  symbol: string;
  /** British English IPA symbol, e.g. "/s/", "/ʃ/", "/æ/" */
  ipa: string;
  /** Display name in Bengali */
  titleBn: string;
  category: PhonemeCategory;
  categoryBn: string;
  /** Multiple common spellings (graphemes) representing this sound */
  spellings: string[];
  /** Letter-vs-sound clarification in Bengali */
  letterVsSoundBn: string;
  /** Approximate Bengali sound aid */
  bengaliApprox: string;
  /** Explicit warning that Bengali approximation is only an aid */
  approxWarningBn: string;
  /** Simple, slow, beginner-friendly Bengali explanation */
  explanationBn: string;
  mouth: MouthPosition;
  /** At least 5 common English example words */
  examples: ExampleWord[];
  /** Blending drills */
  blending: BlendingItem[];
  /** Segmenting drills */
  segmenting: SegmentingItem[];
  /** Common mistake Bengali speakers make + fix */
  commonMistakeBn: string;
  /** Accent difference note (e.g., British vs American) */
  accentNoteBn: string;
  /** Quick mastery quiz for this sound */
  miniQuiz: MiniQuizItem[];
  /** Optional difficulty flag to trigger warm-up revision reminder */
  isChallenging?: boolean;
  /** Text spoken by TTS to demonstrate the sound clearly inside a word/cue */
  speechCue: string;
}

export interface DayPlan {
  day: number;
  titleBn: string;
  subtitleBn: string;
  soundIds: number[];
  goalBn: string;
  isRevisionDay?: boolean;
}

export type TestQuestionType = 'mcq' | 'listen' | 'blend' | 'segment' | 'reading';

export type SkillCategory =
  | 'recognition'
  | 'reading'
  | 'blending'
  | 'segmenting'
  | 'listening'
  | 'pronunciation';

export interface TestQuestion {
  id: string;
  type: TestQuestionType;
  skill: SkillCategory;
  phonemeId: number;
  promptBn: string;
  audioWord?: string;
  phonemeTiles?: string[];
  wordToSegment?: string;
  options: string[];
  /** For segmenting questions, exact expected sequence of phoneme IPA strings */
  correctSequence?: string[];
  correctIndex: number;
  explanationBn: string;
}

export interface DailyTestRecord {
  day: number;
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  date: string;
  weakSoundIds: number[];
}

export interface RevisionEntry {
  id: string;
  date: string;
  labelBn: string;
  soundIds: number[];
  type: 'lesson' | 'practice' | 'daily-test' | 'final-exam';
  noteBn: string;
}

export interface FinalExamResult {
  date: string;
  totalScore: number;
  totalQuestions: number;
  percentage: number;
  skillBreakdown: Record<SkillCategory, { correct: number; total: number }>;
  weakSoundIds: number[];
  pronunciationCheckedCount: number;
}

export interface UserProgress {
  /** Highest unlocked day (1–10) */
  unlockedDay: number;
  /** Currently focused learning day (1–10) */
  currentDay: number;
  /** Last studied phoneme ID (1–44) so learner never restarts from #1 */
  lastSoundId?: number;
  /** ISO timestamp of last study activity */
  lastStudyDate?: string;
  /** Course start date in YYYY-MM-DD local format */
  startDate?: string;
  /** Optional custom date (YYYY-MM-DD) chosen for each day (1–10) */
  dayDates?: Record<number, string>;
  /** Exact ISO date each sound ID (1–44) was marked learned */
  soundLearnedDates?: Record<number, string>;
  /** Phoneme IDs (1–44) marked as learned/mastered */
  learnedSoundIds: number[];
  /** Phoneme IDs flagged as weak due to mistakes */
  weakSoundIds: number[];
  /** Best/latest daily test records keyed by day (1–9) */
  dailyTests: Record<number, DailyTestRecord>;
  /** Revision log (newest first) */
  revisionHistory: RevisionEntry[];
  /** Final Day 10 exam result */
  finalExam?: FinalExamResult;
  /** Number of pronunciation practices attempted */
  pronunciationAttempts: number;
  /** Best pronunciation accuracy percentage (0–100) per phoneme ID (1–44) */
  pronunciationBestScores?: Record<number, number>;
  /** Cumulative scan-ring fill percentage (0–100) per phoneme ID (1–44) */
  pronunciationRingProgress?: Record<number, number>;
  /** Lowercased English words practiced per phoneme ID (1–44) */
  practicedWords?: Record<number, string[]>;
  /** Phoneme IDs (1–44) practiced/completed per practice mode */
  practicedModes?: Partial<Record<PracticeModeKey, number[]>>;
  /** Theme preference */
  theme: 'light' | 'dark';
}

export type PracticeModeKey = 'listen' | 'blend' | 'segment' | 'pronounce';
