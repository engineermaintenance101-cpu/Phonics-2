import React, { useEffect, useState } from 'react';
import { Volume2, Repeat, Turtle, Square } from 'lucide-react';
import {
  isNativeTtsPlatform,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
  subscribeVoicesChanged,
  VoiceOption,
} from '../utils/speech';

interface AudioControlsProps {
  text: string;
  labelBn?: string;
  compact?: boolean;
  preferredVoiceName?: string;
  onVoiceChange?: (voiceName: string) => void;
}

export const AudioControls: React.FC<AudioControlsProps> = ({
  text,
  labelBn,
  compact = false,
  preferredVoiceName,
  onVoiceChange,
}) => {
  const [supported] = useState(() => isSpeechSynthesisSupported());
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [playingMode, setPlayingMode] = useState<'normal' | 'slow' | 'repeat' | null>(null);
  const [ttsError, setTtsError] = useState(false);

  useEffect(() => {
    if (!supported) return;
    return subscribeVoicesChanged(setVoices);
  }, [supported]);

  if (!supported) {
    return (
      <div className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
        {isNativeTtsPlatform()
          ? 'ফোনের Settings → Accessibility / Language → Text-to-Speech থেকে Google Speech Services চালু করুন।'
          : 'আপনার ব্রাউজারে অডিও উচ্চারণ (Text-to-Speech) সমর্থিত নয়। অনুগ্রহ করে Chrome বা Edge ব্যবহার করুন।'}
      </div>
    );
  }

  const handlePlay = (mode: 'normal' | 'slow' | 'repeat') => {
    setTtsError(false);
    setPlayingMode(mode);
    speakText(text, {
      rate: mode === 'slow' ? 0.58 : 0.92,
      repeat: mode === 'repeat' ? 3 : 1,
      voiceName: preferredVoiceName,
      onError: () => setTtsError(true),
      onEnd: () => setPlayingMode(null),
    });
  };

  const handleStop = () => {
    stopSpeaking();
    setPlayingMode(null);
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handlePlay('normal')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          title="শুনুন"
        >
          <Volume2 className="w-3.5 h-3.5" />
          শুনুন
        </button>
        <button
          type="button"
          onClick={() => handlePlay('slow')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          title="ধীরে শুনুন"
        >
          <Turtle className="w-3.5 h-3.5" />
          ধীরে
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {labelBn && (
          <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">{labelBn}</span>
        )}
        <button
          type="button"
          onClick={() => handlePlay('normal')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
            playingMode === 'normal'
              ? 'bg-teal-800 text-white'
              : 'bg-teal-700 hover:bg-teal-800 text-white'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          শুনুন ({text})
        </button>
        <button
          type="button"
          onClick={() => handlePlay('slow')}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
            playingMode === 'slow'
              ? 'border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          <Turtle className="w-4 h-4" />
          ধীরে শুনুন
        </button>
        <button
          type="button"
          onClick={() => handlePlay('repeat')}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
            playingMode === 'repeat'
              ? 'border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          <Repeat className="w-4 h-4" />
          ৩ বার শুনুন
        </button>
        {playingMode && (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            থামান
          </button>
        )}
      </div>

      {onVoiceChange && voices.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <label htmlFor="voice-select" className="whitespace-nowrap">
            ইংরেজি ভয়েস (ব্রিটিশ অগ্রাধিকার):
          </label>
          <select
            id="voice-select"
            value={preferredVoiceName || voices[0]?.name || ''}
            onChange={(e) => onVoiceChange(e.target.value)}
            className="max-w-xs truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            {voices.slice(0, 12).map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>
      )}
      {ttsError && (
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
          {isNativeTtsPlatform()
            ? 'অডিও চালু হয়নি। ফোনের Settings → Text-to-Speech থেকে Speech Services by Google চালু করে English (UK) ভয়েস ডাউনলোড করুন।'
            : 'অডিও চালু করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'}
        </p>
      )}
    </div>
  );
};
