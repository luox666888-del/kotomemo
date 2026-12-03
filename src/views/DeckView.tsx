import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpDown,
  BookOpen,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react';
import { ImportExportModal } from '../components/ImportExportModal';
import { WordDrawer } from '../components/WordDrawer';
import { getCircledAccentNumber } from '../components/japanese/PitchAccentBadge';
import { RubyWord } from '../components/japanese/RubyWord';
import { SoundWaveIcon } from '../components/japanese/SoundWaveIcon';
import { speakJapanese, useSpeechState } from '../components/japanese/speech';
import { db } from '../db/database';
import type {
  JLPTLevel,
  UserSettings,
  WordItem,
} from '../types/models';
import {
  JLPT_LEVELS,
  formatNextDueLabel,
  getWordMasteryBucket,
  getWordMasteryPercent,
} from '../utils/analytics';

interface DeckViewProps {
  words: WordItem[];
  settings: UserSettings;
  onDataChanged: () => Promise<void>;
}

type StatusFilter = 'all' | 'new' | 'learning' | 'mastered' | 'starred';

const STATUS_PILLS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部状态' },
  { value: 'new', label: '新词' },
  { value: 'learning', label: '学习中' },
  { value: 'mastered', label: '已掌握' },
  { value: 'starred', label: '仅星标' },
];

