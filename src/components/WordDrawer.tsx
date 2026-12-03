import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Star, Trash2, X } from 'lucide-react';
import { createEmptyCard } from 'ts-fsrs';
import { PitchAccentBadge } from './japanese/PitchAccentBadge';
import { RubyWord } from './japanese/RubyWord';
import { SoundWaveIcon } from './japanese/SoundWaveIcon';
import { speakJapanese, useSpeechState } from './japanese/speech';
import type {
  FuriganaMode,
  JLPTLevel,
  SpeechRate,
  WordItem,
} from '../types/models';
import { JLPT_LEVELS, formatNextDueLabel } from '../utils/analytics';
import { inferRubyParts } from '../utils/importExport';

interface WordDrawerProps {
  isOpen: boolean;
  word: WordItem | null; // null 表示新建词条
  furiganaMode: FuriganaMode;
  speechRate: SpeechRate;
  onClose: () => void;
  onSave: (word: WordItem, isNew: boolean) => Promise<void>;
  onDelete: (wordId: string) => Promise<void>;
}

const POS_SUGGESTIONS = [
  '名词',
  '五段・他动词',
  '五段・自动词',
  '一段・他动词',
  '一段・自动词',
  '名词・サ变动词',
  'い形容词',
  'な形容词',
  '副词',
];

