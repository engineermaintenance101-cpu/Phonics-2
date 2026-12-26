import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Ear,
  Lock,
  Mic,
  Play,
  Puzzle,
  RotateCcw,
  Scissors,
  Volume2,
  XCircle,
} from 'lucide-react';
import { ALL_PHONEMES, DAYS, getPhonemesForDay } from '../data/curriculum';
import { PhonemeLesson } from '../types/phonics';
import {
  blobToBase64,
  evaluatePronunciationAudio,
  isMediaRecorderSupported,
  pickSupportedAudioMime,
  PronunciationEvaluationResult,
} from '../utils/audioRecorder';
import { speakText } from '../utils/speech';
import { AudioControls } from './AudioControls';
import { PronunciationScanRing } from './PronunciationScanRing';

type PracticeTab = 'listen' | 'blend' | 'segment' | 'pronounce';

const MAX_RECORD_SECONDS = 5;

function calculateRingIncrement(accuracyPercent: number, hasClearSpeech: boolean): number {
  if (!hasClearSpeech) return 0;
  if (accuracyPercent >= 85) return 30;
  if (accuracyPercent >= 70) return 20;
  if (accuracyPercent >= 50) return 15;
  return 0;
}

interface PracticeModesProps {
  initialDay?: number;
  preferredVoiceName?: string;
  pronunciationBestScores?: Record<number, number>;
  pronunciationRingProgress?: Record<number, number>;
  onVoiceChange: (name: string) => void;
  onRecordMistake: (soundId: number) => void;
  onRecordPronunciationAttempt: () => void;
  onSavePronunciationScore?: (soundId: number, accuracyPercent: number) => void;
  onUpdatePronunciationRing?: (soundId: number, newFillPercent: number) => void;
  onLogPractice: (soundId: number, labelBn: string) => void;
}