export function DeckView({ words, settings, onDataChanged }: DeckViewProps) {
  const speech = useSpeechState();

  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<JLPTLevel | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingWord, setEditingWord] = useState<WordItem | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();

    return words.filter((word) => {
      if (levelFilter !== 'ALL' && word.jlptLevel !== levelFilter) {
        return false;
      }

      if (statusFilter === 'starred') {
        if (!word.isStarred) return false;
      } else if (statusFilter !== 'all') {
        const bucket = getWordMasteryBucket(word);
        if (statusFilter === 'new' && bucket !== 'new') return false;
        if (
          statusFilter === 'learning' &&
          bucket !== 'learning' &&
          bucket !== 'reviewing'
        ) {
          return false;
        }
        if (statusFilter === 'mastered' && bucket !== 'mastered') return false;
      }

      if (q) {
        const matchKanji = word.kanji.toLowerCase().includes(q);
        const matchKana = word.kana.toLowerCase().includes(q);
        const matchMeaning = word.meaning.toLowerCase().includes(q);
        if (!matchKanji && !matchKana && !matchMeaning) return false;
      }

      return true;
    });
  }, [words, query, levelFilter, statusFilter]);

  const hasActiveFilter =
    query.trim().length > 0 || levelFilter !== 'ALL' || statusFilter !== 'all';

  const handleToggleStar = async (word: WordItem) => {
    await db.words.update(word.id, { isStarred: !word.isStarred });
    await onDataChanged();
  };

  const handleSaveWord = async (nextWord: WordItem, isNew: boolean) => {
    if (isNew) {
      await db.words.add(nextWord);
    } else {
      await db.words.put(nextWord);
    }
    await onDataChanged();
  };

  const handleDeleteWord = async (wordId: string) => {
    await db.words.delete(wordId);
    await onDataChanged();
  };

  const resetFilters = () => {
    setQuery('');
    setLevelFilter('ALL');
    setStatusFilter('all');
  };

  return (
    <motion.section
      key="deck-view"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
      className="mx-auto max-w-[960px] space-y-5"
    >
      {/* 顶部工具条 */}
      <div className="washi-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* 模糊搜索框 */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索汉字、假名读音或中文释义…"
              className="w-full rounded-xl border border-border-subtle bg-page py-2.5 pr-9 pl-10 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空搜索词"
                className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* 右侧操作按钮 */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-card px-3.5 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent/45 hover:text-accent"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              导入 / 导出
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingWord(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              新增单词
            </button>
          </div>
        </div>

        {/* 筛选胶囊组 */}
        <div className="flex flex-col gap-2.5 border-t border-border-subtle pt-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {/* JLPT 等级胶囊 */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', ...JLPT_LEVELS] as const).map((lvl) => {
              const active = levelFilter === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`rounded-lg border px-2.5 py-1 font-sans text-xs font-medium transition-colors ${
                    active
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border-subtle bg-page/60 text-muted hover:text-ink'
                  }`}
                >
                  {lvl === 'ALL' ? '全部等级' : lvl}
                </button>
              );
            })}
          </div>

          {/* 掌握状态胶囊 */}
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_PILLS.map((pill) => {
              const active = statusFilter === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => setStatusFilter(pill.value)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? pill.value === 'starred'
                        ? 'border-fsrs-hard/55 bg-fsrs-hard/12 text-fsrs-hard'
                        : 'border-accent bg-accent-soft text-accent'
                      : 'border-border-subtle bg-page/60 text-muted hover:text-ink'
                  }`}
                >
                  {pill.value === 'starred' && (
                    <Star
                      className="h-3 w-3"
                      fill={active ? 'currentColor' : 'none'}
                    />
                  )}
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 结果计数条 */}
      <div className="flex items-center justify-between px-1 text-xs text-muted">
        <span>
          显示{' '}
          <strong className="font-sans text-ink">{filteredWords.length}</strong>{' '}
          / {words.length} 个词条
        </span>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-accent hover:underline"
          >
            重置全部筛选
          </button>
        )}
      </div>

      {/* 词汇列表或友好空状态 */}
      {filteredWords.length === 0 ? (
        <div className="washi-card flex flex-col items-center rounded-2xl px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-muted">
            {statusFilter === 'starred' ? (
              <Star className="h-5 w-5 text-fsrs-hard" strokeWidth={1.7} />
            ) : (
              <BookOpen className="h-5 w-5" strokeWidth={1.7} />
            )}
          </div>
          <h3 className="mt-4 text-sm font-semibold text-ink">
            {statusFilter === 'starred'
              ? '还没有收藏星标词条'
              : '未找到匹配的日语词汇'}
          </h3>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted">
            {statusFilter === 'starred'
              ? '在背词或词库列表中点击星标图标，重点难词会自动归集到这里。'
              : '试试缩短搜索关键词、切换 JLPT 等级，或点击右上角新增自定义词条。'}
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 rounded-xl border border-border-subtle bg-card px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
            >
              清空筛选条件
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredWords.map((word) => {
            const masteryPct = getWordMasteryPercent(word);
            const nextDue = formatNextDueLabel(word);
            const rowSpeechId = `deck-${word.id}`;
            const isSpeaking =
              speech.isSpeaking && speech.activeId === rowSpeechId;

            return (
              <div
                key={word.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setEditingWord(word);
                  setDrawerOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setEditingWord(word);
                    setDrawerOpen(true);
                  }
                }}
                className="washi-card group flex cursor-pointer flex-col gap-3 rounded-xl px-4 py-3.5 transition-colors hover:border-accent/40 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                {/* 左侧：词形 + 声调数字 + 发音按钮 + 释义 */}
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakJapanese(word.kanji, {
                        rate: settings.speechRate,
                        id: rowSpeechId,
                      });
                    }}
                    title="朗读发音"
                    aria-label={`朗读 ${word.kanji}`}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      isSpeaking
                        ? 'border-accent bg-accent text-white'
                        : 'border-border-subtle bg-page text-muted hover:border-accent/45 hover:text-accent'
                    }`}
                  >
                    <SoundWaveIcon playing={isSpeaking} className="h-3.5 w-3.5" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-lg font-semibold text-ink">
                        <RubyWord
                          rubyParts={word.rubyParts}
                          kana={word.kana}
                          mode={settings.furiganaMode}
                        />
                      </span>
                      <span
                        className="font-sans text-xs font-medium text-accent"
                        title={`东京声调 ${word.pitchAccent} 型`}
                      >
                        {getCircledAccentNumber(word.pitchAccent)}
                      </span>
                      <span className="rounded bg-accent-soft px-1.5 py-0.5 font-sans text-[10px] font-semibold text-accent">
                        {word.jlptLevel}
                      </span>
                      <span className="rounded border border-border-subtle bg-page px-1.5 py-0.5 text-[10px] text-muted">
                        {word.pos}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted">
                      {word.meaning}
                    </p>
                  </div>
                </div>

                {/* 右侧：掌握度进度条 + 下次复习时间 + 星标按钮 */}
                <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
                  <div className="w-28 space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-muted">
                      <span className="font-sans">{masteryPct}%</span>
                      <span>{nextDue}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        style={{ width: `${masteryPct}%` }}
                        className={`h-full rounded-full transition-all ${
                          masteryPct >= 85
                            ? 'bg-fsrs-good'
                            : masteryPct > 0
                              ? 'bg-accent'
                              : 'bg-transparent'
                        }`}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleToggleStar(word);
                    }}
                    title={word.isStarred ? '取消星标' : '加入星标'}
                    aria-label={`收藏 ${word.kanji}`}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      word.isStarred
                        ? 'bg-fsrs-hard/12 text-fsrs-hard'
                        : 'text-muted hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <Star
                      className="h-4 w-4"
                      strokeWidth={1.8}
                      fill={word.isStarred ? 'currentColor' : 'none'}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 词条详情/编辑/新增抽屉 */}
      <WordDrawer
        isOpen={drawerOpen}
        word={editingWord}
        furiganaMode={settings.furiganaMode}
        speechRate={settings.speechRate}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveWord}
        onDelete={handleDeleteWord}
      />

      {/* 导入 / 导出弹窗 */}
      <ImportExportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onDataChanged={onDataChanged}
      />
    </motion.section>
  );
}
