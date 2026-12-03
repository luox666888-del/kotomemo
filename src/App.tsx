import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Navbar } from './components/Navbar';
import { SettingsModal } from './components/SettingsModal';
import {
  DEFAULT_SETTINGS,
  db,
  initializeDatabase,
  resetLearningProgress,
  updateUserSettings,
} from './db/database';
import type { StudyFilter, StudyMode } from './hooks/useStudySession';
import type {
  AppTab,
  ReviewLogItem,
  UserSettings,
  WordItem,
} from './types/models';
import { DashboardView } from './views/DashboardView';
import { DeckView } from './views/DeckView';
import { StatsView } from './views/StatsView';
import { StudyView } from './views/StudyView';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('study');
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 沉浸式背词专注模式状态（开启时自动隐藏顶部主导航栏）
  const [isStudying, setIsStudying] = useState(false);
  const [studyFilter, setStudyFilter] = useState<StudyFilter>({
    jlptLevel: 'ALL',
    starredOnly: false,
  });
  const [studyInitialMode, setStudyInitialMode] =
    useState<StudyMode>('flashcard');

  const [words, setWords] = useState<WordItem[]>([]);
  const [reviewLogs, setReviewLogs] = useState<ReviewLogItem[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  const applyThemeToDom = useCallback((theme: 'light' | 'dark') => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('kotomemo-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#141413' : '#F9F8F6');
    }
  }, []);

  const refreshData = useCallback(async () => {
    const [loadedWords, loadedLogs, latestSettings] = await Promise.all([
      db.words.toArray(),
      db.reviewLogs.toArray(),
      db.settings.get('default'),
    ]);
    setWords(loadedWords);
    setReviewLogs(loadedLogs);
    if (latestSettings) {
      setSettings(latestSettings);
      applyThemeToDom(latestSettings.theme);
    }
  }, [applyThemeToDom]);

  useEffect(() => {
    let active = true;

    initializeDatabase()
      .then(async (result) => {
        if (!active) return;
        setSettings(result.settings);
        applyThemeToDom(result.settings.theme);

        await refreshData();
        if (!active) return;
        setIsReady(true);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setInitError(
          err instanceof Error ? err.message : '初始化本地数据库失败',
        );
      });

    return () => {
      active = false;
    };
  }, [applyThemeToDom, refreshData]);

  const handleUpdateSettings = useCallback(
    async (patch: Partial<Omit<UserSettings, 'id'>>) => {
      const updated = await updateUserSettings(patch);
      setSettings(updated);
      if (patch.theme) {
        applyThemeToDom(patch.theme);
      }
    },
    [applyThemeToDom],
  );

  const handleToggleTheme = useCallback(() => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    void handleUpdateSettings({ theme: nextTheme });
  }, [settings.theme, handleUpdateSettings]);

  const handleStartStudy = useCallback(
    (filter: StudyFilter, mode: StudyMode) => {
      setStudyFilter(filter);
      setStudyInitialMode(mode);
      setIsStudying(true);
    },
    [],
  );

  const handleExitStudy = useCallback(() => {
    setIsStudying(false);
    void refreshData();
  }, [refreshData]);

  const handleResetProgress = useCallback(async () => {
    await resetLearningProgress();
    await refreshData();
  }, [refreshData]);

  // 进入沉浸式学习模式时自动隐藏顶部主导航栏
  if (isReady && isStudying) {
    return (
      <StudyView
        settings={settings}
        filter={studyFilter}
        initialMode={studyInitialMode}
        onUpdateSettings={(patch) => void handleUpdateSettings(patch)}
        onExit={handleExitStudy}
      />
    );
  }

  return (
    <div className="min-h-screen bg-page text-ink">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={settings.theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-24 sm:px-6 sm:py-10">
        {initError ? (
          <div className="washi-card rounded-2xl p-6 text-sm text-fsrs-again">
            数据库初始化出错：{initError}
          </div>
        ) : !isReady ? (
          <div className="washi-card flex items-center justify-center rounded-2xl py-20 text-sm text-muted">
            正在初始化本地词库与 FSRS 记忆引擎…
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {activeTab === 'study' && (
              <DashboardView
                key="dashboard"
                words={words}
                reviewLogs={reviewLogs}
                settings={settings}
                onStartStudy={handleStartStudy}
              />
            )}

            {activeTab === 'deck' && (
              <DeckView
                key="deck"
                words={words}
                settings={settings}
                onDataChanged={refreshData}
              />
            )}

            {activeTab === 'stats' && (
              <StatsView
                key="stats"
                words={words}
                reviewLogs={reviewLogs}
              />
            )}
          </AnimatePresence>
        )}
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdate={(patch) => void handleUpdateSettings(patch)}
        onResetProgress={handleResetProgress}
      />
    </div>
  );
}

export default App;
