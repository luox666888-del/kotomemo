import Dexie, { type EntityTable } from 'dexie';
import { createEmptyCard } from 'ts-fsrs';
import { createStarterWords } from '../data/starterDeck';
import type {
  ReviewLogItem,
  UserSettings,
  WordItem,
} from '../types/models';

export * from '../types/models';

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'default',
  dailyNewLimit: 20,
  furiganaMode: 'show',
  autoPlayAudio: true,
  speechRate: 1.0,
  theme: 'light',
};

export class KotoMemoDatabase extends Dexie {
  words!: EntityTable<WordItem, 'id'>;
  reviewLogs!: EntityTable<ReviewLogItem, 'id'>;
  settings!: EntityTable<UserSettings, 'id'>;

  constructor() {
    super('KotoMemoDB');

    this.version(1).stores({
      words: 'id, kanji, kana, jlptLevel, pos, isStarred, fsrsCard.due, fsrsCard.state',
      reviewLogs: '++id, wordId, rating, reviewedAt, dateStr',
      settings: 'id',
    });
  }
}

export const db = new KotoMemoDatabase();

export interface DatabaseInitResult {
  seeded: boolean;
  wordCount: number;
  settings: UserSettings;
}

let initPromise: Promise<DatabaseInitResult> | null = null;

/**
 * 初始化本地 IndexedDB 数据库：
 * 1. 若 words 表为空，则自动写入内置 50 词高质量初始词库（使用 ts-fsrs createEmptyCard() 初始化卡片）
 * 2. 若 settings 表无默认配置，则写入 DEFAULT_SETTINGS
 * 使用单例 Promise + Dexie 事务保证 React StrictMode 下的幂等性。
 */
export function initializeDatabase(): Promise<DatabaseInitResult> {
  if (!initPromise) {
    initPromise = (async () => {
      let seeded = false;
      let wordCount = 0;

      await db.transaction('rw', db.words, db.settings, async () => {
        const existingCount = await db.words.count();
        if (existingCount === 0) {
          const starterWords = createStarterWords();
          await db.words.bulkAdd(starterWords);
          seeded = true;
          wordCount = starterWords.length;
        } else {
          wordCount = existingCount;
        }

        const existingSettings = await db.settings.get('default');
        if (!existingSettings) {
          const savedTheme =
            typeof window !== 'undefined' &&
            window.localStorage.getItem('kotomemo-theme') === 'dark'
              ? 'dark'
              : DEFAULT_SETTINGS.theme;

          await db.settings.put({
            ...DEFAULT_SETTINGS,
            theme: savedTheme,
          });
        }
      });

      const settings = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
      return { seeded, wordCount, settings };
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }

  return initPromise;
}

export async function getUserSettings(): Promise<UserSettings> {
  const existing = await db.settings.get('default');
  if (existing) {
    return existing;
  }
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function updateUserSettings(
  patch: Partial<Omit<UserSettings, 'id'>>,
): Promise<UserSettings> {
  const current = await getUserSettings();
  const next: UserSettings = {
    ...current,
    ...patch,
    id: 'default',
  };
  await db.settings.put(next);

  if (typeof window !== 'undefined' && patch.theme) {
    window.localStorage.setItem('kotomemo-theme', patch.theme);
  }

  return next;
}

/**
 * 重置全部学习进度：清空复习记录，并将所有词汇的 FSRS 卡片恢复为初始新词状态（保留词库与个人笔记）
 */
export async function resetLearningProgress(): Promise<void> {
  const now = new Date();
  await db.transaction('rw', db.words, db.reviewLogs, async () => {
    const allWords = await db.words.toArray();
    const resetWords = allWords.map((w) => ({
      ...w,
      fsrsCard: createEmptyCard(now),
    }));
    await db.words.bulkPut(resetWords);
    await db.reviewLogs.clear();
  });
}