export function WordDrawer({
  isOpen,
  word,
  furiganaMode,
  speechRate,
  onClose,
  onSave,
  onDelete,
}: WordDrawerProps) {
  const isNew = word === null;
  const speech = useSpeechState();

  const [kanji, setKanji] = useState('');
  const [kana, setKana] = useState('');
  const [pitchAccent, setPitchAccent] = useState(0);
  const [pos, setPos] = useState('名词');
  const [jlptLevel, setJlptLevel] = useState<JLPTLevel>('N4');
  const [meaning, setMeaning] = useState('');
  const [exampleJp, setExampleJp] = useState('');
  const [exampleCn, setExampleCn] = useState('');
  const [masu, setMasu] = useState('');
  const [te, setTe] = useState('');
  const [nai, setNai] = useState('');
  const [potential, setPotential] = useState('');
  const [notes, setNotes] = useState('');
  const [isStarred, setIsStarred] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setErrorMsg(null);

    if (word) {
      setKanji(word.kanji);
      setKana(word.kana);
      setPitchAccent(word.pitchAccent);
      setPos(word.pos);
      setJlptLevel(word.jlptLevel);
      setMeaning(word.meaning);
      setExampleJp(word.examples[0]?.jp ?? '');
      setExampleCn(word.examples[0]?.cn ?? '');
      setMasu(word.conjugations?.masu ?? '');
      setTe(word.conjugations?.te ?? '');
      setNai(word.conjugations?.nai ?? '');
      setPotential(word.conjugations?.potential ?? '');
      setNotes(word.notes ?? '');
      setIsStarred(word.isStarred);
    } else {
      setKanji('');
      setKana('');
      setPitchAccent(0);
      setPos('名词');
      setJlptLevel('N4');
      setMeaning('');
      setExampleJp('');
      setExampleCn('');
      setMasu('');
      setTe('');
      setNai('');
      setPotential('');
      setNotes('');
      setIsStarred(false);
    }
  }, [isOpen, word]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const previewRubyParts = useMemo(() => {
    const trimmedKanji = kanji.trim();
    const trimmedKana = kana.trim() || trimmedKanji;
    if (
      word &&
      trimmedKanji === word.kanji &&
      trimmedKana === word.kana &&
      word.rubyParts.length > 0
    ) {
      return word.rubyParts;
    }
    return inferRubyParts(trimmedKanji, trimmedKana);
  }, [word, kanji, kana]);

  const isVerb = pos.includes('动词') && !pos.includes('名词');
  const isCustomWord = word ? !word.id.startsWith('km-') : false;
  const speakId = `drawer-${word?.id ?? 'new'}`;
  const isSpeaking = speech.isSpeaking && speech.activeId === speakId;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanKanji = kanji.trim();
    const cleanKana = kana.trim() || cleanKanji;
    const cleanMeaning = meaning.trim();

    if (!cleanKanji || !cleanMeaning) {
      setErrorMsg('请至少填写单词（汉字/假名）与中文释义');
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const firstExJp = exampleJp.trim();
      const firstExCn = exampleCn.trim();
      const extraExamples = word ? word.examples.slice(1) : [];
      const nextExamples = firstExJp
        ? [
            {
              jp: firstExJp,
              kanaHint: word?.examples[0]?.jp === firstExJp
                ? word.examples[0].kanaHint
                : undefined,
              cn: firstExCn,
              highlight: firstExJp.includes(cleanKanji)
                ? cleanKanji
                : firstExJp.includes(cleanKana)
                  ? cleanKana
                  : cleanKanji,
            },
            ...extraExamples,
          ]
        : extraExamples;

      const hasConjugation = Boolean(
        masu.trim() || te.trim() || nai.trim() || potential.trim(),
      );

      const nextWord: WordItem = {
        id: word?.id ?? `custom-${Date.now()}`,
        kanji: cleanKanji,
        kana: cleanKana,
        rubyParts: previewRubyParts,
        pitchAccent: Math.max(0, Math.floor(pitchAccent)),
        pos: pos.trim() || '名词',
        meaning: cleanMeaning,
        jlptLevel,
        examples: nextExamples,
        conjugations: hasConjugation
          ? {
              masu: masu.trim() || undefined,
              te: te.trim() || undefined,
              nai: nai.trim() || undefined,
              potential: potential.trim() || undefined,
            }
          : undefined,
        notes: notes.trim() || undefined,
        isStarred,
        fsrsCard: word?.fsrsCard ?? createEmptyCard(new Date()),
      };

      await onSave(nextWord, isNew);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="word-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border-subtle bg-card shadow-2xl"
          >
            {/* 头部 */}
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
              <div>
                <h2
                  id="word-drawer-title"
                  className="text-base font-semibold text-ink"
                >
                  {isNew ? '新增自定义单词' : '词条详情与编辑'}
                </h2>
                {word && (
                  <p className="mt-0.5 text-[11px] text-muted">
                    复习次数 {word.fsrsCard.reps} · 下次复习：
                    {formatNextDueLabel(word)}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsStarred((s) => !s)}
                  title={isStarred ? '取消星标' : '加入星标'}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    isStarred
                      ? 'bg-fsrs-hard/12 text-fsrs-hard'
                      : 'text-muted hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <Star
                    className="h-4 w-4"
                    fill={isStarred ? 'currentColor' : 'none'}
                  />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭抽屉"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 表单主体 */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="flex-1 space-y-5 overflow-y-auto px-5 py-5"
            >
              {/* 实时排印与声调预览卡 */}
              <div className="flex flex-col items-center rounded-2xl border border-border-subtle bg-page/70 px-4 py-5 text-center">
                <div className="text-3xl font-bold text-ink">
                  {kanji.trim() ? (
                    <RubyWord
                      rubyParts={previewRubyParts}
                      kana={kana.trim() || kanji.trim()}
                      mode={furiganaMode === 'hide' ? 'show' : furiganaMode}
                    />
                  ) : (
                    <span className="text-lg font-normal text-muted/60">
                      词条实时预览
                    </span>
                  )}
                </div>
                {(kana.trim() || kanji.trim()) && (
                  <div className="mt-3 flex items-center gap-2">
                    <PitchAccentBadge
                      kana={kana.trim() || kanji.trim()}
                      pitchAccent={pitchAccent}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        speakJapanese(kanji.trim() || kana.trim(), {
                          rate: speechRate,
                          id: speakId,
                        })
                      }
                      aria-label="试听发音"
                      className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                        isSpeaking
                          ? 'border-accent bg-accent text-white'
                          : 'border-border-subtle bg-card text-muted hover:text-accent'
                      }`}
                    >
                      <SoundWaveIcon playing={isSpeaking} className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-fsrs-again/40 bg-fsrs-again/10 px-3.5 py-2 text-xs text-fsrs-again">
                  {errorMsg}
                </div>
              )}

              {/* 基础词形与读音 */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">
                    单词写法（汉字/假名）*
                  </span>
                  <input
                    type="text"
                    lang="ja"
                    required
                    value={kanji}
                    onChange={(e) => setKanji(e.target.value)}
                    placeholder="例如：散歩"
                    className="jp-text w-full rounded-xl border border-border-subtle bg-page px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">
                    假名读音 *
                  </span>
                  <input
                    type="text"
                    lang="ja"
                    value={kana}
                    onChange={(e) => setKana(e.target.value)}
                    placeholder="例如：さんぽ"
                    className="jp-text w-full rounded-xl border border-border-subtle bg-page px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </label>
              </div>

              {/* 等级、声调与词性 */}
              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">JLPT 等级</span>
                  <select
                    value={jlptLevel}
                    onChange={(e) => setJlptLevel(e.target.value as JLPTLevel)}
                    className="w-full rounded-xl border border-border-subtle bg-page px-3 py-2 font-sans text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {JLPT_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">东京声调</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={pitchAccent}
                    onChange={(e) =>
                      setPitchAccent(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-xl border border-border-subtle bg-page px-3 py-2 font-sans text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">词性</span>
                  <input
                    type="text"
                    list="kotomemo-pos-list"
                    value={pos}
                    onChange={(e) => setPos(e.target.value)}
                    className="w-full rounded-xl border border-border-subtle bg-page px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                  <datalist id="kotomemo-pos-list">
                    {POS_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </label>
              </div>

              {/* 中文释义 */}
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">中文释义 *</span>
                <input
                  type="text"
                  required
                  value={meaning}
                  onChange={(e) => setMeaning(e.target.value)}
                  placeholder="例如：散步，溜达"
                  className="w-full rounded-xl border border-border-subtle bg-page px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </label>

              {/* 例句编辑 */}
              <div className="space-y-2.5 rounded-xl border border-border-subtle bg-page/55 p-3.5">
                <span className="block text-xs font-medium text-muted">
                  代表例句（可选）
                </span>
                <input
                  type="text"
                  lang="ja"
                  value={exampleJp}
                  onChange={(e) => setExampleJp(e.target.value)}
                  placeholder="日语例句，如：夕方、公園を散歩するのが好きです。"
                  className="jp-text w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
                <input
                  type="text"
                  value={exampleCn}
                  onChange={(e) => setExampleCn(e.target.value)}
                  placeholder="中文翻译"
                  className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>

              {/* 动词变形（动词词性或已有变形时展示） */}
              {(isVerb || Boolean(word?.conjugations)) && (
                <div className="space-y-2.5 rounded-xl border border-border-subtle bg-page/55 p-3.5">
                  <span className="block text-xs font-medium text-muted">
                    动词常用变形
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      lang="ja"
                      value={masu}
                      onChange={(e) => setMasu(e.target.value)}
                      placeholder="ます形"
                      className="jp-text rounded-lg border border-border-subtle bg-card px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      lang="ja"
                      value={te}
                      onChange={(e) => setTe(e.target.value)}
                      placeholder="て形"
                      className="jp-text rounded-lg border border-border-subtle bg-card px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      lang="ja"
                      value={nai}
                      onChange={(e) => setNai(e.target.value)}
                      placeholder="ない形"
                      className="jp-text rounded-lg border border-border-subtle bg-card px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      lang="ja"
                      value={potential}
                      onChange={(e) => setPotential(e.target.value)}
                      placeholder="可能形"
                      className="jp-text rounded-lg border border-border-subtle bg-card px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* 助记笔记 */}
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">助记笔记</span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="写下易混词辨析、词源或个人联想…"
                  className="w-full resize-none rounded-xl border border-border-subtle bg-page px-3 py-2 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
                />
              </label>

              {/* 底部操作条 */}
              <div className="flex items-center justify-between gap-3 border-t border-border-subtle pt-4">
                {!isNew && word ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDelete(word.id);
                          onClose();
                        }}
                        className="rounded-lg bg-fsrs-again px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-lg px-2.5 py-1.5 text-xs text-muted hover:bg-subtle"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted transition-colors hover:bg-fsrs-again/10 hover:text-fsrs-again"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isCustomWord ? '删除自定义词条' : '删除此词条'}
                    </button>
                  )
                ) : (
                  <span className="text-[11px] text-muted">
                    自动生成结构化振假名
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-border-subtle px-4 py-2 text-xs font-medium text-muted hover:bg-subtle hover:text-ink"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {isNew ? '添加到词库' : '保存修改'}
                  </button>
                </div>
              </div>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
