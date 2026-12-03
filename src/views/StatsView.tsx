import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarClock, Layers, TrendingUp } from 'lucide-react';
import type { JLPTLevel, ReviewLogItem, WordItem } from '../types/models';
import {
  JLPT_LEVELS,
  type MasteryBucket,
  buildLast14DaysSeries,
  buildNext7DaysForecast,
  getWordMasteryBucket,
} from '../utils/analytics';

interface StatsViewProps {
  words: WordItem[];
  reviewLogs: ReviewLogItem[];
}

const MASTERY_META: {
  key: MasteryBucket;
  label: string;
  barClass: string;
  dotClass: string;
}[] = [
  {
    key: 'new',
    label: '新词',
    barClass: 'bg-border-subtle dark:bg-[#3A3834]',
    dotClass: 'bg-border-subtle dark:bg-[#524F4A]',
  },
  {
    key: 'learning',
    label: '学习中',
    barClass: 'bg-fsrs-hard',
    dotClass: 'bg-fsrs-hard',
  },
  {
    key: 'reviewing',
    label: '复习中',
    barClass: 'bg-accent',
    dotClass: 'bg-accent',
  },
  {
    key: 'mastered',
    label: '已掌握',
    barClass: 'bg-fsrs-good',
    dotClass: 'bg-fsrs-good',
  },
];

