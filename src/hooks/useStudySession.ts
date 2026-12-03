import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Card,
  type Grade,
  Rating,
  State,
  fsrs,
  generatorParameters,
} from 'ts-fsrs';
import { db } from '../db/database';
import type { JLPTLevel, ReviewRating, WordItem } from '../types/models';
import {
  calculateStreakDays,
  formatFsrsInterval,
  toLocalDateStr,
} from '../utils/date';

export type StudyMode = 'flashcard' | 'listening' | 'spelling';

export interface StudyFilter {
  jlptLevel?: JLPTLevel | 'ALL';
  starredOnly?: boolean;
}

export interface SessionStats {
  totalCards: number;
  completedCards: number;
  reviewActions: number;
  correctActions: number;
}

export interface IntervalPreviewMap {
  1: string;
  2: string;
  3: string;
  4: string;
}

interface UndoEntry {
  wordId: string;
  previousCard: Card;
  logId: number | undefined;
  previousQueue: WordItem[];
  previousStats: SessionStats;
}

const fsrsEngine = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
  }),
);

function normalizeCard(card: Card): Card {
  return {
    ...card,
    due: card.due instanceof Date ? card.due : new Date(card.due),
    last_review: card.last_review
      ? card.last_review instanceof Date
        ? card.last_review
        : new Date(card.last_review)
      : undefined,
  };
}

function matchesFilter(word: WordItem, filter: StudyFilter): boolean {
  if (filter.jlptLevel && filter.jlptLevel !== 'ALL') {
    if (word.jlptLevel !== filter.jlptLevel) return false;
  }
  if (filter.starredOnly && !word.isStarred) {
    return false;
  }
  return true;
}

export interface UseStudySessionOptions {
  dailyNewLimit: number;
  filter?: StudyFilter;
}

export interface UseStudySessionReturn {
  isLoading: boolean;
  queue: WordItem[];
  currentWord: WordItem | null;
  isComplete: boolean;
  stats: SessionStats;
  streakDays: number;
  todayTotalReviews: number;
  remainingNewAvailable: number;
  canUndo: boolean;
  intervalPreviews: IntervalPreviewMap | null;
  rateCurrentWord: (rating: ReviewRating) => Promise<void>;
  undoLastRating: () => Promise<boolean>;
  toggleStarCurrent: () => Promise<void>;
  updateNoteCurrent: (notes: string) => Promise<void>;
  addExtraNewWords: (count?: number) => Promise<number>;
  reloadQueue: () => Promise<void>;
}

/**
 * FSRS 学习队列管理与评分调度引擎：
 * - 自动合并「已到期复习词」与「受每日新词上限控制的新词」
 * - 实时预计算四档评分下次复习间隔文案
 * - 选择 Again（重来）时更新 FSRS 并重新插入队列靠后位置（3~5 张后）
 * - 自动记录 reviewLogs 并支持多步 Undo 撤销
 */
