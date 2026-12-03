import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Moon, RotateCcw, Sun, Volume2, X } from 'lucide-react';
import { SoundWaveIcon } from './japanese/SoundWaveIcon';
import {
  speakJapanese,
  stopJapaneseSpeech,
  useSpeechState,
} from './japanese/speech';
import type {
  FuriganaMode,
  SpeechRate,
  ThemeMode,
  UserSettings,
} from '../types/models';

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  onClose: () => void;
  onUpdate: (patch: Partial<Omit<UserSettings, 'id'>>) => void;
  onResetProgress: () => Promise<void>;
}

const FURIGANA_OPTIONS: { value: FuriganaMode; label: string; desc: string }[] = [
  { value: 'show', label: '显示振假名', desc: '汉字上方标注读音' },
  { value: 'hide', label: '隐藏振假名', desc: '仅显示汉字，考察认读' },
  { value: 'kanaOnly', label: '仅显示假名', desc: '纯假名听读训练' },
];

const SPEECH_RATE_OPTIONS: SpeechRate[] = [0.75, 1.0, 1.2];
const PREVIEW_SENTENCE = 'こんにちは、今日も一緒に頑張りましょう';

export function SettingsModal({
  isOpen,
  settings,
  onClose,
  onUpdate,
  onResetProgress,
}: SettingsModalProps) {
  const speech = useSpeechState();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  const isPreviewPlaying =
    speech.isSpeaking && speech.activeId === 'settings-preview';

  useEffect(() => {
    if (!isOpen) {
      setConfirmResetOpen(false);
      setResetSuccess(false);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (confirmResetOpen) {
          setConfirmResetOpen(false);
        } else {
          stopJapaneseSpeech();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, confirmResetOpen, onClose]);

  const handleThemeSelect = (theme: ThemeMode) => {
    onUpdate({ theme });
  };

  const handlePreviewSpeech = () => {
    speakJapanese(PREVIEW_SENTENCE, {
      rate: settings.speechRate,
      id: 'settings-preview',
    });
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      await onResetProgress();
      setConfirmResetOpen(false);
      setResetSuccess(true);
      window.setTimeout(() => setResetSuccess(false), 2400);
    } finally {
      setResetting(false);
    }
  };

  const clampedNewLimit = Math.min(50, Math.max(5, settings.dailyNewLimit));

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
        >
          {/* 遮罩层 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              stopJapaneseSpeech();
              onClose();
            }}
            className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
          />

          {/* 弹窗主体 */}
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="washi-card relative z-10 flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl"
          >
            {/* 头部 */}
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
              <div>
                <h2
                  id="settings-modal-title"
                  className="text-base font-semibold text-ink"
                >
                  学习偏好设置
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  所有修改会自动保存至本地 IndexedDB
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopJapaneseSpeech();
                  onClose();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-ink"
                aria-label="关闭设置"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 内容区 */}
            <div className="space-y-5 overflow-y-auto px-5 py-5">
              {/* 每日新词上限（5 ~ 50 词） */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="daily-new-limit"
                    className="text-sm font-medium text-ink"
                  >
                    每日新词目标
                  </label>
                  <span className="font-sans text-sm font-semibold text-accent">
                    {clampedNewLimit} 词 / 天
                  </span>
                </div>
                <input
                  id="daily-new-limit"
                  type="range"
                  min={5}
                  max={50}
                  step={5}
                  value={clampedNewLimit}
                  onChange={(e) =>
                    onUpdate({ dailyNewLimit: Number(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-subtle accent-accent"
                />
                <div className="flex justify-between font-sans text-[11px] text-muted">
                  <span>5</span>
                  <span>20（推荐）</span>
                  <span>35</span>
                  <span>50</span>
                </div>
              </div>

              {/* 默认振假名模式 */}
              <div className="space-y-2">
                <span className="block text-sm font-medium text-ink">
                  默认振假名模式
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {FURIGANA_OPTIONS.map((opt) => {
                    const selected = settings.furiganaMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdate({ furiganaMode: opt.value })}
                        className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          selected
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-border-subtle bg-page/60 text-ink hover:bg-subtle/70'
                        }`}
                      >
                        <div className="text-xs font-semibold">{opt.label}</div>
                        <div className="mt-0.5 text-[10px] leading-snug text-muted">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 自动朗读 + 语速 + 试听日语发音 */}
              <div className="space-y-3 rounded-xl border border-border-subtle bg-page/50 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4 text-muted" strokeWidth={1.8} />
                    <div>
                      <div className="text-sm font-medium text-ink">
                        切卡时自动朗读
                      </div>
                      <div className="text-[11px] text-muted">
                        自动挑选高质量 ja-JP 日语声线
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.autoPlayAudio}
                    onClick={() =>
                      onUpdate({ autoPlayAudio: !settings.autoPlayAudio })
                    }
                    className={`relative h-6 w-11 rounded-full transition-colors ${
                      settings.autoPlayAudio ? 'bg-accent' : 'bg-border-subtle'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        settings.autoPlayAudio ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between border-t border-border-subtle pt-3">
                  <span className="text-xs font-medium text-muted">朗读语速</span>
                  <div className="flex items-center gap-1.5">
                    {SPEECH_RATE_OPTIONS.map((rate) => {
                      const active = settings.speechRate === rate;
                      return (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => onUpdate({ speechRate: rate })}
                          className={`rounded-lg px-2.5 py-1 font-sans text-xs font-medium transition-colors ${
                            active
                              ? 'bg-accent text-white'
                              : 'border border-border-subtle bg-card text-muted hover:text-ink'
                          }`}
                        >
                          {rate === 1.0 ? '1.0x' : `${rate}x`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 试听日语发音按钮 */}
                <div className="border-t border-border-subtle pt-3">
                  <button
                    type="button"
                    onClick={handlePreviewSpeech}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      isPreviewPlaying
                        ? 'border-accent bg-accent text-white'
                        : 'border-border-subtle bg-card text-ink hover:border-accent/50 hover:text-accent'
                    }`}
                  >
                    <SoundWaveIcon
                      playing={isPreviewPlaying}
                      className="h-3.5 w-3.5"
                    />
                    <span>试听日语发音</span>
                  </button>
                </div>
              </div>

              {/* 主题模式 */}
              <div className="space-y-2">
                <span className="block text-sm font-medium text-ink">
                  界面主题
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleThemeSelect('light')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-medium transition-colors ${
                      settings.theme === 'light'
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-page/60 text-muted hover:text-ink'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    和纸浅色
                  </button>
                  <button
                    type="button"
                    onClick={() => handleThemeSelect('dark')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-medium transition-colors ${
                      settings.theme === 'dark'
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-page/60 text-muted hover:text-ink'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    墨夜深色
                  </button>
                </div>
              </div>

              {/* 危险操作区：重置学习进度 */}
              <div className="rounded-xl border border-fsrs-again/30 bg-fsrs-again/6 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-fsrs-again">
                      危险操作区
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      清空全部复习记录与 FSRS 进度，保留词库与个人笔记
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-fsrs-again/45 bg-card px-3 py-1.5 text-xs font-medium text-fsrs-again transition-colors hover:bg-fsrs-again hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    重置学习进度
                  </button>
                </div>
                {resetSuccess && (
                  <p className="mt-2 text-[11px] font-medium text-fsrs-good">
                    学习进度已重置，所有词汇已恢复为初始新词状态。
                  </p>
                )}
              </div>
            </div>
          </motion.div>

          {/* 二次确认弹窗 */}
          <AnimatePresence>
            {confirmResetOpen && (
              <div
                className="fixed inset-0 z-60 flex items-center justify-center p-4"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="reset-confirm-title"
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setConfirmResetOpen(false)}
                  className="absolute inset-0 bg-black/45"
                />

                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 6 }}
                  transition={{ duration: 0.16 }}
                  className="washi-card relative z-10 w-full max-w-sm rounded-2xl p-5"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fsrs-again/12 text-fsrs-again">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div>
                      <h3
                        id="reset-confirm-title"
                        className="text-sm font-semibold text-ink"
                      >
                        确认重置全部学习进度？
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        此操作将永久清除历史打卡热力图、统计记录以及所有单词的 FSRS
                        间隔排期，且无法撤销。建议先在词库页导出 JSON 备份。
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(false)}
                      className="rounded-xl border border-border-subtle px-3.5 py-2 text-xs font-medium text-muted hover:bg-subtle hover:text-ink"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={resetting}
                      onClick={() => void handleConfirmReset()}
                      className="rounded-xl bg-fsrs-again px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {resetting ? '重置中…' : '确认重置'}
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
}