export const PracticeModes: React.FC<PracticeModesProps> = ({
  initialDay,
  preferredVoiceName,
  pronunciationBestScores = {},
  pronunciationRingProgress = {},
  onVoiceChange,
  onRecordMistake,
  onRecordPronunciationAttempt,
  onSavePronunciationScore,
  onUpdatePronunciationRing,
  onLogPractice,
}) => {
  const [tab, setTab] = useState<PracticeTab>('listen');
  const [scopeDay, setScopeDay] = useState<number>(initialDay || 0); // 0 = all 44
  const [index, setIndex] = useState<number>(0);

  // Listen & Identify state
  const [listenPick, setListenPick] = useState<number | null>(null);

  // Word Blending state
  const [selectedBlendOption, setSelectedBlendOption] = useState<string | null>(null);
  const [spokenTiles, setSpokenTiles] = useState<number[]>([]);

  // Sound Segmentation state
  const [segBuilt, setSegBuilt] = useState<string[]>([]);
  const [segChecked, setSegChecked] = useState<boolean>(false);

  // Pronunciation Practice state (real audio recording + biometric scan ring)
  const [recorderSupported] = useState(() => isMediaRecorderSupported());
  const [exampleWordIdx, setExampleWordIdx] = useState<number>(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<PronunciationEvaluationResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [ringShake, setRingShake] = useState(false);
  const [lockedNotice, setLockedNotice] = useState(false);
  const [localRingProgress, setLocalRingProgress] = useState<Record<number, number>>({});
  const [lastRingDelta, setLastRingDelta] = useState<number | null>(null);
  const [meaningPick, setMeaningPick] = useState<string | null>(null);
  const [wrongMeaningPicks, setWrongMeaningPicks] = useState<string[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userAudioRef = useRef<HTMLAudioElement | null>(null);

  const pool: PhonemeLesson[] = useMemo(() => {
    if (scopeDay === 0) return ALL_PHONEMES;
    return getPhonemesForDay(scopeDay);
  }, [scopeDay]);

  const safeIdx = index % Math.max(1, pool.length);
  const currentSound = pool[safeIdx] || ALL_PHONEMES[0];

  const getRingFill = (soundId: number): number => {
    const stored = Math.max(
      pronunciationRingProgress[soundId] ?? 0,
      localRingProgress[soundId] ?? 0,
    );
    // Preserve completion for sounds already passed at >=90% earlier
    const legacyCompleted = (pronunciationBestScores[soundId] ?? 0) >= 90 ? 100 : 0;
    return Math.min(100, Math.max(stored, legacyCompleted));
  };

  const currentRingFill = getRingFill(currentSound.id);
  const isPronunciationPassed = currentRingFill >= 100;
  const isPronunciationLocked = tab === 'pronounce' && !isPronunciationPassed;
  const completedRingsInScope = pool.filter((s) => getRingFill(s.id) >= 100).length;

  const stopAudioMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioLevel(0);
  };

  const cleanupRecordingHandles = () => {
    stopAudioMeter();
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupRecordingHandles();
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const triggerLockedFeedback = () => {
    setLockedNotice(true);
    setRingShake(false);
    // Retrigger animation cleanly on repeated clicks
    requestAnimationFrame(() => setRingShake(true));
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      setRingShake(false);
    }, 450);
  };

  const resetItemState = () => {
    cleanupRecordingHandles();
    setListenPick(null);
    setSelectedBlendOption(null);
    setSpokenTiles([]);
    setSegBuilt([]);
    setSegChecked(false);
    setExampleWordIdx(0);
    setIsRecording(false);
    setRecordSeconds(0);
    setIsEvaluating(false);
    setLockedNotice(false);
    setRingShake(false);
    setLastRingDelta(null);
    setMeaningPick(null);
    setWrongMeaningPicks([]);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setEvaluation(null);
    setMicError(null);
  };

  const handleNext = () => {
    if (isPronunciationLocked) {
      triggerLockedFeedback();
      return;
    }
    resetItemState();
    setIndex((prev) => prev + 1);
  };

  const handleTabChange = (nextTab: PracticeTab) => {
    setTab(nextTab);
    resetItemState();
  };

  const handleScopeChange = (dayNum: number) => {
    setScopeDay(dayNum);
    setIndex(0);
    resetItemState();
  };

  // --- Data derived deterministically for Listen & Identify ---
  const listenData = useMemo(() => {
    const example = currentSound.examples[safeIdx % currentSound.examples.length] || currentSound.examples[0];
    const distractors = ALL_PHONEMES.filter((p) => p.id !== currentSound.id)
      .filter((p, idx) => (idx + currentSound.id) % 5 === 0 || p.category === currentSound.category)
      .slice(0, 3);
    const rawOptions = [currentSound, ...distractors];
    const rotated = rawOptions.map((_, i) => rawOptions[(i + safeIdx + currentSound.id) % rawOptions.length]);
    return { example, options: rotated, correctIdx: rotated.findIndex((p) => p.id === currentSound.id) };
  }, [currentSound, safeIdx]);

  // --- Data for Word Blending ---
  const blendData = useMemo(() => {
    const item = currentSound.blending[0];
    const others = ALL_PHONEMES.filter((p) => p.id !== currentSound.id)
      .slice(safeIdx % 20, (safeIdx % 20) + 3)
      .map((p) => p.examples[0]?.word || p.speechCue);
    const unique = Array.from(new Set([item.word, ...others.filter((w) => w !== item.word)])).slice(0, 4);
    const rotated = unique.map((_, i) => unique[(i + currentSound.id) % unique.length]);
    return { item, options: rotated };
  }, [currentSound, safeIdx]);

  // --- Data for Sound Segmentation ---
  const segData = useMemo(() => {
    const item = currentSound.segmenting[0];
    const distractors = ['/s/', '/t/', '/p/', '/k/', '/m/', '/æ/', '/ɪ/', '/ɒ/']
      .filter((ipa) => !item.phonemes.includes(ipa))
      .slice(0, 3);
    const bank = Array.from(new Set([...item.phonemes, ...distractors]));
    const rotatedBank = bank.map((_, i) => bank[(i + safeIdx + 1) % bank.length]);
    return { item, bank: rotatedBank };
  }, [currentSound, safeIdx]);

  const segIsCorrect =
    segChecked &&
    segBuilt.length === segData.item.phonemes.length &&
    segBuilt.every((ph, i) => ph === segData.item.phonemes[i]);

  // --- Real audio recording & evaluation handler ---
  const targetExample =
    currentSound.examples[exampleWordIdx % currentSound.examples.length] ||
    currentSound.examples[0];
  const targetPronWord = targetExample?.word || currentSound.speechCue;
  const targetPronIpa = targetExample?.ipa || currentSound.ipa;
  const targetMeaningBn = targetExample?.meaningBn || '';

  // Deterministic 4-choice Bengali meaning options for the active pronunciation word
  const meaningOptions = useMemo(() => {
    const correct = targetMeaningBn.trim();
    if (!correct) return [];
    const candidates: string[] = [];
    const step = 3;
    let cursor = (currentSound.id * 7 + exampleWordIdx * 3) % ALL_PHONEMES.length;
    for (let tries = 0; tries < ALL_PHONEMES.length && candidates.length < 3; tries++) {
      const p = ALL_PHONEMES[cursor % ALL_PHONEMES.length];
      cursor += step;
      if (p.id === currentSound.id) continue;
      const ex = p.examples[(exampleWordIdx + tries) % p.examples.length];
      const m = ex?.meaningBn?.trim();
      if (m && m !== correct && !candidates.includes(m)) {
        candidates.push(m);
      }
    }
    const raw = [correct, ...candidates];
    const shift = (currentSound.id + exampleWordIdx) % raw.length;
    return raw.map((_, i) => raw[(i + shift) % raw.length]);
  }, [currentSound.id, exampleWordIdx, targetMeaningBn]);

  const stopRecordingAndEvaluate = () => {
    stopAudioMeter();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      stopRecordingAndEvaluate();
      return;
    }

    if (!recorderSupported) {
      setMicError('আপনার ব্রাউজারে অডিও রেকর্ডিং সমর্থিত নয়। অনুগ্রহ করে আধুনিক Chrome, Edge বা Safari ব্যবহার করুন।');
      return;
    }

    setEvaluation(null);
    setMicError(null);
    setLockedNotice(false);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      // Real-time microphone energy meter for the biometric scan ring
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.6;
          source.connect(analyser);
          audioContextRef.current = ctx;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const sampleLevel = () => {
            analyser.getByteTimeDomainData(dataArray);
            let sumSquares = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const norm = (dataArray[i] - 128) / 128;
              sumSquares += norm * norm;
            }
            const rms = Math.sqrt(sumSquares / dataArray.length);
            setAudioLevel(Math.min(1, rms * 3.8));
            rafRef.current = requestAnimationFrame(sampleLevel);
          };
          rafRef.current = requestAnimationFrame(sampleLevel);
        }
      } catch {
        // Fallback gracefully if Web Audio analyser isn't available
      }

      const mimeType = pickSupportedAudioMime();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      } catch {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopAudioMeter();
        setIsRecording(false);
        const actualMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualMime });

        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (blob.size < 800) {
          setMicError('খুব কম সময়ের অডিও রেকর্ড হয়েছে। বৃত্তে ট্যাপ করে অন্তত ১–২ সেকেন্ড পরিষ্কার করে শব্দটি বলুন।');
          return;
        }

        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setIsEvaluating(true);
        onRecordPronunciationAttempt();

        try {
          const base64 = await blobToBase64(blob);
          const result = await evaluatePronunciationAudio({
            audioBase64: base64,
            mimeType: actualMime,
            targetWord: targetPronWord,
            targetIpa: targetPronIpa,
            phonemeIpa: currentSound.ipa,
            phonemeTitleBn: currentSound.titleBn,
            commonMistakeBn: currentSound.commonMistakeBn,
          });
          setEvaluation(result);

          const gain = calculateRingIncrement(result.accuracyPercent, result.hasClearSpeech);
          setLastRingDelta(gain);

          if (result.hasClearSpeech) {
            const score = result.accuracyPercent;
            onSavePronunciationScore?.(currentSound.id, score);
            if (gain > 0) {
              const nextFill = Math.min(100, getRingFill(currentSound.id) + gain);
              setLocalRingProgress((prev) => ({
                ...prev,
                [currentSound.id]: nextFill,
              }));
              onUpdatePronunciationRing?.(currentSound.id, nextFill);
              if (nextFill >= 100) {
                setLockedNotice(false);
              }
            } else if (score < 50) {
              onRecordMistake(currentSound.id);
            }
          }

          onLogPractice(
            currentSound.id,
            gain > 0
              ? `উচ্চারণ যাচাই: ${targetPronWord} (${result.accuracyPercent}%, +${gain}%)`
              : `উচ্চারণ যাচাই: ${targetPronWord} (${result.accuracyPercent}%)`,
          );
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'উচ্চারণ যাচাই করতে সমস্যা হয়েছে।';
          setMicError(msg);
        } finally {
          setIsEvaluating(false);
        }
      };

      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start();

      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      // Auto-stop after 5 seconds so audio stays tiny and analysis returns fast
      autoStopRef.current = setTimeout(() => {
        stopRecordingAndEvaluate();
      }, MAX_RECORD_SECONDS * 1000);
    } catch (err: unknown) {
      cleanupRecordingHandles();
      setIsRecording(false);
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicError('মাইক্রোফোন ব্যবহারের অনুমতি পাওয়া যায়নি। ব্রাউজার অ্যাড্রেস বারের অনুমতি চালু করে আবার চেষ্টা করুন।');
      } else if (name === 'NotFoundError') {
        setMicError('কোনো মাইক্রোফোন পাওয়া যায়নি। অনুগ্রহ করে মাইক্রোফোন সংযোগ করুন।');
      } else {
        setMicError('মাইক্রোফোন চালু করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            ইন্টারেক্টিভ অনুশীলন কেন্দ্র
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            শুনে চেনা, শব্দ জোড়া দেওয়া, ধ্বনি ভাঙা এবং উচ্চারণ অনুশীলন — প্রতিটি মোডেই তাৎক্ষণিক বাংলা ব্যাখ্যা।
          </p>
        </div>

        <div className="flex items-center gap-2 text-sm">
          <label htmlFor="practice-scope" className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
            পাঠ নির্বাচন:
          </label>
          <select
            id="practice-scope"
            value={scopeDay}
            onChange={(e) => handleScopeChange(Number(e.target.value))}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value={0}>সব ৪৪টি ধ্বনি</option>
            {DAYS.filter((d) => !d.isRevisionDay).map((d) => (
              <option key={d.day} value={d.day}>
                দিন {d.day} (ধ্বনি {d.soundIds[0]}–{d.soundIds[d.soundIds.length - 1]})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70">
        {(
          [
            { id: 'listen', label: 'শুনে চেনা', icon: Ear },
            { id: 'blend', label: 'শব্দ জোড়া দেওয়া', icon: Puzzle },
            { id: 'segment', label: 'ধ্বনি ভাঙা', icon: Scissors },
            { id: 'pronounce', label: 'উচ্চারণ অনুশীলন', icon: Mic },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => handleTabChange(id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === id
                ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Practice Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            ধ্বনি {currentSound.id} / 44 · {currentSound.categoryBn}
          </span>
          <span className="tabular-nums flex items-center gap-3">
            {tab === 'pronounce' && (
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                বৃত্ত সম্পন্ন: {completedRingsInScope} / {pool.length}
              </span>
            )}
            <span>অনুশীলন {safeIdx + 1} / {pool.length}</span>
          </span>
        </div>

        {/* MODE B: LISTEN & IDENTIFY */}
        {tab === 'listen' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                অডিওটি শুনুন এবং কোন লক্ষ্য ধ্বনিটি "{listenData.example.position}"-এ আছে তা চিনুন
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                শব্দের বাংলা অর্থ: <strong>{listenData.example.meaningBn}</strong>
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4">
              <AudioControls
                text={listenData.example.word}
                labelBn="শব্দটি শুনুন:"
                preferredVoiceName={preferredVoiceName}
                onVoiceChange={onVoiceChange}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {listenData.options.map((opt, i) => {
                const answered = listenPick !== null;
                const isCorrect = i === listenData.correctIdx;
                let cls =
                  'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 text-slate-800 dark:text-slate-100';
                if (answered) {
                  if (isCorrect) {
                    cls =
                      'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200';
                  } else if (i === listenPick) {
                    cls =
                      'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200';
                  } else {
                    cls = 'border-slate-200 dark:border-slate-800 text-slate-400';
                  }
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={answered}
                    onClick={() => {
                      setListenPick(i);
                      if (i !== listenData.correctIdx) {
                        onRecordMistake(currentSound.id);
                      } else {
                        onLogPractice(currentSound.id, `শুনে চেনা: ${currentSound.ipa}`);
                      }
                    }}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                  >
                    <div className="font-ipa text-xl font-bold">{opt.ipa}</div>
                    <div className="text-sm mt-0.5">{opt.titleBn}</div>
                    <div className="text-xs opacity-75 mt-1">{opt.bengaliApprox}</div>
                  </button>
                );
              })}
            </div>

            {listenPick !== null && (
              <div
                className={`rounded-xl p-4 text-sm space-y-1 ${
                  listenPick === listenData.correctIdx
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                }`}
              >
                <p className="font-bold flex items-center gap-1.5">
                  {listenPick === listenData.correctIdx ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> দারুণ! একদম সঠিক উত্তর।
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" /> এবার হয়নি — সঠিক ব্যাখ্যা দেখুন:
                    </>
                  )}
                </p>
                <p>
                  শব্দটি ছিল <strong>{listenData.example.word}</strong> ({listenData.example.ipa}, অর্থ: {listenData.example.meaningBn})।{' '}
                  {listenData.example.positionNoteBn} {currentSound.commonMistakeBn}
                </p>
              </div>
            )}
          </div>
        )}

        {/* MODE C: WORD BLENDING */}
        {tab === 'blend' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                আলাদা ধ্বনিগুলো জোড়া দিয়ে সঠিক শব্দ তৈরি করুন
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                প্রতিটি ধ্বনির কার্ডে ক্লিক করে ধীরে পড়ুন, তারপর নিচের সঠিক শব্দটি বেছে নিন।
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              {blendData.item.phonemes.map((ph, idx) => (
                <React.Fragment key={idx}>
                  <button
                    type="button"
                    onClick={() => {
                      setSpokenTiles((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
                      const clean = ph.replace(/\//g, '');
                      speakText(clean.length <= 2 ? clean : blendData.item.word, {
                        rate: 0.75,
                        voiceName: preferredVoiceName,
                      });
                    }}
                    className={`px-5 py-3 rounded-xl font-ipa text-2xl font-bold border transition-colors cursor-pointer ${
                      spokenTiles.includes(idx)
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-white dark:bg-slate-900 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300 hover:bg-teal-50'
                    }`}
                  >
                    {ph}
                  </button>
                  {idx < blendData.item.phonemes.length - 1 && (
                    <span className="text-xl font-bold text-slate-400">+</span>
                  )}
                </React.Fragment>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {blendData.options.map((w) => {
                const answered = selectedBlendOption !== null;
                const isCorrect = w === blendData.item.word;
                let cls =
                  'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 text-slate-900 dark:text-white';
                if (answered) {
                  if (isCorrect) {
                    cls =
                      'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200';
                  } else if (w === selectedBlendOption) {
                    cls =
                      'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200';
                  } else {
                    cls = 'border-slate-200 dark:border-slate-800 text-slate-400';
                  }
                }
                return (
                  <button
                    key={w}
                    type="button"
                    disabled={answered}
                    onClick={() => {
                      setSelectedBlendOption(w);
                      speakText(blendData.item.word, { rate: 0.88, voiceName: preferredVoiceName });
                      if (w !== blendData.item.word) {
                        onRecordMistake(currentSound.id);
                      } else {
                        onLogPractice(currentSound.id, `ব্লেন্ডিং: ${blendData.item.word}`);
                      }
                    }}
                    className={`py-4 px-3 rounded-xl border font-display text-xl font-bold transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>

            {selectedBlendOption !== null && (
              <div
                className={`rounded-xl p-4 text-sm ${
                  selectedBlendOption === blendData.item.word
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                }`}
              >
                <strong>
                  {selectedBlendOption === blendData.item.word ? 'চমৎকার!' : 'সঠিক উত্তর দেখে নিন:'}
                </strong>{' '}
                {blendData.item.phonemes.join(' + ')} = <strong>{blendData.item.word}</strong> (অর্থ: {blendData.item.meaningBn})।{' '}
                {blendData.item.tipBn}
              </div>
            )}
          </div>
        )}

        {/* MODE D: SOUND SEGMENTATION */}
        {tab === 'segment' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  শব্দটিকে আলাদা ধ্বনিতে ভাঙুন
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  নিচের তালিকা থেকে ক্রমানুসারে সঠিক ধ্বনিগুলো বেছে নিন (মোট {segData.item.phonemes.length}টি ধ্বনি)।
                </p>
              </div>
              <AudioControls
                text={segData.item.word}
                compact
                preferredVoiceName={preferredVoiceName}
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-5 flex flex-wrap items-baseline gap-3">
              <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">
                {segData.item.word}
              </span>
              <span className="text-base text-slate-600 dark:text-slate-300">
                — {segData.item.meaningBn}
              </span>
            </div>

            {/* Selected slots */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                আপনার বাছাই করা ধ্বনির ক্রম (বাদ দিতে ক্লিক করুন):
              </p>
              <div className="flex flex-wrap items-center gap-2 min-h-[52px] p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {segBuilt.length === 0 ? (
                  <span className="text-sm text-slate-400">নিচে থেকে একটি করে ধ্বনি নির্বাচন করুন...</span>
                ) : (
                  segBuilt.map((ph, idx) => (
                    <button
                      key={`${ph}-${idx}`}
                      type="button"
                      disabled={segChecked}
                      onClick={() => setSegBuilt((prev) => prev.filter((_, i) => i !== idx))}
                      className="px-4 py-2 rounded-lg bg-teal-700 text-white font-ipa font-semibold text-base cursor-pointer disabled:cursor-default"
                    >
                      {ph}
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Choice bank */}
            <div className="flex flex-wrap gap-2.5">
              {segData.bank.map((ph) => (
                <button
                  key={ph}
                  type="button"
                  disabled={segChecked || segBuilt.length >= segData.item.phonemes.length}
                  onClick={() => setSegBuilt((prev) => [...prev, ph])}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-600 font-ipa font-semibold text-lg text-slate-800 dark:text-slate-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {ph}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={segBuilt.length !== segData.item.phonemes.length || segChecked}
                onClick={() => {
                  setSegChecked(true);
                  const ok =
                    segBuilt.length === segData.item.phonemes.length &&
                    segBuilt.every((ph, i) => ph === segData.item.phonemes[i]);
                  if (!ok) {
                    onRecordMistake(currentSound.id);
                  } else {
                    onLogPractice(currentSound.id, `ধ্বনি ভাঙা: ${segData.item.word}`);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                উত্তর যাচাই করুন
              </button>
              {!segChecked && segBuilt.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSegBuilt([])}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  মুছে আবার শুরু করুন
                </button>
              )}
            </div>

            {segChecked && (
              <div
                className={`rounded-xl p-4 text-sm ${
                  segIsCorrect
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                }`}
              >
                <strong>{segIsCorrect ? 'সঠিক বিভাজন!' : 'আবার মিলিয়ে দেখুন:'}</strong> সঠিক ক্রম হলো{' '}
                <span className="font-ipa font-semibold">{segData.item.phonemes.join(' · ')}</span>।{' '}
                {segData.item.tipBn}
              </div>
            )}
          </div>
        )}

        {/* MODE E: FAST BIOMETRIC SCAN RING + BENGALI MEANING SELECTOR */}
        {tab === 'pronounce' && (
          <div className="space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                সঠিক উচ্চারণে ধাপে ধাপে বৃত্ত ১০০% ভরাট করুন
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                শুদ্ধতার ওপর ভিত্তি করে প্রতিবার বৃত্তটি <strong>+১৫%</strong>, <strong>+২০%</strong> বা <strong>+৩০%</strong> করে ভরাট হবে। বৃত্ত ১০০% পূর্ণ হলেই পরবর্তী অনুশীলন আনলক হবে। পাশাপাশি বাম পাশে শব্দের সঠিক বাংলা অর্থ বেছে নিন।
              </p>
            </div>

            {/* Word Picker for the current phoneme */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                অনুশীলনের শব্দ:
              </span>
              {currentSound.examples.map((ex, idx) => (
                <button
                  key={ex.word}
                  type="button"
                  disabled={isRecording || isEvaluating}
                  onClick={() => {
                    setExampleWordIdx(idx);
                    setEvaluation(null);
                    setLastRingDelta(null);
                    setMeaningPick(null);
                    setWrongMeaningPicks([]);
                    setMicError(null);
                    setRecordedUrl((prev) => {
                      if (prev) URL.revokeObjectURL(prev);
                      return null;
                    });
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    idx === exampleWordIdx % currentSound.examples.length
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                  }`}
                >
                  {ex.word}
                </button>
              ))}
            </div>

            {/* 2-column layout: Left = Word + Bengali Meaning Quiz | Right = Biometric Scan Ring */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left Column */}
              <div className="lg:col-span-7 flex flex-col gap-5">
                {/* Target Word Card */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      লক্ষ্য ধ্বনি: <span className="font-ipa font-semibold">{currentSound.ipa}</span> · {currentSound.titleBn}
                    </p>
                    <p className="font-display text-4xl font-bold text-slate-900 dark:text-white">
                      {targetPronWord}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      <span className="font-ipa">{targetPronIpa}</span>
                      {meaningPick === targetMeaningBn ? (
                        <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-400">
                          — {targetMeaningBn}
                        </span>
                      ) : (
                        <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                          · নিচে থেকে বাংলা অর্থ বেছে নিন
                        </span>
                      )}
                    </p>
                  </div>
                  <AudioControls
                    text={targetPronWord}
                    preferredVoiceName={preferredVoiceName}
                    onVoiceChange={onVoiceChange}
                  />
                </div>

                {/* Interactive Bengali Meaning Selector */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-3.5 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      "{targetPronWord}" শব্দের সঠিক বাংলা অর্থ সিলেক্ট করুন
                    </h3>
                    {meaningPick === targetMeaningBn && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" /> সঠিক
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {meaningOptions.map((option) => {
                      const isCorrectOption = option === targetMeaningBn;
                      const isSelectedCorrect = meaningPick === targetMeaningBn && isCorrectOption;
                      const isWrongPicked = wrongMeaningPicks.includes(option);

                      let btnCls =
                        'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 hover:border-teal-500';
                      if (isSelectedCorrect) {
                        btnCls =
                          'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100 font-semibold';
                      } else if (isWrongPicked) {
                        btnCls =
                          'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200';
                      }

                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={meaningPick === targetMeaningBn && !isCorrectOption}
                          onClick={() => {
                            if (option === targetMeaningBn) {
                              setMeaningPick(option);
                              onLogPractice(
                                currentSound.id,
                                `বাংলা অর্থ বাছাই: ${targetPronWord} = ${option}`,
                              );
                            } else {
                              setWrongMeaningPicks((prev) =>
                                prev.includes(option) ? prev : [...prev, option],
                              );
                            }
                          }}
                          className={`px-4 py-3 rounded-xl border text-left text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default flex items-center justify-between gap-2 ${btnCls}`}
                        >
                          <span>{option}</span>
                          {isSelectedCorrect && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />}
                          {isWrongPicked && <XCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />}
                        </button>
                      );
                    })}
                  </div>

                  {meaningPick === targetMeaningBn ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                      দারুণ! <strong>{targetPronWord}</strong> মানে <strong>{targetMeaningBn}</strong>। এবার ডানপাশের বৃত্তে ট্যাপ করে উচ্চারণ অনুশীলন করুন।
                    </p>
                  ) : wrongMeaningPicks.length > 0 ? (
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      এটি সঠিক অর্থ নয় — আবার চেষ্টা করুন!
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      সঠিক অর্থটি জানলে উচ্চারণ মনে রাখা অনেক সহজ হয়।
                    </p>
                  )}
                </div>
              </div>

              {/* Right Column: Biometric Scan Ring */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 py-7 px-4 flex flex-col items-center justify-center gap-4">
                {recorderSupported ? (
                  <PronunciationScanRing
                    ringFill={currentRingFill}
                    lastDelta={lastRingDelta}
                    latestScore={evaluation?.hasClearSpeech ? evaluation.accuracyPercent : null}
                    isRecording={isRecording}
                    recordSeconds={recordSeconds}
                    maxSeconds={MAX_RECORD_SECONDS}
                    isEvaluating={isEvaluating}
                    audioLevel={audioLevel}
                    disabled={!recorderSupported}
                    shake={ringShake}
                    onToggleRecord={handleToggleRecording}
                  />
                ) : (
                  <p className="text-sm text-amber-800 dark:text-amber-300 text-center max-w-xs">
                    আপনার ব্রাউজারে অডিও রেকর্ডিং সমর্থিত নয়। অনুগ্রহ করে আধুনিক Chrome, Edge বা Safari ব্যবহার করুন।
                  </p>
                )}

                {recordedUrl && !isRecording && (
                  <button
                    type="button"
                    onClick={() => userAudioRef.current?.play()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    নিজের কণ্ঠ শুনুন
                  </button>
                )}

                {lockedNotice && isPronunciationLocked && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 text-center">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      পরের অনুশীলনে যেতে আরও{' '}
                      <strong className="tabular-nums">{100 - currentRingFill}%</strong>{' '}
                      বৃত্ত ভরাট করুন।
                    </span>
                  </div>
                )}
              </div>
            </div>

            {recordedUrl && (
              <audio ref={userAudioRef} src={recordedUrl} className="hidden" preload="auto" />
            )}

            {/* Error State */}
            {micError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{micError}</span>
              </div>
            )}

            {/* Compact Evaluation Result Card */}
            {evaluation && !isEvaluating && (
              <div
                className={`rounded-2xl border p-5 space-y-4 ${
                  !evaluation.hasClearSpeech
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25'
                    : (lastRingDelta ?? 0) > 0
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25'
                      : 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/25'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      সর্বশেষ যাচাই · শোনা গেছে:{' '}
                      <strong className="font-display text-teal-800 dark:text-teal-300">
                        {evaluation.heardText || '(স্পষ্ট শব্দ নেই)'}
                      </strong>
                    </p>
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {(lastRingDelta ?? 0) > 0 ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      ) : evaluation.hasClearSpeech ? (
                        <RotateCcw className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0" />
                      )}
                      {evaluation.verdictBn}
                    </h3>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="sm:text-right">
                      <div className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {evaluation.accuracyPercent}%
                      </div>
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {(lastRingDelta ?? 0) > 0
                          ? `বৃত্তে +${lastRingDelta}% যোগ হয়েছে`
                          : 'বৃত্ত বাড়েনি (+০%)'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                  <p className="rounded-xl bg-white/75 dark:bg-slate-900/70 p-3">
                    <strong className="block text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                      লক্ষ্য ধ্বনি ({currentSound.ipa})
                    </strong>
                    {evaluation.targetSoundCheckBn}
                  </p>
                  <p className="rounded-xl bg-white/75 dark:bg-slate-900/70 p-3">
                    <strong className="block text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                      মন্তব্য
                    </strong>
                    {evaluation.feedbackBn}
                  </p>
                  <p className="rounded-xl bg-white/75 dark:bg-slate-900/70 p-3">
                    <strong className="block text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                      টিপস
                    </strong>
                    {evaluation.tipBn}
                  </p>
                </div>
              </div>
            )}

            <div className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/30 rounded-xl p-4 space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-100">মুখের অবস্থানের মনে করিয়ে দেওয়া:</p>
              <p>{currentSound.mouth.tongueBn} {currentSound.mouth.lipsBn}</p>
              <p className="text-xs text-rose-800 dark:text-rose-300 mt-1">
                সতর্কতা: {currentSound.commonMistakeBn}
              </p>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => speakText(currentSound.speechCue, { rate: 0.88, voiceName: preferredVoiceName })}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            উদাহরণ শুনুন
          </button>

          <div className="flex items-center gap-3">
            {isPronunciationLocked && (
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                বৃত্ত ভরাট: {currentRingFill}% / 100%
              </span>
            )}
            <button
              type="button"
              onClick={handleNext}
              aria-disabled={isPronunciationLocked}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                isPronunciationLocked
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700 cursor-not-allowed'
                  : tab === 'pronounce'
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer'
                    : 'bg-teal-700 hover:bg-teal-800 text-white cursor-pointer'
              }`}
            >
              {isPronunciationLocked ? (
                <>
                  <Lock className="w-4 h-4" />
                  পরবর্তী অনুশীলন (লক)
                </>
              ) : (
                <>
                  {tab === 'pronounce' && <CheckCircle2 className="w-4 h-4" />}
                  পরবর্তী অনুশীলন
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
