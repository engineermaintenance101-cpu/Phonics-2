import { DayPlan, ExampleWord, PhonemeLesson, TestQuestion } from '../types/phonics';
import { PHONEMES_PART_1 } from './phonemesPart1';
import { PHONEMES_PART_2 } from './phonemesPart2';
import { PHONEMES_PART_3 } from './phonemesPart3';
import { EXTRA_PRACTICE_WORDS_PART_1 } from './extraPracticeWords1';
import { EXTRA_PRACTICE_WORDS_PART_2 } from './extraPracticeWords2';

const EXTRA_PRACTICE_WORDS: Record<number, ExampleWord[]> = {
  ...EXTRA_PRACTICE_WORDS_PART_1,
  ...EXTRA_PRACTICE_WORDS_PART_2,
};

function mergeExamples(base: ExampleWord[], extra: ExampleWord[] = []): ExampleWord[] {
  const seen = new Set<string>();
  const merged: ExampleWord[] = [];
  for (const item of [...base, ...extra]) {
    const key = item.word.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

export const ALL_PHONEMES: PhonemeLesson[] = [
  ...PHONEMES_PART_1,
  ...PHONEMES_PART_2,
  ...PHONEMES_PART_3,
].map((lesson) => ({
  ...lesson,
  examples: mergeExamples(lesson.examples, EXTRA_PRACTICE_WORDS[lesson.id]),
}));

export const DAYS: DayPlan[] = [
  {
    day: 1,
    titleBn: 'প্রথম ধাপ: সহজ ৫টি ধ্বনি',
    subtitleBn: '/s/, /æ/, /t/, /ɪ/, /p/',
    soundIds: [1, 2, 3, 4, 5],
    goalBn: 'অক্ষরের নাম ও ধ্বনির পার্থক্য বুঝুন এবং প্রথম শব্দগুলো জোড়া দেওয়া শিখুন।',
  },
  {
    day: 2,
    titleBn: 'দৈনন্দিন মূল ধ্বনি',
    subtitleBn: '/n/, /m/, /d/, /g/, /ɒ/',
    soundIds: [6, 7, 8, 9, 10],
    goalBn: 'নাসিক্য ধ্বনি (n, m) ও ব্রিটিশ ছোট গোল /ɒ/ দিয়ে সহজ শব্দ তৈরি করুন।',
  },
  {
    day: 3,
    titleBn: 'একাধিক বানান ও নরম r',
    subtitleBn: '/k/, /e/, /ʌ/, /r/, /h/',
    soundIds: [11, 12, 13, 14, 15],
    goalBn: 'c/k/ck একই ধ্বনি এবং cup/sun-এর ছোট "আ" (/ʌ/) ধ্বনি আয়ত্ত করুন।',
  },
  {
    day: 4,
    titleBn: 'ঠোঁট ও দাঁতের বিশেষ ধ্বনি',
    subtitleBn: '/b/, /f/, /l/, /v/, /ʊ/',
    soundIds: [16, 17, 18, 19, 20],
    goalBn: 'বাঙালিদের জন্য গুরুত্বপূর্ণ /f/ ও /v/ এবং ছোট /ʊ/ (book) পরিষ্কার করুন।',
  },
  {
    day: 5,
    titleBn: 'কম্পন ও যুক্ত ব্যঞ্জনধ্বনি',
    subtitleBn: '/z/, /w/, /j/, /ŋ/, /ʃ/',
    soundIds: [21, 22, 23, 24, 25],
    goalBn: 'মৌমাছির /z/, গোল ঠোঁটের /w/, ইয় /j/ (yes), ঙ /ŋ/ ও শ /ʃ/ শিখুন।',
  },
  {
    day: 6,
    titleBn: 'চ্যালেঞ্জিং ব্যঞ্জনধ্বনি',
    subtitleBn: '/ʒ/, /tʃ/, /dʒ/, /θ/, /ð/',
    soundIds: [26, 27, 28, 29, 30],
    goalBn: 'ভিশনের /ʒ/, চ /tʃ/, জ /dʒ/ এবং দুই ধরনের "th" (/θ/ ও /ð/) আয়ত্ত করুন।',
  },
  {
    day: 7,
    titleBn: 'দীর্ঘ স্বরধ্বনি (Long Vowels)',
    subtitleBn: '/iː/, /uː/, /ɑː/, /ɔː/, /ɜː/',
    soundIds: [31, 32, 33, 34, 35],
    goalBn: 'লম্বা চিহ্ন (ː) বুঝুন এবং ব্রিটিশ নীরব "r" (car, bird) অনুশীলন করুন।',
  },
  {
    day: 8,
    titleBn: 'শোয়া ও প্রথম ডিপথং',
    subtitleBn: '/ə/, /eɪ/, /aɪ/, /ɔɪ/, /əʊ/',
    soundIds: [36, 37, 38, 39, 40],
    goalBn: 'সবচেয়ে সাধারণ ধ্বনি Schwa (/ə/) এবং ৪টি মূল ডিপথং গ্লাইড শিখুন।',
  },
  {
    day: 9,
    titleBn: 'শেষ ৪টি ডিপথং — ৪৪ সম্পূর্ণ!',
    subtitleBn: '/aʊ/, /ɪə/, /eə/, /ʊə/',
    soundIds: [41, 42, 43, 44],
    goalBn: 'বাকি ৪টি যুক্ত স্বরধ্বনি শিখে পুরো ৪৪টি ব্রিটিশ ধ্বনি সম্পন্ন করুন।',
  },
  {
    day: 10,
    titleBn: 'সম্পূর্ণ রিভিশন ও চূড়ান্ত পরীক্ষা',
    subtitleBn: 'সব ৪৪টি ধ্বনি · ৬টি দক্ষতা',
    soundIds: ALL_PHONEMES.map((p) => p.id),
    goalBn: 'সব ৪৪টি ধ্বনি ঝালিয়ে নিন এবং দক্ষতাভিত্তিক চূড়ান্ত মূল্যায়ন দিন।',
    isRevisionDay: true,
  },
];

export function getPhonemeById(id: number): PhonemeLesson | undefined {
  return ALL_PHONEMES.find((p) => p.id === id);
}

export function getPhonemesForDay(day: number): PhonemeLesson[] {
  const plan = DAYS.find((d) => d.day === day);
  if (!plan) return [];
  return plan.soundIds
    .map((id) => getPhonemeById(id))
    .filter((p): p is PhonemeLesson => Boolean(p));
}

/** Deterministic helper to shuffle options while keeping track of the correct index */
function rotateOptions(
  correct: string,
  distractors: string[],
  seed: number,
): { options: string[]; correctIndex: number } {
  const unique = Array.from(new Set([correct, ...distractors.filter((d) => d !== correct)])).slice(0, 4);
  const rotated = unique.map((_, idx) => unique[(idx + seed) % unique.length]);
  return {
    options: rotated,
    correctIndex: rotated.indexOf(correct),
  };
}

function getDistractorPhonemes(target: PhonemeLesson, count: number, seed: number): PhonemeLesson[] {
  // Prefer same day or same category to make realistic pedagogical choices
  const sameDay = ALL_PHONEMES.filter((p) => p.id !== target.id && p.day === target.day);
  const sameCat = ALL_PHONEMES.filter(
    (p) => p.id !== target.id && p.day !== target.day && p.category === target.category,
  );
  const others = ALL_PHONEMES.filter(
    (p) => p.id !== target.id && p.day !== target.day && p.category !== target.category,
  );
  const pool = [...sameDay, ...sameCat, ...others];
  const picked: PhonemeLesson[] = [];
  for (let i = 0; i < pool.length && picked.length < count; i++) {
    const candidate = pool[(i + seed) % pool.length];
    if (!picked.some((p) => p.id === candidate.id)) {
      picked.push(candidate);
    }
  }
  return picked;
}

/**
 * Generates an exact 15-question Daily Test for Days 1–9.
 * Mixes: MCQ (4), Listen & Identify (4), Word Blending (4), Sound Segmentation (3).
 */
export function buildDailyTestQuestions(day: number): TestQuestion[] {
  const sounds = getPhonemesForDay(day);
  if (sounds.length === 0) return [];

  const questions: TestQuestion[] = [];
  const totalCount = 15;

  for (let i = 0; i < totalCount; i++) {
    const sound = sounds[i % sounds.length];
    const distractors = getDistractorPhonemes(sound, 3, i + day * 3);
    const seed = day * 7 + i * 3;

    if (i < 4) {
      // Type 1: MCQ from lesson miniQuiz or spelling/articulation
      const quizItem = sound.miniQuiz[i % sound.miniQuiz.length];
      if (quizItem && i % 2 === 0) {
        questions.push({
          id: `d${day}-mcq-${i}`,
          type: 'mcq',
          skill: 'recognition',
          phonemeId: sound.id,
          promptBn: `[ধ্বনি ${sound.id}: ${sound.ipa}] ${quizItem.questionBn}`,
          options: quizItem.options,
          correctIndex: quizItem.correctIndex,
          explanationBn: quizItem.explanationBn,
        });
      } else {
        const example = sound.examples[i % sound.examples.length];
        const { options, correctIndex } = rotateOptions(
          `${sound.ipa} (${sound.titleBn})`,
          distractors.map((d) => `${d.ipa} (${d.titleBn})`),
          seed,
        );
        questions.push({
          id: `d${day}-mcq-${i}`,
          type: 'mcq',
          skill: 'recognition',
          phonemeId: sound.id,
          promptBn: `"${example.word}" (${example.meaningBn}) শব্দের "${example.highlight}" অংশে কোন ধ্বনি আছে?`,
          options,
          correctIndex,
          explanationBn: `${example.word} (${example.ipa}) — ${example.positionNoteBn} সঠিক ধ্বনি: ${sound.ipa}।`,
        });
      }
    } else if (i < 8) {
      // Type 2: Listen & Identify
      const example = sound.examples[(i - 4) % sound.examples.length];
      const { options, correctIndex } = rotateOptions(
        `${sound.ipa} — ${sound.titleBn}`,
        distractors.map((d) => `${d.ipa} — ${d.titleBn}`),
        seed,
      );
      questions.push({
        id: `d${day}-listen-${i}`,
        type: 'listen',
        skill: 'listening',
        phonemeId: sound.id,
        promptBn: `অডিওটি মন দিয়ে শুনুন। নিচের কোন ধ্বনিটি এই শব্দের "${example.position}"-এ শোনা যাচ্ছে?`,
        audioWord: example.word,
        options,
        correctIndex,
        explanationBn: `শব্দটি ছিল "${example.word}" (${example.ipa}, অর্থ: ${example.meaningBn})। এতে ${sound.ipa} ধ্বনিটি রয়েছে (${example.positionNoteBn})।`,
      });
    } else if (i < 12) {
      // Type 3: Word Blending
      const blendItem = sound.blending[(i - 8) % sound.blending.length] || sound.blending[0];
      const otherWords = distractors.map((d) => d.examples[0]?.word || d.speechCue);
      const { options, correctIndex } = rotateOptions(blendItem.word, otherWords, seed);
      questions.push({
        id: `d${day}-blend-${i}`,
        type: 'blend',
        skill: 'blending',
        phonemeId: sound.id,
        promptBn: `নিচের ধ্বনিগুলো একসাথে জোড়া দিলে কোন ইংরেজি শব্দ তৈরি হবে?`,
        phonemeTiles: blendItem.phonemes,
        audioWord: blendItem.word,
        options,
        correctIndex,
        explanationBn: `${blendItem.phonemes.join(' + ')} = "${blendItem.word}" (অর্থ: ${blendItem.meaningBn})। ${blendItem.tipBn}`,
      });
    } else {
      // Type 4: Sound Segmentation
      const segItem = sound.segmenting[(i - 12) % sound.segmenting.length] || sound.segmenting[0];
      const correctSeqText = segItem.phonemes.join(' · ');
      const wrongSeq1 = [...segItem.phonemes].reverse().join(' · ');
      const wrongSeq2 = [
        distractors[0]?.ipa || '/k/',
        ...segItem.phonemes.slice(1),
      ].join(' · ');
      const wrongSeq3 = [
        ...segItem.phonemes.slice(0, -1),
        distractors[1]?.ipa || '/t/',
      ].join(' · ');

      const uniqueWrong = [wrongSeq1, wrongSeq2, wrongSeq3].filter((w) => w !== correctSeqText);
      while (uniqueWrong.length < 3) {
        uniqueWrong.push(`${distractors[uniqueWrong.length]?.ipa || '/s/'} · ${sound.ipa}`);
      }

      const { options, correctIndex } = rotateOptions(correctSeqText, uniqueWrong, seed);
      questions.push({
        id: `d${day}-seg-${i}`,
        type: 'segment',
        skill: 'segmenting',
        phonemeId: sound.id,
        promptBn: `"${segItem.word}" (${segItem.meaningBn}) শব্দটিকে সঠিক ধ্বনিতে (phonemes) ভাঙুন:`,
        wordToSegment: segItem.word,
        audioWord: segItem.word,
        options,
        correctSequence: segItem.phonemes,
        correctIndex,
        explanationBn: `"${segItem.word}" শব্দে মোট ${segItem.phonemes.length}টি ধ্বনি: ${correctSeqText}। ${segItem.tipBn}`,
      });
    }
  }

  return questions;
}

/**
 * Generates the comprehensive Day 10 Final Exam covering all 44 phonemes
 * across 5 scored quiz categories (22 questions — sampling all days & categories evenly)
 * plus a separate Pronunciation Practice checklist inside Day10ExamView.
 */
export function buildDay10FinalExam(): TestQuestion[] {
  const questions: TestQuestion[] = [];

  // Select diverse representative sounds spanning ALL 9 days and all 4 categories (25 questions total)
  const recognitionIds = [1, 11, 17, 23, 29, 36]; // s, k, f, j, θ, ə
  const listeningIds = [4, 10, 19, 21, 31, 40]; // ɪ, ɒ, v, z, iː, əʊ
  const readingIds = [2, 13, 25, 30, 35, 43]; // æ, ʌ, ʃ, ð, ɜː, eə
  const blendingIds = [5, 14, 24, 27, 33, 38]; // p, r, ŋ, tʃ, ɑː, aɪ
  const segmentingIds = [8, 20, 28, 34, 41, 44]; // d, ʊ, dʒ, ɔː, aʊ, ʊə

  recognitionIds.forEach((id, idx) => {
    const sound = getPhonemeById(id)!;
    const distractors = getDistractorPhonemes(sound, 3, idx + 2);
    const quiz = sound.miniQuiz[0];
    if (idx % 2 === 0 && quiz) {
      questions.push({
        id: `final-rec-${id}`,
        type: 'mcq',
        skill: 'recognition',
        phonemeId: id,
        promptBn: `ধ্বনি ${sound.id} (${sound.ipa}): ${quiz.questionBn}`,
        options: quiz.options,
        correctIndex: quiz.correctIndex,
        explanationBn: quiz.explanationBn,
      });
    } else {
      const ex = sound.examples[0];
      const { options, correctIndex } = rotateOptions(
        `${sound.ipa} (${sound.titleBn})`,
        distractors.map((d) => `${d.ipa} (${d.titleBn})`),
        idx + 5,
      );
      questions.push({
        id: `final-rec-${id}`,
        type: 'mcq',
        skill: 'recognition',
        phonemeId: id,
        promptBn: `"${ex.word}" (${ex.meaningBn}) শব্দের "${ex.highlight}" অংশে কোন ধ্বনি আছে?`,
        options,
        correctIndex,
        explanationBn: `${ex.word} (${ex.ipa}) — সঠিক ধ্বনি ${sound.ipa}। ${ex.positionNoteBn}`,
      });
    }
  });

  listeningIds.forEach((id, idx) => {
    const sound = getPhonemeById(id)!;
    const ex = sound.examples[idx % sound.examples.length];
    const distractors = getDistractorPhonemes(sound, 3, idx + 11);
    const { options, correctIndex } = rotateOptions(
      `${sound.ipa} — ${sound.titleBn}`,
      distractors.map((d) => `${d.ipa} — ${d.titleBn}`),
      idx + 1,
    );
    questions.push({
      id: `final-lis-${id}`,
      type: 'listen',
      skill: 'listening',
      phonemeId: id,
      promptBn: `শব্দটি শুনুন এবং কোন মূল ধ্বনিটি "${ex.position}"-এ আছে তা নির্বাচন করুন:`,
      audioWord: ex.word,
      options,
      correctIndex,
      explanationBn: `শব্দটি ছিল "${ex.word}" (${ex.ipa}, ${ex.meaningBn})। লক্ষ্য ধ্বনি: ${sound.ipa}।`,
    });
  });

  readingIds.forEach((id, idx) => {
    const sound = getPhonemeById(id)!;
    const ex = sound.examples[1] || sound.examples[0];
    const distractors = getDistractorPhonemes(sound, 3, idx + 17);
    const { options, correctIndex } = rotateOptions(
      ex.ipa,
      distractors.map((d) => d.examples[0].ipa),
      idx + 3,
    );
    questions.push({
      id: `final-read-${id}`,
      type: 'reading',
      skill: 'reading',
      phonemeId: id,
      promptBn: `"${ex.word}" (${ex.meaningBn}) শব্দটির সঠিক ব্রিটিশ IPA উচ্চারণ কোনটি?`,
      audioWord: ex.word,
      options,
      correctIndex,
      explanationBn: `"${ex.word}" শব্দের ব্রিটিশ উচ্চারণ ${ex.ipa}। ${ex.positionNoteBn}`,
    });
  });

  blendingIds.forEach((id, idx) => {
    const sound = getPhonemeById(id)!;
    const blend = sound.blending[0];
    const distractors = getDistractorPhonemes(sound, 3, idx + 23);
    const { options, correctIndex } = rotateOptions(
      blend.word,
      distractors.map((d) => d.examples[0].word),
      idx + 2,
    );
    questions.push({
      id: `final-blend-${id}`,
      type: 'blend',
      skill: 'blending',
      phonemeId: id,
      promptBn: `ধ্বনিগুলো জোড়া দিয়ে সঠিক শব্দটি বেছে নিন:`,
      phonemeTiles: blend.phonemes,
      audioWord: blend.word,
      options,
      correctIndex,
      explanationBn: `${blend.phonemes.join(' + ')} = "${blend.word}" (${blend.meaningBn})।`,
    });
  });

  segmentingIds.forEach((id, idx) => {
    const sound = getPhonemeById(id)!;
    const seg = sound.segmenting[0];
    const distractors = getDistractorPhonemes(sound, 3, idx + 29);
    const correctSeqText = seg.phonemes.join(' · ');
    const wrong1 = [...seg.phonemes].reverse().join(' · ');
    const wrong2 = [distractors[0].ipa, ...seg.phonemes.slice(1)].join(' · ');
    const wrong3 = [...seg.phonemes.slice(0, -1), distractors[1].ipa].join(' · ');
    const uniqueWrong = [wrong1, wrong2, wrong3].filter((w) => w !== correctSeqText);
    while (uniqueWrong.length < 3) {
      uniqueWrong.push(`${distractors[uniqueWrong.length % 3].ipa} · ${sound.ipa}`);
    }
    const { options, correctIndex } = rotateOptions(correctSeqText, uniqueWrong, idx + 4);
    questions.push({
      id: `final-seg-${id}`,
      type: 'segment',
      skill: 'segmenting',
      phonemeId: id,
      promptBn: `"${seg.word}" (${seg.meaningBn}) শব্দটির সঠিক ধ্বনি বিভাজন কোনটি?`,
      wordToSegment: seg.word,
      audioWord: seg.word,
      options,
      correctSequence: seg.phonemes,
      correctIndex,
      explanationBn: `"${seg.word}" = ${correctSeqText}। ${seg.tipBn}`,
    });
  });

  return questions;
}
