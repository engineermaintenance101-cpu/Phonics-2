import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeTtsVoice {
  name: string;
  lang: string;
  localService?: boolean;
}

interface NativeTtsSpeakResult {
  spoken: boolean;
  interrupted?: boolean;
}

interface PhonicsTtsPlugin {
  isSupported(): Promise<{ supported: boolean; ready: boolean }>;
  getVoices(): Promise<{ voices: NativeTtsVoice[] }>;
  speak(options: {
    text: string;
    rate?: number;
    voiceName?: string;
  }): Promise<NativeTtsSpeakResult>;
  stop(): Promise<void>;
}

const PhonicsTts = registerPlugin<PhonicsTtsPlugin>('PhonicsTts');

export interface VoiceOption {
  name: string;
  lang: string;
  voice?: SpeechSynthesisVoice;
  localService?: boolean;
}

let activeSessionId = 0;
let repeatTimer: ReturnType<typeof setTimeout> | null = null;
let cachedNativeVoices: VoiceOption[] = [];

function clearRepeatTimer(): void {
  if (repeatTimer !== null) {
    clearTimeout(repeatTimer);
    repeatTimer = null;
  }
}

export function isNativeTtsPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isBrowserSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isSpeechSynthesisSupported(): boolean {
  return isNativeTtsPlatform() || isBrowserSpeechSynthesisSupported();
}

export function getEnglishVoices(): VoiceOption[] {
  if (isNativeTtsPlatform()) {
    return cachedNativeVoices;
  }
  if (!isBrowserSpeechSynthesisSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  // Sort so British English (en-GB) voices come first
  english.sort((a, b) => {
    const aIsGB = a.lang.toLowerCase().startsWith('en-gb') ? 0 : 1;
    const bIsGB = b.lang.toLowerCase().startsWith('en-gb') ? 0 : 1;
    if (aIsGB !== bIsGB) return aIsGB - bIsGB;
    return a.name.localeCompare(b.name);
  });
  return english.map((voice) => ({
    name: voice.name,
    lang: voice.lang,
    voice,
    localService: voice.localService,
  }));
}

export async function loadEnglishVoices(): Promise<VoiceOption[]> {
  if (isNativeTtsPlatform()) {
    try {
      const res = await PhonicsTts.getVoices();
      const raw = Array.isArray(res?.voices) ? res.voices : [];
      cachedNativeVoices = raw
        .filter((v) => v && v.name && v.lang)
        .map((v) => ({
          name: v.name,
          lang: v.lang,
          localService: v.localService,
        }));
      return cachedNativeVoices;
    } catch {
      return cachedNativeVoices;
    }
  }
  return getEnglishVoices();
}

export function subscribeVoicesChanged(onChange: (voices: VoiceOption[]) => void): () => void {
  let cancelled = false;

  if (isNativeTtsPlatform()) {
    void loadEnglishVoices().then((voices) => {
      if (!cancelled) onChange(voices);
    });
    return () => {
      cancelled = true;
    };
  }

  if (!isBrowserSpeechSynthesisSupported()) {
    return () => {
      cancelled = true;
    };
  }

  const refresh = () => {
    if (!cancelled) onChange(getEnglishVoices());
  };
  refresh();
  window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
  return () => {
    cancelled = true;
    window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
  };
}

export function pickPreferredVoice(preferredName?: string): SpeechSynthesisVoice | null {
  const english = getEnglishVoices();
  if (preferredName) {
    const matched = english.find((v) => v.name === preferredName);
    if (matched?.voice) return matched.voice;
  }
  return english[0]?.voice ?? null;
}

export function stopSpeaking(): void {
  activeSessionId += 1;
  clearRepeatTimer();

  if (isNativeTtsPlatform()) {
    void PhonicsTts.stop().catch(() => {
      // Ignore stop error if TTS service is shutting down
    });
    return;
  }

  if (isBrowserSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export interface SpeakOptions {
  rate?: number;
  repeat?: number;
  voiceName?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function speakText(text: string, options: SpeakOptions = {}): void {
  if (!isSpeechSynthesisSupported()) {
    options.onEnd?.();
    return;
  }

  const { rate = 0.95, repeat = 1, voiceName, onStart, onEnd, onError } = options;
  activeSessionId += 1;
  const sessionId = activeSessionId;
  clearRepeatTimer();

  const totalRepeats = Math.max(1, repeat);

  if (isNativeTtsPlatform()) {
    let remaining = totalRepeats;
    const playNativeOnce = async () => {
      if (sessionId !== activeSessionId) return;
      if (remaining === totalRepeats) onStart?.();

      try {
        const result = await PhonicsTts.speak({
          text,
          rate,
          voiceName,
        });
        if (sessionId !== activeSessionId) return;
        if (result?.interrupted) {
          onEnd?.();
          return;
        }
        remaining -= 1;
        if (remaining > 0) {
          repeatTimer = setTimeout(() => {
            void playNativeOnce();
          }, 350);
        } else {
          onEnd?.();
        }
      } catch {
        if (sessionId === activeSessionId) {
          onError?.();
          onEnd?.();
        }
      }
    };

    void playNativeOnce();
    return;
  }

  window.speechSynthesis.cancel();
  const voice = pickPreferredVoice(voiceName);
  let remaining = totalRepeats;

  const playOnce = () => {
    if (sessionId !== activeSessionId) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = voice?.lang || 'en-GB';
    if (voice) utter.voice = voice;
    utter.rate = rate;
    utter.pitch = 1.0;

    utter.onstart = () => {
      if (sessionId === activeSessionId && remaining === totalRepeats) onStart?.();
    };
    utter.onend = () => {
      if (sessionId !== activeSessionId) return;
      remaining -= 1;
      if (remaining > 0) {
        repeatTimer = setTimeout(playOnce, 350);
      } else {
        onEnd?.();
      }
    };
    utter.onerror = () => {
      if (sessionId === activeSessionId) {
        onError?.();
        onEnd?.();
      }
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
