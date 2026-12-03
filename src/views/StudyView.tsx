import {
  type FormEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Headphones,
  Keyboard,
  Layers,
  PencilLine,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { State } from 'ts-fsrs';
import { PitchAccentBadge } from '../components/japanese/PitchAccentBadge';
import { RubyWord } from '../components/japanese/RubyWord';
import { SoundWaveIcon } from '../components/japanese/SoundWaveIcon';
import {
  speakJapanese,
  stopJapaneseSpeech,
  useSpeechState,
} from '../components/japanese/speech';
import {
  type StudyFilter,
  type StudyMode,
  useStudySession,
} from '../hooks/useStudySession';
import type {
  FuriganaMode,
  ReviewRating,
  UserSettings,
} from '../types/models';

export interface StudyViewProps {
  settings: UserSettings;
  filter: StudyFilter;
  initialMode?: StudyMode;
  onUpdateSettings: (patch: Partial<Omit<UserSettings, 'id'>>) => void;
  onExit: () => void;
}

const FURIGANA_CYCLE: FuriganaMode[] = ['show', 'hide', 'kanaOnly'];

const FURIGANA_META: Record<
  FuriganaMode,
  { short: string; label: string }
> = {
  show: { short: '振', label: '振假名：显示' },
  hide: { short: '漢', label: '振假名：隐藏（悬停可看）' },
  kanaOnly: { short: 'あ', label: '振假名：仅假名' },
};

const MODE_OPTIONS: {
  id: StudyMode;
  label: string;
  icon: typeof Layers;
}[] = [
  { id: 'flashcard', label: '闪卡', icon: Layers },
  { id: 'listening', label: '听音', icon: Headphones },
  { id: 'spelling', label: '拼写', icon: Keyboard },
];

const RATING_BUTTONS: {
  rating: ReviewRating;
  keyHint: string;
  label: string;
  barClass: string;
  hoverClass: string;
  textClass: string;
}[] = [
  {
    rating: 1,
    keyHint: '1',
    label: '重来',
    barClass: 'bg-fsrs-again',
    hoverClass:
      'hover:border-fsrs-again/55 hover:bg-fsrs-again/8 focus-visible:ring-fsrs-again/30',
    textClass: 'text-fsrs-again',
  },
  {
    rating: 2,
    keyHint: '2',
    label: '困难',
    barClass: 'bg-fsrs-hard',
    hoverClass:
      'hover:border-fsrs-hard/55 hover:bg-fsrs-hard/8 focus-visible:ring-fsrs-hard/30',
    textClass: 'text-fsrs-hard',
  },
  {
    rating: 3,
    keyHint: '3',
    label: '良好',
    barClass: 'bg-fsrs-good',
    hoverClass:
      'hover:border-fsrs-good/55 hover:bg-fsrs-good/8 focus-visible:ring-fsrs-good/30',
    textClass: 'text-fsrs-good',
  },
  {
    rating: 4,
    keyHint: '4',
    label: '简单',
    barClass: 'bg-fsrs-easy',
    hoverClass:
      'hover:border-fsrs-easy/55 hover:bg-fsrs-easy/8 focus-visible:ring-fsrs-easy/30',
    textClass: 'text-fsrs-easy',
  },
];

/**
 * 将片假名统一转换为平假名，便于假名拼写模式宽容校验
 */
function normalizeKanaInput(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, '')
    .replace(/[\u30A1-\u30F6]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0x60),
    );
}

/**
 * 渲染带目标词高亮的日语例句
 */
