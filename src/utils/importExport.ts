import { createEmptyCard, type Card } from 'ts-fsrs';
import { DEFAULT_SETTINGS, db } from '../db/database';
import type {
  JLPTLevel,
  ReviewLogItem,
  RubyPart,
  UserSettings,
  WordItem,
} from '../types/models';
import { toLocalDateStr } from './date';

export interface KotoMemoBackupPayload {
  app: 'KotoMemo';
  version: 1;
  exportedAt: string;
  words: WordItem[];
  reviewLogs: ReviewLogItem[];
  settings: UserSettings;
}

const VALID_JLPT: Set<string> = new Set(['N5', 'N4', 'N3', 'N2', 'N1']);
const HIRAGANA_KATAKANA_RE = /^[\u3040-\u309F\u30A0-\u30FFー・]+$/;

/**
 * 自动为自定义/导入词条推导合理的 rubyParts 结构：
 * - 纯假名词：[{ text: kanji }]
 * - 汉字+送假名后缀（如 食べる / たべる）：自动剥离首尾相同假名，精准标注汉字读音
 * - 纯汉字复合词：[{ text: kanji, reading: kana }]
 */
export function inferRubyParts(kanji: string, kana: string): RubyPart[] {
  const k = kanji.trim();
  const r = kana.trim();

  if (!k) return [];
  if (!r || k === r || HIRAGANA_KATAKANA_RE.test(k)) {
    return [{ text: k }];
  }

  const kChars = Array.from(k);
  const rChars = Array.from(r);

  // 剥离共同前缀假名（如 お願い）
  let prefixLen = 0;
  while (
    prefixLen < kChars.length &&
    prefixLen < rChars.length &&
    kChars[prefixLen] === rChars[prefixLen] &&
    HIRAGANA_KATAKANA_RE.test(kChars[prefixLen])
  ) {
    prefixLen += 1;
  }

  // 剥离共同后缀送假名（如 食べる / 美しい）
  let suffixLen = 0;
  while (
    suffixLen < kChars.length - prefixLen &&
    suffixLen < rChars.length - prefixLen &&
    kChars[kChars.length - 1 - suffixLen] ===
      rChars[rChars.length - 1 - suffixLen] &&
    HIRAGANA_KATAKANA_RE.test(kChars[kChars.length - 1 - suffixLen])
  ) {
    suffixLen += 1;
  }

  const parts: RubyPart[] = [];
  if (prefixLen > 0) {
    parts.push({ text: kChars.slice(0, prefixLen).join('') });
  }

  const midKanji = kChars.slice(prefixLen, kChars.length - suffixLen).join('');
  const midReading = rChars.slice(prefixLen, rChars.length - suffixLen).join('');

  if (midKanji) {
    parts.push({
      text: midKanji,
      reading: midReading || r,
    });
  }

  if (suffixLen > 0) {
    parts.push({ text: kChars.slice(kChars.length - suffixLen).join('') });
  }

  return parts.length > 0 ? parts : [{ text: k, reading: r }];
}

