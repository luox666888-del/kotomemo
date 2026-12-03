import { State, type Card } from 'ts-fsrs';
import type { JLPTLevel, ReviewLogItem, WordItem } from '../types/models';
import { toLocalDateStr } from './date';

export type MasteryBucket = 'new' | 'learning' | 'reviewing' | 'mastered';

export const JLPT_LEVELS: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

const WEEKDAY_JP = ['日', '月', '火', '水', '木', '金', '土'];
const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function getCardDueDate(card: Card): Date {
  return card.due instanceof Date ? card.due : new Date(card.due);
}

/**
 * 将 FSRS 卡片划分为 4 档掌握状态：
 * - new：尚未学习
 * - learning：初次学习中或重学中
 * - reviewing：已进入间隔复习，记忆稳定度 < 21 天
 * - mastered：已掌握（稳定度 >= 21 天或复习间隔 >= 21 天）
 */
export function getWordMasteryBucket(word: WordItem): MasteryBucket {
  const { state, stability, scheduled_days } = word.fsrsCard;
  if (state === State.New) return 'new';
  if (state === State.Learning || state === State.Relearning) return 'learning';
  if (stability >= 21 || scheduled_days >= 21) return 'mastered';
  return 'reviewing';
}

/**
 * 计算单个词汇的可视化掌握百分比（0 ~ 100）
 */
export function getWordMasteryPercent(word: WordItem): number {
  const bucket = getWordMasteryBucket(word);
  if (bucket === 'new') return 0;
  if (bucket === 'learning') return 25;
  const stability = Math.max(0, word.fsrsCard.stability || 0);
  if (bucket === 'mastered') {
    return Math.min(100, Math.round(85 + Math.min(15, (stability - 21) / 3)));
  }
  return Math.min(82, Math.round(36 + (Math.min(stability, 21) / 21) * 46));
}

/**
 * 格式化词汇的下次复习相对时间文案
 */
