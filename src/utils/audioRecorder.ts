export interface RecordedAudio {
  blob: Blob;
  base64: string;
  mimeType: string;
  objectUrl: string;
  durationSec: number;
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported?.(mime)) {
      return mime;
    }
  }
  return '';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',').pop() || '' : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('অডিও ফাইল পড়তে সমস্যা হয়েছে।'));
    reader.readAsDataURL(blob);
  });
}

export interface PronunciationEvaluationResult {
  heardText: string;
  hasClearSpeech: boolean;
  accuracyPercent: number;
  targetSoundMatched: boolean;
  verdictBn: string;
  targetSoundCheckBn: string;
  feedbackBn: string;
  tipBn: string;
}

export async function evaluatePronunciationAudio(payload: {
  audioBase64: string;
  mimeType: string;
  targetWord: string;
  targetIpa: string;
  phonemeIpa: string;
  phonemeTitleBn: string;
  commonMistakeBn: string;
}): Promise<PronunciationEvaluationResult> {
  const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
  const endpoint = `${apiBase}/api/evaluate-pronunciation`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'ইন্টারনেট সংযোগ বা সার্ভারের সাথে যোগাযোগ করা যায়নি। লাইভ উচ্চারণ অনুশীলন অফলাইনেই চালু রাখতে পারেন, অথবা সংযোগ ঠিক করে আবার চেষ্টা করুন।',
    );
  }

  const data = (await response.json().catch(() => ({}))) as Partial<PronunciationEvaluationResult> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || 'উচ্চারণ যাচাই করা সম্ভব হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
  }

  return {
    heardText: data.heardText ?? '',
    hasClearSpeech: Boolean(data.hasClearSpeech),
    accuracyPercent: Math.max(0, Math.min(100, Math.round(Number(data.accuracyPercent) || 0))),
    targetSoundMatched: Boolean(data.targetSoundMatched),
    verdictBn: data.verdictBn ?? '',
    targetSoundCheckBn: data.targetSoundCheckBn ?? '',
    feedbackBn: data.feedbackBn ?? '',
    tipBn: data.tipBn ?? '',
  };
}
