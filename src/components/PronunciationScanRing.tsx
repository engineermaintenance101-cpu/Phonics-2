import React from 'react';
import { CheckCircle2, Loader2, Mic, Square } from 'lucide-react';

interface PronunciationScanRingProps {
  /** Cumulative scan-ring fill percentage (0–100) */
  ringFill: number;
  /** Increment added on the latest scan (0, 15, 20, or 30) */
  lastDelta?: number | null;
  /** Latest single-attempt accuracy score (0–100) */
  latestScore?: number | null;
  /** Live partial transcript streamed while speaking */
  interimText?: string;
  /** Whether the microphone is actively listening */
  isListening: boolean;
  /** Whether deep server audio evaluation is running */
  isEvaluating: boolean;
  /** Real-time normalized microphone loudness (0–1) while listening */
  audioLevel: number;
  /** Disabled state */
  disabled?: boolean;
  /** Brief shake cue when learner tries to skip while locked */
  shake?: boolean;
  /** Callback to start or stop live listening */
  onToggleListen: () => void;
}

const TICK_COUNT = 48;
const VIEW_SIZE = 248;
const CENTER = VIEW_SIZE / 2;
const RING_RADIUS = 92;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TICK_INNER = 107;
const TICK_OUTER = 117;

export const PronunciationScanRing: React.FC<PronunciationScanRingProps> = ({
  ringFill,
  lastDelta = null,
  latestScore = null,
  interimText = '',
  isListening,
  isEvaluating,
  audioLevel,
  disabled = false,
  shake = false,
  onToggleListen,
}) => {
  const clampedFill = Math.max(0, Math.min(100, Math.round(ringFill)));
  const completed = clampedFill >= 100;
  const dashOffset = RING_CIRCUMFERENCE * (1 - clampedFill / 100);
  const litTicks = Math.round((clampedFill / 100) * TICK_COUNT);
  const remaining = Math.max(0, 100 - clampedFill);

  const ringStrokeColor = completed
    ? 'text-emerald-600 dark:text-emerald-400'
    : isListening
      ? 'text-teal-500 dark:text-teal-400'
      : clampedFill >= 60
        ? 'text-teal-600 dark:text-teal-400'
        : clampedFill > 0
          ? 'text-amber-500 dark:text-amber-400'
          : 'text-slate-300 dark:text-slate-700';

  const tickLitClass = completed
    ? 'stroke-emerald-500 dark:stroke-emerald-400'
    : clampedFill >= 60
      ? 'stroke-teal-500 dark:stroke-teal-400'
      : 'stroke-amber-500 dark:stroke-amber-400';

  const livePulseScale = 1 + Math.min(0.2, audioLevel * 0.3);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div
        className={`relative flex items-center justify-center select-none ${
          shake ? 'animate-lock-shake' : ''
        }`}
        style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
      >
        {/* Floating +15% / +20% / +30% gain toast */}
        {!isListening && !isEvaluating && lastDelta !== null && lastDelta > 0 && (
          <div
            key={`${clampedFill}-${lastDelta}-${latestScore ?? 0}`}
            className="animate-delta-pop absolute -top-2 z-20 px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold shadow-md tabular-nums"
          >
            +{lastDelta}% ভরাট হয়েছে!
          </div>
        )}

        {/* Live audio halo responding directly to learner's voice */}
        {isListening && (
          <div
            className="absolute inset-8 rounded-full bg-teal-500/20 dark:bg-teal-400/25 transition-transform duration-75 pointer-events-none"
            style={{ transform: `scale(${livePulseScale})` }}
          />
        )}

        {/* Soft completion halo once circle reaches 100% */}
        {completed && !isListening && !isEvaluating && (
          <div className="absolute inset-7 rounded-full bg-emerald-500/10 dark:bg-emerald-400/10 pointer-events-none animate-scan-pulse" />
        )}

        {/* Biometric SVG Ring + 48 Perimeter Scan Ticks */}
        <svg
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {Array.from({ length: TICK_COUNT }).map((_, i) => {
            const angleDeg = (i / TICK_COUNT) * 360 - 90;
            const rad = (angleDeg * Math.PI) / 180;
            const x1 = CENTER + TICK_INNER * Math.cos(rad);
            const y1 = CENTER + TICK_INNER * Math.sin(rad);
            const x2 = CENTER + TICK_OUTER * Math.cos(rad);
            const y2 = CENTER + TICK_OUTER * Math.sin(rad);
            const isLit = i < litTicks && !isEvaluating;

            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                strokeWidth={isLit ? 3 : 2}
                strokeLinecap="round"
                className={`transition-colors duration-300 ${
                  isLit
                    ? tickLitClass
                    : 'stroke-slate-300/80 dark:stroke-slate-700'
                }`}
              />
            );
          })}

          {/* Track Circle */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RING_RADIUS}
            fill="none"
            strokeWidth={11}
            className="stroke-slate-200/90 dark:stroke-slate-800"
          />

          {/* Smooth Cumulative Progress Arc */}
          {!isEvaluating && (
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth={11}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
              className={`${ringStrokeColor} transition-[stroke-dashoffset,color] duration-500 ease-out`}
            />
          )}
        </svg>

        {/* Evaluating / Live Active Spinner Arc */}
        {(isEvaluating || isListening) && (
          <svg
            viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
            className="absolute inset-0 w-full h-full pointer-events-none animate-spin"
            style={{ animationDuration: isEvaluating ? '0.9s' : '2.2s' }}
            aria-hidden="true"
          >
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RING_RADIUS + 1}
              fill="none"
              stroke="currentColor"
              strokeWidth={isEvaluating ? 10 : 4}
              strokeLinecap="round"
              strokeDasharray={`${RING_CIRCUMFERENCE * 0.2} ${RING_CIRCUMFERENCE * 0.8}`}
              className={
                isEvaluating
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-rose-500/80 dark:text-rose-400/80'
              }
            />
          </svg>
        )}

        {/* Interactive Center Tap Button */}
        <button
          type="button"
          disabled={disabled || isEvaluating}
          onClick={onToggleListen}
          aria-label={
            isListening
              ? 'শোনা বন্ধ করুন'
              : completed
                ? 'বৃত্ত ১০০% ভরাট হয়েছে — চাইলে আবার বলুন'
                : 'লাইভ উচ্চারণ যাচাই শুরু করতে ট্যাপ করুন'
          }
          className={`relative z-10 w-[156px] h-[156px] rounded-full flex flex-col items-center justify-center text-center px-3 gap-1 border shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed active:scale-95 ${
            isListening
              ? 'bg-rose-600 border-rose-500 text-white shadow-rose-500/25 shadow-lg'
              : isEvaluating
                ? 'bg-white dark:bg-slate-900 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200'
                : completed
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/60'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-slate-800/80'
          }`}
        >
          {isListening ? (
            <>
              <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90">
                লাইভ চালু
              </span>
              <span className="font-display text-3xl font-bold tabular-nums leading-none">
                {clampedFill}%
              </span>
              <span className="text-[11px] font-semibold leading-tight truncate max-w-[130px]">
                {interimText ? `"${interimText}"` : clampedFill > 0 ? 'আবার বলুন...' : 'শব্দটি বলুন...'}
              </span>
              <div className="flex items-end gap-1 h-3.5 mt-0.5" aria-hidden="true">
                {[0.5, 0.9, 1, 0.8, 0.5].map((weight, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-white/90 transition-all duration-75"
                    style={{
                      height: `${Math.max(4, Math.min(14, Math.round(audioLevel * 16 * weight + 4)))}px`,
                    }}
                  />
                ))}
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] opacity-90">
                <Square className="w-2.5 h-2.5 fill-current" /> থামাতে ট্যাপ
              </span>
            </>
          ) : isEvaluating ? (
            <>
              <Loader2 className="w-8 h-8 animate-spin text-teal-600 dark:text-teal-400" />
              <span className="text-xs font-semibold leading-snug">
                AI যাচাই হচ্ছে...
              </span>
            </>
          ) : completed ? (
            <>
              <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400" />
              <span className="font-display text-2xl font-bold tabular-nums leading-none text-emerald-800 dark:text-emerald-200">
                100%
              </span>
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 leading-tight">
                বৃত্ত সম্পন্ন!
              </span>
            </>
          ) : clampedFill > 0 ? (
            <>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                বৃত্ত ভরাট
              </span>
              <span className="font-display text-3xl font-bold tabular-nums leading-none">
                {clampedFill}%
              </span>
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 leading-tight">
                আরও {remaining}% বাকি
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 mt-0.5">
                <Mic className="w-3.5 h-3.5" />
                আবার বলুন
              </span>
            </>
          ) : (
            <>
              <Mic className="w-9 h-9 text-teal-700 dark:text-teal-400" />
              <span className="text-xs font-bold leading-snug">
                লাইভ বলতে ট্যাপ করুন
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums leading-tight">
                বৃত্ত: 0% / 100%
              </span>
            </>
          )}
        </button>
      </div>

      {/* Clear 3-tier Rule Legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
        <span>৫০%+ = <strong className="text-amber-700 dark:text-amber-400">+১৫%</strong></span>
        <span>·</span>
        <span>৭০%+ = <strong className="text-teal-700 dark:text-teal-400">+২০%</strong></span>
        <span>·</span>
        <span>৮৫%+ = <strong className="text-emerald-700 dark:text-emerald-400">+৩৪% (৩ বারে ১০০%)</strong></span>
      </div>
    </div>
  );
};