export function formatNextDueLabel(word: WordItem, now: Date = new Date()): string {
  if (word.fsrsCard.state === State.New) return '未开始';
  const due = getCardDueDate(word.fsrsCard);
  const diffMs = due.getTime() - now.getTime();
  if (diffMs <= 0) return '待复习';

  const diffMinutes = Math.round(diffMs / 60_000);
  if (diffMinutes < 60) return `${Math.max(1, diffMinutes)}分钟后`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}小时后`;
  const diffDays = Math.max(1, Math.round(diffMs / 86_400_000));
  if (diffDays < 30) return `${diffDays}天后`;
  return `${Math.round(diffDays / 30)}个月后`;
}

/**
 * 根据当前本地小时返回温柔的日语时段问候
 */
export function getJapaneseGreeting(date: Date = new Date()): {
  jp: string;
  reading: string;
  cn: string;
} {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) {
    return {
      jp: 'おはようございます',
      reading: '早安',
      cn: '晨光正好，从几个轻巧的词开始今天吧。',
    };
  }
  if (hour >= 11 && hour < 18) {
    return {
      jp: 'こんにちは',
      reading: '午安',
      cn: '抽几分钟专注记忆，让生词慢慢沉淀下来。',
    };
  }
  return {
    jp: 'こんばんは',
    reading: '晚安',
    cn: '夜色静谧，睡前复习是巩固长期记忆的黄金时刻。',
  };
}

/**
 * 计算近 7 日记忆保持率（rating >= 2 占比）
 */
export function calculateRecentRetention(
  reviewLogs: ReviewLogItem[],
  days = 7,
): { rate: number | null; total: number } {
  const cutoff = Date.now() - days * 86_400_000;
  let total = 0;
  let recalled = 0;

  for (const log of reviewLogs) {
    if (log.reviewedAt >= cutoff) {
      total += 1;
      if (log.rating >= 2) {
        recalled += 1;
      }
    }
  }

  return {
    rate: total > 0 ? Math.round((recalled / total) * 100) : null,
    total,
  };
}

export interface HeatmapCell {
  dateStr: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  label: string;
  isFuture: boolean;
  monthLabel?: string;
}

/**
 * 生成过去 weeks 周（默认 24 周）的 GitHub 风格学习热力图矩阵（按列周、行周日~周六排列）
 */
export function buildHeatmapData(
  reviewLogs: ReviewLogItem[],
  weeks = 24,
): { cells: HeatmapCell[]; totalReviews: number; activeDays: number } {
  const countByDate = new Map<string, number>();
  for (const log of reviewLogs) {
    countByDate.set(log.dateStr, (countByDate.get(log.dateStr) ?? 0) + 1);
  }

  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const todayStr = toLocalDateStr(today);

  // 对齐到当前周的周六作为最后一格，保证 7 行整齐
  const endDate = new Date(today);
  endDate.setDate(endDate.getDate() + (6 - endDate.getDay()));

  const totalCells = weeks * 7;
  const startDate = new Date(endDate);
  startDate.setDate(endDate.getDate() - (totalCells - 1));

  const cells: HeatmapCell[] = [];
  let totalReviews = 0;
  let activeDays = 0;

  for (let i = 0; i < totalCells; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const dateStr = toLocalDateStr(d);
    const isFuture = dateStr > todayStr;
    const count = isFuture ? 0 : (countByDate.get(dateStr) ?? 0);

    if (count > 0) {
      totalReviews += count;
      activeDays += 1;
    }

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (count >= 25) level = 4;
    else if (count >= 12) level = 3;
    else if (count >= 5) level = 2;
    else if (count >= 1) level = 1;

    const month = d.getMonth() + 1;
    const day = d.getDate();
    const weekday = WEEKDAY_JP[d.getDay()];

    cells.push({
      dateStr,
      count,
      level,
      label: `${d.getFullYear()}年${month}月${day}日（${weekday}）`,
      isFuture,
      monthLabel: day <= 7 && d.getDay() === 0 ? `${month}月` : undefined,
    });
  }

  return { cells, totalReviews, activeDays };
}

export interface DailyReviewPoint {
  dateStr: string;
  shortLabel: string;
  newCount: number;
  reviewCount: number;
  total: number;
}

/**
 * 统计近 14 天每日新学与复习量（以每个词的最早一次记录为新学）
 */
export function buildLast14DaysSeries(
  reviewLogs: ReviewLogItem[],
): DailyReviewPoint[] {
  const sortedLogs = [...reviewLogs].sort((a, b) => a.reviewedAt - b.reviewedAt);
  const firstSeenWord = new Set<string>();
  const map = new Map<string, { newCount: number; reviewCount: number }>();

  for (const log of sortedLogs) {
    const entry = map.get(log.dateStr) ?? { newCount: 0, reviewCount: 0 };
    if (!firstSeenWord.has(log.wordId)) {
      firstSeenWord.add(log.wordId);
      entry.newCount += 1;
    } else {
      entry.reviewCount += 1;
    }
    map.set(log.dateStr, entry);
  }

  const today = new Date();
  today.setHours(12, 0, 0, 0);

  const series: DailyReviewPoint[] = [];
  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const dateStr = toLocalDateStr(d);
    const bucket = map.get(dateStr) ?? { newCount: 0, reviewCount: 0 };
    series.push({
      dateStr,
      shortLabel: offset === 0 ? '今日' : `${d.getMonth() + 1}/${d.getDate()}`,
      newCount: bucket.newCount,
      reviewCount: bucket.reviewCount,
      total: bucket.newCount + bucket.reviewCount,
    });
  }

  return series;
}

export interface DueForecastPoint {
  dateStr: string;
  label: string;
  subLabel: string;
  count: number;
  isToday: boolean;
}

/**
 * 根据 fsrsCard.due 预测未来 7 天（含今天）每日将到期的复习量
 */
export function buildNext7DaysForecast(words: WordItem[]): DueForecastPoint[] {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const buckets: DueForecastPoint[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(todayStart);
    d.setDate(todayStart.getDate() + i);
    buckets.push({
      dateStr: toLocalDateStr(d),
      label: i === 0 ? '今天' : i === 1 ? '明天' : WEEKDAY_CN[d.getDay()],
      subLabel: `${d.getMonth() + 1}/${d.getDate()}`,
      count: 0,
      isToday: i === 0,
    });
  }

  const endOfTodayMs = new Date(todayStart.getTime() + 86_400_000 - 1).getTime();

  for (const word of words) {
    if (word.fsrsCard.state === State.New) continue;
    const due = getCardDueDate(word.fsrsCard);
    const dueMs = due.getTime();

    if (dueMs <= endOfTodayMs) {
      buckets[0].count += 1;
      continue;
    }

    const dueDateStr = toLocalDateStr(due);
    const match = buckets.find((b) => b.dateStr === dueDateStr);
    if (match) {
      match.count += 1;
    }
  }

  return buckets;
}