function reviveCard(raw: unknown): Card {
  if (!raw || typeof raw !== 'object') {
    return createEmptyCard(new Date());
  }
  const c = raw as Partial<Card>;
  const empty = createEmptyCard(new Date());
  return {
    due: c.due ? new Date(c.due) : empty.due,
    stability: typeof c.stability === 'number' ? c.stability : empty.stability,
    difficulty: typeof c.difficulty === 'number' ? c.difficulty : empty.difficulty,
    elapsed_days:
      typeof c.elapsed_days === 'number' ? c.elapsed_days : empty.elapsed_days,
    scheduled_days:
      typeof c.scheduled_days === 'number'
        ? c.scheduled_days
        : empty.scheduled_days,
    reps: typeof c.reps === 'number' ? c.reps : empty.reps,
    lapses: typeof c.lapses === 'number' ? c.lapses : empty.lapses,
    state: typeof c.state === 'number' ? c.state : empty.state,
    last_review: c.last_review ? new Date(c.last_review) : undefined,
  };
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * 导出完整词库、FSRS 进度、复习记录与设置为 JSON 备份文件
 */
export async function exportFullBackupJson(): Promise<{
  wordCount: number;
  logCount: number;
}> {
  const [words, reviewLogs, settings] = await Promise.all([
    db.words.toArray(),
    db.reviewLogs.toArray(),
    db.settings.get('default'),
  ]);

  const payload: KotoMemoBackupPayload = {
    app: 'KotoMemo',
    version: 1,
    exportedAt: new Date().toISOString(),
    words,
    reviewLogs,
    settings: settings ?? DEFAULT_SETTINGS,
  };

  const filename = `kotomemo-backup-${toLocalDateStr(new Date())}.json`;
  triggerDownload(
    filename,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8',
  );

  return { wordCount: words.length, logCount: reviewLogs.length };
}

/**
 * 校验并解析 JSON 备份文件内容
 */
export function parseBackupJson(rawText: string): KotoMemoBackupPayload {
  const parsed: unknown = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON 文件格式无效');
  }

  const obj = parsed as Partial<KotoMemoBackupPayload>;
  if (!Array.isArray(obj.words)) {
    throw new Error('备份文件缺少 words 词库数组');
  }

  const words: WordItem[] = obj.words
    .filter((w): w is WordItem => Boolean(w && typeof w.kanji === 'string' && typeof w.kana === 'string'))
    .map((w, idx) => ({
      id: typeof w.id === 'string' && w.id ? w.id : `restored-${Date.now()}-${idx}`,
      kanji: w.kanji.trim(),
      kana: w.kana.trim(),
      rubyParts:
        Array.isArray(w.rubyParts) && w.rubyParts.length > 0
          ? w.rubyParts
          : inferRubyParts(w.kanji, w.kana),
      pitchAccent:
        typeof w.pitchAccent === 'number' && !Number.isNaN(w.pitchAccent)
          ? Math.max(0, Math.floor(w.pitchAccent))
          : 0,
      pos: typeof w.pos === 'string' && w.pos ? w.pos : '名词',
      meaning: typeof w.meaning === 'string' ? w.meaning : '',
      jlptLevel: VALID_JLPT.has(w.jlptLevel) ? w.jlptLevel : 'N4',
      examples: Array.isArray(w.examples) ? w.examples : [],
      conjugations: w.conjugations,
      notes: typeof w.notes === 'string' ? w.notes : undefined,
      isStarred: Boolean(w.isStarred),
      fsrsCard: reviveCard(w.fsrsCard),
    }));

  const reviewLogs: ReviewLogItem[] = Array.isArray(obj.reviewLogs)
    ? obj.reviewLogs
        .filter(
          (l): l is ReviewLogItem =>
            Boolean(l && typeof l.wordId === 'string' && typeof l.reviewedAt === 'number'),
        )
        .map((l) => ({
          wordId: l.wordId,
          rating:
            l.rating === 1 || l.rating === 2 || l.rating === 3 || l.rating === 4
              ? l.rating
              : 3,
          reviewedAt: l.reviewedAt,
          dateStr:
            typeof l.dateStr === 'string' && l.dateStr
              ? l.dateStr
              : toLocalDateStr(new Date(l.reviewedAt)),
        }))
    : [];

  const settings: UserSettings = {
    ...DEFAULT_SETTINGS,
    ...(obj.settings ?? {}),
    id: 'default',
  };

  return {
    app: 'KotoMemo',
    version: 1,
    exportedAt:
      typeof obj.exportedAt === 'string'
        ? obj.exportedAt
        : new Date().toISOString(),
    words,
    reviewLogs,
    settings,
  };
}

/**
 * 将解析后的 JSON 备份原子写入 IndexedDB（覆盖恢复）
 */
export async function restoreBackupPayload(
  payload: KotoMemoBackupPayload,
): Promise<void> {
  await db.transaction('rw', db.words, db.reviewLogs, db.settings, async () => {
    await db.words.clear();
    await db.reviewLogs.clear();
    if (payload.words.length > 0) {
      await db.words.bulkPut(payload.words);
    }
    if (payload.reviewLogs.length > 0) {
      await db.reviewLogs.bulkAdd(payload.reviewLogs);
    }
    await db.settings.put({ ...payload.settings, id: 'default' });
  });
}

/**
 * 下载带 UTF-8 BOM 的标准 CSV 词表模板
 */
