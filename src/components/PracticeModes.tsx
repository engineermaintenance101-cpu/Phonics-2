import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
import { PhonemeLesson, PracticeModeKey } from '../types/phonics';
import {
  blobToBase64,
  evaluatePronunciationAudio,
  isMediaRecorderSupported,
  pickSupportedAudioMime,
  PronunciationEvaluationResult,
} from '../utils/audioRecorder';
import {
  attachNativeSpeechListeners,
  BrowserSpeechRecognition,
  calculateRingIncrement,
  getSpeechRecognitionConstructor,
  isLiveSpeechSupported,
  isNativeSpeechPlatform,
  LiveSpeechMatchResult,
  scoreSpokenAttempt,
  startNativeSpeechListening,
  stopNativeSpeechListening,
} from '../utils/livePronunciation';
import { speakText, stopSpeaking } from '../utils/speech';
import { toBengaliDigits } from '../utils/storage';
import { AudioControls } from './AudioControls';
import { PronunciationScanRing } from './PronunciationScanRing';

type PracticeTab = PracticeModeKey;

const MAX_RECORD_SECONDS = 5;

interface PracticeModesProps {
  initialDay?: number;
  initialTab?: PracticeTab;
  initialSoundId?: number;
  preferredVoiceName?: string;
  pronunciationBestScores?: Record<number, number>;
  pronunciationRingProgress?: Record<number, number>;
  practicedWords?: Record<number, string[]>;
  practicedModes?: Partial<Record<PracticeTab, number[]>>;
  onVoiceChange: (name: string) => void;
  onRecordMistake: (soundId: number) => void;
  onRecordPronunciationAttempt: () => void;
  onSavePronunciationScore?: (soundId: number, accuracyPercent: number) => void;
  onUpdatePronunciationRing?: (soundId: number, newFillPercent: number) => void;
  onMarkWordPracticed?: (soundId: number, word: string) => void;
  onMarkModePracticed?: (soundId: number, mode: PracticeTab) => void;
  onLogPractice: (soundId: number, labelBn: string) => void;
}