export function StatsView({ words, reviewLogs }: StatsViewProps) {
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  // 1. 掌握度四档分布
  const masteryDist = useMemo(() => {
    const counts: Record<MasteryBucket, number> = {
      new: 0,
      learning: 0,
      reviewing: 0,
      mastered: 0,
    };
    for (const w of words) {
      counts[getWordMasteryBucket(w)] += 1;
    }
    return counts;
  }, [words]);

  // 2. JLPT N5~N1 攻克进度
  const jlptProgress = useMemo(() => {
    const map: Record<
      JLPTLevel,
      { total: number; studied: number; mastered: number }
    > = {
      N5: { total: 0, studied: 0, mastered: 0 },
      N4: { total: 0, studied: 0, mastered: 0 },
      N3: { total: 0, studied: 0, mastered: 0 },
      N2: { total: 0, studied: 0, mastered: 0 },
      N1: { total: 0, studied: 0, mastered: 0 },
    };

    for (const w of words) {
      const entry = map[w.jlptLevel];
      entry.total += 1;
      const bucket = getWordMasteryBucket(w);
      if (bucket !== 'new') entry.studied += 1;
      if (bucket === 'mastered') entry.mastered += 1;
    }

    return JLPT_LEVELS.map((level) => ({
      level,
      ...map[level],
      studiedPct:
        map[level].total > 0
          ? Math.round((map[level].studied / map[level].total) * 100)
          : 0,
      masteredPct:
        map[level].total > 0
          ? Math.round((map[level].mastered / map[level].total) * 100)
          : 0,
    }));
  }, [words]);

  // 3. 近 14 天每日新学与复习柱状图
  const daily14 = useMemo(() => buildLast14DaysSeries(reviewLogs), [reviewLogs]);
  const max14Total = useMemo(
    () => Math.max(4, ...daily14.map((d) => d.total)),
    [daily14],
  );
  const sum14New = useMemo(
    () => daily14.reduce((acc, d) => acc + d.newCount, 0),
    [daily14],
  );
  const sum14Review = useMemo(
    () => daily14.reduce((acc, d) => acc + d.reviewCount, 0),
    [daily14],
  );

  // 4. 未来 7 天待复习预测
  const forecast7 = useMemo(() => buildNext7DaysForecast(words), [words]);
  const maxForecast = useMemo(
    () => Math.max(4, ...forecast7.map((d) => d.count)),
    [forecast7],
  );
  const totalForecast = useMemo(
    () => forecast7.reduce((acc, d) => acc + d.count, 0),
    [forecast7],
  );

  const totalWords = Math.max(1, words.length);
  const hoveredDay = hoveredDayIdx !== null ? daily14[hoveredDayIdx] : null;

  return (
    <motion.section
      key="stats-view"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
      className="mx-auto max-w-[960px] space-y-6"
    >
      {/* 1. 词汇掌握度分布条 */}
      <div className="washi-card rounded-2xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Layers className="h-4 w-4 text-accent" />
              词汇掌握度分布
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              基于 FSRS 卡片状态与稳定度实时统计（总词量 {words.length} 词）
            </p>
          </div>
          <span className="font-sans text-xs text-muted">
            已开始学习{' '}
            <strong className="text-ink">
              {words.length - masteryDist.new}
            </strong>{' '}
            / {words.length}
          </span>
        </div>

        {/* 多段比例条 */}
        <div className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full bg-subtle">
          {MASTERY_META.map(({ key, barClass }) => {
            const count = masteryDist[key];
            if (count === 0) return null;
            const pct = (count / totalWords) * 100;
            return (
              <div
                key={key}
                style={{ width: `${pct}%` }}
                className={`h-full transition-all duration-300 ${barClass}`}
              />
            );
          })}
        </div>

        {/* 四档数量与百分比 */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MASTERY_META.map(({ key, label, dotClass }) => {
            const count = masteryDist[key];
            const pct =
              words.length > 0 ? Math.round((count / words.length) * 100) : 0;
            return (
              <div
                key={key}
                className="rounded-xl border border-border-subtle bg-page/65 px-3.5 py-3"
              >
                <div className="flex items-center gap-1.5 text-xs text-muted">
                  <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                  {label}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-sans text-xl font-semibold text-ink">
                    {count}
                  </span>
                  <span className="font-sans text-xs text-muted">{pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. 近 14 天每日复习柱状图（新学 vs 复习） */}
      <div className="washi-card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <TrendingUp className="h-4 w-4 text-accent" />
              近 14 天每日学习量
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              近两周新学 <strong className="font-sans text-ink">{sum14New}</strong>{' '}
              词 · 复习 <strong className="font-sans text-ink">{sum14Review}</strong> 次
            </p>
          </div>

          {/* 悬停详情或图例 */}
          <div className="flex items-center gap-4 text-xs">
            {hoveredDay ? (
              <span className="rounded-lg border border-border-subtle bg-page px-2.5 py-1 text-muted">
                <strong className="font-sans text-ink">{hoveredDay.dateStr}</strong> ·
                新学 <strong className="font-sans text-accent">{hoveredDay.newCount}</strong> ·
                复习 <strong className="font-sans text-fsrs-good">{hoveredDay.reviewCount}</strong>
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <span className="h-2.5 w-2.5 rounded-xs bg-accent" />
                  新学
                </span>
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <span className="h-2.5 w-2.5 rounded-xs bg-fsrs-good" />
                  复习
                </span>
              </>
            )}
          </div>
        </div>

        {/* 纯 SVG 堆叠柱状图 */}
        <div className="scroll-smooth-x mt-5 w-full overflow-x-auto">
          <svg
            viewBox="0 0 700 190"
            className="h-48 w-full min-w-[520px]"
            role="img"
            aria-label="近 14 天每日新学与复习柱状图"
          >
            {/* 水平参考网格线 */}
            {[0, 0.5, 1].map((ratio) => {
              const y = 152 - ratio * 124;
              const tickVal = Math.round(max14Total * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={32}
                    y1={y}
                    x2={690}
                    y2={y}
                    stroke="var(--border-subtle)"
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={24}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize={10}
                    fill="var(--text-secondary)"
                  >
                    {tickVal}
                  </text>
                </g>
              );
            })}

            {/* 14 天堆叠柱 */}
            {daily14.map((point, idx) => {
              const slotW = (690 - 40) / 14;
              const barW = 24;
              const x = 40 + idx * slotW + (slotW - barW) / 2;
              const maxH = 124;

              const newH = (point.newCount / max14Total) * maxH;
              const reviewH = (point.reviewCount / max14Total) * maxH;
              const reviewY = 152 - reviewH;
              const newY = reviewY - newH;
              const isHovered = hoveredDayIdx === idx;

              return (
                <g
                  key={point.dateStr}
                  onMouseEnter={() => setHoveredDayIdx(idx)}
                  onMouseLeave={() => setHoveredDayIdx(null)}
                  className="cursor-pointer"
                >
                  {/* 透明热区 */}
                  <rect
                    x={40 + idx * slotW}
                    y={16}
                    width={slotW}
                    height={162}
                    fill={isHovered ? 'var(--accent-soft)' : 'transparent'}
                    rx={6}
                  />

                  {/* 复习段（底部，抹茶绿） */}
                  {point.reviewCount > 0 && (
                    <rect
                      x={x}
                      y={reviewY}
                      width={barW}
                      height={Math.max(3, reviewH)}
                      rx={point.newCount === 0 ? 4 : 1}
                      fill="var(--fsrs-good)"
                      opacity={0.88}
                    />
                  )}

                  {/* 新学段（顶部，日式靛蓝） */}
                  {point.newCount > 0 && (
                    <rect
                      x={x}
                      y={newY}
                      width={barW}
                      height={Math.max(3, newH)}
                      rx={4}
                      fill="var(--accent-primary)"
                    />
                  )}

                  {/* 顶部数值 */}
                  {point.total > 0 && (
                    <text
                      x={x + barW / 2}
                      y={Math.min(reviewY, newY) - 6}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={500}
                      fill="var(--text-primary)"
                    >
                      {point.total}
                    </text>
                  )}

                  {/* 日期标签 */}
                  <text
                    x={x + barW / 2}
                    y={174}
                    textAnchor="middle"
                    fontSize={10}
                    fill={
                      idx === 13
                        ? 'var(--accent-primary)'
                        : 'var(--text-secondary)'
                    }
                    fontWeight={idx === 13 ? 600 : 400}
                  >
                    {point.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* 3. 下排双栏：JLPT 攻克进度 + 未来 7 天待复习预测 */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* JLPT N5 ~ N1 进度 */}
        <div className="washi-card rounded-2xl p-6">
          <h2 className="text-sm font-semibold text-ink">JLPT 各级别攻克进度</h2>
          <p className="mt-0.5 text-xs text-muted">
            浅靛蓝为已学习，深翠绿为已掌握（稳定度 ≥ 21 天）
          </p>

          <div className="mt-5 space-y-4">
            {jlptProgress.map((item) => (
              <div key={item.level} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex w-9 items-center justify-center rounded-md bg-accent-soft py-0.5 font-sans text-[11px] font-semibold text-accent">
                      {item.level}
                    </span>
                    <span className="text-muted">
                      {item.total > 0
                        ? `已学 ${item.studied} · 掌握 ${item.mastered}`
                        : '暂未添加词汇'}
                    </span>
                  </div>
                  <span className="font-sans text-xs font-medium text-ink">
                    {item.total > 0 ? `${item.studiedPct}%` : '—'}
                  </span>
                </div>

                <div className="relative h-2 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    style={{ width: `${item.studiedPct}%` }}
                    className="absolute inset-y-0 left-0 rounded-full bg-accent/45 transition-all duration-300"
                  />
                  <div
                    style={{ width: `${item.masteredPct}%` }}
                    className="absolute inset-y-0 left-0 rounded-full bg-fsrs-good transition-all duration-300"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 未来 7 天待复习预测 */}
        <div className="washi-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <CalendarClock className="h-4 w-4 text-accent" />
                未来 7 天待复习预测
              </h2>
              <span className="font-sans text-xs text-muted">
                预计共 <strong className="text-ink">{totalForecast}</strong> 词
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              根据 FSRS 到期时间推算，便于合理安排每日复习节奏
            </p>
          </div>

          <div className="mt-6 grid h-44 grid-cols-7 items-end gap-2 pt-4">
            {forecast7.map((day) => {
              const barPct =
                day.count > 0
                  ? Math.max(12, Math.round((day.count / maxForecast) * 100))
                  : 0;
              return (
                <div
                  key={day.dateStr}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <span className="font-sans text-[11px] font-medium text-ink">
                    {day.count > 0 ? day.count : ''}
                  </span>

                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      style={{ height: `${barPct}%` }}
                      className={`w-7 rounded-t-lg transition-all duration-300 ${
                        day.count === 0
                          ? 'h-[3px] bg-subtle'
                          : day.isToday
                            ? 'bg-accent'
                            : 'bg-accent/55'
                      }`}
                    />
                  </div>

                  <div className="text-center">
                    <div
                      className={`text-[11px] font-medium ${
                        day.isToday ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {day.label}
                    </div>
                    <div className="font-sans text-[10px] text-muted">
                      {day.subLabel}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
