export interface VoiceOption {
  name: string;
  lang: string;
  voice: SpeechSynthesisVoice;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getEnglishVoices(): VoiceOption[] {
  if (!isSpeechSynthesisSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  // Sort so British English (en-GB) voices come first
  english.sort((a, b) => {
    const aIsGB = a.lang.toLowerCase().startsWith('en-gb') ? 0 : 1;
    const bIsGB = b.lang.toLowerCase().startsWith('en-gb') ? 0 : 1;
    if (aIsGB !== bIsGB) return aIsGB - bIsGB;
    return a.name.localeCompare(b.name);
  });
  return english.map((voice) => ({ name: voice.name, lang: voice.lang, voice }));
}

export function pickPreferredVoice(preferredName?: string): SpeechSynthesisVoice | null {
  const english = getEnglishVoices();
  if (preferredName) {
    const matched = english.find((v) => v.name === preferredName);
    if (matched) return matched.voice;
  }
  return english[0]?.voice ?? null;
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export interface SpeakOptions {
  rate?: number;
  repeat?: number;
  voiceName?: string;
  onStart?: () => void;
  onEnd?: () => void;
}

export function speakText(text: string, options: SpeakOptions = {}): void {
  if (!isSpeechSynthesisSupported()) {
    options.onEnd?.();
    return;
  }

  const { rate = 0.95, repeat = 1, voiceName, onStart, onEnd } = options;
  window.speechSynthesis.cancel();

  const voice = pickPreferredVoice(voiceName);
  let remaining = Math.max(1, repeat);

  const playOnce = () => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = voice?.lang || 'en-GB';
    if (voice) utter.voice = voice;
    utter.rate = rate;
    utter.pitch = 1.0;

    utter.onstart = () => {
      if (remaining === repeat) onStart?.();
    };
    utter.onend = () => {
      remaining -= 1;
      if (remaining > 0) {
        setTimeout(playOnce, 350);
      } else {
        onEnd?.();
      }
    };
    utter.onerror = () => {
      onEnd?.();
    };

    window.speechSynthesis.speak(utter);
  };

  playOnce();
}

// Browser SpeechRecognition wrapper (honest support check, no fake scoring)
interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function createRecognitionSession(handlers: {
  onResult: (transcript: string) => void;
  onError: (errorCode: string) => void;
  onEnd: () => void;
}): SpeechRecognitionLike | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.lang = 'en-GB';
  rec.interimResults = false;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
    handlers.onResult(transcript);
  };
  rec.onerror = (event) => {
    handlers.onError(event.error || 'unknown');
  };
  rec.onend = () => {
    handlers.onEnd();
  };

  return rec;
}
