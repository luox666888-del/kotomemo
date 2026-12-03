import { motion } from 'framer-motion';
import { Volume2 } from 'lucide-react';

interface SoundWaveIconProps {
  playing: boolean;
  className?: string;
}

/**
 * 播放状态自适应图标：静止时为线性喇叭，播放中转为三段动态音浪波纹
 */
export function SoundWaveIcon({
  playing,
  className = 'h-4 w-4',
}: SoundWaveIconProps) {
  if (!playing) {
    return <Volume2 className={className} strokeWidth={1.85} />;
  }

  return (
    <span
      className={`inline-flex items-center justify-center gap-[2.5px] ${className}`}
      aria-hidden="true"
    >
      {[0, 1, 2].map((bar) => (
        <motion.span
          key={bar}
          className="w-[2.5px] rounded-full bg-current"
          animate={{
            height: ['30%', '92%', '38%'],
          }}
          transition={{
            duration: 0.65,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: bar * 0.14,
          }}
        />
      ))}
    </span>
  );
}
