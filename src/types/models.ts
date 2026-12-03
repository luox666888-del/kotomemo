import type { Card } from 'ts-fsrs';

export type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export type FuriganaMode = 'show' | 'hide' | 'kanaOnly';

export type SpeechRate = 0.75 | 1.0 | 1.2;

export type ThemeMode = 'light' | 'dark';

export type ReviewRating = 1 | 2 | 3 | 4;

export interface RubyPart {
  text: string;
  reading?: string;
}

export interface ExampleSentence {
  jp: string;
  kanaHint?: string;
  cn: string;
  highlight: string;
}

export interface VerbConjugations {
  masu?: string;
  te?: string;
  nai?: string;
  potential?: string;
}

export interface WordItem {
  id: string;
  kanji: string;
  kana: string;
  rubyParts: RubyPart[];
  pitchAccent: number;
  pos: string;
  meaning: string;
  jlptLevel: JLPTLevel;
  examples: ExampleSentence[];
  conjugations?: VerbConjugations;
  notes?: string;
  isStarred: boolean;
  fsrsCard: Card;
}

export interface ReviewLogItem {
  id?: number;
  wordId: string;
  rating: ReviewRating;
  reviewedAt: number;
  dateStr: string; // YYYY-MM-DD
}

export interface UserSettings {
  id: 'default';
  dailyNewLimit: number;
  furiganaMode: FuriganaMode;
  autoPlayAudio: boolean;
  speechRate: SpeechRate;
  theme: ThemeMode;
}

export type AppTab = 'study' | 'deck' | 'stats';
