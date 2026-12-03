const CIRCLED_NUMBERS = ['⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

const SMALL_YOON_CHARS = new Set([
  'ゃ',
  'ゅ',
  'ょ',
  'ぁ',
  'ぃ',
  'ぅ',
  'ぇ',
  'ぉ',
  'ゎ',
  'ャ',
  'ュ',
  'ョ',
  'ァ',
  'ィ',
  'ゥ',
  'ェ',
  'ォ',
  'ヮ',
  'ヵ',
  'ヶ',
]);

/**
 * 将假名按日语拍数（Mora）拆分：
 * - 拗音（ゃ/ゅ/ょ 等）与前一个假名合并为同一拍
 * - 促音（っ）与长音（ー）各自独立占一拍
 */
export function splitIntoMorae(kana: string): string[] {
  const chars = Array.from(kana.trim());
  const morae: string[] = [];

  for (const ch of chars) {
    if (SMALL_YOON_CHARS.has(ch) && morae.length > 0) {
      morae[morae.length - 1] += ch;
    } else {
      morae.push(ch);
    }
  }

  return morae;
}

/**
 * 计算东京标准声调各拍的高低布尔数组（true = 高音，false = 低音）
 * - 0 型（平板）：L H H H ... (助词 H)
 * - 1 型（头高）：H L L L ... (第 1 拍后降调)
 * - k 型（中高/尾高）：L H ... H(第k拍) L ... (第 k 拍后降调)
 */
export function getTokyoPitchPattern(
  moraCount: number,
  pitchAccent: number,
): { levels: boolean[]; dropAfterIndex: number | null; particleHigh: boolean } {
  if (moraCount <= 0) {
    return { levels: [], dropAfterIndex: null, particleHigh: false };
  }

  if (pitchAccent === 0) {
    const levels = Array.from({ length: moraCount }, (_, i) => i >= 1);
    return { levels, dropAfterIndex: null, particleHigh: true };
  }

  if (pitchAccent === 1) {
    const levels = Array.from({ length: moraCount }, (_, i) => i === 0);
    return { levels, dropAfterIndex: 0, particleHigh: false };
  }

  const clamped = Math.min(pitchAccent, moraCount);
  const levels = Array.from(
    { length: moraCount },
    (_, i) => i >= 1 && i < clamped,
  );
  return {
    levels,
    dropAfterIndex: clamped - 1,
    particleHigh: false,
  };
}

export function getCircledAccentNumber(pitchAccent: number): string {
  return CIRCLED_NUMBERS[pitchAccent] ?? `(${pitchAccent})`;
}

export interface PitchAccentBadgeProps {
  kana: string;
  pitchAccent: number;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * 东京标准声调可视化组件：
 * 圆圈数字 + 按拍（Mora）绘制的极简高低音阶折线与降调折角
 */
export function PitchAccentBadge({
  kana,
  pitchAccent,
  size = 'md',
  className = '',
}: PitchAccentBadgeProps) {
  const morae = splitIntoMorae(kana);
  const { levels, dropAfterIndex } = getTokyoPitchPattern(
    morae.length,
    pitchAccent,
  );
  const circled = getCircledAccentNumber(pitchAccent);

  const cellWidth = size === 'sm' ? 18 : 22;
  const svgHeight = size === 'sm' ? 12 : 14;
  const highY = 2.5;
  const lowY = svgHeight - 2.5;
  const isOdaka = dropAfterIndex !== null && dropAfterIndex === morae.length - 1;
  const extraTail = isOdaka ? 6 : 0;
  const totalWidth = Math.max(morae.length * cellWidth + extraTail, cellWidth);

  // 构建极简 SVG 折线路径（精确贴合每一拍单元格）
  const segments: string[] = [];
  for (let i = 0; i < morae.length; i++) {
    const xStart = i * cellWidth + 2;
    const xEnd = (i + 1) * cellWidth - 2;
    const y = levels[i] ? highY : lowY;

    if (i === 0) {
      segments.push(`M ${xStart} ${y} L ${xEnd} ${y}`);
    } else {
      const prevY = levels[i - 1] ? highY : lowY;
      const transitionX = i * cellWidth;
      if (prevY !== y) {
        segments.push(`L ${transitionX} ${prevY} L ${transitionX} ${y}`);
      }
      segments.push(`L ${xEnd} ${y}`);
    }
  }

  // 尾高型在最后一拍末尾画出清晰的降调折角（┐）
  if (isOdaka && morae.length > 0) {
    const dropX = morae.length * cellWidth;
    segments.push(`L ${dropX} ${highY} L ${dropX} ${lowY}`);
  }

  const accentLabel =
    pitchAccent === 0
      ? '平板型'
      : pitchAccent === 1
        ? '头高型'
        : pitchAccent === morae.length
          ? '尾高型'
          : '中高型';

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border border-border-subtle bg-page/75 px-3 py-1 ${className}`}
      title={`东京标准声调 ${circled}（${accentLabel}）`}
    >
      <span className="font-sans text-sm leading-none font-medium text-accent">
        {circled}
      </span>

      <div className="flex flex-col items-start">
        <svg
          width={totalWidth}
          height={svgHeight}
          viewBox={`0 0 ${totalWidth} ${svgHeight}`}
          className="overflow-visible"
          aria-hidden="true"
        >
          {/* 折线主体 */}
          <path
            d={segments.join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-accent"
          />
          {/* 降调核节点强调点 */}
          {dropAfterIndex !== null && (
            <circle
              cx={(dropAfterIndex + 1) * cellWidth}
              cy={highY}
              r={2.1}
              className="fill-accent"
            />
          )}
        </svg>

        <div className="flex items-center" lang="ja">
          {morae.map((mora, idx) => (
            <span
              key={`${mora}-${idx}`}
              style={{ width: cellWidth }}
              className={`jp-text inline-block text-center leading-tight ${
                size === 'sm' ? 'text-[11px]' : 'text-xs'
              } ${
                levels[idx] ? 'font-medium text-ink' : 'text-muted'
              }`}
            >
              {mora}
            </span>
          ))}
          {isOdaka && (
            <span
              style={{ width: extraTail }}
              className="inline-block"
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );
}