function renderHighlightedSentence(sentence: string, highlight: string) {
  if (!highlight) return sentence;
  const idx = sentence.indexOf(highlight);
  if (idx === -1) return sentence;

  const before = sentence.slice(0, idx);
  const match = sentence.slice(idx, idx + highlight.length);
  const after = sentence.slice(idx + highlight.length);

  return (
    <>
      {before}
      <mark className="rounded-sm bg-accent-soft px-1 py-0.5 font-medium text-accent">
        {match}
      </mark>
      {after}
    </>
  );
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function StudyView({
  settings,
  filter,
  initialMode = 'flashcard',
  onUpdateSettings,
  onExit,
}: StudyViewProps) {
  const {
    isLoading,
    currentWord,
    isComplete,
    stats,
    streakDays,
    todayTotalReviews,
    remainingNewAvailable,
    canUndo,
    intervalPreviews,
    rateCurrentWord,
    undoLastRating,
    toggleStarCurrent,
    updateNoteCurrent,
    addExtraNewWords,
  } = useStudySession({
    dailyNewLimit: settings.dailyNewLimit,
    filter,
  });

  const speech = useSpeechState();

  const [studyMode, setStudyMode] = useState<StudyMode>(initialMode);
  const [isRevealed, setIsRevealed] = useState(false);

  // 假名拼写测试状态
  const [spellingInput, setSpellingInput] = useState('');
  const [spellingResult, setSpellingResult] = useState<
    'idle' | 'correct' | 'wrong'
  >('idle');
  const spellingInputRef = useRef<HTMLInputElement>(null);

  // 助记笔记内联编辑状态
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);

  // 轻提示状态（如撤销反馈）
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 1800);
  }, []);

  useEffect(() => {
    return () => {
      stopJapaneseSpeech();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const currentWordId = currentWord?.id ?? null;

  // 切换卡片时重置展开、拼写和笔记编辑状态，并在开启自动朗读或听音模式时自动发音
  useEffect(() => {
    setIsRevealed(false);
    setSpellingInput('');
    setSpellingResult('idle');
    setIsEditingNote(false);
    setNoteDraft(currentWord?.notes ?? '');

    if (!currentWord) return;

    if (studyMode === 'spelling') {
      const focusTimer = window.setTimeout(() => {
        spellingInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(focusTimer);
    }

    if (settings.autoPlayAudio || studyMode === 'listening') {
      const playTimer = window.setTimeout(() => {
        speakJapanese(currentWord.kanji, {
          rate: settings.speechRate,
          id: `word-${currentWord.id}`,
        });
      }, 120);
      return () => window.clearTimeout(playTimer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWordId, stats.reviewActions, studyMode]);

  const speakCurrentWord = useCallback(() => {
    if (!currentWord) return;
    speakJapanese(currentWord.kanji, {
      rate: settings.speechRate,
      id: `word-${currentWord.id}`,
    });
  }, [currentWord, settings.speechRate]);

  const speakExample = useCallback(
    (index: number) => {
      if (!currentWord) return;
      const ex = currentWord.examples[index];
      if (!ex) return;
      speakJapanese(ex.jp, {
        rate: settings.speechRate,
        id: `example-${currentWord.id}-${index}`,
      });
    },
    [currentWord, settings.speechRate],
  );

  const cycleFuriganaMode = useCallback(() => {
    const idx = FURIGANA_CYCLE.indexOf(settings.furiganaMode);
    const next = FURIGANA_CYCLE[(idx + 1) % FURIGANA_CYCLE.length];
    onUpdateSettings({ furiganaMode: next });
    showToast(FURIGANA_META[next].label);
  }, [settings.furiganaMode, onUpdateSettings, showToast]);

  const handleRate = useCallback(
    async (rating: ReviewRating) => {
      if (!isRevealed || !currentWord) return;
      stopJapaneseSpeech();
      await rateCurrentWord(rating);
    },
    [isRevealed, currentWord, rateCurrentWord],
  );

  const handleUndo = useCallback(async () => {
    if (!canUndo) return;
    stopJapaneseSpeech();
    const ok = await undoLastRating();
    if (ok) {
      setIsRevealed(false);
      showToast('已撤销上一次评分');
    }
  }, [canUndo, undoLastRating, showToast]);

  const handleToggleStar = useCallback(async () => {
    if (!currentWord) return;
    const nextLabel = currentWord.isStarred ? '已取消收藏' : '已加入星标收藏';
    await toggleStarCurrent();
    showToast(nextLabel);
  }, [currentWord, toggleStarCurrent, showToast]);

  const handleSaveNote = useCallback(async () => {
    if (!currentWord) return;
    await updateNoteCurrent(noteDraft);
    setIsEditingNote(false);
    setNoteSavedFlash(true);
    window.setTimeout(() => setNoteSavedFlash(false), 1400);
  }, [currentWord, noteDraft, updateNoteCurrent]);

  const handleSpellingSubmit = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      if (!currentWord) return;

      const normalized = normalizeKanaInput(spellingInput);
      if (!normalized) {
        setIsRevealed(true);
        return;
      }

      const isCorrect = normalized === normalizeKanaInput(currentWord.kana);
      setSpellingResult(isCorrect ? 'correct' : 'wrong');
      setIsRevealed(true);

      // 校验后自动移出输入框焦点，让用户紧接着就能按 1-4 评分
      spellingInputRef.current?.blur();

      if (settings.autoPlayAudio) {
        speakJapanese(currentWord.kanji, {
          rate: settings.speechRate,
          id: `word-${currentWord.id}`,
        });
      }
    },
    [currentWord, spellingInput, settings.autoPlayAudio, settings.speechRate],
  );

  const handleCardSurfaceClick = (event: MouseEvent<HTMLDivElement>) => {
    if (isRevealed) return;
    if (studyMode === 'spelling') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, a, [data-no-reveal="true"]')) {
      return;
    }
    setIsRevealed(true);
  };

  // 全键盘快捷键支持（WaniKani 流畅无鼠标体验）
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;
      if (isLoading) return;

      const key = event.key;

      if (key === 'z' || key === 'Z') {
        if (canUndo) {
          event.preventDefault();
          void handleUndo();
        }
        return;
      }

      if (!currentWord || isComplete) return;

      if (key === ' ' || key === 'Enter') {
        if (!isRevealed) {
          event.preventDefault();
          setIsRevealed(true);
        }
        return;
      }

      if (isRevealed && (key === '1' || key === '2' || key === '3' || key === '4')) {
        event.preventDefault();
        void handleRate(Number(key) as ReviewRating);
        return;
      }

      if (key === 'r' || key === 'R') {
        event.preventDefault();
        speakCurrentWord();
        return;
      }

      if (key === 'e' || key === 'E') {
        event.preventDefault();
        speakExample(0);
        return;
      }

      if (key === 'f' || key === 'F') {
        event.preventDefault();
        cycleFuriganaMode();
        return;
      }

      if (key === 's' || key === 'S') {
        event.preventDefault();
        void handleToggleStar();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isLoading,
    currentWord,
    isComplete,
    isRevealed,
    canUndo,
    handleRate,
    handleUndo,
    speakCurrentWord,
    speakExample,
    cycleFuriganaMode,
    handleToggleStar,
  ]);

  const progressPercent =
    stats.totalCards > 0
      ? Math.min(100, Math.round((stats.completedCards / stats.totalCards) * 100))
      : 100;

  const accuracyPercent =
    stats.reviewActions > 0
      ? Math.round((stats.correctActions / stats.reviewActions) * 100)
      : 100;

  const activeFilterBadge =
    filter.starredOnly
      ? '★ 星标难词'
      : filter.jlptLevel && filter.jlptLevel !== 'ALL'
        ? `${filter.jlptLevel} 专项`
        : null;

  const isWordSpeaking =
    speech.isSpeaking && speech.activeId === `word-${currentWord?.id}`;

  const handleExit = () => {
    stopJapaneseSpeech();
    onExit();
  };

  const handleAddMore = async () => {
    const added = await addExtraNewWords(10);
    if (added > 0) {
      showToast(`已追加 ${added} 个新词`);
    } else {
      showToast('当前筛选范围内已无更多新词');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-page text-ink">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[680px] flex-col px-4 py-3.5 sm:px-6 sm:py-6">
        {/* 顶部极简控制栏 */}
        <header className="flex items-center justify-between gap-2 pb-3 sm:gap-3 sm:pb-4">
          {/* 左侧：返回首页 */}
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
            <span className="hidden sm:inline">返回首页</span>
          </button>

          {/* 中间：细长进度条与计数 */}
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1 sm:px-4">
            <div className="flex w-full max-w-[260px] items-center justify-between text-[11px] text-muted">
              <span className="font-sans font-medium text-ink">
                {stats.completedCards} / {stats.totalCards}
              </span>
              {activeFilterBadge ? (
                <span className="rounded bg-accent-soft px-1.5 py-0.2 text-[10px] font-medium text-accent">
                  {activeFilterBadge}
                </span>
              ) : (
                <span className="font-sans">{progressPercent}%</span>
              )}
            </div>
            <div className="h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-subtle">
              <motion.div
                className="h-full rounded-full bg-accent"
                initial={false}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              />
            </div>
          </div>

          {/* 右侧：快捷工具栏 */}
          <div className="flex shrink-0 items-center gap-1">
            {/* 振假名模式循环切换 */}
            <button
              type="button"
              onClick={cycleFuriganaMode}
              title={`${FURIGANA_META[settings.furiganaMode].label}（快捷键 F）`}
              className="flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg border border-border-subtle bg-card px-2 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent"
            >
              {settings.furiganaMode === 'hide' ? (
                <EyeOff className="h-3.5 w-3.5 text-muted" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-accent" />
              )}
              <span lang="ja" className="jp-text text-[11px]">
                {FURIGANA_META[settings.furiganaMode].short}
              </span>
            </button>

            {/* 学习模式切换（闪卡 / 听音 / 拼写） */}
            <div
              className="hidden items-center rounded-lg border border-border-subtle bg-card p-0.5 sm:flex"
              role="group"
              aria-label="学习模式"
            >
              {MODE_OPTIONS.map(({ id, label, icon: Icon }) => {
                const active = studyMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStudyMode(id)}
                    title={`切换至${label}模式`}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-accent-soft text-accent'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3 w-3" strokeWidth={1.9} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* 移动端紧凑模式切换按钮 */}
            <button
              type="button"
              onClick={() => {
                const idx = MODE_OPTIONS.findIndex((m) => m.id === studyMode);
                const next = MODE_OPTIONS[(idx + 1) % MODE_OPTIONS.length];
                setStudyMode(next.id);
                showToast(`已切换至${next.label}模式`);
              }}
              title="切换学习模式"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-card text-muted transition-colors hover:text-ink sm:hidden"
            >
              {studyMode === 'flashcard' ? (
                <Layers className="h-3.5 w-3.5" />
              ) : studyMode === 'listening' ? (
                <Headphones className="h-3.5 w-3.5" />
              ) : (
                <Keyboard className="h-3.5 w-3.5" />
              )}
            </button>

            {/* 自动发音开关 */}
            <button
              type="button"
              onClick={() => {
                const next = !settings.autoPlayAudio;
                onUpdateSettings({ autoPlayAudio: next });
                showToast(next ? '已开启自动朗读' : '已关闭自动朗读');
              }}
              title={settings.autoPlayAudio ? '自动发音：开启' : '自动发音：关闭'}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                settings.autoPlayAudio
                  ? 'border-border-subtle bg-card text-accent hover:border-accent/40'
                  : 'border-border-subtle bg-card text-muted hover:text-ink'
              }`}
              aria-label="切换自动发音"
            >
              {settings.autoPlayAudio ? (
                <Volume2 className="h-3.5 w-3.5" strokeWidth={1.9} />
              ) : (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={1.9} />
              )}
            </button>

            {/* 撤销上一次评分 */}
            <button
              type="button"
              disabled={!canUndo}
              onClick={() => void handleUndo()}
              title="撤销上一次评分（快捷键 Z）"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-card text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
              aria-label="撤销上一次评分"
            >
              <Undo2 className="h-3.5 w-3.5" strokeWidth={1.9} />
            </button>
          </div>
        </header>

        {/* 轻提示浮层 */}
        <div className="relative h-0">
          <AnimatePresence>
            {toastMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2 rounded-full border border-border-subtle bg-card px-3.5 py-1.5 text-xs font-medium text-ink shadow-md"
              >
                {toastMessage}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 主内容区 */}
        <main
          className={`flex flex-1 flex-col justify-center py-2 ${
            !isComplete && !isLoading ? 'pb-28 sm:pb-2' : ''
          }`}
        >
          {isLoading ? (
            <div className="washi-card flex items-center justify-center rounded-2xl py-24 text-sm text-muted">
              正在准备今日 FSRS 学习队列…
            </div>
          ) : isComplete ? (
            /* ==================== 结算完成页 ==================== */
            <motion.div
              key="complete"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="washi-card rounded-2xl p-7 text-center sm:p-10"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-fsrs-good/12 text-fsrs-good">
                <CheckCircle2 className="h-6 w-6" strokeWidth={1.9} />
              </div>

              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
                {stats.reviewActions > 0
                  ? '今日学习任务已完成'
                  : '当前暂无待复习词汇'}
              </h1>
              <p className="mt-1.5 text-sm text-muted">
                {stats.reviewActions > 0
                  ? '每一次安静的重复，都会在记忆曲线里留下回响。'
                  : '本筛选范围内的到期词与今日新词配额均已清空。'}
              </p>

              {/* 三项核心指标 */}
              <div className="mt-7 grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-border-subtle bg-page/75 px-3 py-4">
                  <div className="flex items-center justify-center gap-1 text-[11px] text-muted">
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    今日学习总数
                  </div>
                  <div className="mt-1.5 font-sans text-2xl font-semibold text-ink">
                    {todayTotalReviews}
                  </div>
                </div>

                <div className="rounded-xl border border-border-subtle bg-page/75 px-3 py-4">
                  <div className="flex items-center justify-center gap-1 text-[11px] text-muted">
                    <Target className="h-3.5 w-3.5 text-fsrs-good" />
                    记忆正确率
                  </div>
                  <div className="mt-1.5 font-sans text-2xl font-semibold text-ink">
                    {accuracyPercent}%
                  </div>
                </div>

                <div className="rounded-xl border border-border-subtle bg-page/75 px-3 py-4">
                  <div className="flex items-center justify-center gap-1 text-[11px] text-muted">
                    <Flame className="h-3.5 w-3.5 text-fsrs-hard" />
                    连续打卡
                  </div>
                  <div className="mt-1.5 font-sans text-2xl font-semibold text-ink">
                    {streakDays}
                    <span className="ml-0.5 text-xs font-normal text-muted">
                      天
                    </span>
                  </div>
                </div>
              </div>

              {/* 底部操作按钮 */}
              <div className="mt-8 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  disabled={remainingNewAvailable === 0}
                  onClick={() => void handleAddMore()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Plus className="h-4 w-4" />
                  {remainingNewAvailable > 0
                    ? `再加学 ${Math.min(10, remainingNewAvailable)} 个新词`
                    : '词库新词已全部学完'}
                </button>

                <button
                  type="button"
                  onClick={handleExit}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-card px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
                >
                  返回首页
                </button>
              </div>
            </motion.div>
          ) : currentWord ? (
            /* ==================== 核心学习卡片 ==================== */
            <div className="flex flex-col gap-5">
              <AnimatePresence mode="wait" initial={false}>
                <motion.article
                  key={`${currentWord.id}-${stats.reviewActions}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  onClick={handleCardSurfaceClick}
                  className={`washi-card rounded-2xl p-6 sm:p-9 ${
                    !isRevealed && studyMode !== 'spelling'
                      ? 'cursor-pointer'
                      : ''
                  }`}
                >
                  {/* 卡片顶部标签 + 收藏星标 */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-accent-soft px-2 py-0.5 font-sans text-[11px] font-semibold text-accent">
                        {currentWord.jlptLevel}
                      </span>
                      <span className="rounded-md border border-border-subtle bg-page px-2 py-0.5 text-[11px] text-muted">
                        {currentWord.pos}
                      </span>
                      <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-muted">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            currentWord.fsrsCard.state === State.New
                              ? 'bg-accent'
                              : currentWord.fsrsCard.state === State.Relearning
                                ? 'bg-fsrs-again'
                                : 'bg-fsrs-good'
                          }`}
                        />
                        {currentWord.fsrsCard.state === State.New
                          ? '新词'
                          : currentWord.fsrsCard.state === State.Relearning
                            ? '重学'
                            : '复习'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleStar()}
                      title={
                        currentWord.isStarred
                          ? '取消星标收藏（快捷键 S）'
                          : '加入星标收藏（快捷键 S）'
                      }
                      aria-label="切换星标收藏"
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                        currentWord.isStarred
                          ? 'bg-fsrs-hard/12 text-fsrs-hard'
                          : 'text-muted hover:bg-subtle hover:text-ink'
                      }`}
                    >
                      <Star
                        className="h-4 w-4"
                        strokeWidth={1.8}
                        fill={currentWord.isStarred ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  {/* ==================== 卡片正面区域 ==================== */}
                  <div className="flex flex-col items-center pt-7 pb-5 text-center sm:pt-9 sm:pb-6">
                    {studyMode === 'listening' && !isRevealed ? (
                      /* 听音辨词模式 · 正面仅显示音频波形大按钮 */
                      <div className="flex flex-col items-center py-4">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={speakCurrentWord}
                          aria-label="播放单词发音"
                          className={`relative flex h-24 w-24 items-center justify-center rounded-full border transition-all ${
                            isWordSpeaking
                              ? 'border-accent bg-accent text-white shadow-lg shadow-accent/20'
                              : 'border-border-subtle bg-page text-accent hover:border-accent/50 hover:bg-accent-soft'
                          }`}
                        >
                          {isWordSpeaking && (
                            <motion.span
                              className="absolute inset-0 rounded-full border-2 border-accent"
                              initial={{ scale: 1, opacity: 0.55 }}
                              animate={{ scale: 1.32, opacity: 0 }}
                              transition={{
                                duration: 1.1,
                                repeat: Infinity,
                                ease: 'easeOut',
                              }}
                            />
                          )}
                          <SoundWaveIcon
                            playing={isWordSpeaking}
                            className="h-8 w-8"
                          />
                        </motion.button>

                        <p className="mt-5 text-xs text-muted">
                          听音辨词 · 按{' '}
                          <kbd className="rounded border border-border-subtle bg-page px-1.5 py-0.5 font-sans text-[10px] text-ink">
                            R
                          </kbd>{' '}
                          重播，按{' '}
                          <kbd className="rounded border border-border-subtle bg-page px-1.5 py-0.5 font-sans text-[10px] text-ink">
                            Space
                          </kbd>{' '}
                          揭晓词形
                        </p>
                      </div>
                    ) : (
                      /* 闪卡模式 / 听音翻面后 / 拼写模式正面 */
                      <>
                        <div className="text-[42px] font-bold tracking-wide text-ink sm:text-[48px]">
                          {studyMode === 'spelling' && !isRevealed ? (
                            currentWord.kanji === currentWord.kana ? (
                              <span className="text-2xl font-medium text-muted">
                                请输入对应假名
                              </span>
                            ) : (
                              <RubyWord
                                rubyParts={currentWord.rubyParts}
                                kana={currentWord.kana}
                                mode="hide"
                              />
                            )
                          ) : (
                            <RubyWord
                              rubyParts={currentWord.rubyParts}
                              kana={currentWord.kana}
                              mode={settings.furiganaMode}
                            />
                          )}
                        </div>

                        {/* 拼写模式未翻面时展示中文提示 + 假名输入框 */}
                        {studyMode === 'spelling' && !isRevealed ? (
                          <div
                            className="mt-4 flex w-full max-w-sm flex-col items-center gap-4"
                            data-no-reveal="true"
                          >
                            <p className="text-base font-medium text-muted">
                              {currentWord.meaning}
                            </p>

                            <form
                              onSubmit={handleSpellingSubmit}
                              className="flex w-full items-center gap-2"
                            >
                              <input
                                ref={spellingInputRef}
                                type="text"
                                lang="ja"
                                value={spellingInput}
                                onChange={(e) => setSpellingInput(e.target.value)}
                                placeholder="输入平假名读音，Enter 校验"
                                autoComplete="off"
                                autoCapitalize="off"
                                spellCheck={false}
                                className="jp-text flex-1 rounded-xl border border-border-subtle bg-page px-3.5 py-2.5 text-center text-base text-ink placeholder:text-muted/65 focus:border-accent focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="shrink-0 rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                              >
                                校验
                              </button>
                            </form>
                          </div>
                        ) : (
                          /* 声调折线 + 圆润发音按钮 */
                          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                            <PitchAccentBadge
                              kana={currentWord.kana}
                              pitchAccent={currentWord.pitchAccent}
                            />

                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={speakCurrentWord}
                              title="朗读单词（快捷键 R）"
                              aria-label="朗读当前单词"
                              className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                                isWordSpeaking
                                  ? 'border-accent bg-accent text-white'
                                  : 'border-border-subtle bg-page text-muted hover:border-accent/45 hover:text-accent'
                              }`}
                            >
                              <SoundWaveIcon
                                playing={isWordSpeaking}
                                className="h-4 w-4"
                              />
                            </motion.button>
                          </div>
                        )}

                        {/* 拼写模式校验反馈条 */}
                        {studyMode === 'spelling' &&
                          isRevealed &&
                          spellingResult !== 'idle' && (
                            <div
                              className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                                spellingResult === 'correct'
                                  ? 'bg-fsrs-good/12 text-fsrs-good'
                                  : 'bg-fsrs-again/12 text-fsrs-again'
                              }`}
                            >
                              {spellingResult === 'correct' ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  拼写正确 · {currentWord.kana}
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  你的输入「{spellingInput}」→ 正确读音：
                                  <span lang="ja" className="jp-text font-semibold">
                                    {currentWord.kana}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                      </>
                    )}
                  </div>

                  {/* ==================== 卡片背面展开区域（180ms 优雅淡入下滑） ==================== */}
                  <AnimatePresence initial={false}>
                    {isRevealed && (
                      <motion.div
                        key="answer-panel"
                        initial={{ opacity: 0, height: 0, y: -6 }}
                        animate={{ opacity: 1, height: 'auto', y: 0 }}
                        exit={{ opacity: 0, height: 0, y: -4 }}
                        transition={{
                          duration: 0.18,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-5 border-t border-border-subtle pt-6">
                          {/* 中文释义 */}
                          <div className="text-center">
                            <p className="text-xl font-semibold tracking-tight text-ink sm:text-[22px]">
                              {currentWord.meaning}
                            </p>
                          </div>

                          {/* 动词常用变形横向胶囊条 */}
                          {currentWord.conjugations && (
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              {[
                                {
                                  label: 'ます形',
                                  value: currentWord.conjugations.masu,
                                },
                                {
                                  label: 'て形',
                                  value: currentWord.conjugations.te,
                                },
                                {
                                  label: 'ない形',
                                  value: currentWord.conjugations.nai,
                                },
                                {
                                  label: '可能形',
                                  value: currentWord.conjugations.potential,
                                },
                              ]
                                .filter((item) => Boolean(item.value))
                                .map((item) => (
                                  <span
                                    key={item.label}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-page/80 px-3 py-1 text-xs"
                                  >
                                    <span className="text-[11px] text-muted">
                                      {item.label}
                                    </span>
                                    <span
                                      lang="ja"
                                      className="jp-text font-medium text-ink"
                                    >
                                      {item.value}
                                    </span>
                                  </span>
                                ))}
                            </div>
                          )}

                          {/* 地道例句块（浅色底纹 + 高亮目标词 + 独立朗读按钮） */}
                          {currentWord.examples.length > 0 && (
                            <div className="space-y-2.5">
                              {currentWord.examples.map((ex, idx) => {
                                const exSpeaking =
                                  speech.isSpeaking &&
                                  speech.activeId ===
                                    `example-${currentWord.id}-${idx}`;
                                return (
                                  <div
                                    key={`${currentWord.id}-ex-${idx}`}
                                    className="flex items-start justify-between gap-3 rounded-xl border border-border-subtle bg-page/75 px-4 py-3.5"
                                  >
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <p
                                        lang="ja"
                                        className="jp-text text-[15px] leading-relaxed text-ink"
                                      >
                                        {renderHighlightedSentence(
                                          ex.jp,
                                          ex.highlight,
                                        )}
                                      </p>
                                      {ex.kanaHint &&
                                        settings.furiganaMode !== 'hide' && (
                                          <p
                                            lang="ja"
                                            className="jp-text text-[11px] leading-relaxed text-muted/80"
                                          >
                                            {ex.kanaHint}
                                          </p>
                                        )}
                                      <p className="text-xs leading-relaxed text-muted">
                                        {ex.cn}
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => speakExample(idx)}
                                      title={
                                        idx === 0
                                          ? '朗读例句（快捷键 E）'
                                          : '朗读例句'
                                      }
                                      aria-label="朗读例句"
                                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                        exSpeaking
                                          ? 'border-accent bg-accent text-white'
                                          : 'border-border-subtle bg-card text-muted hover:border-accent/45 hover:text-accent'
                                      }`}
                                    >
                                      <SoundWaveIcon
                                        playing={exSpeaking}
                                        className="h-3.5 w-3.5"
                                      />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* 可点击编辑的个人助记笔记框 */}
                          <div className="rounded-xl border border-dashed border-border-subtle bg-page/45 px-4 py-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
                                <PencilLine className="h-3 w-3" />
                                助记笔记
                              </span>
                              {noteSavedFlash && (
                                <span className="text-[11px] text-fsrs-good">
                                  已保存至本地
                                </span>
                              )}
                            </div>

                            {isEditingNote ? (
                              <div className="mt-2 space-y-2">
                                <textarea
                                  rows={2}
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (
                                      (e.metaKey || e.ctrlKey) &&
                                      e.key === 'Enter'
                                    ) {
                                      e.preventDefault();
                                      void handleSaveNote();
                                    } else if (e.key === 'Escape') {
                                      setNoteDraft(currentWord.notes ?? '');
                                      setIsEditingNote(false);
                                    }
                                  }}
                                  autoFocus
                                  placeholder="写下你的记忆联想、易混词对比或用法备忘…"
                                  className="w-full resize-none rounded-lg border border-border-subtle bg-card px-3 py-2 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNoteDraft(currentWord.notes ?? '');
                                      setIsEditingNote(false);
                                    }}
                                    className="rounded-lg px-2.5 py-1 text-xs text-muted hover:bg-subtle hover:text-ink"
                                  >
                                    取消
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveNote()}
                                    className="rounded-lg bg-accent px-3 py-1 text-xs font-medium text-white hover:bg-accent-hover"
                                  >
                                    保存笔记
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setNoteDraft(currentWord.notes ?? '');
                                  setIsEditingNote(true);
                                }}
                                className="mt-1.5 block w-full text-left text-xs leading-relaxed text-muted transition-colors hover:text-ink"
                              >
                                {currentWord.notes?.trim()
                                  ? currentWord.notes
                                  : '点击添加个人助记笔记或联想提示…'}
                              </button>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              </AnimatePresence>

              {/* ==================== 底部操作栏（手机端固定于安全区，按钮高度 >= 52px） ==================== */}
              <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-page/95 px-4 pt-3 backdrop-blur-md sm:static sm:border-t-0 sm:bg-transparent sm:p-0 sm:pt-1 sm:backdrop-blur-none">
                <div className="mx-auto max-w-[680px]">
                  {!isRevealed ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.99 }}
                      onClick={() => setIsRevealed(true)}
                      className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-accent py-3.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
                    >
                      <span>显示答案</span>
                      <kbd className="hidden rounded-md bg-white/18 px-2 py-0.5 font-sans text-[11px] font-medium text-white/95 sm:inline">
                        Space
                      </kbd>
                    </motion.button>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16 }}
                      className="grid grid-cols-4 gap-2 sm:gap-2.5"
                    >
                      {RATING_BUTTONS.map((btn) => (
                        <motion.button
                          key={btn.rating}
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => void handleRate(btn.rating)}
                          className={`group relative flex min-h-[56px] flex-col items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-card px-1.5 py-2.5 text-center transition-colors focus:outline-none focus-visible:ring-2 sm:px-2 sm:py-3 ${btn.hoverClass}`}
                        >
                          <span
                            className={`absolute inset-x-0 top-0 h-[3px] ${btn.barClass} opacity-85`}
                          />
                          <div className="flex items-center gap-1">
                            <kbd className="hidden rounded border border-border-subtle bg-page px-1 py-0.2 font-sans text-[10px] text-muted sm:inline">
                              {btn.keyHint}
                            </kbd>
                            <span
                              className={`text-sm font-semibold ${btn.textClass}`}
                            >
                              {btn.label}
                            </span>
                          </div>
                          <span className="mt-0.5 font-sans text-[11px] leading-tight text-muted">
                            {intervalPreviews?.[btn.rating] ?? '—'}
                          </span>
                        </motion.button>
                      ))}
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </main>

        {/* 底部极简键盘快捷键提示条 */}
        {!isComplete && !isLoading && (
          <footer className="hidden pt-4 text-center text-[11px] text-muted/80 sm:block">
            <span className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <span>
                <kbd className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] text-ink">
                  Space
                </kbd>{' '}
                显示答案
              </span>
              <span>
                <kbd className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] text-ink">
                  1-4
                </kbd>{' '}
                评分
              </span>
              <span>
                <kbd className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] text-ink">
                  R
                </kbd>{' '}
                读单词
              </span>
              <span>
                <kbd className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] text-ink">
                  E
                </kbd>{' '}
                读例句
              </span>
              <span>
                <kbd className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] text-ink">
                  F
                </kbd>{' '}
                假名
              </span>
              <span>
                <kbd className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] text-ink">
                  S
                </kbd>{' '}
                收藏
              </span>
              <span>
                <kbd className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] text-ink">
                  Z
                </kbd>{' '}
                撤销
              </span>
            </span>
          </footer>
        )}
      </div>
    </div>
  );
}
