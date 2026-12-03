import { type ChangeEvent, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  type CsvImportPreview,
  type KotoMemoBackupPayload,
  downloadCsvTemplate,
  exportFullBackupJson,
  importCsvWordsToDb,
  parseBackupJson,
  parseCsvWords,
  restoreBackupPayload,
} from '../utils/importExport';

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataChanged: () => Promise<void>;
}

type ModalTab = 'json' | 'csv';

export function ImportExportModal({
  isOpen,
  onClose,
  onDataChanged,
}: ImportExportModalProps) {
  const [tab, setTab] = useState<ModalTab>('json');
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // JSON 恢复预览
  const [pendingBackup, setPendingBackup] =
    useState<KotoMemoBackupPayload | null>(null);

  // CSV 导入预览
  const [csvPreview, setCsvPreview] = useState<CsvImportPreview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMessage(null);
    setPendingBackup(null);
    setCsvPreview(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleExportJson = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const { wordCount, logCount } = await exportFullBackupJson();
      setStatusMessage({
        type: 'success',
        text: `已导出完整备份（${wordCount} 个词条、${logCount} 条复习记录）`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '导出备份失败',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJsonFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setPendingBackup(parsed);
    } catch (err: unknown) {
      setPendingBackup(null);
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '无法解析该 JSON 文件',
      });
    }
  };

  const handleConfirmRestoreJson = async () => {
    if (!pendingBackup) return;
    setBusy(true);
    try {
      await restoreBackupPayload(pendingBackup);
      await onDataChanged();
      setStatusMessage({
        type: 'success',
        text: `恢复成功！已载入 ${pendingBackup.words.length} 个词条与 ${pendingBackup.reviewLogs.length} 条记录`,
      });
      setPendingBackup(null);
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '恢复数据失败',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = parseCsvWords(text);
      setCsvPreview(parsed);
    } catch (err: unknown) {
      setCsvPreview(null);
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'CSV 解析失败',
      });
    }
  };

  const handleConfirmImportCsv = async () => {
    if (!csvPreview || csvPreview.words.length === 0) return;
    setBusy(true);
    try {
      const count = await importCsvWordsToDb(csvPreview.words);
      await onDataChanged();
      setStatusMessage({
        type: 'success',
        text: `成功导入 ${count} 个新词条至本地词库！`,
      });
      setCsvPreview(null);
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '导入 CSV 失败',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-export-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="washi-card relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl"
          >
            {/* 头部 */}
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
              <div>
                <h2
                  id="import-export-title"
                  className="text-base font-semibold text-ink"
                >
                  词库导入与备份恢复
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  支持完整 JSON 数据迁移与自定义 CSV 批量建词
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭导入导出弹窗"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 模式切换 Tab */}
            <div className="px-5 pt-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-subtle/75 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('json');
                    setStatusMessage(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors ${
                    tab === 'json'
                      ? 'bg-card text-ink shadow-2xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <FileJson className="h-3.5 w-3.5 text-accent" />
                  JSON 备份与恢复
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('csv');
                    setStatusMessage(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors ${
                    tab === 'csv'
                      ? 'bg-card text-ink shadow-2xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-fsrs-good" />
                  批量导入 CSV
                </button>
              </div>
            </div>

            {/* 主体内容 */}
            <div className="space-y-4 overflow-y-auto px-5 py-5">
              {statusMessage && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    statusMessage.type === 'success'
                      ? 'border-fsrs-good/35 bg-fsrs-good/10 text-fsrs-good'
                      : 'border-fsrs-again/35 bg-fsrs-again/10 text-fsrs-again'
                  }`}
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}

              {tab === 'json' ? (
                <div className="space-y-4">
                  {/* 导出区块 */}
                  <div className="rounded-xl border border-border-subtle bg-page/60 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-ink">
                          一键导出完整备份
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          包含全部词汇、FSRS 记忆曲线参数、复习日志与偏好设置
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleExportJson()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        导出 JSON
                      </button>
                    </div>
                  </div>

                  {/* 恢复区块 */}
                  <div className="rounded-xl border border-dashed border-border-subtle bg-page/40 p-4">
                    <div className="text-sm font-medium text-ink">
                      从 JSON 备份恢复
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      选择此前导出的 `.json` 备份文件，验证无误后可覆盖恢复本地数据。
                    </p>

                    <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-subtle bg-card px-4 py-3 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent">
                      <Upload className="h-3.5 w-3.5" />
                      选择 JSON 备份文件
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={(e) => void handleJsonFileSelect(e)}
                        className="hidden"
                      />
                    </label>

                    {pendingBackup && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-accent/35 bg-accent-soft/60 p-3 text-xs">
                        <div className="font-medium text-ink">
                          备份校验通过：共 {pendingBackup.words.length} 个词条、
                          {pendingBackup.reviewLogs.length} 条复习记录
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPendingBackup(null)}
                            className="rounded-lg px-2.5 py-1 text-muted hover:bg-card"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmRestoreJson()}
                            className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                          >
                            确认覆盖恢复
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* 模板下载 + 字段说明 */}
                  <div className="rounded-xl border border-border-subtle bg-page/60 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-ink">
                          标准 CSV 词表模板
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          UTF-8 编码，Excel / Numbers 可直接编辑无乱码
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={downloadCsvTemplate}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border-subtle bg-card px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
                      >
                        <Download className="h-3.5 w-3.5" />
                        下载标准 CSV 模板
                      </button>
                    </div>
                    <div className="mt-3 rounded-lg bg-card px-2.5 py-2 font-mono text-[10px] leading-relaxed text-muted">
                      kanji,kana,pitchAccent,pos,meaning,jlptLevel,exampleJp,exampleCn
                    </div>
                  </div>

                  {/* 上传 CSV 与预览 */}
                  <div className="rounded-xl border border-dashed border-border-subtle bg-page/40 p-4">
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-subtle bg-card px-4 py-3 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent">
                      <Upload className="h-3.5 w-3.5" />
                      上传 CSV 词表文件并预览
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={(e) => void handleCsvFileSelect(e)}
                        className="hidden"
                      />
                    </label>

                    {csvPreview && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-border-subtle bg-card p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-ink">
                            解析预览：可导入{' '}
                            <strong className="text-accent">
                              {csvPreview.words.length}
                            </strong>{' '}
                            词
                          </span>
                          {csvPreview.skipped.length > 0 && (
                            <span className="text-fsrs-hard">
                              跳过 {csvPreview.skipped.length} 行异常数据
                            </span>
                          )}
                        </div>

                        {csvPreview.words.length > 0 && (
                          <div className="max-h-36 space-y-1 overflow-y-auto border-t border-border-subtle pt-2">
                            {csvPreview.words.slice(0, 6).map((w) => (
                              <div
                                key={w.id}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span lang="ja" className="jp-text font-medium text-ink">
                                  {w.kanji}（{w.kana}）
                                </span>
                                <span className="truncate text-muted">
                                  {w.jlptLevel} · {w.meaning}
                                </span>
                              </div>
                            ))}
                            {csvPreview.words.length > 6 && (
                              <div className="text-[10px] text-muted">
                                … 其余 {csvPreview.words.length - 6} 词将一并导入
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setCsvPreview(null)}
                            className="rounded-lg px-2.5 py-1 text-muted hover:bg-subtle"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            disabled={busy || csvPreview.words.length === 0}
                            onClick={() => void handleConfirmImportCsv()}
                            className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white hover:bg-accent-hover disabled:opacity-45"
                          >
                            确认导入 {csvPreview.words.length} 词
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
