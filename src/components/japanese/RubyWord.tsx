import { AnimatePresence, motion } from 'framer-motion';
import type { FuriganaMode, RubyPart } from '../../types/models';

export interface RubyWordProps {
  rubyParts: RubyPart[];
  kana: string;
  mode: FuriganaMode;
  className?: string;
}

/**
 * 日语振假名精准排印组件：
 * - show：汉字上方显示精致 <rt> 振假名
 * - hide：隐藏振假名，鼠标悬停在词条上时可临时偷看读音（零高度抖动）
 * - kanaOnly：仅显示纯假名读音
 */
export function RubyWord({
  rubyParts,
  kana,
  mode,
  className = '',
}: RubyWordProps) {
  const hasKanjiReading = rubyParts.some((p) => Boolean(p.reading));

  return (
    <AnimatePresence mode="wait" initial={false}>
      {mode === 'kanaOnly' ? (
        <motion.span
          key="kanaOnly"
          lang="ja"
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className={`jp-text inline-block leading-[1.6] ${className}`}
        >
          {kana}
        </motion.span>
      ) : (
        <motion.span
          key="kanjiMode"
          lang="ja"
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          title={
            mode === 'hide' && hasKanjiReading
              ? '悬停可临时查看假名读音'
              : undefined
          }
          className={`jp-text group inline-flex items-baseline ${
            mode === 'hide' && hasKanjiReading ? 'cursor-help' : ''
          } ${className}`}
        >
          {rubyParts.map((part, index) => {
            if (part.reading) {
              return (
                <ruby
                  key={`${part.text}-${index}`}
                  className="inline-ruby"
                >
                  {part.text}
                  <rp>(</rp>
                  <rt
                    className={`transition-opacity duration-150 ${
                      mode === 'show'
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {part.reading}
                  </rt>
                  <rp>)</rp>
                </ruby>
              );
            }

            return <span key={`${part.text}-${index}`}>{part.text}</span>;
          })}
        </motion.span>
      )}
    </AnimatePresence>
  );
}