export function useStudySession({
  dailyNewLimit,
  filter = {},
}: UseStudySessionOptions): UseStudySessionReturn {
  const [isLoading, setIsLoading] = useState(true);
  const [queue, setQueue] = useState<WordItem[]>([]);
  const [stats, setStats] = useState<SessionStats>({
    totalCards: 0,
    completedCards: 0,
    reviewActions: 0,
    correctActions: 0,
  });
  const [streakDays, setStreakDays] = useState(0);
  const [todayTotalReviews, setTodayTotalReviews] = useState(0);
  const [remainingNewAvailable, setRemainingNewAvailable] = useState(0);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [previewTick, setPreviewTick] = useState(() => Date.now());

  const isMutatingRef = useRef(false);

  const filterKey = `${filter.jlptLevel ?? 'ALL'}:${Boolean(filter.starredOnly)}`;

  const refreshGlobalMetrics = useCallback(async () => {
    const allLogs = await db.reviewLogs.toArray();
    const todayStr = toLocalDateStr(new Date());
    const dateSet = new Set<string>();
    let todayCount = 0;

    for (const log of allLogs) {
      dateSet.add(log.dateStr);
      if (log.dateStr === todayStr) {
        todayCount += 1;
      }
    }

    setStreakDays(calculateStreakDays(dateSet));
    setTodayTotalReviews(todayCount);
  }, []);

  const reloadQueue = useCallback(async () => {
    setIsLoading(true);
    try {
      const now = new Date();
      const todayStr = toLocalDateStr(now);

      const [allWords, allLogs] = await Promise.all([
        db.words.toArray(),
        db.reviewLogs.toArray(),
      ]);

      // 统计每个词最早一次复习的日期，用于准确计算今日已引入的新词数量
      const firstReviewDateByWord = new Map<string, string>();
      const allDates = new Set<string>();
      let todayCount = 0;

      for (const log of allLogs) {
        allDates.add(log.dateStr);
        if (log.dateStr === todayStr) {
          todayCount += 1;
        }
        const prev = firstReviewDateByWord.get(log.wordId);
        if (!prev || log.dateStr < prev) {
          firstReviewDateByWord.set(log.wordId, log.dateStr);
        }
      }

      let newIntroducedToday = 0;
      firstReviewDateByWord.forEach((firstDate) => {
        if (firstDate === todayStr) {
          newIntroducedToday += 1;
        }
      });

      const filteredWords = allWords
        .filter((w) => matchesFilter(w, filter))
        .map((w) => ({ ...w, fsrsCard: normalizeCard(w.fsrsCard) }));

      const dueReviews: WordItem[] = [];
      const newWords: WordItem[] = [];

      for (const word of filteredWords) {
        if (word.fsrsCard.state === State.New) {
          newWords.push(word);
        } else if (word.fsrsCard.due.getTime() <= now.getTime()) {
          dueReviews.push(word);
        }
      }

      // 已到期复习词按到期时间从早到晚排序
      dueReviews.sort(
        (a, b) => a.fsrsCard.due.getTime() - b.fsrsCard.due.getTime(),
      );

      const allowedNewCount = Math.max(0, dailyNewLimit - newIntroducedToday);
      const selectedNew = newWords.slice(0, allowedNewCount);
      const initialQueue = [...dueReviews, ...selectedNew];

      setQueue(initialQueue);
      setRemainingNewAvailable(Math.max(0, newWords.length - selectedNew.length));
      setStats({
        totalCards: initialQueue.length,
        completedCards: 0,
        reviewActions: 0,
        correctActions: 0,
      });
      setUndoStack([]);
      setStreakDays(calculateStreakDays(allDates));
      setTodayTotalReviews(todayCount);
      setPreviewTick(Date.now());
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyNewLimit, filterKey]);

  useEffect(() => {
    void reloadQueue();
  }, [reloadQueue]);

  const currentWord = queue.length > 0 ? queue[0] : null;
  const isComplete = !isLoading && queue.length === 0;

  // 为当前卡片预计算 4 档 FSRS 下次复习时间文案
  const intervalPreviews = useMemo<IntervalPreviewMap | null>(() => {
    if (!currentWord) return null;
    const now = new Date(previewTick);
    const scheduling = fsrsEngine.repeat(normalizeCard(currentWord.fsrsCard), now);

    return {
      1: formatFsrsInterval(now, scheduling[Rating.Again].card.due),
      2: formatFsrsInterval(now, scheduling[Rating.Hard].card.due),
      3: formatFsrsInterval(now, scheduling[Rating.Good].card.due),
      4: formatFsrsInterval(now, scheduling[Rating.Easy].card.due),
    };
  }, [currentWord, previewTick]);

  const rateCurrentWord = useCallback(
    async (rating: ReviewRating) => {
      if (!currentWord || isMutatingRef.current) return;
      isMutatingRef.current = true;

      try {
        const now = new Date();
        const previousCard = normalizeCard(currentWord.fsrsCard);
        const scheduling = fsrsEngine.repeat(previousCard, now);
        const grade = rating as Grade;
        const nextCard = scheduling[grade].card;

        const updatedWord: WordItem = {
          ...currentWord,
          fsrsCard: nextCard,
        };

        let insertedLogId: number | undefined;
        await db.transaction('rw', db.words, db.reviewLogs, async () => {
          await db.words.update(currentWord.id, { fsrsCard: nextCard });
          insertedLogId = await db.reviewLogs.add({
            wordId: currentWord.id,
            rating,
            reviewedAt: now.getTime(),
            dateStr: toLocalDateStr(now),
          });
        });

        const previousQueue = queue;
        const previousStats = stats;

        const restQueue = queue.slice(1);
        let nextQueue: WordItem[];

        if (rating === Rating.Again) {
          // 重来：将卡片重新插入靠后 3~5 张位置（此处取 4，队列较短时插到末尾）
          const insertIndex = Math.min(restQueue.length, 4);
          nextQueue = [
            ...restQueue.slice(0, insertIndex),
            updatedWord,
            ...restQueue.slice(insertIndex),
          ];
        } else {
          nextQueue = restQueue;
        }

        const nextStats: SessionStats = {
          totalCards: previousStats.totalCards,
          completedCards:
            rating === Rating.Again
              ? previousStats.completedCards
              : Math.min(
                  previousStats.totalCards,
                  previousStats.completedCards + 1,
                ),
          reviewActions: previousStats.reviewActions + 1,
          correctActions:
            previousStats.correctActions + (rating >= Rating.Hard ? 1 : 0),
        };

        setUndoStack((prev) => [
          ...prev.slice(-19),
          {
            wordId: currentWord.id,
            previousCard,
            logId: insertedLogId,
            previousQueue,
            previousStats,
          },
        ]);
        setQueue(nextQueue);
        setStats(nextStats);
        setPreviewTick(Date.now());
        await refreshGlobalMetrics();
      } finally {
        isMutatingRef.current = false;
      }
    },
    [currentWord, queue, stats, refreshGlobalMetrics],
  );

  const undoLastRating = useCallback(async (): Promise<boolean> => {
    if (undoStack.length === 0 || isMutatingRef.current) return false;
    isMutatingRef.current = true;

    try {
      const last = undoStack[undoStack.length - 1];

      await db.transaction('rw', db.words, db.reviewLogs, async () => {
        await db.words.update(last.wordId, { fsrsCard: last.previousCard });
        if (last.logId !== undefined) {
          await db.reviewLogs.delete(last.logId);
        }
      });

      setUndoStack((prev) => prev.slice(0, -1));
      setQueue(last.previousQueue);
      setStats(last.previousStats);
      setPreviewTick(Date.now());
      await refreshGlobalMetrics();
      return true;
    } finally {
      isMutatingRef.current = false;
    }
  }, [undoStack, refreshGlobalMetrics]);

  const toggleStarCurrent = useCallback(async () => {
    if (!currentWord) return;
    const nextStarred = !currentWord.isStarred;
    await db.words.update(currentWord.id, { isStarred: nextStarred });

    setQueue((prev) =>
      prev.map((w) =>
        w.id === currentWord.id ? { ...w, isStarred: nextStarred } : w,
      ),
    );
  }, [currentWord]);

  const updateNoteCurrent = useCallback(
    async (notes: string) => {
      if (!currentWord) return;
      const trimmed = notes.trim();
      const nextNotes = trimmed.length > 0 ? notes : '';
      await db.words.update(currentWord.id, { notes: nextNotes });

      setQueue((prev) =>
        prev.map((w) =>
          w.id === currentWord.id ? { ...w, notes: nextNotes } : w,
        ),
      );
    },
    [currentWord],
  );

  const addExtraNewWords = useCallback(
    async (count = 10): Promise<number> => {
      const existingIds = new Set(queue.map((w) => w.id));
      const allWords = await db.words.toArray();
      const candidates = allWords
        .filter(
          (w) =>
            matchesFilter(w, filter) &&
            !existingIds.has(w.id) &&
            w.fsrsCard.state === State.New,
        )
        .map((w) => ({ ...w, fsrsCard: normalizeCard(w.fsrsCard) }));

      const batch = candidates.slice(0, count);
      if (batch.length === 0) {
        setRemainingNewAvailable(0);
        return 0;
      }

      setQueue((prev) => [...prev, ...batch]);
      setRemainingNewAvailable(Math.max(0, candidates.length - batch.length));
      setStats((prev) => ({
        ...prev,
        totalCards: prev.totalCards + batch.length,
      }));
      setPreviewTick(Date.now());
      return batch.length;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queue, filterKey],
  );

  return {
    isLoading,
    queue,
    currentWord,
    isComplete,
    stats,
    streakDays,
    todayTotalReviews,
    remainingNewAvailable,
    canUndo: undoStack.length > 0,
    intervalPreviews,
    rateCurrentWord,
    undoLastRating,
    toggleStarCurrent,
    updateNoteCurrent,
    addExtraNewWords,
    reloadQueue,
  };
}
