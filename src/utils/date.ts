/**
 * 将 Date 格式化为本地时区的 YYYY-MM-DD 字符串
 */
export function toLocalDateStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 格式化 FSRS 下次复习时间间隔文案（中文）
 */
export function formatFsrsInterval(from: Date, to: Date): string {
  const diffMs = Math.max(0, to.getTime() - from.getTime());
  const diffMinutes = Math.round(diffMs / 60_000);

  if (diffMinutes < 1) {
    return '1分钟内';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}分钟后`;
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}小时后`;
  }

  const diffDays = Math.max(1, Math.round(diffMs / 86_400_000));
  if (diffDays < 30) {
    return `${diffDays}天后`;
  }
  if (diffDays < 365) {
    const months = Math.max(1, Math.round(diffDays / 30));
    return `${months}个月后`;
  }

  const years = (diffDays / 365).toFixed(1).replace(/\.0$/, '');
  return `${years}年后`;
}

/**
 * 根据复习记录日期集合计算连续打卡天数
 */
export function calculateStreakDays(dateStrings: Iterable<string>): number {
  const uniqueDates = new Set(dateStrings);
  if (uniqueDates.size === 0) return 0;

  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);

  const todayStr = toLocalDateStr(cursor);
  if (!uniqueDates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDates.has(toLocalDateStr(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDates.has(toLocalDateStr(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}
