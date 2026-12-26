import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/flac',
]);

function normalizeAudioMime(rawMime: string): string {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() || '';
  if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/mp3') return 'audio/mpeg';
  return base;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface PronunciationRequestBody {
  audioBase64?: unknown;
  mimeType?: unknown;
  targetWord?: unknown;
  targetIpa?: unknown;
  phonemeIpa?: unknown;
  phonemeTitleBn?: unknown;
  commonMistakeBn?: unknown;
}

const app = express();
app.use(express.json({ limit: '10mb' }));

app.post('/api/evaluate-pronunciation', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'সার্ভারে API কী কনফিগার করা নেই। অনুগ্রহ করে Settings > Secrets প্যানেলে GEMINI_API_KEY যাচাই করুন।',
      });
      return;
    }

    const body = (req.body ?? {}) as PronunciationRequestBody;
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
    const targetWord = typeof body.targetWord === 'string' ? body.targetWord.trim().slice(0, 60) : '';
    const targetIpa = typeof body.targetIpa === 'string' ? body.targetIpa.trim().slice(0, 60) : '';
    const phonemeIpa = typeof body.phonemeIpa === 'string' ? body.phonemeIpa.trim().slice(0, 30) : '';
    const phonemeTitleBn = typeof body.phonemeTitleBn === 'string' ? body.phonemeTitleBn.trim().slice(0, 120) : '';
    const commonMistakeBn = typeof body.commonMistakeBn === 'string' ? body.commonMistakeBn.trim().slice(0, 300) : '';

    if (!rawAudio || rawAudio.length < 100) {
      res.status(400).json({ error: 'রেকর্ড করা অডিও পাওয়া যায়নি বা খুব ছোট। অনুগ্রহ করে আবার বলুন।' });
      return;
    }

    if (rawAudio.length > 8_000_000) {
      res.status(413).json({ error: 'অডিও ফাইলটি অনেক বড়। অনুগ্রহ করে ৫ সেকেন্ডের মধ্যে শব্দটি বলুন।' });
      return;
    }

    if (!targetWord) {
      res.status(400).json({ error: 'লক্ষ্য ইংরেজি শব্দটি পাওয়া যায়নি।' });
      return;
    }

    const normalizedMime = normalizeAudioMime(rawMime || 'audio/webm');
    if (!ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
      res.status(400).json({ error: `অসমর্থিত অডিও ফরম্যাট: ${normalizedMime}` });
      return;
    }

    // Strip optional data URL prefix if any
    const cleanBase64 = rawAudio.includes(',') ? rawAudio.split(',').pop() || '' : rawAudio;

    const systemInstruction = [
      'You are a friendly British English phonics teacher for a Bengali beginner.',
      'Listen to the attached audio of the target word.',
      'If silent/noise/wrong word, score 0–25 and set hasClearSpeech false if no speech.',
      'If close with minor Bengali accent issue, score 50–80.',
      'If clear and accurate, score 85–100.',
      'Write verdictBn, targetSoundCheckBn, feedbackBn, tipBn in very short, simple Bengali (max 1 brief sentence each).',
    ].join(' ');

    const userPrompt = `Word: "${targetWord}" (${targetIpa || ''}), phoneme: ${phonemeIpa}. Evaluate audio quickly and return JSON.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: [
        {
          type: 'audio',
          mime_type: normalizedMime,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: userPrompt,
        },
      ],
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            heardText: {
              type: 'string',
              description: 'Word heard in English (or brief Bengali note if silent).',
            },
            hasClearSpeech: {
              type: 'boolean',
            },
            accuracyPercent: {
              type: 'integer',
              description: '0 to 100.',
            },
            targetSoundMatched: {
              type: 'boolean',
            },
            verdictBn: {
              type: 'string',
              description: '3–5 words Bengali verdict.',
            },
            targetSoundCheckBn: {
              type: 'string',
              description: '1 short Bengali sentence on the target sound.',
            },
            feedbackBn: {
              type: 'string',
              description: '1 short Bengali sentence of feedback.',
            },
            tipBn: {
              type: 'string',
              description: '1 short Bengali mouth/airflow tip.',
            },
          },
          required: [
            'heardText',
            'hasClearSpeech',
            'accuracyPercent',
            'targetSoundMatched',
            'verdictBn',
            'targetSoundCheckBn',
            'feedbackBn',
            'tipBn',
          ],
        },
      },
    });

    const rawOutput = interaction.output_text?.trim();
    if (!rawOutput) {
      res.status(502).json({ error: 'উচ্চারণ বিশ্লেষণের উত্তর পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।' });
      return;
    }

    const parsed = JSON.parse(rawOutput) as Record<string, unknown>;
    const accuracy = Math.max(0, Math.min(100, Math.round(Number(parsed.accuracyPercent) || 0)));

    res.json({
      heardText: typeof parsed.heardText === 'string' ? parsed.heardText : '',
      hasClearSpeech: Boolean(parsed.hasClearSpeech),
      accuracyPercent: accuracy,
      targetSoundMatched: Boolean(parsed.targetSoundMatched),
      verdictBn: typeof parsed.verdictBn === 'string' ? parsed.verdictBn : '',
      targetSoundCheckBn: typeof parsed.targetSoundCheckBn === 'string' ? parsed.targetSoundCheckBn : '',
      feedbackBn: typeof parsed.feedbackBn === 'string' ? parsed.feedbackBn : '',
      tipBn: typeof parsed.tipBn === 'string' ? parsed.tipBn : '',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
        ? 429
        : message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')
          ? 403
          : 500;

    if (status === 429) {
      res.status(429).json({
        error: 'এই মুহূর্তে অনেক বেশি অনুরোধ গেছে (কোটা সীমা পূর্ণ)। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
      return;
    }
    if (status === 403) {
      res.status(403).json({
        error: 'API কী যাচাই করতে সমস্যা হয়েছে। অনুগ্রহ করে Settings > Secrets প্যানেলে GEMINI_API_KEY দেখুন।',
      });
      return;
    }

    console.error('Pronunciation evaluation error:', err);
    res.status(500).json({
      error: 'উচ্চারণ যাচাই করার সময় সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
