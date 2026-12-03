import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Flame,
  Headphones,
  Keyboard,
  Layers,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { State } from 'ts-fsrs';
import { Heatmap } from '../components/Heatmap';
import type { StudyFilter, StudyMode } from '../hooks/useStudySession';
import type {
  JLPTLevel,
  ReviewLogItem,
  UserSettings,
  WordItem,
} from '../types/models';
import {
  JLPT_LEVELS,
  calculateRecentRetention,
  getCardDueDate,
  getJapaneseGreeting,
  getWordMasteryBucket,
} from '../utils/analytics';
import { calculateStreakDays, toLocalDateStr } from '../utils/date';

interface DashboardViewProps {
  words: WordItem[];
  reviewLogs: ReviewLogItem[];
  settings: UserSettings;
  onStartStudy: (filter: StudyFilter, mode: StudyMode) => void;
}

const STUDY_MODES: { id: StudyMode; label: string; icon: typeof Layers }[] = [
  { id: 'flashcard', label: '闪卡记忆', icon: Layers },
  { id: 'listening', label: '听音辨词', icon: Headphones },
  { id: 'spelling', label: '假名拼写', icon: Keyboard },
];

export function DashboardView({
  words,
  reviewLogs,
  settings,
  onStartStudy,
}: DashboardViewProps) {
  const [selectedMode, setSelectedMode] = useState<StudyMode>('flashcard');
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | 'ALL'>('ALL');

  const greeting = useMemo(() => getJapaneseGreeting(), []);

  const metrics = useMemo(() => {
    const now = Date.now();
    const todayStr = toLocalDateStr(new Date());

    const firstReviewByWord = new Map<string, string>();
    const allDates = new Set<string>();
    let todayReviews = 0;

    for (const log of reviewLogs) {
      allDates.add(log.dateStr);
      if (log.dateStr === todayStr) {
        todayReviews += 1;
      }
      const prev = firstReviewByWord.get(log.wordId);
      if (!prev || log.dateStr < prev) {
        firstReviewByWord.set(log.wordId, log.dateStr);
      }
    }

    let newIntroducedToday = 0;
    firstReviewByWord.forEach((d) => {
      if (d === todayStr) newIntroducedToday += 1;
    });

    let dueCount = 0;
    let totalNewPool = 0;
    let masteredCount = 0;
    let starredCount = 0;

    for (const w of words) {
      if (w.isStarred) starredCount += 1;
      const bucket = getWordMasteryBucket(w);
      if (bucket === 'mastered') masteredCount += 1;

      if (selectedLevel !== 'ALL' && w.jlptLevel !== selectedLevel) {
        continue;
      }

      if (w.fsrsCard.state === State.New) {
        totalNewPool += 1;
      } else if (getCardDueDate(w.fsrsCard).getTime() <= now) {
        dueCount += 1;
      }
    }

    const remainingNewQuota = Math.max(
      0,
      settings.dailyNewLimit - newIntroducedToday,
    );
    const plannedNewCount = Math.min(totalNewPool, remainingNewQuota);
    const retention = calculateRecentRetention(reviewLogs, 7);

    return {
      dueCount,
      plannedNewCount,
      todayReviews,
      totalQueue: dueCount + plannedNewCount,
      masteredCount,
      starredCount,
      streakDays: calculateStreakDays(allDates),
      retentionRate: retention.rate,
      retentionSample: retention.total,
    };
  }, [words, reviewLogs, settings.dailyNewLimit, selectedLevel]);

  return (
    <motion.section
      key="dashboard"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
      className="mx-auto max-w-[960px] space-y-6"
    >
      {/* 1. 核心行动卡片（Hero Card） */}
      <div className="washi-card rounded-2xl p-6 sm:p-9">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          {/* 左侧：日语时段问候 + 今日概览数字 */}
          <div className="space-y-4">
            <div>
              <p
                lang="ja"
                className="jp-text text-2xl font-bold tracking-tight text-ink sm:text-[28px]"
              >
                {greeting.jp}
              </p>
              <p className="mt-1 text-sm text-muted">{greeting.cn}</p>
            </div>

            {/* 今日学习概览数字 */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm">
              <div className="flex items-baseline gap-1.5">
                <span className="text-muted">待复习</span>
                <span className="font-sans text-xl font-semibold text-ink">
                  {metrics.dueCount}
                </span>
                <span className="text-xs text-muted">词</span>
              </div>

              <span className="h-3.5 w-px bg-border-subtle" aria-hidden="true" />

              <div className="flex items-baseline gap-1.5">
                <span className="text-muted">新词</span>
                <span className="font-sans text-xl font-semibold text-accent">
                  {metrics.plannedNewCount}
                </span>
                <span className="text-xs text-muted">词</span>
              </div>

              <span className="h-3.5 w-px bg-border-subtle" aria-hidden="true" />

              <div className="flex items-baseline gap-1.5">
                <span className="text-muted">今日已学</span>
                <span className="font-sans text-xl font-semibold text-fsrs-good">
                  {metrics.todayReviews}
                </span>
                <span className="text-xs text-muted">词</span>
              </div>
            </div>

            {/* 轻量学习模式 + JLPT 专项范围切换条 */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {STUDY_MODES.map(({ id, label, icon: Icon }) => {
                const active = selectedMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedMode(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-accent/50 bg-accent-soft text-accent'
                        : 'border-border-subtle bg-page/60 text-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                    {label}
                  </button>
                );
              })}

              <span
                className="mx-1 hidden h-4 w-px bg-border-subtle sm:inline-block"
                aria-hidden="true"
              />

              {(['ALL', ...JLPT_LEVELS] as const).map((lvl) => {
                const active = selectedLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedLevel(lvl)}
                    className={`rounded-lg border px-2 py-1 font-sans text-xs font-medium transition-colors ${
                      active
                        ? 'border-accent/50 bg-accent-soft text-accent'
                        : 'border-border-subtle bg-page/60 text-muted hover:text-ink'
                    }`}
                  >
                    {lvl === 'ALL' ? '全等级' : lvl}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 右侧：主行动按钮 + 仅复习星标词快捷入口 */}
          <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col lg:items-stretch">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() =>
                onStartStudy(
                  { jlptLevel: selectedLevel, starredOnly: false },
                  selectedMode,
                )
              }
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-accent px-7 py-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-accent-hover"
            >
              <span>
                {selectedLevel === 'ALL'
                  ? '开始今日学习'
                  : `开始 ${selectedLevel} 专项学习`}
                {metrics.totalQueue > 0 ? `（${metrics.totalQueue}）` : ''}
              </span>
              <ArrowRight className="h-4 w-4" />
            </motion.button>

            <button
              type="button"
              disabled={metrics.starredCount === 0}
              onClick={() =>
                onStartStudy({ jlptLevel: 'ALL', starredOnly: true }, selectedMode)
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-page/70 px-5 py-2.5 text-xs font-medium text-ink transition-colors hover:border-fsrs-hard/50 hover:bg-fsrs-hard/8 hover:text-fsrs-hard disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Star
                className="h-3.5 w-3.5 text-fsrs-hard"
                fill={metrics.starredCount > 0 ? 'currentColor' : 'none'}
              />
              <span>仅复习星标词（{metrics.starredCount}）</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. 连续打卡与掌握概览（3 列小卡片） */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="washi-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">连续坚持</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-fsrs-hard/12 text-fsrs-hard">
              <Flame className="h-4 w-4" strokeWidth={1.9} />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1">
            <span className="font-sans text-3xl font-semibold tracking-tight text-ink">
              {metrics.streakDays}
            </span>
            <span className="text-xs text-muted">天</span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {metrics.streakDays > 0
              ? '保持节奏，每天几分钟即可延续打卡'
              : '完成今日首次复习即可开启连续打卡'}
          </p>
        </div>

        <div className="washi-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">总已掌握词汇</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Award className="h-4 w-4" strokeWidth={1.9} />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-sans text-3xl font-semibold tracking-tight text-ink">
              {metrics.masteredCount}
            </span>
            <span className="font-sans text-xs text-muted">
              / {words.length} 词
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            FSRS 记忆稳定度达到 21 天以上计为已掌握
          </p>
        </div>

        <div className="washi-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">近 7 日记忆保持率</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-fsrs-good/12 text-fsrs-good">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.9} />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1">
            <span className="font-sans text-3xl font-semibold tracking-tight text-ink">
              {metrics.retentionRate !== null ? `${metrics.retentionRate}%` : '—'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {metrics.retentionSample > 0
              ? `基于近 7 日 ${metrics.retentionSample} 次复习评估`
              : '开始复习后将自动追踪 FSRS 保持率'}
          </p>
        </div>
      </div>

      {/* 3. 年度学习热力图（GitHub 风格，24 周） */}
      <Heatmap reviewLogs={reviewLogs} weeks={24} />
    </motion.section>
  );
}
