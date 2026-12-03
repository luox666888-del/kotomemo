import { useMemo, useState } from 'react';
import type { ReviewLogItem } from '../types/models';
import { buildHeatmapData, type HeatmapCell } from '../utils/analytics';

interface HeatmapProps {
  reviewLogs: ReviewLogItem[];
  weeks?: number;
}

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-subtle/90 dark:bg-[#262522]',
  1: 'bg-[#C7D2FE] dark:bg-[#27325C]',
  2: 'bg-[#93A8FA] dark:bg-[#384B8F]',
  3: 'bg-[#5B75EC] dark:bg-[#4F6CE0]',
  4: 'bg-[#3B5BDB] dark:bg-[#6382F6]',
};

const WEEKDAY_LABELS = ['', '月', '', '水', '', '金', ''];

export function Heatmap({ reviewLogs, weeks = 24 }: HeatmapProps) {
  const { cells, totalReviews, activeDays } = useMemo(
    () => buildHeatmapData(reviewLogs, weeks),
    [reviewLogs, weeks],
  );

  const [hovered, setHovered] = useState<{
    cell: HeatmapCell;
    colIndex: number;
  } | null>(null);

  const monthHeaders = useMemo(() => {
    const labels: { col: number; text: string }[] = [];
    for (let col = 0; col < weeks; col++) {
      const firstCell = cells[col * 7];
      if (firstCell?.monthLabel) {
        labels.push({ col, text: firstCell.monthLabel });
      }
    }
    return labels;
  }, [cells, weeks]);

  return (
    <div className="washi-card rounded-2xl p-6 sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">学习热力图</h2>
          <p className="mt-0.5 text-xs text-muted">
            近 {weeks} 周累计复习{' '}
            <strong className="font-sans text-ink">{totalReviews}</strong> 次 ·
            活跃{' '}
            <strong className="font-sans text-ink">{activeDays}</strong> 天
          </p>
        </div>

        {/* 悬停详情实时回显（避免小屏 Tooltip 裁切） */}
        <div className="min-h-[20px] text-xs text-muted">
          {hovered ? (
            <span>
              <span className="text-ink">{hovered.cell.label}</span> ·{' '}
              <strong className="font-sans text-accent">
                {hovered.cell.count} 次复习
              </strong>
            </span>
          ) : (
            <span>悬停色块查看每日学习记录</span>
          )}
        </div>
      </div>

      {/* 热力图网格 */}
      <div className="scroll-smooth-x mt-5 overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1.5">
          {/* 月份刻度行 */}
          <div className="relative ml-6 h-4">
            {monthHeaders.map(({ col, text }) => (
              <span
                key={`${col}-${text}`}
                style={{ left: `${col * 17}px` }}
                className="absolute top-0 text-[10px] text-muted"
              >
                {text}
              </span>
            ))}
          </div>

          <div className="flex items-start gap-2">
            {/* 星期刻度列 */}
            <div
              lang="ja"
              className="jp-text grid grid-rows-7 gap-[3px] text-[10px] leading-[14px] text-muted"
            >
              {WEEKDAY_LABELS.map((label, idx) => (
                <span key={idx} className="h-[14px] w-4 text-right">
                  {label}
                </span>
              ))}
            </div>

            {/* 7 行 × N 周 CSS Grid */}
            <div className="relative grid grid-flow-col grid-rows-7 gap-[3px]">
              {cells.map((cell, index) => {
                const colIndex = Math.floor(index / 7);
                if (cell.isFuture) {
                  return (
                    <span
                      key={cell.dateStr}
                      className="h-[14px] w-[14px] rounded-[3px] opacity-0"
                      aria-hidden="true"
                    />
                  );
                }
                const isSelected = hovered?.cell.dateStr === cell.dateStr;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onMouseEnter={() => setHovered({ cell, colIndex })}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered({ cell, colIndex })}
                    onBlur={() => setHovered(null)}
                    aria-label={`${cell.label}：${cell.count} 次复习`}
                    className={`h-[14px] w-[14px] rounded-[3px] transition-transform duration-100 focus:outline-none ${
                      LEVEL_CLASSES[cell.level]
                    } ${
                      isSelected
                        ? 'scale-115 ring-1 ring-accent ring-offset-1 ring-offset-card'
                        : 'hover:scale-110'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 图例 */}
      <div className="mt-4 flex items-center justify-end gap-1.5 text-[11px] text-muted">
        <span>少</span>
        {([0, 1, 2, 3, 4] as const).map((lvl) => (
          <span
            key={lvl}
            className={`h-3 w-3 rounded-[3px] ${LEVEL_CLASSES[lvl]}`}
          />
        ))}
        <span>多</span>
      </div>
    </div>
  );
}
