import { motion } from 'framer-motion';
import {
  BarChart3,
  BookOpen,
  Library,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import type { AppTab, ThemeMode } from '../types/models';

interface NavbarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

const NAV_TABS: { id: AppTab; label: string; icon: typeof BookOpen }[] = [
  { id: 'study', label: '今日学习', icon: BookOpen },
  { id: 'deck', label: '词库管理', icon: Library },
  { id: 'stats', label: '数据统计', icon: BarChart3 },
];

export function Navbar({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  onOpenSettings,
}: NavbarProps) {
  return (
    <>
      <header className="sticky top-0 z-30 h-14 w-full border-b border-border-subtle bg-page/88 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
          {/* 左侧：言記 KotoMemo 极简 Logo */}
          <button
            type="button"
            onClick={() => onTabChange('study')}
            className="group flex shrink-0 items-center gap-2.5 text-left focus:outline-none"
            aria-label="返回今日学习"
          >
            <span
              lang="ja"
              className="jp-text flex h-7 w-7 items-center justify-center rounded-md bg-accent text-sm font-bold text-white shadow-xs transition-transform duration-150 group-hover:scale-[1.03]"
            >
              言
            </span>
            <div className="flex items-baseline gap-1.5">
              <span
                lang="ja"
                className="jp-text text-[15px] font-bold tracking-tight text-ink"
              >
                言記
              </span>
              <span className="font-sans text-xs font-medium tracking-wide text-muted">
                KotoMemo
              </span>
            </div>
          </button>

          {/* 中间：桌面/平板端 3 个核心导航 Tab（<640px 自动转为底部 Tab Bar） */}
          <nav
            aria-label="主导航"
            className="hidden items-center gap-1 rounded-lg bg-subtle/70 p-1 sm:flex"
          >
            {NAV_TABS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  className={`relative flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    isActive ? 'text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="kotomemo-nav-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-md border border-border-subtle bg-card shadow-2xs"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 ${
                      isActive ? 'text-accent' : 'text-muted'
                    }`}
                    strokeWidth={1.9}
                  />
                  <span className="relative z-10 whitespace-nowrap">
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* 右侧：暗黑模式切换 + 设置弹窗 */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:border-border-subtle hover:bg-card hover:text-ink sm:h-8 sm:w-8"
              title={
                theme === 'dark' ? '切换至和纸浅色模式' : '切换至墨夜深色模式'
              }
              aria-label="切换主题模式"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.8} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.8} />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:border-border-subtle hover:bg-card hover:text-ink sm:h-8 sm:w-8"
              title="学习偏好设置"
              aria-label="打开设置弹窗"
            >
              <Settings className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </header>

      {/* 移动端（< 640px）极简底部 Tab Bar，适配单手操作与底部安全区 */}
      <nav
        aria-label="移动端底部导航"
        className="pb-safe-tight fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-card/95 backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-3">
          {NAV_TABS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 pt-1.5 pb-1 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-accent' : 'text-muted'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 h-[2px] w-8 rounded-full bg-accent" />
                )}
                <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.1 : 1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