export const PracticeModes: React.FC<PracticeModesProps> = ({
  initialDay,
  initialTab,
  initialSoundId,
  preferredVoiceName,
  pronunciationBestScores = {},
  pronunciationRingProgress = {},
  practicedWords = {},
  practicedModes = {},
  onVoiceChange,
  onRecordMistake,
  onRecordPronunciationAttempt,
  onSavePronunciationScore,
  onUpdatePronunciationRing,
  onMarkWordPracticed,
  onMarkModePracticed,
  onLogPractice,
}) => {
  const [tab, setTab] = useState<PracticeTab>(initialTab || 'listen');
  const [scopeDay, setScopeDay] = useState<number>(initialDay || 0); // 0 = all 44
  const [index, setIndex] = useState<number>(() => {
    const startPool = initialDay ? getPhonemesForDay(initialDay) : ALL_PHONEMES;
    if (initialSoundId) {
      const found = startPool.findIndex((s) => s.id === initialSoundId);
      if (found >= 0) return found;
    }
    return 0;
  });
  const [wordFilter, setWordFilter] = useState<'all' | 'pending'>('all');

  // Listen & Identify state
  const [listenPick, setListenPick] = useState<number | null>(null);

  // Word Blending state
  const [selectedBlendOption, setSelectedBlendOption] = useState<string | null>(null);
  const [spokenTiles, setSpokenTiles] = useState<number[]>([]);

  // Sound Segmentation state
  const [segBuilt, setSegBuilt] = useState<string[]>([]);
  const [segChecked, setSegChecked] = useState<boolean>(false);

  // Pronunciation Practice state (instant live SpeechRecognition + optional deep AI audio check)
  const [liveSupported] = useState(() => isLiveSpeechSupported());
  const [recorderSupported] = useState(() => isMediaRecorderSupported());
  const [exampleWordIdx, setExampleWordIdx] = useState<number>(0);
  const [isListening, setIsListening] = useState(false);
  const [isAiRecording, setIsAiRecording] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [liveResult, setLiveResult] = useState<LiveSpeechMatchResult | null>(null);
  const [evaluation, setEvaluation] = useState<PronunciationEvaluationResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [ringShake, setRingShake] = useState(false);
  const [lockedNotice, setLockedNotice] = useState(false);
  const [localRingProgress, setLocalRingProgress] = useState<Record<number, number>>({});
  const [lastRingDelta, setLastRingDelta] = useState<number | null>(null);
  const [attemptHistory, setAttemptHistory] = useState<
    Array<{ heard: string; target: string; score: number; gain: number; isCorrect: boolean }>
  >([]);
  const [meaningPick, setMeaningPick] = useState<string | null>(null);
  const [wrongMeaningPicks, setWrongMeaningPicks] = useState<string[]>([]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const nativeCleanupRef = useRef<(() => void) | null>(null);
  const nativeErrorCodeRef = useRef<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userAudioRef = useRef<HTMLAudioElement | null>(null);
  const ringProgressRef = useRef<Record<number, number>>({});
  const shouldKeepListeningRef = useRef<boolean>(false);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentSoundIdRef = useRef<number>(1);
  const targetPronWordRef = useRef<string>('');

  // Keep ref synced with persisted prop + local updates so rapid live scans always accumulate accurately
  useEffect(() => {
    const merged: Record<number, number> = { ...pronunciationRingProgress };
    for (const [k, v] of Object.entries(localRingProgress)) {
      const id = Number(k);
      merged[id] = Math.max(merged[id] ?? 0, v);
    }
    ringProgressRef.current = merged;
  }, [pronunciationRingProgress, localRingProgress]);

  const pool: PhonemeLesson[] = useMemo(() => {
    if (scopeDay === 0) return ALL_PHONEMES;
    return getPhonemesForDay(scopeDay);
  }, [scopeDay]);

  const safeIdx = index % Math.max(1, pool.length);
  const currentSound = pool[safeIdx] || ALL_PHONEMES[0];

  // STRICT cumulative ring fill (0–100): never hijacked to 100% by a single attempt!
  const getRingFill = (soundId: number): number => {
    const stored = Math.max(
      pronunciationRingProgress[soundId] ?? 0,
      localRingProgress[soundId] ?? 0,
      ringProgressRef.current[soundId] ?? 0,
    );
    return Math.min(100, Math.max(0, Math.round(stored)));
  };

  const currentRingFill = getRingFill(currentSound.id);
  const isPronunciationPassed = currentRingFill >= 100;
  const isPronunciationLocked = tab === 'pronounce' && !isPronunciationPassed;
  const completedRingsInScope = pool.filter((s) => getRingFill(s.id) >= 100).length;

  const isModeDone = (mode: PracticeTab, soundId: number): boolean => {
    if (mode === 'pronounce' && getRingFill(soundId) >= 100) return true;
    const list = practicedModes[mode];
    return Array.isArray(list) && list.includes(soundId);
  };

  useEffect(() => {
    if (initialDay !== undefined) {
      setScopeDay(initialDay);
    }
    if (initialTab) {
      setTab(initialTab);
    }
    const targetPool = (initialDay ?? scopeDay) === 0 ? ALL_PHONEMES : getPhonemesForDay(initialDay ?? scopeDay);
    if (initialSoundId) {
      const idx = targetPool.findIndex((s) => s.id === initialSoundId);
      if (idx >= 0) setIndex(idx);
    }
    // Only sync when explicitly navigated with new initial props
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDay, initialTab, initialSoundId]);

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
    shouldKeepListeningRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    stopAudioMeter();
    if (nativeCleanupRef.current) {
      nativeCleanupRef.current();
      nativeCleanupRef.current = null;
    }
    if (isNativeSpeechPlatform()) {
      stopNativeSpeechListening();
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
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
    setIsListening(false);
    setIsAiRecording(false);
    setInterimText('');
    setIsEvaluating(false);
    setLockedNotice(false);
    setRingShake(false);
    setLastRingDelta(null);
    setLiveResult(null);
    setAttemptHistory([]);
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
    setWordFilter('all');
    resetItemState();
  };

  const handleScopeChange = (dayNum: number) => {
    setScopeDay(dayNum);
    setIndex(0);
    setWordFilter('all');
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

  // Keep live target word & sound ID refs updated so continuous recognition never reads stale values
  useEffect(() => {
    currentSoundIdRef.current = currentSound.id;
    targetPronWordRef.current = targetPronWord;
  }, [currentSound.id, targetPronWord]);

  const applyAttemptGain = (
    targetWord: string,
    heardText: string,
    accuracyPercent: number,
    hasClearSpeech: boolean,
  ) => {
    const soundId = currentSoundIdRef.current;
    const gain = calculateRingIncrement(accuracyPercent, hasClearSpeech);
    const cleanHeard = heardText.trim() || '(অস্পষ্ট শব্দ)';
    const isCorrect = hasClearSpeech && accuracyPercent >= 85;
    setLastRingDelta(gain);

    let updatedFill = getRingFill(soundId);

    setAttemptHistory((prev) =>
      [
        {
          heard: cleanHeard,
          target: targetWord,
          score: accuracyPercent,
          gain,
          isCorrect,
        },
        ...prev,
      ].slice(0, 8),
    );

    if (hasClearSpeech) {
      onSavePronunciationScore?.(soundId, accuracyPercent);
      if (accuracyPercent >= 50) {
        onMarkWordPracticed?.(soundId, targetWord);
      }
      const currentFill = Math.max(
        ringProgressRef.current[soundId] ?? 0,
        getRingFill(soundId),
      );
      if (gain > 0) {
        updatedFill = Math.min(100, currentFill + gain);
        ringProgressRef.current = {
          ...ringProgressRef.current,
          [soundId]: updatedFill,
        };
        setLocalRingProgress((prev) => ({
          ...prev,
          [soundId]: Math.max(prev[soundId] ?? 0, updatedFill),
        }));
        onUpdatePronunciationRing?.(soundId, updatedFill);
        if (updatedFill >= 100) {
          setLockedNotice(false);
          onMarkModePracticed?.(soundId, 'pronounce');
        }
      } else if (accuracyPercent < 50) {
        onRecordMistake(soundId);
      }
    }

    onLogPractice(
      soundId,
      gain > 0
        ? `উচ্চারণ যাচাই: ${cleanHeard} → ${targetWord} (${accuracyPercent}%, +${gain}%)`
        : `উচ্চারণ যাচাই: ${cleanHeard} → ${targetWord} (${accuracyPercent}%)`,
    );
    return updatedFill;
  };

  const attachAudioMeter = async (existingStream?: MediaStream) => {
    try {
      const stream =
        existingStream ||
        (await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        }));
      if (!existingStream) {
        mediaStreamRef.current = stream;
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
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
        setAudioLevel(Math.min(1, rms * 4.2));
        rafRef.current = requestAnimationFrame(sampleLevel);
      };
      rafRef.current = requestAnimationFrame(sampleLevel);
    } catch {
      // Silently skip visual audio meter if denied/unavailable
    }
  };

  const stopAiRecording = () => {
    stopAudioMeter();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
  };

  const stopLiveListening = () => {
    shouldKeepListeningRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    stopAudioMeter();
    if (nativeCleanupRef.current) {
      nativeCleanupRef.current();
      nativeCleanupRef.current = null;
    }
    if (isNativeSpeechPlatform()) {
      stopNativeSpeechListening();
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevel(0);
    setInterimText('');
    setIsListening(false);
  };

  const startNativeContinuousSession = async () => {
    stopSpeaking();
    nativeErrorCodeRef.current = null;

    if (nativeCleanupRef.current) {
      nativeCleanupRef.current();
      nativeCleanupRef.current = null;
    }

    nativeCleanupRef.current = attachNativeSpeechListeners({
      onStart: () => {
        setIsListening(true);
      },
      onRms: (level) => {
        setAudioLevel(level);
      },
      onPartial: (transcript) => {
        setInterimText(transcript);
      },
      onResult: (finalAlts) => {
        const activeWord = targetPronWordRef.current;
        onRecordPronunciationAttempt();
        const match = scoreSpokenAttempt(activeWord, finalAlts);
        setLiveResult(match);
        setInterimText('');

        const newFill = applyAttemptGain(
          activeWord,
          match.bestHeard || finalAlts[0]?.transcript || '',
          match.accuracyPercent,
          Boolean(match.bestHeard),
        );

        if (newFill >= 100) {
          stopLiveListening();
        }
      },
      onError: (code) => {
        nativeErrorCodeRef.current = code;
        if (code === 'no-speech') {
          return;
        }
        if (code === 'not-allowed') {
          shouldKeepListeningRef.current = false;
          setMicError('মাইক্রোফোন ব্যবহারের অনুমতি পাওয়া যায়নি। ফোনের Settings → Apps → PHONICS MASTER → Permissions থেকে Microphone চালু করুন।');
        } else if (code === 'service-unavailable') {
          shouldKeepListeningRef.current = false;
          setMicError('ফোনে Google Speech Services পাওয়া যায়নি। Play Store থেকে Speech Services by Google চালু/আপডেট করুন অথবা "AI গভীর যাচাই" চাপুন।');
        } else if (code === 'network') {
          setMicError('স্পিচ যাচাইয়ের জন্য ইন্টারনেট সংযোগ প্রয়োজন (অথবা Google অফলাইন English (UK) প্যাক ডাউনলোড করুন)।');
        } else if (code === 'busy' || code === 'client') {
          // Silently recover with a short pause on Android SpeechRecognizer busy/client errors
          return;
        } else {
          setMicError('লাইভ শোনায় সামান্য সমস্যা হয়েছে — আবার বলুন অথবা "AI গভীর যাচাই" চাপুন।');
        }
      },
      onEnd: () => {
        setAudioLevel(0);
        const lastError = nativeErrorCodeRef.current;
        nativeErrorCodeRef.current = null;
        const activeSoundId = currentSoundIdRef.current;
        const fillNow = Math.max(
          ringProgressRef.current[activeSoundId] ?? 0,
          getRingFill(activeSoundId),
        );
        if (
          shouldKeepListeningRef.current &&
          fillNow < 100 &&
          lastError !== 'not-allowed' &&
          lastError !== 'service-unavailable'
        ) {
          const delay = lastError === 'busy' ? 650 : lastError === 'client' ? 450 : 280;
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            if (shouldKeepListeningRef.current) {
              void startNativeContinuousSession();
            }
          }, delay);
        } else {
          if (nativeCleanupRef.current) {
            nativeCleanupRef.current();
            nativeCleanupRef.current = null;
          }
          setInterimText('');
          setIsListening(false);
        }
      },
    });

    try {
      setIsListening(true);
      await startNativeSpeechListening('en-GB');
    } catch {
      if (nativeCleanupRef.current) {
        nativeCleanupRef.current();
        nativeCleanupRef.current = null;
      }
      shouldKeepListeningRef.current = false;
      setAudioLevel(0);
      setIsListening(false);
      setMicError((prev) =>
        prev || 'ফোনের মাইক্রোফোন চালু করা যায়নি। অনুমতি দিয়ে আবার চেষ্টা করুন।',
      );
    }
  };

  const startContinuousLiveSession = () => {
    if (isNativeSpeechPlatform()) {
      void startNativeContinuousSession();
      return;
    }

    const SpeechRecCtor = getSpeechRecognitionConstructor();
    if (!SpeechRecCtor) return;

    const recognition = new SpeechRecCtor();
    recognition.lang = 'en-GB';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognitionRef.current = recognition;

    let lastFinalSlot = -1;

    recognition.onstart = () => {
      setIsListening(true);
      if (!audioContextRef.current) {
        attachAudioMeter();
      }
    };

    recognition.onresult = (event) => {
      let partial = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          if (i <= lastFinalSlot) continue;
          lastFinalSlot = i;

          const finalAlts: Array<{ transcript: string; confidence: number }> = [];
          for (let j = 0; j < res.length; j++) {
            finalAlts.push({
              transcript: res[j].transcript,
              confidence: res[j].confidence || 0,
            });
          }

          const activeWord = targetPronWordRef.current;
          onRecordPronunciationAttempt();
          const match = scoreSpokenAttempt(activeWord, finalAlts);
          setLiveResult(match);
          setInterimText('');

          const newFill = applyAttemptGain(
            activeWord,
            match.bestHeard || finalAlts[0]?.transcript || '',
            match.accuracyPercent,
            Boolean(match.bestHeard),
          );

          // Automatically stop hands-free listening the instant the circle hits 100%!
          if (newFill >= 100) {
            stopLiveListening();
            return;
          }
        } else {
          partial += res[0]?.transcript || '';
        }
      }

      if (partial.trim()) {
        setInterimText(partial.trim());
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted') return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        shouldKeepListeningRef.current = false;
        setMicError('মাইক্রোফোন ব্যবহারের অনুমতি পাওয়া যায়নি। ব্রাউজার অ্যাড্রেস বারের অনুমতি চালু করুন।');
      } else if (event.error === 'no-speech') {
        // Keep hands-free listening alive silently during pauses!
        return;
      } else {
        setMicError('লাইভ শোনায় সামান্য সমস্যা হয়েছে — আবার চেষ্টা করুন অথবা "AI গভীর যাচাই" চাপুন।');
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      const activeSoundId = currentSoundIdRef.current;
      const fillNow = Math.max(
        ringProgressRef.current[activeSoundId] ?? 0,
        getRingFill(activeSoundId),
      );
      if (shouldKeepListeningRef.current && fillNow < 100) {
        // Seamlessly restart hands-free session without making the learner tap again!
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          if (shouldKeepListeningRef.current) {
            startContinuousLiveSession();
          }
        }, 160);
      } else {
        stopAudioMeter();
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }
        setInterimText('');
        setIsListening(false);
      }
    };

    try {
      recognition.start();
    } catch {
      cleanupRecordingHandles();
      setIsListening(false);
      setMicError('মাইক্রোফোন চালু করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    }
  };

  // PRIMARY: Hands-free continuous live SpeechRecognition (zero re-tapping!)
  const handleToggleLiveListen = async () => {
    if (isAiRecording) {
      stopAiRecording();
      return;
    }
    if (isListening || shouldKeepListeningRef.current) {
      stopLiveListening();
      return;
    }

    // Fallback to server AI audio evaluation if neither native Android speech nor browser SpeechRecognition exists
    if (!isNativeSpeechPlatform() && !getSpeechRecognitionConstructor()) {
      await handleToggleAiDeepCheck();
      return;
    }

    setMicError(null);
    setEvaluation(null);
    setLiveResult(null);
    setInterimText('');
    setLockedNotice(false);
    shouldKeepListeningRef.current = true;
    startContinuousLiveSession();
  };

  // OPTIONAL: Deep acoustic AI teacher check via server (Gemini)
  const handleToggleAiDeepCheck = async () => {
    if (isListening) {
      stopLiveListening();
    }
    if (isAiRecording) {
      stopAiRecording();
      return;
    }

    if (!recorderSupported) {
      setMicError('আপনার ব্রাউজারে অডিও রেকর্ডিং সমর্থিত নয়। অনুগ্রহ করে Chrome বা Edge ব্যবহার করুন।');
      return;
    }

    setEvaluation(null);
    setLiveResult(null);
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
      attachAudioMeter(stream);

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
        setIsAiRecording(false);
        const actualMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualMime });

        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (blob.size < 800) {
          setMicError('খুব কম সময়ের অডিও রেকর্ড হয়েছে। অন্তত ১–২ সেকেন্ড পরিষ্কার করে শব্দটি বলুন।');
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
          applyAttemptGain(
            targetPronWord,
            result.heardText || '',
            result.accuracyPercent,
            result.hasClearSpeech,
          );
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'উচ্চারণ যাচাই করতে সমস্যা হয়েছে।';
          setMicError(msg);
        } finally {
          setIsEvaluating(false);
        }
      };

      setIsAiRecording(true);
      recorder.start();

      autoStopRef.current = setTimeout(() => {
        stopAiRecording();
      }, MAX_RECORD_SECONDS * 1000);
    } catch (err: unknown) {
      cleanupRecordingHandles();
      setIsAiRecording(false);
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

      {/* Mode Tabs with live done / total counters */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70">
        {(
          [
            { id: 'listen', label: 'শুনে চেনা', icon: Ear },
            { id: 'blend', label: 'শব্দ জোড়া দেওয়া', icon: Puzzle },
            { id: 'segment', label: 'ধ্বনি ভাঙা', icon: Scissors },
            { id: 'pronounce', label: 'উচ্চারণ অনুশীলন', icon: Mic },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const modeDoneCount = pool.filter((s) => isModeDone(id, s.id)).length;
          const allModeDone = pool.length > 0 && modeDoneCount === pool.length;
          return (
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
              <span>{label}</span>
              <span
                className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                  allModeDone
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {toBengaliDigits(modeDoneCount)}/{toBengaliDigits(pool.length)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Sound status strip for the active mode (clearly shows done ✓ vs pending!) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        {(() => {
          const doneInTab = pool.filter((s) => isModeDone(tab, s.id)).length;
          const leftInTab = pool.length - doneInTab;
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    এই মোডে ধ্বনির অবস্থা:
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    ● সম্পন্ন: {toBengaliDigits(doneInTab)}টি
                  </span>
                  <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    ○ বাকি: {toBengaliDigits(leftInTab)}টি
                  </span>
                </div>
                {leftInTab > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = pool.findIndex((s) => !isModeDone(tab, s.id));
                      if (nextIdx >= 0) {
                        resetItemState();
                        setIndex(nextIdx);
                      }
                    }}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    বাকি থাকা ধ্বনিতে যান →
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                {pool.map((s, sIdx) => {
                  const isActive = sIdx === safeIdx;
                  const done = isModeDone(tab, s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        if (isListening || isAiRecording || isEvaluating) return;
                        resetItemState();
                        setIndex(sIdx);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                        isActive
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : done
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 hover:border-emerald-600'
                            : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 hover:border-teal-500'
                      }`}
                    >
                      <span>{toBengaliDigits(s.id)}.</span>
                      <span className="font-ipa font-semibold">{s.ipa}</span>
                      {done && (
                        <CheckCircle2
                          className={`w-3 h-3 shrink-0 ${
                            isActive ? 'text-teal-100' : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          );
        })()}
      </div>

      {/* Practice Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-2">
            <span>
              ধ্বনি {toBengaliDigits(currentSound.id)} / ৪৪ · {currentSound.categoryBn}
            </span>
            {isModeDone(tab, currentSound.id) ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> এই ধ্বনি অনুশীলন সম্পন্ন
              </span>
            ) : (
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                · বাকি আছে
              </span>
            )}
          </span>
          <span className="tabular-nums flex items-center gap-3">
            {tab === 'pronounce' && (
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                বৃত্ত সম্পন্ন: {toBengaliDigits(completedRingsInScope)} / {toBengaliDigits(pool.length)}
              </span>
            )}
            <span>
              অনুশীলন {toBengaliDigits(safeIdx + 1)} / {toBengaliDigits(pool.length)}
            </span>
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
                        onMarkModePracticed?.(currentSound.id, 'listen');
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
                        onMarkModePracticed?.(currentSound.id, 'blend');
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
                    onMarkModePracticed?.(currentSound.id, 'segment');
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
                লাইভ উচ্চারণে ধাপে ধাপে বৃত্ত ১০০% ভরাট করুন
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                বৃত্তে <strong>মাত্র একবার</strong> ট্যাপ করুন — তারপর আর ট্যাপ না করেই শব্দটি বলতে থাকুন। সঠিকভাবে বললে প্রতিবার <strong>+৩৪%</strong> যোগ হয়ে <strong>৩ বারেই বৃত্ত ১০০% পূর্ণ</strong> হবে (মোটামুটি হলে +১৫% বা +২০%)।
              </p>
            </div>

            {/* Word Picker for the current phoneme (exact 20 numbered words + practiced/pending status + filter) */}
            {(() => {
              const totalWords = currentSound.examples.length;
              const activeWordIdx = exampleWordIdx % Math.max(1, totalWords);
              const doneWordSet = new Set(
                (practicedWords[currentSound.id] || []).map((w) => w.toLowerCase()),
              );
              const doneWordsCount = currentSound.examples.filter((ex) =>
                doneWordSet.has(ex.word.toLowerCase()),
              ).length;
              const pendingWordsCount = Math.max(0, totalWords - doneWordsCount);

              const selectPracticeWord = (idx: number) => {
                const nextIdx = (idx + totalWords) % Math.max(1, totalWords);
                setExampleWordIdx(nextIdx);
                setEvaluation(null);
                setLiveResult(null);
                setInterimText('');
                setLastRingDelta(null);
                setAttemptHistory([]);
                setMeaningPick(null);
                setWrongMeaningPicks([]);
                setMicError(null);
                setRecordedUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return null;
                });
              };

              const visibleWords = currentSound.examples
                .map((ex, idx) => ({ ex, idx, done: doneWordSet.has(ex.word.toLowerCase()) }))
                .filter((item) => (wordFilter === 'pending' ? !item.done : true));

              const jumpToNextPending = () => {
                for (let step = 1; step <= totalWords; step++) {
                  const candidate = (activeWordIdx + step) % totalWords;
                  if (!doneWordSet.has(currentSound.examples[candidate].word.toLowerCase())) {
                    selectPracticeWord(candidate);
                    return;
                  }
                }
              };

              return (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        অনুশীলনের শব্দ ({toBengaliDigits(totalWords)}টি)
                      </span>
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        ● অনুশীলন হয়েছে: {toBengaliDigits(doneWordsCount)}/{toBengaliDigits(totalWords)}
                      </span>
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        ○ বাকি: {toBengaliDigits(pendingWordsCount)}টি
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWordFilter(wordFilter === 'all' ? 'pending' : 'all')}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                          wordFilter === 'pending'
                            ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                        }`}
                      >
                        {wordFilter === 'pending' ? 'সব ২০টি দেখান' : 'শুধু বাকিগুলো'}
                      </button>
                      {pendingWordsCount > 0 && (
                        <button
                          type="button"
                          disabled={isListening || isAiRecording || isEvaluating}
                          onClick={jumpToNextPending}
                          className="px-2.5 py-1.5 rounded-lg border border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 text-xs font-semibold hover:bg-teal-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          পরের বাকি শব্দ
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isListening || isAiRecording || isEvaluating || totalWords <= 1}
                        onClick={() => selectPracticeWord(activeWordIdx - 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        আগের
                      </button>
                      <button
                        type="button"
                        disabled={isListening || isAiRecording || isEvaluating || totalWords <= 1}
                        onClick={() => selectPracticeWord(activeWordIdx + 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        পরের
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {visibleWords.length === 0 ? (
                    <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300 py-2">
                      চমৎকার! এই ধ্বনির সব ২০টি শব্দই আপনি অনুশীলন করে ফেলেছেন ✓
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                      {visibleWords.map(({ ex, idx, done }) => {
                        const isActive = idx === activeWordIdx;
                        return (
                          <button
                            key={ex.word}
                            type="button"
                            disabled={isListening || isAiRecording || isEvaluating}
                            onClick={() => selectPracticeWord(idx)}
                            className={`px-2.5 py-2 rounded-lg border text-left text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-between gap-1 min-w-0 ${
                              isActive
                                ? 'border-teal-700 bg-teal-700 text-white'
                                : done
                                  ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 hover:border-emerald-600'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                                  isActive
                                    ? 'text-teal-100'
                                    : done
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {toBengaliDigits(idx + 1)}.
                              </span>
                              <span className="truncate font-display">{ex.word}</span>
                            </span>
                            {done && (
                              <CheckCircle2
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isActive ? 'text-teal-100' : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 2-column layout: Left = Word + Bengali Meaning Quiz | Right = Biometric Scan Ring */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left Column */}
              <div className="lg:col-span-7 flex flex-col gap-5">
                {/* Target Word Card */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      শব্দ {String((exampleWordIdx % Math.max(1, currentSound.examples.length)) + 1).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])} / {String(currentSound.examples.length).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])} · লক্ষ্য ধ্বনি: <span className="font-ipa font-semibold">{currentSound.ipa}</span> · {currentSound.titleBn}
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
                      দারুণ! <strong>{targetPronWord}</strong> মানে <strong>{targetMeaningBn}</strong>।
                    </p>
                  ) : wrongMeaningPicks.length > 0 ? (
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      এটি সঠিক অর্থ নয় — আবার চেষ্টা করুন!
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      সঠিক অর্থটি বাছাই করে উচ্চারণ অনুশীলন করুন।
                    </p>
                  )}
                </div>
              </div>

              {/* Right Column: Instant Live Biometric Scan Ring */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 py-6 px-4 flex flex-col items-center justify-center gap-3.5">
                {liveSupported || recorderSupported ? (
                  <PronunciationScanRing
                    ringFill={currentRingFill}
                    lastDelta={lastRingDelta}
                    latestScore={liveResult?.accuracyPercent ?? evaluation?.accuracyPercent ?? null}
                    interimText={interimText}
                    isListening={isListening || isAiRecording}
                    isEvaluating={isEvaluating}
                    audioLevel={audioLevel}
                    disabled={!liveSupported && !recorderSupported}
                    shake={ringShake}
                    onToggleListen={handleToggleLiveListen}
                  />
                ) : (
                  <p className="text-sm text-amber-800 dark:text-amber-300 text-center max-w-xs">
                    আপনার ব্রাউজারে মাইক্রোফোন সমর্থিত নয়। অনুগ্রহ করে আধুনিক Chrome, Edge বা Safari ব্যবহার করুন।
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {liveSupported && recorderSupported && (
                    <button
                      type="button"
                      disabled={isEvaluating || isListening}
                      onClick={handleToggleAiDeepCheck}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                        isAiRecording
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-teal-500'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      {isAiRecording ? 'AI রেকর্ড থামান' : 'AI গভীর যাচাই'}
                    </button>
                  )}

                  {recordedUrl && !isAiRecording && (
                    <button
                      type="button"
                      onClick={() => userAudioRef.current?.play()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      নিজের কণ্ঠ
                    </button>
                  )}
                </div>

                {lockedNotice && isPronunciationLocked && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 text-center">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      আরও <strong className="tabular-nums">{100 - currentRingFill}%</strong> ভরাট করলেই পরের অনুশীলনে যেতে পারবেন।
                    </span>
                  </div>
                )}

                {/* Always-visible live spoken text log (GREEN = correct, RED = wrong) */}
                <div className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      আপনি যা বলেছেন (লাইভ টেক্সট)
                    </span>
                    <span className="inline-flex items-center gap-2 text-[11px] font-medium">
                      <span className="text-emerald-700 dark:text-emerald-400">● সঠিক</span>
                      <span className="text-rose-700 dark:text-rose-400">● ভুল</span>
                    </span>
                  </div>

                  {interimText && (
                    <div className="rounded-lg border border-dashed border-teal-400 dark:border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 px-2.5 py-1.5 text-xs text-teal-800 dark:text-teal-200">
                      শুনছি: <strong className="font-display text-sm">{interimText}</strong>...
                    </div>
                  )}

                  {attemptHistory.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {attemptHistory.map((h, i) => (
                        <span
                          key={`${h.heard}-${i}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-sm font-semibold tabular-nums ${
                            h.isCorrect
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-500 dark:text-emerald-200'
                              : 'bg-rose-50 border-rose-500 text-rose-800 dark:bg-rose-950/60 dark:border-rose-500 dark:text-rose-200'
                          }`}
                        >
                          {h.isCorrect ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="font-display">{h.heard}</span>
                          <span className="text-[11px] font-medium opacity-80">{h.score}%</span>
                        </span>
                      ))}
                    </div>
                  ) : !interimText ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      আপনার মুখ দিয়ে বলা প্রতিটি শব্দ এখানে দেখা যাবে — সঠিক হলে <strong>সবুজ</strong>, ভুল হলে <strong>লাল</strong>।
                    </p>
                  ) : null}
                </div>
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

            {/* CLEAR SEPARATE LIVE ACCURACY METER (Attempt Score vs Cumulative Ring!) */}
            {liveResult && !isEvaluating && (
              <div
                className={`rounded-2xl border p-5 space-y-4 ${
                  liveResult.accuracyPercent >= 85
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25'
                    : liveResult.accuracyPercent >= 50
                      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25'
                      : 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/25'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      এইবারের লাইভ উচ্চারণ শুদ্ধতা (বৃত্তের মোট শতাংশ নয়)
                    </p>
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {liveResult.accuracyPercent >= 85 ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      ) : liveResult.accuracyPercent >= 50 ? (
                        <RotateCcw className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0" />
                      )}
                      {liveResult.verdictBn}
                    </h3>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <div className="font-display text-4xl font-bold tabular-nums leading-none text-slate-900 dark:text-white">
                      {liveResult.accuracyPercent}%
                      <span className="text-sm font-normal text-slate-600 dark:text-slate-300 ml-1">সঠিক</span>
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                      {liveResult.ringGain > 0
                        ? `বৃত্তে +${liveResult.ringGain}% যোগ (মোট: ${currentRingFill}% / ১০০%)`
                        : `বৃত্ত বাড়েনি (+০%)`}
                    </div>
                  </div>
                </div>

                {/* Marked 0–100% Single-Attempt Accuracy Bar */}
                <div className="space-y-1.5">
                  <div className="relative h-3.5 w-full rounded-full bg-white/90 dark:bg-slate-800 overflow-hidden border border-slate-200/80 dark:border-slate-700">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        liveResult.accuracyPercent >= 85
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : liveResult.accuracyPercent >= 70
                            ? 'bg-teal-600 dark:bg-teal-400'
                            : liveResult.accuracyPercent >= 50
                              ? 'bg-amber-500'
                              : 'bg-rose-600 dark:bg-rose-400'
                      }`}
                      style={{ width: `${liveResult.accuracyPercent}%` }}
                    />
                    {/* Threshold ticks at 50%, 70%, 85% */}
                    <span className="absolute top-0 bottom-0 left-[50%] w-0.5 bg-slate-900/25 dark:bg-white/30" />
                    <span className="absolute top-0 bottom-0 left-[70%] w-0.5 bg-slate-900/25 dark:bg-white/30" />
                    <span className="absolute top-0 bottom-0 left-[85%] w-0.5 bg-slate-900/25 dark:bg-white/30" />
                  </div>
                  <div className="relative flex justify-between text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>০%</span>
                    <span>৫০% (+১৫%)</span>
                    <span>৭০% (+২০%)</span>
                    <span>৮৫%+ (+৩৪%)</span>
                  </div>
                </div>

                {/* Letter-by-letter comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/70 p-3.5">
                    <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                      লক্ষ্য শব্দ (সবুজ = মিলেছে)
                    </span>
                    <div className="font-display text-2xl font-bold tracking-wide flex flex-wrap gap-0.5">
                      {liveResult.charDiff.map((item, idx) => (
                        <span
                          key={idx}
                          className={
                            item.matched
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400 underline decoration-2'
                          }
                        >
                          {item.char}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div
                    className={`rounded-xl border p-3.5 ${
                      Boolean(liveResult.bestHeard) && liveResult.accuracyPercent >= 85
                        ? 'bg-emerald-50 border-emerald-500 dark:bg-emerald-950/50 dark:border-emerald-500'
                        : 'bg-rose-50 border-rose-500 dark:bg-rose-950/50 dark:border-rose-500'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold flex items-center gap-1 mb-1 ${
                        Boolean(liveResult.bestHeard) && liveResult.accuracyPercent >= 85
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      {Boolean(liveResult.bestHeard) && liveResult.accuracyPercent >= 85 ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          আপনার মুখ থেকে শোনা গেছে (সঠিক)
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          আপনার মুখ থেকে শোনা গেছে (ভুল)
                        </>
                      )}
                    </span>
                    <div
                      className={`font-display text-2xl font-bold ${
                        Boolean(liveResult.bestHeard) && liveResult.accuracyPercent >= 85
                          ? 'text-emerald-800 dark:text-emerald-200'
                          : 'text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {liveResult.bestHeard || '(স্পষ্ট শব্দ নেই)'}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-800 dark:text-slate-200">
                  {liveResult.explanationBn}
                </p>

                {attemptHistory.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span className="font-semibold">সাম্প্রতিক চেষ্টা:</span>
                    {attemptHistory.map((h, i) => (
                      <span
                        key={`${h.heard}-strip-${i}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${
                          h.isCorrect
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200'
                        }`}
                      >
                        <span className="font-display">{h.heard}</span>
                        <span>{h.score}%</span>
                        {h.gain > 0 ? <span>(+{h.gain}%)</span> : null}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  দ্রুত লাইভ যাচাই ব্রাউজারের স্পিচ রিকগনিশন দিয়ে হয় (উচ্চারণের গভীর ধ্বনিগত পরামর্শ চাইলে "AI গভীর যাচাই" বাটনে ট্যাপ করুন)।
                </p>
              </div>
            )}

            {/* Deep AI Evaluation Result Card (when AI deep check is used or browser lacks live speech) */}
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
                      AI গভীর যাচাই · শোনা গেছে:{' '}
                      <strong
                        className={`font-display px-1.5 py-0.5 rounded ${
                          evaluation.hasClearSpeech && evaluation.accuracyPercent >= 85
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200'
                        }`}
                      >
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

                  <div className="sm:text-right shrink-0">
                    <div className="font-display text-4xl font-bold tabular-nums leading-none text-slate-900 dark:text-white">
                      {evaluation.accuracyPercent}%
                      <span className="text-sm font-normal text-slate-600 dark:text-slate-300 ml-1">সঠিক</span>
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                      {(lastRingDelta ?? 0) > 0
                        ? `বৃত্তে +${lastRingDelta}% যোগ (মোট: ${currentRingFill}% / ১০০%)`
                        : 'বৃত্ত বাড়েনি (+০%)'}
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