export function downloadCsvTemplate(): void {
  const rows = [
    'kanji,kana,pitchAccent,pos,meaning,jlptLevel,exampleJp,exampleCn',
    '散歩,さんぽ,0,名词・サ变动词,散步,N5,夕方、公園を散歩するのが好きです。,我喜欢傍晚在公园散步。',
    '選ぶ,えらぶ,2,五段・他动词,选择，挑选,N4,プレゼントをどれにするか選ぶのが楽しい。,挑选要送哪份礼物很开心。',
    '落ち着く,おちつく,0,五段・自动词,冷静下来，沉静,N3,深呼吸をして少し落ち着こう。,深呼吸一下，稍微冷静下来吧。',
  ];
  triggerDownload(
    'kotomemo-csv-template.csv',
    `\uFEFF${rows.join('\r\n')}\r\n`,
    'text/csv;charset=utf-8',
  );
}

/**
 * RFC-4180 兼容 CSV 行解析器（正确处理引号、逗号与转义双引号）
 */
function parseCsvRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export interface CsvImportPreview {
  words: WordItem[];
  skipped: { line: number; reason: string }[];
}

/**
 * 解析批量导入 CSV 词表：
 * 字段顺序支持标准表头：kanji,kana,pitchAccent,pos,meaning,jlptLevel,exampleJp,exampleCn
 */
export function parseCsvWords(rawText: string): CsvImportPreview {
  const rows = parseCsvRows(rawText);
  if (rows.length === 0) {
    return { words: [], skipped: [{ line: 1, reason: '文件内容为空' }] };
  }

  const firstRowLower = rows[0].map((c) => c.toLowerCase());
  const hasHeader =
    firstRowLower.includes('kanji') ||
    firstRowLower.includes('kana') ||
    firstRowLower.includes('meaning');

  const headerMap = new Map<string, number>();
  if (hasHeader) {
    firstRowLower.forEach((name, idx) => headerMap.set(name, idx));
  }

  const getCol = (cols: string[], name: string, fallbackIdx: number): string => {
    const idx = headerMap.has(name.toLowerCase())
      ? (headerMap.get(name.toLowerCase()) as number)
      : fallbackIdx;
    return (cols[idx] ?? '').trim();
  };

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const now = new Date();
  const baseTs = now.getTime();
  const words: WordItem[] = [];
  const skipped: { line: number; reason: string }[] = [];

  dataRows.forEach((cols, index) => {
    const lineNum = index + (hasHeader ? 2 : 1);
    const kanji = getCol(cols, 'kanji', 0);
    const kana = getCol(cols, 'kana', 1) || kanji;
    const pitchStr = getCol(cols, 'pitchAccent', 2);
    const pos = getCol(cols, 'pos', 3) || '名词';
    const meaning = getCol(cols, 'meaning', 4);
    const jlptRaw = getCol(cols, 'jlptLevel', 5).toUpperCase();
    const exampleJp = getCol(cols, 'exampleJp', 6);
    const exampleCn = getCol(cols, 'exampleCn', 7);

    if (!kanji || !meaning) {
      skipped.push({
        line: lineNum,
        reason: '缺少必填字段（kanji 或 meaning）',
      });
      return;
    }

    const parsedPitch = Number.parseInt(pitchStr, 10);
    const pitchAccent =
      Number.isFinite(parsedPitch) && parsedPitch >= 0 ? parsedPitch : 0;

    const jlptLevel: JLPTLevel = VALID_JLPT.has(jlptRaw)
      ? (jlptRaw as JLPTLevel)
      : 'N4';

    const examples = exampleJp
      ? [
          {
            jp: exampleJp,
            cn: exampleCn || '',
            highlight: exampleJp.includes(kanji)
              ? kanji
              : exampleJp.includes(kana)
                ? kana
                : kanji,
          },
        ]
      : [];

    words.push({
      id: `csv-${baseTs}-${index + 1}`,
      kanji,
      kana,
      rubyParts: inferRubyParts(kanji, kana),
      pitchAccent,
      pos,
      meaning,
      jlptLevel,
      examples,
      isStarred: false,
      fsrsCard: createEmptyCard(now),
    });
  });

  return { words, skipped };
}

export async function importCsvWordsToDb(words: WordItem[]): Promise<number> {
  if (words.length === 0) return 0;
  await db.words.bulkPut(words);
  return words.length;
}
