import React from 'react';
import { MouthPosition } from '../types/phonics';

interface MouthDiagramProps {
  mouth: MouthPosition;
  ipa: string;
}

const PLACE_LABELS: Record<MouthPosition['place'], string> = {
  bilabial: 'দুটি ঠোঁট (Bilabial)',
  labiodental: 'দাঁত ও ঠোঁট (Labiodental)',
  dental: 'জিভ দুই দাঁতের মাঝে (Dental)',
  alveolar: 'জিভ ও মাড়ি (Alveolar)',
  postalveolar: 'জিভ ও পেছনের মাড়ি (Postalveolar)',
  palatal: 'জিভ ও শক্ত তালু (Palatal)',
  velar: 'জিভের পেছন ও নরম তালু (Velar)',
  glottal: 'গলার ভেতর থেকে (Glottal)',
  'vowel-front': 'সামনের স্বরধ্বনি',
  'vowel-central': 'মাঝের স্বরধ্বনি',
  'vowel-back': 'পেছনের স্বরধ্বনি',
  diphthong: 'গ্লাইডিং যুক্ত স্বর (Diphthong)',
};

export const MouthDiagram: React.FC<MouthDiagramProps> = ({ mouth, ipa }) => {
  // Highlight coordinates inside our 240x170 clean sagittal viewBox
  const focusSpot: Record<MouthPosition['place'], { cx: number; cy: number; rx: number; ry: number }> = {
    bilabial: { cx: 48, cy: 92, rx: 14, ry: 12 },
    labiodental: { cx: 58, cy: 96, rx: 14, ry: 10 },
    dental: { cx: 70, cy: 93, rx: 14, ry: 10 },
    alveolar: { cx: 88, cy: 76, rx: 16, ry: 11 },
    postalveolar: { cx: 108, cy: 71, rx: 18, ry: 12 },
    palatal: { cx: 126, cy: 66, rx: 20, ry: 12 },
    velar: { cx: 150, cy: 74, rx: 18, ry: 14 },
    glottal: { cx: 166, cy: 132, rx: 16, ry: 13 },
    'vowel-front': { cx: 98, cy: 98, rx: 22, ry: 14 },
    'vowel-central': { cx: 124, cy: 98, rx: 24, ry: 14 },
    'vowel-back': { cx: 148, cy: 98, rx: 22, ry: 14 },
    diphthong: { cx: 122, cy: 92, rx: 34, ry: 16 },
  };

  const spot = focusSpot[mouth.place];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          মুখের অবস্থানের চিত্র — <span className="font-ipa text-teal-700 dark:text-teal-400">{ipa}</span>
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {PLACE_LABELS[mouth.place]} · {mouth.voiced ? 'গলায় কম্পন আছে (Voiced)' : 'কম্পন নেই (Voiceless)'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 items-center">
        <div className="sm:col-span-2 flex justify-center">
          <svg
            viewBox="0 0 240 175"
            className="w-full max-w-[230px] h-auto rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
            role="img"
            aria-label={`${ipa} ধ্বনির জন্য মুখ ও জিভের অবস্থান`}
          >
            {/* Soft head silhouette outline */}
            <path
              d="M190,22 C155,14 115,18 90,38 C76,49 66,64 52,72 C42,78 40,86 48,90 C44,97 47,104 54,107 C48,113 52,126 66,130 C82,135 98,136 112,134 L124,162 L182,162 L190,126 Z"
              className="fill-slate-100 dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            {/* Palate / Roof of mouth */}
            <path
              d="M68,84 C84,64 116,58 148,66 C164,70 172,82 172,102"
              fill="none"
              className="stroke-slate-500 dark:stroke-slate-400"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Upper teeth */}
            <rect
              x="60"
              y="81"
              width="9"
              height="10"
              rx="2"
              className="fill-white dark:fill-slate-200 stroke-slate-400 dark:stroke-slate-600"
              strokeWidth="1.2"
            />
            {/* Lower teeth */}
            <rect
              x="60"
              y="98"
              width="9"
              height="9"
              rx="2"
              className="fill-white dark:fill-slate-200 stroke-slate-400 dark:stroke-slate-600"
              strokeWidth="1.2"
            />
            {/* Tongue contour */}
            <path
              d="M72,115 C92,98 118,92 146,102 C158,107 162,122 162,138"
              fill="none"
              className="stroke-teal-700 dark:stroke-teal-400"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {/* Highlighted active articulation zone */}
            <ellipse
              cx={spot.cx}
              cy={spot.cy}
              rx={spot.rx}
              ry={spot.ry}
              className="fill-teal-500/20 stroke-teal-600 dark:fill-teal-400/25 dark:stroke-teal-400"
              strokeWidth="1.75"
              strokeDasharray="3 2"
            />
            {/* Diphthong glide arrow */}
            {mouth.place === 'diphthong' && (
              <path
                d="M100,98 Q122,82 146,90"
                fill="none"
                className="stroke-teal-700 dark:stroke-teal-300"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
            {/* Airflow indicator arrows */}
            <path
              d="M148,136 L148,116"
              fill="none"
              className="stroke-sky-600 dark:stroke-sky-400"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeDasharray="3 3"
            />
            <path
              d="M44,94 L20,94"
              fill="none"
              className="stroke-sky-600 dark:stroke-sky-400"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M25,90 L19,94 L25,98"
              fill="none"
              className="stroke-sky-600 dark:stroke-sky-400"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Vocal fold vibration indicator in throat */}
            {mouth.voiced ? (
              <g>
                <path
                  d="M158,136 Q163,131 168,136 T178,136"
                  fill="none"
                  className="stroke-amber-600 dark:stroke-amber-400"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <text
                  x="168"
                  y="153"
                  textAnchor="middle"
                  className="fill-amber-700 dark:fill-amber-300 text-[9px] font-semibold"
                >
                  কম্পন
                </text>
              </g>
            ) : (
              <text
                x="168"
                y="153"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[9px]"
              >
                কম্পন নেই
              </text>
            )}
            {/* Tiny Bengali guide labels */}
            <text x="122" y="52" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[9px]">
              তালু
            </text>
            <text x="115" y="128" textAnchor="middle" className="fill-teal-700 dark:fill-teal-300 text-[9px] font-semibold">
              জিভ
            </text>
            <text x="28" y="84" textAnchor="middle" className="fill-sky-700 dark:fill-sky-300 text-[9px]">
              বাতাস
            </text>
          </svg>
        </div>

        <dl className="sm:col-span-3 space-y-2.5 text-sm">
          <div>
            <dt className="font-semibold text-slate-700 dark:text-slate-200">জিভের অবস্থান</dt>
            <dd className="text-slate-600 dark:text-slate-300">{mouth.tongueBn}</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700 dark:text-slate-200">ঠোঁটের অবস্থান</dt>
            <dd className="text-slate-600 dark:text-slate-300">{mouth.lipsBn}</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700 dark:text-slate-200">দাঁতের অবস্থান</dt>
            <dd className="text-slate-600 dark:text-slate-300">{mouth.teethBn}</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700 dark:text-slate-200">বাতাস ও কম্পন</dt>
            <dd className="text-slate-600 dark:text-slate-300">{mouth.airflowBn}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
};
