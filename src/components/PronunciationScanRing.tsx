import React from 'react';
import { CheckCircle2, Loader2, Mic, Square } from 'lucide-react';

interface PronunciationScanRingProps {
  /** Cumulative scan-ring fill percentage (0–100) */
  ringFill: number;
  /** Increment added on the latest scan (0, 15, 20, or 30) */
  lastDelta?: number | null;
  /** Latest single-attempt accuracy score (0–100) */
  latestScore?: number | null;
  /** Whether the microphone is actively recording */
  isRecording: boolean;
  /** Recording elapsed seconds (0–5) */
  recordSeconds: number;
  /** Maximum recording seconds */
  maxSeconds?: number;
  /** Whether the server is analyzing audio */
  isEvaluating: boolean;
  /** Real-time normalized microphone loudness (0–1) while recording */
  audioLevel: number;
  /** Whether recorder API is disabled/unsupported */
  disabled?: boolean;
  /** Brief shake cue when learner tries to skip while locked */
  shake?: boolean;
  /** Callback to start or stop recording */
  onToggleRecord: () => void;
}

const TICK_COUNT = 48;
const VIEW_SIZE = 256;
const CENTER = VIEW_SIZE / 2;
const RING_RADIUS = 95;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TICK_INNER = 110;
const TICK_OUTER = 120;

