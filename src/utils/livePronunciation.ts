import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

export interface LiveSpeechMatchResult {
  bestHeard: string;
  accuracyPercent: number;
  ringGain: number;
  verdictBn: string;
  explanationBn: string;
  isExactHomophone: boolean;
  charDiff: Array<{ char: string; matched: boolean }>;
}

export interface SpeechAlternative {
  transcript: string;
  confidence: number;
}

interface PhonicsSpeechPlugin {
  isSupported(): Promise<{ supported: boolean }>;
  start(options?: { lang?: string }): Promise<{ started: boolean }>;
  stop(): Promise<void>;
  addListener(eventName: 'speechStart', listenerFunc: () => void): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechRms',
    listenerFunc: (data: { level: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechPartial',
    listenerFunc: (data: { transcript: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechResult',
    listenerFunc: (data: { alternatives: SpeechAlternative[] }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechError',
    listenerFunc: (data: { error: string; code?: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(eventName: 'speechEnd', listenerFunc: () => void): Promise<PluginListenerHandle>;
}

const PhonicsSpeech = registerPlugin<PhonicsSpeechPlugin>('PhonicsSpeech');

export function isNativeSpeechPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export interface NativeSpeechHandlers {
  onStart: () => void;
  onRms: (level: number) => void;
  onPartial: (transcript: string) => void;
  onResult: (alternatives: SpeechAlternative[]) => void;
  onError: (error: string) => void;
  onEnd: () => void;
}

export function attachNativeSpeechListeners(handlers: NativeSpeechHandlers): () => void {
  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const register = async () => {
    const added = await Promise.all([
      PhonicsSpeech.addListener('speechStart', () => {
        if (!disposed) handlers.onStart();
      }),
      PhonicsSpeech.addListener('speechRms', (data) => {
        if (!disposed) handlers.onRms(typeof data?.level === 'number' ? data.level : 0);
      }),
      PhonicsSpeech.addListener('speechPartial', (data) => {
        if (!disposed && data?.transcript) handlers.onPartial(data.transcript);
      }),
      PhonicsSpeech.addListener('speechResult', (data) => {
        if (!disposed && Array.isArray(data?.alternatives)) {
          handlers.onResult(data.alternatives);
        }
      }),
      PhonicsSpeech.addListener('speechError', (data) => {
        if (!disposed) handlers.onError(data?.error || 'unknown');
      }),
      PhonicsSpeech.addListener('speechEnd', () => {
        if (!disposed) handlers.onEnd();
      }),
    ]);

    if (disposed) {
      added.forEach((h) => void h.remove());
    } else {
      handles.push(...added);
    }
  };

  void register();

  return () => {
    disposed = true;
    handles.forEach((h) => void h.remove());
    handles.length = 0;
  };
}

export async function startNativeSpeechListening(lang = 'en-GB'): Promise<void> {
  await PhonicsSpeech.start({ lang });
}

export function stopNativeSpeechListening(): void {
  void PhonicsSpeech.stop().catch(() => {
    // Ignore stop errors during teardown
  });
}

// Minimal browser SpeechRecognition type declarations (standard across Chrome, Edge, Safari)
export interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

export interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

export interface BrowserSpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

export interface BrowserSpeechRecognitionErrorEvent extends Event {
  error: string;
}

export interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

export function getSpeechRecognitionConstructor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isLiveSpeechSupported(): boolean {
  return isNativeSpeechPlatform() || getSpeechRecognitionConstructor() !== null;
}

export function calculateRingIncrement(accuracyPercent: number, hasClearSpeech: boolean): number {
  if (!hasClearSpeech) return 0;
  if (accuracyPercent >= 85) return 34;
  if (accuracyPercent >= 70) return 20;
  if (accuracyPercent >= 50) return 15;
  return 0;
}

// True British English homophones (identical pronunciation, different spelling)
const HOMOPHONE_GROUPS: string[][] = [
  ['sun', 'son'],
  ['see', 'sea'],
  ['two', 'too', 'to'],
  ['one', 'won'],
  ['no', 'know'],
  ['buy', 'by', 'bye'],
  ['blue', 'blew'],
  ['hear', 'here'],
  ['pair', 'pear'],
  ['right', 'write'],
  ['meat', 'meet'],
  ['week', 'weak'],
  ['eight', 'ate'],
  ['eye', 'i'],
  ['flower', 'flour'],
  ['hair', 'hare'],
  ['mail', 'male'],
  ['new', 'knew'],
  ['nose', 'knows'],
  ['peace', 'piece'],
  ['rain', 'reign'],
  ['sail', 'sale'],
  ['tail', 'tale'],
  ['wait', 'weight'],
  ['wear', 'where'],
  ['wood', 'would'],
  ['bear', 'bare'],
  ['dear', 'deer'],
  ['for', 'four'],
  ['hour', 'our'],
  ['night', 'knight'],
  ['road', 'rode'],
  ['sole', 'soul'],
  ['steal', 'steel'],
  ['toe', 'tow'],
  ['way', 'weigh'],
  ['red', 'read'],
  ['be', 'bee'],
  ['hi', 'high'],
  ['made', 'maid'],
  ['plain', 'plane'],
  ['whole', 'hole'],
  ['flour', 'flower'],
  ['cell', 'sell'],
  ['cent', 'sent', 'scent'],
  ['not', 'knot'],
  ['ring', 'wring'],
  ['sum', 'some'],
  ['you', 'yew'],
];

const HOMOPHONE_LOOKUP = new Map<string, Set<string>>();
for (const group of HOMOPHONE_GROUPS) {
  const set = new Set(group);
  for (const w of group) {
    HOMOPHONE_LOOKUP.set(w, set);
  }
}

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function areExactHomophones(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const group = HOMOPHONE_LOOKUP.get(a);
  return Boolean(group && group.has(b));
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function buildCharDiff(target: string, heard: string): Array<{ char: string; matched: boolean }> {
  const t = target.toLowerCase();
  const h = heard.toLowerCase();
  const matchedIndices = new Set<number>();

  // Simple greedy forward alignment for clear visual beginner feedback
  let hCursor = 0;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    const foundAt = h.indexOf(ch, hCursor);
    if (foundAt !== -1 && foundAt - hCursor <= 2) {
      matchedIndices.add(i);
      hCursor = foundAt + 1;
    }
  }

  return target.split('').map((char, i) => ({
    char,
    matched: matchedIndices.has(i),
  }));
}

function scoreSingleCandidate(target: string, candidate: string, confidence: number): {
  score: number;
  wordUsed: string;
  isHomophone: boolean;
} {
  const normTarget = normalizeToken(target);
  const normCand = normalizeToken(candidate);
  if (!normTarget || !normCand) {
    return { score: 0, wordUsed: candidate.trim(), isHomophone: false };
  }

  // If user said a short phrase containing the target word, extract the closest word token
  const tokens = normCand.split(' ').filter(Boolean);
  let bestScore = 0;
  let bestToken = normCand;
  let bestHomo = false;

  const toTest = tokens.length > 1 ? [normCand, ...tokens] : [normCand];

  for (const tok of toTest) {
    if (tok === normTarget) {
      // Blend slightly with recognizer confidence if available so exact clear speech scores 92–100%
      const confBonus = confidence > 0 ? Math.round(confidence * 12) : 8;
      const s = Math.min(100, Math.max(88, 86 + confBonus));
      if (s > bestScore) {
        bestScore = s;
        bestToken = tok;
        bestHomo = true;
      }
      continue;
    }

    if (areExactHomophones(normTarget, tok)) {
      const s = 92;
      if (s > bestScore) {
        bestScore = s;
        bestToken = tok;
        bestHomo = true;
      }
      continue;
    }

    const maxLen = Math.max(normTarget.length, tok.length);
    const dist = levenshtein(normTarget, tok);
    const rawRatio = Math.max(0, 1 - dist / maxLen);
    // Fair scaling so 1-letter slip on a 3–4 letter word lands realistically around 55–75%
    const scaled = Math.round(rawRatio * 88);
    if (scaled > bestScore) {
      bestScore = scaled;
      bestToken = tok;
      bestHomo = false;
    }
  }

  return { score: bestScore, wordUsed: bestToken, isHomophone: bestHomo };
}

export function scoreSpokenAttempt(
  targetWord: string,
  alternatives: Array<{ transcript: string; confidence: number }>,
): LiveSpeechMatchResult {
  const valid = alternatives.filter((a) => a.transcript && a.transcript.trim().length > 0);
  if (valid.length === 0) {
    return {
      bestHeard: '',
      accuracyPercent: 0,
      ringGain: 0,
      verdictBn: 'কোনো স্পষ্ট শব্দ শোনা যায়নি',
      explanationBn: 'মাইক্রোফোনের আরেকটু কাছে এসে পরিষ্কার করে শব্দটি বলুন।',
      isExactHomophone: false,
      charDiff: targetWord.split('').map((char) => ({ char, matched: false })),
    };
  }

  let top = scoreSingleCandidate(targetWord, valid[0].transcript, valid[0].confidence || 0);
  for (let i = 1; i < valid.length; i++) {
    const res = scoreSingleCandidate(targetWord, valid[i].transcript, valid[i].confidence || 0);
    if (res.score > top.score) {
      top = res;
    }
  }

  const accuracyPercent = Math.max(0, Math.min(100, top.score));
  const ringGain = calculateRingIncrement(accuracyPercent, true);
  const diff = top.isHomophone
    ? targetWord.split('').map((char) => ({ char, matched: true }))
    : buildCharDiff(targetWord, top.wordUsed);

  let verdictBn = 'আবার চেষ্টা করুন';
  let explanationBn = `আপনার কথাটি "${top.wordUsed}"-এর মতো শোনা গেছে, কিন্তু লক্ষ্য শব্দ "${targetWord}"। ধীরে শুনে আবার বলুন।`;

  if (accuracyPercent >= 85) {
    verdictBn = top.wordUsed.toLowerCase() === targetWord.toLowerCase()
      ? 'দারুণ! একদম পরিষ্কার উচ্চারণ'
      : 'দারুণ! উচ্চারণ একদম সঠিক';
    explanationBn =
      top.wordUsed.toLowerCase() === targetWord.toLowerCase()
        ? `"${targetWord}" শব্দটি একদম স্পষ্টভাবে শোনা গেছে।`
        : `"${top.wordUsed}" আর "${targetWord}" ইংরেজিতে প্রায় একইভাবে উচ্চারিত হয়!`;
  } else if (accuracyPercent >= 70) {
    verdictBn = 'খুব ভালো! প্রায় মিলেছে';
    explanationBn = `শোনা গেছে "${top.wordUsed}" — "${targetWord}"-এর খুব কাছাকাছি। লাল চিহ্নিত অক্ষরের ধ্বনিটি আরেকটু স্পষ্ট করুন।`;
  } else if (accuracyPercent >= 50) {
    verdictBn = 'মোটামুটি কাছাকাছি';
    explanationBn = `শোনা গেছে "${top.wordUsed}" — "${targetWord}" বলতে গিয়ে কিছুটা ভিন্ন হয়েছে, অডিও শুনে আরেকবার বলুন।`;
  }

  return {
    bestHeard: top.wordUsed,
    accuracyPercent,
    ringGain,
    verdictBn,
    explanationBn,
    isExactHomophone: top.isHomophone,
    charDiff: diff,
  };
}
