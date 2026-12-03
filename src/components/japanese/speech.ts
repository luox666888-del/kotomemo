import { useEffect, useState } from 'react';

export interface SpeakOptions {
  rate?: number;
  id?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

interface SpeechSnapshot {
  isSpeaking: boolean;
  activeId: string | null;
  voiceName: string | null;
}

const PREFERRED_VOICE_PATTERNS: { pattern: RegExp; weight: number }[] = [
  { pattern: /natural/i, weight: 120 },
  { pattern: /neural/i, weight: 110 },
  { pattern: /nanami/i, weight: 100 },
  { pattern: /google/i, weight: 90 },
  { pattern: /kyoko/i, weight: 85 },
  { pattern: /o-ren|oren/i, weight: 80 },
  { pattern: /haruka|ayumi|ichiro|keita|sayaka|shiori/i, weight: 60 },
];

let cachedVoice: SpeechSynthesisVoice | null = null;
let voicesBound = false;
let currentSequence = 0;

let snapshot: SpeechSnapshot = {
  isSpeaking: false,
  activeId: null,
  voiceName: null,
};

const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function updateSnapshot(partial: Partial<SpeechSnapshot>) {
  snapshot = { ...snapshot, ...partial };
  notifyListeners();
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function scoreJapaneseVoice(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.toLowerCase();
  if (!lang.startsWith('ja')) return -1;

  let score = lang === 'ja-jp' || lang === 'ja_jp' ? 30 : 15;

  for (const { pattern, weight } of PREFERRED_VOICE_PATTERNS) {
    if (pattern.test(voice.name)) {
      score += weight;
    }
  }

  if (voice.default) {
    score += 5;
  }

  return score;
}

/**
 * 自动挑选当前系统音质最佳的 ja-JP 语音包
 */
export function selectBestJapaneseVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;

  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedVoice;

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const score = scoreJapaneseVoice(voice);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  cachedVoice = best;
  if (best && snapshot.voiceName !== best.name) {
    updateSnapshot({ voiceName: best.name });
  }
  return best;
}

function ensureVoiceListener() {
  if (voicesBound || !isSpeechSupported()) return;
  voicesBound = true;
  selectBestJapaneseVoice();
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    selectBestJapaneseVoice();
  });
}

/**
 * 停止当前正在朗读的日语语音
 */
export function stopJapaneseSpeech(): void {
  if (!isSpeechSupported()) return;
  currentSequence += 1;
  window.speechSynthesis.cancel();
  if (snapshot.isSpeaking || snapshot.activeId !== null) {
    updateSnapshot({ isSpeaking: false, activeId: null });
  }
}

/**
 * 朗读日语文本：
 * - 自动 cancel() 上一段音频防止重叠
 * - 优先使用高质量 ja-JP 声线
 * - 支持自定义语速（0.75 / 1.0 / 1.2）
 */
export function speakJapanese(text: string, options: SpeakOptions = {}): boolean {
  const trimmed = text.trim();
  if (!trimmed || !isSpeechSupported()) {
    return false;
  }

  ensureVoiceListener();

  const { rate = 1.0, id = 'default', onStart, onEnd, onError } = options;

  // 立即中断旧播放，防止音频重叠
  window.speechSynthesis.cancel();
  const seq = ++currentSequence;

  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = 'ja-JP';
  utterance.rate = Math.min(2, Math.max(0.5, rate));
  utterance.pitch = 1.0;

  const voice = selectBestJapaneseVoice();
  if (voice) {
    utterance.voice = voice;
  }

  utterance.onstart = () => {
    if (seq !== currentSequence) return;
    updateSnapshot({
      isSpeaking: true,
      activeId: id,
      voiceName: voice?.name ?? snapshot.voiceName,
    });
    onStart?.();
  };

  utterance.onend = () => {
    if (seq !== currentSequence) return;
    updateSnapshot({ isSpeaking: false, activeId: null });
    onEnd?.();
  };

  utterance.onerror = () => {
    if (seq !== currentSequence) return;
    updateSnapshot({ isSpeaking: false, activeId: null });
    onError?.();
  };

  // 部分桌面浏览器在 cancel() 后直接 speak 需要保持活跃状态标记
  updateSnapshot({ isSpeaking: true, activeId: id });
  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    updateSnapshot({ isSpeaking: false, activeId: null });
    onError?.();
    return false;
  }

  return true;
}

/**
 * 订阅日语语音播放状态，用于驱动波纹动效
 */
export function useSpeechState(): SpeechSnapshot & { isSupported: boolean } {
  const [state, setState] = useState<SpeechSnapshot>(snapshot);

  useEffect(() => {
    ensureVoiceListener();
    const sync = () => setState(snapshot);
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  return {
    ...state,
    isSupported: isSpeechSupported(),
  };
}
