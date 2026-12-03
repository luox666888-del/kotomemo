import Dexie, { type EntityTable } from 'dexie';
import { createEmptyCard } from 'ts-fsrs';
import {
  BUILT_IN_DECK_VERSION,
  N1_DECK_SEEDS,
  N2_DECK_SEEDS,
  createStarterWords,
} from '../data/starterDeck';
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

const DECK_VERSION_STORAGE_KEY = 'kotomemo-deck-version';

/**
 * 初始化本地 IndexedDB 数据库：
 * 1. 若 words 表为空，则自动写入全量 90 词内置词库（N5–N1，使用 ts-fsrs createEmptyCard() 初始化）
 * 2. 若老用户已存在旧版词库（deckVersion < 2），则无损增量追加新增的 N2/N1 扩展词条（不覆盖已有进度）
 * 3. 若 settings 表无默认配置，则写入 DEFAULT_SETTINGS
 * 使用单例 Promise + Dexie 事务保证 React StrictMode 下的幂等性。
 */
export function initializeDatabase(): Promise<DatabaseInitResult> {
  if (!initPromise) {
    initPromise = (async () => {
      let seeded = false;
      let wordCount = 0;

      const syncedVersion =
        typeof window !== 'undefined'
          ? Number(window.localStorage.getItem(DECK_VERSION_STORAGE_KEY) ?? '1')
          : 1;

      await db.transaction('rw', db.words, db.settings, async () => {
        const existingCount = await db.words.count();
        if (existingCount === 0) {
          const starterWords = createStarterWords();
          await db.words.bulkAdd(starterWords);
          seeded = true;
          wordCount = starterWords.length;
        } else if (syncedVersion < BUILT_IN_DECK_VERSION) {
          const existingKeys = new Set(
            await db.words.toCollection().primaryKeys(),
          );
          const expansionSeeds = [...N2_DECK_SEEDS, ...N1_DECK_SEEDS].filter(
            (seed) => !existingKeys.has(seed.id),
          );
          if (expansionSeeds.length > 0) {
            await db.words.bulkAdd(createStarterWords(expansionSeeds));
            seeded = true;
          }
          wordCount = existingCount + expansionSeeds.length;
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

      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          DECK_VERSION_STORAGE_KEY,
          String(BUILT_IN_DECK_VERSION),
        );
      }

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