export const PronunciationScanRing: React.FC<PronunciationScanRingProps> = ({
  ringFill,
  lastDelta = null,
  latestScore = null,
  isRecording,
  recordSeconds,
  maxSeconds = 5,
  isEvaluating,
  audioLevel,
  disabled = false,
  shake = false,
  onToggleRecord,
}) => {
  const clampedFill = Math.max(0, Math.min(100, Math.round(ringFill)));
  const completed = clampedFill >= 100;
  const dashOffset = RING_CIRCUMFERENCE * (1 - clampedFill / 100);
  const litTicks = Math.round((clampedFill / 100) * TICK_COUNT);
  const remaining = Math.max(0, 100 - clampedFill);

  const ringStrokeColor = completed
    ? 'text-emerald-600 dark:text-emerald-400'
    : isRecording
      ? 'text-rose-500 dark:text-rose-400'
      : clampedFill >= 60
        ? 'text-teal-600 dark:text-teal-400'
        : clampedFill > 0
          ? 'text-amber-500 dark:text-amber-400'
          : 'text-teal-600 dark:text-teal-400';

  const tickLitClass = completed
    ? 'stroke-emerald-500 dark:stroke-emerald-400'
    : clampedFill >= 60
      ? 'stroke-teal-500 dark:stroke-teal-400'
      : 'stroke-amber-500 dark:stroke-amber-400';

  const recordPulseScale = 1 + Math.min(0.18, audioLevel * 0.28);

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div
        className={`relative flex items-center justify-center select-none ${
          shake ? 'animate-lock-shake' : ''
        }`}
        style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
      >
        {/* Floating +15% / +20% / +30% gain indicator */}
        {!isRecording && !isEvaluating && lastDelta !== null && lastDelta > 0 && (
          <div
            key={`${clampedFill}-${lastDelta}-${latestScore ?? 0}`}
            className="animate-delta-pop absolute -top-2 z-20 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold shadow-md tabular-nums"
          >
            +{lastDelta}% যোগ হয়েছে!
          </div>
        )}

        {/* Subtle live audio halo while recording */}
        {isRecording && (
          <div
            className="absolute inset-8 rounded-full bg-rose-500/15 dark:bg-rose-400/20 transition-transform duration-75 pointer-events-none"
            style={{ transform: `scale(${recordPulseScale})` }}
          />
        )}

        {/* Calm emerald completion halo once circle hits 100% */}
        {completed && !isRecording && !isEvaluating && (
          <div className="absolute inset-7 rounded-full bg-emerald-500/10 dark:bg-emerald-400/10 pointer-events-none animate-scan-pulse" />
        )}

        {/* Biometric SVG Ring + Radial Scan Ticks */}
        <svg
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {/* 48 Perimeter Biometric Ticks */}
          {Array.from({ length: TICK_COUNT }).map((_, i) => {
            const angleDeg = (i / TICK_COUNT) * 360 - 90;
            const rad = (angleDeg * Math.PI) / 180;
            const x1 = CENTER + TICK_INNER * Math.cos(rad);
            const y1 = CENTER + TICK_INNER * Math.sin(rad);
            const x2 = CENTER + TICK_OUTER * Math.cos(rad);
            const y2 = CENTER + TICK_OUTER * Math.sin(rad);
            const isLit = i < litTicks && !isEvaluating;
            const isRecordGlow =
              isRecording &&
              i % 2 === 0 &&
              i < Math.round((recordSeconds / maxSeconds) * TICK_COUNT);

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
                  isRecordGlow
                    ? 'stroke-rose-500 dark:stroke-rose-400'
                    : isLit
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

          {/* Smooth Cumulative Progress Fill Arc */}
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
              className={`${ringStrokeColor} transition-[stroke-dashoffset,color] duration-700 ease-out`}
            />
          )}

          {/* Recording Time Progress Overlay */}
          {isRecording && (
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth={5}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={
                RING_CIRCUMFERENCE * (1 - Math.min(1, recordSeconds / maxSeconds))
              }
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
              className="text-rose-500 dark:text-rose-400 transition-[stroke-dashoffset] duration-1000 linear"
            />
          )}
        </svg>

        {/* Evaluating Radar Sweep Arc (own SVG for exact center rotation) */}
        {isEvaluating && (
          <svg
            viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
            className="absolute inset-0 w-full h-full pointer-events-none animate-spin"
            style={{ animationDuration: '0.9s' }}
            aria-hidden="true"
          >
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth={11}
              strokeLinecap="round"
              strokeDasharray={`${RING_CIRCUMFERENCE * 0.28} ${RING_CIRCUMFERENCE * 0.72}`}
              className="text-teal-600 dark:text-teal-400"
            />
          </svg>
        )}

        {/* Interactive Center Button */}
        <button
          type="button"
          disabled={disabled || isEvaluating}
          onClick={onToggleRecord}
          aria-label={
            isRecording
              ? 'রেকর্ডিং থামিয়ে যাচাই করুন'
              : completed
                ? 'বৃত্ত ১০০% ভরাট হয়েছে — চাইলে আবার বলে অনুশীলন করুন'
                : 'মাইক্রোফোনে বলতে ট্যাপ করুন'
          }
          className={`relative z-10 w-[160px] h-[160px] rounded-full flex flex-col items-center justify-center text-center px-3 gap-1.5 border shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed active:scale-95 ${
            isRecording
              ? 'bg-rose-600 border-rose-500 text-white shadow-rose-500/25 shadow-lg'
              : isEvaluating
                ? 'bg-white dark:bg-slate-900 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200'
                : completed
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/60'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:border-teal-500 dark:hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-slate-800/80'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="w-6 h-6 fill-current" />
              <span className="font-display text-lg font-bold tabular-nums leading-tight">
                0:0{recordSeconds} / 0:0{maxSeconds}
              </span>
              <span className="text-[11px] font-medium opacity-95">
                বলে ট্যাপ করে থামান
              </span>
              <div className="flex items-end gap-1 h-4 mt-0.5" aria-hidden="true">
                {[0.55, 0.9, 1, 0.85, 0.5].map((weight, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-white/90 transition-all duration-75"
                    style={{
                      height: `${Math.max(4, Math.min(16, Math.round(audioLevel * 18 * weight + 4)))}px`,
                    }}
                  />
                ))}
              </div>
            </>
          ) : isEvaluating ? (
            <>
              <Loader2 className="w-8 h-8 animate-spin text-teal-600 dark:text-teal-400" />
              <span className="text-xs font-semibold leading-snug">
                দ্রুত যাচাই হচ্ছে...
              </span>
            </>
          ) : completed ? (
            <>
              <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400" />
              <span className="font-display text-2xl font-bold tabular-nums leading-none text-emerald-800 dark:text-emerald-200">
                100%
              </span>
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 leading-tight">
                বৃত্ত ভরাট সম্পন্ন
              </span>
            </>
          ) : clampedFill > 0 ? (
            <>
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
                বলতে ট্যাপ করুন
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums leading-tight">
                0% / 100%
              </span>
            </>
          )}
        </button>
      </div>

      {/* 3-tier Increment Rule Legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
        <span>৫০%+ সঠিক = <strong className="text-amber-700 dark:text-amber-400">+১৫%</strong></span>
        <span>·</span>
        <span>৭০%+ সঠিক = <strong className="text-teal-700 dark:text-teal-400">+২০%</strong></span>
        <span>·</span>
        <span>৮৫%+ সঠিক = <strong className="text-emerald-700 dark:text-emerald-400">+৩০%</strong></span>
      </div>

      {/* Status Line */}
      <div className="text-center max-w-xs">
        {isRecording ? (
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
            স্পষ্ট করে বলুন, শেষ হলেই বৃত্তে ট্যাপ করে থামান
          </p>
        ) : completed ? (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            অসাধারণ! বৃত্ত ১০০% ভরাট হয়েছে — এখন পরবর্তী অনুশীলন আনলক।
          </p>
        ) : lastDelta === 0 && latestScore !== null ? (
          <p className="text-xs text-rose-700 dark:text-rose-300">
            এই চেষ্টায় {latestScore}% হয়েছে — অন্তত ৫০% সঠিক হলে বৃত্ত বাড়বে।
          </p>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            কয়েকবার বলে বৃত্তটি ১০০% ভরাট করলেই পরের অনুশীলন আনলক হবে।
          </p>
        )}
      </div>
    </div>
  );
};
